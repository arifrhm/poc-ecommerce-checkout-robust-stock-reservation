import { query, transaction } from '../../db/connection.js';
import * as redis from '../../utils/redis.js';

export class InventoryRepository {
  /**
   * Reserve stock for an order
   * This is the critical operation that prevents overselling
   *
   * Uses SELECT FOR UPDATE to lock the product row and prevent race conditions
   */
  async reserveStock(orderId, items, expiresInMinutes) {
    return await transaction(async (client) => {
      const reservations = [];
      const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);

      // Process each item with row-level locking
      for (const item of items) {
        const { product_id, quantity } = item;

        // Lock the product row for update
        const lockQuery = `
          SELECT id, available_stock, reserved_stock, total_stock
          FROM products
          WHERE id = $1
          FOR UPDATE
        `;

        const lockResult = await client.query(lockQuery, [product_id]);

        if (lockResult.rows.length === 0) {
          throw new Error(`Product ${product_id} not found`);
        }

        const product = lockResult.rows[0];

        // Check if we have enough available stock
        if (product.available_stock < quantity) {
          throw new Error(
            `Insufficient stock for product ${product_id}. Available: ${product.available_stock}, Requested: ${quantity}`
          );
        }

        // Update stock: deduct from available, add to reserved
        const updateStockQuery = `
          UPDATE products
          SET
            available_stock = available_stock - $1,
            reserved_stock = reserved_stock + $1,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
          RETURNING available_stock, reserved_stock
        `;

        await client.query(updateStockQuery, [quantity, product_id]);

        // Create reservation record
        const reservationQuery = `
          INSERT INTO stock_reservations (
            order_id, product_id, quantity, status, expires_at
          )
          VALUES ($1, $2, $3, 'ACTIVE', $4)
          RETURNING *
        `;

        const reservationResult = await client.query(reservationQuery, [
          orderId,
          product_id,
          quantity,
          expiresAt,
        ]);

        reservations.push({
          product_id,
          quantity,
          reservation_id: reservationResult.rows[0].id,
          expires_at: expiresAt,
        });

        // Also set in Redis for faster expiration checking
        await redis.setWithTTL(
          `reservation:${reservationResult.rows[0].id}`,
          {
            order_id: orderId,
            product_id,
            quantity,
            status: 'ACTIVE',
          },
          expiresInMinutes * 60
        );
      }

      return reservations;
    });
  }

  /**
   * Confirm reservation (payment successful)
   * Permanently reduces the reserved stock
   */
  async confirmReservation(orderId) {
    return await transaction(async (client) => {
      // Get all active reservations for this order
      const getReservationsQuery = `
        SELECT id, product_id, quantity
        FROM stock_reservations
        WHERE order_id = $1 AND status = 'ACTIVE'
        FOR UPDATE
      `;

      const result = await client.query(getReservationsQuery, [orderId]);
      const reservations = result.rows;

      if (reservations.length === 0) {
        return { confirmed: 0 };
      }

      // Update each product: permanently deduct from total_stock
      for (const reservation of reservations) {
        const updateProductQuery = `
          UPDATE products
          SET
            total_stock = total_stock - $1,
            reserved_stock = reserved_stock - $1,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
        `;

        await client.query(updateProductQuery, [
          reservation.quantity,
          reservation.product_id,
        ]);

        // Mark reservation as confirmed
        const updateReservationQuery = `
          UPDATE stock_reservations
          SET
            status = 'CONFIRMED',
            released_at = CURRENT_TIMESTAMP
          WHERE id = $1
        `;

        await client.query(updateReservationQuery, [reservation.id]);

        // Remove from Redis
        await redis.del(`reservation:${reservation.id}`);
      }

      return { confirmed: reservations.length };
    });
  }

  /**
   * Release reservation (payment failed or expired)
   * Returns stock to available
   */
  async releaseReservation(orderId) {
    return await transaction(async (client) => {
      // Get all active reservations for this order
      const getReservationsQuery = `
        SELECT id, product_id, quantity, status
        FROM stock_reservations
        WHERE order_id = $1 AND status = 'ACTIVE'
        FOR UPDATE
      `;

      const result = await client.query(getReservationsQuery, [orderId]);
      const reservations = result.rows;

      if (reservations.length === 0) {
        return { released: 0 };
      }

      // Update each product: return stock to available
      for (const reservation of reservations) {
        const updateProductQuery = `
          UPDATE products
          SET
            available_stock = available_stock + $1,
            reserved_stock = reserved_stock - $1,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
        `;

        await client.query(updateProductQuery, [
          reservation.quantity,
          reservation.product_id,
        ]);

        // Mark reservation as released
        const status = reservation.status === 'ACTIVE' ? 'RELEASED' : 'EXPIRED';
        const updateReservationQuery = `
          UPDATE stock_reservations
          SET
            status = $1,
            released_at = CURRENT_TIMESTAMP
          WHERE id = $2
        `;

        await client.query(updateReservationQuery, [status, reservation.id]);

        // Remove from Redis
        await redis.del(`reservation:${reservation.id}`);
      }

      return { released: reservations.length };
    });
  }

  /**
   * Release a single reservation
   */
  async releaseSingleReservation(reservationId, reason = 'RELEASED') {
    return await transaction(async (client) => {
      // Lock and get the reservation
      const getQuery = `
        SELECT id, product_id, quantity, status
        FROM stock_reservations
        WHERE id = $1 AND status = 'ACTIVE'
        FOR UPDATE
      `;

      const result = await client.query(getQuery, [reservationId]);

      if (result.rows.length === 0) {
        return { released: 0 };
      }

      const reservation = result.rows[0];

      // Return stock to available
      const updateProductQuery = `
        UPDATE products
        SET
          available_stock = available_stock + $1,
          reserved_stock = reserved_stock - $1,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
      `;

      await client.query(updateProductQuery, [
        reservation.quantity,
        reservation.product_id,
      ]);

      // Mark reservation as released/expired
      const updateReservationQuery = `
        UPDATE stock_reservations
        SET
          status = $1,
          released_at = CURRENT_TIMESTAMP
        WHERE id = $2
      `;

      await client.query(updateReservationQuery, [reason, reservationId]);

      // Remove from Redis
      await redis.del(`reservation:${reservationId}`);

      return { released: 1 };
    });
  }

  /**
   * Get expired reservations that need to be released
   */
  async getExpiredReservations() {
    const queryText = `
      SELECT sr.id, sr.order_id, sr.product_id, sr.quantity, sr.expires_at, o.status as order_status
      FROM stock_reservations sr
      INNER JOIN orders o ON sr.order_id = o.id
      WHERE sr.status = 'ACTIVE'
        AND sr.expires_at <= CURRENT_TIMESTAMP
      ORDER BY sr.expires_at ASC
    `;

    const result = await query(queryText);
    return result.rows;
  }

  /**
   * Get active reservations for an order
   */
  async getActiveReservations(orderId) {
    const queryText = `
      SELECT sr.*, p.name as product_name, p.sku as product_sku
      FROM stock_reservations sr
      INNER JOIN products p ON sr.product_id = p.id
      WHERE sr.order_id = $1 AND sr.status = 'ACTIVE'
      ORDER BY sr.created_at
    `;

    const result = await query(queryText, [orderId]);
    return result.rows;
  }

  /**
   * Get reservation statistics
   */
  async getReservationStats() {
    const queryText = `
      SELECT
        COUNT(*) FILTER (WHERE status = 'ACTIVE') as active_reservations,
        COUNT(*) FILTER (WHERE status = 'CONFIRMED') as confirmed_reservations,
        COUNT(*) FILTER (WHERE status = 'RELEASED') as released_reservations,
        COUNT(*) FILTER (WHERE status = 'EXPIRED') as expired_reservations,
        SUM(quantity) FILTER (WHERE status = 'ACTIVE') as total_reserved_quantity
      FROM stock_reservations
    `;

    const result = await query(queryText);
    return result.rows[0];
  }
}

export default new InventoryRepository();

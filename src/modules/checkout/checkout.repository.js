import { v4 as uuidv4 } from 'uuid';
import { query, transaction } from '../../db/connection.js';

export class CheckoutRepository {
  /**
   * Create order from cart items
   */
  async createOrder(userId, cartItems, totalAmount) {
    return await transaction(async (client) => {
      // Generate order number
      const orderNumber = this.generateOrderNumber();

      // Calculate expiration time
      const ttlMinutes = parseInt(process.env.RESERVATION_TTL_MINUTES || '15');
      const expiresAt = new Date(
        Date.now() + ttlMinutes * 60 * 1000
      );

      // Create order
      const orderQuery = `
        INSERT INTO orders (
          user_id, order_number, status, total_amount, currency, expires_at
        )
        VALUES ($1, $2, 'PENDING_PAYMENT', $3, 'USD', $4)
        RETURNING *
      `;

      const orderResult = await client.query(orderQuery, [
        userId,
        orderNumber,
        totalAmount,
        expiresAt,
      ]);

      const order = orderResult.rows[0];

      // Create order items
      const orderItems = [];
      for (const item of cartItems) {
        const itemQuery = `
          INSERT INTO order_items (
            order_id, product_id, product_name, product_sku,
            quantity, unit_price, total_price
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING *
        `;

        const itemResult = await client.query(itemQuery, [
          order.id,
          item.product_id,
          item.product_name,
          item.product_sku,
          item.quantity,
          item.price,
          item.quantity * item.price,
        ]);

        orderItems.push(itemResult.rows[0]);
      }

      return {
        order,
        orderItems,
      };
    });
  }

  /**
   * Get order by ID
   */
  async getOrderById(orderId) {
    const queryText = `
      SELECT
        o.id,
        o.order_number,
        o.user_id,
        o.status,
        o.total_amount,
        o.currency,
        o.created_at,
        o.updated_at,
        o.expires_at,
        json_agg(
          json_build_object(
            'id', oi.id,
            'product_id', oi.product_id,
            'product_name', oi.product_name,
            'product_sku', oi.product_sku,
            'quantity', oi.quantity,
            'unit_price', oi.unit_price,
            'total_price', oi.total_price
          )
        ) AS items
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE o.id = $1
      GROUP BY o.id
    `;

    const result = await query(queryText, [orderId]);
    return result.rows[0] || null;
  }

  /**
   * Get order by order number
   */
  async getOrderByNumber(orderNumber) {
    const queryText = `
      SELECT
        o.id,
        o.order_number,
        o.user_id,
        o.status,
        o.total_amount,
        o.currency,
        o.created_at,
        o.updated_at,
        o.expires_at
      FROM orders o
      WHERE o.order_number = $1
    `;

    const result = await query(queryText, [orderNumber]);
    return result.rows[0] || null;
  }

  /**
   * Get orders by user ID
   */
  async getOrdersByUserId(userId, limit = 50) {
    const queryText = `
      SELECT
        o.id,
        o.order_number,
        o.status,
        o.total_amount,
        o.currency,
        o.created_at,
        o.expires_at,
        COUNT(oi.id) as item_count
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE o.user_id = $1
      GROUP BY o.id
      ORDER BY o.created_at DESC
      LIMIT $2
    `;

    const result = await query(queryText, [userId, limit]);
    return result.rows;
  }

  /**
   * Update order status
   */
  async updateOrderStatus(orderId, status) {
    const queryText = `
      UPDATE orders
      SET status = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
    `;

    const result = await query(queryText, [status, orderId]);
    return result.rows[0] || null;
  }

  /**
   * Mark order as paid
   */
  async markOrderAsPaid(orderId) {
    const queryText = `
      UPDATE orders
      SET
        status = 'PAID',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND status = 'PENDING_PAYMENT'
      RETURNING *
    `;

    const result = await query(queryText, [orderId]);
    return result.rows[0] || null;
  }

  /**
   * Mark order as expired
   */
  async markOrderAsExpired(orderId) {
    const queryText = `
      UPDATE orders
      SET
        status = 'EXPIRED',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND status = 'PENDING_PAYMENT'
      RETURNING *
    `;

    const result = await query(queryText, [orderId]);
    return result.rows[0] || null;
  }

  /**
   * Get pending payment orders that have expired
   */
  async getExpiredPendingOrders() {
    const queryText = `
      SELECT id, order_number, user_id, expires_at
      FROM orders
      WHERE status = 'PENDING_PAYMENT'
        AND expires_at <= CURRENT_TIMESTAMP
      ORDER BY expires_at ASC
    `;

    const result = await query(queryText);
    return result.rows;
  }

  /**
   * Generate unique order number
   */
  generateOrderNumber() {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `ORD-${timestamp}-${random}`;
  }

  /**
   * Check if order can be paid
   */
  async canPayOrder(orderId) {
    const queryText = `
      SELECT id, status, expires_at
      FROM orders
      WHERE id = $1
    `;

    const result = await query(queryText, [orderId]);

    if (result.rows.length === 0) {
      return { canPay: false, reason: 'Order not found' };
    }

    const order = result.rows[0];

    if (order.status !== 'PENDING_PAYMENT') {
      return { canPay: false, reason: `Order status is ${order.status}` };
    }

    if (new Date(order.expires_at) < new Date()) {
      return { canPay: false, reason: 'Order has expired' };
    }

    return { canPay: true, order };
  }
}

export default new CheckoutRepository();

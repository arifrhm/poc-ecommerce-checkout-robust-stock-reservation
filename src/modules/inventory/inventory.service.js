import inventoryRepository from './inventory.repository.js';

// Get TTL from environment (default 15 minutes)
const RESERVATION_TTL_MINUTES =
  parseInt(process.env.RESERVATION_TTL_MINUTES || '15');

export class InventoryService {
  /**
   * Reserve stock for checkout
   *
   * This is the core function that prevents overselling:
   * 1. Uses database transaction with SELECT FOR UPDATE
   * 2. Locks product rows to prevent concurrent modifications
   * 3. Deducts from available_stock
   * 4. Adds to reserved_stock
   * 5. Creates reservation with TTL
   *
   * @param {string} orderId - The order ID
   * @param {Array} items - Array of {product_id, quantity}
   * @returns {Object} Result with success status and reservations
   */
  async reserveStock(orderId, items) {
    try {
      if (!items || items.length === 0) {
        return {
          success: false,
          error: 'No items to reserve',
          code: 'NO_ITEMS',
        };
      }

      const reservations = await inventoryRepository.reserveStock(
        orderId,
        items,
        RESERVATION_TTL_MINUTES
      );

      return {
        success: true,
        data: {
          reservations,
          expires_at: new Date(
            Date.now() + RESERVATION_TTL_MINUTES * 60 * 1000
          ),
          ttl_minutes: RESERVATION_TTL_MINUTES,
        },
        message: 'Stock reserved successfully',
      };
    } catch (error) {
      console.error('Error reserving stock:', error);

      // Check if it's a stock availability error
      if (error.message.includes('Insufficient stock')) {
        return {
          success: false,
          error: error.message,
          code: 'INSUFFICIENT_STOCK',
        };
      }

      return {
        success: false,
        error: 'Failed to reserve stock',
        message: error.message,
      };
    }
  }

  /**
   * Confirm reservation (payment successful)
   *
   * When payment is successful:
   * 1. Permanently reduce reserved_stock
   * 2. Permanently reduce total_stock
   * 3. Mark reservations as CONFIRMED
   *
   * @param {string} orderId - The order ID
   * @returns {Object} Result with confirmation details
   */
  async confirmReservation(orderId) {
    try {
      const result = await inventoryRepository.confirmReservation(orderId);

      return {
        success: true,
        data: {
          confirmed_reservations: result.confirmed,
        },
        message: 'Reservation confirmed successfully',
      };
    } catch (error) {
      console.error('Error confirming reservation:', error);
      return {
        success: false,
        error: 'Failed to confirm reservation',
        message: error.message,
      };
    }
  }

  /**
   * Release reservation (payment failed or cancelled)
   *
   * When payment fails or user cancels:
   * 1. Return stock from reserved_stock to available_stock
   * 2. Mark reservations as RELEASED
   *
   * @param {string} orderId - The order ID
   * @returns {Object} Result with release details
   */
  async releaseReservation(orderId) {
    try {
      const result = await inventoryRepository.releaseReservation(orderId);

      return {
        success: true,
        data: {
          released_reservations: result.released,
        },
        message: 'Reservation released successfully',
      };
    } catch (error) {
      console.error('Error releasing reservation:', error);
      return {
        success: false,
        error: 'Failed to release reservation',
        message: error.message,
      };
    }
  }

  /**
   * Process expired reservations
   *
   * This is called by the background worker to:
   * 1. Find all expired ACTIVE reservations
   * 2. Release them back to available stock
   * 3. Mark reservations as EXPIRED
   *
   * @returns {Object} Result with processing details
   */
  async processExpiredReservations() {
    try {
      const expiredReservations =
        await inventoryRepository.getExpiredReservations();

      if (expiredReservations.length === 0) {
        return {
          success: true,
          data: {
            processed: 0,
            reservations: [],
          },
        };
      }

      const results = [];
      const ordersToExpire = new Set();

      for (const reservation of expiredReservations) {
        try {
          await inventoryRepository.releaseSingleReservation(
            reservation.id,
            'EXPIRED'
          );

          results.push({
            reservation_id: reservation.id,
            order_id: reservation.order_id,
            product_id: reservation.product_id,
            quantity: reservation.quantity,
            status: 'EXPIRED',
          });

          ordersToExpire.add(reservation.order_id);
        } catch (error) {
          console.error(
            `Error releasing reservation ${reservation.id}:`,
            error
          );
          results.push({
            reservation_id: reservation.id,
            error: error.message,
            status: 'ERROR',
          });
        }
      }

      return {
        success: true,
        data: {
          processed: results.length,
          reservations: results,
          orders_to_expire: Array.from(ordersToExpire),
        },
        message: `Processed ${results.length} expired reservations`,
      };
    } catch (error) {
      console.error('Error processing expired reservations:', error);
      return {
        success: false,
        error: 'Failed to process expired reservations',
        message: error.message,
      };
    }
  }

  /**
   * Get active reservations for an order
   */
  async getActiveReservations(orderId) {
    try {
      const reservations =
        await inventoryRepository.getActiveReservations(orderId);

      return {
        success: true,
        data: reservations,
      };
    } catch (error) {
      console.error('Error fetching reservations:', error);
      return {
        success: false,
        error: 'Failed to fetch reservations',
        message: error.message,
      };
    }
  }

  /**
   * Get inventory statistics
   */
  async getInventoryStats() {
    try {
      const stats = await inventoryRepository.getReservationStats();

      return {
        success: true,
        data: {
          active_reservations: parseInt(stats.active_reservations) || 0,
          confirmed_reservations: parseInt(stats.confirmed_reservations) || 0,
          released_reservations: parseInt(stats.released_reservations) || 0,
          expired_reservations: parseInt(stats.expired_reservations) || 0,
          total_reserved_quantity: parseInt(stats.total_reserved_quantity) || 0,
          reservation_ttl_minutes: RESERVATION_TTL_MINUTES,
        },
      };
    } catch (error) {
      console.error('Error fetching inventory stats:', error);
      return {
        success: false,
        error: 'Failed to fetch inventory stats',
        message: error.message,
      };
    }
  }

  /**
   * Check if stock can be reserved
   *
   * Pre-check before actual reservation
   */
  async canReserveStock(items) {
    try {
      const { query } = await import('../../db/connection.js');

      for (const item of items) {
        const queryText = `
          SELECT available_stock, reserved_stock, total_stock
          FROM products
          WHERE id = $1
        `;

        const result = await query(queryText, [item.product_id]);

        if (result.rows.length === 0) {
          return {
            canReserve: false,
            error: `Product ${item.product_id} not found`,
            code: 'PRODUCT_NOT_FOUND',
          };
        }

        const product = result.rows[0];

        if (product.available_stock < item.quantity) {
          return {
            canReserve: false,
            error: `Insufficient stock for product ${item.product_id}. Available: ${product.available_stock}, Requested: ${item.quantity}`,
            code: 'INSUFFICIENT_STOCK',
            product_id: item.product_id,
            available: product.available_stock,
            requested: item.quantity,
          };
        }
      }

      return {
        canReserve: true,
      };
    } catch (error) {
      console.error('Error checking stock availability:', error);
      return {
        canReserve: false,
        error: 'Failed to check stock availability',
        message: error.message,
      };
    }
  }
}

export default new InventoryService();

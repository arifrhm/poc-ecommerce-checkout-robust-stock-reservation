import { query } from '../../db/connection.js';

export class OrderRepository {
  /**
   * Get order by ID with full details
   */
  async getOrderWithDetails(orderId) {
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
        COALESCE(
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
          ) FILTER (WHERE oi.id IS NOT NULL),
          '[]'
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
   * Get orders by user ID with pagination
   */
  async getOrdersByUserId(userId, { limit = 20, offset = 0, status } = {}) {
    let queryText = `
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
    `;

    const params = [userId];
    let paramIndex = 2;

    if (status) {
      queryText += ` AND o.status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    queryText += `
      GROUP BY o.id
      ORDER BY o.created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    params.push(limit, offset);

    const result = await query(queryText, params);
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
   * Get order items
   */
  async getOrderItems(orderId) {
    const queryText = `
      SELECT
        oi.id,
        oi.product_id,
        oi.product_name,
        oi.product_sku,
        oi.quantity,
        oi.unit_price,
        oi.total_price,
        p.image_url
      FROM order_items oi
      LEFT JOIN products p ON oi.product_id = p.id
      WHERE oi.order_id = $1
      ORDER BY oi.created_at
    `;

    const result = await query(queryText, [orderId]);
    return result.rows;
  }

  /**
   * Get order with payment info
   */
  async getOrderWithPayment(orderId) {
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
        p.id as payment_id,
        p.payment_reference,
        p.status as payment_status,
        p.payment_method,
        p.completed_at as payment_completed_at
      FROM orders o
      LEFT JOIN payments p ON o.id = p.order_id
      WHERE o.id = $1
    `;

    const result = await query(queryText, [orderId]);
    return result.rows[0] || null;
  }

  /**
   * Count orders by status for a user
   */
  async countUserOrdersByStatus(userId) {
    const queryText = `
      SELECT
        status,
        COUNT(*) as count
      FROM orders
      WHERE user_id = $1
      GROUP BY status
    `;

    const result = await query(queryText, [userId]);

    const counts = {
      PENDING_PAYMENT: 0,
      PAID: 0,
      EXPIRED: 0,
      CANCELLED: 0,
      FAILED: 0,
    };

    for (const row of result.rows) {
      counts[row.status] = parseInt(row.count);
    }

    return counts;
  }

  /**
   * Get expired pending orders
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
   * Bulk update order statuses
   */
  async bulkUpdateOrderStatus(orderIds, status) {
    if (orderIds.length === 0) return 0;

    const queryText = `
      UPDATE orders
      SET status = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = ANY($2)
      RETURNING id
    `;

    const result = await query(queryText, [status, orderIds]);
    return result.rowCount;
  }

  /**
   * Get order statistics
   */
  async getOrderStatistics(userId = null) {
    let queryText = `
      SELECT
        COUNT(*) FILTER (WHERE status = 'PENDING_PAYMENT') as pending_payment,
        COUNT(*) FILTER (WHERE status = 'PAID') as paid,
        COUNT(*) FILTER (WHERE status = 'EXPIRED') as expired,
        COUNT(*) FILTER (WHERE status = 'CANCELLED') as cancelled,
        COUNT(*) FILTER (WHERE status = 'FAILED') as failed,
        COUNT(*) as total_orders,
        COALESCE(SUM(total_amount) FILTER (WHERE status = 'PAID'), 0) as total_revenue
      FROM orders
    `;

    const params = [];

    if (userId) {
      queryText += ` WHERE user_id = $1`;
      params.push(userId);
    }

    const result = await query(queryText, params);
    const stats = result.rows[0];

    return {
      pending_payment: parseInt(stats.pending_payment) || 0,
      paid: parseInt(stats.paid) || 0,
      expired: parseInt(stats.expired) || 0,
      cancelled: parseInt(stats.cancelled) || 0,
      failed: parseInt(stats.failed) || 0,
      total_orders: parseInt(stats.total_orders) || 0,
      total_revenue: parseFloat(stats.total_revenue) || 0,
    };
  }
}

export default new OrderRepository();

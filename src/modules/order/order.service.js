import orderRepository from './order.repository.js';

export class OrderService {
  /**
   * Get order by ID
   */
  async getOrderById(orderId) {
    try {
      const order = await orderRepository.getOrderWithDetails(orderId);

      if (!order) {
        return {
          success: false,
          error: 'Order not found',
          code: 'ORDER_NOT_FOUND',
        };
      }

      return {
        success: true,
        data: {
          id: order.id,
          order_number: order.order_number,
          user_id: order.user_id,
          status: order.status,
          total_amount: parseFloat(order.total_amount),
          currency: order.currency,
          created_at: order.created_at,
          updated_at: order.updated_at,
          expires_at: order.expires_at,
          is_expired: new Date(order.expires_at) < new Date(),
          items: order.items.map((item) => ({
            id: item.id,
            product_id: item.product_id,
            product_name: item.product_name,
            product_sku: item.product_sku,
            quantity: item.quantity,
            unit_price: parseFloat(item.unit_price),
            total_price: parseFloat(item.total_price),
          })),
        },
      };
    } catch (error) {
      console.error('Error fetching order:', error);
      return {
        success: false,
        error: 'Failed to fetch order',
        message: error.message,
      };
    }
  }

  /**
   * Get order by order number
   */
  async getOrderByNumber(orderNumber) {
    try {
      const order = await orderRepository.getOrderByNumber(orderNumber);

      if (!order) {
        return {
          success: false,
          error: 'Order not found',
          code: 'ORDER_NOT_FOUND',
        };
      }

      return {
        success: true,
        data: {
          id: order.id,
          order_number: order.order_number,
          user_id: order.user_id,
          status: order.status,
          total_amount: parseFloat(order.total_amount),
          currency: order.currency,
          created_at: order.created_at,
          expires_at: order.expires_at,
        },
      };
    } catch (error) {
      console.error('Error fetching order:', error);
      return {
        success: false,
        error: 'Failed to fetch order',
        message: error.message,
      };
    }
  }

  /**
   * Get user's orders
   */
  async getUserOrders(userId, options = {}) {
    try {
      const { limit = 20, offset = 0, status } = options;

      const orders = await orderRepository.getOrdersByUserId(userId, {
        limit,
        offset,
        status,
      });

      return {
        success: true,
        data: {
          orders: orders.map((order) => ({
            id: order.id,
            order_number: order.order_number,
            status: order.status,
            total_amount: parseFloat(order.total_amount),
            currency: order.currency,
            item_count: order.item_count,
            created_at: order.created_at,
            expires_at: order.expires_at,
          })),
          pagination: {
            limit,
            offset,
            count: orders.length,
          },
        },
      };
    } catch (error) {
      console.error('Error fetching user orders:', error);
      return {
        success: false,
        error: 'Failed to fetch orders',
        message: error.message,
      };
    }
  }

  /**
   * Get order with payment information
   */
  async getOrderWithPayment(orderId) {
    try {
      const order = await orderRepository.getOrderWithPayment(orderId);

      if (!order) {
        return {
          success: false,
          error: 'Order not found',
          code: 'ORDER_NOT_FOUND',
        };
      }

      const items = await orderRepository.getOrderItems(orderId);

      return {
        success: true,
        data: {
          order: {
            id: order.id,
            order_number: order.order_number,
            user_id: order.user_id,
            status: order.status,
            total_amount: parseFloat(order.total_amount),
            currency: order.currency,
            created_at: order.created_at,
            updated_at: order.updated_at,
            expires_at: order.expires_at,
          },
          payment: order.payment_id
            ? {
                id: order.payment_id,
                payment_reference: order.payment_reference,
                status: order.payment_status,
                payment_method: order.payment_method,
                completed_at: order.payment_completed_at,
              }
            : null,
          items: items.map((item) => ({
            id: item.id,
            product_id: item.product_id,
            product_name: item.product_name,
            product_sku: item.product_sku,
            quantity: item.quantity,
            unit_price: parseFloat(item.unit_price),
            total_price: parseFloat(item.total_price),
            image_url: item.image_url,
          })),
        },
      };
    } catch (error) {
      console.error('Error fetching order with payment:', error);
      return {
        success: false,
        error: 'Failed to fetch order',
        message: error.message,
      };
    }
  }

  /**
   * Get user's order counts by status
   */
  async getUserOrderCounts(userId) {
    try {
      const counts = await orderRepository.countUserOrdersByStatus(userId);

      return {
        success: true,
        data: counts,
      };
    } catch (error) {
      console.error('Error fetching order counts:', error);
      return {
        success: false,
        error: 'Failed to fetch order counts',
        message: error.message,
      };
    }
  }

  /**
   * Get order statistics
   */
  async getOrderStatistics(userId = null) {
    try {
      const stats = await orderRepository.getOrderStatistics(userId);

      return {
        success: true,
        data: stats,
      };
    } catch (error) {
      console.error('Error fetching order statistics:', error);
      return {
        success: false,
        error: 'Failed to fetch order statistics',
        message: error.message,
      };
    }
  }

  /**
   * Check if order can be paid
   */
  async canPayOrder(orderId) {
    try {
      const order = await orderRepository.getOrderWithDetails(orderId);

      if (!order) {
        return {
          canPay: false,
          reason: 'Order not found',
          code: 'ORDER_NOT_FOUND',
        };
      }

      if (order.status !== 'PENDING_PAYMENT') {
        return {
          canPay: false,
          reason: `Order is in ${order.status} status`,
          code: 'INVALID_STATUS',
        };
      }

      if (new Date(order.expires_at) < new Date()) {
        return {
          canPay: false,
          reason: 'Order has expired',
          code: 'ORDER_EXPIRED',
        };
      }

      return {
        canPay: true,
        order: {
          id: order.id,
          order_number: order.order_number,
          total_amount: parseFloat(order.total_amount),
          currency: order.currency,
        },
      };
    } catch (error) {
      console.error('Error checking if order can be paid:', error);
      return {
        canPay: false,
        reason: 'Failed to validate order',
        message: error.message,
      };
    }
  }

  /**
   * Update order status
   */
  async updateOrderStatus(orderId, status) {
    try {
      const order = await orderRepository.updateOrderStatus(orderId, status);

      if (!order) {
        return {
          success: false,
          error: 'Order not found',
          code: 'ORDER_NOT_FOUND',
        };
      }

      return {
        success: true,
        data: {
          id: order.id,
          order_number: order.order_number,
          status: order.status,
        },
      };
    } catch (error) {
      console.error('Error updating order status:', error);
      return {
        success: false,
        error: 'Failed to update order status',
        message: error.message,
      };
    }
  }

  /**
   * Get expired orders
   */
  async getExpiredOrders() {
    try {
      const orders = await orderRepository.getExpiredPendingOrders();

      return {
        success: true,
        data: orders.map((order) => ({
          id: order.id,
          order_number: order.order_number,
          user_id: order.user_id,
          expires_at: order.expires_at,
        })),
      };
    } catch (error) {
      console.error('Error fetching expired orders:', error);
      return {
        success: false,
        error: 'Failed to fetch expired orders',
        message: error.message,
      };
    }
  }

  /**
   * Bulk expire orders
   */
  async bulkExpireOrders(orderIds) {
    try {
      const count = await orderRepository.bulkUpdateOrderStatus(orderIds, 'EXPIRED');

      return {
        success: true,
        data: {
          expired_count: count,
        },
      };
    } catch (error) {
      console.error('Error expiring orders:', error);
      return {
        success: false,
        error: 'Failed to expire orders',
        message: error.message,
      };
    }
  }
}

export default new OrderService();

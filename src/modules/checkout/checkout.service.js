import checkoutRepository from './checkout.repository.js';
import cartService from '../cart/cart.service.js';
import inventoryService from '../inventory/inventory.service.js';
import { setWithTTL } from '../../utils/redis.js';

const RESERVATION_TTL_MINUTES = parseInt(
  process.env.RESERVATION_TTL_MINUTES || '15'
);

export class CheckoutService {
  /**
   * Process checkout
   *
   * This is the main checkout flow:
   * 1. Validate cart
   * 2. Create order
   * 3. Reserve stock (using SELECT FOR UPDATE)
   * 4. Return payment details
   *
   * @param {string} userId - User ID
   * @returns {Object} Checkout result with order details
   */
  async processCheckout(userId) {
    try {
      // Step 1: Validate cart
      const cartValidation = await cartService.validateCartForCheckout(userId);

      if (!cartValidation.success) {
        return {
          success: false,
          error: cartValidation.error,
          code: cartValidation.code,
          unavailable_items: cartValidation.unavailable_items,
        };
      }

      const cartData = cartValidation.data;

      // Step 2: Prepare items for reservation
      const itemsForReservation = cartData.items.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
      }));

      // Step 3: Pre-check stock availability
      const stockCheck = await inventoryService.canReserveStock(
        itemsForReservation
      );

      if (!stockCheck.canReserve) {
        return {
          success: false,
          error: stockCheck.error,
          code: stockCheck.code,
        };
      }

      // Step 4: Create order
      const { order, orderItems } = await checkoutRepository.createOrder(
        userId,
        cartData.items,
        cartData.total_amount
      );

      // Step 5: Reserve stock (this locks the database rows)
      const reservationResult = await inventoryService.reserveStock(
        order.id,
        itemsForReservation
      );

      if (!reservationResult.success) {
        // If reservation fails, we need to handle this
        // In production, you might want to mark order as failed
        await checkoutRepository.updateOrderStatus(order.id, 'FAILED');
        return {
          success: false,
          error: reservationResult.error,
          code: reservationResult.code || 'RESERVATION_FAILED',
        };
      }

      // Step 6: Clear cart (optional - some systems keep items until payment)
      // await cartService.clearCart(userId);

      // Step 7: Store checkout data in Redis for quick access
      await setWithTTL(
        `checkout:${order.id}`,
        {
          order_id: order.id,
          order_number: order.order_number,
          user_id: userId,
          total_amount: order.total_amount,
          expires_at: order.expires_at,
        },
        RESERVATION_TTL_MINUTES * 60
      );

      return {
        success: true,
        data: {
          order: {
            id: order.id,
            order_number: order.order_number,
            user_id: order.user_id,
            total_amount: parseFloat(order.total_amount),
            currency: order.currency,
            status: order.status,
            created_at: order.created_at,
            expires_at: order.expires_at,
          },
          items: orderItems.map((item) => ({
            id: item.id,
            product_id: item.product_id,
            product_name: item.product_name,
            product_sku: item.product_sku,
            quantity: item.quantity,
            unit_price: parseFloat(item.unit_price),
            total_price: parseFloat(item.total_price),
          })),
          reservation: {
            reserved_until: reservationResult.data.expires_at,
            ttl_minutes: reservationResult.data.ttl_minutes,
          },
        },
        message: 'Checkout successful. Please complete payment.',
      };
    } catch (error) {
      console.error('Checkout error:', error);
      return {
        success: false,
        error: 'Checkout failed',
        message: error.message,
      };
    }
  }

  /**
   * Get checkout status
   */
  async getCheckoutStatus(orderId) {
    try {
      const order = await checkoutRepository.getOrderById(orderId);

      if (!order) {
        return {
          success: false,
          error: 'Order not found',
          code: 'ORDER_NOT_FOUND',
        };
      }

      // Get active reservations
      const reservations = await inventoryService.getActiveReservations(orderId);

      return {
        success: true,
        data: {
          order: {
            id: order.id,
            order_number: order.order_number,
            status: order.status,
            total_amount: parseFloat(order.total_amount),
            created_at: order.created_at,
            expires_at: order.expires_at,
            is_expired: new Date(order.expires_at) < new Date(),
          },
          items: order.items,
          reservations: reservations.data || [],
        },
      };
    } catch (error) {
      console.error('Get checkout status error:', error);
      return {
        success: false,
        error: 'Failed to get checkout status',
        message: error.message,
      };
    }
  }

  /**
   * Cancel checkout and release reservation
   */
  async cancelCheckout(orderId, userId) {
    try {
      const order = await checkoutRepository.getOrderById(orderId);

      if (!order) {
        return {
          success: false,
          error: 'Order not found',
          code: 'ORDER_NOT_FOUND',
        };
      }

      // Verify ownership
      if (order.user_id !== userId) {
        return {
          success: false,
          error: 'Unauthorized',
          code: 'UNAUTHORIZED',
        };
      }

      // Can only cancel pending payment orders
      if (order.status !== 'PENDING_PAYMENT') {
        return {
          success: false,
          error: `Cannot cancel order with status ${order.status}`,
          code: 'INVALID_STATUS',
        };
      }

      // Release reservation
      await inventoryService.releaseReservation(orderId);

      // Update order status
      await checkoutRepository.updateOrderStatus(orderId, 'CANCELLED');

      return {
        success: true,
        message: 'Checkout cancelled successfully',
      };
    } catch (error) {
      console.error('Cancel checkout error:', error);
      return {
        success: false,
        error: 'Failed to cancel checkout',
        message: error.message,
      };
    }
  }

  /**
   * Get user's orders
   */
  async getUserOrders(userId, limit = 50) {
    try {
      const orders = await checkoutRepository.getOrdersByUserId(userId, limit);

      return {
        success: true,
        data: orders.map((order) => ({
          id: order.id,
          order_number: order.order_number,
          status: order.status,
          total_amount: parseFloat(order.total_amount),
          currency: order.currency,
          item_count: order.item_count,
          created_at: order.created_at,
          expires_at: order.expires_at,
        })),
      };
    } catch (error) {
      console.error('Get user orders error:', error);
      return {
        success: false,
        error: 'Failed to get orders',
        message: error.message,
      };
    }
  }

  /**
   * Validate order before payment
   */
  async validateOrderForPayment(orderId) {
    try {
      const checkResult = await checkoutRepository.canPayOrder(orderId);

      if (!checkResult.canPay) {
        return {
          success: false,
          error: checkResult.reason,
          code: 'CANNOT_PAY',
        };
      }

      return {
        success: true,
        data: {
          order_id: checkResult.order.id,
          order_number: checkResult.order.order_number,
          amount: parseFloat(checkResult.order.total_amount),
          currency: checkResult.order.currency,
        },
      };
    } catch (error) {
      console.error('Validate order for payment error:', error);
      return {
        success: false,
        error: 'Failed to validate order',
        message: error.message,
      };
    }
  }
}

export default new CheckoutService();

import paymentRepository from './payment.repository.js';
import orderService from '../order/order.service.js';
import inventoryService from '../inventory/inventory.service.js';
import checkoutRepository from '../checkout/checkout.repository.js';
import { get as redisGet } from '../../utils/redis.js';

export class PaymentService {
  /**
   * Initiate payment for an order
   *
   * Creates a payment record with optional idempotency key
   * to prevent duplicate payments
   */
  async initiatePayment(orderId, options = {}) {
    try {
      const { idempotencyKey, paymentMethod, metadata } = options;

      // Validate order exists and can be paid
      const orderCheck = await orderService.canPayOrder(orderId);

      if (!orderCheck.canPay) {
        return {
          success: false,
          error: orderCheck.reason,
          code: orderCheck.code,
        };
      }

      const order = orderCheck.order;

      // Process payment with idempotency check
      const paymentResult =
        await paymentRepository.processPaymentWithIdempotency(
          orderId,
          order.total_amount,
          {
            idempotencyKey,
            paymentMethod,
            metadata,
          }
        );

      const payment = paymentResult.payment;

      if (paymentResult.isDuplicate) {
        // Return existing payment
        return {
          success: true,
          data: {
            payment_id: payment.id,
            payment_reference: payment.payment_reference,
            order_id: payment.order_id,
            amount: parseFloat(payment.amount),
            currency: payment.currency,
            status: payment.status,
            payment_method: payment.payment_method,
            created_at: payment.created_at,
            completed_at: payment.completed_at,
            is_duplicate: true,
          },
          message: 'Payment already processed with this idempotency key',
        };
      }

      // Return new payment
      return {
        success: true,
        data: {
          payment_id: payment.id,
          payment_reference: payment.payment_reference,
          order_id: payment.order_id,
          amount: parseFloat(payment.amount),
          currency: payment.currency,
          status: payment.status,
          payment_method: payment.payment_method,
          created_at: payment.created_at,
          is_duplicate: false,
        },
        message: 'Payment initiated successfully',
      };
    } catch (error) {
      console.error('Error initiating payment:', error);
      return {
        success: false,
        error: 'Failed to initiate payment',
        message: error.message,
      };
    }
  }

  /**
   * Simulate payment processing
   *
   * In a real system, this would call a payment gateway
   * This is a simulation that randomly succeeds or fails
   */
  async processPayment(orderId, paymentReference, options = {}) {
    try {
      // Get payment by reference
      const payment =
        await paymentRepository.getPaymentByReference(paymentReference);

      if (!payment) {
        return {
          success: false,
          error: 'Payment not found',
          code: 'PAYMENT_NOT_FOUND',
        };
      }

      // Check payment status
      if (payment.status !== 'PENDING') {
        return {
          success: false,
          error: `Payment is already ${payment.status}`,
          code: 'PAYMENT_NOT_PENDING',
          payment_status: payment.status,
        };
      }

      // Verify order matches
      if (payment.order_id !== orderId) {
        return {
          success: false,
          error: 'Payment does not belong to this order',
          code: 'MISMATCH',
        };
      }

      // Simulate payment processing
      // In real system, this would call payment gateway
      const successRate = options.successRate !== undefined ? options.successRate : 0.8;
      const isSuccess = Math.random() < successRate;

      if (isSuccess) {
        // Mark payment as successful
        const result = await paymentRepository.markPaymentSuccess(
          payment.id,
          `GTX-${Date.now()}`
        );

        // Confirm stock reservation
        await inventoryService.confirmReservation(orderId);

        return {
          success: true,
          data: {
            payment_id: result.payment.id,
            payment_reference: result.payment.payment_reference,
            order_id: orderId,
            amount: parseFloat(result.payment.amount),
            currency: result.payment.currency,
            status: result.payment.status,
            gateway_transaction_id: result.payment.gateway_transaction_id,
            completed_at: result.payment.completed_at,
            order_status: result.order?.status,
          },
          message: 'Payment processed successfully',
        };
      } else {
        // Mark payment as failed
        await paymentRepository.markPaymentFailed(
          payment.id,
          'Payment declined by gateway'
        );

        // Release stock reservation
        await inventoryService.releaseReservation(orderId);

        return {
          success: false,
          error: 'Payment failed',
          code: 'PAYMENT_DECLINED',
          payment_reference: paymentReference,
        };
      }
    } catch (error) {
      console.error('Error processing payment:', error);
      return {
        success: false,
        error: 'Failed to process payment',
        message: error.message,
      };
    }
  }

  /**
   * Handle payment webhook/callback
   *
   * Simulates a payment gateway callback
   * This is what would be called by a real payment gateway
   */
  async handlePaymentWebhook(payload) {
    try {
      const {
        payment_reference,
        status,
        gateway_transaction_id,
        amount,
        metadata,
      } = payload;

      // Get payment
      const payment =
        await paymentRepository.getPaymentByReference(payment_reference);

      if (!payment) {
        return {
          success: false,
          error: 'Payment not found',
          code: 'PAYMENT_NOT_FOUND',
        };
      }

      // If payment is already processed, return
      if (payment.status === 'SUCCESS' || payment.status === 'FAILED') {
        return {
          success: true,
          data: {
            payment_id: payment.id,
            payment_reference: payment.payment_reference,
            status: payment.status,
            already_processed: true,
          },
          message: 'Payment already processed',
        };
      }

      // Process webhook based on status
      if (status === 'SUCCESS') {
        // Mark payment as successful
        const result = await paymentRepository.markPaymentSuccess(
          payment.id,
          gateway_transaction_id
        );

        // Confirm stock reservation
        await inventoryService.confirmReservation(payment.order_id);

        return {
          success: true,
          data: {
            payment_id: result.payment.id,
            payment_reference: result.payment.payment_reference,
            order_id: payment.order_id,
            amount: parseFloat(result.payment.amount),
            status: result.payment.status,
            order_status: result.order?.status,
          },
          message: 'Payment webhook processed successfully',
        };
      } else if (status === 'FAILED') {
        // Mark payment as failed
        await paymentRepository.markPaymentFailed(
          payment.id,
          metadata?.reason || 'Payment failed'
        );

        // Release stock reservation
        await inventoryService.releaseReservation(payment.order_id);

        return {
          success: true,
          data: {
            payment_id: payment.id,
            payment_reference: payment.payment_reference,
            status: 'FAILED',
          },
          message: 'Payment failure processed',
        };
      } else {
        return {
          success: false,
          error: 'Invalid payment status',
          code: 'INVALID_STATUS',
        };
      }
    } catch (error) {
      console.error('Error handling payment webhook:', error);
      return {
        success: false,
        error: 'Failed to process webhook',
        message: error.message,
      };
    }
  }

  /**
   * Get payment by ID
   */
  async getPaymentById(paymentId) {
    try {
      const payment = await paymentRepository.getPaymentById(paymentId);

      if (!payment) {
        return {
          success: false,
          error: 'Payment not found',
          code: 'PAYMENT_NOT_FOUND',
        };
      }

      return {
        success: true,
        data: {
          id: payment.id,
          payment_reference: payment.payment_reference,
          order_id: payment.order_id,
          order_number: payment.order_number,
          amount: parseFloat(payment.amount),
          currency: payment.currency,
          status: payment.status,
          payment_method: payment.payment_method,
          gateway_transaction_id: payment.gateway_transaction_id,
          metadata: payment.metadata,
          created_at: payment.created_at,
          updated_at: payment.updated_at,
          completed_at: payment.completed_at,
        },
      };
    } catch (error) {
      console.error('Error fetching payment:', error);
      return {
        success: false,
        error: 'Failed to fetch payment',
        message: error.message,
      };
    }
  }

  /**
   * Get payment by reference
   */
  async getPaymentByReference(reference) {
    try {
      const payment = await paymentRepository.getPaymentByReference(reference);

      if (!payment) {
        return {
          success: false,
          error: 'Payment not found',
          code: 'PAYMENT_NOT_FOUND',
        };
      }

      return {
        success: true,
        data: {
          id: payment.id,
          payment_reference: payment.payment_reference,
          order_id: payment.order_id,
          order_number: payment.order_number,
          amount: parseFloat(payment.amount),
          currency: payment.currency,
          status: payment.status,
          payment_method: payment.payment_method,
          created_at: payment.created_at,
          completed_at: payment.completed_at,
        },
      };
    } catch (error) {
      console.error('Error fetching payment:', error);
      return {
        success: false,
        error: 'Failed to fetch payment',
        message: error.message,
      };
    }
  }

  /**
   * Get payment statistics
   */
  async getPaymentStatistics() {
    try {
      const stats = await paymentRepository.getPaymentStatistics();

      return {
        success: true,
        data: stats,
      };
    } catch (error) {
      console.error('Error fetching payment statistics:', error);
      return {
        success: false,
        error: 'Failed to fetch statistics',
        message: error.message,
      };
    }
  }

  /**
   * Simulate payment gateway response
   *
   * For testing purposes, simulates what a payment gateway
   * would return after processing a payment
   */
  async simulatePaymentResponse(paymentReference, success = true) {
    try {
      const payment =
        await paymentRepository.getPaymentByReference(paymentReference);

      if (!payment) {
        return {
          success: false,
          error: 'Payment not found',
          code: 'PAYMENT_NOT_FOUND',
        };
      }

      // Simulate webhook payload
      const webhookPayload = {
        payment_reference: paymentReference,
        status: success ? 'SUCCESS' : 'FAILED',
        gateway_transaction_id: success ? `GTX-${Date.now()}` : null,
        amount: payment.amount,
        metadata: success
          ? null
          : { reason: 'Payment declined by gateway' },
        processed_at: new Date().toISOString(),
      };

      // Process webhook
      return await this.handlePaymentWebhook(webhookPayload);
    } catch (error) {
      console.error('Error simulating payment response:', error);
      return {
        success: false,
        error: 'Failed to simulate payment response',
        message: error.message,
      };
    }
  }
}

export default new PaymentService();

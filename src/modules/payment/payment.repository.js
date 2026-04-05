import { v4 as uuidv4 } from 'uuid';
import { query, transaction } from '../../db/connection.js';
import * as redis from '../../utils/redis.js';

export class PaymentRepository {
  /**
   * Create payment record
   */
  async createPayment(orderId, amount, { idempotencyKey, paymentMethod, metadata }) {
    const queryText = `
      INSERT INTO payments (
        order_id, payment_reference, idempotency_key,
        amount, currency, payment_method, status, metadata
      )
      VALUES ($1, $2, $3, $4, 'USD', $5, 'PENDING', $6)
      RETURNING *
    `;

    const paymentReference = this.generatePaymentReference();

    const result = await query(queryText, [
      orderId,
      paymentReference,
      idempotencyKey || null,
      amount,
      paymentMethod || null,
      metadata ? JSON.stringify(metadata) : null,
    ]);

    return result.rows[0];
  }

  /**
   * Get payment by ID
   */
  async getPaymentById(paymentId) {
    const queryText = `
      SELECT
        p.*,
        o.order_number,
        o.user_id
      FROM payments p
      INNER JOIN orders o ON p.order_id = o.id
      WHERE p.id = $1
    `;

    const result = await query(queryText, [paymentId]);
    return result.rows[0] || null;
  }

  /**
   * Get payment by reference
   */
  async getPaymentByReference(reference) {
    const queryText = `
      SELECT
        p.*,
        o.order_number,
        o.user_id
      FROM payments p
      INNER JOIN orders o ON p.order_id = o.id
      WHERE p.payment_reference = $1
    `;

    const result = await query(queryText, [reference]);
    return result.rows[0] || null;
  }

  /**
   * Get payment by idempotency key
   */
  async getPaymentByIdempotencyKey(idempotencyKey) {
    const queryText = `
      SELECT
        p.*,
        o.order_number,
        o.user_id
      FROM payments p
      INNER JOIN orders o ON p.order_id = o.id
      WHERE p.idempotency_key = $1
    `;

    const result = await query(queryText, [idempotencyKey]);
    return result.rows[0] || null;
  }

  /**
   * Get payment by order ID
   */
  async getPaymentByOrderId(orderId) {
    const queryText = `
      SELECT * FROM payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1
    `;

    const result = await query(queryText, [orderId]);
    return result.rows[0] || null;
  }

  /**
   * Update payment status
   */
  async updatePaymentStatus(paymentId, status, additionalData = {}) {
    const updates = ['status = $1', 'updated_at = CURRENT_TIMESTAMP'];
    const params = [status];
    let paramIndex = 2;

    if (additionalData.gateway_transaction_id !== undefined) {
      updates.push(`gateway_transaction_id = $${paramIndex}`);
      params.push(additionalData.gateway_transaction_id);
      paramIndex++;
    }

    if (status === 'SUCCESS' || status === 'FAILED') {
      updates.push(`completed_at = $${paramIndex}`);
      params.push(new Date());
      paramIndex++;
    }

    if (additionalData.metadata !== undefined) {
      updates.push(`metadata = $${paramIndex}`);
      params.push(JSON.stringify(additionalData.metadata));
      paramIndex++;
    }

    params.push(paymentId);

    const queryText = `
      UPDATE payments
      SET ${updates.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `;

    const result = await query(queryText, params);
    return result.rows[0] || null;
  }

  /**
   * Check idempotency key using Redis SETNX
   *
   * Returns:
   * - { exists: true, payment: {...} } if key already exists
   * - { exists: false, locked: true } if key was just locked
   * - { exists: false, locked: false } if no idempotency key provided
   */
  async checkIdempotencyWithRedis(idempotencyKey) {
    if (!idempotencyKey) {
      return { exists: false, locked: false };
    }

    // Redis key for idempotency
    const redisKey = `idempotency:${idempotencyKey}`;

    // First, check if we already have the payment data cached (fast path)
    const cachedPayment = await redis.get(redisKey);
    if (cachedPayment && cachedPayment.status !== 'processing') {
      return {
        exists: true,
        payment: cachedPayment,
        fromCache: true,
      };
    }

    // Use SETNX to atomically check and set a processing lock
    const lockValue = JSON.stringify({
      timestamp: Date.now(),
      status: 'processing',
    });

    const wasSet = await redis.setNX(
      redisKey,
      lockValue,
      // TTL: 24 hours to allow for payment completion/retries
      24 * 60 * 60
    );

    if (!wasSet) {
      // Key already exists - check if it's a completed payment or just processing
      const existingValue = await redis.get(redisKey);

      if (existingValue && existingValue.status === 'processing') {
        // Still processing - might be a concurrent request
        // Check database to see if payment actually exists
        const payment = await this.getPaymentByIdempotencyKey(idempotencyKey);

        if (payment) {
          // Payment exists in DB, cache it and return
          await redis.setWithTTL(redisKey, payment, 7 * 24 * 60 * 60);
          return {
            exists: true,
            payment,
            fromCache: false,
          };
        }

        // No payment yet - this is a concurrent request
        return {
          exists: false,
          locked: true,
        };
      }

      // Existing value is a completed payment
      return {
        exists: true,
        payment: existingValue,
        fromCache: true,
      };
    }

    // Key was just set (first time seeing this idempotency key)
    return {
      exists: false,
      locked: false,
    };
  }

  /**
   * Cache payment result in Redis for idempotency
   */
  async cachePaymentResult(idempotencyKey, payment) {
    if (!idempotencyKey) return;

    const redisKey = `idempotency:${idempotencyKey}`;

    await redis.setWithTTL(
      redisKey,
      {
        id: payment.id,
        payment_reference: payment.payment_reference,
        order_id: payment.order_id,
        amount: payment.amount,
        status: payment.status,
        created_at: payment.created_at,
        completed_at: payment.completed_at,
      },
      // Cache for 7 days
      7 * 24 * 60 * 60
    );
  }

  /**
   * Process payment with idempotency check using Redis
   * Returns existing payment if idempotency key matches
   */
  async processPaymentWithIdempotency(orderId, amount, options) {
    return await transaction(async (client) => {
      const { idempotencyKey, paymentMethod, metadata } = options;

      // Check Redis idempotency first (fast path)
      const idempotencyCheck = await this.checkIdempotencyWithRedis(idempotencyKey);

      if (idempotencyCheck.exists) {
        const existingPayment = idempotencyCheck.payment;

        // Verify the order and amount match
        if (existingPayment.order_id !== orderId) {
          throw new Error('Idempotency key already used for a different order');
        }

        if (parseFloat(existingPayment.amount) !== parseFloat(amount)) {
          throw new Error('Idempotency key already used with a different amount');
        }

        // Return existing payment from cache
        return {
          isDuplicate: true,
          payment: existingPayment,
          fromCache: idempotencyCheck.fromCache || false,
        };
      }

      // Double-check in database (race condition protection)
      if (idempotencyKey) {
        const checkQuery = `
          SELECT * FROM payments
          WHERE idempotency_key = $1
          ORDER BY created_at DESC
          LIMIT 1
        `;

        const checkResult = await client.query(checkQuery, [idempotencyKey]);

        if (checkResult.rows.length > 0) {
          const existingPayment = checkResult.rows[0];

          // Verify the order and amount match
          if (existingPayment.order_id !== orderId) {
            throw new Error('Idempotency key already used for a different order');
          }

          if (parseFloat(existingPayment.amount) !== parseFloat(amount)) {
            throw new Error('Idempotency key already used with a different amount');
          }

          // Cache and return existing payment
          await this.cachePaymentResult(idempotencyKey, existingPayment);

          return {
            isDuplicate: true,
            payment: existingPayment,
            fromCache: false,
          };
        }
      }

      // Create new payment
      const createQuery = `
        INSERT INTO payments (
          order_id, payment_reference, idempotency_key,
          amount, currency, payment_method, status, metadata
        )
        VALUES ($1, $2, $3, $4, 'USD', $5, 'PENDING', $6)
        RETURNING *
      `;

      const paymentReference = this.generatePaymentReference();

      const createResult = await client.query(createQuery, [
        orderId,
        paymentReference,
        idempotencyKey || null,
        amount,
        paymentMethod || null,
        metadata ? JSON.stringify(metadata) : null,
      ]);

      // Cache the new payment for idempotency
      if (idempotencyKey) {
        await this.cachePaymentResult(idempotencyKey, createResult.rows[0]);
      }

      return {
        isDuplicate: false,
        payment: createResult.rows[0],
      };
    });
  }

  /**
   * Mark payment as successful
   */
  async markPaymentSuccess(paymentId, gatewayTransactionId = null) {
    return await transaction(async (client) => {
      // Update payment status
      const updatePaymentQuery = `
        UPDATE payments
        SET
          status = 'SUCCESS',
          gateway_transaction_id = $2,
          completed_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
        RETURNING *
      `;

      const paymentResult = await client.query(updatePaymentQuery, [
        paymentId,
        gatewayTransactionId,
      ]);

      const payment = paymentResult.rows[0];

      // Update cache if idempotency key exists
      if (payment.idempotency_key) {
        await this.cachePaymentResult(payment.idempotency_key, payment);
      }

      // Update order status
      const updateOrderQuery = `
        UPDATE orders
        SET status = 'PAID', updated_at = CURRENT_TIMESTAMP
        WHERE id = $1 AND status = 'PENDING_PAYMENT'
        RETURNING *
      `;

      const orderResult = await client.query(updateOrderQuery, [payment.order_id]);

      return {
        payment,
        order: orderResult.rows[0] || null,
      };
    });
  }

  /**
   * Mark payment as failed
   */
  async markPaymentFailed(paymentId, reason = null) {
    return await transaction(async (client) => {
      // Update payment status
      const updatePaymentQuery = `
        UPDATE payments
        SET
          status = 'FAILED',
          completed_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP,
          metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('failure_reason', $2)
        WHERE id = $1
        RETURNING *
      `;

      const paymentResult = await client.query(updatePaymentQuery, [
        paymentId,
        reason,
      ]);

      const payment = paymentResult.rows[0];

      // Update cache if idempotency key exists
      if (payment.idempotency_key) {
        await this.cachePaymentResult(payment.idempotency_key, payment);
      }

      return {
        payment,
      };
    });
  }

  /**
   * Get payment statistics
   */
  async getPaymentStatistics() {
    const queryText = `
      SELECT
        COUNT(*) FILTER (WHERE status = 'PENDING') as pending,
        COUNT(*) FILTER (WHERE status = 'SUCCESS') as success,
        COUNT(*) FILTER (WHERE status = 'FAILED') as failed,
        COUNT(*) FILTER (WHERE status = 'REFUNDED') as refunded,
        COUNT(*) as total_payments,
        COALESCE(SUM(amount) FILTER (WHERE status = 'SUCCESS'), 0) as total_amount
      FROM payments
    `;

    const result = await query(queryText);
    const stats = result.rows[0];

    return {
      pending: parseInt(stats.pending) || 0,
      success: parseInt(stats.success) || 0,
      failed: parseInt(stats.failed) || 0,
      refunded: parseInt(stats.refunded) || 0,
      total_payments: parseInt(stats.total_payments) || 0,
      total_amount: parseFloat(stats.total_amount) || 0,
    };
  }

  /**
   * Generate unique payment reference
   */
  generatePaymentReference() {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 10).toUpperCase();
    return `PAY-${timestamp}-${random}`;
  }
}

export default new PaymentRepository();

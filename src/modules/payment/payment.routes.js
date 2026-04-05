import express from 'express';
import paymentService from './payment.service.js';

const router = express.Router();

/**
 * POST /payments/initiate
 * Initiate payment for an order
 */
router.post('/initiate', async (req, res) => {
  try {
    const { order_id, idempotency_key, payment_method, metadata } = req.body;

    if (!order_id) {
      return res.status(400).json({
        success: false,
        error: 'order_id is required',
      });
    }

    const result = await paymentService.initiatePayment(order_id, {
      idempotencyKey: idempotency_key,
      paymentMethod: payment_method,
      metadata,
    });

    if (result.success) {
      res.status(201).json(result);
    } else {
      const statusCode =
        result.code === 'ORDER_NOT_FOUND' ||
        result.code === 'ORDER_EXPIRED'
          ? 404
          : result.code === 'INVALID_STATUS'
          ? 400
          : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Initiate payment route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * POST /payments/pay
 * Process payment (simulated)
 */
router.post('/pay', async (req, res) => {
  try {
    const { order_id, payment_reference, success_rate } = req.body;

    if (!order_id || !payment_reference) {
      return res.status(400).json({
        success: false,
        error: 'order_id and payment_reference are required',
      });
    }

    const result = await paymentService.processPayment(
      order_id,
      payment_reference,
      { successRate: success_rate }
    );

    if (result.success) {
      res.json(result);
    } else {
      const statusCode =
        result.code === 'PAYMENT_NOT_FOUND' ? 404 : result.code === 'PAYMENT_DECLINED' ? 402 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Process payment route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * POST /payments/webhook
 * Handle payment gateway webhook/callback
 */
router.post('/webhook', async (req, res) => {
  try {
    const webhookPayload = req.body;

    // Basic validation
    if (!webhookPayload.payment_reference || !webhookPayload.status) {
      return res.status(400).json({
        success: false,
        error: 'payment_reference and status are required',
      });
    }

    const result = await paymentService.handlePaymentWebhook(webhookPayload);

    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Payment webhook route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * POST /payments/simulate/:paymentReference
 * Simulate payment gateway response (for testing)
 */
router.post('/simulate/:paymentReference', async (req, res) => {
  try {
    const { success } = req.body;

    const result = await paymentService.simulatePaymentResponse(
      req.params.paymentReference,
      success !== undefined ? success : true
    );

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'PAYMENT_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Simulate payment route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /payments/:paymentId
 * Get payment by ID
 */
router.get('/:paymentId', async (req, res) => {
  try {
    const result = await paymentService.getPaymentById(req.params.paymentId);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'PAYMENT_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Get payment route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /payments/reference/:reference
 * Get payment by reference
 */
router.get('/reference/:reference', async (req, res) => {
  try {
    const result = await paymentService.getPaymentByReference(
      req.params.reference
    );

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'PAYMENT_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Get payment by reference route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /payments/stats
 * Get payment statistics
 */
router.get('/stats', async (req, res) => {
  try {
    const result = await paymentService.getPaymentStatistics();

    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Payment stats route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

export default router;

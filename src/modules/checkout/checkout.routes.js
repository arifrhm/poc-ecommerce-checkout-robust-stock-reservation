import express from 'express';
import checkoutService from './checkout.service.js';

const router = express.Router();

/**
 * POST /checkout
 * Process checkout and create order with stock reservation
 */
router.post('/', async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'default-user';

    const result = await checkoutService.processCheckout(userId);

    if (result.success) {
      // Return 201 Created for successful checkout
      res.status(201).json(result);
    } else {
      const statusCode =
        result.code === 'INSUFFICIENT_STOCK' ||
        result.code === 'EMPTY_CART'
          ? 400
          : result.code === 'RESERVATION_FAILED'
          ? 503
          : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Checkout route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /checkout/:orderId/status
 * Get checkout status
 */
router.get('/:orderId/status', async (req, res) => {
  try {
    const result = await checkoutService.getCheckoutStatus(req.params.orderId);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'ORDER_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Checkout status route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * POST /checkout/:orderId/cancel
 * Cancel checkout and release reservation
 */
router.post('/:orderId/cancel', async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'default-user';

    const result = await checkoutService.cancelCheckout(
      req.params.orderId,
      userId
    );

    if (result.success) {
      res.json(result);
    } else {
      const statusCode =
        result.code === 'ORDER_NOT_FOUND'
          ? 404
          : result.code === 'UNAUTHORIZED'
          ? 403
          : result.code === 'INVALID_STATUS'
          ? 400
          : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Cancel checkout route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /checkout/orders
 * Get user's orders
 */
router.get('/orders', async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'default-user';
    const limit = req.query.limit ? parseInt(req.query.limit) : 50;

    const result = await checkoutService.getUserOrders(userId, limit);

    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Get orders route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

export default router;

import express from 'express';
import orderService from './order.service.js';

const router = express.Router();

/**
 * GET /orders/:id
 * Get order by ID
 */
router.get('/:id', async (req, res) => {
  try {
    const result = await orderService.getOrderById(req.params.id);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'ORDER_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Get order route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /orders/number/:orderNumber
 * Get order by order number
 */
router.get('/number/:orderNumber', async (req, res) => {
  try {
    const result = await orderService.getOrderByNumber(req.params.orderNumber);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'ORDER_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Get order by number route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /orders
 * Get user's orders
 */
router.get('/', async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'default-user';

    const options = {
      limit: req.query.limit ? parseInt(req.query.limit) : 20,
      offset: req.query.offset ? parseInt(req.query.offset) : 0,
      status: req.query.status,
    };

    const result = await orderService.getUserOrders(userId, options);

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

/**
 * GET /orders/stats
 * Get order statistics
 */
router.get('/stats', async (req, res) => {
  try {
    const userId = req.query.user_id || null;

    const result = await orderService.getOrderStatistics(userId);

    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Get order stats route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /orders/:id/payment
 * Get order with payment information
 */
router.get('/:id/payment', async (req, res) => {
  try {
    const result = await orderService.getOrderWithPayment(req.params.id);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'ORDER_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Get order payment route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /orders/counts
 * Get user's order counts by status
 */
router.get('/counts', async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'default-user';

    const result = await orderService.getUserOrderCounts(userId);

    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Get order counts route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * PATCH /orders/:id/status
 * Update order status (admin only)
 */
router.patch('/:id/status', async (req, res) => {
  try {
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({
        success: false,
        error: 'status is required',
      });
    }

    const result = await orderService.updateOrderStatus(req.params.id, status);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'ORDER_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Update order status route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

export default router;

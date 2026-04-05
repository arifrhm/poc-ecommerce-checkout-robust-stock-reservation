import express from 'express';
import inventoryService from './inventory.service.js';

const router = express.Router();

/**
 * GET /inventory/stats
 * Get inventory statistics
 */
router.get('/stats', async (req, res) => {
  try {
    const result = await inventoryService.getInventoryStats();

    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Inventory stats route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * POST /inventory/check
 * Check if stock can be reserved (pre-check)
 */
router.post('/check', async (req, res) => {
  try {
    const { items } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'items array is required',
      });
    }

    const result = await inventoryService.canReserveStock(items);

    if (result.canReserve) {
      res.json({
        success: true,
        can_reserve: true,
        message: 'Stock can be reserved',
      });
    } else {
      const statusCode =
        result.code === 'PRODUCT_NOT_FOUND' ? 404 : result.code === 'INSUFFICIENT_STOCK' ? 400 : 400;
      res.status(statusCode).json({
        success: false,
        can_reserve: false,
        ...result,
      });
    }
  } catch (error) {
    console.error('Inventory check route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /inventory/reservations/:orderId
 * Get active reservations for an order
 */
router.get('/reservations/:orderId', async (req, res) => {
  try {
    const result = await inventoryService.getActiveReservations(
      req.params.orderId
    );

    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Get reservations route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * POST /inventory/process-expired
 * Manually trigger processing of expired reservations
 * This is also done by the background worker
 */
router.post('/process-expired', async (req, res) => {
  try {
    const result = await inventoryService.processExpiredReservations();

    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Process expired route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

export default router;

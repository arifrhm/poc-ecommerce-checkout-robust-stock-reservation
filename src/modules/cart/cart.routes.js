import express from 'express';
import cartService from './cart.service.js';

const router = express.Router();

/**
 * GET /cart
 * Get user's cart
 */
router.get('/', async (req, res) => {
  try {
    // In a real app, userId would come from authentication
    const userId = req.headers['x-user-id'] || 'default-user';

    const result = await cartService.getCart(userId);

    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Cart route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * POST /cart/items
 * Add item to cart
 */
router.post('/items', async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'default-user';
    const { product_id, quantity } = req.body;

    if (!product_id || !quantity) {
      return res.status(400).json({
        success: false,
        error: 'product_id and quantity are required',
      });
    }

    const result = await cartService.addItem(userId, product_id, quantity);

    if (result.success) {
      res.status(201).json(result);
    } else {
      const statusCode =
        result.code === 'PRODUCT_NOT_FOUND'
          ? 404
          : result.code === 'INSUFFICIENT_STOCK'
          ? 400
          : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Add cart item route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * PATCH /cart/items/:itemId
 * Update cart item quantity
 */
router.patch('/items/:itemId', async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'default-user';
    const { quantity } = req.body;

    if (!quantity) {
      return res.status(400).json({
        success: false,
        error: 'quantity is required',
      });
    }

    const result = await cartService.updateItemQuantity(
      userId,
      req.params.itemId,
      quantity
    );

    if (result.success) {
      res.json(result);
    } else {
      const statusCode =
        result.code === 'ITEM_NOT_FOUND' || result.code === 'CART_NOT_FOUND'
          ? 404
          : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Update cart item route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * DELETE /cart/items/:itemId
 * Remove item from cart
 */
router.delete('/items/:itemId', async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'default-user';

    const result = await cartService.removeItem(userId, req.params.itemId);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'ITEM_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Remove cart item route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * DELETE /cart
 * Clear cart
 */
router.delete('/', async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'default-user';

    const result = await cartService.clearCart(userId);

    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Clear cart route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /cart/validate
 * Validate cart for checkout
 */
router.get('/validate', async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'default-user';

    const result = await cartService.validateCartForCheckout(userId);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode =
        result.code === 'EMPTY_CART'
          ? 400
          : result.code === 'INSUFFICIENT_STOCK'
          ? 400
          : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Validate cart route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

export default router;

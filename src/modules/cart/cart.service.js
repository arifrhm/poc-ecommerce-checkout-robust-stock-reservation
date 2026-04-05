import cartRepository from './cart.repository.js';
import productService from '../product/product.service.js';

export class CartService {
  /**
   * Get or create user's cart
   */
  async getCart(userId) {
    try {
      const cart = await cartRepository.getCartWithItems(userId);

      if (!cart) {
        // Create new cart
        const newCart = await cartRepository.findOrCreateByUserId(userId);
        return {
          success: true,
          data: {
            id: newCart.id,
            user_id: newCart.user_id,
            items: [],
            total_items: 0,
            total_amount: 0,
          },
        };
      }

      // Calculate totals
      const totalItems = cart.items.reduce((sum, item) => sum + item.quantity, 0);
      const totalAmount = cart.items.reduce(
        (sum, item) => sum + item.quantity * item.product.price,
        0
      );

      return {
        success: true,
        data: {
          id: cart.id,
          user_id: cart.user_id,
          items: cart.items,
          total_items: totalItems,
          total_amount: parseFloat(totalAmount.toFixed(2)),
        },
      };
    } catch (error) {
      console.error('Error fetching cart:', error);
      return {
        success: false,
        error: 'Failed to fetch cart',
        message: error.message,
      };
    }
  }

  /**
   * Add item to cart
   */
  async addItem(userId, productId, quantity) {
    try {
      // Validate quantity
      if (quantity <= 0) {
        return {
          success: false,
          error: 'Quantity must be greater than 0',
          code: 'INVALID_QUANTITY',
        };
      }

      // Check product exists and has stock
      const productResult = await productService.getProductById(productId);
      if (!productResult.success) {
        return {
          success: false,
          error: 'Product not found',
          code: 'PRODUCT_NOT_FOUND',
        };
      }

      const product = productResult.data;

      // Check if adding quantity exceeds available stock
      // Get current cart to check existing quantity
      const cart = await cartRepository.getCartWithItems(userId);
      const existingItem = cart?.items.find((item) => item.product_id === productId);
      const currentQuantity = existingItem?.quantity || 0;
      const newQuantity = currentQuantity + quantity;

      if (newQuantity > product.available_stock) {
        return {
          success: false,
          error: `Requested quantity exceeds available stock. Available: ${product.available_stock}`,
          code: 'INSUFFICIENT_STOCK',
          available_stock: product.available_stock,
        };
      }

      // Get or create cart
      const userCart = await cartRepository.findOrCreateByUserId(userId);

      // Add item to cart
      const cartItem = await cartRepository.addItem(
        userCart.id,
        productId,
        quantity
      );

      return {
        success: true,
        data: cartItem,
        message: 'Item added to cart',
      };
    } catch (error) {
      console.error('Error adding item to cart:', error);
      return {
        success: false,
        error: 'Failed to add item to cart',
        message: error.message,
      };
    }
  }

  /**
   * Update cart item quantity
   */
  async updateItemQuantity(userId, itemId, quantity) {
    try {
      // Validate quantity
      if (quantity <= 0) {
        return {
          success: false,
          error: 'Quantity must be greater than 0',
          code: 'INVALID_QUANTITY',
        };
      }

      // Get cart to verify ownership and product
      const cart = await cartRepository.getCartWithItems(userId);
      if (!cart) {
        return {
          success: false,
          error: 'Cart not found',
          code: 'CART_NOT_FOUND',
        };
      }

      const item = cart.items.find((i) => i.id === itemId);
      if (!item) {
        return {
          success: false,
          error: 'Item not found in cart',
          code: 'ITEM_NOT_FOUND',
        };
      }

      // Check if new quantity exceeds available stock
      if (quantity > item.product.available_stock) {
        return {
          success: false,
          error: `Requested quantity exceeds available stock. Available: ${item.product.available_stock}`,
          code: 'INSUFFICIENT_STOCK',
          available_stock: item.product.available_stock,
        };
      }

      // Update quantity
      const updatedItem = await cartRepository.updateItemQuantity(itemId, quantity);

      return {
        success: true,
        data: updatedItem,
        message: 'Cart item updated',
      };
    } catch (error) {
      console.error('Error updating cart item:', error);
      return {
        success: false,
        error: 'Failed to update cart item',
        message: error.message,
      };
    }
  }

  /**
   * Remove item from cart
   */
  async removeItem(userId, itemId) {
    try {
      // Get cart to verify ownership
      const cart = await cartRepository.getCartWithItems(userId);
      if (!cart) {
        return {
          success: false,
          error: 'Cart not found',
          code: 'CART_NOT_FOUND',
        };
      }

      const item = cart.items.find((i) => i.id === itemId);
      if (!item) {
        return {
          success: false,
          error: 'Item not found in cart',
          code: 'ITEM_NOT_FOUND',
        };
      }

      await cartRepository.removeItem(itemId);

      return {
        success: true,
        message: 'Item removed from cart',
      };
    } catch (error) {
      console.error('Error removing cart item:', error);
      return {
        success: false,
        error: 'Failed to remove item from cart',
        message: error.message,
      };
    }
  }

  /**
   * Clear cart
   */
  async clearCart(userId) {
    try {
      const cart = await cartRepository.findOrCreateByUserId(userId);
      await cartRepository.clearCart(cart.id);

      return {
        success: true,
        message: 'Cart cleared successfully',
      };
    } catch (error) {
      console.error('Error clearing cart:', error);
      return {
        success: false,
        error: 'Failed to clear cart',
        message: error.message,
      };
    }
  }

  /**
   * Validate cart for checkout
   */
  async validateCartForCheckout(userId) {
    try {
      const cart = await cartRepository.getCartWithItems(userId);

      if (!cart || cart.items.length === 0) {
        return {
          success: false,
          error: 'Cart is empty',
          code: 'EMPTY_CART',
        };
      }

      // Check all items for availability
      const unavailableItems = [];

      for (const item of cart.items) {
        if (item.quantity > item.product.available_stock) {
          unavailableItems.push({
            item_id: item.id,
            product_id: item.product_id,
            product_name: item.product.name,
            requested_quantity: item.quantity,
            available_stock: item.product.available_stock,
          });
        }
      }

      if (unavailableItems.length > 0) {
        return {
          success: false,
          error: 'Some items are no longer available in the requested quantity',
          code: 'INSUFFICIENT_STOCK',
          unavailable_items: unavailableItems,
        };
      }

      // Calculate totals
      const totalAmount = cart.items.reduce(
        (sum, item) => sum + item.quantity * item.product.price,
        0
      );

      return {
        success: true,
        data: {
          cart_id: cart.id,
          items: cart.items.map((item) => ({
            product_id: item.product_id,
            quantity: item.quantity,
            price: item.product.price,
          })),
          total_amount: parseFloat(totalAmount.toFixed(2)),
        },
      };
    } catch (error) {
      console.error('Error validating cart:', error);
      return {
        success: false,
        error: 'Failed to validate cart',
        message: error.message,
      };
    }
  }

  /**
   * Get cart items for checkout process
   */
  async getCartItemsForCheckout(userId) {
    try {
      const cart = await cartRepository.findOrCreateByUserId(userId);
      const items = await cartRepository.getCartItemsForCheckout(cart.id);

      return {
        success: true,
        data: {
          cart_id: cart.id,
          items: items,
        },
      };
    } catch (error) {
      console.error('Error getting cart items for checkout:', error);
      return {
        success: false,
        error: 'Failed to get cart items',
        message: error.message,
      };
    }
  }
}

export default new CartService();

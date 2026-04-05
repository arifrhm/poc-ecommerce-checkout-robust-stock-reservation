import { query } from '../../db/connection.js';

export class CartRepository {
  /**
   * Find or create cart for user
   */
  async findOrCreateByUserId(userId) {
    // First try to find existing cart
    const findQuery = `
      SELECT id, user_id, created_at, updated_at
      FROM carts
      WHERE user_id = $1
    `;

    let result = await query(findQuery, [userId]);

    if (result.rows.length > 0) {
      return result.rows[0];
    }

    // Create new cart if not exists
    const createQuery = `
      INSERT INTO carts (user_id)
      VALUES ($1)
      RETURNING id, user_id, created_at, updated_at
    `;

    result = await query(createQuery, [userId]);
    return result.rows[0];
  }

  /**
   * Get cart with items
   */
  async getCartWithItems(userId) {
    const queryText = `
      SELECT
        c.id as cart_id,
        c.user_id,
        c.created_at as cart_created_at,
        c.updated_at as cart_updated_at,
        ci.id as item_id,
        ci.product_id,
        ci.quantity,
        p.name as product_name,
        p.sku as product_sku,
        p.price as product_price,
        p.image_url as product_image,
        p.available_stock,
        p.reserved_stock,
        p.total_stock
      FROM carts c
      LEFT JOIN cart_items ci ON c.id = ci.cart_id
      LEFT JOIN products p ON ci.product_id = p.id
      WHERE c.user_id = $1
      ORDER BY ci.created_at DESC
    `;

    const result = await query(queryText, [userId]);

    if (result.rows.length === 0) {
      return null;
    }

    // Group items by cart
    const cart = {
      id: result.rows[0].cart_id,
      user_id: result.rows[0].user_id,
      created_at: result.rows[0].cart_created_at,
      updated_at: result.rows[0].cart_updated_at,
      items: [],
    };

    for (const row of result.rows) {
      if (row.item_id) {
        cart.items.push({
          id: row.item_id,
          product_id: row.product_id,
          quantity: row.quantity,
          product: {
            id: row.product_id,
            name: row.product_name,
            sku: row.product_sku,
            price: parseFloat(row.product_price),
            image_url: row.product_image,
            available_stock: row.available_stock,
            reserved_stock: row.reserved_stock,
            total_stock: row.total_stock,
          },
        });
      }
    }

    return cart;
  }

  /**
   * Add item to cart
   */
  async addItem(cartId, productId, quantity) {
    const queryText = `
      INSERT INTO cart_items (cart_id, product_id, quantity)
      VALUES ($1, $2, $3)
      ON CONFLICT (cart_id, product_id)
      DO UPDATE SET
        quantity = cart_items.quantity + EXCLUDED.quantity,
        updated_at = CURRENT_TIMESTAMP
      RETURNING id, cart_id, product_id, quantity, created_at, updated_at
    `;

    const result = await query(queryText, [cartId, productId, quantity]);
    return result.rows[0];
  }

  /**
   * Update cart item quantity
   */
  async updateItemQuantity(itemId, quantity) {
    const queryText = `
      UPDATE cart_items
      SET quantity = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING id, cart_id, product_id, quantity, updated_at
    `;

    const result = await query(queryText, [quantity, itemId]);
    return result.rows[0] || null;
  }

  /**
   * Remove item from cart
   */
  async removeItem(itemId) {
    const queryText = `
      DELETE FROM cart_items
      WHERE id = $1
      RETURNING id, cart_id, product_id
    `;

    const result = await query(queryText, [itemId]);
    return result.rows[0] || null;
  }

  /**
   * Clear cart
   */
  async clearCart(cartId) {
    const queryText = `
      DELETE FROM cart_items
      WHERE cart_id = $1
      RETURNING id
    `;

    const result = await query(queryText, [cartId]);
    return result.rows;
  }

  /**
   * Get cart items for checkout
   */
  async getCartItemsForCheckout(cartId) {
    const queryText = `
      SELECT
        ci.product_id,
        ci.quantity,
        p.name as product_name,
        p.sku as product_sku,
        p.price
      FROM cart_items ci
      INNER JOIN products p ON ci.product_id = p.id
      WHERE ci.cart_id = $1
      ORDER BY ci.created_at
    `;

    const result = await query(queryText, [cartId]);
    return result.rows;
  }

  /**
   * Delete cart
   */
  async deleteCart(cartId) {
    const queryText = `DELETE FROM carts WHERE id = $1 RETURNING id`;
    const result = await query(queryText, [cartId]);
    return result.rows[0] || null;
  }
}

export default new CartRepository();

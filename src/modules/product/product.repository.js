import { query, transaction } from '../../db/connection.js';

export class ProductRepository {
  /**
   * Get all products
   */
  async findAll(filters = {}) {
    let queryText = `
      SELECT
        id, name, description, price, sku,
        available_stock, reserved_stock, total_stock,
        image_url, category, created_at, updated_at
      FROM products
      WHERE 1=1
    `;

    const params = [];
    let paramIndex = 1;

    if (filters.category) {
      queryText += ` AND category = $${paramIndex}`;
      params.push(filters.category);
      paramIndex++;
    }

    if (filters.minPrice !== undefined) {
      queryText += ` AND price >= $${paramIndex}`;
      params.push(filters.minPrice);
      paramIndex++;
    }

    if (filters.maxPrice !== undefined) {
      queryText += ` AND price <= $${paramIndex}`;
      params.push(filters.maxPrice);
      paramIndex++;
    }

    if (filters.onlyAvailable) {
      queryText += ` AND available_stock > 0`;
    }

    queryText += ` ORDER BY created_at DESC`;

    if (filters.limit) {
      queryText += ` LIMIT $${paramIndex}`;
      params.push(filters.limit);
    }

    const result = await query(queryText, params);
    return result.rows;
  }

  /**
   * Get product by ID
   */
  async findById(id) {
    const queryText = `
      SELECT
        id, name, description, price, sku,
        available_stock, reserved_stock, total_stock,
        image_url, category, created_at, updated_at
      FROM products
      WHERE id = $1
    `;

    const result = await query(queryText, [id]);
    return result.rows[0] || null;
  }

  /**
   * Get product by SKU
   */
  async findBySKU(sku) {
    const queryText = `
      SELECT
        id, name, description, price, sku,
        available_stock, reserved_stock, total_stock,
        image_url, category, created_at, updated_at
      FROM products
      WHERE sku = $1
    `;

    const result = await query(queryText, [sku]);
    return result.rows[0] || null;
  }

  /**
   * Create a new product
   */
  async create(productData) {
    const queryText = `
      INSERT INTO products (
        name, description, price, sku,
        available_stock, total_stock,
        image_url, category
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `;

    const params = [
      productData.name,
      productData.description || null,
      productData.price,
      productData.sku,
      productData.available_stock || 0,
      productData.total_stock || productData.available_stock || 0,
      productData.image_url || null,
      productData.category || null,
    ];

    const result = await query(queryText, params);
    return result.rows[0];
  }

  /**
   * Update product
   */
  async update(id, productData) {
    const updates = [];
    const params = [];
    let paramIndex = 1;

    const allowedFields = [
      'name',
      'description',
      'price',
      'sku',
      'image_url',
      'category',
    ];

    for (const field of allowedFields) {
      if (productData[field] !== undefined) {
        updates.push(`${field} = $${paramIndex}`);
        params.push(productData[field]);
        paramIndex++;
      }
    }

    if (updates.length === 0) {
      return this.findById(id);
    }

    params.push(id);

    const queryText = `
      UPDATE products
      SET ${updates.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING *
    `;

    const result = await query(queryText, params);
    return result.rows[0] || null;
  }

  /**
   * Update stock levels
   * Only for administrative stock adjustments
   */
  async updateStock(id, { availableStock, totalStock }) {
    return await transaction(async (client) => {
      const queryText = `
        UPDATE products
        SET
          available_stock = COALESCE($1, available_stock),
          total_stock = COALESCE($2, total_stock),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $3
        RETURNING *
      `;

      const result = await client.query(queryText, [
        availableStock,
        totalStock,
        id,
      ]);

      return result.rows[0] || null;
    });
  }

  /**
   * Delete product
   */
  async delete(id) {
    const queryText = `DELETE FROM products WHERE id = $1 RETURNING id`;
    const result = await query(queryText, [id]);
    return result.rows[0] || null;
  }

  /**
   * Check stock availability for multiple products
   * Returns map of product_id -> available_stock
   */
  async checkAvailability(productIds) {
    if (productIds.length === 0) return {};

    const queryText = `
      SELECT id, available_stock, reserved_stock, total_stock
      FROM products
      WHERE id = ANY($1)
    `;

    const result = await query(queryText, [productIds]);

    const availability = {};
    for (const row of result.rows) {
      availability[row.id] = {
        available: row.available_stock,
        reserved: row.reserved_stock,
        total: row.total_stock,
      };
    }

    return availability;
  }
}

export default new ProductRepository();

import productRepository from './product.repository.js';

export class ProductService {
  /**
   * Get all products with optional filters
   */
  async getAllProducts(filters = {}) {
    try {
      const products = await productRepository.findAll(filters);
      return {
        success: true,
        data: products,
        count: products.length,
      };
    } catch (error) {
      console.error('Error fetching products:', error);
      return {
        success: false,
        error: 'Failed to fetch products',
        message: error.message,
      };
    }
  }

  /**
   * Get product by ID
   */
  async getProductById(id) {
    try {
      const product = await productRepository.findById(id);

      if (!product) {
        return {
          success: false,
          error: 'Product not found',
          code: 'PRODUCT_NOT_FOUND',
        };
      }

      return {
        success: true,
        data: product,
      };
    } catch (error) {
      console.error('Error fetching product:', error);
      return {
        success: false,
        error: 'Failed to fetch product',
        message: error.message,
      };
    }
  }

  /**
   * Get product by SKU
   */
  async getProductBySKU(sku) {
    try {
      const product = await productRepository.findBySKU(sku);

      if (!product) {
        return {
          success: false,
          error: 'Product not found',
          code: 'PRODUCT_NOT_FOUND',
        };
      }

      return {
        success: true,
        data: product,
      };
    } catch (error) {
      console.error('Error fetching product:', error);
      return {
        success: false,
        error: 'Failed to fetch product',
        message: error.message,
      };
    }
  }

  /**
   * Create a new product
   */
  async createProduct(productData, userId = 'system') {
    try {
      // Check if SKU already exists
      const existing = await productRepository.findBySKU(productData.sku);
      if (existing) {
        return {
          success: false,
          error: 'Product with this SKU already exists',
          code: 'DUPLICATE_SKU',
        };
      }

      // Validate stock values
      if (productData.available_stock < 0 || productData.total_stock < 0) {
        return {
          success: false,
          error: 'Stock values cannot be negative',
          code: 'INVALID_STOCK',
        };
      }

      if (productData.available_stock > productData.total_stock) {
        return {
          success: false,
          error: 'Available stock cannot exceed total stock',
          code: 'INVALID_STOCK',
        };
      }

      const product = await productRepository.create(productData);

      return {
        success: true,
        data: product,
        message: 'Product created successfully',
      };
    } catch (error) {
      console.error('Error creating product:', error);
      return {
        success: false,
        error: 'Failed to create product',
        message: error.message,
      };
    }
  }

  /**
   * Update product
   */
  async updateProduct(id, productData) {
    try {
      const existing = await productRepository.findById(id);

      if (!existing) {
        return {
          success: false,
          error: 'Product not found',
          code: 'PRODUCT_NOT_FOUND',
        };
      }

      // If updating SKU, check for duplicates
      if (productData.sku && productData.sku !== existing.sku) {
        const duplicate = await productRepository.findBySKU(productData.sku);
        if (duplicate) {
          return {
            success: false,
            error: 'Product with this SKU already exists',
            code: 'DUPLICATE_SKU',
          };
        }
      }

      const product = await productRepository.update(id, productData);

      return {
        success: true,
        data: product,
        message: 'Product updated successfully',
      };
    } catch (error) {
      console.error('Error updating product:', error);
      return {
        success: false,
        error: 'Failed to update product',
        message: error.message,
      };
    }
  }

  /**
   * Update product stock (admin operation)
   */
  async updateStock(id, stockData) {
    try {
      const existing = await productRepository.findById(id);

      if (!existing) {
        return {
          success: false,
          error: 'Product not found',
          code: 'PRODUCT_NOT_FOUND',
        };
      }

      const { availableStock, totalStock } = stockData;

      // Validate stock values
      if (availableStock !== undefined && availableStock < 0) {
        return {
          success: false,
          error: 'Available stock cannot be negative',
          code: 'INVALID_STOCK',
        };
      }

      if (totalStock !== undefined && totalStock < 0) {
        return {
          success: false,
          error: 'Total stock cannot be negative',
          code: 'INVALID_STOCK',
        };
      }

      // If both provided, validate relationship
      if (
        availableStock !== undefined &&
        totalStock !== undefined &&
        availableStock > totalStock
      ) {
        return {
          success: false,
          error: 'Available stock cannot exceed total stock',
          code: 'INVALID_STOCK',
        };
      }

      // If only available stock provided, ensure it doesn't exceed current total
      if (
        availableStock !== undefined &&
        totalStock === undefined &&
        availableStock + existing.reserved_stock > existing.total_stock
      ) {
        return {
          success: false,
          error: 'Available stock plus reserved stock cannot exceed total stock',
          code: 'INVALID_STOCK',
        };
      }

      const product = await productRepository.updateStock(id, stockData);

      return {
        success: true,
        data: product,
        message: 'Stock updated successfully',
      };
    } catch (error) {
      console.error('Error updating stock:', error);
      return {
        success: false,
        error: 'Failed to update stock',
        message: error.message,
      };
    }
  }

  /**
   * Delete product
   */
  async deleteProduct(id) {
    try {
      const existing = await productRepository.findById(id);

      if (!existing) {
        return {
          success: false,
          error: 'Product not found',
          code: 'PRODUCT_NOT_FOUND',
        };
      }

      // Check if product has reservations
      if (existing.reserved_stock > 0) {
        return {
          success: false,
          error: 'Cannot delete product with active reservations',
          code: 'HAS_RESERVATIONS',
        };
      }

      await productRepository.delete(id);

      return {
        success: true,
        message: 'Product deleted successfully',
      };
    } catch (error) {
      console.error('Error deleting product:', error);
      return {
        success: false,
        error: 'Failed to delete product',
        message: error.message,
      };
    }
  }

  /**
   * Check stock availability for cart items
   */
  async checkCartAvailability(items) {
    try {
      const productIds = items.map((item) => item.product_id);
      const availability = await productRepository.checkAvailability(productIds);

      const unavailableItems = [];

      for (const item of items) {
        const stockInfo = availability[item.product_id];

        if (!stockInfo) {
          unavailableItems.push({
            ...item,
            reason: 'Product not found',
          });
          continue;
        }

        if (stockInfo.available < item.quantity) {
          unavailableItems.push({
            ...item,
            reason: `Insufficient stock. Available: ${stockInfo.available}, Requested: ${item.quantity}`,
            available: stockInfo.available,
          });
        }
      }

      if (unavailableItems.length > 0) {
        return {
          success: false,
          error: 'Some items are unavailable',
          code: 'INSUFFICIENT_STOCK',
          unavailableItems,
        };
      }

      return {
        success: true,
        availability,
      };
    } catch (error) {
      console.error('Error checking cart availability:', error);
      return {
        success: false,
        error: 'Failed to check availability',
        message: error.message,
      };
    }
  }

  /**
   * Get product inventory summary
   */
  async getInventorySummary() {
    try {
      const products = await productRepository.findAll();

      const summary = {
        totalProducts: products.length,
        availableProducts: products.filter((p) => p.available_stock > 0).length,
        outOfStockProducts: products.filter((p) => p.available_stock === 0).length,
        totalInventory: products.reduce((sum, p) => sum + p.total_stock, 0),
        totalAvailable: products.reduce((sum, p) => sum + p.available_stock, 0),
        totalReserved: products.reduce((sum, p) => sum + p.reserved_stock, 0),
        products: products,
      };

      return {
        success: true,
        data: summary,
      };
    } catch (error) {
      console.error('Error fetching inventory summary:', error);
      return {
        success: false,
        error: 'Failed to fetch inventory summary',
        message: error.message,
      };
    }
  }
}

export default new ProductService();

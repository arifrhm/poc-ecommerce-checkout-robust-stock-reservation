import express from 'express';
import productService from './product.service.js';

const router = express.Router();

/**
 * GET /products
 * Get all products with optional filters
 */
router.get('/', async (req, res) => {
  try {
    const filters = {
      category: req.query.category,
      minPrice: req.query.minPrice ? parseFloat(req.query.minPrice) : undefined,
      maxPrice: req.query.maxPrice ? parseFloat(req.query.maxPrice) : undefined,
      onlyAvailable: req.query.onlyAvailable === 'true',
      limit: req.query.limit ? parseInt(req.query.limit) : undefined,
    };

    const result = await productService.getAllProducts(filters);

    if (result.success) {
      res.json({
        success: true,
        data: result.data,
        count: result.count,
      });
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Products route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /products/inventory
 * Get inventory summary
 */
router.get('/inventory', async (req, res) => {
  try {
    const result = await productService.getInventorySummary();

    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (error) {
    console.error('Inventory route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /products/sku/:sku
 * Get product by SKU
 */
router.get('/sku/:sku', async (req, res) => {
  try {
    const result = await productService.getProductBySKU(req.params.sku);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'PRODUCT_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Product by SKU route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * GET /products/:id
 * Get product by ID
 */
router.get('/:id', async (req, res) => {
  try {
    const result = await productService.getProductById(req.params.id);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'PRODUCT_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Product route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * POST /products
 * Create a new product
 */
router.post('/', async (req, res) => {
  try {
    const result = await productService.createProduct(req.body);

    if (result.success) {
      res.status(201).json(result);
    } else {
      const statusCode = result.code === 'DUPLICATE_SKU' ? 409 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Create product route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * PUT /products/:id
 * Update a product
 */
router.put('/:id', async (req, res) => {
  try {
    const result = await productService.updateProduct(req.params.id, req.body);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'PRODUCT_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Update product route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * PATCH /products/:id/stock
 * Update product stock
 */
router.patch('/:id/stock', async (req, res) => {
  try {
    const result = await productService.updateStock(req.params.id, req.body);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'PRODUCT_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Update stock route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

/**
 * DELETE /products/:id
 * Delete a product
 */
router.delete('/:id', async (req, res) => {
  try {
    const result = await productService.deleteProduct(req.params.id);

    if (result.success) {
      res.json(result);
    } else {
      const statusCode = result.code === 'PRODUCT_NOT_FOUND' ? 404 : 400;
      res.status(statusCode).json(result);
    }
  } catch (error) {
    console.error('Delete product route error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message,
    });
  }
});

export default router;

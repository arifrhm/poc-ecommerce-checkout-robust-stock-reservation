import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';

// Load environment variables
dotenv.config();

// Import database and Redis
import { testConnection } from './db/connection.js';
import { connectRedis } from './utils/redis.js';

// Import route modules
import productRoutes from './modules/product/product.routes.js';
import cartRoutes from './modules/cart/cart.routes.js';
import inventoryRoutes from './modules/inventory/inventory.routes.js';
import checkoutRoutes from './modules/checkout/checkout.routes.js';
import orderRoutes from './modules/order/order.routes.js';
import paymentRoutes from './modules/payment/payment.routes.js';

// Create Express app
const app = express();
const PORT = process.env.PORT || 3000;

// ============================================
// MIDDLEWARE
// ============================================

// CORS
app.use(cors());

// Body parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`, {
    body: req.body,
    query: req.query,
    headers: req.headers,
  });
  next();
});

// Response time middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// ============================================
// ROUTES
// ============================================

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
  });
});

// API info
app.get('/', (req, res) => {
  res.json({
    name: 'POC E-commerce Checkout API',
    version: '1.0.0',
    description: 'Proof of Concept: E-commerce checkout system with robust stock reservation',
    warning: 'NOT FOR PRODUCTION USE',
    endpoints: {
      products: '/products',
      cart: '/cart',
      inventory: '/inventory',
      checkout: '/checkout',
      orders: '/orders',
      payments: '/payments',
      health: '/health',
    },
    documentation: 'See README.md for API documentation',
  });
});

// Mount routes
app.use('/products', productRoutes);
app.use('/cart', cartRoutes);
app.use('/inventory', inventoryRoutes);
app.use('/checkout', checkoutRoutes);
app.use('/orders', orderRoutes);
app.use('/payments', paymentRoutes);

// ============================================
// ERROR HANDLING
// ============================================

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Not found',
    code: 'NOT_FOUND',
    path: req.path,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);

  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Internal server error',
    code: err.code || 'INTERNAL_ERROR',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// ============================================
// SERVER STARTUP
// ============================================

async function startServer() {
  try {
    // Test database connection
    console.log('Testing database connection...');
    await testConnection();

    // Connect to Redis
    console.log('Connecting to Redis...');
    await connectRedis();

    // Start server
    app.listen(PORT, () => {
      console.log(`
╔══════════════════════════════════════════════════════════╗
║  POC E-commerce Checkout API                            ║
║  ─────────────────────────────────────────────────────  ║
║  Server running on http://localhost:${PORT}              ║
║  Environment: ${process.env.NODE_ENV || 'development'}                    ║
║                                                          ║
║  ⚠️  WARNING: This is a Proof of Concept               ║
║  NOT for production use                                ║
╚══════════════════════════════════════════════════════════╝

Available endpoints:
  GET  /health          - Health check
  GET  /                - API information
  GET  /products        - List products
  POST /cart/items      - Add to cart
  POST /checkout        - Process checkout
  POST /payments/pay    - Process payment
  GET  /orders/:id      - Get order details

See README.md for full API documentation
      `);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('\nSIGINT received, shutting down gracefully...');
  process.exit(0);
});

// Start the server
startServer();

export default app;

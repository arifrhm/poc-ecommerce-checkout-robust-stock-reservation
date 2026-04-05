-- ============================================
-- POC E-commerce Checkout System
-- Database Indexes
-- ============================================

-- ============================================
-- PRODUCTS INDEXES
-- ============================================

-- For product search by name
CREATE INDEX idx_products_name ON products(name);

-- For product search by SKU
CREATE INDEX idx_products_sku ON products(sku);

-- For product search by category
CREATE INDEX idx_products_category ON products(category);

-- For finding available products
CREATE INDEX idx_products_available_stock ON products(available_stock)
  WHERE available_stock > 0;

-- ============================================
-- CARTS INDEXES
-- ============================================

-- For finding user's cart
CREATE INDEX idx_carts_user_id ON carts(user_id);

-- ============================================
-- CART ITEMS INDEXES
-- ============================================

-- For getting cart items
CREATE INDEX idx_cart_items_cart_id ON cart_items(cart_id);

-- For finding where products are in carts
CREATE INDEX idx_cart_items_product_id ON cart_items(product_id);

-- ============================================
-- ORDERS INDEXES
-- ============================================

-- For finding user's orders
CREATE INDEX idx_orders_user_id ON orders(user_id);

-- For finding orders by status
CREATE INDEX idx_orders_status ON orders(status);

-- For finding orders by order number
CREATE INDEX idx_orders_order_number ON orders(order_number);

-- For finding expired orders (important for cleanup)
CREATE INDEX idx_orders_expires_at ON orders(expires_at)
  WHERE status = 'PENDING_PAYMENT';

-- For finding pending payment orders
CREATE INDEX idx_orders_pending_payment ON orders(id, status)
  WHERE status = 'PENDING_PAYMENT';

-- ============================================
-- ORDER ITEMS INDEXES
-- ============================================

-- For getting order items
CREATE INDEX idx_order_items_order_id ON order_items(order_id);

-- ============================================
-- STOCK RESERVATIONS INDEXES
-- ============================================

-- For finding reservations by order
CREATE INDEX idx_stock_reservations_order_id ON stock_reservations(order_id);

-- For finding reservations by product
CREATE INDEX idx_stock_reservations_product_id ON stock_reservations(product_id);

-- For finding reservations by status
CREATE INDEX idx_stock_reservations_status ON stock_reservations(status);

-- Critical: Finding expired reservations
CREATE INDEX idx_stock_reservations_expires_at ON stock_reservations(expires_at)
  WHERE status = 'ACTIVE';

-- For cleanup worker: find expired active reservations
CREATE INDEX idx_stock_reservations_expired_cleanup ON stock_reservations(expires_at, status)
  WHERE status = 'ACTIVE';

-- ============================================
-- PAYMENTS INDEXES
-- ============================================

-- For finding payment by order
CREATE INDEX idx_payments_order_id ON payments(order_id);

-- For finding payment by reference
CREATE INDEX idx_payments_payment_reference ON payments(payment_reference);

-- For idempotency checks
CREATE INDEX idx_payments_idempotency_key ON payments(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- For finding payments by status
CREATE INDEX idx_payments_status ON payments(status);

-- ============================================
-- COMPOSITE INDEXES
-- ============================================

-- For checkout flow: verify product availability and lock rows
CREATE INDEX idx_products_stock_lock ON products(id, available_stock)
  WHERE available_stock > 0;

-- For order lookup with payment status
CREATE INDEX idx_orders_payment_lookup ON orders(id, status, expires_at);

-- For reservation release on payment completion
CREATE INDEX idx_stock_reservations_release ON stock_reservations(order_id, product_id, status)
  WHERE status = 'ACTIVE';

-- ============================================
-- PARTIAL INDEXES FOR PERFORMANCE
-- ============================================

-- Active stock reservations (most common query)
CREATE INDEX idx_active_reservations ON stock_reservations(product_id, quantity)
  WHERE status = 'ACTIVE';

-- Pending payment orders
CREATE INDEX idx_pending_orders_expiring ON orders(expires_at, id)
  WHERE status = 'PENDING_PAYMENT';

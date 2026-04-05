# POC: E-commerce Checkout System with Stock Reservation

A comprehensive Proof of Concept demonstrating a robust e-commerce checkout system that prevents overselling through intelligent stock reservation mechanisms, similar to platforms like Shopee, Lazada, or Amazon.

## ⚠️ IMPORTANT DISCLAIMER

**THIS IS A PROOF OF CONCEPT ONLY.**

- **NOT** production-ready
- **NOT** intended for commercial use
- **NOT** a complete e-commerce solution
- Designed for learning, experimentation, and demonstration purposes only
- See LICENSE file for complete usage restrictions

---

## 📋 Table of Contents

- [Problem Statement](#problem-statement)
- [Solution Approach](#solution-approach)
- [Architecture](#architecture)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Installation](#installation)
- [API Usage](#api-usage)
- [Flows Explained](#flows-explained)
- [Testing](#testing)
- [Limitations](#limitations)

---

## 🎯 Problem Statement

In high-traffic e-commerce systems, a common problem is **overselling** - when more customers purchase a product than the available inventory.

### Traditional Approach (Flawed):

```
User adds to cart → User checks out → Payment processed → Stock deducted
```

**Problem**: During the time between "add to cart" and "payment completion", multiple users can complete the checkout, leading to overselling when inventory is insufficient.

### Real-World Example:
```
Available Stock: 5 units

User A: Adds 5 to cart → Checks out → Payment processing...
User B: Adds 5 to cart → Checks out → Payment processing...

Both payments succeed! Now we've sold 10 units but only have 5.
```

---

## ✨ Solution Approach

This PoC implements a **Stock Reservation System** that:

1. **Reserves stock at checkout time** - NOT at payment time
2. **Uses database row locking** (`SELECT FOR UPDATE`) to prevent race conditions
3. **Implements TTL-based auto-release** - Expired reservations are automatically released
4. **Separates available_stock from reserved_stock** for better inventory tracking

### Stock Management Model:

```
total_stock = available_stock + reserved_stock + sold_stock

available_stock: Can be purchased (visible to users)
reserved_stock: Locked for pending orders (not visible to users)
sold_stock: Permanently sold and removed
```

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         API Layer (Express)                         │
├─────────────────────────────────────────────────────────────────────┤
│  Products  │   Cart    │  Checkout  │  Orders   │  Payments        │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│                         Service Layer                               │
│  ┌─────────────────┐  ┌────────────────────────────────────────┐   │
│  │ Inventory Service│  │         Stock Reservation Logic        │   │
│  │ - Reserve Stock │  │  - SELECT FOR UPDATE                   │   │
│  │ - Confirm Stock │  │  - Transaction Management              │   │
│  │ - Release Stock │  │  - Concurrency Control                 │   │
│  └─────────────────┘  └────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│                         Data Layer                                  │
│  ┌──────────────────┐           ┌──────────────────┐               │
│  │   PostgreSQL     │           │      Redis       │               │
│  │  - Products      │           │  - TTL Cache     │               │
│  │  - Orders        │           │  - Session Data  │               │
│  │  - Reservations  │           │  - Locks         │               │
│  │  - Payments      │           └──────────────────┘               │
│  └──────────────────┘                                              │
└─────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────┐
│                    Background Workers                              │
│  ┌──────────────────────────────────────────────────────────┐      │
│  │         Reservation Expiration Worker                     │      │
│  │  - Runs every minute                                      │      │
│  │  - Finds expired reservations                             │      │
│  │  - Releases stock back to available                        │      │
│  │  - Marks orders as EXPIRED                                │      │
│  └──────────────────────────────────────────────────────────┘      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🚀 Features

### Core Functionality

- ✅ **Product Management** - CRUD operations for products
- ✅ **Shopping Cart** - Add, update, remove items
- ✅ **Stock Reservation** - Lock inventory at checkout
- ✅ **Checkout Process** - Create orders with reserved stock
- ✅ **Payment Simulation** - Fake payment gateway with callbacks
- ✅ **Idempotent Payments** - Prevent duplicate payment processing
- ✅ **Auto-Expiration** - Background worker releases expired reservations
- ✅ **Concurrent Request Handling** - Database-level locking prevents race conditions

### Technical Highlights

- **SELECT FOR UPDATE** - Row-level locking during reservation
- **Database Transactions** - ACID compliance for critical operations
- **Redis TTL** - Fast expiration tracking
- **Repository Pattern** - Clean separation of concerns
- **Idempotency Keys** - Safe payment retries
- **Background Workers** - Cron-based cleanup jobs

---

## 🛠️ Tech Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Runtime** | Node.js 18+ | Server runtime |
| **Framework** | Express.js | API framework |
| **Database** | PostgreSQL 15 | Primary data store |
| **Cache** | Redis 7 | TTL and caching |
| **Containerization** | Docker + Compose | Local development |
| **Language** | JavaScript (ES Modules) | Application code |

---

## 📦 Installation

### Prerequisites

- Docker and Docker Compose installed
- Node.js 18+ (if running outside Docker)

### Quick Start with Docker

```bash
# Clone the repository
git clone <repository-url>
cd poc-ecommerce-checkout-robust-stock-reservation

# Start all services (PostgreSQL, Redis, App, Worker)
docker-compose up -d

# Wait for services to be healthy (check with docker-compose ps)

# Seed sample data
docker-compose exec app npm run seed

# View logs
docker-compose logs -f app
```

### Manual Setup (without Docker)

```bash
# Install dependencies
npm install

# Start PostgreSQL and Redis (requires local instances)
# Update .env with your connection details

# Run database migrations
psql -U postgres -d poc_ecommerce -f src/db/schema.sql
psql -U postgres -d poc_ecommerce -f src/db/indexes.sql

# Seed sample data
npm run seed

# Start the application
npm start

# In another terminal, start the worker
npm run worker
```

### Environment Variables

Create a `.env` file:

```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=poc_ecommerce
DB_USER=pocuser
DB_PASSWORD=pocpassword

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# Server
PORT=3000
NODE_ENV=development

# Reservation
RESERVATION_TTL_MINUTES=15
```

---

## 🔌 API Usage

### Base URL
```
http://localhost:3000
```

### Main Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/products` | List all products |
| GET | `/products/:id` | Get product details |
| POST | `/cart/items` | Add item to cart |
| GET | `/cart` | Get user's cart |
| POST | `/checkout` | Process checkout (reserves stock) |
| GET | `/orders/:id` | Get order details |
| POST | `/payments/initiate` | Initiate payment |
| POST | `/payments/pay` | Process payment (simulated) |
| GET | `/inventory/stats` | Get inventory statistics |

---

## 📖 Flows Explained

### 1. Checkout & Reservation Flow

```
┌─────────┐    ┌─────────┐    ┌──────────┐    ┌─────────┐    ┌─────────┐
│   User  │ -> │   Cart  │ -> │ Checkout │ -> │ Reserve │ -> │  Order  │
└─────────┘    └─────────┘    └──────────┘    └─────────┘    └─────────┘
                                           │
                                           ├─► SELECT FOR UPDATE (lock product rows)
                                           ├─► Deduct from available_stock
                                           ├─► Add to reserved_stock
                                           ├─► Create reservation with TTL (15 min)
                                           └─► Return order with payment details
```

### 2. Payment Success Flow

```
┌─────────┐    ┌──────────┐    ┌─────────┐    ┌─────────┐
│ Payment │ -> │ Webhook  │ -> │ Confirm │ -> │ PAID    │
│ Success │    │ Received │    │ Stock   │         │ Order  │
└─────────┘    └──────────┘    └─────────┘    └─────────┘
                                    │
                                    ├─► Permanently reduce reserved_stock
                                    ├─► Permanently reduce total_stock
                                    └─► Mark reservation as CONFIRMED
```

### 3. Payment Failure Flow

```
┌─────────┐    ┌──────────┐    ┌─────────┐    ┌─────────┐
│ Payment │ -> │ Webhook  │ -> │ Release │ -> │ FAILED  │
│ Failed  │    │ Received │    │ Stock   │         │ Order  │
└─────────┘    └──────────┘    └─────────┘    └─────────┘
                                    │
                                    ├─► Return reserved_stock to available_stock
                                    ├─► Reset reserved_stock to 0
                                    └─► Mark reservation as RELEASED
```

### 4. Reservation Expiration Flow

```
┌─────────────┐    ┌──────────────┐    ┌─────────┐    ┌──────────┐
│   Cron Job  │ -> │ Find         │ -> │ Release │ -> │ EXPIRED  │
│ (every min) │    │ Expired      │    │ Stock   │    │ Orders   │
└─────────────┘    │ Reservations │    └─────────┘    └──────────┘
                   └──────────────┘           │
                                             ├─► Return reserved_stock to available_stock
                                             ├─► Reset reserved_stock to 0
                                             └─► Mark reservations as EXPIRED
```

### 5. Idempotent Payment Flow

```
┌─────────┐    ┌──────────────┐    ┌────────────┐    ┌──────────┐
│ Payment │ -> │ Check        │ -> │ Process    │ -> │ Response │
│ Request │    │ Idempotency  │    │ Payment    │    │          │
└─────────┘    └──────────────┘    └────────────┘    └──────────┘
                      │
                      ├─► Key exists?
                      │   ├─ Yes → Return existing payment (don't charge again)
                      │   └─ No  → Create new payment, process normally
                      │
                      └─► Prevents duplicate charges from retries
```

---

## 🧪 Testing

### Using Postman

1. Import the provided `postman_collection.json`
2. Set up environment variables:
   - `baseUrl`: `http://localhost:3000`
   - `userId`: Any string (e.g., "test-user-1")
3. Run requests in order:
   - Get Products
   - Add to Cart
   - Process Checkout
   - Get Order Details
   - Initiate Payment
   - Process Payment

### Manual Testing with cURL

```bash
# 1. Get products
curl http://localhost:3000/products

# 2. Add to cart
curl -X POST http://localhost:3000/cart/items \
  -H "Content-Type: application/json" \
  -H "x-user-id: test-user" \
  -d '{"product_id":"<product-id>","quantity":2}'

# 3. Process checkout
curl -X POST http://localhost:3000/checkout \
  -H "Content-Type: application/json" \
  -H "x-user-id: test-user"

# 4. Initiate payment (use order_id from step 3)
curl -X POST http://localhost:3000/payments/initiate \
  -H "Content-Type: application/json" \
  -d '{"order_id":"<order-id>","idempotency_key":"test-123"}'

# 5. Process payment (use payment_reference from step 4)
curl -X POST http://localhost:3000/payments/pay \
  -H "Content-Type: application/json" \
  -d '{"order_id":"<order-id>","payment_reference":"<payment-reference>"}'
```

### Load Testing

Test concurrent checkouts to verify no overselling:

```bash
# Using the provided concurrent checkout requests
# Send all 3 checkout requests simultaneously
# All should succeed if stock is sufficient
# Some should fail if stock is limited

# After completion, check inventory stats
curl http://localhost:3000/inventory/stats
```

---

## ⚠️ Limitations

As a Proof of Concept, this system has several limitations:

### Security
- No authentication/authorization implemented
- No rate limiting
- No input validation on some endpoints
- No CORS configuration for production

### Functionality
- No user management
- No product images storage
- No shipping calculation
- No tax calculation
- No refunds/returns
- No order modifications
- No notifications
- No analytics

### Scalability
- No distributed locking (single database)
- No message queue for async operations
- No caching strategy beyond Redis
- No database sharding/partitioning

### Production Readiness
- No comprehensive error handling
- No monitoring/alerting
- No health checks beyond basic endpoint
- No graceful shutdown handling
- No database migrations management
- No automated testing

### Missing Features
- No search functionality
- No product categories filtering
- No discount codes
- No gift cards
- No multiple payment methods
- No saved addresses
- No wishlist
- No reviews/ratings

---

## 📊 Database Schema

### Key Tables

```sql
products
  - id, name, sku, price
  - available_stock (can be purchased)
  - reserved_stock (locked for pending orders)
  - total_stock (total inventory)

orders
  - id, order_number, user_id, status
  - total_amount, expires_at

stock_reservations
  - id, order_id, product_id, quantity
  - status (ACTIVE, CONFIRMED, RELEASED, EXPIRED)
  - expires_at

payments
  - id, order_id, payment_reference
  - idempotency_key (for deduplication)
  - status, amount
```

---

## 🔍 Sequence Diagram: Complete Checkout Flow

```
User          API          InventoryService      Database       Worker
 │             │                │                 │              │
 ├─ Add to Cart                 │                 │              │
 │───────────>│                 │                 │              │
 │<───────────┤                 │                 │              │
 │             │                │                 │              │
 ├─ Process Checkout            │                 │              │
 │───────────>│                 │                 │              │
 │             ├─ Begin Transaction             │              │
 │             │──────────────>│                 │              │
 │             │                ├─ SELECT FOR UPDATE             │
 │             │                │──────────────>│              │
 │             │                │<──────────────│              │
 │             │                ├─ Update stocks                │
 │             │                │──────────────>│              │
 │             │                │<──────────────│              │
 │             │                ├─ Create reservation            │
 │             │                │──────────────>│              │
 │             │                │<──────────────│              │
 │             │<──────────────│                 │              │
 │<───────────┤                │                 │              │
 │             │                │                 │              │
 ├─ Initiate Payment            │                 │              │
 │───────────>│                 │                 │              │
 │<───────────┤                │                 │              │
 │             │                │                 │              │
 ├─ Complete Payment            │                 │              │
 │───────────>│                 │                 │              │
 │             ├─ Confirm Reservation             │              │
 │             │──────────────>│                 │              │
 │             │                ├─ Update stocks (permanent)     │
 │             │                │──────────────>│              │
 │             │                │<──────────────│              │
 │             │<──────────────│                 │              │
 │<───────────┤                │                 │              │
 │             │                │                 │              │
 │             │                │         (Time passes - TTL)     │
 │             │                │                 │              │
 │             │                │                 │    ┌─────────┐
 │             │                │                 │    │ Check   │
 │             │                │                 │<───│Expired  │
 │             │                │                 │    │Reservations
 │             │                │                 │    └─────────┘
```

---

## 📝 License

**Personal Use Only License**

See [LICENSE](LICENSE) file for complete terms.

**Summary:**
- ✅ Free for personal and educational use
- ✅ Modifications allowed for personal use
- ❌ Commercial use is STRICTLY PROHIBITED
- ❌ No warranty provided

---

## 🤝 Contributing

This is a personal PoC project. Contributions are not accepted, but feel free to fork and modify for your own learning.

---

## 📧 Contact

For questions about this PoC, please open an issue in the repository.

---

## 🙏 Acknowledgments

This PoC demonstrates common patterns used in e-commerce systems:
- Database row locking for concurrency control
- TTL-based resource cleanup
- Idempotency for safe retries
- Repository pattern for clean architecture

Inspired by real-world systems at companies like Shopee, Lazada, Amazon, etc.

---

**Remember: This is a learning tool, not production software!**

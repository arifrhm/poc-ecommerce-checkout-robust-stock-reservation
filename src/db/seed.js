import dotenv from 'dotenv';
import { query } from './connection.js';

// Load environment variables
dotenv.config();

/**
 * Seed database with sample data
 */

const sampleProducts = [
  {
    name: 'Wireless Bluetooth Headphones',
    description: 'Premium noise-cancelling wireless headphones with 30-hour battery life',
    price: 149.99,
    sku: 'WBH-001',
    available_stock: 50,
    total_stock: 100,
    category: 'Electronics',
    image_url: 'https://example.com/images/headphones.jpg',
  },
  {
    name: 'USB-C Charging Cable (2m)',
    description: 'Braided nylon USB-C charging cable with fast charging support',
    price: 19.99,
    sku: 'UCC-002',
    available_stock: 200,
    total_stock: 500,
    category: 'Accessories',
    image_url: 'https://example.com/images/cable.jpg',
  },
  {
    name: 'Portable Power Bank 20000mAh',
    description: 'High-capacity power bank with Quick Charge 3.0 and USB-C PD',
    price: 49.99,
    sku: 'PPB-003',
    available_stock: 75,
    total_stock: 150,
    category: 'Electronics',
    image_url: 'https://example.com/images/powerbank.jpg',
  },
  {
    name: 'Laptop Stand - Aluminum',
    description: 'Ergonomic aluminum laptop stand with adjustable height and angle',
    price: 39.99,
    sku: 'LSA-004',
    available_stock: 30,
    total_stock: 50,
    category: 'Accessories',
    image_url: 'https://example.com/images/laptopstand.jpg',
  },
  {
    name: 'Mechanical Keyboard - RGB',
    description: 'Gaming mechanical keyboard with RGB backlighting and Cherry MX switches',
    price: 129.99,
    sku: 'MKR-005',
    available_stock: 25,
    total_stock: 40,
    category: 'Electronics',
    image_url: 'https://example.com/images/keyboard.jpg',
  },
  {
    name: 'Wireless Mouse - Ergonomic',
    description: 'Ergonomic wireless mouse with precision tracking and silent clicks',
    price: 34.99,
    sku: 'WME-006',
    available_stock: 100,
    total_stock: 200,
    category: 'Accessories',
    image_url: 'https://example.com/images/mouse.jpg',
  },
  {
    name: 'USB Hub 7-Port with Power Adapter',
    description: 'High-speed USB 3.0 hub with 7 ports and individual power switches',
    price: 29.99,
    sku: 'UHB-007',
    available_stock: 60,
    total_stock: 100,
    category: 'Accessories',
    image_url: 'https://example.com/images/usbhub.jpg',
  },
  {
    name: 'Webcam 1080p HD',
    description: 'Full HD webcam with auto-focus and built-in microphone',
    price: 59.99,
    sku: 'WC-008',
    available_stock: 40,
    total_stock: 80,
    category: 'Electronics',
    image_url: 'https://example.com/images/webcam.jpg',
  },
  {
    name: 'Smart Watch - Fitness Tracker',
    description: 'Smartwatch with heart rate monitor, GPS, and 7-day battery life',
    price: 199.99,
    sku: 'SW-009',
    available_stock: 20,
    total_stock: 30,
    category: 'Wearables',
    image_url: 'https://example.com/images/smartwatch.jpg',
  },
  {
    name: 'Laptop Sleeve - 15 inch',
    description: 'Padded laptop sleeve with water-resistant exterior',
    price: 24.99,
    sku: 'LSL-010',
    available_stock: 150,
    total_stock: 300,
    category: 'Accessories',
    image_url: 'https://example.com/images/laptopsleeve.jpg',
  },
  {
    name: 'Desk Mat - XL Size',
    description: 'Extra-large desk mat with smooth surface for mouse and keyboard',
    price: 19.99,
    sku: 'DM-011',
    available_stock: 80,
    total_stock: 150,
    category: 'Accessories',
    image_url: 'https://example.com/images/deskmart.jpg',
  },
  {
    name: 'Monitor Light Bar',
    description: 'LED monitor light bar with adjustable brightness and color temperature',
    price: 44.99,
    sku: 'MLB-012',
    available_stock: 35,
    total_stock: 60,
    category: 'Lighting',
    image_url: 'https://example.com/images/lightbar.jpg',
  },
  {
    name: 'Cable Management Kit',
    description: 'Complete cable management solution with ties, clips, and organizer',
    price: 16.99,
    sku: 'CMK-013',
    available_stock: 120,
    total_stock: 250,
    category: 'Accessories',
    image_url: 'https://example.com/images/cablekit.jpg',
  },
  {
    name: 'Noise-Cancelling Earbuds',
    description: 'True wireless earbuds with active noise cancellation',
    price: 179.99,
    sku: 'NCE-014',
    available_stock: 45,
    total_stock: 80,
    category: 'Electronics',
    image_url: 'https://example.com/images/earbuds.jpg',
  },
  {
    name: 'Tablet Stand - Adjustable',
    description: 'Universal tablet stand with adjustable angle and height',
    price: 27.99,
    sku: 'TS-015',
    available_stock: 55,
    total_stock: 100,
    category: 'Accessories',
    image_url: 'https://example.com/images/tabletstand.jpg',
  },
];

async function seedDatabase() {
  try {
    console.log('Starting database seeding...');

    // Clear existing products (optional, for clean slate)
    console.log('Clearing existing products...');
    await query('DELETE FROM stock_reservations');
    await query('DELETE FROM order_items');
    await query('DELETE FROM orders');
    await query('DELETE FROM payments');
    await query('DELETE FROM cart_items');
    await query('DELETE FROM carts');
    await query('DELETE FROM products');

    // Insert sample products
    console.log('Inserting sample products...');
    for (const product of sampleProducts) {
      await query(
        `INSERT INTO products (
          name, description, price, sku,
          available_stock, total_stock,
          image_url, category
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          product.name,
          product.description,
          product.price,
          product.sku,
          product.available_stock,
          product.total_stock,
          product.image_url,
          product.category,
        ]
      );
      console.log(`  ✓ Inserted: ${product.name} (${product.sku})`);
    }

    // Get product count
    const result = await query('SELECT COUNT(*) as count FROM products');
    const count = result.rows[0].count;

    console.log(`\n✓ Database seeded successfully with ${count} products\n`);

    console.log('Sample products available:');
    console.log('  - Electronics (headphones, earbuds, smartwatch, etc.)');
    console.log('  - Accessories (cables, stands, hubs, etc.)');
    console.log('  - Lighting (monitor light bar)');
    console.log('  - Wearables (fitness tracker)');
    console.log('\nYou can now start the application and test the checkout flow!\n');
  } catch (error) {
    console.error('Error seeding database:', error);
    process.exit(1);
  }
}

// Run seed if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  seedDatabase().then(() => {
    process.exit(0);
  });
}

export default seedDatabase;

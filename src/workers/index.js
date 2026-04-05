import dotenv from 'dotenv';
import { testConnection } from '../db/connection.js';
import { connectRedis } from '../utils/redis.js';
import reservationWorker from './reservation.worker.js';

// Load environment variables
dotenv.config();

/**
 * Worker Entry Point
 *
 * Starts the background workers for:
 * - Reservation expiration handling
 */

async function main() {
  console.log('Starting workers...');

  try {
    // Test database connection
    console.log('Connecting to database...');
    await testConnection();

    // Connect to Redis
    console.log('Connecting to Redis...');
    await connectRedis();

    // Start reservation worker
    console.log('Starting reservation worker...');
    reservationWorker.start();

    console.log('Workers started successfully');
    console.log('Press Ctrl+C to stop');

    // Handle graceful shutdown
    process.on('SIGINT', () => {
      console.log('\nShutting down workers...');
      reservationWorker.stop();
      process.exit(0);
    });

    process.on('SIGTERM', () => {
      console.log('\nShutting down workers...');
      reservationWorker.stop();
      process.exit(0);
    });
  } catch (error) {
    console.error('Failed to start workers:', error);
    process.exit(1);
  }
}

main();

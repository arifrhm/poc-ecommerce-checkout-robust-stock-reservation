import cron from 'cron';
import inventoryService from '../modules/inventory/inventory.service.js';
import orderService from '../modules/order/order.service.js';

/**
 * Background Worker for Reservation Expiration
 *
 * This worker runs periodically to:
 * 1. Find expired stock reservations
 * 2. Release them back to available stock
 * 3. Mark corresponding orders as EXPIRED
 *
 * Runs every minute by default
 */

class ReservationWorker {
  constructor() {
    this.isRunning = false;
    this.job = null;
  }

  /**
   * Start the worker
   */
  start() {
    if (this.job) {
      console.log('Reservation worker already running');
      return;
    }

    // Run every minute
    this.job = new cron.CronJob(
      '* * * * *', // cron expression: every minute
      this.processExpired.bind(this),
      null,
      true,
      'America/New_York'
    );

    console.log('Reservation worker started - will run every minute');
  }

  /**
   * Stop the worker
   */
  stop() {
    if (this.job) {
      this.job.stop();
      this.job = null;
      console.log('Reservation worker stopped');
    }
  }

  /**
   * Process expired reservations
   */
  async processExpired() {
    if (this.isRunning) {
      console.log('Previous job still running, skipping this cycle');
      return;
    }

    this.isRunning = true;

    try {
      console.log('Starting expired reservation processing...');
      const startTime = Date.now();

      // Process expired reservations
      const result = await inventoryService.processExpiredReservations();

      if (result.success) {
        const { processed, reservations, orders_to_expire } = result.data;

        console.log(`Processed ${processed} expired reservations`);

        // Update order statuses
        if (orders_to_expire && orders_to_expire.length > 0) {
          await this.expireOrders(orders_to_expire);
          console.log(`Expired ${orders_to_expire.length} orders`);
        }

        // Log details
        if (processed > 0) {
          console.log(
            'Expired reservations:',
            JSON.stringify(reservations, null, 2)
          );
        }
      } else {
        console.error('Error processing expired reservations:', result.error);
      }

      const duration = Date.now() - startTime;
      console.log(`Expired reservation processing completed in ${duration}ms`);
    } catch (error) {
      console.error('Error in reservation worker:', error);
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Mark orders as expired
   */
  async expireOrders(orderIds) {
    try {
      const result = await orderService.bulkExpireOrders(orderIds);

      if (!result.success) {
        console.error('Error expiring orders:', result.error);
      }

      return result;
    } catch (error) {
      console.error('Error expiring orders:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Run once immediately (useful for testing)
   */
  async runOnce() {
    console.log('Running reservation worker once...');
    await this.processExpired();
  }
}

// Export singleton instance
export default new ReservationWorker();

// Allow running directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const worker = new ReservationWorker();

  // Run once and exit
  worker.runOnce().then(() => {
    console.log('Worker run completed');
    process.exit(0);
  });
}

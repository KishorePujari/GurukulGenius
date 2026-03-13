import { processNotificationQueue } from '../src/services/notification-center-service.js';

const intervalMs = Math.max(5000, Number(process.env.NOTIF_WORKER_INTERVAL_MS || 15000));
const limit = Math.max(1, Math.min(500, Number(process.env.NOTIF_WORKER_BATCH_LIMIT || 200)));

let stopped = false;
let running = false;

async function tick(): Promise<void> {
  if (stopped || running) return;
  running = true;
  try {
    const out = await processNotificationQueue({ limit });
    if (out.processed > 0) {
      console.log(
        `[notifications-worker] processed=${out.processed} delivered=${out.delivered} failed=${out.failed}`
      );
    }
  } catch (error) {
    console.error('[notifications-worker] tick failed:', error);
  } finally {
    running = false;
  }
}

async function shutdown(signal: string): Promise<void> {
  if (stopped) return;
  stopped = true;
  console.log(`[notifications-worker] shutting down (${signal})`);
  process.exit(0);
}

process.on('SIGINT', () => {
  shutdown('SIGINT').catch(() => process.exit(1));
});
process.on('SIGTERM', () => {
  shutdown('SIGTERM').catch(() => process.exit(1));
});

console.log(`[notifications-worker] started intervalMs=${intervalMs} batchLimit=${limit}`);
tick().catch(() => undefined);
setInterval(() => {
  tick().catch(() => undefined);
}, intervalMs);

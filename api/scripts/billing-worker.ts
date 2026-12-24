import {tracked} from '../src/services/monitoring.js';
import { runBilling } from '../src/services/billing.js';
import { db,verifyDeploymentDatabase } from '../src/db.js';

import { setTimeout as wait } from 'node:timers/promises';

await verifyDeploymentDatabase();
const stop=new AbortController();
const recurring=process.argv.includes('--watch');
process.once('SIGTERM',()=>stop.abort());
process.once('SIGINT',()=>stop.abort());
try {
  do {
    try {
      await tracked('billing',()=>runBilling());
      console.log('subscription_worker_completed');
    } catch {
      console.error('subscription_worker_failed');
      if (!recurring) process.exitCode=1;
    }
    if (!recurring || stop.signal.aborted) break;
    await wait(600000,undefined,{signal:stop.signal}).catch(()=>undefined);
  } while (!stop.signal.aborted);
} finally {
  await db.end();
}

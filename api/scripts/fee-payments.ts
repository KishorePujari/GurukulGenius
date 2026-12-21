import {setTimeout as wait} from 'node:timers/promises';
import {db} from '../src/db.js';
import {runFeePayments} from '../src/services/fees-gateway-service.js';
import {runFeeAutomation} from '../src/services/fee-automation.js';

const stop=new AbortController();
for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>stop.abort());
try {
  while (!stop.signal.aborted) {
    try { await runFeePayments(); }
    catch { console.error('fee_worker_failed'); }
    let more=false;
    try { more=await runFeeAutomation(); }
    catch { console.error('fee_schedule_failed'); }
    if (more) continue;
    await wait(30000,undefined,{signal:stop.signal}).catch(()=>undefined);
  }
} finally { await db.end(); }

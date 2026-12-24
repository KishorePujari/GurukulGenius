import {setTimeout as wait} from 'node:timers/promises';
import {db,verifyDeploymentDatabase} from '../src/db.js';
import {runGivingPayments} from '../src/services/giving-payments.js';
import {admissionPayments} from '../src/services/admission-portal.js';
import {runGivingRefunds} from '../src/services/giving-refunds.js';
import {runPublicGiving} from '../src/services/giving-subscriptions.js';
import {runFeePayments} from '../src/services/fees-gateway-service.js';
import {runFeeAutomation} from '../src/services/fee-automation.js';
import {runRefunds} from '../src/services/fee-refunds.js';
import {recurring} from '../src/services/accounting.js';
import {runFacilities} from '../src/services/facilities.js';

import {tracked} from '../src/services/monitoring.js';
await verifyDeploymentDatabase();
const stop=new AbortController();
for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>stop.abort());
try {
  await db.query('SELECT 1 FROM facility_scans LIMIT 0').catch(()=>{
    throw Error('Facilities worker requires migration 116_facilities.sql. Run npx tsx scripts/migrate.ts in api.');
  });
  await db.query('SELECT next_fee_check,merchant,merchant_key,encrypted,special,family_id,refunding,gateway_payment FROM fee_invoices CROSS JOIN fee_payment_intents CROSS JOIN fee_merchant_credentials CROSS JOIN fee_plans CROSS JOIN fee_balances LIMIT 0').catch(error=>{
    if (['42P01','42703'].includes(error.code)) {
      throw new Error('Missing fee schema (through 109_financial_reconciliation.sql). In api run npx tsx scripts/migrate.ts then npm run dev:all.');
    }
    throw error;
  });
  console.log('Fee worker ready');
  let nextBooks=0;
  while (!stop.signal.aborted) {
    if(Date.now()>=nextBooks){
      nextBooks=Date.now()+300000;
      try{await tracked('accounting',()=>recurring());}catch{console.error('book_worker_failed');}
      try{await tracked('facilities',()=>runFacilities());}catch{console.error('facilities_worker_failed');}
    }
    try { await tracked('payments',()=>runFeePayments()); }
    catch (error) { console.error('fee_worker_failed',{code:(error as {code?:string})?.code}); }
    try { await tracked('refunds',()=>runRefunds()); }
    catch { console.error('fee_refund_worker_failed'); }
    try{await tracked('giving',()=>runGivingPayments());}catch{console.error('giving_schedule_failed');}
    try{await admissionPayments();}catch{console.error('admission_payments_failed');}
    try{await tracked('givingRefunds',()=>runGivingRefunds());}catch{console.error('giving_refunds_failed');}
    try{await tracked('subscriptions',()=>runPublicGiving());}catch{console.error('public_giving_failed');}
    let more=false;
    try { more=await tracked('automation',()=>runFeeAutomation()); }
    catch (error) { console.error('fee_schedule_failed',{code:(error as {code?:string})?.code}); }
    if (more) continue;
    await wait(30000,undefined,{signal:stop.signal}).catch(()=>undefined);
  }
} finally { await db.end(); }

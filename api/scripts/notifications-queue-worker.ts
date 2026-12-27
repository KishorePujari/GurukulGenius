import {verifyDeploymentDatabase} from '../src/db.js';
import {tracked} from '../src/services/monitoring.js';
import { deliverInvitations } from '../src/services/invitation-delivery.js';
import {processReports} from '../src/services/executive-reporting.js';
import {processGovernance} from '../src/services/governance-reminders.js';
import {processSupport} from '../src/services/support-reminders.js';
import {processMeetings} from '../src/services/meeting-reminders.js';
import {processAdmissions} from '../src/services/admissions-crm.js';
import {processLibrary} from '../src/services/library-reminders.js';
import {processSetup} from '../src/services/campus-setup.js';
import {processRecovery} from '../src/services/sync-recovery.js';
import {processChanges} from '../src/services/mobile-changes.js';
import {listen} from '../src/repositories/notification-events.js';
import { processNotificationQueue } from '../src/services/notification-center-service.js';
import { processCommunicationDeliveryQueue } from '../src/services/notifications-service.js';

const intervalMs = Math.max(5000, Number(process.env.NOTIF_WORKER_INTERVAL_MS || 15000));
const limit = Math.max(1, Math.min(500, Number(process.env.NOTIF_WORKER_BATCH_LIMIT || 200)));

let stopped = false;
let recovering=false;
async function recovery(){
  if(stopped||recovering)return;
  recovering=true;
  try{
    for(let i=0;i<10&&!stopped;i++){
      if(await tracked('sync_recovery',processRecovery)<100)break;
    }
  }catch{console.error('sync_recovery_worker_failed');}
  finally{recovering=false;}
}
let checkingSupport=false;
let checkingAdmissions=false;
let checkingLibrary=false;
async function library(){
  if(stopped||checkingLibrary)return;
  checkingLibrary=true;
  try{
    for(let i=0;i<10&&!stopped;i++){
      const n=await processLibrary(50);
      if(n)wake();
      if(n<50)break;
    }
  }catch{console.error('library_worker_unavailable');}
  finally{checkingLibrary=false;}
}
async function admissions(){
  if(stopped||checkingAdmissions)return;
  checkingAdmissions=true;
  try{if(await processAdmissions(50))wake();}
  catch{console.error('admissions_worker_unavailable');}
  finally{checkingAdmissions=false;}
}
async function support(){
  if(stopped||checkingSupport)return;
  checkingSupport=true;
  try{
    while(!stopped&&await tracked('support',()=>processSupport(20))===20)wake();
    while(!stopped&&await tracked('support',()=>processSupport(20,true))===20)wake();
    while(!stopped&&await tracked('support',()=>processSupport(20,'teacher'))===20)wake();
    while(!stopped&&await tracked('support',()=>processMeetings(20))===20)wake();
  }catch(e){
    console.error('support_worker_unavailable',{code:(e as {code?:string}).code});
  }finally{checkingSupport=false;}
}
let checkingGovernance=false;
async function reminders(){
  if(stopped||checkingGovernance)return;
  checkingGovernance=true;
  try{
    while(!stopped&&await tracked('governance',()=>processGovernance(20))===20)wake();
    if(!stopped)await processSetup(10);
  }catch(e){
    console.error('governance_worker_unavailable',{code:(e as {code?:string}).code});
  }finally{checkingGovernance=false;}
}
let reporting=false;
async function reports(){
  if(stopped||reporting)return;
  reporting=true;
  try{
    while(!stopped&&await tracked('reports',()=>processReports(10))===10)wake();
  }catch(e){
    console.error('executive_worker_unavailable',{code:(e as {code?:string}).code});
  }finally{reporting=false;}
}
let running = false;
let pending = false;
let wakeTimer:NodeJS.Timeout|undefined;

function wake() {
  if (stopped) return;
  if (running) {pending=true;return;}
  if (!wakeTimer) wakeTimer=setTimeout(()=>{
    wakeTimer=undefined;
    void tick();
  },50);
}

async function tick(): Promise<void> {
  if (stopped || running) return;
  pending=false;
  running = true;
  try {
    const [centerOut, communicationOut, changes] = await Promise.all([
      tracked('notifications',()=>processNotificationQueue({ limit }),r=>!r.failed),
      tracked('communication',()=>processCommunicationDeliveryQueue({ limit }),r=>!r.failed),
      tracked('mobile_changes',processChanges).catch(()=>{console.error('mobile_change_worker_failed');return 0;}),
      tracked('invitations',()=>deliverInvitations()).catch(()=>console.error("invitation_queue_unavailable"))
    ]);
    if (changes>=100 || centerOut.processed>=limit || communicationOut.processed>=limit) pending=true;
    if (centerOut.processed > 0 || communicationOut.processed > 0) {
      console.log(
        `[notifications-worker] center processed=${centerOut.processed} delivered=${centerOut.delivered} failed=${centerOut.failed} | communication processed=${communicationOut.processed} sent=${communicationOut.sent} failed=${communicationOut.failed} skipped=${communicationOut.skipped}`
      );
    }
  } catch (error) {
    console.error('[notifications-worker] tick failed:', error);
  } finally {
    running = false;
    if (pending) wake();
  }
}

async function shutdown(signal: string): Promise<void> {
  if (stopped) return;
  stopped = true;
  disconnect();
  console.log(`[notifications-worker] shutting down (${signal})`);
  process.exit(0);
}

process.on('SIGINT', () => {
  shutdown('SIGINT').catch(() => process.exit(1));
});
process.on('SIGTERM', () => {
  shutdown('SIGTERM').catch(() => process.exit(1));
});

await verifyDeploymentDatabase();
console.log(`[notifications-worker] started intervalMs=${intervalMs} batchLimit=${limit}`);
const disconnect=listen('gg_delivery',wake,wake);
wake();
setInterval(wake, intervalMs);
void reports();
setInterval(reports,60000);
void reminders();
setInterval(reminders,60000);
void support();
setInterval(support,60000);
void admissions();
setInterval(admissions,30000);
import {processHomework} from '../src/services/homework-jobs.js';
import {processCirculars} from '../src/services/circular-jobs.js';
let homeworkBusy=false;
async function homework(){
  if(stopped||homeworkBusy)return;
  homeworkBusy=true;
  try{await processHomework();}
  catch(e){console.error('homework_worker_failed',{code:(e as {code?:string}).code});}
  try{await processCirculars();}
  catch(e){console.error('circular_worker_failed',{code:(e as {code?:string}).code});}
  finally{homeworkBusy=false;}
}
void homework();
setInterval(homework,30000);
void library();
setInterval(library,30000);
void recovery();
setInterval(recovery,30000);

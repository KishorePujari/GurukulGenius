import {env} from '../config.js';
import {mode,workerCode} from './routing.js';
import * as repo from '../repositories/sync-recovery.js';
import type {MulticastMessage} from 'firebase-admin/messaging';

export function recoveryMessage(tokens:string[]):MulticastMessage{
  return {tokens,data:{gg_sync:'recover-v1'},
    android:{priority:'normal',ttl:900000,collapseKey:'gg-recovery'},
    apns:{headers:{'apns-push-type':'background','apns-priority':'5','apns-collapse-id':'gg-recovery',
      'apns-expiration':String(Math.floor(Date.now()/1000)+900)},payload:{aps:{contentAvailable:true}}}};
}

let queued=0;
export async function processRecovery(){
  if(!env.FIREBASE_PUSH)return 0;
  const server=mode==='worker'?workerCode:'LOCAL';
  const at=await repo.latestRecovery();
  if(at&&+at>queued){
    await repo.queueRecovery(server,at);
    queued=+at;
  }
  if(!at)return 0;
  const batch=await repo.claimRecovery(server);
  if(!batch.length)return 0;
  const tokens=[...new Set(batch.map(row=>row.token))];
  let success=new Set<string>();
  try{
    const {getApps,initializeApp}=await import('firebase-admin/app');
    const {getMessaging}=await import('firebase-admin/messaging');
    const result=await getMessaging(getApps()[0]??initializeApp()).sendEachForMulticast(recoveryMessage(tokens));
    success=new Set(tokens.filter((_,i)=>result.responses[i].success));
    if(result.failureCount)console.warn('sync_signal_failed',{count:result.failureCount});
  }finally{
    await repo.settleRecovery(batch,batch.map(row=>success.has(row.token)));
  }
  return batch.length;
}

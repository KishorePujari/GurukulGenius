import * as store from '../src/repositories/monitoring.js';
import {cleanupStorage} from '../src/repositories/storage-admin.js';
import {deviceWarnings} from '../src/services/device-intelligence.js';
import {watchRollout} from '../src/services/rollout.js';
import {mode} from '../src/services/routing.js';
import {db,verifyDeploymentDatabase} from '../src/db.js';
import {dispatch,expected,issues,summary} from '../src/services/monitoring.js';
import {setTimeout as wait} from 'node:timers/promises';

await verifyDeploymentDatabase();
const required=expected(process.env.MONITOR_WORKERS??'notifications,fees');
const endpoint=process.env.MONITOR_ALERT_URL;
if(endpoint && new URL(endpoint).protocol!=='https:') throw Error('Monitoring webhook requires HTTPS');
const stop=new AbortController();
if(process.argv.includes('--health')){
  stop.abort();
  try {
    const data=await store.snapshot(store.region);
    if(!data.checks.length || data.checks[0].age>120 || !data.samples.length || data.samples[0].age>75)
      throw Error('stale');
    if(data.incidents.some(row=>!row.resolved)) throw Error('open incident');
    console.log('monitor_healthy',store.region);
  }catch{
    console.error('monitor_unhealthy',store.region);
    process.exitCode=1;
  }
}
for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>stop.abort());
let nextCleanup=0;
let nextWarning=0;
const started=Date.now();
while(!stop.signal.aborted){
  try{
    const [data,dbMs,depth]=await Promise.all([
      store.snapshot(store.region),store.probe().catch(()=>null),store.backlog().catch(()=>null)
    ]);
    const initial=Date.now()-started<60000;
    const problems=issues(summary(data.samples),data.jobs,required,dbMs,depth);
    problems.push(...await deviceWarnings().catch(()=>['Device monitoring unavailable']));
    if(mode!=='worker')problems.push(...await watchRollout().catch(()=>['Compatibility guard unavailable']));
    // Do not open missing-worker incidents or clear existing incidents during startup.
    if(!initial || !problems.some(p=>p.endsWith('heartbeat missing')))
      await store.reconcile(dbMs,depth,problems);
    await dispatch(endpoint);
    if(Date.now()>=nextCleanup){
      nextCleanup=Date.now()+3600000;
      await store.cleanup();
      await cleanupStorage();
    }
  }catch{
    console.error('monitor_store_unavailable',store.region);
    if(endpoint && Date.now()>=nextWarning){
      nextWarning=Date.now()+300000;
      await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),
        headers:{'Content-Type':'application/json'},body:JSON.stringify({region:store.region,problem:'Monitoring unavailable'})})
        .then(r=>r.body?.cancel()).catch(()=>undefined);
    }
  }
  await wait(30000,undefined,{signal:stop.signal}).catch(()=>undefined);
}
await store.ops.end();
await db.end();

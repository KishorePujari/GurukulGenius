import type {RequestHandler} from 'express';
import * as store from '../repositories/monitoring.js';
import {deviceSummary} from './device-intelligence.js';
import {rolloutStatus} from '../repositories/rollout.js';

export const limits=[100,250,500,1000,2000,5000,10000,Infinity];
const blank=()=>limits.map(()=>0);
let bins=blank(),failures:Record<string,number>={};
let flushing=false;
export function category(path:string,status:number){
  const group=path.split('/')[2];
  return (['auth','fees','attendance','notifications','dashboard','files','homework','giving','students','monitoring'].includes(group)?group:'other')+' '+status;
}
export const measure:RequestHandler=(req,res,next)=>{
  const start=performance.now();
  const path=req.path;
  res.once('finish',()=>{
    if(res.getHeader('content-type')?.toString().startsWith('text/event-stream'))return;
    bins[limits.findIndex(ms=>performance.now()-start<=ms)]++;
    if(res.statusCode>=500) {
      const key=category(path,res.statusCode);
      failures[key]=(failures[key]||0)+1;
    }
  });
  next();
};
export function startMetrics(){
  async function flush(){
    if(flushing)return;
    flushing=true;
    const histogram=bins,errors=failures;
    bins=blank();failures={};
    try {await store.sample(histogram,errors);}
    catch {console.error('monitor_sample_failed');}
    finally {flushing=false;}
  }
  void flush();
  setInterval(flush,15000).unref();
}
const last=new Map<string,{at:number,ok:boolean}>();
export async function tracked<T>(name:string,task:()=>Promise<T>,ok:(value:T)=>boolean=()=>true){
  const start=Date.now();
  let healthy=false;
  try {
    const value=await task();
    healthy=ok(value);
    return value;
  } finally {
    const prev=last.get(name);
    if(!healthy || !prev?.ok || Date.now()-prev.at>=10000){
      last.set(name,{at:Date.now(),ok:healthy});
      void store.heartbeat(name,healthy,Date.now()-start).catch(()=>console.error('monitor_heartbeat_failed'));
    }
  }
}
const workers:Record<string,Record<string,number>>={
  notifications:{notifications:120,communication:120,invitations:120,governance:240,reports:240,support:240},
  fees:{payments:180,refunds:180,giving:180,givingRefunds:180,subscriptions:180,automation:180,accounting:720,facilities:720},
  billing:{billing:1320}
};
export function expected(groups:string){
  const jobs:Record<string,number>={};
  for(const name of groups.split(',').map(s=>s.trim()).filter(Boolean)){
    if(!Object.hasOwn(workers,name)) throw Error('Unknown monitoring worker group');
    Object.assign(jobs,workers[name]);
  }
  return jobs;
}
type Sample={histogram:number[],errors:Record<string,number>,rss_mb:number,age:number,
  pool_stats?:{max:number,total:number,idle:number,waiting:number}};
export function summary(samples:Sample[]){
  const histogram=blank(),errors:Record<string,number>={};
  let count=0,failed=0;
  for(const sample of samples){
    sample.histogram.forEach((n,i)=>{histogram[i]+=n;count+=n;});
    for(const [key,n] of Object.entries(sample.errors)){errors[key]=(errors[key]||0)+n;failed+=n;}
  }
  let remaining=Math.ceil(count*.95);
  const bucket=histogram.findIndex(n=>(remaining-=n)<=0);
  const pool=samples[0]?.pool_stats;
  const peakWaiting=samples.reduce((n,s)=>Math.max(n,s.pool_stats?.waiting||0),0);
  return {count,failed,errors,pool,peakWaiting,p95:count?(limits[bucket]===Infinity?10001:limits[bucket]):null,
    rss:samples[0]?.rss_mb??null,age:samples[0]?.age??null};
}
export function issues(data:ReturnType<typeof summary>,jobs:{job:string,healthy:boolean,age:number}[],
  required:Record<string,number>,dbMs:number|null,depth:number|null){
  const problems:string[]=[];
  if(dbMs===null)problems.push('Database unavailable');
  if(depth===null)problems.push('Queue check failed');
  else if(depth>=1000)problems.push('Delivery backlog');
  if(data.age===null || data.age>75)problems.push('API heartbeat missing');
  if(data.count>=20 && data.p95!==null && data.p95>2000)problems.push('API p95 over 2 seconds');
  if(data.failed>=3 && data.failed/data.count>=.05)problems.push('Elevated API errors');
  if(data.pool && data.pool.waiting>=data.pool.max)problems.push('Database pool congested');
  for(const [name,ttl] of Object.entries(required)){
    const row=jobs.find(j=>j.job===name);
    if(!row || row.age>ttl)problems.push(name+' heartbeat missing');
    else if(!row.healthy)problems.push(name+' job failed');
  }
  return problems;
}
export async function dashboard(){
  const data=await store.snapshot(null);
  const regions=new Set([...data.checks,...data.jobs,...data.samples].map(row=>row.region));
  return {regions:[...regions].map(region=>({
    region,check:data.checks.find((row:{region:string})=>row.region===region),
    metrics:summary(data.samples.filter((row:{region:string})=>row.region===region)),
    jobs:data.jobs.filter((row:{region:string})=>row.region===region)
  })),incidents:data.incidents,devices:await deviceSummary(),rollout:await rolloutStatus().catch(()=>null)};
}
export async function dispatch(endpoint?:string){
  for(const event of await store.claim()){
    console.log(JSON.stringify({event:'platform_incident',...event}));
    try {
      if(endpoint){
        const response=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),
          headers:{'Content-Type':'application/json','Idempotency-Key':event.region+'-'+event.id},
          body:JSON.stringify({...event,resolved:event.phase==='opened'?null:event.resolved})});
        await response.body?.cancel();
        if(!response.ok) throw Error('Delivery rejected');
      }
      await store.delivered(event.id);
    } catch {console.error('monitor_alert_retry',event.id);}
  }
}

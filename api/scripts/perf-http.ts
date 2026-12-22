import {z} from 'zod';
import {performance} from 'node:perf_hooks';

const limit=(n:number,def:number)=>z.coerce.number().int().min(1).max(n).default(def);
const {PORT,REQUESTS,CONCURRENCY,PERF_TOKEN}=z.object({
  PORT:limit(65535,3000),REQUESTS:limit(2000,100),CONCURRENCY:limit(30,5),
  PERF_TOKEN:z.string().min(1)
}).parse(process.env);
if(process.env.NODE_ENV==='production')throw Error('Local testing only');
const endpoint='http://127.0.0.1:'+PORT+'/v1/auth/me/bootstrap';
async function read(){
  const response=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer '+PERF_TOKEN}});
  if(!response.ok)throw Error('HTTP '+response.status);
  if(!(await response.json()).ok)throw Error('Unexpected bootstrap response');
}
await read();
const latency:number[]=[];
let cursor=0,failed=0;
const start=performance.now();
await Promise.all(Array.from({length:CONCURRENCY},async()=>{
  while(cursor++<REQUESTS){
    const at=performance.now();
    try{await read();latency.push(performance.now()-at);}
    catch{failed++;return;}
  }
}));
const duration=performance.now()-start;
latency.sort((a,b)=>a-b);
const pct=(p:number)=>Math.round(latency[Math.ceil(p*latency.length)-1]);
console.log({success:latency.length,failed,concurrency:CONCURRENCY,successfulRps:Math.round(1000*latency.length/duration),
  p50ms:pct(.5),p95ms:pct(.95),p99ms:pct(.99)});
if(failed || latency.length!==REQUESTS || pct(.95)>=2000)process.exitCode=1;

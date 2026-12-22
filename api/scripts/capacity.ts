import 'dotenv/config';
import {z} from 'zod';

const positive=z.coerce.number().finite().positive();
const count=positive.int();
const fraction=positive.max(1);
const config=z.object({
  USERS:count.optional(),ACTIVE_SHARE:fraction.default(.1),REQUESTS_PER_MINUTE:positive.default(6),
  BURST:positive.min(1).default(2),TARGET_UTILIZATION:fraction.default(.7),
  API_RPS:positive.optional(),API_PROCESSES:count.default(1),
  DB_POOL_MAX:count.max(200).default(10),DB_LIMIT:count.default(100),
  RESERVED_CONNECTIONS:z.coerce.number().int().nonnegative().default(15),
  NOTIFICATION_PROCESSES:z.coerce.number().int().nonnegative().default(1),
  FINANCE_PROCESSES:z.coerce.number().int().nonnegative().default(1),
  MONITORS:count.default(1)
}).parse(process.env);

// Conservative shared-cluster budget: API (main + two telemetry pools + LISTEN),
// queue (main + metrics + LISTEN), finance/billing (main + metrics), watchdog (two telemetry pools).
const perApi=config.DB_POOL_MAX+7;
const fixed=config.NOTIFICATION_PROCESSES*(config.DB_POOL_MAX+4)+config.FINANCE_PROCESSES*(config.DB_POOL_MAX+3)
  +config.MONITORS*6+config.RESERVED_CONNECTIONS;
const maxApi=Math.max(0,Math.floor((config.DB_LIMIT-fixed)/perApi));
console.log('Per database, assuming shared telemetry and direct PostgreSQL connections:',{perApi,fixed,maxApi});
if(!config.API_RPS) console.log('API_RPS unset: budgeting configured processes only. No throughput claim.');
for(const users of config.USERS?[config.USERS]:[100000,500000,1000000]){
  const active=Math.ceil(users*config.ACTIVE_SHARE);
  const peakRps=Math.ceil(active*config.REQUESTS_PER_MINUTE*config.BURST/60);
  const targetRps=Math.ceil(peakRps/config.TARGET_UTILIZATION);
  const processes=config.API_RPS?Math.ceil(targetRps/config.API_RPS):config.API_PROCESSES;
  console.log(JSON.stringify({users,active,peakRps,targetRps,processes,connectionsIncludingReserve:fixed+perApi*processes,
    fitsConnectionBudget:processes<=maxApi}));
}

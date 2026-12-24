import { Pool } from 'pg';
import { env } from './config.js';
import {z} from 'zod';

const integer=(min:number,max:number,fallback:number)=>z.coerce.number().int().min(min).max(max).default(fallback);
export const poolSettings=z.object({
  DB_POOL_MAX:integer(1,200,10),
  DB_POOL_IDLE_MS:integer(1000,600000,30000),
  DB_POOL_CONNECT_MS:integer(100,60000,5000),
  DB_STATEMENT_TIMEOUT_MS:integer(0,3600000,0)
}).parse(process.env);

export const db = new Pool({
  connectionString: env.DATABASE_URL,
  max:poolSettings.DB_POOL_MAX,
  idleTimeoutMillis:poolSettings.DB_POOL_IDLE_MS,
  connectionTimeoutMillis:poolSettings.DB_POOL_CONNECT_MS,
  keepAlive:true,
  ...(poolSettings.DB_STATEMENT_TIMEOUT_MS?{statement_timeout:poolSettings.DB_STATEMENT_TIMEOUT_MS}:{})
});
db.on('error',()=>console.error('database_idle_connection_failed'));

export async function verifyDeploymentDatabase(){
  const stage=process.env.DEPLOY_ENV;
  if(!stage)return;
  if(!['production','staging'].includes(stage)||!process.env.GG_DATABASE_NAME)
    throw Error('Invalid database deployment settings');
  const result=await db.query(`SELECT FROM deployment_identity
    WHERE environment=$1 AND database_name=$2 AND database_name=current_database()`,
    [stage,process.env.GG_DATABASE_NAME]);
  if(result.rowCount!==1)throw Error('Database environment mismatch');
}

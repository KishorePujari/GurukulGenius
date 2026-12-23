import {Pool} from 'pg';
import {env} from '../config.js';
import {db,poolSettings} from '../db.js';

export const region=process.env.MONITOR_REGION || process.env.ROUTING_WORKER_CODE || 'LOCAL';
if(!/^[a-zA-Z0-9_-]{1,48}$/.test(region)) throw Error('Invalid monitoring region');
const settings={max:3,connectionTimeoutMillis:2500,statement_timeout:4000,query_timeout:5000,allowExitOnIdle:true};
export const ops=new Pool({...settings,connectionString:process.env.MONITOR_DATABASE_URL||env.DATABASE_URL});
const local=new Pool({...settings,connectionString:env.DATABASE_URL});
for(const pool of [ops,local]) pool.on('error',()=>console.error('monitor_pool_error'));

export async function heartbeat(job:string,healthy:boolean,elapsed:number){
  await ops.query(`INSERT INTO ops_heartbeat(region,job,healthy,elapsed,failures,last_failure)
    VALUES($1,$2,$3,$4,CASE WHEN $3 THEN 0 ELSE 1 END,CASE WHEN NOT $3 THEN now() END)
    ON CONFLICT(region,job) DO UPDATE SET seen=now(),healthy=$3,elapsed=$4,
      failures=ops_heartbeat.failures+excluded.failures,
      last_failure=coalesce(excluded.last_failure,ops_heartbeat.last_failure)`,[region,job,healthy,elapsed]);
}
export async function sample(histogram:number[],errors:Record<string,number>){
  const pool={max:poolSettings.DB_POOL_MAX,total:db.totalCount,idle:db.idleCount,waiting:db.waitingCount};
  await ops.query('INSERT INTO ops_samples(region,histogram,errors,rss_mb,pool_stats) VALUES($1,$2,$3,$4,$5)',
    [region,JSON.stringify(histogram),errors,Math.round(process.memoryUsage().rss/1048576),pool]);
}
export async function probe(){
  const start=performance.now();
  await local.query('SELECT 1');
  return Math.round(performance.now()-start);
}
export async function backlog(){
  // Count only actionable deliveries and cap the scan under heavy load.
  return (await local.query(`SELECT count(*)::int AS n FROM (
    SELECT 1 FROM notifications WHERE status IN ('QUEUED','PENDING')
      AND (scheduled_at IS NULL OR scheduled_at<=now()) AND (next_retry_at IS NULL OR next_retry_at<=now())
    UNION ALL SELECT 1 FROM notification_delivery_queue WHERE status='PENDING' AND next_attempt_at<=now()
    LIMIT 10000) q`)).rows[0].n as number;
}
export async function snapshot(scope:string|null){
  const [checks,jobs,samples,incidents]=await Promise.all([
    ops.query(`SELECT *,extract(epoch FROM now()-checked)::int AS age FROM ops_checks
      WHERE $1::text IS NULL OR region=$1 ORDER BY region`,[scope]),
    ops.query(`SELECT *,extract(epoch FROM now()-seen)::int AS age FROM ops_heartbeat
      WHERE $1::text IS NULL OR region=$1 ORDER BY region,job`,[scope]),
    ops.query(`SELECT *,extract(epoch FROM now()-recorded)::int AS age FROM ops_samples
      WHERE recorded>now()-interval '5 minutes' AND ($1::text IS NULL OR region=$1) ORDER BY recorded DESC`,[scope]),
    ops.query(`SELECT i.*,a.attempts,a.delivered FROM ops_incidents i JOIN ops_alerts a ON a.incident=i.id
      AND a.phase=CASE WHEN i.resolved IS NULL THEN 'opened' ELSE 'resolved' END
      WHERE ($1::text IS NULL OR i.region=$1) ORDER BY i.resolved IS NULL DESC,i.id DESC LIMIT 100`,[scope])
  ]);
  return {checks:checks.rows,jobs:jobs.rows,samples:samples.rows,incidents:incidents.rows};
}
export async function reconcile(dbMs:number|null,depth:number|null,issues:string[]){
  const client=await ops.connect();
  try{
    await client.query('BEGIN');
    await client.query(`INSERT INTO ops_checks(region,db_ms,backlog) VALUES($1,$2,$3)
      ON CONFLICT(region) DO UPDATE SET checked=now(),db_ms=$2,backlog=$3`,[region,dbMs,depth]);
    await client.query(`WITH added AS (
      INSERT INTO ops_incidents(region,problem) SELECT $1,unnest($2::text[]) ON CONFLICT DO NOTHING RETURNING id
    ), closed AS (
      UPDATE ops_incidents SET resolved=now() WHERE region=$1 AND resolved IS NULL AND NOT(problem=ANY($2::text[])) RETURNING id
    ) INSERT INTO ops_alerts(incident,phase) SELECT id,'opened' FROM added UNION ALL SELECT id,'resolved' FROM closed`,[region,issues]);
    await client.query('COMMIT');
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
export async function claim(){
  return (await ops.query(`WITH batch AS (
    SELECT a.id FROM ops_alerts a JOIN ops_incidents i ON i.id=a.incident
    WHERE i.region=$1 AND a.delivered IS NULL AND a.due<=now()
    AND NOT EXISTS(SELECT FROM ops_alerts p WHERE p.incident=a.incident AND p.id<a.id AND p.delivered IS NULL)
    ORDER BY a.id LIMIT 20 FOR UPDATE OF a SKIP LOCKED)
    UPDATE ops_alerts a SET attempts=attempts+1,due=now()+make_interval(secs=>least(1800,60*power(2,least(5,attempts))))
    FROM batch b,ops_incidents i WHERE a.id=b.id AND i.id=a.incident
    RETURNING a.id,a.phase,i.region,i.problem,i.opened,i.resolved,i.id AS incident`,[region])).rows;
}
export async function delivered(id:string){
  await ops.query('UPDATE ops_alerts SET delivered=now() WHERE id=$1',[id]);
}
export async function cleanup(){
  await ops.query("DELETE FROM ops_devices WHERE seen<now()-interval '7 days'");
  await ops.query("UPDATE ops_devices SET baseline=NULL,baseline_seen=NULL WHERE baseline_seen<now()-interval '7 days'");
  await ops.query("UPDATE ops_devices SET succeeded=NULL,outcome_seen=NULL WHERE outcome_seen<now()-interval '7 days'");
  await ops.query("DELETE FROM ops_samples WHERE recorded<now()-interval '24 hours'");
  await ops.query("DELETE FROM ops_incidents WHERE resolved<now()-interval '30 days' AND NOT EXISTS(SELECT FROM ops_alerts WHERE incident=ops_incidents.id AND delivered IS NULL)");
}

import {db} from '../db.js';
import {env} from '../config.js';
import {ops,region} from './monitoring.js';
import type {Client} from './people-import.js';

export async function latestRecovery():Promise<Date|null>{
  const result=await ops.query(`SELECT max(resolved) AS at FROM ops_incidents
    WHERE region=$1 AND problem IN ('Database unavailable','API heartbeat missing')
    AND resolved>now()-interval '30 minutes' AND resolved-opened>=interval '1 minute'
    AND NOT EXISTS(SELECT FROM ops_incidents WHERE region=$1 AND resolved IS NULL
      AND problem IN ('Database unavailable','API heartbeat missing','Delivery backlog','Database pool congested'))`,[region]);
  return result.rows[0].at;
}

const owners=`JOIN institutions i ON i.id=d.institution_id AND i.is_active AND i.code<>$2
    AND NOT i.fixture_data AND upper(trim(i.code)) NOT IN ('GURU','DEMO_SCHOOL')
    AND lower(trim(i.name))<>'gurukul genius demo school'
    AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED')
  LEFT JOIN institution_routes r ON r.institution_id=i.id
  JOIN routing_servers s ON s.code=coalesce(r.server_code,'LOCAL') AND s.enabled AND s.code=$1
  JOIN auth_profiles p ON p.institution_id=i.id AND p.id=d.profile_id AND p.account_id=d.account_id AND p.is_active
  JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked`;
const eligible=`d.is_active AND d.platform IN ('ANDROID','IOS') AND d.device_meta_json->>'syncRecovery'='1'`;

export async function queueRecovery(server:string,at:Date,c:Client=db,tenant?:string){
  return (await c.query(`INSERT INTO sync_recovery_outbox(institution_id,device_id,region,incident_at,due)
    SELECT d.institution_id,d.id,$1,$3,now()+random()*interval '90 seconds'
    FROM notification_device_tokens d ${owners}
    WHERE ${eligible} AND d.updated_at<=$3 AND ($4::uuid IS NULL OR d.institution_id=$4)
    ON CONFLICT(institution_id,device_id) DO UPDATE SET region=excluded.region,
      incident_at=excluded.incident_at,due=excluded.due,attempts=0,status='pending'
    WHERE sync_recovery_outbox.incident_at<excluded.incident_at-interval '30 minutes'`,
    [server,env.DEMO_INSTITUTION_CODE,at,tenant])).rowCount;
}

export type Signal={institution:string;device:string;token:string;attempts:number};
export async function claimRecovery(server:string,c:Client=db,tenant?:string){
  await c.query(`UPDATE sync_recovery_outbox SET status='expired' WHERE region=$1 AND status='pending'
    AND incident_at<now()-interval '30 minutes' AND ($2::uuid IS NULL OR institution_id=$2)`,[server,tenant]);
  return (await c.query(`WITH batch AS (
    SELECT q.institution_id,q.device_id,d.token FROM sync_recovery_outbox q
    JOIN notification_device_tokens d ON d.institution_id=q.institution_id AND d.id=q.device_id
    ${owners} WHERE ${eligible} AND q.region=$1 AND q.status='pending' AND q.due<=now()
      AND ($3::uuid IS NULL OR q.institution_id=$3) AND q.attempts<4
    ORDER BY q.due LIMIT 100 FOR UPDATE OF q SKIP LOCKED)
    UPDATE sync_recovery_outbox q SET due=now()+interval '5 minutes',attempts=q.attempts+1 FROM batch b
    WHERE q.institution_id=b.institution_id AND q.device_id=b.device_id
    RETURNING q.institution_id AS institution,q.device_id AS device,b.token,q.attempts`,
    [server,env.DEMO_INSTITUTION_CODE,tenant])).rows as Signal[];
}

export async function settleRecovery(batch:Signal[],success:boolean[],c:Client=db){
  await c.query(`UPDATE sync_recovery_outbox q SET status=CASE WHEN b.ok THEN 'sent'
      WHEN q.attempts>=4 THEN 'failed' ELSE 'pending' END,due=now()+interval '1 minute'*q.attempts
    FROM unnest($1::uuid[],$2::uuid[],$3::int[],$4::boolean[]) b(institution,device,attempt,ok)
    WHERE q.institution_id=b.institution AND q.device_id=b.device AND q.attempts=b.attempt AND q.status='pending'`,
    [batch.map(b=>b.institution),batch.map(b=>b.device),batch.map(b=>b.attempts),success]);
}

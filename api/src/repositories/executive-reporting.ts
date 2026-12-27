import type {Client} from './people-import.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

export type Settings={cadence:'daily'|'weekly'|'off';hour:number;weekday:number;alerts:boolean};
export type Job=Settings&{institutionId:string;profileId:string;lastDigest:string|null;states:Record<string,string>};

export async function settings(c:Client,institution:string,a:TenantAccessProfile,edit?:Settings){
  if(edit){
    await c.query(`INSERT INTO executive_subscriptions(institution_id,profile_id,cadence,hour,weekday,alerts)
      VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(institution_id,profile_id) DO UPDATE SET
      cadence=$3,hour=$4,weekday=$5,alerts=$6,next_check=now(),last_status=null,
      states=CASE WHEN $6 THEN executive_subscriptions.states ELSE '{}'::jsonb END`,
      [institution,a.profileId,edit.cadence,edit.hour,edit.weekday,edit.alerts]);
    await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
      VALUES($1,$2,$3,'EXECUTIVE_SUBSCRIPTION','SUCCESS','DASHBOARD',$4,now())`,
      [institution,a.accountId,a.profileId,JSON.stringify(edit)]);
  }
  return (await c.query(`SELECT cadence,hour,weekday,alerts,last_digest::text AS "lastDigest",last_status AS status,last_check AS checked
    FROM executive_subscriptions WHERE institution_id=$1 AND profile_id=$2`,[institution,a.profileId])).rows[0]??null;
}

// Only the scheduler scans across tenants. Every subsequent operation uses this locked key.
export async function claim(c:Client):Promise<Job|undefined>{
  const job=(await c.query(`SELECT institution_id AS "institutionId",profile_id AS "profileId",cadence,hour,weekday,alerts,
    states,last_digest::text AS "lastDigest" FROM executive_subscriptions
    WHERE (alerts OR cadence<>'off') AND next_check<=now()
    ORDER BY next_check LIMIT 1 FOR UPDATE SKIP LOCKED`)).rows[0];
  if(job)await c.query('SAVEPOINT before_report');
  return job;
}
export async function recipient(c:Client,j:Pick<Job,'profileId'|'institutionId'>,code='EXECUTIVE_REPORT'){
  return (await c.query(`SELECT p.account_id AS "accountId",p.id AS "profileId",p.institution_id AS "tenantId",
    p.campus_id AS "campusId",coalesce(max(r.role_code) FILTER(WHERE pr.is_primary),min(r.role_code)) AS "roleCode",
    (SELECT is_enabled FROM user_notification_preferences WHERE account_id=p.account_id AND profile_id=p.id
      AND notification_code=$3) AS preference
    FROM auth_profiles p JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked AND NOT a.force_password_change
    JOIN institutions i ON i.id=p.institution_id AND i.is_active AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED')
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active
    WHERE p.id=$1 AND p.is_active AND (p.institution_id=$2 OR
      ($3='NOTICE_PUBLISHED' AND pr.is_primary AND r.role_code IN ('COMPANY_CEO','COMPANY_ASSOCIATE')
        AND EXISTS(SELECT FROM institutions target WHERE target.id=$2 AND target.is_active AND target.launch_state NOT IN ('SUSPENDED','ARCHIVED'))))
    GROUP BY p.id`,[j.profileId,j.institutionId,code])).rows[0];
}
export async function finish(c:Client,j:Job,status:string,states=j.states,digest=j.lastDigest){
  if(status==='Retry')await c.query('ROLLBACK TO SAVEPOINT before_report');
  await c.query(`UPDATE executive_subscriptions SET last_check=now(),last_status=$3,states=$4,last_digest=$5,
    next_check=CASE WHEN $3='Retry' THEN now()+interval '10 minutes'
      ELSE (date_trunc('hour',now() AT TIME ZONE 'Asia/Kolkata')+interval '1 hour') AT TIME ZONE 'Asia/Kolkata' END
    WHERE institution_id=$1 AND profile_id=$2`,[j.institutionId,j.profileId,status,JSON.stringify(states),digest]);
}

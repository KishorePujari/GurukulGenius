import { db } from '../db.js';
import type { Client } from './people-import.js';
import { SetupConflict } from './onboarding.js';
import type { TenantAccessProfile } from '../services/tenant-access-service.js';
import type { Rates, Payment } from '../services/billing.js';

const today = "(now() AT TIME ZONE 'Asia/Kolkata')::date";
const eligible = `r.enabled AND NOT l.trial AND i.is_active AND i.launch_state='LIVE' AND l.expires_on>=${today}
  AND NOT EXISTS(SELECT FROM feature_flags f WHERE f.feature_code='LICENSE_MANAGEMENT' AND NOT f.is_enabled
    AND (f.scope_type='PRODUCT' OR (f.scope_type='INSTITUTION' AND f.scope_ref_id=i.id)))`;
const join = 'FROM subscription_rates r JOIN institution_licenses l USING(institution_id) JOIN institutions i ON i.id=l.institution_id';

async function audit(c:Client,id:string,event:string,payload:object,actor?:TenantAccessProfile) {
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','PLATFORM',$5,now())`,[id,actor?.accountId,actor?.profileId,event,JSON.stringify(payload)]);
}

export async function saveRates(c:Client,actor:TenantAccessProfile,r:Rates) {
  const contract = (await c.query('SELECT version,trial FROM institution_licenses WHERE institution_id=$1 FOR UPDATE',[r.institutionId])).rows[0];
  if (!contract || contract.version!==r.contractVersion || (contract.trial && r.enabled)) throw new SetupConflict('Refresh the plan. Trials cannot be billed.');
  const previous = (await c.query('SELECT version FROM subscription_rates WHERE institution_id=$1',[r.institutionId])).rows[0];
  if ((previous?.version??0)!==r.version) throw new SetupConflict('Rates changed. Refresh first.');
  await c.query(`INSERT INTO subscription_rates(institution_id,enabled,setup_paise,student_paise,annual_paise,updated_by)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(institution_id) DO UPDATE SET enabled=$2,setup_paise=$3,
    student_paise=$4,annual_paise=$5,updated_by=$6,updated_at=now(),version=subscription_rates.version+1`,
    [r.institutionId,r.enabled,r.setup,r.student,r.annual,actor.profileId]);
  await audit(c,r.institutionId,'BILLING_RATES_UPDATED',r,actor);
}

export async function summary(id:string,mode:string) {
  const rates=(await db.query(`SELECT enabled,version,setup_paise AS setup,student_paise AS student,annual_paise AS annual
    FROM subscription_rates WHERE institution_id=$1`,[id])).rows[0];
  const bills=(await db.query(`SELECT b.id,b.period::text,b.plan_name AS plan,b.students,b.student_paise AS student,
    b.annual_paise AS annual,b.setup_paise AS setup,b.total_paise::text AS total,b.paid_at AS paid,
    p.status,p.url FROM subscription_bills b LEFT JOIN subscription_checkouts p ON p.bill_id=b.id
      AND p.institution_id=b.institution_id AND p.mode=$2
    WHERE b.institution_id=$1 ORDER BY b.period DESC LIMIT 36`,[id,mode])).rows;
  return {rates,bills,mode};
}

export async function dueSchools() {
  return (await db.query(`SELECT i.id ${join} WHERE ${eligible} AND NOT EXISTS (
    SELECT FROM subscription_bills b WHERE b.institution_id=i.id AND b.period=date_trunc('month',${today})::date)
    ORDER BY i.id LIMIT 100`)).rows;
}

export async function generate(c:Client,id:string,actor?:TenantAccessProfile) {
  await c.query('SELECT institution_id FROM institution_licenses WHERE institution_id=$1 FOR UPDATE',[id]);
  const result=await c.query(`INSERT INTO subscription_bills(institution_id,period,plan_name,students,student_paise,setup_paise,annual_paise)
    SELECT i.id,date_trunc('month',${today})::date,l.plan_name,
      (SELECT count(*) FROM students WHERE institution_id=i.id AND is_active AND NOT soft_deleted),
      r.student_paise,CASE WHEN EXISTS(SELECT FROM subscription_bills WHERE institution_id=i.id) THEN 0 ELSE r.setup_paise END,
      CASE WHEN EXISTS(SELECT FROM subscription_bills WHERE institution_id=i.id AND annual_paise>0
        AND period>date_trunc('month',${today})-interval '12 months') THEN 0 ELSE r.annual_paise END
    ${join} WHERE i.id=$1 AND ${eligible} ON CONFLICT(institution_id,period) DO NOTHING RETURNING id,total_paise`,[id]);
  if (result.rowCount) await audit(c,id,'SUBSCRIPTION_BILL_CREATED',result.rows[0],actor);
  return Boolean(result.rowCount);
}

export async function reserve(c:Client,id:string,bill:string,mode:string,actor:TenantAccessProfile) {
  const row=(await c.query(`SELECT total_paise FROM subscription_bills WHERE institution_id=$1 AND id=$2
    AND paid_at IS NULL AND total_paise>=100 FOR UPDATE`,[id,bill])).rows[0];
  if (!row) throw new SetupConflict('Bill unavailable, already paid or below INR 1.');
  const result=await c.query(`INSERT INTO subscription_checkouts(institution_id,bill_id,mode) VALUES($1,$2,$3)
    ON CONFLICT(bill_id,mode) DO NOTHING`,[id,bill,mode]);
  if (result.rowCount) await audit(c,id,'SUBSCRIPTION_LINK_REQUESTED',{bill,mode},actor);
}

export async function outstanding(mode:string) {
  return (await db.query(`SELECT p.institution_id AS school,p.bill_id AS bill FROM subscription_checkouts p
    JOIN subscription_bills b ON b.id=p.bill_id AND b.institution_id=p.institution_id
    WHERE p.mode=$1 AND b.paid_at IS NULL AND p.status NOT IN ('paid','expired','cancelled')
    AND (p.checked_at IS NULL OR p.checked_at<now()-interval '10 minutes')
    ORDER BY p.checked_at NULLS FIRST LIMIT 20`,[mode])).rows;
}

export async function reconcile(c:Client,id:string,bill:string,mode:string,resolve:(payment:Payment)=>Promise<{id:string;status:string;short_url:string}>) {
  const row=(await c.query(`SELECT p.reference,p.provider_id AS provider,b.total_paise AS amount
    FROM subscription_checkouts p JOIN subscription_bills b ON b.institution_id=p.institution_id AND b.id=p.bill_id
    WHERE p.institution_id=$1 AND p.bill_id=$2 AND p.mode=$3 AND b.paid_at IS NULL FOR UPDATE OF p,b`,[id,bill,mode])).rows[0];
  if (!row) throw new SetupConflict('Payment not available.');
  const link=await resolve({...row,amount:Number(row.amount)});
  await c.query(`UPDATE subscription_checkouts SET provider_id=$4,url=$5,status=$6,checked_at=now()
    WHERE institution_id=$1 AND bill_id=$2 AND mode=$3`,[id,bill,mode,link.id,link.short_url,link.status]);
  if (mode==='live' && link.status==='paid') {
    await c.query('UPDATE subscription_bills SET paid_at=now() WHERE institution_id=$1 AND id=$2',[id,bill]);
    await audit(c,id,'SUBSCRIPTION_PAYMENT_CONFIRMED',{bill,provider:link.id});
  }
}

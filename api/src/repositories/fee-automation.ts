import {db} from '../db.js';
import {env} from '../config.js';
import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';

const today="(now() AT TIME ZONE 'Asia/Kolkata')::date";
export async function dueCampuses() {
  return (await db.query(`SELECT DISTINCT i.institution_id AS "institutionId",i.campus_id AS "campusId"
    FROM fee_invoices i JOIN institutions t ON t.id=i.institution_id AND t.is_active
    JOIN campuses cp ON cp.id=i.campus_id AND cp.institution_id=t.id AND cp.is_active
    WHERE i.next_fee_check<=${today} AND upper(t.code)<>upper($1)
      AND t.launch_state NOT IN ('ARCHIVED','SUSPENDED')`,[env.DEMO_INSTITUTION_CODE])).rows;
}
type Campus=Pick<Scope,'institutionId'|'campusId'>;
export async function batch(c:Client,s:Campus) {
  const ids=[s.institutionId,s.campusId];
  await c.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',ids.slice(0,1));
  return (await c.query(`WITH work AS (
    SELECT id FROM fee_invoices WHERE institution_id=$1 AND campus_id=$2 AND next_fee_check<=${today}
    ORDER BY next_fee_check,id LIMIT 100
  ), picked AS (
    UPDATE fee_invoices SET next_fee_check=${today}+1 WHERE institution_id=$1 AND campus_id=$2
      AND id IN (SELECT id FROM work) RETURNING *
  )
  SELECT i.id,p.late_rule AS rule,p.remind_days AS reminder,${today}-p.due AS days,b.late,
    b.balance>b.late AS principal, b.balance>0 AS unpaid,b.refunding OR EXISTS(
      SELECT FROM fee_payment_intents t WHERE t.institution_id=$1 AND t.campus_id=$2
        AND t.invoice_id=i.id AND t.status IN ('Pending','Review')) AS blocked
  FROM picked i JOIN fee_plans p ON p.institution_id=$1 AND p.campus_id=$2 AND p.id=i.plan_id
  JOIN fee_balances b ON b.institution_id=$1 AND b.campus_id=$2 AND b.invoice_id=i.id
  JOIN students st ON st.id=i.student_id AND st.institution_id=$1 AND st.campus_id=$2
    AND st.is_active AND NOT st.soft_deleted`,ids)).rows;
}

export async function finish(c:Client,s:Campus,ids:string[]) {
  if (ids.length) await c.query(`UPDATE fee_invoices SET next_fee_check=NULL WHERE institution_id=$1
    AND campus_id=$2 AND id=ANY($3::uuid[])`,[s.institutionId,s.campusId,ids]);
}

export async function charge(c:Client,s:Campus,id:string,amount:number) {
  await c.query(`INSERT INTO fee_late_charges(institution_id,campus_id,invoice_id,charged_on,amount)
    VALUES($1,$2,$3,${today},$4) ON CONFLICT DO NOTHING`,[s.institutionId,s.campusId,id,amount]);
}

export async function remind(c:Client,s:Campus,id:string,stage:string) {
  // Claim each recipient and enqueue in the same transaction. Never put student or payment data in push text.
  return (await c.query(`WITH eligible AS (
    SELECT DISTINCT ap.id FROM fee_invoices i
    JOIN student_parents sp ON sp.student_id=i.student_id
    JOIN auth_accounts a ON (a.mobile=sp.mobile_number OR sp.mobile_lookup=contact_index(a.mobile))
      AND a.is_active AND NOT a.is_locked
    JOIN auth_profiles ap ON ap.account_id=a.id AND ap.institution_id=$1 AND ap.is_active
      AND ap.profile_type='PARENT' AND (ap.campus_id=$2 OR ap.campus_id IS NULL)
    JOIN auth_profile_roles pr ON pr.profile_id=ap.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code='PARENT'
    WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.id=$3
    AND EXISTS(SELECT FROM notification_catalog WHERE notification_code='FEE_REMINDER' AND is_active AND default_enabled)
    AND NOT EXISTS(SELECT FROM institution_notification_policies WHERE institution_id=$1
      AND notification_code='FEE_REMINDER' AND role_code IN ('*','PARENT') AND is_active
      AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM notification_role_policy_defaults WHERE notification_code='FEE_REMINDER'
      AND role_code IN ('*','PARENT') AND is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM user_notification_preferences WHERE account_id=a.id AND profile_id=ap.id
      AND notification_code='FEE_REMINDER' AND NOT is_enabled AND NOT notification_required('FEE_REMINDER','PARENT',$1))
  ), claimed AS (
    INSERT INTO fee_reminder_logs(institution_id,campus_id,invoice_id,profile_id,stage,notification_id)
    SELECT $1,$2,$3,id,$4,gen_random_uuid() FROM eligible ON CONFLICT DO NOTHING RETURNING *
  )
  INSERT INTO notifications(id,institution_id,campus_id,profile_id,account_id,notification_code,title,
    message_body,deep_link,payload_json,channels_json,status,priority)
  SELECT l.notification_id,$1,$2,p.id,p.account_id,'FEE_REMINDER','School fee reminder',
    $5,'fees_collections.html','{"notificationCode":"FEE_REMINDER","deep_link":"fees_collections.html"}'::jsonb,
    '["PUSH","IN_APP"]'::jsonb,'PENDING','NORMAL'
    FROM claimed l JOIN auth_profiles p ON p.id=l.profile_id AND p.institution_id=$1`,
    [s.institutionId,s.campusId,id,stage,'A school fee is '+stage+'. Open Fees to review your invoice.'])).rowCount;
}

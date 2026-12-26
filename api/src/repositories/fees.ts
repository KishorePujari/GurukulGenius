import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import {SetupConflict} from './onboarding.js';
import type {Rules} from '../services/fee-schedule.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId,s.yearId];
// Keep the original invoice as the only collectible record across years.
export async function priorDues(c:Client,s:Scope,student?:string){
  return (await c.query(`SELECT y.id,y.display_name AS name,sum(b.balance)::text AS amount
    FROM institution_academic_years current_year
    JOIN institution_academic_years y ON y.institution_id=$1 AND y.start_date<current_year.start_date AND y.is_active
    JOIN fee_invoices i ON i.institution_id=$1 AND i.campus_id=$2 AND i.year_id=y.id
    JOIN fee_plans p ON p.institution_id=$1 AND p.campus_id=$2 AND p.id=i.plan_id
    JOIN fee_balances b ON b.institution_id=$1 AND b.campus_id=$2 AND b.invoice_id=i.id
    JOIN student_academic_details d ON d.institution_id=$1 AND d.campus_id=$2 AND d.student_id=i.student_id
      AND d.academic_year_id=$3 AND d.is_active
    WHERE current_year.institution_id=$1 AND current_year.id=$3 AND ($4::uuid IS NULL OR i.student_id=$4)
      AND b.balance>0 AND (NOT p.special OR b.paid>0)
    GROUP BY y.id ORDER BY y.start_date DESC`,[...keys(s),student??null])).rows;
}
export async function students(c:Client,s:Scope,query:string,id?:string) {
  return (await c.query(`SELECT st.id,st.full_name AS name,st.admission_number AS admission,r.fee_plan AS plan
    FROM students st JOIN student_academic_details d ON d.student_id=st.id AND d.institution_id=$1 AND d.campus_id=$2
    LEFT JOIN admission_requests r ON r.institution_id=$1 AND r.campus_id=$2 AND r.student_id=st.id
      AND r.section_id=d.campus_course_section_id
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND d.academic_year_id=$3 AND d.is_active AND d.is_current
      AND st.is_active AND NOT st.soft_deleted AND ($5::uuid IS NULL OR st.id=$5)
      AND strpos(lower(st.full_name||' '||coalesce(st.admission_number,'')),lower($4))>0
    ORDER BY st.full_name,st.id LIMIT 25`,[...keys(s),query,id])).rows;
}
export async function plans(c:Client,s:Scope) {
  return (await c.query(`SELECT id,name,components,total,due::text,schedule FROM fee_plans
    WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND parent_id IS NULL AND NOT special AND transfer_id IS NULL
    AND NOT EXISTS(SELECT FROM store_kits WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND plan_id=fee_plans.id)
    ORDER BY name`,keys(s))).rows;
}
export async function create(c:Client,s:Scope,actor:string,name:string,due:string,components:{name:string;amount:number}[],rules?:Rules,parent?:string) {
  const total=components.reduce((sum,x)=>sum+x.amount,0);
  return (await c.query(`INSERT INTO fee_plans(institution_id,campus_id,year_id,name,due,components,total,created_by,schedule,late_rule,remind_days,parent_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [...keys(s),name,due,JSON.stringify(components),total,actor,rules?.cycle||'Once',rules?.late,rules?.remind,parent])).rows[0].id as string;
}
export async function issue(c:Client,s:Scope,actor:string,plan:string,student:string,special=false) {
  const row=await c.query(`INSERT INTO fee_invoices(institution_id,campus_id,year_id,created_by,plan_id,student_id,next_fee_check)
    SELECT institution_id,campus_id,year_id,$4,id,$6,
      CASE WHEN remind_days IS NOT NULL OR late_rule IS NOT NULL THEN due-coalesce(remind_days,0) END FROM fee_plans
    WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND special=$7 AND transfer_id IS NULL
      AND NOT EXISTS(SELECT FROM store_kits WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND plan_id=$5)
      AND (parent_id=$5 OR
      (id=$5 AND parent_id IS NULL AND schedule='Once')) ORDER BY due RETURNING id`,
    [...keys(s),actor,plan,student,special]);
  if (!row.rowCount) throw new SetupConflict('Plan unavailable for this campus and year.');
  return row.rows[0].id as string;
}
export async function invoices(c:Client,s:Scope,student:string|undefined,q:string,page:number,id?:string) {
  return (await c.query(`SELECT i.id,st.full_name AS name,st.admission_number AS admission,p.name AS plan,
      i.student_id AS student,b.cancelled,b.transferred,b.refunding,p.special,p.due::text,p.total+b.late AS total,p.components,b.paid,b.balance,b.refunded,b.discount,b.pending,b.late,
      (SELECT t.amount FROM fee_payment_intents t WHERE t.institution_id=$1 AND t.campus_id=$2 AND t.invoice_id=i.id
        AND t.status='Pending') AS "checkoutAmount",
      EXISTS(SELECT FROM fee_payment_intents t WHERE t.institution_id=$1 AND t.campus_id=$2 AND t.invoice_id=i.id
        AND t.status='Pending' AND (t.family_id IS NOT NULL OR t.checkout_total IS NOT NULL)) AS combined,
      (SELECT t.mode FROM fee_payment_intents t WHERE t.institution_id=i.institution_id
        AND t.campus_id=i.campus_id AND t.invoice_id=i.id AND t.status IN ('Pending','Review')) AS "checkoutMode",
      (SELECT t.status FROM fee_payment_intents t WHERE t.institution_id=i.institution_id
        AND t.campus_id=i.campus_id AND t.invoice_id=i.id AND t.status IN ('Pending','Review')) AS checkout,
      (st.is_active AND NOT st.soft_deleted AND st.campus_id=i.campus_id) AS enrolled,
      p.due<(now() AT TIME ZONE 'Asia/Kolkata')::date AS overdue
    FROM fee_invoices i JOIN fee_plans p ON p.id=i.plan_id AND p.institution_id=i.institution_id AND p.campus_id=i.campus_id
    JOIN students st ON st.id=i.student_id AND st.institution_id=i.institution_id
    JOIN fee_balances b ON b.institution_id=i.institution_id AND b.campus_id=i.campus_id AND b.invoice_id=i.id
    WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.year_id=$3 AND ($4::uuid IS NULL OR i.student_id=$4)
      AND (NOT p.special OR b.paid>0 OR b.cancelled)
    AND strpos(lower(st.full_name||' '||coalesce(st.admission_number,'')||' '||p.name),lower($5))>0
    AND ($7::uuid IS NULL OR i.id=$7) ORDER BY (b.balance>0) DESC,p.due,i.id LIMIT 26 OFFSET $6`,
    [...keys(s),student,q,(page-1)*25,id])).rows;
}
export async function receipts(c:Client,s:Scope,id:string) {
  return (await c.query(`SELECT id,method,reference,amount,created_at AS date FROM fee_receipt_allocations
    WHERE institution_id=$1 AND campus_id=$2 AND invoice_id=$3 ORDER BY created_at DESC`,[s.institutionId,s.campusId,id])).rows;
}
const invoiceKeys=(s:Scope,id:string)=>[s.institutionId,s.campusId,id];
export async function history(c:Client,s:Scope,id:string,account:string,review:boolean,finance:boolean) {
  const concessions=(await c.query(`SELECT d.id,d.amount,coalesce(d.decision,'Pending') AS status,
    CASE WHEN $5 THEN d.reason END AS reason,CASE WHEN $5 THEN d.review_note END AS note,
    ($5 AND d.decision IS NULL AND p.account_id<>$4) AS actionable
    FROM fee_concessions d JOIN auth_profiles p ON p.id=d.requested_by
    WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.invoice_id=$3 ORDER BY d.created_at DESC`,
    [...invoiceKeys(s,id),account,review])).rows;
  const events=(await c.query(`SELECT receipt_id AS receipt,kind,amount,created_at AS date,
    CASE WHEN $4 THEN reference END AS reference,CASE WHEN $4 THEN note END AS note
    FROM fee_receipt_events WHERE institution_id=$1 AND campus_id=$2 AND invoice_id=$3
    AND ($4 OR kind='Refund') ORDER BY created_at DESC`,[...invoiceKeys(s,id),finance])).rows;
  return {concessions,events};
}
export async function request(c:Client,s:Scope,id:string,actor:string,amount:number,reason:string) {
  return (await c.query(`INSERT INTO fee_concessions(institution_id,campus_id,invoice_id,requested_by,amount,reason)
    VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,[...invoiceKeys(s,id),actor,amount,reason])).rows[0].id as string;
}
export async function decide(c:Client,s:Scope,id:string,actor:string,requestId:string,decision:string,note:string) {
  await c.query(`UPDATE fee_concessions SET reviewed_by=$4,reviewed_at=now(),decision=$6,review_note=$7
    WHERE institution_id=$1 AND campus_id=$2 AND invoice_id=$3 AND id=$5 AND decision IS NULL`,
    [...invoiceKeys(s,id),actor,requestId,decision,note]);
}
export async function record(c:Client,s:Scope,id:string,actor:string,kind:string,
  data:{receipt:string;amount:number;reference:string;note:string}) {
  if (kind==='Refund') await c.query(`UPDATE fee_invoices i SET next_fee_check=(now() AT TIME ZONE 'Asia/Kolkata')::date+1
    FROM fee_plans p WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.id=$3 AND i.next_fee_check IS NULL
      AND p.id=i.plan_id AND p.institution_id=$1 AND p.campus_id=$2 AND (p.late_rule IS NOT NULL OR p.remind_days IS NOT NULL)`,
    invoiceKeys(s,id));
  return (await c.query(`INSERT INTO fee_receipt_events(institution_id,campus_id,invoice_id,created_by,kind,receipt_id,amount,reference,note)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [...invoiceKeys(s,id),actor,kind,data.receipt,data.amount,data.reference,data.note])).rows[0].id as string;
}
export async function collect(c:Client,s:Scope,actor:string,id:string,p:{amount:number;method:string;reference:string}) {
  return (await c.query(`INSERT INTO fee_collections(institution_id,campus_id,invoice_id,amount,method,reference,created_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[s.institutionId,s.campusId,id,p.amount,p.method,p.reference,actor])).rows[0].id as string;
}
export async function audit(c:Client,s:Scope,actor:{accountId:string;profileId:string},action:string,id:string) {
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','FEES',$5,now())`,[s.institutionId,actor.accountId,actor.profileId,
    'FEE_'+action.toUpperCase(),JSON.stringify({campusId:s.campusId,id})]);
}

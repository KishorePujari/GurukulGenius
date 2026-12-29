import type {Client} from './people-import.js';
import type {Scope} from './books.js';
import {SetupConflict} from './onboarding.js';
import {db} from '../db.js';

export async function postPayroll(c:Client,school:string,campus:string,run:string,key:string){
  const result=await c.query(`WITH items AS (
    SELECT r.run_month,pgp_sym_decrypt(i.encrypted_statement,$4)::jsonb AS v
    FROM payroll_runs r JOIN payroll_run_items i ON i.payroll_run_id=r.id
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.id=$3 AND r.status='APPROVED' AND r.run_code LIKE 'GG_MONTH_%'
  ) INSERT INTO book_payroll(institution_id,campus_id,run_id,day,net,deductions)
    SELECT $1,$2,$3,run_month,sum((v->>'net')::bigint),sum((v->>'deductions')::bigint)
    FROM items GROUP BY run_month HAVING bool_and(coalesce((v->>'net')::bigint+(v->>'deductions')::bigint=(v->>'earned')::bigint,false))
    ON CONFLICT(run_id) DO NOTHING`,[school,campus,run,key]);
  if(!result.rowCount) throw new SetupConflict('Cannot post payroll. Check statements and existing postings.');
}
export async function missing(c:Client,s:Scope,end:string){
  return (await c.query(`SELECT r.id,r.campus_id AS campus FROM payroll_runs r
    WHERE r.institution_id=$1 AND r.status='APPROVED' AND r.run_month<=$2 AND r.run_code LIKE 'GG_MONTH_%'
    AND ($3::uuid IS NULL OR r.campus_id=$3) AND NOT EXISTS
    (SELECT FROM book_payroll p WHERE p.institution_id=$1 AND p.run_id=r.id) LIMIT 51`,
    [s.institutionId,end,s.campusId])).rows;
}
export async function schedule(c:Client,s:Scope,id:string,profile:string,account:string){
  const r=await c.query(`INSERT INTO book_schedules(institution_id,campus_id,template,next_day,creator,maker)
    SELECT $1,$2,id,(day+interval '1 month')::date,$4,$5 FROM expense_bills
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3 AND state='Approved' AND bill NOT LIKE 'AUTO-%'
    AND NOT EXISTS(SELECT FROM store_invoices WHERE institution_id=$1 AND campus_id=$2 AND bill_id=$3)
    AND NOT EXISTS(SELECT FROM facility_orders WHERE institution_id=$1 AND campus_id=$2 AND bill_id=$3)
    AND NOT EXISTS(SELECT FROM giving_spending WHERE institution_id=$1 AND campus_id=$2 AND bill_id=$3)
    AND day>=date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata')::date - interval '1 month'
    RETURNING id`,[s.institutionId,s.campusId,id,profile,account]);
  if(!r.rowCount) throw new SetupConflict('Choose an approved original bill from this or the previous month.');
}
export async function stop(c:Client,s:Scope,id:string){
  const r=await c.query(`UPDATE book_schedules SET active=false WHERE institution_id=$1 AND campus_id=$2 AND id=$3 AND active`,
    [s.institutionId,s.campusId,id]);
  if(!r.rowCount) throw new SetupConflict('Schedule no longer active.');
}
export async function schedules(c:Client,s:Scope){
  return (await c.query(`SELECT r.id,r.campus_id AS campus,r.next_day::text AS due,b.amount,b.vendor,b.bill FROM book_schedules r
    JOIN expense_bills b ON b.institution_id=$1 AND b.campus_id=r.campus_id AND b.id=r.template
    WHERE r.institution_id=$1 AND ($2::uuid IS NULL OR r.campus_id=$2) AND r.active ORDER BY r.next_day,r.id`,
    [s.institutionId,s.campusId])).rows;
}
export async function due(){
  return (await db.query(`SELECT DISTINCT institution_id AS school,campus_id AS campus FROM book_schedules
    WHERE active AND next_day<=(now() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY school,campus LIMIT 100`)).rows;
}
export async function generate(c:Client,school:string,campus:string){
  return (await c.query(`WITH due AS (
    SELECT r.*,b.category,b.amount,b.vendor,b.purpose,extract(day from b.day)::int n
    FROM book_schedules r JOIN expense_bills b ON b.institution_id=$1 AND b.campus_id=$2 AND b.id=r.template
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.active
    AND r.next_day<=(now() AT TIME ZONE 'Asia/Kolkata')::date
    ORDER BY r.next_day LIMIT 100 FOR UPDATE OF r SKIP LOCKED
  ), inserted AS (
    INSERT INTO expense_bills(institution_id,campus_id,day,category,vendor,bill,purpose,amount,maker,created_by)
    SELECT $1,$2,next_day,category,vendor,'AUTO-'||upper(template::text)||'-'||to_char(next_day,'YYYYMM'),
      purpose,amount,maker,creator FROM due ON CONFLICT DO NOTHING RETURNING id
  ) UPDATE book_schedules r SET next_day=least(date_trunc('month',d.next_day)::date+interval '1 month'+(d.n-1)*interval '1 day',
    date_trunc('month',d.next_day)::date+interval '2 months - 1 day')::date FROM due d
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.id=d.id RETURNING r.id,r.creator,r.maker`,[school,campus])).rows;
}
import {readEvidence,storeEvidence} from './managed-evidence.js';
export async function attach(c:Client,s:Scope,id:string,profile:string,mime:string,bytes:Buffer,key:string){
  const bill=await c.query(`SELECT 1 FROM expense_bills WHERE institution_id=$1 AND campus_id=$2
    AND id=$3 AND state='Pending' FOR UPDATE`,[s.institutionId,s.campusId,id]);
  if(!bill.rowCount)throw new SetupConflict('Attach evidence before approval.');
  const path=await storeEvidence(c,s,'book_documents',profile,bytes,key);
  const result=await c.query(`INSERT INTO book_documents(institution_id,campus_id,bill_id,creator,mime,managed_path)
    SELECT $1,$2,id,$4,$5,$6 FROM expense_bills
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3 AND state='Pending'`,
    [s.institutionId,s.campusId,id,profile,mime,path]);
  if(!result.rowCount) throw new SetupConflict('Attach evidence before approval.');
}
export async function document(c:Client,s:Scope,id:string,key:string){
  const row=(await c.query(`SELECT managed_path,mime,pgp_sym_decrypt_bytea(encrypted,$4) AS bytes FROM book_documents
    WHERE institution_id=$1 AND campus_id=$2 AND bill_id=$3`,[s.institutionId,s.campusId,id,key])).rows[0];
  if(!row) throw new SetupConflict('Attachment unavailable.');
  await readEvidence(c,s,row,key);
  return {mime:row.mime,content:row.bytes.toString('base64')};
}
export async function yearLock(c:Client,school:string){
  await c.query("SELECT pg_advisory_xact_lock(hashtextextended('books:'||$1::text,0))",[school.toLowerCase()]);
}
export async function annual(c:Client,s:Scope,start:string,end:string){
  const args=[s.institutionId,s.campusId,start,end];
  const rows=(await c.query(`SELECT debit,credit,coalesce(sum(amount) FILTER(WHERE day<$3),0) AS opening,
    coalesce(sum(amount) FILTER(WHERE day>=$3),0) AS movement FROM operating_journal
    WHERE institution_id=$1 AND ($2::uuid IS NULL OR campus_id=$2) AND day<=$4 GROUP BY debit,credit ORDER BY debit,credit`,args)).rows;
  const last=(await c.query(`SELECT ending::text FROM book_years WHERE institution_id=$1 AND reopened_at IS NULL
    ORDER BY ending DESC LIMIT 1`,[s.institutionId])).rows[0]?.ending;
  const holds=(await c.query(`SELECT
    (SELECT count(*) FROM expense_bills WHERE institution_id=$1 AND state='Pending' AND day<=$2) AS bills,
    (SELECT count(*) FROM book_schedules WHERE institution_id=$1 AND active AND next_day<=$2) AS schedules,
    (SELECT count(*) FROM payroll_runs WHERE institution_id=$1 AND status='REVIEW' AND run_month<=$2) AS payroll,
    (SELECT count(*) FROM fee_refund_jobs WHERE institution_id=$1 AND state IN ('Requested','Queued','Processing','Review')
      AND (created_at AT TIME ZONE 'Asia/Kolkata')::date<=$2) AS refunds`,
    [s.institutionId,end])).rows[0];
  return {rows,last,holds};
}
export async function unreconciled(c:Client,school:string,end:string){
  return (await c.query(`WITH days AS (
    SELECT day FROM fee_gateway_lines WHERE institution_id=$1 UNION SELECT day FROM fee_settlements WHERE institution_id=$1
    UNION SELECT day FROM fee_bank_entries WHERE institution_id=$1
    UNION SELECT (updated_at AT TIME ZONE 'Asia/Kolkata')::date FROM fee_refund_jobs WHERE institution_id=$1 AND state='Processed'
    UNION SELECT (created_at AT TIME ZONE 'Asia/Kolkata')::date FROM fee_collections WHERE institution_id=$1 AND method='Razorpay'
  ) SELECT d.day::text,cl.version FROM days d LEFT JOIN LATERAL (
    SELECT version FROM fee_day_closes WHERE institution_id=$1 AND day=d.day ORDER BY closed_at DESC LIMIT 1
  ) cl ON true WHERE d.day<=$2 AND NOT EXISTS(SELECT FROM book_years WHERE institution_id=$1 AND reopened_at IS NULL
    AND ending>=d.day) ORDER BY d.day`,[school,end])).rows;
}
export async function close(c:Client,school:string,end:string,profile:string,data:object){
  await c.query(`INSERT INTO book_years(institution_id,ending,closed_by,snapshot) VALUES($1,$2,$3,$4)`,
    [school,end,profile,JSON.stringify(data)]);
}
export async function reopen(c:Client,school:string,end:string,profile:string,reason:string){
  await c.query(`UPDATE book_years SET reopened_by=$3,reopened_at=now(),reason=$4
    WHERE institution_id=$1 AND ending=$2 AND reopened_at IS NULL`,[school,end,profile,reason]);
}

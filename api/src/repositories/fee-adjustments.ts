import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import {SetupConflict} from './onboarding.js';
import {db} from '../db.js';
import {record,audit} from './fees.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
export async function credit(c:Client,s:Scope,student:string){
  return Number((await c.query(`SELECT coalesce(sum(amount),0) AS balance FROM student_credit_statement
    WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3`,[...keys(s),student])).rows[0].balance);
}
export async function statement(c:Client,s:Scope,student:string,page:number,internal:boolean){
  const rows=(await c.query(`SELECT id,kind,amount,method,reference,created_at AS date,invoice_id AS invoice,
    CASE WHEN $5 THEN note END AS note FROM student_credit_statement WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3
    ORDER BY created_at DESC,id LIMIT 26 OFFSET $4`,[...keys(s),student,(page-1)*25,internal])).rows;
  return {balance:await credit(c,s,student),rows:rows.slice(0,25),more:rows.length>25};
}
export async function checkReference(c:Client,s:Scope,ref:string){
  if((await c.query(`SELECT FROM fee_credits WHERE institution_id=$1 AND reference=$2
    UNION ALL SELECT FROM fee_collections WHERE institution_id=$1 AND reference=$2`,[s.institutionId,ref])).rowCount)
    throw new SetupConflict('Transaction reference already recorded.');
}
export async function entry(c:Client,s:Scope,student:string,profile:string,
  kind:'Advance'|'Applied'|'Cancellation',amount:number,method:string,ref:string,note:string,invoice?:string){
  return (await c.query(`INSERT INTO fee_credits(institution_id,campus_id,year_id,student_id,created_by,kind,amount,method,reference,note,invoice_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
    [...keys(s),s.yearId,student,profile,kind,amount,method,ref,note,invoice])).rows[0].id as string;
}
export async function cancel(c:Client,s:Scope,id:string,profile:string,note:string){
  const args=[...keys(s),id];
  await c.query(`INSERT INTO fee_voids(institution_id,campus_id,invoice_id,created_by,reason) VALUES($1,$2,$3,$4,$5)`,
    [...args,profile,note]);
  await c.query('UPDATE fee_invoices SET next_fee_check=NULL WHERE institution_id=$1 AND campus_id=$2 AND id=$3',args);
}
export async function requestRefund(c:Client,s:Scope,invoice:string,profile:string,p:{receipt:string;amount:number;note:string}){
  return (await c.query(`INSERT INTO fee_refund_jobs(institution_id,campus_id,invoice_id,requested_by,receipt_id,amount,reason)
    VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[...keys(s),invoice,profile,p.receipt,p.amount,p.note])).rows[0].id as string;
}
export async function jobs(c:Client,s:Scope,invoice:string,account:string,internal:boolean){
  return (await c.query(`SELECT j.id,j.amount,j.receipt_id AS receipt,j.state,j.created_at AS date,
    CASE WHEN $5 THEN j.reason END AS reason,j.state='Requested' AND p.account_id<>$4 AS actionable
    FROM fee_refund_jobs j JOIN auth_profiles p ON p.id=j.requested_by AND p.institution_id=$1
    WHERE j.institution_id=$1 AND j.campus_id=$2 AND j.invoice_id=$3 ORDER BY j.created_at DESC`,
    [...keys(s),invoice,account,internal])).rows;
}
export async function review(c:Client,s:Scope,invoice:string,id:string,profile:string,account:string,approve:boolean){
  const updated=await c.query(`UPDATE fee_refund_jobs j SET state=$7,reviewed_by=$5,updated_at=now()
    FROM auth_profiles p WHERE j.institution_id=$1 AND j.campus_id=$2 AND j.invoice_id=$3 AND j.id=$4
      AND j.state='Requested' AND p.id=j.requested_by AND p.institution_id=$1 AND p.account_id<>$6`,
    [...keys(s),invoice,id,profile,account,approve?'Queued':'Rejected']);
  if(!updated.rowCount) throw new SetupConflict('A different account must review a pending refund.');
}
export type Job=Scope&{id:string;invoice:string;receipt:string;amount:string;merchant:string;fingerprint:string;
  link:string;intent:string;total:string;payment:string|null;refund:string|null;attempts:number;profileId:string;accountId:string};
export async function claim(c:Client=db,target?:string):Promise<Job|undefined>{
  return (await c.query(`WITH picked AS (
    SELECT id FROM fee_refund_jobs WHERE state IN ('Queued','Processing') AND next_check<=now()
      AND ($1::uuid IS NULL OR id=$1)
    ORDER BY next_check LIMIT 1 FOR UPDATE SKIP LOCKED
  ), work AS (
    UPDATE fee_refund_jobs SET next_check=now()+interval '5 minutes',attempts=attempts+1,state='Processing'
    WHERE id IN (SELECT id FROM picked) RETURNING *
  ) SELECT j.institution_id AS "institutionId",j.campus_id AS "campusId",i.year_id AS "yearId",
    j.id,j.invoice_id AS invoice,j.receipt_id AS receipt,j.amount,j.payment_id AS payment,j.provider_id AS refund,j.attempts,
    j.reviewed_by AS "profileId",a.account_id AS "accountId",h.merchant,h.merchant_key AS fingerprint,h.provider AS link,
    h.id AS intent,coalesce(h.checkout_total,h.amount) AS total
    FROM work j JOIN fee_invoices i ON i.id=j.invoice_id AND i.institution_id=j.institution_id AND i.campus_id=j.campus_id
    JOIN auth_profiles a ON a.id=j.reviewed_by
    JOIN fee_payment_intents t ON t.receipt_id=j.receipt_id AND t.institution_id=j.institution_id AND t.campus_id=j.campus_id
      AND t.invoice_id=i.id AND t.status='Paid' AND t.mode='live'
    JOIN fee_payment_intents h ON h.id=coalesce(t.family_id,t.id) AND h.institution_id=j.institution_id AND h.campus_id=j.campus_id`,[target])).rows[0];
}
export async function finish(c:Client,j:Job,state:'Processed'|'Processing'|'Failed'|'Review',payment?:string,refund?:string){
  await c.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',[j.institutionId]);
  const updated=await c.query(`UPDATE fee_refund_jobs SET state=$4,payment_id=coalesce($5,payment_id),
    provider_id=coalesce($6,provider_id),updated_at=now(),next_check=now()+interval '5 minutes'
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3 AND state='Processing' AND attempts=$7`,
    [...keys(j),j.id,state,payment,refund,j.attempts]);
  if(!updated.rowCount) return;
  if(state==='Processed'){
    if(!refund) throw new SetupConflict('Refund reference required.');
    await record(c,j,j.invoice,j.profileId,'Refund',{
      receipt:j.receipt,amount:Number(j.amount),reference:refund,note:'Razorpay refund verified'});
    if((await c.query('SELECT FROM fee_registrations WHERE institution_id=$1 AND campus_id=$2 AND invoice_id=$3',
      [...keys(j),j.invoice])).rowCount) await cancel(c,j,j.invoice,j.profileId,'Registration refunded');
  }
  if(state!=='Processing') await audit(c,j,j,'refund_'+state,j.id);
}

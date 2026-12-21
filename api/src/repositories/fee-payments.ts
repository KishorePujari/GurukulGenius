import {db} from '../db.js';
import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import {audit,collect} from './fees.js';
import {SetupConflict} from './onboarding.js';

export type Intent={id:string;school:string;campus:string;invoice:string;amount:string;mode:string;
  provider:string|null;status:string;created:Date;profileId:string};
const columns=`id,institution_id AS school,campus_id AS campus,invoice_id AS invoice,amount,mode,
  provider,status,created_at AS created,created_by AS "profileId"`;
const keys=(s:Scope,id:string)=>[s.institutionId,s.campusId,id];

export async function active(c:Client,s:Scope,id:string):Promise<Intent|undefined> {
  return (await c.query(`SELECT ${columns} FROM fee_payment_intents
    WHERE institution_id=$1 AND campus_id=$2 AND invoice_id=$3 AND status IN ('Pending','Review')`,keys(s,id))).rows[0];
}
export async function attempts(c:Client,s:Scope,id:string) {
  return (await c.query(`SELECT provider,status,amount,mode,created_at AS date FROM fee_payment_intents
    WHERE institution_id=$1 AND campus_id=$2 AND invoice_id=$3 ORDER BY created_at DESC LIMIT 25`,keys(s,id))).rows;
}
export async function reserve(c:Client,s:Scope,invoice:string,amount:number,mode:string,actor:{profileId:string;accountId:string}) {
  const row:Intent=(await c.query(`INSERT INTO fee_payment_intents(institution_id,campus_id,invoice_id,amount,mode,created_by)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING ${columns}`,[...keys(s,invoice),amount,mode,actor.profileId])).rows[0];
  await audit(c,s,actor,'checkout',row.id);
  return row;
}

export async function apply(c:Client,p:Intent,provider:string|null,status:string) {
  // Same lock order as cashier and concession writes. Never hold locks across provider calls.
  await c.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',[p.school]);
  const row=(await c.query(`SELECT t.status,t.provider,i.year_id AS year,b.balance,a.account_id AS account
    FROM fee_payment_intents t JOIN fee_invoices i ON i.id=t.invoice_id AND i.institution_id=t.institution_id AND i.campus_id=t.campus_id
    JOIN fee_balances b ON b.invoice_id=i.id AND b.institution_id=i.institution_id AND b.campus_id=i.campus_id
    JOIN auth_profiles a ON a.id=t.created_by AND a.institution_id=t.institution_id
    WHERE t.institution_id=$1 AND t.campus_id=$2 AND t.id=$3 FOR UPDATE OF t`,[p.school,p.campus,p.id])).rows[0];
  if (!row) throw new SetupConflict('Payment unavailable.');
  if (row.status!=='Pending') return row.status as string;
  if (row.provider && row.provider!==provider) throw new SetupConflict('Refresh payment status.');
  const s={institutionId:p.school,campusId:p.campus,yearId:row.year};
  let receipt;
  if (status==='Paid') {
    if (p.mode!=='live'||!provider||Number(row.balance)!==Number(p.amount)) status='Review';
    else receipt=await collect(c,s,p.profileId,p.invoice,{amount:Number(p.amount),method:'Razorpay',reference:provider});
  }
  await c.query(`UPDATE fee_payment_intents SET status=$4,provider=$5,receipt_id=$6,
    updated_at=now(),next_check=now()+interval '3 minutes' WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,
    [p.school,p.campus,p.id,status,provider,receipt]);
  if (status!=='Pending') await audit(c,s,{accountId:row.account,profileId:p.profileId},'gateway_'+status.replace(' ','_'),p.id);
  return status;
}

export async function due(school:string,mode:string):Promise<Intent[]> {
  return (await db.query(`UPDATE fee_payment_intents SET next_check=now()+interval '3 minutes'
    WHERE institution_id=$1 AND mode=$2 AND status='Pending' AND id IN
    (SELECT id FROM fee_payment_intents WHERE institution_id=$1 AND mode=$2 AND status='Pending' AND next_check<=now()
      ORDER BY next_check LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING ${columns}`,[school,mode])).rows;
}
export async function wake(school:string,mode:string,id:string) {
  await db.query(`UPDATE fee_payment_intents SET next_check=now()
    WHERE institution_id=$1 AND mode=$2 AND id=$3 AND status='Pending'`,[school,mode,id]);
}

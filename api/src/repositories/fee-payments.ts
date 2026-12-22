import {db} from '../db.js';
import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import {audit,collect} from './fees.js';
import {SetupConflict} from './onboarding.js';

export type Intent={id:string;school:string;campus:string;invoice:string;amount:string;mode:string;
  provider:string|null;status:string;created:Date;profileId:string;merchant:string;fingerprint:string|null};
const columns=`id,institution_id AS school,campus_id AS campus,invoice_id AS invoice,coalesce(checkout_total,amount) AS amount,mode,
  provider,status,created_at AS created,created_by AS "profileId",merchant,merchant_key AS fingerprint`;
const keys=(s:Scope,id:string)=>[s.institutionId,s.campusId,id];

export async function active(c:Client,s:Scope,id:string):Promise<Intent|undefined> {
  return (await c.query(`SELECT ${columns} FROM fee_payment_intents
    WHERE institution_id=$1 AND campus_id=$2 AND id=(SELECT coalesce(family_id,id) FROM fee_payment_intents
      WHERE institution_id=$1 AND campus_id=$2 AND invoice_id=$3 AND status IN ('Pending','Review'))`,keys(s,id))).rows[0];
}
export async function attempts(c:Client,s:Scope,id:string) {
  return (await c.query(`SELECT coalesce(t.provider,h.provider) AS provider,t.status,t.amount,t.mode,t.merchant,t.created_at AS date
    FROM fee_payment_intents t LEFT JOIN fee_payment_intents h ON h.institution_id=$1 AND h.campus_id=$2 AND h.id=t.family_id
    WHERE t.institution_id=$1 AND t.campus_id=$2 AND t.invoice_id=$3 ORDER BY t.created_at DESC LIMIT 25`,keys(s,id))).rows;
}
export async function reserve(c:Client,s:Scope,invoice:string,amount:number,mode:string,actor:{profileId:string;accountId:string},
  merchant='legacy',fingerprint:string|null=null,balance=amount,others:{invoice:string;amount:number;balance:number}[]=[]) {
  const total=others.reduce((sum,x)=>sum+x.amount,amount);
  const row:Intent=(await c.query(`INSERT INTO fee_payment_intents(institution_id,campus_id,invoice_id,amount,mode,created_by,merchant,merchant_key,created_at,expected_balance,checkout_total)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,clock_timestamp(),$9,$10) RETURNING ${columns}`,
    [...keys(s,invoice),amount,mode,actor.profileId,merchant,fingerprint,balance,others.length?total:null])).rows[0];
  if(others.length) await c.query(`INSERT INTO fee_payment_intents(institution_id,campus_id,invoice_id,amount,mode,created_by,merchant,merchant_key,expected_balance,family_id,next_check)
    SELECT $1,$2,x.invoice,x.amount,$3,$4,$5,$6,x.balance,$7,'infinity'::timestamptz FROM jsonb_to_recordset($8::jsonb) x(invoice uuid,amount bigint,balance bigint)`,
    [s.institutionId,s.campusId,mode,actor.profileId,merchant,fingerprint,row.id,JSON.stringify(others)]);
  await audit(c,s,actor,'checkout',row.id);
  return row;
}

export async function apply(c:Client,p:Intent,provider:string|null,status:string,paymentId?:string) {
  // Same lock order as cashier and concession writes. Never hold locks across provider calls.
  await c.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',[p.school]);
  const rows=(await c.query(`SELECT t.id,t.invoice_id AS invoice,t.amount,coalesce(t.expected_balance,t.amount) AS expected,
    t.status,t.provider,i.year_id AS year,b.balance,a.account_id AS account
    FROM fee_payment_intents t JOIN fee_invoices i ON i.id=t.invoice_id AND i.institution_id=t.institution_id AND i.campus_id=t.campus_id
    JOIN fee_balances b ON b.invoice_id=i.id AND b.institution_id=i.institution_id AND b.campus_id=i.campus_id
    JOIN auth_profiles a ON a.id=t.created_by AND a.institution_id=t.institution_id
    WHERE t.institution_id=$1 AND t.campus_id=$2 AND (t.id=$3 OR t.family_id=$3)
    ORDER BY t.family_id NULLS FIRST,t.id FOR UPDATE OF t`,[p.school,p.campus,p.id])).rows as
    {id:string;invoice:string;amount:string;expected:string;status:string;provider:string;year:string;balance:string;account:string}[];
  const row=rows[0];
  if (!row) throw new SetupConflict('Payment unavailable.');
  if (row.status!=='Pending') return row.status as string;
  if (row.provider && row.provider!==provider) throw new SetupConflict('Refresh payment status.');
  const s={institutionId:p.school,campusId:p.campus,yearId:row.year};
  if(status==='Paid'&&(p.mode!=='live'||!provider||rows.reduce((n,x)=>n+Number(x.amount),0)!==Number(p.amount)||
    rows.some(x=>x.balance!==x.expected||x.year!==row.year||x.status!=='Pending'))) status='Review';
  for(const [i,x] of rows.entries()){
    const receipt=status==='Paid'?await collect(c,s,p.profileId,x.invoice,{amount:Number(x.amount),method:'Razorpay',
      reference:i===0?provider!:provider+'/'+(i+1)}):null;
    await c.query(`UPDATE fee_payment_intents SET status=$4,provider=$5,receipt_id=$6,gateway_payment=$7,
      updated_at=now(),next_check=CASE WHEN family_id IS NULL THEN now()+interval '3 minutes' ELSE 'infinity'::timestamptz END
      WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,
      [p.school,p.campus,x.id,status,i===0?provider:null,receipt,i===0&&status==='Paid'?paymentId:null]);
  }
  if (status!=='Pending') await audit(c,s,{accountId:row.account,profileId:p.profileId},'gateway_'+status.replace(' ','_'),p.id);
  return status;
}

export async function due(school:string,mode:string):Promise<Intent[]> {
  return (await db.query(`UPDATE fee_payment_intents SET next_check=now()+interval '3 minutes'
    WHERE institution_id=$1 AND mode=$2 AND status='Pending' AND id IN
    (SELECT id FROM fee_payment_intents WHERE institution_id=$1 AND mode=$2 AND family_id IS NULL AND status='Pending' AND next_check<=now()
      ORDER BY next_check LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING ${columns}`,[school,mode])).rows;
}
export async function wake(school:string,mode:string,id:string,merchant:string) {
  await db.query(`WITH notified AS (UPDATE giving_payments SET next_check=now()
    WHERE institution_id=$1 AND mode=$2 AND id=$3 AND merchant=$4 AND status='Pending')
    UPDATE fee_payment_intents SET next_check=now()
    WHERE institution_id=$1 AND mode=$2 AND id=$3 AND merchant=$4 AND status='Pending'`,[school,mode,id,merchant]);
}

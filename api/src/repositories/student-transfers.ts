import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import {SetupConflict} from './onboarding.js';
import {credit} from './fee-adjustments.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
export async function destinations(c:Client,s:Scope){
  return (await c.query('SELECT id,name FROM campuses WHERE institution_id=$1 AND id<>$2 AND is_active ORDER BY name,id',keys(s))).rows as {id:string;name:string}[];
}
export async function queue(c:Client,s:Scope,page:number){
  return (await c.query(`SELECT t.id,t.state,t.source_snapshot AS snapshot,t.reason,t.decision_note AS note,
      t.requested_at AS requested,t.decided_at AS decided,t.placement,t.dues,t.credit,
      cp.name AS destination,p.account_id AS requester
    FROM student_campus_transfers t JOIN campuses cp ON cp.id=t.destination AND cp.institution_id=t.institution_id
    JOIN auth_profiles p ON p.id=t.requested_by AND p.institution_id=t.institution_id
    WHERE t.institution_id=$1 AND t.campus_id=$2
    ORDER BY (t.state='Pending') DESC,t.requested_at DESC,t.id LIMIT 26 OFFSET $3`,[...keys(s),(page-1)*25])).rows as {requester:string}[];
}
export async function insert(c:Client,s:Scope,student:string,destination:string,reason:string,profile:string,snapshot:object){
  const row=await c.query(`INSERT INTO student_campus_transfers(institution_id,campus_id,student_id,destination,reason,requested_by,source_snapshot)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id`,[...keys(s),student,destination,reason,profile,snapshot]);
  if(!row.rowCount)throw new SetupConflict('A transfer is already pending for this student.');
  return row.rows[0].id as string;
}
export async function pending(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT t.student_id AS student,t.destination,t.source_snapshot AS snapshot,p.account_id AS requester
    FROM student_campus_transfers t JOIN auth_profiles p ON p.id=t.requested_by AND p.institution_id=t.institution_id
    WHERE t.institution_id=$1 AND t.campus_id=$2 AND t.id=$3 AND state='Pending' FOR UPDATE OF t`,[...keys(s),id])).rows[0];
}
export async function decide(c:Client,s:Scope,id:string,profile:string,state:string,note:string,placement:object|null=null,dues=0,available=0){
  await c.query(`UPDATE student_campus_transfers SET decided_by=$4,state=$5,decision_note=$6,
    placement=$7,dues=$8,credit=$9,decided_at=now() WHERE institution_id=$1 AND campus_id=$2 AND id=$3 AND state='Pending'`,
    [...keys(s),id,profile,state,note,placement,dues,available]);
  if(state==='Approved')await c.query('SELECT sync_transfer_family($1,$2)',[s.institutionId,id]);
}
export async function balances(c:Client,s:Scope,student:string,yearId:string){
  const bills=(await c.query(`SELECT i.id,b.balance,p.due::text,p.special,b.pending,b.refunding,
    EXISTS(SELECT FROM fee_payment_intents t WHERE t.institution_id=$1 AND t.campus_id=$2
      AND t.invoice_id=i.id AND t.status IN ('Pending','Review')) AS checkout
    FROM fee_invoices i JOIN fee_balances b ON b.institution_id=$1 AND b.campus_id=$2 AND b.invoice_id=i.id
    JOIN fee_plans p ON p.id=i.plan_id AND p.institution_id=$1 AND p.campus_id=$2
    WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.student_id=$3 AND NOT b.cancelled AND NOT b.transferred
    ORDER BY i.id`,[...keys(s),student])).rows as Array<{id:string;balance:string;due:string;special:boolean;pending:boolean;refunding:boolean;checkout:boolean}>;
  if(bills.some(b=>b.pending||b.refunding||b.checkout))throw new SetupConflict('Resolve pending payments, refunds or concessions first.');
  const open=bills.filter(b=>Number(b.balance)>0);
  if(open.some(b=>b.special))throw new SetupConflict('Resolve open special collections before transferring.');
  const dues=open.reduce((total,b)=>total+Number(b.balance),0);
  const available=await credit(c,{...s,yearId},student);
  if(!Number.isSafeInteger(dues)||!Number.isSafeInteger(available)||available<0)throw new SetupConflict('Review the fee account first.');
  return {open,dues,available};
}
export async function carry(c:Client,s:Scope,id:string,destination:string,student:string,year:string,
  actor:string,amounts:Awaited<ReturnType<typeof balances>>){
  await c.query(`UPDATE student_registration_answers SET campus_id=$4,updated_at=now()
    WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3`,[...keys(s),student,destination]);
  for(const b of amounts.open){
    // A private, non-reusable plan preserves the original due date and only the unpaid portion.
    await c.query(`WITH plan AS (
      INSERT INTO fee_plans(institution_id,campus_id,year_id,name,components,total,due,created_by,transfer_id)
      VALUES($1,$3,$5,'Transfer '||$8::uuid::text,$9,$10,$11,$6,$7) RETURNING id
    ), bill AS (
      INSERT INTO fee_invoices(institution_id,campus_id,year_id,plan_id,student_id,created_by)
      SELECT $1,$3,$5,id,$4,$6 FROM plan RETURNING id
    ) INSERT INTO student_transfer_dues(institution_id,campus_id,destination,transfer_id,invoice_id,replacement,amount)
      SELECT $1,$2,$3,$7,$8,id,$10 FROM bill`,
      [...keys(s),destination,student,year,actor,id,b.id,JSON.stringify([{name:'Transferred balance',amount:Number(b.balance)}]),b.balance,b.due]);
    await c.query('UPDATE fee_invoices SET next_fee_check=NULL WHERE institution_id=$1 AND campus_id=$2 AND id=$3',[...keys(s),b.id]);
  }
  if(amounts.available)await c.query(`INSERT INTO student_transfer_credits(institution_id,campus_id,student_id,transfer_id,amount)
    VALUES($1,$2,$4,$5,-$6::bigint),($1,$3,$4,$5,$6)`,[...keys(s),destination,student,id,amounts.available]);
}

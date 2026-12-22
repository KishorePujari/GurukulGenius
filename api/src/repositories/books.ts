import type {Client} from './people-import.js';
import {SetupConflict} from './onboarding.js';

export type Scope={institutionId:string;campusId:string|null;month:string};
export async function consistent(c:Client,write:boolean){
  if(!write) await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
}
// A backdated withdrawal must not overdraw any later daily balance.
export async function available(c:Client,s:Scope,day:string){
  return (await c.query(`WITH flows AS (
    SELECT greatest(day,$3::date) d,sum(CASE WHEN bill_id IS NULL THEN amount ELSE -amount END) delta
    FROM expense_transfers WHERE institution_id=$1 AND campus_id=$2
    AND (bill_id IS NULL OR method='Petty cash') GROUP BY 1
    UNION ALL SELECT $3::date,0
  ) SELECT min(balance) AS available FROM (SELECT sum(delta) OVER(ORDER BY d) balance FROM flows) daily`,
    [s.institutionId,s.campusId,day])).rows[0].available as string;
}
const params=(s:Scope)=>[s.institutionId,s.campusId,s.month+'-01'];
export async function campuses(c:Client,id:string):Promise<{id:string;name:string}[]>{
  return (await c.query('SELECT id,name FROM campuses WHERE institution_id=$1 ORDER BY name,id',[id])).rows;
}
export async function create(c:Client,s:Scope,profile:string,account:string,
  p:{day:string;vendor:string;category:string;bill:string;purpose:string;amount:number}){
  return (await c.query(`INSERT INTO expense_bills(institution_id,campus_id,day,vendor,category,bill,purpose,amount,created_by,maker)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [s.institutionId,s.campusId,p.day,p.vendor,p.category,p.bill,p.purpose,p.amount,profile,account])).rows[0].id;
}
export async function bill(c:Client,s:Scope,id:string){
  const r=(await c.query(`SELECT state,maker,amount,day::text,
    (SELECT coalesce(sum(amount),0) FROM expense_transfers WHERE institution_id=$1 AND campus_id=$2 AND bill_id=$3) paid
    FROM expense_bills WHERE institution_id=$1 AND campus_id=$2 AND id=$3 FOR UPDATE`,
    [s.institutionId,s.campusId,id])).rows[0];
  if(!r) throw new SetupConflict('Bill not found for this campus.');
  return r;
}
export async function review(c:Client,s:Scope,profile:string,p:{id:string;decision:string;reason:string}){
  await c.query(`UPDATE expense_bills SET state=$4,reason=$5,reviewer=$6,reviewed_at=now()
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3 AND state='Pending'`,
    [s.institutionId,s.campusId,p.id,p.decision,p.reason,profile]);
}
export async function transfer(c:Client,s:Scope,profile:string,p:{id?:string;day:string;method:string;amount:number;reference:string}){
  return (await c.query(`INSERT INTO expense_transfers(institution_id,campus_id,day,bill_id,method,amount,reference,created_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [s.institutionId,s.campusId,p.day,p.id,p.method,p.amount,p.reference,profile])).rows[0].id;
}
export async function budget(c:Client,s:Scope,profile:string,p:{category:string;amount:number}){
  await c.query(`INSERT INTO expense_budgets(institution_id,campus_id,day,category,amount,created_by)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(institution_id,campus_id,day,category)
    DO UPDATE SET amount=excluded.amount,created_by=excluded.created_by,updated_at=now()`,
    [...params(s),p.category,p.amount,profile]);
}
export async function float(c:Client,s:Scope){
  const row=(await c.query(`SELECT coalesce(sum(CASE WHEN bill_id IS NULL THEN amount ELSE -amount END),0) balance
    FROM expense_transfers WHERE institution_id=$1 AND ($2::uuid IS NULL OR campus_id=$2)
    AND (bill_id IS NULL OR method='Petty cash')`,[s.institutionId,s.campusId])).rows[0];
  return row.balance as string;
}
const period=`institution_id=$1 AND ($2::uuid IS NULL OR campus_id=$2)
  AND day>=$3::date AND day<$3::date+interval '1 month'`;
export async function read(c:Client,s:Scope,page:number,account:string,filter:string){
  const args=params(s);
  const bills=(await c.query(`SELECT b.id,b.campus_id AS campus,b.day::text,b.category,b.vendor,b.bill,b.amount,
    b.purpose,b.state,b.reason,b.maker=$5 AS mine,b.reviewed_at,
    (EXISTS(SELECT FROM store_invoices i WHERE i.institution_id=$1 AND i.campus_id=$2 AND i.bill_id=b.id)
      OR EXISTS(SELECT FROM facility_orders o WHERE o.institution_id=$1 AND o.campus_id=$2 AND o.bill_id=b.id)) AS supplier,
    EXISTS(SELECT FROM book_documents d WHERE d.institution_id=$1 AND d.campus_id=b.campus_id AND d.bill_id=b.id) AS attached,
    EXISTS(SELECT FROM book_schedules r WHERE r.institution_id=$1 AND r.campus_id=b.campus_id AND r.template=b.id AND active) AS recurring,
    (SELECT coalesce(sum(t.amount),0) FROM expense_transfers t WHERE t.institution_id=$1
      AND t.campus_id=b.campus_id AND t.bill_id=b.id) AS paid
    FROM expense_bills b WHERE `+period+` AND ($6='' OR category=$6)
    ORDER BY b.day DESC,b.created_at DESC,b.id LIMIT 41 OFFSET $4`,[...args,page*40,account,filter])).rows;
  const budgets=(await c.query(`WITH values_by_category AS (
    SELECT campus_id,category,amount AS plan,0 AS actual FROM expense_budgets WHERE `+period+`
    UNION ALL SELECT campus_id,category,0,amount FROM expense_bills WHERE `+period+` AND state='Approved')
    SELECT campus_id AS campus,category,sum(plan) AS plan,sum(actual) AS actual
    FROM values_by_category GROUP BY campus_id,category ORDER BY category,campus_id`,args)).rows;
  const journal=(await c.query(`SELECT campus_id AS campus,day::text,source,label,debit,credit,amount
    FROM operating_journal WHERE `+period+` ORDER BY day DESC,source,debit LIMIT 41 OFFSET $4`,[...args,page*40])).rows;
  const summary=(await c.query(`SELECT campus_id AS campus,debit,credit,sum(amount) AS amount,
    sum(income) AS income,sum(expense) AS expense FROM operating_journal WHERE `+period+`
    GROUP BY campus_id,debit,credit ORDER BY campus_id,debit,credit`,args)).rows;
  const vendors=(await c.query(`WITH movement AS (
    SELECT lower(vendor) vendor,amount AS billed,0 AS paid FROM expense_bills
      WHERE institution_id=$1 AND ($2::uuid IS NULL OR campus_id=$2) AND day<$3::date+interval '1 month' AND state='Approved'
    UNION ALL SELECT lower(b.vendor),0,t.amount FROM expense_transfers t JOIN expense_bills b
      ON b.institution_id=$1 AND b.campus_id=t.campus_id AND b.id=t.bill_id
      WHERE t.institution_id=$1 AND ($2::uuid IS NULL OR t.campus_id=$2) AND t.day<$3::date+interval '1 month')
    SELECT vendor,sum(billed) AS billed,sum(paid) AS paid,sum(billed-paid) AS due
    FROM movement GROUP BY vendor ORDER BY due DESC,vendor LIMIT 41 OFFSET $4`,[...args,page*40])).rows;
  return {bills,budgets,journal,summary,vendors,cash:await float(c,s)};
}

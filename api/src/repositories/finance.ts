import type {Client} from './people-import.js';
import {SetupConflict} from './onboarding.js';
import type {BankRow,GatewayBatch} from '../services/settlements.js';
import {env} from '../config.js';

export async function scope(c:Client,school:string,write:boolean){
  const result=await c.query(`SELECT code FROM institutions WHERE id=$1 AND is_active
    AND launch_state NOT IN ('SUSPENDED','ARCHIVED')`+(write?' FOR UPDATE':''),[school]);
  if(!result.rowCount||write&&result.rows[0].code===env.DEMO_INSTITUTION_CODE)
    throw new SetupConflict('Institution unavailable or read-only.');
}
export async function unresolved(c:Client,school:string,merchant:string,day:string,fingerprint:string){
  return (await c.query(`SELECT id,provider,coalesce(checkout_total,amount) AS amount FROM fee_payment_intents
    WHERE institution_id=$1 AND merchant=$2 AND merchant_key=$4 AND gateway_payment IS NULL AND family_id IS NULL
      AND status='Paid' AND (updated_at AT TIME ZONE 'Asia/Kolkata')::date=$3
    ORDER BY id LIMIT 3`,[school,merchant,day,fingerprint])).rows;
}
export async function link(c:Client,school:string,merchant:string,links:{id:string;payment:string}[]){
  if(links.length) await c.query(`UPDATE fee_payment_intents t SET gateway_payment=x.payment
    FROM jsonb_to_recordset($3::jsonb) x(id uuid,payment text)
    WHERE t.institution_id=$1 AND t.merchant=$2 AND t.id=x.id AND t.gateway_payment IS NULL`,
    [school,merchant,JSON.stringify(links)]);
}

export async function importGateway(c:Client,school:string,merchant:string,batch:GatewayBatch){
  await c.query(`INSERT INTO fee_gateway_lines(institution_id,merchant,entity,kind,day,amount,net,fee,tax,settlement)
    SELECT $1,$2,x.* FROM jsonb_to_recordset($3::jsonb)
      x(entity text,kind text,day date,amount bigint,net bigint,fee bigint,tax bigint,settlement text)
    ON CONFLICT(institution_id,merchant,entity) DO UPDATE SET settlement=excluded.settlement,net=excluded.net,
      fee=excluded.fee,tax=excluded.tax,amount=excluded.amount,day=excluded.day,kind=excluded.kind`,
    [school,merchant,JSON.stringify(batch.lines)]);
  await c.query(`INSERT INTO fee_settlements(institution_id,merchant,settlement,day,amount,utr,status)
    SELECT $1,$2,x.* FROM jsonb_to_recordset($3::jsonb) x(id text,day date,amount bigint,utr text,status text)
    ON CONFLICT(institution_id,merchant,settlement) DO UPDATE SET amount=excluded.amount,
      utr=excluded.utr,status=excluded.status,day=excluded.day`,[school,merchant,JSON.stringify(batch.settlements)]);
}
export async function bank(c:Client,school:string,merchant:string,rows:BankRow[],profile:string){
  const result=await c.query(`INSERT INTO fee_bank_entries(institution_id,merchant,day,utr,amount,imported_by)
    SELECT $1,$2,x.day,x.utr,x.amount,$4 FROM jsonb_to_recordset($3::jsonb) x(day date,utr text,amount bigint)
    ON CONFLICT(institution_id,merchant,utr) DO NOTHING`,[school,merchant,JSON.stringify(rows),profile]);
  const mismatch=await c.query(`SELECT FROM fee_bank_entries b JOIN jsonb_to_recordset($3::jsonb)
    x(day date,utr text,amount bigint) ON b.utr=x.utr WHERE b.institution_id=$1 AND b.merchant=$2 AND
    (b.day<>x.day OR b.amount<>x.amount) LIMIT 1`,[school,merchant,JSON.stringify(rows)]);
  if(mismatch.rowCount) throw new SetupConflict('UTR already imported with different date or amount. No rows saved.');
  return result.rowCount;
}

// A provider payment belongs to the lead intent, never to each family allocation.
const source=`WITH source AS (
  SELECT t.merchant,t.gateway_payment AS entity,t.provider AS ref,t.campus_id,
    (r.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day,'payment' AS kind,coalesce(t.checkout_total,t.amount) AS amount
  FROM fee_payment_intents t JOIN fee_collections r ON r.id=t.receipt_id AND r.institution_id=$1 AND r.campus_id=t.campus_id
  WHERE t.institution_id=$1 AND t.status='Paid' AND t.family_id IS NULL
  UNION ALL SELECT t.merchant,t.gateway_payment,t.provider,t.campus_id,r.day,'payment',t.amount
  FROM giving_payments t JOIN giving_receipts r ON r.institution_id=$1 AND r.campus_id=t.campus_id AND r.pledge=t.pledge
  WHERE t.institution_id=$1 AND t.status='Paid' AND r.posted
  UNION ALL SELECT t.merchant,c.reference,c.reference,c.campus_id,c.day,'refund',t.amount
  FROM giving_controls c JOIN giving_payments t USING(institution_id,campus_id,pledge)
  WHERE c.institution_id=$1 AND c.state='Processed' AND t.status='Paid'
  UNION ALL SELECT t.merchant,j.provider_id,j.provider_id,j.campus_id,
    (j.updated_at AT TIME ZONE 'Asia/Kolkata')::date,'refund',j.amount
  FROM fee_refund_jobs j JOIN fee_payment_intents t ON t.receipt_id=j.receipt_id AND t.institution_id=$1 AND t.campus_id=j.campus_id
  WHERE j.institution_id=$1 AND j.state='Processed'
)`;
export async function snapshot(c:Client,school:string,day:string){
  const args=[school,day];
  const start="($2::date::timestamp AT TIME ZONE 'Asia/Kolkata')";
  const end="(($2::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')";
  const campuses=(await c.query(`WITH entries AS (
    SELECT campus_id,amount,method FROM fee_collections WHERE institution_id=$1 AND created_at>=${start} AND created_at<${end}
      AND method<>'Credit'
    UNION ALL SELECT campus_id,-r.amount,'Refund' FROM giving_controls c JOIN giving_receipts r USING(institution_id,campus_id,pledge)
      WHERE c.institution_id=$1 AND c.day=$2::date AND c.state='Processed'
    UNION ALL SELECT campus_id,amount,method FROM giving_receipts WHERE institution_id=$1 AND day=$2::date AND posted
    UNION ALL SELECT campus_id,amount,method FROM fee_credits WHERE institution_id=$1 AND created_at>=${start}
      AND created_at<${end} AND kind='Advance'
    UNION ALL SELECT campus_id,-amount,'Refund' FROM fee_receipt_events WHERE institution_id=$1 AND created_at>=${start}
      AND created_at<${end} AND kind='Refund'
  ) SELECT cp.id,cp.name,coalesce(sum(e.amount) FILTER(WHERE e.amount>0),0) AS gross,
    coalesce(sum(-e.amount) FILTER(WHERE e.amount<0),0) AS refunds,
    coalesce(sum(e.amount) FILTER(WHERE e.method='Cash'),0) AS cash,
    coalesce(sum(e.amount) FILTER(WHERE e.method='Razorpay'),0) AS online,coalesce(sum(e.amount),0) AS net
    FROM campuses cp LEFT JOIN entries e ON e.campus_id=cp.id WHERE cp.institution_id=$1
    GROUP BY cp.id,cp.name ORDER BY cp.name,cp.id`,args)).rows;
  const lines=(await c.query(source+`
    SELECT coalesce(g.merchant,s.merchant) AS merchant,coalesce(g.entity,s.entity,s.ref) AS reference,
      coalesce(g.kind,s.kind) AS kind,s.amount AS book,g.amount,g.net,g.fee,g.tax,g.settlement,
      s.day::text AS "bookDay",g.day::text AS "gatewayDay",
      CASE WHEN g.entity IS NULL THEN 'Missing gateway transaction'
        WHEN s.ref IS NULL THEN 'Unlinked gateway transaction'
        WHEN s.kind<>g.kind OR s.amount<>g.amount THEN 'Ledger mismatch'
        WHEN g.tax>g.fee OR g.net+g.fee<>CASE WHEN g.kind='refund' THEN -g.amount ELSE g.amount END THEN 'Charge mismatch'
        WHEN g.settlement IS NULL THEN 'Awaiting settlement' END AS issue,
      g.day=$2 AS posted
    FROM source s FULL JOIN (SELECT * FROM fee_gateway_lines WHERE institution_id=$1) g
      ON g.merchant=s.merchant AND g.entity=s.entity
    WHERE s.day=$2 OR g.day=$2 ORDER BY 1,2`,args)).rows;
  const deposits=(await c.query(`SELECT coalesce(s.merchant,b.merchant) AS merchant,coalesce(s.utr,b.utr) AS utr,
    s.settlement,s.amount,b.amount AS bank,s.day=$2 AS settled,b.day=$2 AS deposited,s.status,
    s.day::text AS "settlementDay",b.day::text AS "bankDay",
    d.total AS expected,CASE WHEN s.settlement IS NULL THEN 'Unknown bank credit'
      WHEN s.status<>'processed' THEN 'Settlement not processed'
      WHEN s.amount IS DISTINCT FROM d.total THEN 'Settlement breakdown incomplete'
      WHEN b.amount IS NULL THEN 'Missing bank credit'
      WHEN b.amount<>s.amount THEN 'Bank amount mismatch' END AS issue
    FROM (SELECT * FROM fee_settlements WHERE institution_id=$1) s FULL JOIN
      (SELECT * FROM fee_bank_entries WHERE institution_id=$1) b ON b.merchant=s.merchant AND b.utr=s.utr
    LEFT JOIN LATERAL (SELECT sum(net) AS total FROM fee_gateway_lines g WHERE g.institution_id=$1
      AND g.merchant=s.merchant AND g.settlement=s.settlement) d ON true
    WHERE s.day=$2 OR b.day=$2 ORDER BY 1,2,3`,args)).rows;
  const notes=(await c.query(`SELECT DISTINCT ON(issue) issue,state,note,created_at AS updated FROM fee_finance_notes
    WHERE institution_id=$1 AND day=$2 ORDER BY issue,created_at DESC`,args)).rows;
  const last=(await c.query(`SELECT version,closed_at AS date,snapshot FROM fee_day_closes
    WHERE institution_id=$1 AND day=$2 ORDER BY closed_at DESC LIMIT 1`,args)).rows[0];
  return {campuses,lines,deposits,notes,last};
}
export async function note(c:Client,school:string,day:string,profile:string,issue:string,state:string,text:string){
  await c.query(`INSERT INTO fee_finance_notes(institution_id,day,created_by,issue,state,note)
    VALUES($1,$2,$3,$4,$5,$6)`,[school,day,profile,issue,state,text]);
}
export async function close(c:Client,school:string,day:string,profile:string,version:string,data:object){
  await c.query(`INSERT INTO fee_day_closes(institution_id,day,closed_by,version,snapshot)
    VALUES($1,$2,$3,$4,$5)`,[school,day,profile,version,JSON.stringify(data)]);
}
export async function audit(c:Client,school:string,a:{profileId:string;accountId:string},action:string,details:object){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','FEES',$5,now())`,[school,a.accountId,a.profileId,'FINANCE_'+action.toUpperCase(),JSON.stringify(details)]);
}

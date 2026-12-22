import {db} from '../db.js';
import type {Client} from './people-import.js';
import {SetupConflict} from './onboarding.js';

export type Merchant={id:string;name:string;mode:string;fingerprint:string;suffix:string;maker:string;state:string};
export async function catalog(c:Client,school:string):Promise<Merchant[]>{
  return (await c.query(`SELECT id,alias AS name,mode,fingerprint,key_suffix AS suffix,proposed_by AS maker,state
    FROM fee_merchant_credentials WHERE institution_id=$1 AND state<>'Rejected' ORDER BY alias`,[school])).rows;
}
export async function save(c:Client,school:string,actor:string,m:Pick<Merchant,'name'|'mode'|'fingerprint'|'suffix'>,encrypted:Buffer){
  return (await c.query(`INSERT INTO fee_merchant_credentials(institution_id,alias,mode,fingerprint,key_suffix,proposed_by,encrypted)
    VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,[school,m.name,m.mode,m.fingerprint,m.suffix,actor,encrypted])).rows[0].id as string;
}
export async function decide(c:Client,school:string,id:string,actor:string,approve:boolean){
  const changed=await c.query(`UPDATE fee_merchant_credentials SET reviewed_by=$3,reviewed_at=now(),
    state=CASE WHEN $4 THEN 'Active' ELSE 'Rejected' END,encrypted=CASE WHEN $4 THEN encrypted END
    WHERE institution_id=$1 AND id=$2 AND state='Pending' AND proposed_by<>$3`,[school,id,actor,approve]);
  if(!changed.rowCount) throw new SetupConflict('Another administrator must review this pending account.');
}
export async function read(school:string,name:string){
  return (await db.query(`SELECT encrypted FROM fee_merchant_credentials
    WHERE institution_id=$1 AND alias=$2 AND state='Active'`,[school,name])).rows[0]?.encrypted as Buffer|undefined;
}
export async function retire(c:Client,school:string,id:string){
  const changed=await c.query(`UPDATE fee_merchant_credentials m SET state='Retired',encrypted=NULL
    WHERE m.institution_id=$1 AND m.id=$2 AND m.state='Active'
    AND NOT EXISTS(SELECT FROM fee_payment_routes WHERE institution_id=$1 AND merchant=m.alias AND state IN ('Active','Pending'))
    AND NOT EXISTS(SELECT FROM fee_refund_jobs j JOIN fee_payment_intents t ON t.receipt_id=j.receipt_id
      AND t.institution_id=$1 WHERE j.institution_id=$1 AND t.merchant=m.alias AND j.state IN ('Requested','Queued','Processing','Review'))
    AND NOT EXISTS(SELECT FROM giving_controls j JOIN giving_payments t USING(institution_id,campus_id,pledge)
      WHERE j.institution_id=$1 AND t.merchant=m.alias AND j.state IN ('Requested','Queued','Processing','Review'))
    AND NOT EXISTS(SELECT FROM giving_checkouts WHERE institution_id=$1 AND merchant=m.alias AND next_check IS NOT NULL)
    AND NOT EXISTS(SELECT FROM giving_payments WHERE institution_id=$1 AND merchant=m.alias AND status IN ('Pending','Review'))
    AND NOT EXISTS(SELECT FROM fee_payment_intents WHERE institution_id=$1 AND merchant=m.alias AND status IN ('Pending','Review'))`,
    [school,id]);
  if(!changed.rowCount) throw new SetupConflict('Move all routes and resolve pending payments before retiring this account.');
}
export async function pendingMerchant(school:string,id:string){
  return (await db.query(`SELECT merchant FROM fee_payment_intents
    WHERE institution_id=$1 AND id=$2 UNION ALL SELECT merchant FROM giving_payments WHERE institution_id=$1 AND id=$2`,[school,id])).rows[0]?.merchant as string|undefined;
}
export async function dueScopes():Promise<{school:string;mode:string}[]>{
  return (await db.query(`SELECT institution_id AS school,mode FROM fee_payment_intents
    WHERE family_id IS NULL AND status='Pending' AND next_check<=now() GROUP BY institution_id,mode ORDER BY min(next_check) LIMIT 100`)).rows;
}

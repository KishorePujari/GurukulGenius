import type {Client} from './people-import.js';
import {SetupConflict} from './onboarding.js';
export type Rule={id:string;campus:string|null;category:string;merchant:string;fingerprint:string|null;
  state:string;maker:string;created:Date};
export async function rules(c:Client,school:string,campus:string,manage=false):Promise<Rule[]>{
  return (await c.query(`SELECT id,campus_id AS campus,category,merchant,merchant_key AS fingerprint,state,
    proposed_by AS maker,proposed_at AS created FROM fee_payment_routes
    WHERE institution_id=$1 AND (campus_id IS NULL OR campus_id=$2) AND
    (state='Active' OR ($3 AND state='Pending')) ORDER BY proposed_at DESC`,[school,campus,manage])).rows;
}
export async function propose(c:Client,school:string,campus:string|null,category:string,merchant:string,
  fingerprint:string|null,actor:string){
  return (await c.query(`INSERT INTO fee_payment_routes(institution_id,campus_id,category,merchant,merchant_key,proposed_by)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,[school,campus,category,merchant,fingerprint,actor])).rows[0].id as string;
}
export async function review(c:Client,school:string,row:Rule,actor:string,approve:boolean){
  const args=[school,row.campus,row.category];
  if(approve) await c.query(`UPDATE fee_payment_routes SET state='Superseded'
    WHERE institution_id=$1 AND campus_id IS NOT DISTINCT FROM $2::uuid AND category=$3 AND state='Active'`,args);
  const result=await c.query(`UPDATE fee_payment_routes SET state=$6,reviewed_by=$5,reviewed_at=now()
    WHERE institution_id=$1 AND campus_id IS NOT DISTINCT FROM $2::uuid AND category=$3
      AND id=$4 AND proposed_by<>$5 AND state='Pending'`,[...args,row.id,actor,approve?'Active':'Rejected']);
  if(!result.rowCount) throw new SetupConflict('Another administrator must review a pending rule.');
}
export async function categories(c:Client,school:string,campus:string){
  return (await c.query(`SELECT DISTINCT x->>'name' AS name FROM fee_plans p
    CROSS JOIN LATERAL jsonb_array_elements(p.components) x
    WHERE p.institution_id=$1 AND p.campus_id=$2 ORDER BY name LIMIT 500`,[school,campus])).rows;
}

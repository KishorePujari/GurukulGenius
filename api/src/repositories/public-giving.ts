import {db} from '../db.js';
import type {Client} from './people-import.js';
import {lock,type Scope} from './enrollment.js';
import {SetupConflict} from './onboarding.js';
import * as giving from './giving.js';

export type Checkout=Scope & {id:string;campaign:string;amount:string;cycles:number;organization:string|null;terms:string|null;
  merchant:string;fingerprint:string;mode:string;provider:string|null;plan:string|null;url:string|null;state:string;
  donor:string|null;created:Date};
const keys=(s:Scope)=>[s.institutionId,s.campusId];
const fields=`id,institution_id AS "institutionId",campus_id AS "campusId",campaign,amount,cycles,organization,terms,
 merchant,merchant_key AS fingerprint,mode,provider,plan,url,state,donor,created_at AS created`;
export async function publication(c:Client,s:Scope,id:string,change?:{publish:boolean;monthly:boolean}){
  if(change)await c.query(`UPDATE giving_campaigns SET public_code=CASE WHEN $4 THEN coalesce(public_code,gen_random_uuid()) END,
    monthly=$4 AND $5 WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...keys(s),id,change.publish,change.monthly]);
  return (await c.query(`SELECT public_code AS code,monthly FROM giving_campaigns WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,
    [...keys(s),id])).rows[0];
}
export async function resolve(c:Client,school:string,code:string){
  return (await c.query(`SELECT g.id,g.campus_id AS "campusId",g.monthly,i.name AS school,cp.name AS campus
    FROM giving_campaigns g JOIN institutions i ON i.id=$1 AND i.is_active AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED')
    JOIN campuses cp ON cp.id=g.campus_id AND cp.institution_id=$1 AND cp.is_active
    WHERE g.institution_id=$1 AND g.public_code=$2 AND NOT g.closed AND g.deadline>=(now() AT TIME ZONE 'Asia/Kolkata')::date`,
    [school,code])).rows[0];
}
export async function start(c:Client,s:Scope,campaign:string,hash:string,v:{amount:number;cycles:number;organization?:string;terms?:string},
  route:{merchant:string;fingerprint:string;mode:string}):Promise<Checkout|undefined>{
  return (await c.query(`INSERT INTO giving_checkouts(institution_id,campus_id,campaign,capability,amount,cycles,organization,terms,
    merchant,merchant_key,mode) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    ON CONFLICT(capability) DO NOTHING RETURNING `+fields,
    [...keys(s),campaign,hash,v.amount,v.cycles,v.organization,v.terms,route.merchant,route.fingerprint,route.mode])).rows[0];
}
export async function find(c:Client,school:string,hash:string):Promise<Checkout|undefined>{
  return (await c.query('SELECT '+fields+' FROM giving_checkouts WHERE institution_id=$1 AND capability=$2',[school,hash])).rows[0];
}
export async function receipts(c:Client,p:Checkout){
  return (await c.query(`SELECT t.pledge,'GIV-'||r.number AS number,r.day::text FROM giving_payments t
    JOIN giving_receipts r USING(institution_id,campus_id,pledge)
    WHERE t.institution_id=$1 AND t.campus_id=$2 AND t.checkout=$3 ORDER BY r.number DESC`,[...keys(p),p.id])).rows;
}
export async function due():Promise<Checkout[]>{
  return (await db.query(`WITH batch AS (SELECT institution_id,id FROM giving_checkouts WHERE next_check<=now()
    ORDER BY next_check LIMIT 10 FOR UPDATE SKIP LOCKED)
    UPDATE giving_checkouts SET next_check=now()+interval '5 minutes' WHERE (institution_id,id) IN
    (SELECT institution_id,id FROM batch) RETURNING `+fields)).rows;
}
export type Update={provider:string;plan?:string;url?:string;state:string;done:boolean;payments:{payment:string;source:string}[]};
export async function record(c:Client,p:Checkout,result:Update){
  await lock(c,p);
  const args=[...keys(p),p.id];
  const row=(await c.query(`SELECT donor,provider,next_check,state FROM giving_checkouts WHERE institution_id=$1 AND campus_id=$2 AND id=$3 FOR UPDATE`,args)).rows[0];
  if(!row||row.provider&&row.provider!==result.provider)throw new SetupConflict('Checkout changed.');
  if(!row.next_check)return;
  if(['cancelled','expired','completed'].includes(row.state)&&row.state!==result.state)return;
  if(row.state!==p.state&&!['cancelled','expired','completed'].includes(result.state))return;
  let donor=row.donor;
  for(const entry of result.payments){
    if(p.mode!=='live')break;
    if((await c.query(`SELECT FROM giving_payments WHERE institution_id=$1 AND campus_id=$2 AND checkout=$3 AND gateway_payment=$4`,
      [...args,entry.payment])).rowCount)continue;
    donor??=await giving.donor(c,p,(p.organization||'Public donor')+' / '+p.id.slice(0,12),p.organization?'Organization':'Individual');
    const pledge=await giving.pledge(c,p,p.campaign,donor,Number(p.amount),null,p.terms||undefined);
    if(!pledge)throw new SetupConflict('Donor unavailable.');
    await c.query(`INSERT INTO giving_payments(institution_id,campus_id,checkout,pledge,amount,merchant,merchant_key,mode,provider,gateway_payment,status)
      VALUES($1,$2,$3,$4,$5,$6,$7,'live',$8,$9,'Paid')`,[...args,pledge,p.amount,p.merchant,p.fingerprint,entry.source,entry.payment]);
    await c.query(`UPDATE giving_pledges SET state='Received',method='Razorpay',reference=$4,received_at=now()
      WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...keys(p),pledge,entry.payment]);
    await c.query(`INSERT INTO audit_logs(tenant_institution_id,event_code,event_status,module_code,payload_json)
      VALUES($1,'GIVING_ACTIVITY','SUCCESS','GIVING',$2)`,[p.institutionId,{action:'public receipt',campusId:p.campusId,pledge}]);
  }
  await c.query(`UPDATE giving_checkouts SET provider=$4,plan=coalesce($5,plan),url=coalesce($6,url),state=$7,donor=$8,
    next_check=CASE WHEN $9 THEN NULL WHEN $7='active' THEN now()+interval '6 hours' ELSE now()+interval '3 minutes' END
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...args,result.provider,result.plan,result.url,result.state,donor,result.done]);
}

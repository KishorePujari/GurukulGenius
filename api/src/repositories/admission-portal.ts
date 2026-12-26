import {env} from '../config.js';
import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import {db} from '../db.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];

export async function portal(c:Client,s:Scope,id:string,bySection=false){
  return (await c.query(`SELECT p.*,i.name AS school,cp.name AS campus,cp.setup_stage FROM admission_portals p
    JOIN institutions i ON i.id=p.institution_id JOIN campuses cp ON cp.id=p.campus_id AND cp.institution_id=i.id
    WHERE p.institution_id=$1 AND p.campus_id=$2 AND ${bySection?'coalesce(p.section_id,p.offering_id)':'p.id'}=$3`,[...keys(s),id])).rows[0];
}
export async function publish(c:Client,s:Scope,section:string,enabled:boolean,amount:number,plan:string|null,board:string|null=null,classOnly=false){
  const target=classOnly?'offering_id':'section_id';
  return (await c.query(`INSERT INTO admission_portals(institution_id,campus_id,${target},enabled,amount,plan,board_id)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(institution_id,campus_id,${target})
    DO UPDATE SET enabled=$4,amount=$5,plan=$6,board_id=$7 RETURNING id`,[...keys(s),section,enabled,amount,plan,board])).rows[0];
}
export async function attach(c:Client,s:Scope,id:string,portal:string,digest:string){
  await c.query(`INSERT INTO admission_intakes(institution_id,campus_id,request_id,portal_id,digest,amount,plan,board_id)
    SELECT $1,$2,$3,id,$5,amount,plan,board_id FROM admission_portals WHERE institution_id=$1 AND campus_id=$2 AND id=$4 AND enabled`,
    [...keys(s),id,portal,digest]);
}
export async function intake(c:Client,s:Scope,id:string,digest?:string){
  return (await c.query(`SELECT x.*,r.status,r.assessment,r.checks,r.applicant FROM admission_intakes x
    JOIN admission_requests r ON r.id=x.request_id AND r.institution_id=$1 AND r.campus_id=$2
    WHERE x.institution_id=$1 AND x.campus_id=$2 AND
    ${digest?'x.portal_id=$3 AND x.digest=$4':'x.request_id=$3'}`,[...keys(s),id,...digest?[digest]:[]])).rows[0];
}
export async function merit(c:Client,s:Scope,section:string,page:number){
  return (await c.query(`WITH results AS (
    SELECT applicant,status,(assessment->>'marks')::numeric/(assessment->>'maximum')::numeric AS score,created_at,id
    FROM admission_requests WHERE institution_id=$1 AND campus_id=$2 AND coalesce(section_id,offering_id)=$3
    AND status IN ('Qualified','Waiting','Reserved','Verified','Admitted') AND assessment ? 'marks')
    SELECT applicant,status,rank() OVER(ORDER BY score DESC) AS position,round(100*score,2) AS percent
    FROM results ORDER BY score DESC,created_at,id LIMIT 51 OFFSET $4`,[...keys(s),section,(page-1)*50])).rows;
}
export async function proof(c:Client,s:Scope,id:string,kind:string,image:string){
  await c.query(`INSERT INTO admission_proofs(institution_id,campus_id,request_id,kind,content)
    VALUES($1,$2,$3,$4,pgp_sym_encrypt($5,$6)) ON CONFLICT(request_id,kind)
    DO UPDATE SET content=excluded.content WHERE admission_proofs.institution_id=$1 AND admission_proofs.campus_id=$2`,
    [...keys(s),id,kind,image,env.STUDENT_PII_SECRET]);
  await c.query(`UPDATE admission_requests SET version=version+1,checks=checks-$4::text
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[...keys(s),id,kind]);
}
export async function files(c:Client,s:Scope,id:string,read=false){
  return (await c.query(`SELECT kind,CASE WHEN $4 THEN pgp_sym_decrypt(content,$5) END AS image
    FROM admission_proofs WHERE institution_id=$1 AND campus_id=$2 AND request_id=$3`,[...keys(s),id,read,env.STUDENT_PII_SECRET])).rows;
}
export async function letter(c:Client,s:Scope,id:string,days?:number){
  await c.query(`UPDATE admission_intakes SET ${days?'offered=now(),expires=now()+make_interval(days=>$4)':'accepted=now()'}
    WHERE institution_id=$1 AND campus_id=$2 AND request_id=$3`,[...keys(s),id,...days?[days]:[]]);
  await c.query('UPDATE admission_requests SET version=version+1 WHERE institution_id=$1 AND campus_id=$2 AND id=$3',[...keys(s),id]);
}
export async function billed(c:Client,s:Scope,id:string,invoice:string){
  await c.query('UPDATE admission_intakes SET invoice=$4 WHERE institution_id=$1 AND campus_id=$2 AND request_id=$3',[...keys(s),id,invoice]);
}
export async function audit(c:Client,s:Scope,id:string,action:string){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,'SUCCESS','STUDENTS',$3,now())`,[s.institutionId,'PUBLIC_ADMISSION_'+action.toUpperCase(),JSON.stringify({id,campusId:s.campusId})]);
}
export async function start(c:Client,s:Scope,id:string,route:{merchant:string;fingerprint:string}){
  return (await c.query(`UPDATE admission_intakes SET reference=gen_random_uuid(),merchant=$4,fingerprint=$5,started=now()
    WHERE institution_id=$1 AND campus_id=$2 AND request_id=$3 AND reference IS NULL AND paid_at IS NULL RETURNING *`,
    [...keys(s),id,route.merchant,route.fingerprint])).rows[0];
}
export type Intent={institution_id:string;campus_id:string;request_id:string;amount:number;reference:string;
  merchant:string;fingerprint:string;started:Date;provider:string|null};
export async function pending(){
  return (await db.query(`SELECT institution_id,campus_id,request_id,amount,reference,merchant,fingerprint,started,provider
    FROM admission_intakes WHERE started IS NOT NULL AND paid_at IS NULL ORDER BY random() LIMIT 20`)).rows as Intent[];
}
export async function settle(c:Client,p:Intent,provider:string|null,payment?:string,expired=false){
  const result=await c.query(`UPDATE admission_intakes SET provider=$5,payment=$6,paid_at=CASE WHEN $6::text IS NOT NULL THEN now() END,
    started=CASE WHEN NOT $7 THEN started END,reference=CASE WHEN NOT $7 THEN reference END
    WHERE institution_id=$1 AND campus_id=$2 AND request_id=$3 AND reference=$4 AND paid_at IS NULL
    AND (provider IS NULL OR provider=$5 OR $7)`,[p.institution_id,p.campus_id,p.request_id,p.reference,expired?null:provider,payment,expired]);
  if(result.rowCount&&(payment||expired))await audit(c,{institutionId:p.institution_id,campusId:p.campus_id},p.request_id,payment?'paid':'expired');
  return !!result.rowCount;
}

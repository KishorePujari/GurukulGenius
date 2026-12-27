import {db} from '../db.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';
import type {Design} from '../services/registration-design.js';

type Client=Pick<typeof db,'query'>;
export async function designFor(institution:string,client:Client=db){
  const result=await client.query(`SELECT revision,published_revision AS "publishedRevision",draft,published
    FROM student_registration_designs WHERE institution_id=$1`,[institution]);
  return (result.rows[0]??{revision:0,publishedRevision:0,draft:null,published:[]}) as
    {revision:number;publishedRevision:number;draft:Design|null;published:Design};
}

export async function designInstitutions(){
  return (await db.query('SELECT id,name FROM institutions WHERE is_active ORDER BY name,id')).rows as {id:string;name:string}[];
}

export async function activeSchool(id:string){
  return !!(await db.query('SELECT 1 FROM institutions WHERE id=$1 AND is_active',[id])).rowCount;
}

export async function writeDesign(client:Client,actor:TenantAccessProfile,revision:number,fields:Design,publish:boolean,institutionId=actor.tenantId){
  if(institutionId!==actor.tenantId&&!actor.isCompanyRole)throw Error('Institution access denied');
  const args=[institutionId,actor.accountId,JSON.stringify(fields),publish];
  const saved=revision===0
    ? await client.query(`INSERT INTO student_registration_designs
        (institution_id,updated_by,revision,draft,published,published_revision)
        VALUES ($1,$2,1,CASE WHEN NOT $4 THEN $3::jsonb END,
          CASE WHEN $4 THEN $3::jsonb ELSE '[]'::jsonb END,CASE WHEN $4 THEN 1 ELSE 0 END)
        ON CONFLICT DO NOTHING RETURNING revision`,args)
    : await client.query(`UPDATE student_registration_designs SET revision=revision+1,
        draft=CASE WHEN NOT $4 THEN $3::jsonb END,
        published=CASE WHEN $4 THEN $3::jsonb ELSE published END,
        published_revision=CASE WHEN $4 THEN revision+1 ELSE published_revision END,
        updated_at=now(),updated_by=$2 WHERE institution_id=$1 AND revision=$5 RETURNING revision`,
        [...args,revision]);
  if(!saved.rowCount)return false;
  await client.query(`INSERT INTO audit_logs
    (tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES ($1,$2,$3,$4,'SUCCESS','STUDENTS',$5,now())`,[institutionId,actor.accountId,actor.profileId,
    publish?'REGISTRATION_DESIGN_PUBLISHED':'REGISTRATION_DESIGN_SAVED',JSON.stringify({revision:revision+1,count:fields.length})]);
  return true;
}

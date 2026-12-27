import {db} from '../db.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';
import type {Design} from '../services/registration-design.js';

type Client=Pick<typeof db,'query'>;
export type RegistrationType='student'|'employee';
export async function designFor(institution:string,client:Client=db,type:RegistrationType='student',campus?:string|null){
  const result=await client.query(`SELECT revision,published_revision AS "publishedRevision",publication_id AS stamp,draft,published
    FROM student_registration_designs WHERE institution_id=$1 AND registration_type=$2 AND campus_id IS NOT DISTINCT FROM $3`,[institution,type,campus??null]);
  return (result.rows[0]??{revision:0,publishedRevision:0,stamp:0,draft:null,published:[]}) as
    {revision:number;publishedRevision:number;stamp:number;draft:Design|null;published:Design};
}

export async function designCampuses(school:string,ids:string[],type:RegistrationType){
  return (await db.query(`SELECT c.id,c.name,d.draft IS NOT NULL AS pending
    FROM campuses c LEFT JOIN student_registration_designs d ON d.institution_id=c.institution_id
      AND d.campus_id=c.id AND d.registration_type=$3
    WHERE c.institution_id=$1 AND c.is_active AND c.id=ANY($2::uuid[]) ORDER BY c.name`,[school,ids,type])).rows;
}

export async function designInstitutions(){
  return (await db.query('SELECT id,name FROM institutions WHERE is_active ORDER BY name,id')).rows as {id:string;name:string}[];
}

export async function employeeRoles(){
  return (await db.query(`SELECT role_code AS code,role_name AS name FROM roles WHERE is_active
    AND role_code NOT IN ('PARENT','STUDENT','VENDOR','ALUMNI_USER') AND role_code NOT LIKE 'COMPANY%'
    ORDER BY role_name`)).rows;
}

export async function activeSchool(id:string){
  return !!(await db.query('SELECT 1 FROM institutions WHERE id=$1 AND is_active',[id])).rowCount;
}


export async function writeDesign(client:Client,actor:TenantAccessProfile,revision:number,fields:Design,publish:boolean,
  institutionId=actor.tenantId,type:RegistrationType='student',campus?:string){
  if(institutionId!==actor.tenantId&&!actor.isCompanyRole)throw Error('Institution access denied');
  if(campus&&!actor.allowedCampusIds.includes(campus))throw Error('Campus access denied');
  const args=[institutionId,actor.accountId,JSON.stringify(fields),publish,type,campus??null];
  const saved=revision===0
    ? await client.query(`INSERT INTO student_registration_designs
        (institution_id,updated_by,revision,draft,published,published_revision,registration_type,campus_id,publication_id)
        VALUES ($1,$2,1,CASE WHEN NOT $4 THEN $3::jsonb END,
          CASE WHEN $4 THEN $3::jsonb ELSE '[]'::jsonb END,CASE WHEN $4 THEN 1 ELSE 0 END,$5,$6,
          CASE WHEN $4 THEN nextval('registration_publication_seq') ELSE 0 END)
        ON CONFLICT DO NOTHING RETURNING revision`,args)
    : await client.query(`UPDATE student_registration_designs SET revision=revision+1,
        draft=CASE WHEN NOT $4 THEN $3::jsonb END,
        published=CASE WHEN $4 THEN $3::jsonb ELSE published END,
        published_revision=CASE WHEN $4 THEN revision+1 ELSE published_revision END,
        publication_id=CASE WHEN $4 THEN nextval('registration_publication_seq') ELSE publication_id END,
        updated_at=now(),updated_by=$2 WHERE institution_id=$1 AND registration_type=$5
        AND campus_id IS NOT DISTINCT FROM $6 AND revision=$7 RETURNING revision`,[...args,revision]);
  if(!saved.rowCount)return false;
  await client.query(`INSERT INTO audit_logs
    (tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES ($1,$2,$3,$4,'SUCCESS',$5,$6,now())`,[institutionId,actor.accountId,actor.profileId,
    publish?'REGISTRATION_DESIGN_PUBLISHED':'REGISTRATION_DESIGN_SAVED',type==='student'?'STUDENTS':'HR',
    JSON.stringify({revision:revision+1,count:fields.length,type,campusId:campus})]);
  return true;
}

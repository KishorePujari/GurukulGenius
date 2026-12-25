import { db } from '../db.js';
import { SetupConflict } from './onboarding.js';
import type { Client } from './people-import.js';
import type { Contract } from '../services/licenses.js';
import type { TenantAccessProfile } from '../services/tenant-access-service.js';

export async function contracts(search:string,page:number) {
  return (await db.query(`WITH schools AS (
    SELECT i.id,i.name,i.code,l.plan_name AS plan,l.feature_plan AS "featurePlan",l.trial,l.expires_on::text AS expiry,
      l.expires_on-(now() AT TIME ZONE 'Asia/Kolkata')::date AS days,
      l.student_limit AS "studentLimit",l.campus_limit AS "campusLimit",coalesce(l.version,0) AS version
    FROM institutions i LEFT JOIN institution_licenses l ON l.institution_id=i.id
    WHERE strpos(lower(i.name||' '||i.code),lower($1))>0
    ORDER BY l.expires_on NULLS LAST,i.name,i.id LIMIT 21 OFFSET $2)
    SELECT s.*,(SELECT count(*)::int FROM students WHERE institution_id=s.id AND is_active AND NOT soft_deleted) AS students,
      (SELECT count(*)::int FROM campuses WHERE institution_id=s.id AND is_active) AS campuses
    FROM schools s ORDER BY days NULLS LAST,name,id`,[search,(page-1)*20])).rows;
}

export async function saveContract(client:Client,actor:TenantAccessProfile,data:Contract) {
  const id = data.institutionId;
  const school = await client.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',[id]);
  if (!school.rowCount) throw new SetupConflict('School unavailable.');
  const previous = (await client.query('SELECT * FROM institution_licenses WHERE institution_id=$1 FOR UPDATE',[id])).rows[0];
  if ((previous?.version??0)!==data.version) throw new SetupConflict('Plan changed. Refresh before saving.');
  // Older clients editing capacity must not silently remove a school's restriction.
  const featurePlan=data.featurePlan===undefined?previous?.feature_plan??null:data.featurePlan;
  const result = await client.query(`INSERT INTO institution_licenses(institution_id,plan_name,trial,expires_on,student_limit,campus_limit,feature_plan)
    SELECT $1,$2,$3,$4,$5,$6,$7 WHERE $4::date>=(now() AT TIME ZONE 'Asia/Kolkata')::date
      AND $5::int>=(SELECT count(*) FROM students WHERE institution_id=$1 AND is_active AND NOT soft_deleted)
      AND $6::int>=(SELECT count(*) FROM campuses WHERE institution_id=$1 AND is_active)
    ON CONFLICT(institution_id) DO UPDATE SET plan_name=$2,trial=$3,expires_on=$4,student_limit=$5,
      campus_limit=$6,feature_plan=excluded.feature_plan,version=institution_licenses.version+1,updated_at=now()`,
    [id,data.plan,data.trial,data.expiry,data.studentLimit,data.campusLimit,featurePlan]);
  if (!result.rowCount) throw new SetupConflict('Choose a current or future date and limits at least as high as current usage.');
  await client.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'SUBSCRIPTION_CHANGED','SUCCESS','PLATFORM',$4,now())`,
    [id,actor.accountId,actor.profileId,JSON.stringify({previous,data})]);
}

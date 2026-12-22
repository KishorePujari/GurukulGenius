import { db } from '../db.js';
import { SetupConflict } from './onboarding.js';
import type { TenantAccessProfile } from '../services/tenant-access-service.js';

type Client = Pick<typeof db,'query'>;

export async function schools(search:string, page:number) {
  return (await db.query(`SELECT id,name,code,launch_state AS state FROM institutions
    WHERE strpos(lower(name),lower($1))>0 OR strpos(lower(code),lower($1))>0
    ORDER BY name,id LIMIT 21 OFFSET $2`,[search,(page-1)*20])).rows;
}

export async function facts(client:Client, id:string, lock=false) {
  if (lock) await client.query('SELECT id FROM institutions WHERE id=$1 FOR UPDATE',[id]);
  const result = await client.query(`WITH profiles AS (
      SELECT r.role_code FROM auth_profiles p JOIN auth_accounts a ON a.id=p.account_id
      JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
      JOIN roles r ON r.id=pr.role_id AND r.is_active
      WHERE p.institution_id=$1 AND p.is_active AND a.is_active AND NOT a.is_locked
    ), years AS (
      SELECT id FROM institution_academic_years WHERE institution_id=$1 AND is_current AND is_active
    )
    SELECT i.id,i.name,i.code,i.launch_state AS state,i.launch_version AS version,i.is_active AS active,
      i.features_reviewed_at IS NOT NULL AS reviewed,i.pilot_release,i.pilot_launched_at,
      nullif(trim(i.logo_url),'') IS NOT NULL AND nullif(trim(i.short_title),'') IS NOT NULL AS branding,
      EXISTS(SELECT FROM campuses WHERE institution_id=i.id AND is_active) AS campus,
      EXISTS(SELECT FROM years) AS year,
      EXISTS(SELECT FROM profiles WHERE role_code IN ('SUPER_ADMIN','CAMPUS_ADMIN')) AS admin,
      EXISTS(SELECT FROM profiles WHERE role_code='TEACHER') AS teacher,
      EXISTS(SELECT FROM profiles WHERE role_code IN ('COMPANY_CEO','COMPANY_ASSOCIATE')) AS corporate,
      EXISTS(SELECT FROM institution_subjects WHERE institution_id=i.id AND is_active) AS subjects,
      EXISTS(SELECT FROM campus_course_offerings o
        JOIN years y ON y.id=o.academic_year_id
        JOIN campuses c ON c.id=o.campus_id AND c.institution_id=i.id AND c.is_active
        JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=i.id AND k.is_active
        JOIN campus_course_sections s ON s.campus_course_offering_id=o.id AND s.campus_id=c.id AND s.is_active
        WHERE o.institution_id=i.id AND o.is_active AND o.is_enabled) AS classes,
      EXISTS(SELECT FROM students st JOIN student_parents p ON p.student_id=st.id
        JOIN student_academic_details d ON d.student_id=st.id AND d.institution_id=i.id AND d.is_current AND d.is_active
        JOIN years y ON y.id=d.academic_year_id
        WHERE st.institution_id=i.id AND st.is_active AND NOT st.soft_deleted) AS students,
      coalesce(r.server_code,'LOCAL') AS server,rs.enabled AS routed,
      j.id AS job,j.activated_at IS NOT NULL AS activated
    FROM institutions i LEFT JOIN institution_routes r ON r.institution_id=i.id
    LEFT JOIN routing_servers rs ON rs.code=coalesce(r.server_code,'LOCAL')
    LEFT JOIN onboarding_jobs j ON j.institution_id=i.id WHERE i.id=$1`,[id]);
  if (!result.rowCount) throw new SetupConflict('Institution not found.');
  return result.rows[0];
}

export async function recordChange(client:Client,actor:TenantAccessProfile,id:string,
  previous:string,state:string,action:string,version:number,details?:{release:string,item?:string,reference?:string|null}) {
  const changed = await client.query(`UPDATE institutions SET launch_state=$2,launch_version=launch_version+1,
    pilot_release=CASE WHEN $3='LAUNCH' THEN $5::text ELSE pilot_release END,
    pilot_launched_at=CASE WHEN $3='LAUNCH' AND $5::text IS NOT NULL THEN now() ELSE pilot_launched_at END,
    features_reviewed_at=CASE WHEN $3='REVIEW' THEN now() ELSE features_reviewed_at END,updated_at=now()
    WHERE id=$1 AND launch_version=$4`,[id,state,action,version,details?.release??null]);
  if (!changed.rowCount) throw new SetupConflict('This school changed. Refresh before trying again.');
  if (state==='SUSPENDED' || state==='ARCHIVED') {
    await client.query(`UPDATE auth_sessions s SET revoked_at=now() FROM auth_profiles p
      WHERE p.institution_id=$1 AND p.id=s.active_profile_id AND s.revoked_at IS NULL`,[id]);
  }
  await client.query(`INSERT INTO audit_logs
    (tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES ($1,$2,$3,$4,'SUCCESS','ONBOARDING',$5,now())`,
    [id,actor.accountId,actor.profileId,'INSTITUTION_'+action,JSON.stringify({previous,state,version,...details})]);
}

import {db} from '../db.js';
import type {Client} from './people-import.js';

// One catalog lookup and one recipient query per broadcast, not per profile.
export async function audiencePolicy(institution:string,code:string,profiles:string[],campus:string|null,c:Client=db){
  const rule=(await c.query(`SELECT to_jsonb(n) AS catalog,
    ARRAY(SELECT to_jsonb(d) FROM notification_role_policy_defaults d WHERE d.notification_code=$2 AND d.is_active) AS defaults,
    ARRAY(SELECT to_jsonb(i) FROM institution_notification_policies i WHERE i.institution_id=$1 AND i.notification_code=$2 AND i.is_active) AS policies
    FROM notification_catalog n WHERE n.notification_code=$2`,[institution,code])).rows[0];
  if(!rule)return null;
  if(!rule.catalog.is_active)return {rule,flags:[],rows:[]};
  const features=[rule.catalog.feature_code,...rule.catalog.audience_features];
  const flags=(await c.query(`SELECT feature_code,is_enabled AND school_plan_allows($1,feature_code) AS is_enabled,scope_type,scope_ref_id FROM feature_flags
    WHERE feature_code=ANY($2::text[]) AND ((scope_type='PRODUCT' AND scope_ref_id IS NULL)
      OR (scope_type='INSTITUTION' AND scope_ref_id=$1) OR (scope_type='CAMPUS' AND scope_ref_id IN
      (SELECT id FROM campuses WHERE institution_id=$1 AND is_active)))`,[institution,features])).rows;
  const rows=(await c.query(`SELECT p.id,coalesce($4::uuid,p.campus_id) AS campus,u.is_enabled AS preference,
    coalesce(max(r.role_code) FILTER(WHERE pr.is_primary),min(r.role_code),'USER') AS role
    FROM auth_profiles p JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active
    LEFT JOIN user_notification_preferences u ON u.profile_id=p.id AND u.account_id=p.account_id AND u.notification_code=$2
    WHERE p.institution_id=$1 AND p.is_active AND p.id=ANY($3::uuid[])
      AND (cardinality($5::text[])=0 OR EXISTS (
        SELECT FROM rbac_permissions perm
        LEFT JOIN LATERAL (SELECT bool_and(o.effect='ALLOW') AS allowed FROM auth_account_permission_overrides o
          WHERE o.permission_id=perm.id AND o.account_id=p.account_id AND (o.institution_id=$1 OR o.institution_id IS NULL)
          AND (o.valid_from IS NULL OR o.valid_from<=now()) AND (o.valid_until IS NULL OR o.valid_until>=now())) ov ON true
        WHERE perm.permission_code=ANY($5::text[]) AND perm.is_active AND (
          SELECT coalesce(bool_and(ip.is_allowed),true) AND
            coalesce(ov.allowed,bool_or(ip.is_allowed),bool_or(rp.is_active),false)
          FROM auth_profile_roles m JOIN roles rr ON rr.id=m.role_id AND rr.is_active
          LEFT JOIN rbac_role_permissions rp ON rp.role_id=rr.id AND rp.permission_id=perm.id AND rp.is_active
          LEFT JOIN rbac_institution_role_permissions ip ON ip.institution_id=$1 AND ip.role_id=rr.id AND ip.permission_id=perm.id AND ip.is_active
          WHERE m.profile_id=p.id AND m.is_active)))
    GROUP BY p.id,u.is_enabled`,[institution,code,profiles,campus,rule.catalog.audience_permissions])).rows as
    {id:string;campus:string|null;preference:boolean|null;role:string}[];
  return {rule,flags,rows};
}

export async function saveOptional(c:Client,owner:{institutionId:string;accountId:string;profileId:string},updates:Map<string,boolean>){
  if(!updates.size)return;
  const codes=[...updates.keys()];
  await c.query(`INSERT INTO user_notification_preferences(account_id,profile_id,notification_code,is_enabled)
    SELECT p.account_id,p.id,x.code,x.enabled FROM auth_profiles p
    CROSS JOIN unnest($4::text[],$5::boolean[]) AS x(code,enabled)
    WHERE p.institution_id=$1 AND p.id=$2 AND p.account_id=$3 AND p.is_active
    ON CONFLICT(profile_id,notification_code) DO UPDATE SET is_enabled=excluded.is_enabled,updated_at=now()`,
    [owner.institutionId,owner.profileId,owner.accountId,codes,[...updates.values()]]);
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json)
    VALUES($1,$2,$3,'NOTIFICATION_PREFERENCES_UPDATED','SUCCESS','NOTIFICATIONS',$4)`,
    [owner.institutionId,owner.accountId,owner.profileId,JSON.stringify({codes})]);
}
export async function validTargets(school:string,campus:string|null,profiles:string[]){
  if(!profiles.length)return true;
  const result=await db.query(`SELECT id FROM auth_profiles WHERE institution_id=$1 AND is_active
    AND ($2::uuid IS NULL OR campus_id=$2) AND id=ANY($3::uuid[])`,[school,campus,profiles]);
  return result.rowCount===new Set(profiles).size;
}

export async function sosRecipients(school:string,campus:string,student:string|null,account:string,role:string,responders:string[]){
  if(student){
    const found=await db.query(`SELECT FROM students s WHERE s.institution_id=$1 AND s.campus_id=$2
      AND s.id=$3 AND s.is_active AND NOT s.soft_deleted AND EXISTS (
        SELECT FROM auth_accounts a WHERE a.id=$4 AND a.is_active AND NOT a.is_locked AND
          CASE $5::text WHEN 'PARENT' THEN EXISTS(SELECT FROM student_parents sp WHERE sp.student_id=s.id
            AND (sp.mobile_number=a.mobile OR sp.mobile_lookup=contact_index(a.mobile)))
          WHEN 'STUDENT' THEN (s.student_mobile=a.mobile OR s.import_mobile_lookup=contact_index(a.mobile))
          WHEN 'TEACHER' THEN EXISTS (
            SELECT FROM student_academic_details d JOIN staff st ON st.institution_id=d.institution_id AND st.is_active AND NOT st.soft_deleted
            JOIN staff_contacts sc ON sc.staff_id=st.id AND (sc.mobile_primary=a.mobile OR sc.mobile_lookup=contact_index(a.mobile))
            WHERE d.student_id=s.id AND d.institution_id=s.institution_id AND d.campus_id=s.campus_id AND d.is_current AND d.is_active
              AND (EXISTS(SELECT FROM class_section_staff_assignments m WHERE m.staff_id=st.id AND m.institution_id=s.institution_id
                AND m.campus_course_section_id=d.campus_course_section_id AND m.is_active
                AND current_date BETWEEN coalesce(m.valid_from,current_date) AND coalesce(m.valid_to,current_date))
              OR EXISTS(SELECT FROM staff_teaching_assignments m WHERE m.staff_id=st.id
                AND m.campus_course_section_id=d.campus_course_section_id AND m.is_active
                AND current_date BETWEEN coalesce(m.valid_from,current_date) AND coalesce(m.valid_to,current_date))))
          ELSE true END)`,[school,campus,student,account,role]);
    if(!found.rowCount)return null;
  }
  const rows=await db.query(`SELECT DISTINCT p.id,r.role_code FROM auth_profiles p
    JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active
    WHERE p.institution_id=$1 AND p.campus_id=$2 AND p.is_active AND
      (r.role_code=ANY($4::text[]) OR (r.role_code='PARENT' AND EXISTS (
        SELECT FROM student_parents sp JOIN students s ON s.id=sp.student_id
        WHERE s.institution_id=$1 AND s.campus_id=$2 AND s.id=$3 AND s.is_active AND NOT s.soft_deleted
          AND (sp.mobile_number=a.mobile OR sp.mobile_lookup=contact_index(a.mobile)))))`,
    [school,campus,student,responders]);
  return rows.rows as {id:string;role_code:string}[];
}

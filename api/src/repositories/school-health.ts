import type {Client} from './people-import.js';
import type {Store} from './procurement.js';
type Chart=Store & {studentId:string};
type Actor={profileId:string;accountId:string};
const keys=(s:Chart)=>[s.institutionId,s.campusId,s.studentId];
export const secret=()=>process.env.HEALTH_RECORD_SECRET?.trim()||'';

export async function audit(c:Client,s:Store,a:Actor,action:string,student?:string){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','HEALTH',$5,now())`,[s.institutionId,a.accountId,a.profileId,'HEALTH_'+action.toUpperCase(),
      JSON.stringify({campus:s.campusId,student})]);
}
export async function intake(c:Client,institution:string,id:string,a:Actor,data:object){
  const row=await c.query(`INSERT INTO student_health(student_id,intake_cipher,created_by,updated_by)
    SELECT id,pgp_sym_encrypt($3,$4),$5,$5 FROM students WHERE institution_id=$1 AND id=$2
    ON CONFLICT(student_id) DO UPDATE SET updated_by=$5,updated_at=now(),
      intake_cipher=pgp_sym_encrypt((coalesce(pgp_sym_decrypt(student_health.intake_cipher,$4)::jsonb,'{}') || $3::jsonb)::text,$4)
    RETURNING (SELECT campus_id FROM students WHERE institution_id=$1 AND id=$2) campus`,[institution,id,JSON.stringify(data),secret(),a.accountId]);
  await audit(c,{institutionId:institution,campusId:row.rows[0].campus},a,'intake',id);
}
export async function search(c:Client,s:Store,q:string,page:number){
  return (await c.query(`SELECT id,full_name AS name,admission_number AS admission FROM students
    WHERE institution_id=$1 AND campus_id=$2 AND is_active AND NOT soft_deleted
      AND (strpos(lower(full_name),lower($3))>0 OR lower(admission_number)=lower($3))
    ORDER BY full_name,id LIMIT 21 OFFSET $4`,[s.institutionId,s.campusId,q,page*20])).rows;
}
export async function student(c:Client,s:Chart,write:boolean){
  return (await c.query(`SELECT st.full_name AS name,st.admission_number AS admission,h.updated_at::text AS revision,
    jsonb_strip_nulls(jsonb_build_object('bloodGroup',h.blood_group,'allergies',h.allergies,'chronicIllness',h.chronic_illness,
    'specialNeeds',h.special_needs,'regularMedication',h.regular_medication,'doctorName',h.doctor_name,'emergencyContact',h.emergency_contact))
    || coalesce(pgp_sym_decrypt(h.intake_cipher,$4)::jsonb,'{}') AS intake
    FROM students st LEFT JOIN student_health h ON h.student_id=st.id
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.id=$3 AND st.is_active AND NOT st.soft_deleted`+
    (write?' FOR UPDATE OF st':''),[...keys(s),secret()])).rows[0];
}
export async function events(c:Client,s:Chart){
  return (await c.query(`SELECT id,kind,ref,recorded_at AS at,pgp_sym_decrypt(ciphertext,$4)::jsonb AS data
    FROM school_health_events WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3 ORDER BY recorded_at DESC,id`,
    [...keys(s),secret()])).rows;
}
export async function append(c:Client,s:Chart,a:Actor,kind:string,data:object,ref?:string){
  await c.query(`INSERT INTO school_health_events(institution_id,campus_id,student_id,actor,kind,ref,ciphertext)
    VALUES($1,$2,$3,$4,$5,$6,pgp_sym_encrypt($7,$8))`,[...keys(s),a.profileId,kind,ref,JSON.stringify(data),secret()]);
}
export async function notify(c:Client,s:Chart){
  const message='A private update is available. Sign in to School Health to review.';
  return (await c.query(`INSERT INTO notifications(institution_id,campus_id,profile_id,account_id,notification_code,title,
    message_body,deep_link,payload_json,channels_json,status,priority)
    SELECT DISTINCT $1::uuid,$2::uuid,p.id,a.id,'HEALTH_UPDATE','School Health',$4::text,'school_health.html',
      '{"notificationCode":"HEALTH_UPDATE","deep_link":"school_health.html"}'::jsonb,'["PUSH","IN_APP"]'::jsonb,'PENDING','NORMAL'
    FROM students st JOIN student_parents sp ON sp.student_id=st.id
    JOIN auth_accounts a ON (a.mobile=sp.mobile_number OR sp.mobile_lookup=contact_index(a.mobile)) AND a.is_active AND NOT a.is_locked
    JOIN auth_profiles p ON p.account_id=a.id AND p.institution_id=$1 AND p.profile_type='PARENT' AND p.is_active
      AND (p.campus_id=$2 OR p.campus_id IS NULL)
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.id=ANY($3::uuid[])
    AND EXISTS(SELECT FROM notification_catalog WHERE notification_code='HEALTH_UPDATE' AND is_active AND default_enabled)
    AND NOT EXISTS(SELECT FROM institution_notification_policies WHERE institution_id=$1 AND notification_code='HEALTH_UPDATE'
      AND role_code IN ('*','PARENT') AND is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM notification_role_policy_defaults WHERE notification_code='HEALTH_UPDATE'
      AND role_code IN ('*','PARENT') AND is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM user_notification_preferences WHERE account_id=a.id AND profile_id=p.id
      AND notification_code='HEALTH_UPDATE' AND NOT is_enabled AND NOT notification_required('HEALTH_UPDATE','PARENT',$1))`,[s.institutionId,s.campusId,[s.studentId],message])).rowCount;
}

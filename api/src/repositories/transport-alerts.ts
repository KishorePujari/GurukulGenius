import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';

export async function audience(c:Client,s:Scope,students:string[],kind:'transport'|'learning'|'attendance'='transport',byStudent=false) {
  const result=await c.query(`SELECT DISTINCT p.id,pref.is_enabled AS preference,${byStudent?'st.id':'NULL::uuid'} AS student
    FROM students st JOIN student_parents sp ON sp.student_id=st.id
    JOIN auth_accounts a ON (sp.mobile_number=a.mobile OR sp.mobile_lookup=contact_index(a.mobile))
      AND a.is_active AND NOT a.is_locked
    JOIN auth_profiles p ON p.account_id=a.id AND p.institution_id=st.institution_id
      AND (p.campus_id=$2 OR p.campus_id IS NULL) AND p.is_active AND p.profile_type='PARENT'
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code='PARENT'
    JOIN rbac_permissions perm ON perm.permission_code=$4 AND perm.is_active
    LEFT JOIN rbac_role_permissions rp ON rp.role_id=r.id AND rp.permission_id=perm.id AND rp.is_active
    LEFT JOIN rbac_institution_role_permissions ip ON ip.institution_id=$1 AND ip.role_id=r.id
      AND ip.permission_id=perm.id AND ip.is_active
    LEFT JOIN user_notification_preferences pref ON pref.account_id=a.id AND pref.profile_id=p.id
      AND pref.notification_code=$5
    WHERE st.institution_id=$1 AND st.campus_id=$2 AND st.id=ANY($3::uuid[])
      AND st.is_active AND NOT st.soft_deleted AND coalesce(ip.is_allowed,rp.is_active,false)
      AND NOT EXISTS(SELECT FROM auth_account_permission_overrides o WHERE o.account_id=a.id
        AND o.permission_id=perm.id AND upper(o.effect)='REVOKE' AND (o.institution_id IS NULL OR o.institution_id=$1)
        AND (o.valid_from IS NULL OR o.valid_from<=now()) AND (o.valid_until IS NULL OR o.valid_until>=now()))`,
    [s.institutionId,s.campusId,students,kind==='attendance'?'attendance.view':kind==='learning'?'planning.view':'transport.view',
      kind==='attendance'?'STUDENT_ABSENT_ALERT':kind==='learning'?'LEARNING_SUPPORT':'TRANSPORT_ALERT']);
  return result.rows as {id:string;preference:boolean|null;student:string}[];
}

export async function policy(c:Client,s:{institutionId:string;campusId:string|null},code='TRANSPORT_ALERT',role='PARENT') {
  return (await c.query(`SELECT to_jsonb(n) AS catalog,
    ARRAY(SELECT to_jsonb(d) FROM notification_role_policy_defaults d
      WHERE d.notification_code=n.notification_code AND d.is_active AND d.role_code IN ('*',$4)) AS defaults,
    ARRAY(SELECT to_jsonb(i) FROM institution_notification_policies i
      WHERE i.notification_code=n.notification_code AND i.institution_id=$1 AND i.is_active AND i.role_code IN ('*',$4)) AS policies,
    ARRAY(SELECT to_jsonb(f) FROM feature_flags f WHERE f.feature_code=n.feature_code AND
      ((f.scope_type='PRODUCT' AND f.scope_ref_id IS NULL) OR (f.scope_type='INSTITUTION' AND f.scope_ref_id=$1))) AS flags
    FROM notification_catalog n WHERE n.notification_code=$3 AND n.is_active
      AND school_plan_allows($1,n.feature_code)
      AND NOT EXISTS(SELECT FROM feature_flags f WHERE f.feature_code=n.feature_code
        AND f.scope_type='CAMPUS' AND f.scope_ref_id=$2 AND NOT f.is_enabled)`,[s.institutionId,s.campusId,code,role])).rows[0];
}

// Keep system alerts separate from crew conversations. Only recipients join the thread.
export async function enqueue(c:Client,s:{institutionId:string;campusId:string|null},profiles:string[],title:string,body:string,
  options={role:'PARENT',code:'TRANSPORT_ALERT',sender:'Transport',deepLink:'transport.html',priority:'HIGH'},familyMessageId?:string) {
  await c.query(`WITH recipients AS (SELECT unnest($3::uuid[]) AS id),
    thread AS (
      INSERT INTO communication_threads(institution_id,campus_id,thread_type,target_scope,title,meta_json,family_message_id)
      VALUES($1,$2,'SYSTEM','PROFILE',$4,$7::jsonb,$10) RETURNING id
    ), message AS (
      INSERT INTO communication_messages(thread_id,institution_id,message_type,title,body,priority)
      SELECT id,$1,'SYSTEM',$4,$5,$9 FROM thread RETURNING id,thread_id
    ), members AS (
      INSERT INTO communication_thread_participants(thread_id,profile_id,role_code)
      SELECT thread.id,r.id,$8 FROM thread CROSS JOIN recipients r
    ), inbox AS (
      INSERT INTO communication_inbox(institution_id,profile_id,thread_id,last_message_id,unread_count,is_unread)
      SELECT $1,r.id,m.thread_id,m.id,1,true FROM recipients r CROSS JOIN message m
    )
    INSERT INTO notification_delivery_queue(institution_id,profile_id,thread_id,message_id,channel,status,payload_json)
    SELECT $1,r.id,m.thread_id,m.id,ch.channel,'PENDING',$6::jsonb
    FROM recipients r CROSS JOIN message m CROSS JOIN (VALUES ('IN_APP'),('PUSH')) ch(channel)
    WHERE ch.channel='IN_APP' OR EXISTS(SELECT FROM notification_device_tokens d
      WHERE d.institution_id=$1 AND d.profile_id=r.id AND d.is_active AND d.platform IN ('ANDROID','IOS'))`,
    [s.institutionId,s.campusId,profiles,title,body,JSON.stringify({title,body,priority:options.priority,notificationCode:options.code,
      senderName:options.sender,threadType:'SYSTEM',messageType:'SYSTEM',metaJson:{deepLink:options.deepLink}}),
      JSON.stringify({deepLink:options.deepLink}),options.role,options.priority,familyMessageId??null]);
}

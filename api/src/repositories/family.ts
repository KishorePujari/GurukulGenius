import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';
import {env} from '../config.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
export async function hours(c:Client,institution:string,change?:{opens:string;closes:string}|null){
  if(change===null)await c.query('DELETE FROM family_hours WHERE institution_id=$1',[institution]);
  else if(change)await c.query(`INSERT INTO family_hours VALUES($1,$2,$3) ON CONFLICT(institution_id)
    DO UPDATE SET opens=$2,closes=$3`,[institution,change.opens,change.closes]);
  return (await c.query(`SELECT timezone,to_char(opens,'HH24:MI') opens,to_char(closes,'HH24:MI') closes,
    CASE WHEN opens IS NULL THEN true WHEN opens<closes THEN local_time>=opens AND local_time<closes
      ELSE local_time>=opens OR local_time<closes END AS available
    FROM institutions i LEFT JOIN family_hours h ON h.institution_id=i.id
    CROSS JOIN LATERAL (SELECT (now() AT TIME ZONE i.timezone)::time AS local_time) t WHERE i.id=$1`,[institution])).rows[0];
}
const scoped='institution_id=$1 AND campus_id=$2 AND room=$3';
export type Pair={section:string;label:string;teacher:string;name:string;parent:string;guardian:string;student:string;child:string;groups:boolean};
export async function pairs(c:Client,s:Scope,a:Actor):Promise<Pair[]> {
  return (await c.query(`WITH teachers AS (
    SELECT DISTINCT x.campus_course_section_id AS section,p.id AS teacher,t.full_name AS name
    FROM class_section_staff_assignments x JOIN staff t ON t.id=x.staff_id AND t.institution_id=$1
    JOIN staff_contacts sc ON sc.staff_id=t.id
    JOIN auth_accounts u ON (sc.mobile_primary=u.mobile OR sc.mobile_lookup=contact_index(u.mobile)) AND u.is_active AND NOT u.is_locked
    JOIN auth_profiles p ON p.account_id=u.id AND p.institution_id=$1 AND p.is_active AND p.profile_type='STAFF'
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code='TEACHER'
    WHERE x.institution_id=$1 AND x.is_active AND t.is_active AND NOT t.soft_deleted
      AND (p.campus_id IS NULL OR p.campus_id=$2 OR EXISTS(SELECT FROM auth_profile_campuses pc
        WHERE pc.profile_id=p.id AND pc.campus_id=$2 AND pc.is_active))
      AND (x.valid_from IS NULL OR x.valid_from<=current_date) AND (x.valid_to IS NULL OR x.valid_to>=current_date)
      AND ($4='PARENT' OR p.id=$3)
  ), families AS (
    SELECT DISTINCT d.campus_course_section_id AS section,p.id AS parent,sp.parent_type AS guardian,
      st.id AS student,st.full_name AS child
    FROM student_academic_details d JOIN students st ON st.id=d.student_id AND st.institution_id=$1 AND st.campus_id=$2
    JOIN student_parents sp ON sp.student_id=st.id
    JOIN auth_accounts u ON (sp.mobile_number=u.mobile OR sp.mobile_lookup=contact_index(u.mobile)) AND u.is_active AND NOT u.is_locked
    JOIN auth_profiles p ON p.account_id=u.id AND p.institution_id=$1 AND p.is_active AND p.profile_type='PARENT'
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code='PARENT'
    WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.is_active AND d.is_current AND st.is_active AND NOT st.soft_deleted
      AND (p.campus_id IS NULL OR p.campus_id=$2) AND d.campus_course_section_id IN (SELECT section FROM teachers)
  ), candidates AS (
    SELECT teacher AS id,'TEACHER' AS role FROM teachers UNION SELECT parent,'PARENT' FROM families
  ), eligible AS (
    SELECT v.id,bool_or(perm.permission_code='communication.family.group') AS groups
    FROM candidates v JOIN auth_profiles p ON p.id=v.id AND p.institution_id=$1
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.role_code=v.role AND r.is_active
    JOIN rbac_permissions perm ON perm.is_active AND perm.permission_code IN
      ('communication.family','communication.family.group','communication.view','communication.send','notifications.view','notifications.manage')
    LEFT JOIN rbac_role_permissions rp ON rp.role_id=r.id AND rp.permission_id=perm.id AND rp.is_active
    LEFT JOIN rbac_institution_role_permissions ip ON ip.institution_id=$1 AND ip.role_id=r.id AND ip.permission_id=perm.id AND ip.is_active
    LEFT JOIN LATERAL (SELECT bool_and(o.effect='ALLOW') AS allowed FROM auth_account_permission_overrides o
      WHERE o.account_id=p.account_id AND o.permission_id=perm.id AND (o.institution_id IS NULL OR o.institution_id=$1)
      AND (o.valid_from IS NULL OR o.valid_from<=now()) AND (o.valid_until IS NULL OR o.valid_until>=now())) overrides ON true
    WHERE coalesce(overrides.allowed,ip.is_allowed,rp.is_active,false)
    GROUP BY v.id HAVING bool_or(perm.permission_code='communication.family')
      AND bool_or(perm.permission_code IN ('communication.view','communication.send','notifications.view','notifications.manage'))
  )
  SELECT t.*,f.parent,f.guardian,f.student,f.child,k.course_name||' / '||cs.section_name AS label,
    et.groups AND ep.groups AS groups
    FROM teachers t JOIN families f USING(section)
    JOIN eligible et ON et.id=t.teacher JOIN eligible ep ON ep.id=f.parent
    JOIN campus_course_sections cs ON cs.id=t.section AND cs.campus_id=$2 AND cs.is_active
    JOIN institution_courses k ON k.id=cs.course_id AND k.institution_id=$1 AND k.is_active
    WHERE $4='TEACHER' OR t.section IN (SELECT section FROM families WHERE parent=$3)
    ORDER BY label,t.name,f.child`,[...keys(s),a.profileId,a.roleCode])).rows;
}
export async function settings(c:Client,s:Scope,a:Actor,rooms:string[]){
  const prefs=(await c.query('SELECT direct_alerts AS direct,group_alerts AS groups FROM family_preferences WHERE institution_id=$1 AND campus_id=$2 AND profile_id=$3',
    [...keys(s),a.profileId])).rows[0]||{direct:true,groups:true};
  const states=(await c.query(`SELECT k.room,d.replies,x.pinned,x.muted,x.archived,
    last.id AS latest,last.sent_at AS sent,last.author=$4 AS mine,
    left(pgp_sym_decrypt(last.content,$5),120) AS preview,
    (SELECT count(*)::int FROM family_messages m WHERE m.institution_id=$1 AND m.campus_id=$2 AND m.room=k.room AND $4=ANY(m.audience)
      AND m.author<>$4 AND NOT EXISTS(SELECT FROM family_reads r WHERE r.institution_id=$1 AND r.campus_id=$2
        AND r.room=k.room AND r.id=m.id AND r.reader=$4)) AS unread
    FROM unnest($3::text[]) k(room) LEFT JOIN family_discussions d ON d.institution_id=$1 AND d.campus_id=$2 AND d.room=k.room
    LEFT JOIN family_room_settings x ON x.institution_id=$1 AND x.campus_id=$2 AND x.profile_id=$4 AND x.room=k.room
    LEFT JOIN LATERAL (SELECT id,sent_at,content,author FROM family_messages
      WHERE institution_id=$1 AND campus_id=$2 AND room=k.room AND $4=ANY(audience) ORDER BY id DESC LIMIT 1) last ON true
    ORDER BY x.pinned IS TRUE DESC,last.id DESC NULLS LAST,k.room`,[...keys(s),rooms,a.profileId,env.STUDENT_PII_SECRET])).rows;
  return {prefs,states:states as {room:string;unread:number;muted:boolean}[]};
}
export async function unread(c:Client,s:Scope,a:Actor,rooms:string[]){
  return (await c.query(`SELECT count(*)::int AS count FROM family_messages m
    WHERE m.institution_id=$1 AND m.campus_id=$2 AND m.room=ANY($3::text[])
      AND $4=ANY(m.audience) AND m.author<>$4
      AND NOT EXISTS(SELECT FROM family_reads r WHERE r.institution_id=$1 AND r.campus_id=$2
        AND r.room=m.room AND r.id=m.id AND r.reader=$4)`,[...keys(s),rooms,a.profileId])).rows[0].count;
}
export async function configure(c:Client,s:Scope,a:Actor,room:string,pinned:boolean,muted:boolean,archived:boolean){
  await c.query(`INSERT INTO family_room_settings VALUES($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT(institution_id,campus_id,profile_id,room) DO UPDATE SET pinned=$5,muted=$6,archived=$7`,
    [...keys(s),a.profileId,room,pinned,muted,archived]);
}
export async function existing(c:Client,s:Scope,a:Actor,room:string,clientId:string){
  return (await c.query('SELECT id FROM family_messages WHERE '+scoped+' AND author=$4 AND client_id=$5',
    [...keys(s),room,a.profileId,clientId])).rows[0]?.id;
}
export async function delivered(c:Client,s:Scope,a:Actor,room:string,ids:string[]){
  await deliverBatch(c,s,a,ids.map(id=>({room,id})));
}
export async function deliverBatch(c:Client,s:Scope,a:Actor,entries:{room:string;id:string}[]){
  await c.query(`INSERT INTO family_delivery SELECT institution_id,campus_id,m.room,m.id,$3 FROM family_messages m
    JOIN jsonb_to_recordset($4) x(room text,id bigint) USING(room,id)
    WHERE institution_id=$1 AND campus_id=$2 AND $3=ANY(audience) AND author<>$3 ON CONFLICT DO NOTHING`,
    [...keys(s),a.profileId,JSON.stringify(entries)]);
}
export async function preferences(c:Client,s:Scope,a:Actor,direct:boolean,groups:boolean){
  await c.query(`INSERT INTO family_preferences VALUES($1,$2,$3,$4,$5)
    ON CONFLICT(institution_id,campus_id,profile_id) DO UPDATE SET direct_alerts=$4,group_alerts=$5`,[...keys(s),a.profileId,direct,groups]);
}
export async function discussion(c:Client,s:Scope,room:string,replies?:boolean){
  if(replies!==undefined) await c.query(`INSERT INTO family_discussions VALUES($1,$2,$3,$4)
    ON CONFLICT(institution_id,campus_id,room) DO UPDATE SET replies=$4`,[...keys(s),room,replies]);
  return (await c.query('SELECT replies FROM family_discussions WHERE '+scoped+' FOR SHARE',[...keys(s),room])).rows[0]?.replies===true;
}
export async function alertTarget(c:Client,institution:string,profile:string,thread:string){
  return (await c.query(`SELECT t.campus_id AS "campusId",m.room FROM communication_threads t
    JOIN communication_inbox i ON i.institution_id=t.institution_id AND i.thread_id=t.id AND i.profile_id=$2
    JOIN family_messages m ON m.institution_id=t.institution_id AND m.campus_id=t.campus_id
      AND m.id=t.family_message_id AND $2=ANY(m.audience)
    WHERE t.institution_id=$1 AND t.id=$3`,[institution,profile,thread])).rows[0] as
    {campusId:string;room:string}|undefined;
}
export async function history(c:Client,s:Scope,a:Actor,room:string,teacher:string,before?:string){
  return (await c.query(`SELECT id,author=$4 AS mine,author=$5 AS teacher,pgp_sym_decrypt(content,$6) AS body,mime,sent_at AS sent,
    CASE WHEN author=$4 THEN client_id END AS "clientId",
    (SELECT i.last_message_id FROM communication_threads t JOIN communication_inbox i
      ON i.thread_id=t.id AND i.institution_id=t.institution_id AND i.profile_id=$4
      WHERE t.institution_id=$1 AND t.campus_id=$2 AND t.family_message_id=m.id LIMIT 1) AS "alertId",
    (SELECT left(pgp_sym_decrypt(q.content,$6),120) FROM family_messages q WHERE ${scoped}
      AND q.id=m.reply_to AND $4=ANY(q.audience)) AS quote,
    CASE WHEN author=$4 THEN (SELECT count(*)::int FROM family_delivery WHERE ${scoped} AND id=m.id) END AS delivered,
    CASE WHEN author=$4 THEN (SELECT count(*)::int FROM family_reads WHERE ${scoped} AND id=m.id) END AS seen,
    CASE WHEN author=$4 THEN cardinality(audience)-1 END AS total
    FROM family_messages m WHERE ${scoped} AND $4=ANY(audience) AND ($7::bigint IS NULL OR id<$7)
    ORDER BY id DESC LIMIT 30`,[...keys(s),room,a.profileId,teacher,env.STUDENT_PII_SECRET,before])).rows;
}
export async function read(c:Client,s:Scope,a:Actor,room:string,ids:string[]){
  await c.query(`INSERT INTO family_reads(institution_id,campus_id,room,id,reader)
    SELECT institution_id,campus_id,room,id,$4 FROM family_messages WHERE ${scoped}
    AND $4=ANY(audience) AND author<>$4 AND id=ANY($5::bigint[]) ON CONFLICT DO NOTHING`,[...keys(s),room,a.profileId,ids]);
  await c.query(`UPDATE communication_inbox i SET is_unread=false,unread_count=0,last_read_at=now(),updated_at=now()
    FROM communication_threads t JOIN family_reads r ON r.institution_id=t.institution_id
      AND r.campus_id=t.campus_id AND r.id=t.family_message_id
    WHERE t.institution_id=$1 AND t.campus_id=$2 AND r.room=$3 AND r.reader=$4 AND r.id=ANY($5::bigint[])
      AND i.institution_id=$1 AND i.thread_id=t.id AND i.profile_id=$4 AND i.is_unread`,[...keys(s),room,a.profileId,ids]);
}
export async function file(c:Client,s:Scope,a:Actor,room:string,id:string){
  return (await c.query(`SELECT mime,pgp_sym_decrypt(attachment,$6) AS data FROM family_messages
    WHERE ${scoped} AND $4=ANY(audience) AND id=$5 AND attachment IS NOT NULL`,[...keys(s),room,a.profileId,id,env.STUDENT_PII_SECRET])).rows[0];
}
export async function post(c:Client,s:Scope,a:Actor,room:string,members:string[],body:string,mime?:string,data?:string,clientId?:string,reply?:string){
  return (await c.query(`INSERT INTO family_messages(institution_id,campus_id,room,author,audience,content,mime,attachment,client_id,reply_to)
    SELECT $1,$2,$3,$4,$5,pgp_sym_encrypt($6,$9),$7,pgp_sym_encrypt($8,$9),$10,$11
    WHERE $11::bigint IS NULL OR EXISTS(SELECT FROM family_messages WHERE ${scoped} AND id=$11 AND $4=ANY(audience))
    ON CONFLICT(institution_id,campus_id,author,client_id) DO NOTHING RETURNING id`,
    [...keys(s),room,a.profileId,members,body,mime,data,env.STUDENT_PII_SECRET,clientId,reply])).rows[0]?.id;
}
export async function recipients(c:Client,s:Scope,ids:string[],locked:boolean,room:string,defaultEnabled:boolean):Promise<string[]>{
  return (await c.query(`SELECT p.id FROM auth_profiles p
    LEFT JOIN family_preferences f ON f.institution_id=$1 AND f.campus_id=$2 AND f.profile_id=p.id
    LEFT JOIN family_room_settings x ON x.institution_id=$1 AND x.campus_id=$2 AND x.profile_id=p.id AND x.room=$5
    WHERE p.institution_id=$1 AND p.id=ANY($3::uuid[]) AND ($4 OR (x.muted IS NOT TRUE AND coalesce(f.group_alerts,$6)))`,
    [...keys(s),ids,locked,room,defaultEnabled])).rows.map((row:{id:string})=>row.id);
}
export async function audit(c:Client,s:Scope,a:Actor,action:string,id?:string){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','NOTIFICATIONS',$5,now())`,[s.institutionId,a.accountId,a.profileId,
    'FAMILY_'+action.toUpperCase(),JSON.stringify({campusId:s.campusId,id})]);
}

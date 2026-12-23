import type {Client} from './people-import.js';
import type {Store} from './procurement.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';
import type {Request,Access} from '../services/visitor.js';
import {SetupConflict} from './onboarding.js';
const keys=(s:Store)=>[s.institutionId,s.campusId];
const where='institution_id=$1 AND campus_id=$2';
export async function gates(c:Client,s:Store){
  return (await c.query(`SELECT id,name,to_char(pickup_from,'HH24:MI') AS earliest FROM visitor_gates WHERE `+where+' ORDER BY name',keys(s))).rows;
}
export async function addGate(c:Client,s:Store,actor:string,name:string,earliest:string){
  return (await c.query(`INSERT INTO visitor_gates(institution_id,campus_id,name,pickup_from,created_by)
    VALUES($1,$2,$3,$4,$5) RETURNING id`,[...keys(s),name,earliest,actor])).rows[0].id;
}
export async function request(c:Client,s:Store,a:Actor,p:Request){
  const row=(await c.query(`INSERT INTO visitor_passes(institution_id,campus_id,gate_id,creator,maker,kind,person,purpose,host,student_id,starts,expires)
    SELECT $1,$2,id,$4,$5,$6,$7,$8,$9,$10,$11::timestamptz,$12::timestamptz FROM visitor_gates
    WHERE `+where+` AND id=$3 AND ($6<>'Pickup' OR ($11::timestamptz AT TIME ZONE 'Asia/Kolkata')::time>=pickup_from)
    RETURNING id`,[...keys(s),p.gate,a.profileId,a.accountId,p.kind,p.person,p.purpose,p.host,p.studentId,p.starts,p.expires])).rows[0];
  if(!row)throw new SetupConflict('Check the campus gate and earliest pickup time.');
  return row.id as string;
}
const teachers=`SELECT DISTINCT auth.id FROM student_academic_details d
  JOIN class_section_staff_assignments m ON m.institution_id=$1 AND m.campus_course_section_id=d.campus_course_section_id AND m.is_active
    AND (m.valid_from IS NULL OR m.valid_from<=(now() AT TIME ZONE 'Asia/Kolkata')::date)
    AND (m.valid_to IS NULL OR m.valid_to>=(now() AT TIME ZONE 'Asia/Kolkata')::date)
  JOIN staff st ON st.institution_id=$1 AND st.id=m.staff_id AND st.is_active AND NOT st.soft_deleted
  JOIN staff_contacts sc ON sc.staff_id=st.id
  JOIN auth_accounts auth ON (auth.mobile=sc.mobile_primary OR sc.mobile_lookup=contact_index(auth.mobile)) AND auth.is_active AND NOT auth.is_locked
  WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.is_active AND d.is_current
    AND NOT EXISTS(SELECT FROM staff_contacts other JOIN staff alt ON alt.institution_id=$1 AND alt.id=other.staff_id
      WHERE alt.id<>st.id AND alt.is_active AND NOT alt.soft_deleted
        AND (other.mobile_primary=auth.mobile OR other.mobile_lookup=contact_index(auth.mobile)))
    AND d.student_id=`;
export async function passes(c:Client,s:Store,a:Actor,x:Access,student:string|undefined,p:{
  id?:string;code?:string;page?:number;q?:string;state?:string;day?:string},lock=false){
  return (await c.query(`SELECT v.id,v.kind,v.person,v.host,v.purpose,v.starts,v.expires,v.state,v.version,v.created_at,v.entered_at,v.exited_at,
  v.creator,v.maker,v.reviewer,v.releaser,v.student_id AS student,st.full_name AS child,g.name AS gate,g.id AS gate_id,
  v.creator=$3 AS own,($7 IN (`+teachers+`v.student_id)) AS assigned,
  v.starts<=clock_timestamp() AND clock_timestamp()<v.expires AS valid,
  clock_timestamp()>=v.expires AS expired,
  (v.student_id IS NULL OR (st.is_active AND NOT st.soft_deleted AND EXISTS(
    SELECT FROM auth_profiles parent JOIN auth_accounts ac ON ac.id=parent.account_id AND ac.is_active AND NOT ac.is_locked
    JOIN student_parents sp ON sp.student_id=st.id AND (sp.mobile_number=ac.mobile OR sp.mobile_lookup=contact_index(ac.mobile))
    JOIN auth_profile_roles ar ON ar.profile_id=parent.id AND ar.is_active JOIN roles ro ON ro.id=ar.role_id AND ro.role_code='PARENT' AND ro.is_active
    WHERE parent.institution_id=$1 AND parent.id=v.creator AND parent.is_active AND (parent.campus_id=$2 OR parent.campus_id IS NULL)
      AND parent.account_id=v.maker))) AS linked
  FROM visitor_passes v JOIN visitor_gates g ON g.institution_id=$1 AND g.campus_id=$2 AND g.id=v.gate_id
  LEFT JOIN students st ON st.id=v.student_id AND st.institution_id=$1 AND st.campus_id=$2
  WHERE v.institution_id=$1 AND v.campus_id=$2
    AND ($4 OR v.creator=$3 OR ($5 AND v.student_id IS NULL) OR ($6 AND v.student_id IS NOT NULL AND $7 IN (`+teachers+`v.student_id)))
    AND ($8::uuid IS NULL OR v.student_id=$8)
    AND ($9::uuid IS NULL OR v.id=$9) AND ($10::uuid IS NULL OR v.code=$10)
    AND ($11='' OR v.state=$11) AND strpos(lower(concat_ws(' ',v.person,v.host,g.name,st.full_name)),lower($12))>0
    AND ($13::date IS NULL OR (v.starts AT TIME ZONE 'Asia/Kolkata')::date=$13)
    ORDER BY v.created_at DESC,v.id LIMIT 26 OFFSET $14`+(lock?' FOR UPDATE OF v':''),
    [...keys(s),a.profileId,x.gate||x.manage,x.approve,x.release&&a.roleCode==='TEACHER',a.accountId,student,
      p.id,p.code,p.state||'',p.q||'',p.day,(p.page||0)*25])).rows;
}
export async function code(c:Client,s:Store,id:string,profile:string){
  return (await c.query('SELECT code FROM visitor_passes WHERE '+where+' AND id=$3 AND creator=$4',
    [...keys(s),id,profile])).rows[0]?.code;
}
export async function change(c:Client,s:Store,id:string,version:number,account:string,state:string,code?:string){
  const r=await c.query(`UPDATE visitor_passes SET state=$6,version=version+1,
    reviewer=CASE WHEN $6='Approved' THEN $5::uuid ELSE reviewer END,
    releaser=CASE WHEN $6='Released' THEN $5::uuid ELSE releaser END,
    entered_at=CASE WHEN $6='Inside' THEN clock_timestamp() ELSE entered_at END,
    exited_at=CASE WHEN $6 IN ('Exited','Collected') THEN clock_timestamp() ELSE exited_at END
    WHERE `+where+` AND id=$3 AND version=$4 AND ($6 NOT IN ('Inside','Collected','Exited') OR code=$7)
    AND ($6 NOT IN ('Inside','Collected','Released') OR (starts<=clock_timestamp() AND expires>clock_timestamp()))`,
    [...keys(s),id,version,account,state,code]);
  if(!r.rowCount)throw new SetupConflict('Pass changed, invalid or outside its approved window.');
}
export async function event(c:Client,s:Store,id:string,version:number,actor:string,state:string){
  await c.query(`INSERT INTO visitor_events(institution_id,campus_id,pass_id,version,actor,action)
    VALUES($1,$2,$3,$4,$5,$6)`,[...keys(s),id,version,actor,state]);
}
export async function history(c:Client,s:Store,id:string){
  return (await c.query(`SELECT e.action,e.created_at,p.display_name AS actor FROM visitor_events e
    LEFT JOIN auth_profiles p ON p.institution_id=$1 AND p.id=e.actor
    WHERE e.institution_id=$1 AND e.campus_id=$2 AND e.pass_id=$3 ORDER BY e.version`,[...keys(s),id])).rows;
}
export async function incident(c:Client,s:Store,actor:string,p:{kind:string;location:string}){
  return (await c.query(`INSERT INTO campus_incidents(institution_id,campus_id,creator,kind,location)
    VALUES($1,$2,$3,$4,$5) RETURNING id`,[...keys(s),actor,p.kind,p.location])).rows[0].id;
}
export async function resolve(c:Client,s:Store,actor:string,id:string){
  const result=await c.query(`UPDATE campus_incidents SET resolved_by=$3,resolved_at=clock_timestamp()
    WHERE `+where+' AND id=$4 AND resolved_at IS NULL',[...keys(s),actor,id]);
  if(!result.rowCount)throw new SetupConflict('Incident unavailable or already resolved.');
}
export async function dashboard(c:Client,s:Store){
  const summary=(await c.query(`SELECT count(*) FILTER(WHERE state='Inside') AS inside,
    count(*) FILTER(WHERE state='Pending' AND expires>now()) AS pending,
    count(*) FILTER(WHERE state='Released') AS awaiting,
    count(*) FILTER(WHERE state='Collected' AND (exited_at AT TIME ZONE 'Asia/Kolkata')::date=
      (now() AT TIME ZONE 'Asia/Kolkata')::date) AS pickups FROM visitor_passes WHERE `+where+
    ` AND (state IN ('Inside','Released') OR (state='Pending' AND expires>now()) OR (state='Collected' AND exited_at>now()-interval '1 day'))`,keys(s))).rows[0];
  const incidents=(await c.query(`SELECT id,kind,location,created_at FROM campus_incidents WHERE `+where+
    ' AND resolved_at IS NULL ORDER BY created_at DESC',keys(s))).rows;
  return {summary,incidents};
}
export async function notify(c:Client,s:Store,mode:string,student?:string,recipient?:string){
  const emergency=mode==='Emergency';
  const roles=emergency||mode==='Released'?['SECURITY','PRINCIPAL','CAMPUS_ADMIN','SUPER_ADMIN']:
    mode==='Pending'?['PRINCIPAL','CAMPUS_ADMIN','SUPER_ADMIN']:[];
  return (await c.query(`INSERT INTO notifications(institution_id,campus_id,profile_id,account_id,notification_code,title,
    message_body,deep_link,payload_json,channels_json,status,priority)
    SELECT DISTINCT $1::uuid,$2::uuid,p.id,p.account_id,$3::text,$4::text,$5::text,'visitor.html',
      jsonb_build_object('notificationCode',$3::text,'deep_link','visitor.html'),'["PUSH","IN_APP"]'::jsonb,'PENDING',$6::text
    FROM auth_profiles p JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_primary AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active
    WHERE p.institution_id=$1 AND p.is_active AND (p.campus_id=$2 OR p.id=$7 OR
      (p.campus_id IS NULL AND r.role_code IN ('PRINCIPAL','SUPER_ADMIN','TEACHER')) OR
      EXISTS(SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id AND m.campus_id=$2 AND m.is_active))
    AND (p.id=$7 OR r.role_code=ANY($8::text[]) OR ($9::uuid IS NOT NULL AND r.role_code='TEACHER'
      AND p.account_id IN (`+teachers+`$9)))
    AND EXISTS(SELECT FROM notification_catalog WHERE notification_code=$3 AND is_active AND default_enabled)
    AND NOT EXISTS(SELECT FROM institution_notification_policies n WHERE institution_id=$1 AND notification_code=$3
      AND n.role_code IN ('*',r.role_code) AND n.is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM notification_role_policy_defaults n WHERE notification_code=$3
      AND n.role_code IN ('*',r.role_code) AND n.is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM user_notification_preferences WHERE account_id=a.id AND profile_id=p.id
      AND notification_code=$3 AND NOT is_enabled AND NOT notification_required($3,r.role_code,$1))`,
    [...keys(s),emergency?'CAMPUS_EMERGENCY':'GATE_UPDATE',emergency?'Campus emergency':'Gate activity',
      emergency?'Urgent campus incident. Open Campus Security for details.':'Gate status: '+mode+'. Open Campus Security.',
      emergency?'URGENT':'NORMAL',recipient,roles,student])).rowCount;
}

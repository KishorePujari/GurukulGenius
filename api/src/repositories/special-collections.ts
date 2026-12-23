import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import {SetupConflict} from './onboarding.js';
import {create} from './fees.js';
import type {Publication} from '../services/special-collections.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId,s.yearId];
export async function sections(c:Client,s:Scope){
  return (await c.query(`SELECT DISTINCT cs.id,k.course_name||' / '||cs.section_name AS name
    FROM campus_course_offerings o JOIN campus_course_sections cs ON cs.campus_course_offering_id=o.id
      AND cs.campus_id=$2 AND cs.is_active
    JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=$1 AND k.is_active
    WHERE o.institution_id=$1 AND o.campus_id=$2 AND o.academic_year_id=$3 AND o.is_active AND o.is_enabled ORDER BY name`,keys(s))).rows;
}
const eligible=`FROM student_academic_details d JOIN students st ON st.id=d.student_id AND st.institution_id=$1
  AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted
  WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.academic_year_id=$3 AND d.is_active AND d.is_current`;

export async function publish(c:Client,s:Scope,profile:string,p:Publication,notify:boolean){
  const id=await create(c,s,profile,p.title,p.deadline,[{name:p.category,amount:p.amount}]);
  await c.query('UPDATE fee_plans SET special=true WHERE institution_id=$1 AND campus_id=$2 AND id=$3',[s.institutionId,s.campusId,id]);
  const content=p.description+'\nEvent: '+p.event+' | INR '+(p.amount/100).toFixed(2)+
    ' per student. Optional. Parent consent and payment required by '+p.deadline+' (IST).';
  const circular=(await c.query(`INSERT INTO circulars(institution_id,campus_id,circular_code,title,content_text,
    circular_type,due_at,status,created_by,updated_by)
    VALUES($1,$2,'EVENT-'||gen_random_uuid(),$3,$4,'REGISTRATION',($5::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata',
      'PUBLISHED',$6,$6) RETURNING id`,[s.institutionId,s.campusId,p.title,content,p.deadline,profile])).rows[0].id;
  await c.query(`INSERT INTO fee_special_collections(institution_id,campus_id,year_id,plan_id,circular_id,capacity,
    sections,event_date,deadline) VALUES($1,$2,$3,$4,$5,$6,$7,$8,($9::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')`,
    [...keys(s),id,circular,p.capacity,p.sections,p.event,p.deadline]);
  const recipients=await c.query(`WITH eligible AS (SELECT DISTINCT st.id ${eligible}
    AND (cardinality($4::uuid[])=0 OR d.campus_course_section_id=ANY($4)))
    INSERT INTO circular_audience(circular_id,audience_type,profile_id,campus_id,is_active)
    SELECT DISTINCT $5::uuid,'PROFILE',ap.id,$2::uuid,true FROM eligible e
    JOIN student_parents sp ON sp.student_id=e.id
    JOIN auth_accounts a ON (sp.mobile_number=a.mobile OR sp.mobile_lookup=contact_index(a.mobile)) AND a.is_active AND NOT a.is_locked
    JOIN auth_profiles ap ON ap.account_id=a.id AND ap.institution_id=$1 AND ap.profile_type='PARENT' AND ap.is_active
      AND (ap.campus_id=$2 OR ap.campus_id IS NULL)
    JOIN auth_profile_roles pr ON pr.profile_id=ap.id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code='PARENT'`,[...keys(s),p.sections,circular]);
  if(!recipients.rowCount) throw new SetupConflict('No linked parent profiles in this audience.');
  if(notify) await c.query(`INSERT INTO notifications(institution_id,campus_id,profile_id,account_id,notification_code,title,
    message_body,deep_link,payload_json,channels_json,status,priority)
    SELECT $1,$2,p.id,p.account_id,'CIRCULAR_POSTED','New special collection',
      'Open Circulars to review an optional activity.','circulars_feed.html',
      '{"notificationCode":"CIRCULAR_POSTED","deep_link":"circulars_feed.html"}','["IN_APP","PUSH"]','PENDING','NORMAL'
    FROM circular_audience ca JOIN auth_profiles p ON p.id=ca.profile_id AND p.institution_id=$1
    WHERE ca.circular_id=$3 AND ca.campus_id=$2 AND ca.is_active
    AND EXISTS(SELECT FROM notification_catalog WHERE notification_code='CIRCULAR_POSTED' AND is_active AND default_enabled)
    AND NOT EXISTS(SELECT FROM institution_notification_policies WHERE institution_id=$1 AND notification_code='CIRCULAR_POSTED'
      AND role_code IN ('*','PARENT') AND is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM notification_role_policy_defaults WHERE notification_code='CIRCULAR_POSTED'
      AND role_code IN ('*','PARENT') AND is_active AND (policy_mode='MANDATORY_OFF' OR default_enabled_override=false))
    AND NOT EXISTS(SELECT FROM user_notification_preferences WHERE account_id=p.account_id AND profile_id=p.id
      AND notification_code='CIRCULAR_POSTED' AND NOT is_enabled AND NOT notification_required('CIRCULAR_POSTED','PARENT',$1))`,[s.institutionId,s.campusId,circular]);
  return {id,recipients:recipients.rowCount};
}

export async function list(c:Client,s:Scope,student?:string,id?:string,page=1){
  return (await c.query(`SELECT x.plan_id AS id,p.name,p.total AS amount,p.components,p.due::text AS deadline,
    x.event_date::text AS event,x.deadline<=clock_timestamp() AS closed,ci.content_text AS description,
    x.capacity,r.status,r.invoice_id AS invoice,r.mode AS "checkoutMode",r.started,
    (SELECT count(*)::int FROM fee_registration_status v WHERE v.institution_id=$1 AND v.campus_id=$2 AND v.plan_id=x.plan_id
      AND v.status IN ('Reserved','Confirmed','Review')) AS taken
    FROM fee_special_collections x JOIN fee_plans p ON p.id=x.plan_id AND p.institution_id=$1 AND p.campus_id=$2
    JOIN circulars ci ON ci.id=x.circular_id AND ci.institution_id=$1 AND ci.campus_id=$2 AND NOT ci.soft_deleted
    LEFT JOIN fee_registration_status r ON r.institution_id=$1 AND r.campus_id=$2 AND r.plan_id=x.plan_id AND r.student_id=$4
    WHERE x.institution_id=$1 AND x.campus_id=$2 AND x.year_id=$3 AND ($5::uuid IS NULL OR x.plan_id=$5)
    AND ci.status='PUBLISHED' AND ci.is_active
    AND ($4::uuid IS NULL OR EXISTS(SELECT 1 ${eligible} AND st.id=$4 AND
      (cardinality(x.sections)=0 OR d.campus_course_section_id=ANY(x.sections))))
    ORDER BY p.created_at DESC,p.id LIMIT 26 OFFSET $6`,[...keys(s),student,id,(page-1)*25])).rows;
}
export async function roster(c:Client,s:Scope,id:string,page:number){
  return (await c.query(`SELECT st.full_name AS name,st.admission_number AS admission,r.status,r.consent,r.responded_at AS date
    FROM fee_registration_status r JOIN students st ON st.id=r.student_id AND st.institution_id=$1
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.year_id=$3 AND r.plan_id=$4
    ORDER BY (r.status='Confirmed') DESC,st.full_name,st.id LIMIT 51 OFFSET $5`,[...keys(s),id,(page-1)*50])).rows;
}
export async function respond(c:Client,s:Scope,profile:string,id:string,student:string,consent:boolean,invoice?:string){
  await c.query(`INSERT INTO fee_registrations(institution_id,campus_id,year_id,plan_id,student_id,profile_id,consent,invoice_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(institution_id,campus_id,plan_id,student_id)
    DO UPDATE SET consent=$7,profile_id=$6,responded_at=clock_timestamp(),invoice_id=$8`,
    [...keys(s),id,student,profile,consent,invoice]);
}

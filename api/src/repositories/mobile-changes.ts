import {db} from '../db.js';
import {env} from '../config.js';
import type {Client} from './people-import.js';

export async function queueSnapshot(institution:string,c:Client=db){
  const {rows:[row]}=await c.query(`
    WITH events AS (
      SELECT 1 FROM mobile_change_events WHERE institution_id=$1
        AND created_at>now()-interval '1 day' LIMIT 10001
    ), deliveries AS (
      SELECT attempts FROM mobile_change_delivery WHERE institution_id=$1
        AND expires>now() LIMIT 10001
    )
    SELECT (SELECT count(*)::int FROM events) AS events,
      count(*) FILTER (WHERE attempts=0)::int AS waiting,
      count(*) FILTER (WHERE attempts BETWEEN 1 AND 4)::int AS retrying,
      count(*) FILTER (WHERE attempts>=5)::int AS final
    FROM deliveries`,[institution]);
  return {events:row.events,waiting:row.waiting,retrying:row.retrying,final:row.final,
    truncated:row.events>10000 || row.waiting+row.retrying+row.final>10000};
}

const region=`LEFT JOIN institution_routes rt ON rt.institution_id=i.id
 JOIN routing_servers srv ON srv.code=coalesce(rt.server_code,'LOCAL') AND srv.enabled AND srv.code=$1`;
const device=`JOIN auth_profiles p ON p.id=d.profile_id AND p.institution_id=d.institution_id
   AND p.account_id=d.account_id AND p.is_active
 JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
 JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active
 JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code=d.device_meta_json->>'changeRole'`;
const eligible=`i.is_active AND NOT i.fixture_data AND i.code<>$2
 AND upper(trim(i.code)) NOT IN ('GURU','DEMO_SCHOOL') AND lower(trim(i.name))<>'gurukul genius demo school'
 AND i.launch_state NOT IN ('SUSPENDED','ARCHIVED')
 AND d.is_active AND d.platform IN ('ANDROID','IOS')
 AND d.device_meta_json->'changeScopes' ? q.scope`;

// Delete and expand in one statement: a crash cannot lose events between the two queues.
export async function expand(server:string,c:Client=db,school?:string){
  return (await c.query(`WITH picked AS (
    SELECT e.id,e.institution_id FROM mobile_change_events e
    JOIN institutions i ON i.id=e.institution_id ${region}
    WHERE ($3::uuid IS NULL OR e.institution_id=$3)
    ORDER BY e.id LIMIT 100 FOR UPDATE OF e SKIP LOCKED
  ), events AS (
    DELETE FROM mobile_change_events e USING picked b
    WHERE e.id=b.id AND e.institution_id=b.institution_id RETURNING e.*
  ), queued AS (
    INSERT INTO mobile_change_delivery(institution_id,device_id,scope)
    SELECT DISTINCT q.institution_id,d.id,q.scope FROM events q
    JOIN institutions i ON i.id=q.institution_id
    JOIN notification_device_tokens d ON d.institution_id=q.institution_id
    ${device}
    WHERE ${eligible} AND q.created_at>now()-interval '1 day'
    AND (q.audience_role IS NULL OR q.audience_role=r.role_code)
    AND (q.audience_profile IS NULL OR q.audience_profile=p.id)
    AND (q.campus_id IS NULL OR p.campus_id=q.campus_id OR
      (p.campus_id IS NULL AND (NOT EXISTS(SELECT FROM auth_profile_campuses pc WHERE pc.profile_id=p.id AND pc.is_active)
        OR EXISTS(SELECT FROM auth_profile_campuses pc WHERE pc.profile_id=p.id AND pc.campus_id=q.campus_id AND pc.is_active))))
    AND (q.section_id IS NULL OR
      (r.role_code='TEACHER' AND EXISTS(
        SELECT FROM staff s JOIN staff_contacts sc ON sc.staff_id=s.id
        WHERE s.institution_id=q.institution_id AND s.is_active AND NOT s.soft_deleted
        AND (sc.mobile_primary=a.mobile OR sc.mobile_lookup=contact_index(a.mobile))
        AND (EXISTS(SELECT FROM staff_teaching_assignments x WHERE x.staff_id=s.id AND x.is_active AND x.campus_course_section_id=q.section_id)
          OR EXISTS(SELECT FROM class_section_staff_assignments x WHERE x.staff_id=s.id AND x.is_active
            AND x.institution_id=q.institution_id AND x.campus_course_section_id=q.section_id))))
      OR (r.role_code IN ('PARENT','STUDENT') AND EXISTS(
        SELECT FROM student_academic_details ad JOIN students st ON st.id=ad.student_id AND st.institution_id=ad.institution_id
        WHERE ad.institution_id=q.institution_id AND ad.campus_id=q.campus_id AND ad.campus_course_section_id=q.section_id
        AND ad.is_current AND ad.is_active AND st.is_active AND NOT st.soft_deleted AND
        ((r.role_code='STUDENT' AND (st.student_mobile=a.mobile OR st.import_mobile_lookup=contact_index(a.mobile))) OR
          (r.role_code='PARENT' AND EXISTS(SELECT FROM student_parents sp WHERE sp.student_id=st.id
            AND (sp.mobile_number=a.mobile OR sp.mobile_lookup=contact_index(a.mobile))))))))
    ORDER BY 1,2,3
    ON CONFLICT(institution_id,device_id,scope) DO UPDATE SET
      generation=excluded.generation,due=now(),expires=excluded.expires,attempts=0
  ) SELECT count(*)::int AS n FROM events`,[server,env.DEMO_INSTITUTION_CODE,school])).rows[0].n as number;
}

export type Delivery={institution:string;device:string;profile:string;token:string;scope:string;generation:string;attempts:number};
export async function claim(server:string,c:Client=db,school?:string):Promise<Delivery[]>{
  return (await c.query(`WITH batch AS (
    SELECT q.institution_id,q.device_id,q.scope,d.token,p.id AS profile FROM mobile_change_delivery q
    JOIN institutions i ON i.id=q.institution_id ${region}
    JOIN notification_device_tokens d ON d.institution_id=q.institution_id AND d.id=q.device_id
    ${device}
    WHERE ${eligible} AND ($3::uuid IS NULL OR q.institution_id=$3)
      AND q.attempts<5 AND q.due<=now() AND q.expires>now()
    ORDER BY q.due LIMIT 100 FOR UPDATE OF q SKIP LOCKED)
    UPDATE mobile_change_delivery q SET attempts=q.attempts+1,due=now()+interval '5 minutes'
    FROM batch b WHERE q.institution_id=b.institution_id AND q.device_id=b.device_id AND q.scope=b.scope
    RETURNING q.institution_id AS institution,q.device_id AS device,q.scope,q.attempts,q.generation,b.profile,b.token`,
    [server,env.DEMO_INSTITUTION_CODE,school])).rows;
}

export async function settle(rows:Delivery[],success:boolean[],c:Client=db){
  await c.query(`WITH results AS (
    SELECT * FROM unnest($1::uuid[],$2::uuid[],$3::int[],$4::boolean[]) b(school,generation,attempt,ok)
  ), sent AS (
    DELETE FROM mobile_change_delivery q USING results r WHERE r.ok AND q.institution_id=r.school
      AND q.generation=r.generation AND q.attempts=r.attempt)
    UPDATE mobile_change_delivery q SET due=now()+interval '30 seconds'*power(2,q.attempts-1)
    FROM results r WHERE NOT r.ok AND q.institution_id=r.school AND q.generation=r.generation AND q.attempts=r.attempt`,
    [rows.map(r=>r.institution),rows.map(r=>r.generation),rows.map(r=>r.attempts),success]);
}

export async function prune(){
  await db.query(`DELETE FROM mobile_change_delivery WHERE expires<=now()`);
  await db.query(`DELETE FROM mobile_change_events WHERE created_at<now()-interval '1 day'`);
}

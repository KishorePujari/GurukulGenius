import type {Client} from './people-import.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';
import {SetupConflict} from './onboarding.js';
import {teaching} from './homework.js';

export const enabled=(a:Actor)=>!a.disabledFeatures.has('CIRCULARS')&&!a.disabledFeatures.has('COMMUNICATION_CIRCULAR');
export const leadership=(a:Actor)=>a.isCompanyRole||['SUPER_ADMIN','CHAIRMAN_FOUNDER','CHAIRMAN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'].includes(a.roleCode);
export const institutionAdmin=(a:Actor)=>a.isCompanyRole||['SUPER_ADMIN','CHAIRMAN_FOUNDER','CHAIRMAN'].includes(a.roleCode);
export async function policy(c:Client,school:string){
  return (await c.query('SELECT teacher_approval,reminders FROM circular_policy WHERE institution_id=$1',[school])).rows[0]||
    {teacher_approval:true,reminders:false};
}
export async function editor(c:Client,school:string,a:Actor,campus?:string){
  const assigned=await teaching(c,school,a,[]);
  const campuses=campus?a.allowedCampusIds.filter(id=>id===campus):a.allowedCampusIds;
  const sections=(await c.query(`SELECT DISTINCT s.id,s.campus_id,k.id course_id,k.course_name,k.course_name||' / '||s.section_name AS name
    FROM campus_course_sections s JOIN campus_course_offerings o ON o.id=s.campus_course_offering_id AND o.campus_id=s.campus_id
    JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=o.institution_id
    WHERE o.institution_id=$1 AND s.campus_id=ANY($2) AND s.is_active AND o.is_active
    AND ($3::uuid[] IS NULL OR s.id=ANY($3)) ORDER BY name`,[school,campuses,assigned?.map(s=>s.sectionId)??null])).rows;
  const groups=(await c.query('SELECT * FROM circular_groups WHERE institution_id=$1 AND campus_id=ANY($2) AND profile_id=$3 ORDER BY name',
    [school,campuses,a.profileId])).rows;
  return {sections,groups,settings:await policy(c,school),admin:institutionAdmin(a),leader:leadership(a),teacher:!!assigned};
}
export async function directory(c:Client,school:string,a:Actor,campus:string,sections:string[],search:string){
  const allowed=await editor(c,school,a,campus);
  if(!a.allowedCampusIds.includes(campus)||sections.some(id=>!allowed.sections.some((s:{id:string})=>s.id===id)))return [];
  if(!sections.length&&allowed.teacher)return [];
  const sql=sections.length?`SELECT DISTINCT student_id AS id,full_name AS name FROM homework_roster
    WHERE institution_id=$1 AND campus_id=$2 AND section_id=ANY($3) AND full_name ILIKE $4 ORDER BY name LIMIT 200`:
    `SELECT id,display_name AS name FROM auth_profiles WHERE institution_id=$1 AND campus_id=$2 AND is_active
      AND display_name ILIKE $3 ORDER BY name LIMIT 200`;
  return (await c.query(sql,[school,campus,...sections.length?[sections]:[],'%'+search+'%'])).rows;
}
export async function validate(c:Client,school:string,a:Actor,campus:string,sections:string[],learners:string[],roles:string[],profiles:string[]){
  if(a.roleCode==='TEACHER'&&!sections.length)throw new SetupConflict('Choose an assigned section.');
  if(!sections.length&&!learners.length)return;
  if(!campus||!sections.length||profiles.length||!roles.length||roles.some(r=>!['PARENT','STUDENT'].includes(r)))
    throw new SetupConflict('Choose one campus and parents or students for class targeting.');
  const allowed=await editor(c,school,a,campus);
  if(sections.some(id=>!allowed.sections.some((s:{id:string})=>s.id===id)))throw new SetupConflict('Not authorized for selected section');
  if(learners.length&&(await c.query(`SELECT DISTINCT student_id FROM homework_roster WHERE institution_id=$1 AND campus_id=$2
     AND section_id=ANY($3) AND student_id=ANY($4)`,[school,campus,sections,learners])).rowCount!==learners.length)
    throw new SetupConflict('Not authorized for selected student');
}
export async function record(c:Client,school:string,id:string,a:Actor,ack=false,student=''){
  await c.query(`INSERT INTO circular_read_log(circular_id,profile_id) SELECT id,$3 FROM circulars
    WHERE institution_id=$1 AND id=$2 AND status='PUBLISHED' ON CONFLICT DO NOTHING`,[school,id,a.profileId]);
  if(a.roleCode!=='PARENT'||!student)return;
  await c.query(`INSERT INTO family_communication_receipts(institution_id,campus_id,module,record_id,student_id,profile_id,acknowledged_at)
    SELECT DISTINCT $1::uuid,s.campus_id,'circular',$2::uuid,t.student_id,$3::uuid,CASE WHEN $4 THEN now() END
    FROM circular_targets($1,$2) t JOIN students s ON s.institution_id=$1 AND s.id=t.student_id
    WHERE t.profile_id=$3 AND t.role_code='PARENT' AND t.student_id=$5
    ON CONFLICT(institution_id,module,record_id,student_id,profile_id)
    DO UPDATE SET acknowledged_at=excluded.acknowledged_at WHERE $4 AND family_communication_receipts.acknowledged_at IS NULL`,
    [school,id,a.profileId,ack,student]);
}
export async function shared(c:Client,school:string,id:string,a:Actor,student:string){
  if(a.roleCode!=='PARENT'||!student)return null;
  return (await c.query(`SELECT v.* FROM circular_targets($1,$2) t JOIN circular_responses v
    ON v.circular_id=$2 AND v.profile_id=t.profile_id AND v.student_id=t.student_id
    WHERE t.student_id=$3 AND t.role_code='PARENT' ORDER BY v.submitted_at LIMIT 1`,[school,id,student])).rows[0];
}
export async function report(c:Client,school:string,id:string){
  const rows=(await c.query(`SELECT label,section_name,read_at,acked_at,responded_at,done,guardian_log
    FROM circular_progress($1,$2) ORDER BY section_name,label,unit_id`,[school,id])).rows;
  const results=(await c.query(`SELECT o.option_label AS label,
    CASE WHEN c.private_poll THEN (SELECT count(*) FROM circular_ballots b WHERE b.institution_id=$1 AND b.circular_id=$2 AND o.id=ANY(b.choices))
    ELSE (SELECT count(*) FROM circular_responses v WHERE v.circular_id=$2 AND (v.selected_option_id=o.id OR
      EXISTS(SELECT FROM circular_multi_select_responses m WHERE m.circular_response_id=v.id AND m.option_id=o.id))) END::int AS votes
    FROM circular_response_options o JOIN circulars c ON c.id=o.circular_id WHERE c.institution_id=$1 AND c.id=$2 AND o.is_active ORDER BY o.sort_order`,[school,id])).rows;
  const history=(await c.query(`SELECT action,created_at,meta_json->>'previousTitle' AS title,meta_json->>'previousMessage' AS message
    FROM circular_audit_logs WHERE institution_id=$1 AND circular_id=$2 AND action IN ('UPDATE','PUBLISH','WITHDRAW','APPROVAL_REQUEST','APPROVE')
    ORDER BY created_at DESC LIMIT 40`,[school,id])).rows;
  return {rows,results,history};
}
export async function release(c:Client,school:string,id:string,actor:string){
  await c.query(`UPDATE circulars SET status='PUBLISHED',published_on=now(),send_at=NULL,awaiting_approval=false,
    reminder_at=CASE WHEN due_at>now()+interval '3 hours' AND (requires_acknowledgement OR requires_response)
      AND EXISTS(SELECT FROM circular_policy WHERE institution_id=$1 AND reminders) THEN due_at-interval '3 hours' END,
    updated_at=now() WHERE institution_id=$1 AND id=$2`,[school,id]);
  await c.query(`INSERT INTO circular_dispatch(institution_id,campus_id,circular_id,actor)
    SELECT institution_id,campus_id,id,$3 FROM circulars WHERE institution_id=$1 AND id=$2 ON CONFLICT DO NOTHING`,[school,id,actor]);
}
export async function targets(c:Client,school:string,id:string,pending:boolean,limit?:string[]){
  return (await c.query(`SELECT DISTINCT ON(t.account_id) t.profile_id AS id FROM circular_targets($1,$2) t
    WHERE ($3::uuid[] IS NULL OR t.profile_id=ANY($3)) AND (NOT $4 OR EXISTS(
      SELECT FROM circular_progress($1,$2) u WHERE u.unit_id=t.unit_id AND NOT u.done
      AND NOT EXISTS(SELECT FROM circular_responses v WHERE v.circular_id=$2 AND v.profile_id=t.profile_id AND v.student_id=t.student_id)))
    ORDER BY t.account_id,t.profile_id`,[school,id,limit??null,pending])).rows.map((x:{id:string})=>x.id);
}

import type {Client} from './people-import.js';
import type {TenantAccessProfile as Actor} from '../services/tenant-access-service.js';
import {SetupConflict} from './onboarding.js';
import {resolveOwnStaffId} from '../services/hr-staff-service.js';

export const leadership=(a:Actor)=>a.isCompanyRole||['SUPER_ADMIN','CHAIRMAN_FOUNDER','CHAIRMAN','PRINCIPAL'].includes(a.roleCode);
export const settingsAdmin=(a:Actor)=>leadership(a)&&a.roleCode!=='PRINCIPAL';
export const defaults={mode:'CLASSROOM',completion:'TEACHER',reminders:false,approval:false,minutes:90,workingDays:true};
export async function settings(c:Client,id:string):Promise<typeof defaults>{
  return {...defaults,...(await c.query('SELECT settings FROM homework_settings WHERE institution_id=$1',[id])).rows[0]?.settings};
}
export async function audit(c:Client,id:string,a:Actor,event:string,data:object){
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,$4,'SUCCESS','HOMEWORK',$5,now())`,[id,a.accountId,a.profileId,event,JSON.stringify(data)]);
}
export async function configure(c:Client,id:string,a:Actor,value:typeof defaults){
  await c.query(`INSERT INTO homework_settings(institution_id,settings,updated_by) VALUES($1,$2,$3)
    ON CONFLICT(institution_id) DO UPDATE SET settings=$2,updated_by=$3,updated_at=now()`,[id,value,a.profileId]);
  await audit(c,id,a,'HOMEWORK_SETTINGS',value);
}
export async function teaching(c:Client,id:string,a:Actor,periods:{sectionId:string;subjectId:string}[]){
  if(a.roleCode!=='TEACHER')return null;
  const teacher=await resolveOwnStaffId({access:a,institutionId:id});
  const rows=teacher?(await c.query(`SELECT campus_course_section_id AS "sectionId",institution_subject_id AS "subjectId"
    FROM class_section_staff_assignments WHERE institution_id=$1 AND staff_id=$2 AND is_active
    AND current_date BETWEEN coalesce(valid_from,current_date) AND coalesce(valid_to,current_date)
    UNION SELECT campus_course_section_id,institution_subject_id FROM staff_teaching_assignments
    WHERE staff_id=$2 AND is_active AND current_date BETWEEN coalesce(valid_from,current_date) AND coalesce(valid_to,current_date)`,[id,teacher])).rows:[];
  return [...rows,...periods] as {sectionId:string;subjectId:string|null}[];
}
export async function editor(c:Client,id:string,a:Actor,section:string,date:string,exclude?:string){
  const params=[id,section,a.allowedCampusIds];
  const scope=(await c.query(`SELECT o.campus_id,sch.published FROM campus_course_sections cs JOIN campus_course_offerings o
    ON o.id=cs.campus_course_offering_id AND cs.campus_id=o.campus_id
    LEFT JOIN academic_schedules sch ON sch.institution_id=o.institution_id AND sch.campus_id=o.campus_id AND sch.academic_year_id=o.academic_year_id
    WHERE o.institution_id=$1 AND cs.id=$2 AND cs.is_active AND o.is_active AND o.campus_id=ANY($3::uuid[])`,params)).rows[0];
  if(!scope)throw new SetupConflict('Not allowed to access this section.');
  const students=(await c.query(`SELECT student_id AS id,full_name AS name FROM homework_roster
    WHERE institution_id=$1 AND section_id=$2 AND campus_id=ANY($3::uuid[]) ORDER BY full_name,student_id`,params)).rows;
  const groups=(await c.query(`SELECT name,students FROM homework_groups WHERE institution_id=$1 AND section_id=$2
    AND campus_id=ANY($3::uuid[]) AND profile_id=$4 ORDER BY name`,[...params,a.profileId])).rows;
  const load=(await c.query(`SELECT coalesce(max(total),0)::int AS minutes FROM (
    SELECT sum(h.estimated_time_minutes) total FROM homework h JOIN homework_audience ar ON ar.institution_id=h.institution_id AND ar.homework_id=h.id
    WHERE h.institution_id=$1 AND h.section_id=$2 AND h.campus_id=ANY($3::uuid[]) AND h.status='PUBLISHED'
    AND (h.due_at AT TIME ZONE 'Asia/Kolkata')::date=$4 AND h.id IS DISTINCT FROM $5::uuid GROUP BY ar.student_id) x`,[...params,date,exclude])).rows[0];
  return {students,groups,minutes:load.minutes,plan:scope.published};
}
export async function checkAudience(c:Client,id:string,campus:string,section:string,students:string[],profile:string,name?:string){
  const count=await c.query(`SELECT DISTINCT student_id FROM homework_roster WHERE institution_id=$1 AND campus_id=$2 AND section_id=$3
    AND student_id=ANY($4::uuid[])`,[id,campus,section,students]);
  if(!students.length||count.rowCount!==students.length)throw new SetupConflict('Check the selected students and their section.');
  if(name)await c.query(`INSERT INTO homework_groups(institution_id,campus_id,section_id,profile_id,name,students)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(institution_id,campus_id,section_id,profile_id,name) DO UPDATE SET students=$6`,
    [id,campus,section,profile,name,students]);
}
export async function history(c:Client,id:string,hw:string,profile:string){
  await c.query(`INSERT INTO homework_revisions(institution_id,campus_id,homework_id,revision,previous,changed_by)
    SELECT institution_id,campus_id,id,revision,to_jsonb(h),$3 FROM homework h WHERE institution_id=$1 AND id=$2`,[id,hw,profile]);
}
export async function details(c:Client,id:string,hw:string,wards:string[]|null,manage:boolean){
  const roster=(await c.query(`SELECT student_id AS id,full_name AS name FROM homework_audience
    WHERE institution_id=$1 AND homework_id=$2 AND ($3::uuid[] IS NULL OR student_id=ANY($3)) ORDER BY full_name,student_id`,[id,hw,wards])).rows;
  const changes=manage?(await c.query(`SELECT revision,changed_at,previous->>'title' AS title,previous->>'description' AS description,
    previous->>'due_at' AS due FROM homework_revisions WHERE institution_id=$1 AND homework_id=$2 ORDER BY revision DESC LIMIT 50`,[id,hw])).rows:[];
  return {roster,changes};
}
export async function closePublished(c:Client,id:string,a:Actor,campus:string,work:string,revision:number){
  const current=await c.query(`SELECT revision FROM homework WHERE institution_id=$1 AND campus_id=$2
    AND id=$3 AND is_active AND status='PUBLISHED' AND ($4::boolean OR assigned_by_profile_id=$5)
    FOR UPDATE`,[id,campus,work,a.roleCode!=='TEACHER',a.profileId]);
  if(!current.rowCount)throw new SetupConflict('Not allowed to close this homework.');
  if(current.rows[0].revision!==revision)throw new SetupConflict('Homework changed. Refresh before closing.');
  await history(c,id,work,a.profileId);
  await c.query(`UPDATE homework SET status='CLOSED',revision=revision+1,updated_at=now()
    WHERE institution_id=$1 AND campus_id=$2 AND id=$3`,[id,campus,work]);
  await reminders(c,id,work,false);
  await audit(c,id,a,'HOMEWORK_CLOSE',{homeworkId:work,revision:revision+1});
}
export async function reminders(c:Client,id:string,hw:string,on:boolean){
  await c.query(`UPDATE homework_reminders SET is_active=false,status='CANCELLED' WHERE homework_id=$1 AND channel_code='MVP24'
    AND is_active AND status='PENDING' AND EXISTS(SELECT FROM homework WHERE id=$1 AND institution_id=$2)`,[hw,id]);
  if(on)await c.query(`INSERT INTO homework_reminders(homework_id,reminder_type,scheduled_at,channel_code)
    SELECT h.id,t.kind,h.due_at+t.delta,'MVP24' FROM homework h CROSS JOIN
    (VALUES ('BEFORE',interval '-3 hours'),('AFTER',interval '1 day')) t(kind,delta)
    WHERE h.id=$1 AND h.institution_id=$2 AND h.status='PUBLISHED' AND h.submission_mode<>'PRACTICE'
      AND h.due_at>now() AND h.due_at+t.delta>now()
    ON CONFLICT DO NOTHING`,[hw,id]);
}
export async function recipients(c:Client,id:string,hw:string,pending:boolean){
  return (await c.query(`SELECT DISTINCT p.id FROM homework_audience r
    JOIN students s ON s.institution_id=r.institution_id AND s.id=r.student_id
    CROSS JOIN LATERAL (
      SELECT 'STUDENT' AS kind,s.student_mobile AS mobile,s.import_mobile_lookup AS lookup
      UNION ALL SELECT 'PARENT',sp.mobile_number,sp.mobile_lookup FROM student_parents sp WHERE sp.student_id=s.id
    ) contact JOIN auth_accounts a ON (a.mobile=nullif(contact.mobile,'') OR contact_index(a.mobile)=contact.lookup)
    JOIN auth_profiles p ON p.account_id=a.id AND p.institution_id=r.institution_id AND p.profile_type=contact.kind
    JOIN auth_profile_roles pr ON pr.profile_id=p.id AND pr.is_active JOIN roles role ON role.id=pr.role_id AND role.is_active AND role.role_code=contact.kind
    WHERE r.institution_id=$1 AND r.homework_id=$2 AND p.is_active AND a.is_active AND NOT a.is_locked
    AND (p.campus_id IS NULL OR p.campus_id=r.campus_id)
    AND (NOT $3 OR NOT EXISTS(SELECT FROM homework_submissions sub WHERE sub.homework_id=$2 AND sub.student_id=s.id AND sub.is_active
      AND sub.status<>'REJECTED' AND NOT EXISTS(SELECT FROM homework_submissions latest WHERE latest.homework_id=$2 AND latest.student_id=s.id AND latest.is_active AND latest.attempt_number>sub.attempt_number)))`,[id,hw,pending])).rows.map((r:{id:string})=>String(r.id));
}
export async function owner(c:Client,id:string,hw:string){
  return (await c.query(`SELECT h.assigned_by_account_id AS account,h.assigned_by_profile_id AS profile,
    h.campus_id AS campus,h.section_id AS section,h.due_at AS due,r.role_code AS role
    FROM homework h JOIN auth_profile_roles pr ON pr.profile_id=h.assigned_by_profile_id AND pr.is_active
    JOIN roles r ON r.id=pr.role_id AND r.is_active WHERE h.institution_id=$1 AND h.id=$2 ORDER BY pr.is_primary DESC LIMIT 1`,[id,hw])).rows[0];
}
export async function job(c:Client){
  return (await c.query(`WITH jobs AS (
    SELECT institution_id,id,publish_at AS due FROM homework WHERE is_active AND status='DRAFT' AND NOT pending_approval AND publish_at<=now()
    UNION ALL SELECT h.institution_id,h.id,r.scheduled_at FROM homework_reminders r JOIN homework h ON h.id=r.homework_id
      WHERE h.status='PUBLISHED' AND r.channel_code='MVP24' AND r.is_active AND r.status='PENDING' AND r.scheduled_at<=now())
    SELECT h.*,h.due_at<=now() AS overdue FROM jobs j JOIN homework h USING(institution_id,id)
    ORDER BY j.due LIMIT 1 FOR UPDATE OF h SKIP LOCKED`)).rows[0];
}
export async function release(c:Client,j:Record<string,any>,publish:boolean){
  await history(c,j.institution_id,j.id,j.assigned_by_profile_id);
  await c.query(`UPDATE homework SET status=$3,publish_at=null,assigned_at=now(),updated_at=now(),revision=revision+1
    WHERE institution_id=$1 AND id=$2`,[j.institution_id,j.id,publish?'PUBLISHED':'DRAFT']);
}
export async function takeReminder(c:Client,id:string,hw:string){
  return (await c.query(`UPDATE homework_reminders SET status='SENT',updated_at=now()
    WHERE id=(SELECT r.id FROM homework_reminders r JOIN homework h ON h.id=r.homework_id
      WHERE h.institution_id=$1 AND h.id=$2 AND r.channel_code='MVP24' AND r.status='PENDING'
      AND r.is_active AND r.scheduled_at<=now() ORDER BY r.scheduled_at LIMIT 1) RETURNING reminder_type`,[id,hw])).rows[0]?.reminder_type;
}
export async function attempt(c:Client,id:string,work:string,student:string){
  return (await c.query(`SELECT hs.*,hs.updated_at::text AS attempt_version FROM homework_audience r JOIN homework_submissions hs
    ON r.homework_id=hs.homework_id AND r.student_id=hs.student_id
    WHERE r.institution_id=$1 AND r.homework_id=$2 AND r.student_id=$3 AND hs.is_active
    ORDER BY hs.attempt_number DESC LIMIT 1`,[id,work,student])).rows[0];
}
export async function submit(c:Client,id:string,work:string,student:string,profile:string,number:number,answer:string,
  classroom:boolean,file?:{url:string;name:string;type:string;size:number}){
  return (await c.query(`INSERT INTO homework_submissions(homework_id,student_id,submitted_by,attempt_number,text_answer,
    classroom,submission_type,status,is_late,submission_file_url,submission_file_name,submission_mime_type,submission_file_size_bytes)
    SELECT id,$3,$4,$5,$6,$7,$8,$9,due_at IS NOT NULL AND now()>due_at,$10,$11,$12,$13 FROM homework WHERE institution_id=$1 AND id=$2 RETURNING id`,
    [id,work,student,profile,number,answer||null,classroom,file?(answer?'BOTH':'FILE'):'TEXT',number>1?'RESUBMITTED':'SUBMITTED',
      file?.url,file?.name,file?.type,file?.size])).rows[0].id;
}
export async function evaluate(c:Client,id:string,work:string,submission:string,a:Actor,outcome:string,marks:number|null,feedback:string){
  await c.query(`WITH changed AS (UPDATE homework_submissions SET status=$4,updated_at=now() WHERE id=$3 AND homework_id=$2
    AND EXISTS(SELECT FROM homework WHERE institution_id=$1 AND id=$2) RETURNING id)
    INSERT INTO homework_evaluations(submission_id,evaluated_by_account_id,outcome,marks_obtained,feedback_text)
    SELECT id,$5,$6,$7,$8 FROM changed`,[id,work,submission,['Incomplete','Resubmit'].includes(outcome)?'REJECTED':'EVALUATED',
      a.accountId,outcome,marks,feedback]);
}
export async function lock(c:Client,id:string,work:string,student:string,campus:string){
  return (await c.query(`SELECT h.* FROM homework h JOIN homework_audience r ON r.homework_id=h.id AND r.institution_id=h.institution_id
    WHERE h.institution_id=$1 AND h.id=$2 AND r.student_id=$3 AND h.campus_id=$4 AND h.status IN ('PUBLISHED','CLOSED') FOR UPDATE OF h`,
    [id,work,student,campus])).rows[0];
}
export async function finalize(c:Client,id:string,work:string,mode:string,students:string[]|null,when:string|null,approval:boolean,edit:boolean){
  return (await c.query(`UPDATE homework SET submission_mode=$3,recipients=$4,publish_at=$5,pending_approval=$6,
    revision=revision+$7 WHERE institution_id=$1 AND id=$2 RETURNING revision`,[id,work,mode,students,when,approval,edit?1:0])).rows[0].revision;
}
export async function shareAttachments(c:Client,school:string,source:string,target:string,campus:string,actor:string){
  // Every copy gets a separate authorized path, never a second blob.
  const files=await c.query(`SELECT a.*,l.digest FROM homework_attachments a JOIN homework h ON h.id=a.homework_id
    LEFT JOIN storage_links l ON l.institution_id=h.institution_id AND l.path=a.file_url
    WHERE h.institution_id=$1 AND h.campus_id=$2 AND h.id=$3 AND a.is_active`,[school,campus,source]);
  for(const file of files.rows){
    const url=file.file_url;
    if(!file.digest&&!/^https:\/\//i.test(url||''))throw new SetupConflict('Reattach legacy files before copying to other sections.');
    const path=file.digest?url.replace(source,target):url;
    if(file.digest){
      if(path===url)throw new SetupConflict('Cannot copy this file.');
      await c.query(`INSERT INTO storage_links(institution_id,campus_id,path,digest,kind,original_bytes,created_by)
        SELECT institution_id,$2,$4,digest,kind,original_bytes,$5 FROM storage_links WHERE institution_id=$1 AND path=$3`,
        [school,campus,url,path,actor]);
    }
    await c.query(`INSERT INTO homework_attachments(homework_id,file_key,file_name,mime_type,file_size_bytes,storage_provider,file_url,file_type)
      SELECT id,$3,$4,$5,$6,$7,$3,$8 FROM homework WHERE institution_id=$1 AND id=$2`,
      [school,target,path,file.file_name,file.mime_type,file.file_size_bytes,file.storage_provider,file.file_type]);
  }
}

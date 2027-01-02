import {createHash} from 'node:crypto';
import {receiptJoin} from './notice-receipts.js';
import type {Client} from './people-import.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';
import {noticeVisibility} from './private-files.js';

export type OfflineRow={id:string;title:string;body:string;date:string;until:string|null;
  filePaths?:string[];fileVersion?:string;hasAttachments?:boolean;undated?:boolean};

export type YearWindow={id:string;start:string;end:string};
export async function currentWindow(c:Client,school:string,today:string):Promise<YearWindow|undefined>{
  const years=await c.query(`SELECT id,start_date::text AS start,end_date::text AS end
    FROM institution_academic_years WHERE institution_id=$1 AND is_active AND is_current
    AND $2::date BETWEEN start_date AND end_date AND end_date-start_date BETWEEN 0 AND 400 LIMIT 2`,[school,today]);
  return years.rowCount===1?years.rows[0]:undefined;
}

export async function auditSchoolDownload(c:Client,a:TenantAccessProfile,groups:number){
  await c.query(`INSERT INTO audit_logs
    (tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES ($1,$2,$3,'OFFLINE_SCHOOL_DOWNLOAD','SUCCESS','SYNC', $4::jsonb,now())`,
    [a.tenantId,a.accountId,a.profileId,JSON.stringify({groups})]);
}

export async function familyRegister(c:Client,school:string,campus:string,student:string,today:string,year?:YearWindow):Promise<OfflineRow[]>{
  const args=[school,campus,student,today,year?.start??null];
  const child=await c.query(`SELECT s.full_name,coalesce(k.course_name||' / '||cs.section_name,'') AS section
    FROM students s
    LEFT JOIN student_academic_details d ON d.student_id=s.id AND d.institution_id=$1 AND d.campus_id=$2
      AND d.is_active AND d.is_current
    LEFT JOIN campus_course_sections cs ON cs.id=d.campus_course_section_id AND cs.campus_id=$2 AND cs.is_active
    LEFT JOIN campus_course_offerings o ON o.id=cs.campus_course_offering_id AND o.institution_id=$1 AND o.campus_id=$2
    LEFT JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=$1
    WHERE s.institution_id=$1 AND s.campus_id=$2 AND s.id=$3 AND s.is_active AND NOT s.soft_deleted
    ORDER BY d.id LIMIT 1`,args.slice(0,3));
  if(!child.rowCount)return [];
  const days=await c.query(`SELECT s.attendance_date::text AS day,
    string_agg('Period '||s.period_no||': '||replace(e.status,'_',' '), E'\\n' ORDER BY s.period_no,s.id) AS marks
    FROM attendance_entries e JOIN attendance_sessions s ON s.id=e.session_id AND s.institution_id=$1
    WHERE e.institution_id=$1 AND e.student_id=$3 AND e.is_active AND s.campus_id=$2
      AND s.is_active AND s.status IN ('SUBMITTED','LOCKED') AND s.attendance_date BETWEEN coalesce($5::date,$4::date-30) AND $4::date
    GROUP BY s.attendance_date ORDER BY s.attendance_date DESC`,args);
  return [{id:'student',title:child.rows[0].full_name,body:child.rows[0].section,date:today,until:null,...(year?{rangeStart:year.start}:{})},
    ...days.rows.map((r:{day:string;marks:string})=>({id:r.day,title:r.day,body:r.marks,date:r.day,until:null}))];
}

export async function publishedEvents(c:Client,school:string,campus:string,today:string,student?:string,year?:YearWindow):Promise<OfflineRow[]>{
  const events=await c.query(`SELECT event->>'title' AS title,coalesce(event->>'category',event->>'kind')||
    coalesce(' until '||(event->>'cutoff'),'') AS kind,
    event->>'from' AS day,event->>'to' AS last,event->>'id' AS id
    FROM academic_schedules s JOIN institution_academic_years y
      ON y.id=s.academic_year_id AND y.institution_id=$1 AND y.is_active AND y.is_current
    CROSS JOIN LATERAL jsonb_array_elements(s.published->'events') event
    WHERE s.institution_id=$1 AND s.campus_id=$2 AND s.published IS NOT NULL
      AND (event->>'to')::date >= coalesce($5::date,$3::date) AND (event->>'from')::date <= coalesce($6::date,$3::date+90)
      AND ($4::uuid IS NULL OR NOT (event ? 'sections') OR EXISTS(
        SELECT FROM student_academic_details a WHERE a.institution_id=$1 AND a.campus_id=$2
        AND a.academic_year_id=s.academic_year_id AND a.student_id=$4 AND a.is_current AND a.is_active
        AND (event->'sections') ? a.campus_course_section_id::text))
    ORDER BY day,id LIMIT $7`,[school,campus,today,student??null,year?.start??null,year?.end??null,year?1000:40]);
  return events.rows.map((r:{id:string;title:string;day:string;last:string;kind:string})=>({id:r.id,title:r.title,body:r.kind+': '+r.day+(r.last===r.day?'':' to '+r.last),
    date:r.day,...(year?{through:r.last}:{}),until:year?null:new Date(Date.parse(r.last+'T00:00:00+05:30')+86400000).toISOString()}));
}

export async function dutyCount(c:Client,a:TenantAccessProfile,campus:string){
  const args=[a.tenantId,campus];
  if(a.roleCode==='SECURITY')
    return (await c.query(`SELECT count(*)::int AS total FROM visitor_passes
      WHERE institution_id=$1 AND campus_id=$2 AND state='Inside'`,args)).rows[0].total;
  if(a.roleCode==='TECHNICIAN')
    return (await c.query(`SELECT count(*)::int AS total FROM facility_orders
      WHERE institution_id=$1 AND campus_id=$2 AND technician=$3 AND state IN ('Assigned','In progress')`,
      [...args,a.profileId])).rows[0].total;
  if(a.roleCode==='STORE_MANAGER')
    return (await c.query(`SELECT count(*)::int AS total FROM store_products
      WHERE institution_id=$1 AND campus_id=$2 AND stock<=0`,args)).rows[0].total;
  throw Error('Unsupported duty summary');
}

export async function assignmentsForDuty(c:Client,a:TenantAccessProfile,campus:string){
  const args=[a.tenantId,campus,a.profileId];
  if(['DRIVER','ATTENDANT'].includes(a.roleCode))
    return (await c.query(`SELECT id,name FROM transport_routes WHERE institution_id=$1 AND campus_id=$2
      AND active AND $3 IN (driver,attendant) ORDER BY name,id LIMIT 20`,args)).rows;
  if(a.roleCode==='HOSTEL_WARDEN')
    return (await c.query(`SELECT id,name FROM hostel_buildings WHERE institution_id=$1 AND campus_id=$2
      AND warden=$3 ORDER BY name,id LIMIT 20`,args)).rows;
  return [];
}

// Even managers only receive published notices addressed to their active role.
export async function notices(c:Client,a:TenantAccessProfile,studentId?:string,year?:YearWindow):Promise<OfflineRow[]>{
  const params:unknown[]=[a.tenantId,a.campusId];
  const visible=noticeVisibility({...a,permissions:['noticeboard.view'],roleCodes:[a.roleCode]},params,studentId);
  const join=receiptJoin('r',params,a,studentId);
  return (await c.query(`SELECT c.id,c.title,coalesce(c.content_text,'') AS body,
    c.pinned,c.notice_revision AS "noticeVersion",c.requires_acknowledgement AS "requiresAcknowledgement",
    c.priority_level AS "priorityLevel",c.campus_id AS "campusId",
    r.read_at AS "readAt",r.acknowledged_at AS "acknowledgedAt",
    files.total>0 AS "hasAttachments",files.paths AS "filePaths",files.version AS "fileVersion",
    coalesce(c.published_on,c.created_at) AS date,c.due_at AS until FROM circulars c
    CROSS JOIN LATERAL (SELECT count(*) AS total,
      CASE WHEN count(*)<=8 THEN array_agg(t.file_url ORDER BY t.created_at,t.id) END AS paths,max(t.id::text) AS version
      FROM circular_attachments t WHERE t.circular_id=c.id) files
    ${join}
    WHERE c.institution_id=$1 AND c.is_active AND NOT c.soft_deleted AND c.circular_code LIKE 'NTC-%'
    AND (c.campus_id IS NULL OR c.campus_id=$2::uuid) AND ${visible}
    ORDER BY c.pinned DESC,(c.priority_level='URGENT') DESC,coalesce(c.published_on,c.created_at) DESC,c.id LIMIT ${year?300:15}`,params)).rows;
}

export async function teacherHomework(c:Client,school:string,campus:string,sections:string[],year?:YearWindow,actor?:TenantAccessProfile):Promise<OfflineRow[]>{
  if(!sections.length)return [];
  const owner=actor?.roleCode==='TEACHER'&&actor.tenantId===school&&actor.permissions.includes('homework.manage')&&
    actor.allowedCampusIds.includes(campus)&&(!actor.campusId||actor.campusId===campus)?actor.profileId:null;
  const rows:Array<OfflineRow & {workRevision:number;mode:string;editor?:object;review?:object}>=(await c.query(`SELECT h.id,left(h.title,200) AS title,
    h.revision AS "workRevision",h.campus_id AS "workCampus",h.allow_resubmission AS "allowRetry",
    k.course_name AS "courseName",s.section_name AS "sectionName",t.subject_name AS "subjectName",
    CASE WHEN h.assigned_by_profile_id=$8 AND length(coalesce(h.description,''))<=2000 THEN
      json_build_object('profileId',$8::uuid,'courseId',h.course_id,'sectionId',h.section_id,
        'subjectId',h.subject_id,'academicYearId',o.academic_year_id,'description',h.description,
        'contentLanguageCode',h.content_language_code,'secondaryLanguageCode',h.secondary_language_code,
        'assignmentType',h.assignment_type,'difficultyLevel',h.difficulty_level,'estimatedTimeMinutes',h.estimated_time_minutes,
        'maxMarks',h.max_marks,'recipients',h.recipients) END AS editor,
    left(concat_ws(' / ',k.course_name,s.section_name,t.subject_name),300)||E'\\n'||left(coalesce(h.description,''),3500) AS body,
    COALESCE(h.due_at,h.assigned_at) AS date,h.due_at IS NULL AS undated,h.submission_mode AS mode,NULL AS until,
    files.total>0 AS "hasAttachments",files.paths AS "filePaths",files.version AS "fileVersion"
    FROM homework h
    CROSS JOIN LATERAL (SELECT count(*) AS total,
      CASE WHEN count(*)<=8 THEN array_agg(t.file_url ORDER BY t.id) END AS paths,max(t.updated_at::text) AS version
      FROM homework_attachments t WHERE t.homework_id=h.id AND t.is_active) files
    JOIN campus_course_sections s ON s.id=h.section_id AND s.campus_id=$2 AND s.is_active
    JOIN campus_course_offerings o ON o.id=s.campus_course_offering_id AND o.institution_id=$1
      AND o.campus_id=$2 AND o.course_id=h.course_id
      AND (h.academic_year_id IS NULL OR o.academic_year_id=h.academic_year_id)
    JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=$1
    LEFT JOIN institution_subjects t ON t.id=h.subject_id AND t.institution_id=$1
    WHERE h.institution_id=$1 AND h.campus_id=$2 AND h.section_id=ANY($3::uuid[])
      AND h.is_active AND h.status='PUBLISHED'
      AND (CASE WHEN $4::uuid IS NULL THEN (h.due_at BETWEEN now()-interval '1 day' AND now()+interval '7 days' OR (h.due_at IS NULL AND h.assigned_at>=now()-interval '7 days'))
      ELSE (h.academic_year_id IS NULL OR h.academic_year_id=$4)
        AND h.assigned_at >= $5::date AND h.assigned_at < $6::date+1 END)
    ORDER BY CASE WHEN $4::uuid IS NOT NULL THEN h.assigned_at END DESC,COALESCE(h.due_at,h.assigned_at),h.id LIMIT $7`,[school,campus,sections,year?.id??null,year?.start??null,year?.end??null,year?1000:20,owner])).rows;
  const recent=rows.filter(r=>r.editor&&r.mode!=='PRACTICE').slice(0,5);
  if(!owner||!recent.length)return rows;
  // Keep complete rosters only. Never interpret a truncated attempt list as missing work.
  const attempts=await c.query(`SELECT a.homework_id,a.student_id,a.full_name,hs.id AS submission_id,
      hs.updated_at::text AS attempt_version,hs.status,hs.attempt_number,hs.text_answer,hs.submitted_at,
      hs.is_late,hs.submission_file_name,hs.submission_file_url,ev.outcome,ev.marks_obtained,ev.feedback_text
    FROM homework_audience a JOIN homework h ON h.id=a.homework_id AND h.institution_id=a.institution_id
    LEFT JOIN LATERAL (SELECT * FROM homework_submissions s WHERE s.homework_id=h.id
      AND s.student_id=a.student_id AND s.is_active ORDER BY s.attempt_number DESC LIMIT 1) hs ON TRUE
    LEFT JOIN LATERAL (SELECT outcome,marks_obtained,feedback_text FROM homework_evaluations e
      WHERE e.submission_id=hs.id AND e.is_active ORDER BY evaluated_at DESC LIMIT 1) ev ON TRUE
    WHERE a.institution_id=$1 AND a.campus_id=$2 AND h.campus_id=$2 AND h.assigned_by_profile_id=$3
      AND h.status='PUBLISHED' AND (h.id,h.revision) IN (SELECT * FROM unnest($4::uuid[],$5::int[]))
    ORDER BY a.homework_id,a.full_name,a.student_id LIMIT 501`,
    [school,campus,owner,recent.map(r=>r.id),recent.map(r=>r.workRevision)]);
  let budget=240000;
  const entries:Record<string,unknown>[]=attempts.rows;
  if(entries.length<=500)for(const row of recent){
    const students=entries.filter(s=>s.homework_id===row.id);
    const review={roster:students.map(s=>({id:s.student_id,name:s.full_name})),
      submissions:students.filter(s=>s.submission_id).map(({full_name,homework_id,...attempt})=>attempt)};
    const bytes=Buffer.byteLength(JSON.stringify(review));
    if(students.length&&bytes<=budget){row.review=review;budget-=bytes;}
  }
  return rows;
}

export async function assignments(c:Client,school:string,campus:string,student:string,year?:YearWindow):Promise<OfflineRow[]>{
  return (await c.query(`SELECT h.id,left(h.title,200) AS title,left(coalesce(h.description,''),4000) AS body,
    (SELECT t.subject_name FROM institution_subjects t WHERE t.id=h.subject_id AND t.institution_id=$1) AS "subjectName",
    (SELECT k.course_name FROM institution_courses k WHERE k.id=h.course_id AND k.institution_id=$1) AS "courseName",
    (SELECT s.section_name FROM campus_course_sections s WHERE s.id=h.section_id AND s.campus_id=$2) AS "sectionName",
    h.revision AS "workRevision",h.campus_id AS "workCampus",h.allow_resubmission AS "allowRetry",
    coalesce((SELECT settings->>'completion' FROM homework_settings WHERE institution_id=h.institution_id),'TEACHER') AS completion,
    (SELECT json_build_object('submission_id',hs.id,'attempt_version',hs.updated_at::text,
      'attempt_number',hs.attempt_number,'status',hs.status,'submitted_at',hs.submitted_at,'is_late',hs.is_late)
     FROM homework_submissions hs WHERE hs.homework_id=h.id AND hs.student_id=$3 AND hs.is_active
     ORDER BY hs.attempt_number DESC LIMIT 1) AS "lastAttempt",
    files.total>0 AS "hasAttachments",files.paths AS "filePaths",files.version AS "fileVersion",
    COALESCE(h.due_at,h.assigned_at) AS date,h.due_at IS NULL AS undated,h.submission_mode AS mode,NULL AS until FROM homework h
    CROSS JOIN LATERAL (SELECT count(*) AS total,
      CASE WHEN count(*)<=8 THEN array_agg(t.file_url ORDER BY t.id) END AS paths,max(t.updated_at::text) AS version
      FROM homework_attachments t WHERE t.homework_id=h.id AND t.is_active) files
    WHERE h.institution_id=$1 AND h.campus_id=$2 AND h.is_active AND h.status='PUBLISHED'
    AND (CASE WHEN $4::uuid IS NULL THEN (h.due_at BETWEEN now()-interval '1 day' AND now()+interval '7 days' OR (h.due_at IS NULL AND h.assigned_at>=now()-interval '7 days'))
      ELSE (h.academic_year_id IS NULL OR h.academic_year_id=$4)
        AND h.assigned_at >= $5::date AND h.assigned_at < $6::date+1 END)
    AND EXISTS(SELECT FROM student_academic_details d WHERE d.institution_id=h.institution_id
      AND d.campus_id=h.campus_id AND d.student_id=$3 AND d.is_active AND d.is_current
      AND (h.recipients IS NULL OR d.student_id=ANY(h.recipients)) AND d.course_id=h.course_id AND d.campus_course_section_id=h.section_id
      AND (h.academic_year_id IS NULL OR d.academic_year_id=h.academic_year_id))
    ORDER BY CASE WHEN $4::uuid IS NOT NULL THEN h.assigned_at END DESC,COALESCE(h.due_at,h.assigned_at),h.id LIMIT $7`,[school,campus,student,year?.id??null,year?.start??null,year?.end??null,year?1000:20])).rows;
}
// Project only the recipient's published text, never poll results or audience lists.
export async function circularFeed(c:Client,a:TenantAccessProfile,campus:string,student?:string,year?:YearWindow):Promise<OfflineRow[]>{
  return (await c.query(`SELECT c.id,left(c.title,180) AS title,left(c.content_text,3800) AS body,
    coalesce(c.published_on,c.created_at) AS date,c.expires_at AS until,c.circular_revision AS revision_number,
    c.pinned,c.private_poll AS "privatePoll",c.campus_id AS "campusId",
    (SELECT json_build_object('id',x.plan_id,'year',x.year_id) FROM fee_special_collections x
      WHERE x.circular_id=c.id AND x.institution_id=c.institution_id AND x.campus_id=c.campus_id) AS collection,
    c.due_at AS deadline,c.response_mode AS mode,c.requires_acknowledgement AS ack,c.circular_type AS category,
    (SELECT json_agg(json_build_object('id',o.id,'label',o.option_label) ORDER BY sort_order)
     FROM circular_response_options o WHERE o.circular_id=c.id AND o.is_active) AS options,
    EXISTS(SELECT FROM circular_progress(c.institution_id,c.id) p WHERE p.done AND $4=ANY(p.profiles)
      AND (p.unit_id=$5 OR p.unit_id=$4)) AS done
    FROM circulars c
    WHERE c.institution_id=$1 AND (c.campus_id IS NULL OR c.campus_id=$2)
      AND c.is_active AND NOT c.soft_deleted AND c.status='PUBLISHED' AND c.circular_code NOT LIKE 'NTC-%'
      AND (c.expires_at IS NULL OR c.expires_at>now())
      AND EXISTS(SELECT FROM circular_targets(c.institution_id,c.id) t WHERE t.role_code=$3 AND t.profile_id=$4
        AND (t.student_id IS NULL OR t.student_id=$5))
    ORDER BY c.pinned DESC,coalesce(c.published_on,c.created_at) DESC,c.id LIMIT ${year?300:20}`,[a.tenantId,campus,a.roleCode,a.profileId,student??null])).rows;
}

export async function familyLeaves(c:Client,school:string,ward:{studentId:string;campusId:string;fullName:string},day:string,year?:YearWindow){
  const history=await c.query(`SELECT id,from_date::text AS date,to_date::text AS last,status
    FROM student_leave_requests WHERE institution_id=$1 AND campus_id=$2 AND student_id=$3 AND is_active
    AND ($4::date IS NULL OR (to_date >= $4 AND from_date <= $5::date))
    ORDER BY from_date DESC,id LIMIT $6`,[school,ward.campusId,ward.studentId,year?.start??null,year?.end??null,year?500:20]);
  return [{id:'student',title:ward.fullName,body:'',date:day,until:null,campusId:ward.campusId},
    ...history.rows.map((row:{id:string;status:string;last:string;date:string})=>
      ({id:row.id,title:row.status,body:row.last,date:row.date,until:null}))];
}
export async function teacherAnswerPath(c:Client,a:TenantAccessProfile,answer:{
  campusId:string;homeworkId:string;studentId:string;submissionId:string;version:string;revision:number
}):Promise<string|null>{
  const result=await c.query(`SELECT s.submission_file_url FROM homework h
    JOIN homework_audience r ON r.homework_id=h.id AND r.institution_id=h.institution_id AND r.campus_id=h.campus_id
    JOIN homework_submissions s ON s.homework_id=h.id AND s.student_id=r.student_id AND s.is_active
    WHERE h.institution_id=$1 AND h.campus_id=$2 AND h.assigned_by_profile_id=$3 AND h.id=$4
      AND h.is_active AND h.status IN ('PUBLISHED','CLOSED') AND h.revision=$5
      AND r.student_id=$6 AND s.id=$7 AND s.updated_at::text=$8`,
    [a.tenantId,answer.campusId,a.profileId,answer.homeworkId,answer.revision,answer.studentId,answer.submissionId,answer.version]);
  return result.rows[0]?.submission_file_url??null;
}

export async function verifyWorkspaceDevice(client:Client,token:string,account:string,school:string,profile:string){
  const digest=createHash('sha256').update(token).digest('hex');
  return (await client.query('SELECT verify_workspace_installation($1,$2,$3,$4) AS allowed',
    [digest,account,school,profile])).rows[0]?.allowed;
}

import { db } from '../db.js';
import type { TenantAccessProfile as Actor } from '../services/tenant-access-service.js';

export function noticeVisibility(actor:Actor,params:unknown[],studentId?:string) {
  if(actor.disabledFeatures?.has('DIGITAL_NOTICE_BOARD'))return 'FALSE';
  const restrictions:string[]=[];
  if (!actor.isCompanyRole) {
    params.push(actor.allowedCampusIds);
    restrictions.push(`(c.campus_id IS NULL OR c.campus_id=ANY($${params.length}::uuid[]))`);
  }
  if(actor.permissions.includes('noticeboard.manage')&&!actor.isCompanyRole&&
    !['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(actor.roleCode)){
    // Institution-wide posts are readable only through normal audience rules.
    const reader=noticeVisibility({...actor,permissions:['noticeboard.view']},params,studentId);
    restrictions.push(`(c.campus_id IS NOT NULL OR (${reader}))`);
  }
  if(actor.permissions.includes('noticeboard.manage')&&actor.roleCode==='TEACHER'){
    params.push(actor.profileId);
    const author=params.length;
    const reader=noticeVisibility({...actor,permissions:['noticeboard.view']},params,studentId);
    restrictions.push(`(c.created_by=$${author} OR (${reader}))`);
  }
  if (!actor.permissions.includes('noticeboard.manage')) {
    params.push([actor.roleCode],actor.profileId);
    const profile=params.length;
    params.push(studentId||null);
    restrictions.push(`(cardinality(c.section_ids)=0 AND $${params.length}::uuid IS NULL OR EXISTS(
      SELECT FROM family_communication_links l WHERE l.institution_id=c.institution_id
      AND l.profile_id=$${profile} AND l.role_code=ANY($${profile-1}::text[])
      AND (c.campus_id IS NULL OR c.campus_id=l.campus_id)
      AND (cardinality(c.section_ids)=0 OR l.section_id=ANY(c.section_ids))
      AND ($${params.length}::uuid IS NULL OR l.student_id=$${params.length})))`);
    restrictions.push(`c.status='PUBLISHED' AND (c.due_at IS NULL OR c.due_at>now())
      AND EXISTS(SELECT FROM circular_audience a WHERE a.circular_id=c.id AND a.is_active
        AND (a.campus_id IS NULL OR a.campus_id=c.campus_id)
        AND (a.audience_type='ALL' OR (a.audience_type='ROLE' AND a.role_code=ANY($${profile-1}::text[]))
         OR (a.audience_type='PROFILE' AND a.profile_id=$${profile})))`);
  }
  return restrictions.join(' AND ') || 'TRUE';
}

export async function fileOwner(kind:string,school:string,id:string,url:string,client:Pick<typeof db,'query'>=db) {
  const sql:Record<string,string>={
    'student-photos':`SELECT campus_id,id AS student_id FROM students
      WHERE institution_id=$1 AND id=$2 AND profile_photo_url=$3 AND NOT soft_deleted AND is_active`,
    'staff-photos':`SELECT primary_campus_id AS campus_id,id AS staff_id FROM staff
      WHERE institution_id=$1 AND (id=$2 OR $2::uuid IS NULL) AND profile_photo_url=$3 AND NOT soft_deleted`,
    'staff-documents':`SELECT primary_campus_id AS campus_id,id AS staff_id FROM staff
      WHERE institution_id=$1 AND id=$2 AND NOT soft_deleted`,
    'attendance-leave-docs':`SELECT campus_id,student_id,campus_course_section_id AS section_id FROM student_leave_requests
      WHERE institution_id=$1 AND student_id=$2 AND attachment_path=$3 AND is_active`,
    'homework-answers':`SELECT h.campus_id,h.section_id,h.course_id,h.status,h.assigned_by_profile_id,hs.student_id FROM homework h
      JOIN homework_submissions hs ON hs.homework_id=h.id
      WHERE h.institution_id=$1 AND h.id=$2 AND hs.submission_file_url=$3 AND h.is_active AND hs.is_active`,
    'homework-attachments':`SELECT h.campus_id,h.section_id,h.course_id,h.status,h.assigned_by_profile_id,h.pending_approval::text FROM homework h
      JOIN homework_attachments a ON a.homework_id=h.id
      WHERE h.institution_id=$1 AND h.id=$2 AND a.file_url=$3 AND h.is_active AND a.is_active`,
    'circular-attachments':`SELECT c.campus_id FROM circulars c JOIN circular_attachments a ON a.circular_id=c.id
      WHERE c.institution_id=$1 AND c.id=$2 AND a.file_url=$3 AND c.is_active AND NOT c.soft_deleted AND c.circular_code NOT LIKE 'NTC-%'`,
    'notice-attachments':`SELECT c.campus_id FROM circulars c JOIN circular_attachments a ON a.circular_id=c.id
      WHERE c.institution_id=$1 AND c.id=$2 AND a.file_url=$3 AND c.is_active AND NOT c.soft_deleted AND c.circular_code LIKE 'NTC-%'`
  };
  return (await client.query(sql[kind],kind==='staff-documents'?[school,id]:[school,id||null,url])).rows[0];
}

export async function visibleNotice(actor:Actor,school:string,id:string) {
  const params:unknown[]=[school,id];
  return !!(await db.query(`SELECT FROM circulars c WHERE c.institution_id=$1 AND c.id=$2 AND ${noticeVisibility(actor,params)}`,params)).rowCount;
}

export async function homeworkMember(school:string,id:string,students:string[]){
  return !!(await db.query('SELECT FROM homework_audience WHERE institution_id=$1 AND homework_id=$2 AND student_id=ANY($3::uuid[])',
    [school,id,students])).rowCount;
}

export async function enrolled(school:string,ids:string[],course:string,section:string) {
  return !!(await db.query(`SELECT FROM student_academic_details WHERE institution_id=$1 AND student_id=ANY($2::uuid[])
    AND is_active AND is_current AND course_id=$3 AND campus_course_section_id=$4`,[school,ids,course,section])).rowCount;
}

export async function assigned(school:string,staff:string|null,student:string,section:string|null,client:Pick<typeof db,'query'>=db) {
  return !!(await client.query(`SELECT FROM class_section_staff_assignments a
    JOIN staff s ON s.id=a.staff_id AND s.institution_id=a.institution_id
    JOIN software_class_assignment_roles r ON r.id=a.software_role_id AND r.is_active
    WHERE a.institution_id=$1 AND s.id=$2 AND a.is_active AND s.is_active AND NOT s.soft_deleted AND
    (($4::uuid IS NULL AND EXISTS(SELECT FROM student_academic_details d WHERE d.student_id=$3 AND d.institution_id=$1
       AND d.is_current AND d.is_active AND d.campus_course_section_id=a.campus_course_section_id))
     OR (a.campus_course_section_id=$4 AND r.role_code IN ('PRIMARY_CLASS_TEACHER','SECONDARY_CLASS_TEACHER','CLASS_COORDINATOR')))`,
    [school,staff,student,section])).rowCount;
}

export async function auditFile(actor:Actor,school:string,kind:string,allowed:boolean) {
  await db.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json,created_at)
    VALUES($1,$2,$3,'PRIVATE_FILE_READ',$4,'FILES',$5,now())`,
    [school,actor.accountId,actor.profileId,allowed?'SUCCESS':'DENIED',JSON.stringify({kind})]);
}

import type {Client} from './people-import.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

// Require one unambiguous staff identity. A teacher role alone never grants a roster.
export async function assignedSections(c:Client,a:TenantAccessProfile,day:string,only?:string) {
  return (await c.query(`WITH identity AS (
    SELECT DISTINCT s.id FROM staff s JOIN staff_contacts sc ON sc.staff_id=s.id
    JOIN auth_accounts u ON u.id=$2 AND u.is_active AND NOT u.is_locked
      AND (sc.mobile_primary=u.mobile OR sc.mobile_lookup=contact_index(u.mobile))
    WHERE s.institution_id=$1 AND s.is_active AND NOT s.soft_deleted
  ), assignments AS (
    SELECT x.campus_course_section_id AS section, x.valid_to FROM class_section_staff_assignments x
    JOIN software_class_assignment_roles r ON r.id=x.software_role_id AND r.is_active
    JOIN identity i ON x.staff_id=i.id
    WHERE x.institution_id=$1 AND x.is_active AND coalesce(x.valid_from,$4::date)<=$4
      AND coalesce(x.valid_to,$4::date)>=$4
    UNION
    SELECT x.campus_course_section_id,x.valid_to FROM staff_teaching_assignments x JOIN identity i ON i.id=x.staff_id
    WHERE x.is_active AND coalesce(x.valid_from,$4::date)<=$4 AND coalesce(x.valid_to,$4::date)>=$4
  )
  SELECT s.id, o.campus_id AS "campusId",o.course_id AS "courseId",o.academic_year_id AS "yearId",
    to_char(y.end_date,'YYYY-MM-DD') AS "yearEnd",
    to_char(least(y.end_date,x.until),'YYYY-MM-DD') AS "assignedUntil",
    concat_ws(' / ',cp.name,k.course_name,s.section_name) AS label
  FROM (SELECT section,max(coalesce(valid_to,'infinity'::date)) AS until FROM assignments GROUP BY section) x
  JOIN campus_course_sections s ON s.id=x.section AND s.is_active
  JOIN campus_course_offerings o ON o.id=s.campus_course_offering_id AND o.institution_id=$1
    AND o.campus_id=ANY($3::uuid[]) AND o.is_active AND o.is_enabled
  JOIN campuses cp ON cp.id=o.campus_id AND cp.institution_id=$1 AND cp.is_active
  JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=$1 AND k.is_active
  JOIN institution_academic_years y ON y.id=o.academic_year_id AND y.institution_id=$1
    AND y.is_current AND y.is_active AND $4 BETWEEN y.start_date AND y.end_date
  WHERE (SELECT count(*) FROM identity)=1 AND ($5::uuid IS NULL OR s.id=$5)
    AND NOT EXISTS (SELECT FROM staff_leave_requests l JOIN identity i ON i.id=l.staff_id
      WHERE l.institution_id=$1 AND l.status='APPROVED' AND $4 BETWEEN l.from_date AND l.to_date)
  ORDER BY label,s.id`,[a.tenantId,a.accountId,a.allowedCampusIds,day,only??null])).rows as
    {id:string;campusId:string;courseId:string;yearId:string;yearEnd:string;assignedUntil:string;label:string}[];
}

export async function upcomingLeave(c:Client,a:TenantAccessProfile,staff:string,sections:string[],day:string){
  const rows=await c.query(`SELECT campus_course_section_id AS section,student_id AS student,
    to_char(from_date,'YYYY-MM-DD') AS start,to_char(to_date,'YYYY-MM-DD') AS finish
    FROM student_leave_requests WHERE institution_id=$1 AND campus_course_section_id=ANY($2::uuid[])
      AND is_active AND status='APPROVED' AND from_date<=$3::date+7 AND to_date>$3::date
    UNION ALL SELECT NULL,NULL,to_char(from_date,'YYYY-MM-DD'),to_char(to_date,'YYYY-MM-DD')
    FROM staff_leave_requests WHERE institution_id=$1 AND staff_id=$4 AND status='APPROVED'
      AND from_date<=$3::date+7 AND to_date>$3::date`,[a.tenantId,sections,day,staff]);
  return rows.rows as {section:string|null;student:string|null;start:string;finish:string}[];
}

export async function rosterRows(c:Client,a:TenantAccessProfile,sections:string[],day:string){
  const args=[a.tenantId,a.allowedCampusIds,sections,day];
  const students=await c.query(`SELECT DISTINCT d.campus_course_section_id AS section,s.id,
    s.full_name AS name,coalesce(d.roll_number,'') AS roll,
    l.path AS photo,l.photo_version AS "photoVersion",
    EXISTS(SELECT FROM student_leave_requests l WHERE l.institution_id=$1 AND l.student_id=s.id
      AND l.campus_course_section_id=d.campus_course_section_id AND l.is_active AND l.status='APPROVED'
      AND $4::date BETWEEN l.from_date AND l.to_date) AS "leave"
    FROM student_academic_details d JOIN students s ON s.id=d.student_id AND s.institution_id=$1
    LEFT JOIN storage_links l ON l.institution_id=s.institution_id AND l.path=s.profile_photo_url
      AND l.kind='student-photos' AND l.detached_at IS NULL AND s.campus_id=d.campus_id
      AND split_part(split_part(l.path,'/',4),'.',1)=s.id::text
    WHERE d.institution_id=$1 AND d.campus_id=ANY($2::uuid[]) AND d.campus_course_section_id=ANY($3::uuid[])
      AND d.is_active AND d.is_current AND s.is_active AND NOT s.soft_deleted
    ORDER BY section,roll,s.id`,args);
  const taken=await c.query(`SELECT campus_course_section_id AS section,period_no AS period
    FROM attendance_sessions WHERE institution_id=$1 AND campus_id=ANY($2::uuid[])
    AND campus_course_section_id=ANY($3::uuid[]) AND attendance_date=$4::date`,args);
  return {students:students.rows as {section:string;id:string;name:string;roll:string;leave:boolean;photo:string|null;photoVersion:string|null}[],
    taken:taken.rows as {section:string;period:number}[]};
}

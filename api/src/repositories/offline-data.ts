import type {Client} from './people-import.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';
import {noticeVisibility} from './private-files.js';

export type OfflineRow={id:string;title:string;body:string;date:string;until:string|null};

// Even managers only receive published notices addressed to their active role.
export async function notices(c:Client,a:TenantAccessProfile):Promise<OfflineRow[]>{
  const params:unknown[]=[a.tenantId,a.campusId];
  const visible=noticeVisibility({...a,permissions:['noticeboard.view'],roleCodes:[a.roleCode]},params);
  return (await c.query(`SELECT c.id,left(c.title,200) AS title,left(coalesce(c.content_text,''),4000) AS body,
    c.created_at AS date,c.due_at AS until FROM circulars c
    WHERE c.institution_id=$1 AND c.is_active AND NOT c.soft_deleted AND c.circular_code LIKE 'NTC-%'
    AND (c.campus_id IS NULL OR c.campus_id=$2::uuid) AND ${visible}
    ORDER BY c.created_at DESC,c.id LIMIT 15`,params)).rows;
}

export async function assignments(c:Client,school:string,campus:string,student:string):Promise<OfflineRow[]>{
  return (await c.query(`SELECT h.id,left(h.title,200) AS title,left(coalesce(h.description,''),4000) AS body,
    h.due_at AS date,NULL AS until FROM homework h
    WHERE h.institution_id=$1 AND h.campus_id=$2 AND h.is_active AND h.status='PUBLISHED'
    AND h.due_at BETWEEN now()-interval '1 day' AND now()+interval '7 days'
    AND EXISTS(SELECT FROM student_academic_details d WHERE d.institution_id=h.institution_id
      AND d.campus_id=h.campus_id AND d.student_id=$3 AND d.is_active AND d.is_current
      AND d.course_id=h.course_id AND d.campus_course_section_id=h.section_id)
    ORDER BY h.due_at,h.id LIMIT 20`,[school,campus,student])).rows;
}

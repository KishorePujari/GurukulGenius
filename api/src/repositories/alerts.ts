import {db} from '../db.js';
import {visibleInbox} from './frequent-reads.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

export type AlertFilter='pending'|'all'|'read'|'archived';
export type SeenAlert={threadId:string;messageId:string|null};
type InboxRow={
  thread_id:string;thread_title:string;thread_type:string;meta_json:Record<string,unknown>|null;
  updated_at:string;unread_count:number;is_unread:boolean;is_archived:boolean;units:string[]|null;
  action:string|null;due_at:string|null;message_id:string|null;message_body:string;priority:string;
  message_created_at:string;total:number;
};

// Read receipts never acknowledge consent or complete an assignment.
export async function readAlerts(a:TenantAccessProfile,items:SeenAlert[]|null,child?:string){
  return db.query(`UPDATE communication_inbox dest SET unread_count=0,is_unread=false,last_read_at=now()
    FROM (${visibleInbox}) v
    WHERE dest.id=v.id AND dest.institution_id=$2 AND dest.profile_id=$1
      AND (dest.is_unread OR dest.unread_count>0)
      AND dest.last_message_id IS NOT DISTINCT FROM v.last_message_id
      AND ($5::text IS NULL OR EXISTS (SELECT FROM communication_threads t
        WHERE t.id=v.thread_id AND t.institution_id=$2 AND t.meta_json->>'studentId'=$5))
      AND (CASE WHEN $4::jsonb IS NULL THEN NOT dest.is_archived ELSE EXISTS (
        SELECT FROM jsonb_to_recordset($4) AS x("threadId" uuid,"messageId" uuid)
        WHERE x."threadId"=dest.thread_id AND x."messageId" IS NOT DISTINCT FROM dest.last_message_id) END)`,
    [a.profileId,a.tenantId,a.allowedCampusIds,items?JSON.stringify(items):null,child??null]);
}

export async function alertPage(a:TenantAccessProfile,filter:AlertFilter,limit:number,offset:number,child?:string):Promise<InboxRow[]>{
  const enabled=(permission:string,feature:string)=>a.permissions.some(p=>p===permission+'.view'||p===permission+'.manage')&&
    !a.disabledFeatures.has(feature);
  const sql=`WITH visible AS MATERIALIZED (
    SELECT i.*,t.thread_type,t.title AS thread_title,t.meta_json,
      t.meta_json->>'homeworkId' AS work, coalesce(t.meta_json->>'circularId',t.meta_json->>'noticeId') AS publication
    FROM (${visibleInbox}) i JOIN communication_threads t ON t.id=i.thread_id AND t.institution_id=$2
    WHERE i.is_archived=($4='archived')
      AND ($11::text IS NULL OR t.meta_json->>'studentId'=$11)
  ), publications AS MATERIALIZED (
    SELECT DISTINCT c.id,c.institution_id,c.requires_response,c.requires_acknowledgement,c.due_at,c.circular_code
    FROM visible v JOIN circulars c ON c.id=CASE WHEN v.publication ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN v.publication::uuid END
    WHERE c.institution_id=$2 AND (c.campus_id IS NULL OR c.campus_id=ANY($3)) AND c.status='PUBLISHED'
      AND c.is_active AND NOT c.soft_deleted AND (c.expires_at IS NULL OR c.expires_at>now())
      AND (c.due_at IS NULL OR c.due_at>now()) AND (c.requires_response OR c.requires_acknowledgement)
  ), todo AS (
    SELECT c.id,p.unit_id,c.due_at,CASE WHEN c.requires_response THEN 'Respond' ELSE 'Acknowledge' END AS action
    FROM publications c CROSS JOIN LATERAL circular_progress($2,c.id) p
    WHERE $7 AND c.circular_code NOT LIKE 'NTC-%' AND $1=ANY(p.profiles) AND NOT p.done
    UNION ALL
    SELECT c.id,p.unit_id,c.due_at,'Acknowledge'
    FROM publications c CROSS JOIN LATERAL notice_progress($2,c.id) p
    WHERE $8 AND c.circular_code LIKE 'NTC-%' AND p.acknowledged_at IS NULL
      AND EXISTS(SELECT FROM notice_targets($2,c.id) t WHERE t.profile_id=$1 AND t.unit_id=p.unit_id)
    UNION ALL
    SELECT h.id,f.student_id,h.due_at,'Homework'
    FROM (SELECT DISTINCT work FROM visible WHERE work IS NOT NULL) v
    JOIN homework h ON h.id=CASE WHEN v.work ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN v.work::uuid END
    JOIN family_communication_links f ON f.institution_id=$2 AND f.profile_id=$1 AND f.role_code=$10
      AND f.campus_id=h.campus_id AND f.section_id=h.section_id
    WHERE $9 AND h.institution_id=$2 AND h.campus_id=ANY($3) AND h.status='PUBLISHED' AND h.is_active
      AND h.submission_mode<>'PRACTICE' AND (h.recipients IS NULL OR f.student_id=ANY(h.recipients))
      AND coalesce((SELECT s.status FROM homework_submissions s WHERE s.homework_id=h.id
        AND s.student_id=f.student_id AND s.is_active ORDER BY s.attempt_number DESC LIMIT 1),'REJECTED')='REJECTED'
  ), filtered AS (
    SELECT v.*,task.action,task.due_at,task.units
    FROM visible v LEFT JOIN (
      SELECT id,max(action) action,max(due_at) due_at,array_agg(DISTINCT unit_id) units FROM todo GROUP BY id
    ) task ON task.id::text=coalesce(v.publication,v.work)
    WHERE $4 IN ('all','archived') OR ($4='read' AND NOT v.is_unread AND v.unread_count=0)
      OR ($4='pending' AND (v.is_unread OR v.unread_count>0 OR task.action IS NOT NULL))
  )
  SELECT i.*,count(*) OVER() AS total,m.id AS message_id,m.title AS message_title,m.body AS message_body,
    m.priority,m.created_at AS message_created_at
  FROM filtered i LEFT JOIN communication_messages m ON m.institution_id=$2 AND m.thread_id=i.thread_id AND m.id=i.last_message_id
  ORDER BY coalesce(m.created_at,i.created_at) DESC,i.thread_id DESC LIMIT $5 OFFSET $6`;
  return (await db.query(sql,[a.profileId,a.tenantId,a.allowedCampusIds,filter,limit,offset,
    enabled('circular','CIRCULARS')&&!a.disabledFeatures.has('COMMUNICATION_CIRCULAR'),
    enabled('noticeboard','DIGITAL_NOTICE_BOARD'),
    enabled('homework','HOMEWORK')&&!a.disabledFeatures.has('COMMUNICATION_HOMEWORK'),a.roleCode,child??null])).rows;
}

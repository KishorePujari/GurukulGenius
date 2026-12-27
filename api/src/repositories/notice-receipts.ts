import {db} from '../db.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';
import {noticeVisibility} from './private-files.js';

export async function saveReceipt(actor:TenantAccessProfile,school:string,id:string,revision:string,ack:boolean,studentId?:string){
  const params:unknown[]=[school,id,revision,actor.profileId,ack];
  const visible=noticeVisibility({...actor,permissions:['noticeboard.view']},params,studentId);
  const parent=actor.roleCode==='PARENT';
  params.push(parent,studentId||null);
  const child='$'+params.length;
  const isParent='$'+(params.length-1);
  const result=await db.query(`
    WITH eligible AS (
      SELECT c.*,l.children,l.student,l.campus FROM circulars c
      LEFT JOIN LATERAL (SELECT count(DISTINCT f.student_id) children,(array_agg(f.student_id))[1] student,
        (array_agg(f.campus_id))[1] campus FROM family_communication_links f
        WHERE ${isParent} AND f.institution_id=c.institution_id AND f.profile_id=$4 AND f.role_code='PARENT'
        AND (c.campus_id IS NULL OR c.campus_id=f.campus_id)
        AND (cardinality(c.section_ids)=0 OR f.section_id=ANY(c.section_ids))
        AND (${child}::uuid IS NULL OR f.student_id=${child})) l ON true
      WHERE c.institution_id=$1 AND c.id=$2 AND c.notice_revision=$3 AND c.circular_code LIKE 'NTC-%'
      AND c.is_active AND NOT c.soft_deleted AND (NOT $5 OR c.requires_acknowledgement)
      AND ${visible} AND l.children<=1 FOR SHARE OF c
    ), shared AS (
      INSERT INTO family_communication_receipts AS f(institution_id,campus_id,module,record_id,student_id,profile_id,acknowledged_at)
      SELECT institution_id,campus,'notice',notice_revision,student,$4,CASE WHEN $5 THEN now() END
      FROM eligible WHERE student IS NOT NULL
      ON CONFLICT(institution_id,module,record_id,student_id,profile_id) DO UPDATE
      SET acknowledged_at=coalesce(f.acknowledged_at,excluded.acknowledged_at)
      RETURNING read_at,acknowledged_at
    ), personal AS (
    INSERT INTO notice_receipts AS r (institution_id,campus_id,notice_id,revision,profile_id,acknowledged_at)
    SELECT c.institution_id,c.campus_id,c.id,c.notice_revision,$4,CASE WHEN $5 THEN now() END
    FROM eligible c WHERE student IS NULL
    ON CONFLICT (institution_id,notice_id,revision,profile_id) DO UPDATE
      SET acknowledged_at=coalesce(r.acknowledged_at,excluded.acknowledged_at)
    RETURNING read_at,acknowledged_at) SELECT read_at AS "readAt",acknowledged_at AS "acknowledgedAt" FROM personal UNION ALL SELECT * FROM shared`,params);
  return result.rows[0];
}

export function receiptJoin(alias:string,params:unknown[],actor:TenantAccessProfile,studentId?:string){
  params.push(actor.profileId);
  const profile='$'+params.length;
  if(actor.roleCode!=='PARENT')return `LEFT JOIN notice_receipts ${alias} ON ${alias}.institution_id=c.institution_id
    AND ${alias}.notice_id=c.id AND ${alias}.revision=c.notice_revision AND ${alias}.profile_id=${profile}`;
  params.push(studentId||null);
  const ward='$'+params.length;
  return `LEFT JOIN LATERAL (
    WITH children AS (
      SELECT DISTINCT l.student_id FROM family_communication_links l WHERE l.institution_id=c.institution_id
      AND l.profile_id=${profile} AND l.role_code='PARENT' AND (c.campus_id IS NULL OR l.campus_id=c.campus_id)
      AND (cardinality(c.section_ids)=0 OR l.section_id=ANY(c.section_ids))
      AND (${ward}::uuid IS NULL OR l.student_id=${ward}))
    SELECT min(f.read_at) read_at,min(f.acknowledged_at) acknowledged_at
      FROM family_communication_receipts f JOIN children l USING(student_id)
      WHERE f.institution_id=c.institution_id AND f.module='notice' AND f.record_id=c.notice_revision
      HAVING (SELECT count(*) FROM children)=1
    UNION ALL SELECT n.read_at,n.acknowledged_at FROM notice_receipts n
      WHERE n.institution_id=c.institution_id AND n.notice_id=c.id AND n.revision=c.notice_revision
      AND n.profile_id=${profile} AND NOT EXISTS(SELECT FROM children)
  ) ${alias} ON true`;
}

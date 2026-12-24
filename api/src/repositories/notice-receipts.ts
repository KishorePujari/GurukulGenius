import {db} from '../db.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';
import {noticeVisibility} from './private-files.js';

export async function saveReceipt(actor:TenantAccessProfile,school:string,id:string,revision:string,ack:boolean){
  const params:unknown[]=[school,id,revision,actor.profileId,ack];
  const visible=noticeVisibility({...actor,permissions:['noticeboard.view']},params);
  const result=await db.query(`
    INSERT INTO notice_receipts AS r (institution_id,campus_id,notice_id,revision,profile_id,acknowledged_at)
    SELECT c.institution_id,c.campus_id,c.id,c.notice_revision,$4,CASE WHEN $5 THEN now() END
    FROM circulars c WHERE c.institution_id=$1 AND c.id=$2 AND c.notice_revision=$3
      AND c.circular_code LIKE 'NTC-%' AND c.is_active AND NOT c.soft_deleted AND (NOT $5 OR c.requires_acknowledgement)
      AND ${visible}
    ON CONFLICT (institution_id,notice_id,revision,profile_id) DO UPDATE
      SET acknowledged_at=coalesce(r.acknowledged_at,excluded.acknowledged_at)
    RETURNING read_at AS "readAt", acknowledged_at AS "acknowledgedAt"`,params);
  return result.rows[0];
}

import { env } from '../config.js';
import type { Client } from './people-import.js';
import { enabled } from './invitations.js';

export async function takeDelivery(client:Client,school?:string) {
  const row = (await client.query(`SELECT id,institution_id,campus_id,role_code,channel,attempts,expires_at,
    pgp_sym_decrypt(delivery,$1)::jsonb AS payload, token_hash FROM user_invitations
    WHERE ($2::uuid IS NULL OR institution_id=$2) AND delivery IS NOT NULL AND next_attempt<=now() ORDER BY next_attempt LIMIT 1 FOR UPDATE SKIP LOCKED`,
    [env.STUDENT_PII_SECRET,school??null])).rows[0];
  if (!row) return;
  const s = {institutionId:row.institution_id,campusId:row.campus_id};
  const contact = (await client.query(`SELECT v.email,coalesce(pgp_sym_decrypt(v.imported_mobile,$4),v.mobile) AS phone
    FROM school_invite_contacts v JOIN user_invitations j ON j.institution_id=v.institution_id
      AND j.campus_id=v.campus_id AND j.mobile_lookup=v.lookup AND j.role_code=v.role_code
    WHERE j.institution_id=$1 AND j.campus_id=$2 AND j.id=$3 AND v.source_id=$5 AND j.expires_at>now()
      AND EXISTS(SELECT FROM notification_catalog WHERE notification_code='USER_INVITATIONS' AND is_active AND default_enabled)
      AND NOT EXISTS(SELECT FROM institution_notification_policies n WHERE n.institution_id=$1
        AND n.notification_code='USER_INVITATIONS' AND n.role_code IN ('*',v.role_code) AND n.is_active
        AND (n.policy_mode='MANDATORY_OFF' OR n.default_enabled_override=false))
      AND NOT EXISTS(SELECT FROM notification_role_policy_defaults n WHERE n.notification_code='USER_INVITATIONS'
        AND n.role_code IN ('*',v.role_code) AND n.is_active AND (n.policy_mode='MANDATORY_OFF' OR n.default_enabled_override=false))
      AND NOT EXISTS(SELECT FROM auth_accounts a JOIN auth_profiles p ON p.account_id=a.id
        JOIN user_notification_preferences n ON n.profile_id=p.id AND n.account_id=a.id
        WHERE p.institution_id=$1 AND contact_index(a.mobile)=v.lookup AND n.notification_code='USER_INVITATIONS' AND NOT n.is_enabled)`,
    [s.institutionId,s.campusId,row.id,env.STUDENT_PII_SECRET,row.payload.id])).rows[0];
  if (!contact || (row.channel==='EMAIL' && contact.email!==row.payload.email) ||
      !await enabled(client,s,row.role_code==='STUDENT')) {
    await client.query(`UPDATE user_invitations SET delivery=NULL,revoked_at=now(),token_hash=NULL,updated_at=now()
      WHERE id=$1 AND institution_id=$2`,[row.id,s.institutionId]);
    return null;
  }
  return {id:row.id,school:s.institutionId,channel:row.channel,token:row.payload.token,
    destination:row.channel==='EMAIL'?contact.email:contact.phone,key:row.token_hash};
}

export async function finishDelivery(client:Client,id:string,school:string,success:boolean) {
  await client.query(`UPDATE user_invitations SET attempts=attempts+1,
    delivery=CASE WHEN $3 OR attempts>=4 THEN NULL ELSE delivery END,
    sent_at=CASE WHEN $3 THEN now() END, next_attempt=now()+interval '1 minute'*power(2,attempts)
    WHERE institution_id=$2 AND id=$1`,[id,school,success]);
}

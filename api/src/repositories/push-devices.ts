import {db} from '../db.js';

export async function mobileTokens(institution:string,profile:string) {
  const result=await db.query(`SELECT DISTINCT d.token FROM notification_device_tokens d
    JOIN auth_profiles p ON p.id=d.profile_id AND p.institution_id=d.institution_id AND p.account_id=d.account_id
    JOIN auth_accounts a ON a.id=p.account_id AND a.is_active AND NOT a.is_locked
    WHERE d.institution_id=$1 AND d.profile_id=$2 AND p.is_active AND d.is_active
    AND d.platform IN ('ANDROID','IOS')`,[institution,profile]);
  return (result.rows as {token:string}[]).map(row=>row.token);
}

export async function retireTokens(institution:string,profile:string,tokens:string[]) {
  await db.query(`UPDATE notification_device_tokens SET is_active=false,updated_at=now()
    WHERE institution_id=$1 AND profile_id=$2 AND token=ANY($3::text[])`,[institution,profile,tokens]);
}

export async function detachDevice(institution:string,account:string,token:string) {
  await db.query(`UPDATE notification_device_tokens SET is_active=false,updated_at=now()
    WHERE institution_id=$1 AND account_id=$2 AND token=$3 AND is_active`,[institution,account,token]);
}

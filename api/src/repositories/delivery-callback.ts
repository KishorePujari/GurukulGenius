import {transaction} from './onboarding.js';

export function recordDelivery(provider:string,message:string,status:'SENT'|'DELIVERED'|'FAILED',
  errorCode:string|null,errorMessage:string|null):Promise<string|null>{
  return transaction(async c=>{
    // A provider reference is not a tenant identifier. Never pick the newest of multiple owners.
    const result=await c.query(`SELECT institution_id,notification_id,profile_id,channel_type,attempt_no
      FROM channel_delivery_logs WHERE provider_code=$1 AND provider_message_id=$2
        AND status IN ('SENT','DELIVERED') LIMIT 2`,[provider,message]);
    if(result.rowCount!==1)return null;
    const row=result.rows[0];
    const args=[row.institution_id,row.notification_id,row.profile_id,row.channel_type];
    const target=await c.query(`SELECT n.status,n.delivered_at FROM notifications n
      JOIN auth_profiles p ON p.id=n.profile_id AND p.institution_id=n.institution_id
        AND p.account_id=n.account_id AND p.is_active
      WHERE n.institution_id=$1 AND n.id=$2 AND n.profile_id=$3 AND n.current_channel=$4
        AND (n.campus_id IS NULL OR EXISTS(SELECT FROM campuses cp WHERE cp.id=n.campus_id
          AND cp.institution_id=n.institution_id AND (p.campus_id IS NULL OR p.campus_id=cp.id OR EXISTS(
            SELECT FROM auth_profile_campuses m WHERE m.profile_id=p.id AND m.campus_id=cp.id AND m.is_active))))
      FOR UPDATE OF n`,args);
    const notification=target.rows[0];
    if(!notification||notification.delivered_at||!['SENT','ACK_PENDING','FAILED'].includes(notification.status)
      ||status==='SENT'||(notification.status==='FAILED'&&status==='FAILED'))return null;
    await c.query(`UPDATE notifications SET
      status=CASE WHEN requires_ack AND $5='DELIVERED' THEN 'ACK_PENDING' ELSE $5 END,
      delivered_at=CASE WHEN $5='DELIVERED' THEN now() END,
      error_message=CASE WHEN $5='FAILED' THEN $6 END,updated_at=now()
      WHERE institution_id=$1 AND id=$2 AND profile_id=$3 AND current_channel=$4`,
      [...args,status,errorMessage]);
    await c.query(`INSERT INTO channel_delivery_logs
      (institution_id,notification_id,profile_id,channel_type,provider_code,provider_message_id,
       attempt_no,status,error_code,metadata_json)
      VALUES ($1,$2,$3,$4,$5,$6,$7,'CALLBACK_RECEIVED',$8,jsonb_build_object('status',$9::text))`,
      [...args,provider,message,row.attempt_no,errorCode,status]);
    return row.notification_id;
  });
}

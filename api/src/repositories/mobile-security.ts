import {transaction} from './onboarding.js';

type Change = {days:number}|{deviceId:string;blocked:boolean};
export function mobileSecurity(school:string,actor:{accountId:string;profileId:string},page:number,change?:Change){
  return transaction(async c=>{
    const schoolRow=await c.query('SELECT offline_access_days FROM institutions WHERE id=$1 AND is_active',[school]);
    if(!schoolRow.rowCount)return null;
    if(change){
      let event:string;
      if('days' in change){
        await c.query('UPDATE institutions SET offline_access_days=$2 WHERE id=$1',[school,change.days]);
        event='MOBILE_POLICY_CHANGED';
      }else{
        const device=await c.query(`UPDATE mobile_installations SET revoked_at=CASE WHEN $3 THEN now() END
          WHERE institution_id=$1 AND id=$2 AND (revoked_at IS NULL)=$3 RETURNING installation_hash`,
          [school,change.deviceId,change.blocked]);
        if(!device.rowCount)return null;
        if(change.blocked)await c.query(`UPDATE auth_sessions s SET revoked_at=now()
          FROM auth_profiles p WHERE p.institution_id=$1 AND p.id=s.active_profile_id AND p.account_id=s.account_id
          AND s.installation_hash=$2 AND s.revoked_at IS NULL`,[school,device.rows[0].installation_hash]);
        event=change.blocked?'MOBILE_DEVICE_REVOKED':'MOBILE_DEVICE_RESTORED';
      }
      await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,
        event_status,module_code,payload_json,created_at) VALUES($1,$2,$3,$4,'SUCCESS','ACCESS_CONTROL',$5,now())`,
        [school,actor.accountId,actor.profileId,event,JSON.stringify(change)]);
      return {ok:true};
    }
    const devices=await c.query(`SELECT d.id,d.platform,d.last_verified_at AS "verifiedAt",
      d.revoked_at IS NOT NULL AS blocked,p.display_name AS name,c.name AS campus
      FROM mobile_installations d LEFT JOIN auth_profiles p ON p.id=d.last_profile_id AND p.institution_id=d.institution_id
      LEFT JOIN campuses c ON c.id=p.campus_id AND c.institution_id=d.institution_id
      WHERE d.institution_id=$1 ORDER BY d.last_verified_at DESC,d.id LIMIT 21 OFFSET $2`,[school,(page-1)*20]);
    return {ok:true,days:schoolRow.rows[0].offline_access_days,devices:devices.rows.slice(0,20),more:devices.rows.length>20};
  });
}

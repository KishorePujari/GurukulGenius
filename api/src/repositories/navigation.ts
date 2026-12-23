import {db} from '../db.js';
import type {Client} from './people-import.js';

type Owner={profileId:string;tenantId:string;campusId:string|null;accountId:string};
const params=(a:Owner)=>[a.tenantId,a.campusId,a.profileId,a.accountId];
export async function pins(a:Owner,c:Client=db):Promise<string[]>{
  const result=await c.query(`SELECT n.pins FROM navigation_preferences n
    JOIN auth_profiles p ON p.id=n.profile_id AND p.institution_id=n.institution_id
    WHERE n.institution_id=$1 AND n.campus_id IS NOT DISTINCT FROM $2 AND n.profile_id=$3
    AND p.account_id=$4 AND p.is_active`,params(a));
  return result.rows[0]?.pins||[];
}

export async function savePins(c:Client,a:Owner,keys:string[]){
  const result=await c.query(`INSERT INTO navigation_preferences(institution_id,campus_id,profile_id,pins)
    SELECT $1,$2,p.id,$5 FROM auth_profiles p WHERE p.institution_id=$1 AND p.id=$3 AND p.account_id=$4
      AND p.is_active AND p.campus_id IS NOT DISTINCT FROM $2
    ON CONFLICT(profile_id) DO UPDATE SET pins=excluded.pins,campus_id=excluded.campus_id,updated_at=now()
      WHERE navigation_preferences.institution_id=$1 RETURNING profile_id`,[...params(a),keys]);
  if(!result.rowCount)return false;
  await c.query(`INSERT INTO audit_logs(tenant_institution_id,actor_account_id,actor_profile_id,event_code,event_status,module_code,payload_json)
    VALUES($1,$2,$3,'NAVIGATION_UPDATED','SUCCESS','NAVIGATION',$4)`,
    [a.tenantId,a.accountId,a.profileId,JSON.stringify({campusId:a.campusId,count:keys.length})]);
  return true;
}

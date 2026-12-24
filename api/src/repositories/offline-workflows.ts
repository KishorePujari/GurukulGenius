import {transaction,SetupConflict} from './onboarding.js';
import type {Client} from './people-import.js';
import type {TenantAccessProfile} from '../services/tenant-access-service.js';

export type Receipt={institutionId:string;campusId:string;profileId:string;role:string;
  requestId:string;operation:string;digest:string;recorded:number};
export class Confirmed extends Error {}

// Claim the UUID in the same transaction as the authoritative domain mutation.
export async function workflowTransaction<T>(r:Receipt|undefined,a:TenantAccessProfile,work:(c:Client)=>Promise<T>){
  if(!r)return transaction(work);
  if(a.isCompanyRole || a.tenantId!==r.institutionId || a.profileId!==r.profileId ||
     a.roleCode!==r.role || !a.allowedCampusIds.includes(r.campusId) ||
     (a.campusId && a.campusId!==r.campusId))throw new SetupConflict('Profile or campus changed.');
  return transaction(async c=>{
    const key=[r.institutionId,r.campusId,r.profileId,r.requestId];
    const claim=await c.query(`INSERT INTO offline_workflow_receipts
      (institution_id,campus_id,profile_id,request_id,operation,digest)
      VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,[...key,r.operation,r.digest]);
    if(!claim.rowCount){
      const saved=await c.query(`SELECT digest FROM offline_workflow_receipts
        WHERE institution_id=$1 AND campus_id=$2 AND profile_id=$3 AND request_id=$4`,key);
      if(saved.rows[0]?.digest!==r.digest)throw new SetupConflict('Request changed.');
      throw new Confirmed();
    }
    return work(c);
  });
}

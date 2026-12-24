import {createHash} from 'node:crypto';
import {z} from 'zod';
import {db} from '../db.js';
import {assignments,notices,type OfflineRow} from '../repositories/offline-data.js';
import {familyWards} from '../repositories/timetable.js';
import {resolveTenantAccessFromToken} from './tenant-access-service.js';

const known=z.array(z.object({id:z.string().uuid(),revision:z.string().regex(/^[a-f0-9]{64}$/)}).strict()).max(20);
export const downloadSchema=z.object({
  institutionId:z.string().uuid(),profileId:z.string().uuid(),campusId:z.string().uuid().nullable(),
  role:z.string().min(1).max(80),ward:z.string().uuid().optional(),
  notices:known.optional(),homework:known.optional()
}).strict().refine(x=>x.notices || x.homework);

export function delta(rows:OfflineRow[],versions:z.infer<typeof known>){
  const prior=new Map(versions.map(v=>[v.id,v.revision]));
  const changed=[];
  for(const row of rows){
    const revision=createHash('sha256').update(JSON.stringify(row)).digest('hex');
    if(prior.get(row.id)!==revision)changed.push({...row,revision});
  }
  // The complete bounded order also removes deleted, expired and out-of-scope rows.
  return {order:rows.map(r=>r.id),changed};
}

export async function download(token:string,input:z.infer<typeof downloadSchema>){
  const result=await resolveTenantAccessFromToken({token});
  if(!result.ok)return null;
  const a=result.access;
  if(a.isCompanyRole || a.profileId!==input.profileId || a.tenantId!==input.institutionId ||
      (a.campusId||null)!==input.campusId || a.roleCode!==input.role)return null;
  const output:Record<string,ReturnType<typeof delta>>={};
  if(input.notices && a.permissions.includes('noticeboard.view') && !a.disabledFeatures.has('DIGITAL_NOTICE_BOARD'))
    output.notices=delta(await notices(db,a),input.notices);
  if(input.homework && input.ward && ['PARENT','STUDENT'].includes(a.roleCode) &&
      a.permissions.includes('homework.view') && !a.disabledFeatures.has('HOMEWORK') && !a.disabledFeatures.has('COMMUNICATION_HOMEWORK')){
    const ward=(await familyWards(a.tenantId,a)).find(w=>w.studentId===input.ward);
    if(ward && (!a.allowedCampusIds.length || a.allowedCampusIds.includes(ward.campusId))){
      const scoped=await resolveTenantAccessFromToken({token,targetCampusId:ward.campusId,
        linkedStudentCampus:async actor=>actor.profileId===a.profileId && actor.tenantId===a.tenantId});
      if(scoped.ok && scoped.access.profileId===a.profileId && scoped.access.tenantId===a.tenantId &&
        scoped.access.permissions.includes('homework.view') && !scoped.access.disabledFeatures.has('HOMEWORK') &&
        !scoped.access.disabledFeatures.has('COMMUNICATION_HOMEWORK'))
        output.homework=delta(await assignments(db,a.tenantId,ward.campusId,ward.studentId),input.homework);
    }
  }
  return output;
}

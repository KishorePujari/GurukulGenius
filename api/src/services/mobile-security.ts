import {z} from 'zod';
import {resolveTenantAccessFromToken} from './tenant-access-service.js';
import {mobileSecurity} from '../repositories/mobile-security.js';

const request=z.object({
  institutionId:z.string().uuid(),page:z.number().int().min(1).max(100000).default(1),
  token:z.string().optional(),
  change:z.union([z.object({days:z.number().int().min(1).max(7)}).strict(),
    z.object({deviceId:z.string().uuid(),blocked:z.boolean()}).strict()]).optional()
}).strict();

export async function manageMobileSecurity(token:string,body:unknown){
  const parsed=request.safeParse(body);
  if(!parsed.success)return null;
  const {institutionId,page,change}=parsed.data;
  const result=await resolveTenantAccessFromToken({token,targetInstitutionId:institutionId});
  if(!result.ok)return null;
  const actor=result.access;
  if(!actor.permissions.some(code=>code==='institution.manage'||code==='access_control.manage'))return null;
  if(!['COMPANY_CEO','SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(actor.roleCode) ||
     (actor.roleCode!=='COMPANY_CEO' && actor.tenantId!==institutionId))return null;
  return mobileSecurity(institutionId,actor,page,change);
}

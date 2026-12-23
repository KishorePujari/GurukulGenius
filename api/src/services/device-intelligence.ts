import {createHash} from 'node:crypto';
import {z} from 'zod';
import {exposed,serious} from './rollout.js';
import * as repo from '../repositories/device-intelligence.js';
import type {TenantAccessProfile} from './tenant-access-service.js';

export const reportSchema=z.object({
  institutionId:z.string().uuid(),profileId:z.string().uuid(),
  revision:z.number().int().min(0).max(2147483647).optional(),
  outcome:z.object({feature:z.enum(['liveInbox','liveTransport','nativeGps','rowSync']),success:z.boolean()}).strict().optional(),
  platform:z.enum(['android','ios']),os:z.number().int().min(1).max(200),
  maker:z.enum(['apple','xiaomi','samsung','oppo','vivo','huawei','google','other']),
  build:z.number().int().positive().max(2147483647),
  issues:z.array(z.enum([...serious,'alerts_off','alerts_limited','background_limited','data_saver',
    'sync_delayed','no_camera','no_location','no_biometrics','no_background_sync','no_media_capture']))
    .max(16).refine(values=>new Set(values).size===values.length)
}).strict().refine(r=>(r.platform==='ios')===(r.maker==='apple'));
export type DeviceReport=z.infer<typeof reportSchema>;

export async function submitDevice(access:TenantAccessProfile,r:DeviceReport){
  if(access.tenantId!==r.institutionId || access.profileId!==r.profileId ||
    !await repo.eligible(access.tenantId)) return false;
  const key=createHash('sha256').update('device:'+access.tenantId+':'+access.profileId).digest('hex');
  const target=await exposed(r);
  await repo.record(r,access.campusId,key,!!target,target===r.outcome?.feature?r.outcome?.success:undefined);
  return true;
}

let cached:Promise<Awaited<ReturnType<typeof repo.cohorts>>>|undefined;
let until=0;
export function deviceSummary(){
  if(!cached || Date.now()>=until){
    until=Date.now()+60000;
    cached=repo.cohorts().catch(()=>null);
  }
  return cached;
}
export async function deviceWarnings(){
  const issues=await repo.clusters([...serious]);
  return issues.map(issue=>'Mobile: '+issue.replaceAll('_',' '));
}

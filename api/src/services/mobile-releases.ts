import {createHash} from 'node:crypto';
import {z} from 'zod';
import * as store from '../repositories/mobile-releases.js';
import type {TenantAccessProfile} from './tenant-access-service.js';
import {canRoute} from './routing.js';

const platform=z.enum(['android','ios']);
const appId=z.string().max(180).regex(/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/);
const build=z.number().int().positive().max(2147483647);
export const client=z.object({platform,appId,build});
export const release=z.object({
  version:z.number().int().nonnegative(),platform,appId,institutionId:z.string().uuid().nullable(),
  minimum:build,latest:build,percent:z.number().int().min(0).max(100),
  storeId:z.string().regex(/^[1-9][0-9]{4,17}$/).nullable(),enabled:z.boolean(),available:z.boolean(),
  reason:z.string().trim().min(4).max(180)
}).strict().refine(r=>r.minimum<=r.latest&&(r.platform==='ios')===!!r.storeId&&(!r.enabled||r.available));
export type Release=Omit<z.infer<typeof release>,'available'>;

export async function manageReleases(actor:TenantAccessProfile,input?:z.infer<typeof release>){
  if(!canRoute(actor))throw Error('Company access required');
  if(input)await store.publish(actor,release.parse(input));
  return store.registry();
}

export async function checkRelease(device:z.infer<typeof client>,school:string,profile:string){
  const rows=await store.policies(device.platform,device.appId,school);
  const global=rows.find(r=>r.enabled&&!r.institutionId);
  const local=rows.find(r=>r.enabled&&r.institutionId);
  const offer=local??global;
  if(!offer)return;
  const minimum=Math.max(global?.minimum??1,offer.minimum);
  const required=device.build<minimum;
  const policy=global&&global.minimum>offer.latest?global:offer;
  const bucket=createHash('sha256').update([device.platform,device.appId,school,profile].join(':')).digest().readUInt32BE(0)/4294967296;
  if(!required&&(device.build>=offer.latest||bucket>=offer.percent/100))return;
  const url=device.platform==='android'?'https://play.google.com/store/apps/details?id='+device.appId:
    'https://apps.apple.com/app/id'+policy.storeId;
  return {required,minimum,latest:policy.latest,build:device.build,url};
}

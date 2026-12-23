import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {z} from 'zod';
import {env} from '../config.js';
import * as repo from '../repositories/compatibility.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {canRoute} from './routing.js';
import type {TenantAccessProfile} from './tenant-access-service.js';

const feature=z.enum(['liveInbox','liveTransport','nativeGps','diagnostics','rowSync']);
export type Feature=z.infer<typeof feature>;
const bound=z.number().int().positive().max(2147483647).nullable();
const rule=z.object({
  feature,institutionId:z.string().uuid().toLowerCase().nullable(),percent:z.number().int().min(0).max(100),
  platform:z.enum(['all','web','android','ios']),
  maker:z.enum(['all','apple','xiaomi','samsung','oppo','huawei','vivo','google','other']),
  minOS:bound,maxOS:bound,minBuild:bound,maxBuild:bound
}).strict().refine(r=>
  (!r.minOS||!r.maxOS||r.minOS<=r.maxOS) && (!r.minBuild||!r.maxBuild||r.minBuild<=r.maxBuild) &&
  (r.platform==='android'?r.maker!=='apple':r.platform==='ios'?['all','apple'].includes(r.maker):
    r.maker==='all'&&!r.minOS&&!r.maxOS&&!r.minBuild&&!r.maxBuild) &&
  !(r.platform==='web' && ['nativeGps','diagnostics'].includes(r.feature)));
const rules=z.array(rule).max(64);
export type Policy={version:number;rules:z.infer<typeof rules>;published?:string;reason?:string};
const edit=z.object({version:z.number().int().nonnegative(),reason:z.string().trim().min(4).max(180)});
export const change=z.union([edit.extend({rules}).strict(),edit.extend({restore:z.number().int().nonnegative()}).strict()]);
const secret=process.env.COMPATIBILITY_SIGNING_SECRET||env.JWT_ACCESS_SECRET;
const key=secret.length>=32?createHmac('sha256',secret).update('gg/compatibility/v1').digest():
  env.NODE_ENV==='test'?randomBytes(32):null;
export function sign(row:Omit<repo.Revision,'signature'>){
  if(!key)throw new Error('Missing compatibility signing key');
  return createHmac('sha256',key).update(JSON.stringify([row.version,row.policy,row.reason])).digest('hex');
}
const defaults:Policy={version:0,rules:[]};
export async function read(version?:number):Promise<Policy>{
  if(version===0)return defaults;
  const row=await repo.revision(version);
  if(!row){
    if(version)throw new SetupConflict('Unknown revision');
    return defaults;
  }
  const signature=Buffer.from(row.signature,'hex');
  if(signature.length!==32||!timingSafeEqual(signature,Buffer.from(sign(row),'hex')))throw Error('Invalid compatibility signature');
  return {version:row.version,rules:rules.parse(JSON.parse(row.policy)),reason:row.reason,
    published:row.published_at};
}
let cache:Promise<Policy>|undefined,until=0,last=defaults;
export function current(){
  if(!cache||Date.now()>=until){
    until=Date.now()+15000;
    cache=read().then(p=>{if(p.version>=last.version)last=p;return last;}).catch(error=>{
      if(error?.code==='42P01')return last;
      console.error('compatibility_unavailable');
      if(last.version)return last;
      throw error;
    });
  }
  return cache;
}
export function restrictions(policy:Policy,institution:string,profile:string){
  institution=institution.toLowerCase();
  return policy.rules.filter(r=>{
    if(r.institutionId && r.institutionId!==institution)return false;
    const bucket=createHash('sha256').update([institution,profile,r.feature].join(':')).digest().readUInt32BE(0)/4294967296;
    return bucket>=r.percent/100;
  }).map(({institutionId,percent,...condition})=>condition);
}
export async function runtime(institution:string,profile:string){
  const policy=await current();
  return {version:policy.version,disabled:restrictions(policy,institution,profile)};
}
export async function manage(actor:TenantAccessProfile,input?:z.infer<typeof change>){
  if(!canRoute(actor))throw Error('Company access required');
  if(input){
    const next='rules' in input?input.rules:(await read(input.restore)).rules;
    const row={version:input.version+1,policy:JSON.stringify(next),
      reason:('restore' in input?'Restore v'+input.restore+': ':'Edit: ')+input.reason};
    await repo.append(actor,{...row,signature:sign(row)},[...new Set(next.flatMap(r=>r.institutionId?[r.institutionId]:[]))]);
    last={version:row.version,rules:next};
    cache=undefined;
  }
  return {...await read(),...await repo.options(),configured:!!key};
}

import {z} from 'zod';
import {accounts,alias,directoryFor,type Directory} from './fees-gateway-service.js';
import {verifyAccount,vaultReady} from './fee-credentials.js';
import * as vault from '../repositories/fee-credentials.js';
import {AccessDenied} from './timetable.js';
import {lock} from '../repositories/enrollment.js';
import {SetupConflict,transaction} from '../repositories/onboarding.js';
import {campuses} from '../repositories/people-import.js';
import {schools} from '../repositories/timetable.js';
import {audit} from '../repositories/fees.js';
import * as repo from '../repositories/payment-routes.js';
import {resolveTenantAccessFromToken,resolveFeatureFlag,type TenantAccessProfile} from './tenant-access-service.js';

export const normalize=(v:string)=>v.trim().replace(/\s+/g,' ').toLowerCase();
export function destination(rules:repo.Rule[],directory:Directory|undefined,components:{name:string}[]){
  const ids=new Set<string>();
  for(const component of components){
    const name=normalize(component.name);
    if(!name) return;
    const find=(local:boolean,category:string)=>rules.find(r=>r.state==='Active'&&!!r.campus===local&&
      r.category===category&&r.merchant!=='inherit');
    const route=find(true,name)||find(true,'')||find(false,name)||find(false,'');
    const merchant=route?.merchant??'legacy';
    const config=directory?.get(merchant);
    if(!config||route&&route.fingerprint!==config.fingerprint) return;
    ids.add(merchant);
  }
  if(ids.size!==1) return;
  const merchant=[...ids][0],cfg=directory!.get(merchant)!;
  return {merchant,mode:cfg.mode,fingerprint:cfg.fingerprint};
}
function deny():never{throw new AccessDenied('Payment account management is not available for this scope.');}
export function accountRights(a:TenantAccessProfile){
  if(!a.permissions.includes('fees.accounts.manage')||a.disabledFeatures.has('FEES_MANAGEMENT')||
    ['PARENT','STUDENT'].includes(a.roleCode)) deny();
  return a.isCompanyRole||['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(a.roleCode);
}
const uuid=z.string().uuid();
export async function paymentAccounts(token:string,raw:string,body:unknown){
  const action=z.enum(['schools','campuses','list','propose','approve','reject','register','activate','decline','retire']).parse(raw);
  const target=action==='schools'?undefined:z.object({institutionId:uuid}).parse(body).institutionId;
  const s=target&&action!=='campuses'?z.object({institutionId:uuid,campusId:uuid}).parse(body):undefined;
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:target,targetCampusId:s?.campusId});
  if(!auth.ok) deny();
  const a=auth.access;
  const global=accountRights(a);
  if(!target) return {schools:await schools(a)};
  const allowed=await campuses(target,a.allowedCampusIds,a.roleCode==='CAMPUS_ADMIN'?a.profileId:undefined);
  if(!s) return {campuses:allowed};
  if(!allowed.some((x:{id:string})=>x.id===s.campusId)||
    !(await resolveFeatureFlag({...s,featureCode:'FEES_MANAGEMENT'})).isEnabled) deny();
  const credentials=['register','activate','decline','retire'].includes(action);
  if(credentials&&!global) deny();
  const verified=action==='register'?await verifyAccount(target,body):null;
  return transaction(async c=>{
    if(action!=='list') await lock(c,s);
    const stored=await vault.catalog(c,target);
    const directory=directoryFor(target,stored);
    if(credentials){
      let id:string;
      if(verified){
        if(directory.has(verified.name)||stored.some(x=>x.name===verified.name)||
          [...accounts().values()].some(entries=>[...entries.values()].some(x=>x.fingerprint===verified.fingerprint)))
          throw new SetupConflict('Alias or API key already registered.');
        id=await vault.save(c,target,a.accountId,verified,verified.encrypted);
      }else{
        id=z.object({id:uuid}).parse(body).id;
        if(action==='activate'&&!vaultReady()) throw new SetupConflict('Credential storage unavailable.');
        if(action==='retire') await vault.retire(c,target,id);
        else await vault.decide(c,target,id,a.accountId,action==='activate');
      }
      await audit(c,{...s,yearId:''},a,'credential_'+action,id);
      return {id};
    }
    const rows=await repo.rules(c,target,s.campusId,true);
    if(action==='list'){
      await audit(c,{...s,yearId:''},a,'accounts_view',target);
      return {global,vaultReady:vaultReady(),accounts:[...directory].map(([name,cfg])=>({name,mode:cfg.mode,suffix:cfg.suffix,
        id:global?stored.find(x=>x.name===name)?.id:undefined})),
        pending:global?stored.filter(x=>x.state==='Pending').map(({id,name,mode,suffix,maker})=>
          ({id,name,mode,suffix,reviewable:maker!==a.accountId})):[],
        categories:await repo.categories(c,target,s.campusId),
        rules:rows.map(({maker,fingerprint,...r})=>({...r,reviewable:maker!==a.accountId&&(global||!!r.campus),
          available:['inherit','blocked'].includes(r.merchant)||directory?.get(r.merchant)?.fingerprint===fingerprint}))};
    }
    let id:string;
    if(action==='propose'){
      const p=z.object({institution:z.boolean(),category:z.string().trim().max(80),merchant:alias}).parse(body);
      if(p.institution&&!global) deny();
      const config=directory?.get(p.merchant);
      if(!config&&!['inherit','blocked'].includes(p.merchant)) throw new SetupConflict('Select a configured account.');
      id=await repo.propose(c,target,p.institution?null:s.campusId,normalize(p.category),p.merchant,config?.fingerprint??null,a.accountId);
    }else{
      id=z.object({id:uuid}).parse(body).id;
      const row=rows.find(r=>r.id===id&&r.state==='Pending');
      if(!row||!row.campus&&!global||row.maker===a.accountId) deny();
      if(action==='approve'&&row.fingerprint&&directory?.get(row.merchant)?.fingerprint!==row.fingerprint)
        throw new SetupConflict('Account configuration changed. Reject and propose again.');
      await repo.review(c,target,row,a.accountId,action==='approve');
    }
    await audit(c,{...s,yearId:''},a,'accounts_'+action,id);
    return {id};
  });
}

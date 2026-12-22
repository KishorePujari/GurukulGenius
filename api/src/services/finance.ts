import {createHash} from 'node:crypto';
import {z} from 'zod';
import {db} from '../db.js';
import {AccessDenied} from './timetable.js';
import {resolveFeatureFlag,resolveTenantAccessFromToken,type TenantAccessProfile} from './tenant-access-service.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import {schools} from '../repositories/timetable.js';
import * as repo from '../repositories/finance.js';
import {directory,lookup,alias} from './fees-gateway-service.js';
import {bankRows,pull,recover} from './settlements.js';

const hash=(data:unknown)=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
function deny():never{throw new AccessDenied('Institution finance permission required.');}
export function financeRights(a:TenantAccessProfile){
  const has=(op:string)=>a.permissions.includes('fees.finance.'+op);
  if(!has('view')||a.disabledFeatures.has('FEES_MANAGEMENT')||
    !['COMPANY_CEO','COMPANY_ASSOCIATE','SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(a.roleCode)) deny();
  return {manage:has('manage'),close:has('close')};
}
type MoneyRow=Record<string,unknown>;
function sum(rows:MoneyRow[],field:string){
  const n=rows.reduce((v,r)=>v+BigInt(String(r[field]??0)),0n);
  if(!Number.isSafeInteger(Number(n))) throw new SetupConflict('Daily amount exceeds the supported reporting range.');
  return Number(n);
}
export function dashboard(raw:Awaited<ReturnType<typeof repo.snapshot>>){
  const {campuses,lines,deposits,notes,last}=raw;
  const posted=lines.filter((r:MoneyRow)=>r.posted);
  const tax=sum(posted,'tax'),fee=sum(posted,'fee');
  const totals={gross:sum(campuses,'gross'),refunds:sum(campuses,'refunds'),net:sum(campuses,'net'),
    online:sum(campuses,'online'),charges:fee-tax,tax,gatewayNet:sum(posted,'net'),
    settlements:sum(deposits.filter((r:MoneyRow)=>r.settled&&r.status==='processed'),'amount'),
    bank:sum(deposits.filter((r:MoneyRow)=>r.deposited),'bank')};
  const decorate=(row:MoneyRow)=>{
    const key=hash(row);
    const note=notes.find((n:MoneyRow)=>n.issue===key);
    return {...row,key,state:note?.state||'Open',note:note?.note||'',reviewedAt:note?.updated||null};
  };
  const items=[...lines,...deposits].filter(r=>r.issue).map(decorate);
  const open=items.filter(r=>r.state!=='Accepted').length;
  const version=hash({campuses,lines,deposits,items});
  return {totals,version,open,items,lines,deposits,campuses,last:last?{date:last.date,totals:last.snapshot.totals}:null,
    status:!last?'Open':last.version===version?'Closed':'Changed since close'};
}
const actions=z.enum(['schools','dashboard','sync','bank','note','close']);
export async function finance(token:string,raw:string,body:unknown){
  const action=actions.parse(raw);
  const scope=action==='schools'?undefined:z.object({institutionId:z.string().uuid(),day:z.string().date()}).parse(body);
  const auth=await resolveTenantAccessFromToken({token,targetInstitutionId:scope?.institutionId});
  if(!auth.ok) deny();
  const a=auth.access,access=financeRights(a);
  if(!scope) return {schools:await schools(a)};
  const {institutionId:school,day}=scope;
  if(!(await resolveFeatureFlag({institutionId:school,featureCode:'FEES_MANAGEMENT'})).isEnabled) deny();
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  if(day>today) throw new SetupConflict('Select today or an earlier day (IST).');
  if(action==='close'&&!access.close||action==='note'&&!access.manage&&!access.close) deny();
  const importing=action==='sync'||action==='bank';
  if(importing&&!access.manage) deny();
  await repo.scope(db,school,false);
  const merchants=[...await directory(db,school)].filter(([,x])=>x.mode==='live').map(([name])=>name);
  const merchant=importing?z.object({merchant:alias}).parse(body).merchant:'';
  if(importing&&!merchants.includes(merchant)) deny();
  const entries=action==='bank'?z.object({rows:bankRows}).parse(body).rows:null;
  if(entries?.some(x=>x.day!==day)) throw new SetupConflict('Import only credits for the selected bank day.');
  let batch,links;
  if(action==='sync'){
    const cfg=await lookup(school,merchant);
    if(!cfg||cfg.mode!=='live') deny();
    batch=await pull(day,cfg);
    links=await recover(cfg,await repo.unresolved(db,school,merchant,day,cfg.fingerprint));
  }
  const report=batch,verified=links;
  return transaction(async c=>{
    await repo.scope(c,school,action!=='dashboard');
    if(report&&verified){
      await repo.importGateway(c,school,merchant,report);
      await repo.link(c,school,merchant,verified);
    }
    const imported=entries?await repo.bank(c,school,merchant,entries,a.profileId):report?.lines.length;
    const view=dashboard(await repo.snapshot(c,school,day));
    const details={merchant,day,imported,version:view.version};
    if(action==='note'){
      const p=z.object({issue:z.string().length(64),state:z.enum(['Investigating','Accepted','Reopened']),
        note:z.string().trim().min(5).max(240)}).parse(body);
      if(p.state==='Accepted'&&!access.close) deny();
      if(!view.items.some(x=>x.key===p.issue)) throw new SetupConflict('Discrepancy changed. Refresh first.');
      await repo.note(c,school,day,a.profileId,p.issue,p.state,p.note);
    }
    if(action==='close'){
      const p=z.object({version:z.string().length(64),cash:z.number().int().nonnegative().safe(),note:z.string().trim().max(240)}).parse(body);
      if(day>=today||view.status==='Closed'||view.open||view.version!==p.version)
        throw new SetupConflict('Refresh and resolve open differences before closing a completed day.');
      if(p.cash!==sum(view.campuses,'cash')) throw new SetupConflict('Counted gross cash differs from cash receipts.');
      await repo.close(c,school,day,a.profileId,p.version,{...p,totals:view.totals,campuses:view.campuses,exceptions:view.items});
    }
    await repo.audit(c,school,a,action,details);
    if(action==='close'||action==='note') return {saved:true};
    return {...view,access,merchants,imported};
  });
}

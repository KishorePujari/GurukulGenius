import {createHash} from 'node:crypto';
import ExcelJS from 'exceljs';
import {z} from 'zod';
import * as repo from '../repositories/accounting.js';
import {scope,audit,snapshot} from '../repositories/finance.js';
import {transaction,SetupConflict} from '../repositories/onboarding.js';
import type {Scope} from '../repositories/books.js';
import type {Client} from '../repositories/people-import.js';
import {resolveFeatureFlag,type TenantAccessProfile} from './tenant-access-service.js';
import {dashboard} from './finance.js';
import {AccessDenied} from './timetable.js';

export function dates(month:string){
  const y=Number(month.slice(0,4))-(Number(month.slice(5))<4?1:0);
  return {start:y+'-04-01',end:(y+1)+'-03-31'};
}
const operating=(name:string)=>['Fee income','Donation income','Sponsorship income'].includes(name)||name.startsWith('Expense:');
export function statements(rows:{debit:string;credit:string;opening:string;movement:string}[]){
  const accounts=new Map<string,bigint[]>();
  for(const row of rows){
    for(const [name,sign] of [[row.debit,1n],[row.credit,-1n]] as const){
      const pair=accounts.get(name)||[0n,0n,0n];
      const nominal=operating(name);
      if(nominal){
        const retained=accounts.get('Prior surplus')||[0n,0n,0n];
        retained[0]+=sign*BigInt(row.opening);
        accounts.set('Prior surplus',retained);
      }else pair[0]+=sign*BigInt(row.opening);
      pair[sign===1n?1:2]+=BigInt(row.movement);
      accounts.set(name,pair);
    }
  }
  let result=0n,assets=0n,liabilities=0n,equity=0n,total=0n;
  const trial=[...accounts].sort(([a],[b])=>a.localeCompare(b)).map(([name,[opening,debit,credit]])=>{
    const balance=opening+debit-credit;
    total+=balance;
    const group=operating(name)?'Operating':
      name==='Prior surplus'?'Equity':name.endsWith('payable')||name==='Student credit'?'Liability':'Asset';
    if(group==='Operating')result-=balance;
    if(group==='Equity')equity-=balance;
    if(group==='Asset')assets+=balance;
    if(group==='Liability')liabilities-=balance;
    return {name,group,opening:String(opening),debit:String(debit),credit:String(credit),balance:String(balance)};
  });
  if(total!==0n||assets!==liabilities+equity+result) throw new SetupConflict('Unbalanced statement.');
  return {trial,assets:String(assets),liabilities:String(liabilities),equity:String(equity),result:String(result)};
}
export function evidence(raw:unknown){
  const p=z.object({mime:z.enum(['image/png','image/jpeg','application/pdf']),content:z.string().max(4194304).base64()}).parse(raw);
  const bytes=Buffer.from(p.content,'base64');
  const header={'image/png':'89504e470d0a1a0a','image/jpeg':'ffd8ff','application/pdf':'255044462d'}[p.mime];
  if(bytes.length<16||!bytes.subarray(0,8).toString('hex').startsWith(header)) throw new SetupConflict('Invalid attachment type.');
  return {mime:p.mime,bytes};
}
export function documentKey(){
  const key=process.env.BOOK_DOCUMENT_SECRET||'';
  if(key.length<32) throw new SetupConflict('Configure BOOK_DOCUMENT_SECRET on the server first.');
  return key;
}
export async function recurring(){
  for(const {school,campus} of await repo.due()){
    try{
      if(!(await resolveFeatureFlag({institutionId:school,campusId:campus,featureCode:'FEES_MANAGEMENT'})).isEnabled) continue;
      await transaction(async c=>{
        await scope(c,school,true);
        for(const row of await repo.generate(c,school,campus)){
          await audit(c,school,{accountId:row.maker,profileId:row.creator},'books_generated',{campus,schedule:row.id});
        }
      });
    }catch{console.error('book_schedule_failed',{school,campus});}
  }
}
export function grants(a:TenantAccessProfile){
  const has=(op:string)=>a.permissions.includes('fees.books.'+op);
  return {export:has('export'),close:has('close'),reopen:has('reopen'),documents:has('documents')};
}
export async function annual(c:Client,s:Scope,a:TenantAccessProfile,action:string,body:unknown){
  const {start,end}=dates(s.month),school=s.institutionId;
  const access=grants(a);
  const allowed:Record<string,boolean>={annual:true,close:access.close,reopen:access.reopen,backfill:access.close,export:access.export};
  if(s.campusId||!allowed[action])
    throw new AccessDenied('Institution accounting permission required.');
  if(!['annual','export'].includes(action)) await repo.yearLock(c,school);
  const missing=await repo.missing(c,s,end);
  if(action==='backfill'){
    z.object({confirmed:z.literal(true)}).parse(body);
    const key=process.env.PAYROLL_SECRET||'';
    if(key.length<32)throw new SetupConflict('Configure PAYROLL_SECRET first.');
    for(const r of missing.slice(0,50))await repo.postPayroll(c,school,r.campus,r.id,key);
    return {saved:true};
  }
  const {rows,last,holds}=await repo.annual(c,s,start,end);
  const report={start,end,...statements(rows),holds,missing:missing.length,last:last||null,locked:!!last&&last>=end};
  const version=createHash('sha256').update(JSON.stringify(report)).digest('hex');
  if(action==='annual')return {report,version};
  if(action==='export'){
    const book=new ExcelJS.Workbook();
    const t=book.addWorksheet('Trial balance');
    t.addRow([school,start,end,'INR; debit positive',report.locked?'Closed':'Draft']);
    t.addRow(['Account','Group','Opening','Debit','Credit','Closing']);
    const num=(v:string)=>{
      if(BigInt(v)>999999999999999n||BigInt(v)<-999999999999999n)throw new SetupConflict('Beyond spreadsheet precision.');
      return Number(v)/100;
    };
    for(const r of report.trial)t.addRow([r.name,r.group,...[r.opening,r.debit,r.credit,r.balance].map(num)]);
    const bs=book.addWorksheet('Balance sheet'),pl=book.addWorksheet('Income and expenditure');
    for(const sheet of [bs,pl])sheet.addRow(['Account',end,'INR']);
    for(const r of report.trial){
      if(r.group==='Operating') pl.addRow([r.name,-num(r.balance)]);
      else bs.addRow([r.name,(r.group==='Asset'?1:-1)*num(r.balance),r.group]);
    }
    pl.addRow(['Operating result',num(report.result)]);
    bs.addRow(['Current result',num(report.result),'Equity']);
    bs.addRow(['Total assets',num(report.assets)]);
    bs.addRow(['Liabilities and equity',num(report.assets)]);
    for(const sheet of book.worksheets)sheet.columns.forEach(col=>{col.width=28;col.numFmt='#,##0.00';});
    return {content:Buffer.from(await book.xlsx.writeBuffer()).toString('base64')};
  }
  const p=z.object({version:z.string(),reason:z.string().trim().min(5).max(240)}).parse(body);
  if(p.version!==version)throw new SetupConflict('Statements changed. Refresh first.');
  if(action==='reopen'){
    if(last!==end)throw new SetupConflict('Only the most recent closed year can be reopened.');
    await repo.reopen(c,school,end,a.profileId,p.reason);
  }else{
    const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
    if(end>=today||report.locked||missing.length||Object.values(holds).some(Number))
      throw new SetupConflict('Select a finished open year and clear all pending items.');
    if(last&&Number(last.slice(0,4))!==Number(start.slice(0,4)))throw new SetupConflict('Close the preceding year first.');
    for(const day of await repo.unreconciled(c,school,end)){
      if(!day.version||dashboard(await snapshot(c,school,day.day)).version!==day.version)
        throw new SetupConflict('Review and close reconciliation for '+day.day+' first.');
    }
    await repo.close(c,school,end,a.profileId,{...report,reason:p.reason});
  }
  return {saved:true};
}

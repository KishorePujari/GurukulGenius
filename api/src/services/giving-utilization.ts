import {z} from 'zod';
import type {Client} from '../repositories/people-import.js';
import type {Scope} from '../repositories/enrollment.js';
import type {TenantAccessProfile as Actor} from './tenant-access-service.js';
import {SetupConflict} from '../repositories/onboarding.js';
import {AccessDenied} from './timetable.js';
import * as books from './books.js';
import * as bills from '../repositories/books.js';
import * as funds from '../repositories/giving-utilization.js';
import * as giving from '../repositories/giving.js';

type Campaign={id:string;title:string;kind:string;received:string;reserved:string;restriction:string|null};
export function calculate(item:Campaign,rows:{category:string;committed:string;paid:string}[],awards:{status:string;amount:string}[]){
  const sum=(state:string)=>awards.filter(x=>x.status===state).reduce((n,x)=>n+BigInt(x.amount),0n);
  const concessions=sum('Approved');
  const paid=rows.reduce((n,x)=>n+BigInt(x.paid),0n);
  const committed=rows.reduce((n,x)=>n+BigInt(x.committed),0n);
  const used=paid+concessions;
  const reserved=committed-paid+sum('Pending')+BigInt(item.reserved);
  return {title:item.title,restriction:item.restriction,received:item.received,paid:String(paid),
    concessions:String(concessions),used:String(used),reserved:String(reserved),
    available:String(BigInt(item.received)-used-reserved),
    categories:rows.filter(x=>BigInt(x.paid)>0n).map(({category,paid})=>({category,paid}))};
}
export async function report(c:Client,s:Scope,item:Campaign){
  const totals=calculate(item,await funds.totals(c,s,item.id),await funds.feeAwards(c,s,item.id));
  return {...totals,updates:await giving.updates(c,s,item.id),certificates:await funds.certificates(c,s,item.id)};
}
export function permissions(a:Actor,finance:boolean){
  if(!finance)return;
  try{return books.rights(a);}catch(e){if(!(e instanceof AccessDenied))throw e;}
}
const amount=z.number().int().min(1).max(100000000000);
const note=z.string().trim().min(3).max(240);
const reference=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{1,59}$/);
export async function spend(c:Client,s:Scope,a:Actor,item:Campaign,op:string,body:unknown){
  const id=item.id;
  const day=new Date(Date.now()+19800000).toISOString().slice(0,10);
  const scope={...s,month:day.slice(0,7)};
  if(op==='certify'){
    const {certificates,updates,...summary}=await report(c,s,item);
    if(BigInt(summary.used)<=0n)throw new SetupConflict('No completed utilization to certify.');
    return funds.issue(c,s,id,a.profileId,{...summary,beneficiaries:updates.reduce((n:number,x:{beneficiaries:number})=>n+x.beneficiaries,0)});
  }
  if(op==='expense'||op==='grant'){
    const input=z.object({amount,purpose:note,bill:reference}).parse(body);
    if(input.bill.startsWith('AUTO-'))throw new SetupConflict('Use an original bill reference.');
    const grant=op==='grant';
    if(grant!==(item.kind==='Scholarship'))throw new SetupConflict('Use the correct campaign type.');
    let student:string|undefined,vendor:string,category:string;
    if(grant){
      student=z.object({student:z.string().uuid()}).parse(body).student;
      if(!(await funds.students(c,s,'',1,student)).length)throw new SetupConflict('Choose an active campus student.');
      vendor='Scholarship';category='Other';
    }else{
      const v=z.object({vendor:z.string().trim().min(2).max(100),category:books.categories}).parse(body);
      vendor=v.vendor.replace(/\s+/g,' ');category=v.category;
      if(item.restriction&&category!==item.restriction)throw new SetupConflict('Expense outside the restricted purpose.');
    }
    if(BigInt(input.amount)>BigInt((await report(c,s,item)).available))throw new SetupConflict('Not enough unallocated funds.');
    const bill=await bills.create(c,scope,a.profileId,a.accountId,{...input,vendor,category,day});
    await funds.link(c,s,id,bill,student);
    return bill;
  }
  const bill=z.object({billId:z.string().uuid()}).parse(body).billId;
  if(!await funds.linked(c,s,id,bill))throw new SetupConflict('Bill not found in campaign.');
  const current=await bills.bill(c,scope,bill);
  if(op==='reviewSpend'){
    const v=z.object({decision:z.enum(['Approved','Rejected']),reason:note}).parse(body);
    books.checkReview(current,a.accountId);
    await bills.review(c,scope,a.profileId,{...v,id:bill});
    return bill;
  }
  const v=z.object({method:z.enum(['Cash','Bank','UPI']),reference,amount}).parse(body);
  books.checkPayment(current,v.amount,day);
  return bills.transfer(c,scope,a.profileId,{...v,id:bill,day});
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {fit,unusual,intelligence,annualPeriods} from '../src/services/executive-intelligence.js';
import type {Client} from '../src/repositories/people-import.js';

test('Robust regression forecasts at the requested horizon and withholds sparse samples',()=>{
  assert.deepEqual(fit([100,110,120,130]),{estimate:140,error:0,checks:1});
  assert.equal(fit([100,110,120,130],2),null);
  assert.equal(fit([100,110,120,130,140],2)?.estimate,160);
  assert.equal(fit([1,2,95,4,5,6])?.estimate,7);
  assert.equal(fit([1,2,NaN,4]),null);
  assert.equal(unusual([9,11,10,10,11]),null);
  assert.deepEqual(unusual([9,11,10,10,35]),{actual:35,base:10});
});
const years=[2021,2022,2023,2024,2025,2026].map(y=>({id:String(y),name:String(y),start:y+'-01-01',end:y+'-12-31'}));
const year=years[5],today='2026-06-18';
test('Enrollment uses consecutive completed years and does not train on the open year',()=>{
  assert.equal(annualPeriods(years,year,today).length,5);
  assert.equal(annualPeriods(years.filter(y=>y.id!=='2024'),year,today).length,1);
});
test('Campus predictions exclude partial months, other campuses and inaccessible sources',async()=>{
  const client={query:async()=>({rows:years.map((y,i)=>({id:'a',year:y.id,students:i===5?10:100+i*10}))})} as unknown as Client;
  const months=['01','02','03','04','05','06'].map(m=>'2026-'+m);
  const row={id:'a',enrollment:{students:10,admissions:0},exams:null,fees:null,
    books:{posted:true,income:'0',expense:'0',net:'0',central:null}};
  const books=months.map((month,i)=>({id:'a',month,income:i===5?'9999999':'10000',expense:String(5000+1000*i)}));
  const run=(series:typeof books)=>intelligence(client,'school','PRINCIPAL',year,years,today,[row],
    {books:series,students:[],exams:[],fees:[]},[],months);
  const result=await run([...books,...books.map(b=>({...b,id:'b',income:'999999'}))]);
  assert.match(JSON.stringify(result),/enrollment estimate: 150/);
  assert.equal(result.insights[0].priority,'High');
  assert.match(result.insights[0].title,/2026-07 operating estimate: INR -10/);
  assert.doesNotMatch(JSON.stringify(await run(books.slice(1))),/operating estimate/);
});

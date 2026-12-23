import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {Cohort} from '../repositories/device-intelligence.js';

export const roundSchema=z.object({
  id:z.string().uuid(),percent:z.union([z.literal(0),z.literal(10),z.literal(25),z.literal(50),z.literal(100)]),
  started:z.number(),stable:z.number().nullable(),failures:z.number().int().nonnegative(),
  reports:z.number(),successes:z.number(),status:z.string()
});
type Round=z.infer<typeof roundSchema>;
export type Group=Cohort & {recovery?:Round};
export type Sample={id:string;reports:number;successes:number;schools:number;successfulSchools:number;failed:boolean;fresh:boolean;freshSuccess:boolean};
const hour=3600000;

export function admitted(r:Round|undefined,version:number,school:string,profile:string){
  if(!r?.percent||r.failures>=2||Date.now()-r.started>=2*hour)return false;
  const fraction=createHash('sha256').update(['recovery',version,school,profile].join(':')).digest().readUInt32BE(0)/4294967296;
  return fraction<r.percent/100;
}

function start(now:number,percent:Round['percent'],failures:number):Round{
  return {id:randomUUID(),percent,started:now,stable:null,failures,reports:0,successes:0,
    status:failures>=2?'Manual review':percent?'Trial started':'Cooling down'};
}

// A new ID fences off prior reports, including delayed uploads after a retry.
export function evaluate(group:Group,samples:Sample[],now:number,continuous:boolean,global:boolean,paused:boolean):Group|null{
  const r=group.recovery;
  if(!r)return {...group,recovery:start(now,0,0)};
  if(r.failures>=2)return group;
  const sample=samples.find(s=>s.id===r.id);
  const age=now-r.started;
  const retry=()=>({...group,recovery:start(now,0,r.failures+1)});
  if(r.percent&&(sample?.failed||age>=2*hour||paused))return retry();
  const enough=sample&&!sample.failed&&(r.percent?
    sample.freshSuccess&&sample.successes>=5&&sample.successfulSchools>=(global?2:1):
    sample.fresh&&sample.reports>=10&&sample.schools>=(global?2:1));
  const stable=enough&&!paused?(continuous?r.stable??now:now):null;
  if(stable!==null){
    if(!r.percent&&age>=hour)return {...group,recovery:start(now,10,r.failures)};
    if(r.percent&&now-stable>=hour/2){
      if(r.percent===100)return null;
      return {...group,recovery:start(now,r.percent===10?25:r.percent===25?50:100,r.failures)};
    }
  }
  const status=paused?'Paused':!r.percent&&age<hour?'Cooling down':stable?'Checking stability':
    r.percent?'Waiting for successful outcomes':'Waiting for healthy reports';
  return {...group,recovery:{...r,stable,reports:sample?.reports??0,successes:sample?.successes??0,status}};
}

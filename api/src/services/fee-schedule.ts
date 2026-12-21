import {z} from 'zod';
import {SetupConflict} from '../repositories/onboarding.js';

const amount=z.number().int().positive().max(100000000000);
export const schedule=z.object({
  cycle:z.enum(['Once','Monthly','Quarterly','Term','Custom']).default('Once'),
  count:z.number().int().min(1).max(12).default(1),
  dates:z.array(z.string().date()).max(12).default([]),
  amounts:z.array(amount).max(12).default([]),
  late:z.object({kind:z.enum(['Fixed','Daily']),rate:amount,cap:amount,grace:z.number().int().min(0).max(365)}).optional(),
  remind:z.number().int().min(1).max(30).optional()
});
export type Rules=z.infer<typeof schedule>;
type Line={name:string;amount:number};

function month(date:string,n:number) {
  const [y,m,d]=date.split('-').map(Number);
  const last=new Date(Date.UTC(y,m+n,0)).getUTCDate();
  return new Date(Date.UTC(y,m+n-1,Math.min(last,d))).toISOString().slice(0,10);
}

export function splitPlan(lines:Line[],due:string,r:Rules,year:{start:string;end:string}) {
  const total=lines.reduce((n,l)=>n+l.amount,0);
  const custom=r.cycle==='Custom'||r.cycle==='Term';
  const dates=custom?[due,...r.dates]:Array.from({length:r.cycle==='Once'?1:r.count},
    (_,i)=>month(due,i*(r.cycle==='Quarterly'?3:1)));
  if (dates.length>12||(r.cycle!=='Once'&&dates.length<2)||dates.some((d,i)=>d<year.start||d>year.end||i>0&&d<=dates[i-1]))
    throw new SetupConflict('Use 2 to 12 increasing instalment dates within the academic year.');
  if (r.late && r.late.cap<r.late.rate) throw new SetupConflict('Late fee cap cannot be below the rate.');
  const amounts=r.amounts.length?r.amounts:dates.map((_,i)=>Math.floor(total/dates.length)+(i<total%dates.length?1:0));
  if (amounts.length!==dates.length||amounts.some(x=>x<=0)||amounts.reduce((n,x)=>n+x,0)!==total)
    throw new SetupConflict('Enter one positive amount per date, adding up to the plan total.');
  // Allocate each component against remaining instalment capacity without floating point money.
  const left=lines.map(x=>x.amount);
  return dates.map((date,i)=>{
    let needed=amounts[i],remaining=left.reduce((n,x)=>n+x,0);
    const components=lines.map((l,j)=>{
      const capacity=left[j];
      const part=remaining?Number(BigInt(needed)*BigInt(capacity)/BigInt(remaining)):0;
      remaining-=capacity;needed-=part;left[j]-=part;
      return {name:l.name,amount:part};
    }).filter(x=>x.amount);
    return {due:date,components};
  });
}

export function lateCharge(rule:Rules['late'],days:number,charged:number) {
  if (!rule||days<=rule.grace||rule.kind==='Fixed'&&charged>0) return 0;
  return Math.max(0,Math.min(rule.rate,rule.cap-charged));
}

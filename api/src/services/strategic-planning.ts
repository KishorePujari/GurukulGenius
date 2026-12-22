import {z} from 'zod';
import {AccessDenied} from './timetable.js';

const count=z.number().int().min(0).max(1000000);
const ratio=z.number().int().min(1).max(10000);
const cost=z.number().int().min(0).max(100000000);
const budget=z.object({
  receipts:cost,perStudent:cost,teacherCost:cost,supportCost:cost,
  fixed:cost.max(100000000000),construction:cost.max(100000000000),additional:cost.max(100000000000)
}).strict();
const scenario=z.object({
  retention:z.number().min(0).max(100),intake:count,growth:z.number().min(-100).max(100),
  teacherRatio:ratio,supportRatio:ratio,opening:z.number().int().min(1).max(5),extraSeats:count,
  budget:budget.optional()
}).strict();
const id=z.string().uuid().transform(s=>s.toLowerCase());
export const request=z.object({
  institutionId:id,campusId:id,yearId:id,horizon:z.number().int().min(1).max(5),
  seats:count,teachers:count,support:count,scenarios:z.tuple([scenario,scenario])
}).strict().refine(p=>p.scenarios.every(s=>s.opening<=p.horizon&&
  (s.extraSeats||(!s.budget?.construction&&!s.budget?.additional)))&&
  Boolean(p.scenarios[0].budget)===Boolean(p.scenarios[1].budget),
  'Use the same budget mode for both options and check expansion seats and year.');

export function simulate(plan:z.infer<typeof request>,baseline:number,finance:boolean){
  if(!finance&&plan.scenarios.some(s=>s.budget))throw new AccessDenied('Budget planning unavailable');
  const paths=plan.scenarios.map(s=>{
    let students=baseline,teachers=plan.teachers,support=plan.support,cash=0;
    return Array.from({length:plan.horizon},(_,i)=>{
      const year=i+1,expanded=year>=s.opening;
      const capacity=plan.seats+(expanded?s.extraSeats:0);
      const retained=Math.round(students*s.retention/100);
      const applicants=Math.round(s.intake*(1+s.growth/100)**i);
      const demand=retained+applicants;
      students=Math.min(capacity,demand);
      const requiredTeachers=Math.ceil(students/s.teacherRatio);
      const requiredSupport=Math.ceil(students/s.supportRatio);
      const teacherHires=Math.max(0,requiredTeachers-teachers);
      const supportHires=Math.max(0,requiredSupport-support);
      teachers+=teacherHires;
      support+=supportHires;
      const result={year,capacity,demand,students,unplaced:demand-students,requiredTeachers,requiredSupport,
        teacherHires,supportHires,teachers,support};
      const b=s.budget;
      if(!b)return {...result,budget:null};
      const receipts=students*b.receipts;
      const payroll=teachers*b.teacherCost+support*b.supportCost;
      const costs=payroll+b.fixed+students*b.perStudent+(expanded?b.additional:0);
      const operating=receipts-costs;
      const investment=year===s.opening?b.construction:0;
      cash+=operating-investment;
      return {...result,budget:{receipts,payroll,costs,operating,investment,cash}};
    });
  });
  return {baseline,paths};
}

import {z} from 'zod';

export const clock=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const hours=z.object({start:clock,end:clock}).strict().refine(w=>w.start<w.end,'End time must follow start.');
const windowSchema=z.object({
  days:z.array(z.number().int().min(0).max(6)).min(1).max(7),
  start:clock,end:clock,from:z.string().date().optional(),to:z.string().date().optional()
}).strict().refine(w=>w.start<w.end&&(!w.from||!w.to||w.from<=w.to),'Check the dates and hours.');
export const policySchema=z.object({
  windows:z.array(windowSchema).max(32),
  daily:z.number().int().min(1).max(20).optional(),
  weekly:z.number().int().min(1).max(140).optional(),
  consecutive:z.number().int().min(1).max(20).optional(),
  travel:z.number().int().min(0).max(240).optional(),
  preferred:hours.optional()
}).strict();
export const subjectTarget=z.object({
  count:z.number().int().min(1).max(140),perDay:z.number().int().min(1).max(20).optional(),
  paired:z.boolean().optional(),room:z.string().trim().min(1).max(80).optional(),
  preferred:hours.optional()
}).strict();
export const pairsFit=(t:z.infer<typeof subjectTarget>)=>!t.paired||t.count%2===0&&t.perDay!==1;
export type Target=z.infer<typeof subjectTarget>;
export type Policy=z.infer<typeof policySchema>;
export type Policies=Map<string,Policy & {visiting?:boolean}>;
type Interval={start:string;end:string};
export const minutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3));
export const within=(slot:Interval,w?:Interval)=>!w||slot.start>=w.start&&slot.end<=w.end;
export function travelConflict(a:Interval,b:Interval,gap=0){
  return minutes(a.start)<minutes(b.end)+gap && minutes(b.start)<minutes(a.end)+gap;
}
export function exceedsRun(slots:Interval[],limit?:number){
  if(!limit||slots.length<=limit)return false;
  let count=0,end='';
  for(const s of [...slots].sort((a,b)=>a.start.localeCompare(b.start))){
    count=s.start===end?count+1:1;
    if(count>limit)return true;
    end=s.end;
  }
  return false;
}

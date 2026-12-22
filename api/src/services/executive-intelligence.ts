import type {Client} from '../repositories/people-import.js';
import {enrollmentHistory,type Period,type Target,type metrics} from '../repositories/executive.js';
import type {summarize} from './executive.js';

type Totals=ReturnType<typeof summarize>;
type Data=Awaited<ReturnType<typeof metrics>>;
type Insight={campus:string|null;priority:'High'|'Review'|'Plan';title:string;reason:string;action:string};
const median=(values:number[])=>{
  const sorted=[...values].sort((a,b)=>a-b);
  const mid=Math.floor(sorted.length/2);
  return (sorted[mid]+sorted[sorted.length-1-mid])/2;
};

// Theil-Sen regression limits the influence of a single unusual period.
function predict(values:number[],ahead:number){
  const slopes=values.flatMap((v,i)=>values.slice(i+1).map((w,j)=>(w-v)/(j+1)));
  const slope=median(slopes);
  const intercept=median(values.map((v,i)=>v-slope*i));
  return Math.round(intercept+slope*(values.length-1+ahead));
}
export function fit(values:number[],ahead=1){
  if(values.length<3+ahead||!values.every(Number.isFinite))return null;
  const errors=[];
  for(let i=3;i+ahead<=values.length;i++){
    errors.push(Math.abs(predict(values.slice(0,i),ahead)-values[i+ahead-1]));
  }
  return {estimate:predict(values,ahead),error:Math.round(errors.reduce((a,b)=>a+b,0)/errors.length),checks:errors.length};
}
export function unusual(values:number[]){
  if(values.length<5)return null;
  const history=values.slice(0,-1),actual=values[values.length-1];
  const base=median(history),mad=median(history.map(v=>Math.abs(v-base)));
  if(Math.abs(actual-base)<=Math.max(4.45*mad,Math.abs(base)*0.25))return null;
  return {actual,base};
}
const rupees=(v:number)=>'INR '+(v/100).toLocaleString('en-IN',{maximumFractionDigits:2});
const error=(model:{error:number;checks:number},currency=false)=>
  'Mean absolute error: '+(currency?rupees(model.error):model.error)+' across '+model.checks+' historical test(s).';

export function annualPeriods(years:Period[],year:Period,today:string){
  const periods:Period[]=[];
  let end=year.end<today?year.end:year.start;
  for(const y of years.filter(y=>y.end<=end&&y.end<today).sort((a,b)=>b.end.localeCompare(a.end))){
    const gap=(Date.parse(end)-Date.parse(y.end))/86400000;
    const length=(Date.parse(y.end)-Date.parse(y.start))/86400000;
    if(gap>75||length<290||length>400)break;
    if(gap<0)continue;
    periods.unshift(y);
    end=y.start;
    if(periods.length===7)break;
  }
  return periods;
}
const historyCache=new Map<string,{time:number;rows:Awaited<ReturnType<typeof enrollmentHistory>>}>();
async function history(c:Client,institution:string,ids:string[],years:string[]){
  if(!ids.length||years.length<4)return [];
  const key=JSON.stringify([institution,ids,years]);
  const cached=historyCache.get(key);
  if(cached&&Date.now()-cached.time<60000)return cached.rows;
  const rows=await enrollmentHistory(c,institution,ids,years);
  if(historyCache.size>=128)historyCache.delete(historyCache.keys().next().value!);
  historyCache.set(key,{time:Date.now(),rows});
  return rows;
}

export async function intelligence(c:Client,institution:string,role:string,year:Period,years:Period[],today:string,
  rows:(Totals&{id:string})[],data:Data,targets:Target[],months:string[]){
  const academic=['PRINCIPAL','VICE_PRINCIPAL','CAMPUS_ADMIN'].includes(role);
  const insights:Insight[]=[];
  const periods=annualPeriods(years,year,today);
  const series=await history(c,institution,rows.filter(r=>r.enrollment).map(r=>r.id),periods.map(y=>y.id));
  const counts=new Map(series.map(r=>[r.id+r.year,r.students]));
  const books=new Map(data.books.map(r=>[r.id+r.month,r]));
  const admissions=new Map(data.students.map(r=>[r.id+r.month,r.count]));
  const goals=new Map(targets.map(t=>[t.campusId+t.metric,t.goal]));
  const current=today.slice(0,7);
  const complete=months.filter(m=>{
    const last=new Date(m+'-01T00:00Z');
    last.setUTCMonth(last.getUTCMonth()+1,0);
    return m+'-01'>=year.start&&m<current&&last.toISOString().slice(0,10)<=year.end;
  }).slice(-10);
  const next=new Date(current+'-01T00:00Z');
  next.setUTCMonth(next.getUTCMonth()+2,0);
  const nextDay=next.toISOString().slice(0,10);
  const forecastable=year.start<=today&&nextDay<=year.end;
  const gaps=new Set<string>();
  for(const r of rows){
    const push=(priority:Insight['priority'],title:string,reason:string,action:string)=>
      insights.push({campus:r.id,priority,title,reason,action});
    if(r.enrollment){
      const values=periods.map(y=>counts.get(r.id+y.id)??NaN);
      const model=fit(values.slice(values.map(Number.isFinite).lastIndexOf(false)+1));
      if(model&&model.estimate>=0&&year.start<=today){
        const name=year.end<today?'Following year':year.name;
        const lower=model.estimate<values[values.length-1];
        push(lower?'Review':'Plan',name+' enrollment estimate: '+model.estimate,
          'Last completed year: '+values[values.length-1]+'. '+error(model),
          lower?'Check re-enrollment and transfers before changing section capacity.':
            academic?'Compare projected demand with classroom seats.':'Review staffing and space against projected demand.');
      }else gaps.add('Enrollment needs four consecutive completed academic years with records.');
      const spike=unusual(complete.map(m=>admissions.get(r.id+m)??0));
      if(spike&&Math.abs(spike.actual-spike.base)>=3)push('Review','Unusual admissions in '+complete.at(-1),
        spike.actual+' admissions versus a monthly median of '+spike.base+'.','Check intake dates, seasonality and recent bulk imports.');
    }
    if(r.books){
      const entries=complete.map(m=>books.get(r.id+m));
      const recent=entries.slice(entries.lastIndexOf(undefined)+1).filter(e=>e!=null);
      const expense=unusual(recent.map(e=>Number(e.expense)));
      if(expense)push('Review','Unusual expenses in '+complete.at(-1),
        rupees(expense.actual)+' versus a monthly median of '+rupees(expense.base)+'.',
        'Reconcile large purchases and check for missing or duplicate postings.');
      const model=forecastable?fit(recent.map(e=>Number(e.income)-Number(e.expense)),2):null;
      if(model){
        const risk=model.estimate<0?'High':model.estimate<=model.error?'Review':'Plan';
        push(risk,nextDay.slice(0,7)+' operating estimate: '+rupees(model.estimate),
          'Campus result before central costs. '+error(model,true),
          risk==='High'?'Review commitments and collection dates before approving discretionary spending.':
          risk==='Review'?'The historical error covers the projected surplus. Check upcoming payments.':'Validate planned spending against the projected surplus.');
      }else gaps.add('Operating forecasts need five consecutive posted months and a full next month in the selected year.');
    }
    if(r.fees?.invoices&&Number(r.fees.overdue)>0){
      const due=Number(r.fees.overdue),cap=goals.get(r.id+'overdue');
      const share=Math.round(100*due/Math.max(due,Number(r.fees.balance)));
      push(cap!=null&&due>cap?'High':'Review','Fee collection exposure',
        rupees(due)+' overdue ('+share+'% of outstanding fees).'+(cap!=null?' Limit: '+rupees(cap)+'.':''),
        academic?'Coordinate follow-up with the campus accounts team.':'Review aged invoices and agreed payment plans before estimating receipts.');
    }
    const goal=goals.get(r.id+'passRate')??80;
    if(r.exams?.passRate!=null&&r.exams.passRate<goal)push('Review','Learning support needed',
      r.exams.passRate.toFixed(1)+'% passed across '+r.exams.assessed+' results, below '+goal+'%.',
      academic?'Review subject-level gaps with teaching teams.':'Ask the principal for a remedial plan and review date.');
  }
  const order={High:0,Review:1,Plan:2};
  return {insights:insights.sort((a,b)=>order[a.priority]-order[b.priority]),gaps:[...gaps]};
}

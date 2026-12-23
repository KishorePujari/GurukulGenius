import type {Day} from '../repositories/ward-trends.js';

export function wardTrend(days:Day[],month:string){
  const totals={present:0,absent:0,late:0,leave:0,halfDay:0,totalMarked:0,attendancePercent:0};
  const daily=days.filter(day=>day.date.startsWith(month+'-')).map(({marked,...day})=>{
    totals.totalMarked+=marked;
    for(const key of ['present','absent','late','leave','halfDay'] as const) totals[key]+=day[key];
    return day;
  });
  if(totals.totalMarked)totals.attendancePercent=Number((((totals.present+totals.late+totals.halfDay)/totals.totalMarked)*100).toFixed(2));
  return {daily,totals};
}

import type {Client} from '../repositories/people-import.js';
import {teacherDay,type TeacherDay} from '../repositories/daily-work.js';
import type {TenantAccessProfile} from './tenant-access-service.js';
import {effective,working} from './schedule-rules.js';

export function periodsFor(day:TeacherDay){
  const {plan,teacher,lessons}=day;
  const periods = plan?effective(plan,day.day).filter(x=>x.kind==='Lesson'):[];
  const result:{campusId:string;yearId:string;sectionId:string;subjectId:string;period:number;topic:string;
    start:string;end:string;room:string;phase:string;day:string;substitute:boolean}[]=[];
  function add(section:string,subject:string,period:number,topic:string,phase:string,start='',substitute=false,end='',room=''){
    result.push({campusId:day.campus,yearId:day.year,sectionId:section,subjectId:subject,period,
      topic,phase,start,end,room,substitute,day:day.day});
  }
  for(const slot of periods){
    if(slot.teacher!==teacher)continue;
    const lesson=lessons.find(l=>l.section===slot.section&&l.subject===slot.subject&&l.period===slot.period);
    if(lesson?.state==='Missed')continue;
    const phase=lesson?.state==='Completed'?'Completed':day.time<slot.start?'Upcoming':day.time<slot.end?'Now':'Earlier';
    add(slot.section,slot.subject,slot.period,lesson?.topic||'',phase,slot.start,slot.substitute,slot.end,slot.room);
  }
  for(const l of lessons){
    if(plan&&(!working(plan,day.day,l.section)||plan.slots.some(s=>s.kind==='Lesson'&&s.section===l.section&&s.period===l.period)&&
       !periods.some(s=>s.section===l.section&&s.period===l.period)))continue;
    if(l.state==='Missed'||periods.some(x=>x.section===l.section&&x.period===l.period))continue;
    add(l.section,l.subject,l.period,l.topic,l.state);
  }
  return result;
}

export async function dailyWork(c:Client,a:TenantAccessProfile,institution:string,campus?:string|null){
  if(a.roleCode!=='TEACHER'||a.tenantId!==institution)return [];
  const campuses=a.allowedCampusIds.filter(id=>!campus||id===campus);
  const planning=a.permissions.includes('planning.teach')&&a.permissions.includes('planning.view')&&!a.disabledFeatures.has('ACADEMIC_PLANNING');
  const timetable=a.permissions.includes('timetable.view')&&!a.disabledFeatures.has('TIMETABLE');
  if(!campuses.length||(!planning&&!timetable))return [];
  const days=await teacherDay(c,institution,a.accountId,campuses,planning,timetable);
  const order=['Now','Completed','Earlier','Planned','Upcoming'];
  return days.flatMap(periodsFor).sort((x,y)=>order.indexOf(x.phase)-order.indexOf(y.phase)||
    (['Completed','Earlier'].includes(x.phase)?y.period-x.period:x.period-y.period));
}

import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';
import type {EventInput} from '../services/events.js';
import {env} from '../config.js';

export type Group=Scope & {section:string;subject:string};
const keys=(s:Group)=>[s.institutionId,s.campusId,s.yearId,s.section,s.subject];
const scope='institution_id=$1 AND campus_id=$2 AND year_id=$3 AND section=$4 AND subject=$5';
const fields=`id,subject,kind,title,description,venue,day::text,start_time::text AS time,deadline::text,capacity,consent,state,
  (day+start_time)<=timezone('Asia/Kolkata',clock_timestamp()) AS started`;

export async function create(c:Client,s:Group,author:string,p:EventInput){
  return (await c.query(`INSERT INTO lms_events(institution_id,campus_id,year_id,section,subject,author,
    kind,title,description,venue,day,start_time,deadline,capacity,consent)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
    [...keys(s),author,p.kind,p.title,p.description,p.venue,p.day,p.time,p.deadline,p.capacity,p.consent])).rows[0].id;
}
export async function calendar(c:Client,s:Group,subjects:string[],month:string,student:string|undefined,manage:boolean){
  return (await c.query(`SELECT e.*,r.status,coalesce(r.revision,0) AS revision,r.attended,
    pgp_sym_decrypt(r.award,$9) AS award,
    (SELECT count(*)::int FROM lms_event_registrations b WHERE b.institution_id=$1 AND b.campus_id=$2
      AND b.event=e.id AND b.status='Registered') AS booked
    FROM (SELECT ${fields} FROM lms_events WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3
      AND section=$4 AND subject=ANY($5::uuid[]) AND day>=$6::date AND day<$6::date+interval '1 month'
      AND (state<>'Draft' OR $8)) e
    LEFT JOIN lms_event_registrations r ON r.institution_id=$1 AND r.campus_id=$2 AND r.event=e.id AND r.student=$7
    ORDER BY e.day,e.time,e.id`,[...keys(s).slice(0,4),subjects,month+'-01',student,manage,env.STUDENT_PII_SECRET])).rows;
}
export async function lock(c:Client,s:Group,id:string){
  return (await c.query(`SELECT ${fields} FROM lms_events WHERE ${scope} AND id=$6 FOR UPDATE`,[...keys(s),id])).rows[0];
}
export async function state(c:Client,s:Group,id:string,value:string){
  await c.query(`UPDATE lms_events SET state=$7 WHERE ${scope} AND id=$6`,[...keys(s),id,value]);
}
export async function registrations(c:Client,s:Group,id:string,student?:string){
  return (await c.query(`SELECT r.student,st.full_name AS name,st.admission_number AS code,r.status,r.revision,
    r.attended,r.consent_at,pgp_sym_decrypt(r.award,$5) AS award FROM lms_event_registrations r
    JOIN students st ON st.institution_id=$1 AND st.campus_id=$2 AND st.id=r.student
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.event=$3 AND ($4::uuid IS NULL OR r.student=$4)
      AND st.is_active AND NOT st.soft_deleted AND EXISTS(SELECT FROM student_academic_details d
        WHERE d.institution_id=$1 AND d.campus_id=$2 AND d.student_id=st.id AND d.academic_year_id=$6
          AND d.campus_course_section_id=$7 AND d.is_active AND d.is_current)
    ORDER BY st.full_name,st.id`,[s.institutionId,s.campusId,id,student,env.STUDENT_PII_SECRET,s.yearId,s.section])).rows;
}
export async function count(c:Client,s:Group,id:string){
  return (await c.query(`SELECT count(*)::int AS booked FROM lms_event_registrations
    WHERE institution_id=$1 AND campus_id=$2 AND event=$3 AND status='Registered'`,
    [s.institutionId,s.campusId,id])).rows[0].booked;
}
export async function register(c:Client,s:Group,id:string,student:string,status:string,actor:string,consent:boolean){
  await c.query(`INSERT INTO lms_event_registrations(institution_id,campus_id,event,student,status,actor,revision,consent_by,consent_at)
    VALUES($1,$2,$3,$4,$5,$6,1,CASE WHEN $7 THEN $6::uuid END,CASE WHEN $7 THEN clock_timestamp() END)
    ON CONFLICT(institution_id,campus_id,event,student) DO UPDATE SET status=excluded.status,
      revision=lms_event_registrations.revision+1,actor=excluded.actor,consent_by=excluded.consent_by,
      consent_at=excluded.consent_at,updated_at=clock_timestamp()`,[s.institutionId,s.campusId,id,student,status,actor,consent]);
}
export async function result(c:Client,s:Group,id:string,student:string,attended:boolean,award:string,actor:string,
  entries:{category:string;occurred:string;title:string;description:string}[]){
  const key=env.STUDENT_PII_SECRET;
  await c.query(`UPDATE lms_event_registrations SET attended=$5,award=pgp_sym_encrypt(nullif($6,''),$7),
    revision=revision+1,updated_at=clock_timestamp() WHERE institution_id=$1 AND campus_id=$2 AND event=$3 AND student=$4`,
    [s.institutionId,s.campusId,id,student,attended,award,key]);
  await c.query(`UPDATE lms_portfolio_entries SET state='Archived' WHERE ${scope} AND student=$6 AND source_event=$7
    AND state='Published'`,[...keys(s),student,id]);
  for(const {category,occurred,...details} of entries){
    await c.query(`INSERT INTO lms_portfolio_entries(institution_id,campus_id,year_id,section,subject,student,source_event,
      author,category,occurred,details,state) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,pgp_sym_encrypt($11,$12),'Published')`,
      [...keys(s),student,id,actor,category,occurred,JSON.stringify(details),key]);
  }
}

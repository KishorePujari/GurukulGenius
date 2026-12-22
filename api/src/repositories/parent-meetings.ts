import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';

export type Group=Scope & {section:string;subject:string};
const keys=(s:Group)=>[s.institutionId,s.campusId,s.yearId,s.section,s.subject];
const scope='institution_id=$1 AND campus_id=$2 AND year_id=$3 AND section=$4 AND subject=$5';

// Serialize calendar changes even when two different slots are being booked.
export async function calendarLock(c:Client,s:Group,account:string,participant:string){
  for(const id of [account,participant].sort()){
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[s.institutionId+':ptm:'+id]);
  }
}
export async function schedule(c:Client,s:Group,account:string,teacher:string,starts:Date,ends:Date,venue:string){
  return (await c.query(`INSERT INTO lms_parent_meetings
    (institution_id,campus_id,year_id,section,subject,host,teacher,starts,ends,venue)
    SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10
    WHERE $8::timestamptz>clock_timestamp() AND NOT EXISTS(
      SELECT FROM lms_parent_meetings WHERE institution_id=$1 AND (host=$6 OR teacher=$7)
      AND state<>'Cancelled' AND starts<$9 AND ends>$8) RETURNING id`,
    [...keys(s),account,teacher,starts,ends,venue])).rows[0]?.id;
}
export async function list(c:Client,s:Group,account:string,student:string|undefined,teachers:string[],key:string){
  return (await c.query(`SELECT m.id,m.starts,m.ends,m.venue,m.state,m.revision,t.full_name AS teacher,
      st.full_name AS learner,m.starts<=clock_timestamp() AS started,
      pgp_sym_decrypt(m.record,$9)::jsonb AS summary
    FROM lms_parent_meetings m JOIN staff t ON t.id=m.teacher AND t.institution_id=$1 AND t.is_active AND NOT t.soft_deleted
    LEFT JOIN students st ON st.id=m.student AND st.institution_id=$1 AND st.campus_id=$2
    WHERE m.institution_id=$1 AND m.campus_id=$2 AND m.year_id=$3 AND m.section=$4 AND m.subject=$5
      AND (m.student IS NULL OR (st.is_active AND NOT st.soft_deleted AND EXISTS(
        SELECT FROM student_academic_details d WHERE d.institution_id=$1 AND d.campus_id=$2
          AND d.academic_year_id=$3 AND d.campus_course_section_id=$4 AND d.student_id=m.student
          AND d.is_active AND d.is_current)))
      AND m.teacher=ANY($8::uuid[]) AND (
        ($7::uuid IS NULL AND m.host=$6) OR
        ($7 IS NOT NULL AND ((m.state='Open' AND m.starts>clock_timestamp()) OR (m.parent=$6 AND m.student=$7))))
    ORDER BY m.starts,m.id`,[...keys(s),account,student,teachers,key])).rows;
}
export async function lock(c:Client,s:Group,id:string,key:string){
  return (await c.query(`SELECT host,teacher,student,parent,starts,ends,state,revision,starts<=clock_timestamp() AS started,
    pgp_sym_decrypt(record,$7)::jsonb AS summary FROM lms_parent_meetings
    WHERE ${scope} AND id=$6 FOR UPDATE`,[...keys(s),id,key])).rows[0];
}
export async function book(c:Client,s:Group,id:string,parent:string,student:string){
  return (await c.query(`UPDATE lms_parent_meetings m SET state='Booked',revision=revision+1,parent=$7,student=$8
    WHERE ${scope} AND id=$6 AND state='Open' AND starts>clock_timestamp()
      AND NOT EXISTS(SELECT FROM lms_parent_meetings b WHERE b.institution_id=$1 AND b.state='Booked'
        AND (b.parent=$7 OR b.student=$8) AND b.starts<m.ends AND b.ends>m.starts)`,
    [...keys(s),id,parent,student])).rowCount;
}
export async function cancel(c:Client,s:Group,id:string,reopen:boolean){
  return (await c.query(`UPDATE lms_parent_meetings SET revision=revision+1,
    state=CASE WHEN $7 THEN 'Open' ELSE 'Cancelled' END,
    parent=CASE WHEN $7 THEN NULL ELSE parent END,student=CASE WHEN $7 THEN NULL ELSE student END
    WHERE ${scope} AND id=$6 AND starts>clock_timestamp()`,[...keys(s),id,reopen])).rowCount;
}
export async function save(c:Client,s:Group,id:string,summary:object,key:string){
  await c.query(`UPDATE lms_parent_meetings SET state='Completed',revision=revision+1,
    record=pgp_sym_encrypt($7,$8) WHERE ${scope} AND id=$6`,[...keys(s),id,JSON.stringify(summary),key]);
}

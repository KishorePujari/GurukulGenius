import type {Client} from './people-import.js';

type Entry={studentId:string;status:string;remarks:string;inTime:string;outTime:string};
type Register={
  institutionId:string;campusId:string;yearId:string;sectionId:string;date:string;period:number;
  accountId:string;staffId:string|null;notes:string;entries:Entry[];expectedVersion?:string;requestId?:string;
};
const version='(extract(epoch from updated_at)*1000000)::bigint::text';
export async function saveRegister(c:Client,r:Register) {
  const key=[r.institutionId,r.campusId,r.sectionId,r.date,r.period];
  // Serialize the first insert as well as updates to the same register.
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[key.join(':')]);
  const current=(await c.query(`SELECT id,status,is_active,sync_request_id,taken_by_account_id,
    ${version} AS version,marked_count,present_count,absent_count,leave_count,late_count,half_day_count
    FROM attendance_sessions WHERE institution_id=$1 AND campus_id=$2 AND campus_course_section_id=$3
    AND attendance_date=$4 AND period_no=$5 FOR UPDATE`,key)).rows[0];
  if (current && r.requestId && current.sync_request_id===r.requestId && current.taken_by_account_id===r.accountId)
    return {row:current,replay:true};
  if (current?.status==='LOCKED' || current?.is_active===false ||
      (r.expectedVersion!==undefined && r.expectedVersion!==(current?.version??'0'))) return null;

  const result=await c.query(`INSERT INTO attendance_sessions
    (institution_id,campus_id,campus_course_section_id,attendance_date,period_no,academic_year_id,
     taken_by_staff_id,taken_by_account_id,status,notes,created_by,updated_by,sync_request_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,'SUBMITTED',nullif($9,''),$8,$8,$10)
    ON CONFLICT(campus_course_section_id,attendance_date,period_no) DO UPDATE SET
      taken_by_staff_id=excluded.taken_by_staff_id,taken_by_account_id=$8,status='SUBMITTED',
      notes=excluded.notes,updated_by=$8,sync_request_id=$10
    WHERE attendance_sessions.institution_id=$1 AND attendance_sessions.campus_id=$2
      AND attendance_sessions.id=$11 AND attendance_sessions.status<>'LOCKED'
    RETURNING id`,[...key,r.yearId||null,r.staffId||null,r.accountId,r.notes,r.requestId??null,current?.id??null]);
  if (!result.rowCount) return null;
  const id=result.rows[0].id;
  await c.query(`INSERT INTO attendance_entries
    (session_id,institution_id,student_id,status,in_time,out_time,remarks,marked_by_account_id,marked_at,created_by,updated_by)
    SELECT $1,$2,e."studentId",e.status,nullif(e."inTime",'')::time,nullif(e."outTime",'')::time,
      nullif(e.remarks,''),$3,now(),$3,$3 FROM jsonb_to_recordset($4::jsonb)
      AS e("studentId" uuid,status text,"inTime" text,"outTime" text,remarks text)
    ON CONFLICT(session_id,student_id) DO UPDATE SET status=excluded.status,in_time=excluded.in_time,
      out_time=excluded.out_time,remarks=excluded.remarks,marked_by_account_id=$3,marked_at=now(),
      is_active=true,updated_by=$3,updated_at=now() WHERE attendance_entries.institution_id=$2`,
    [id,r.institutionId,r.accountId,JSON.stringify(r.entries)]);
  const summary=await c.query(`UPDATE attendance_sessions s SET
    marked_count=a.total,present_count=a.present,absent_count=a.absent,leave_count=a.on_leave,
    late_count=a.late,half_day_count=a.half_day,updated_at=clock_timestamp()
    FROM (SELECT count(*) AS total,count(*) FILTER(WHERE status='PRESENT') AS present,
      count(*) FILTER(WHERE status='ABSENT') AS absent,count(*) FILTER(WHERE status='LEAVE') AS on_leave,
      count(*) FILTER(WHERE status='LATE') AS late,count(*) FILTER(WHERE status='HALF_DAY') AS half_day
      FROM attendance_entries WHERE institution_id=$2 AND session_id=$1 AND is_active) a
    WHERE s.id=$1 AND s.institution_id=$2 RETURNING s.id,${version} AS version,
    marked_count,present_count,absent_count,leave_count,late_count,half_day_count`,[id,r.institutionId]);
  return {row:summary.rows[0],replay:false};
}

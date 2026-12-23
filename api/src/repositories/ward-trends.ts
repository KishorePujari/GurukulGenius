import {db} from '../db.js';

export async function wardPeers(institution:string,section:string,from:string,to:string,student:string,client:Pick<typeof db,'query'>=db){
  const result=await client.query(`WITH classmates AS (
      SELECT DISTINCT sad.student_id
      FROM student_academic_details sad JOIN students s ON s.id=sad.student_id AND s.institution_id=$1
      WHERE sad.institution_id=$1 AND sad.campus_course_section_id=$2
        AND sad.is_current AND sad.is_active AND s.is_active AND NOT s.soft_deleted
    ), marks AS (
      SELECT e.student_id,e.status FROM attendance_sessions ses
      JOIN attendance_entries e ON e.session_id=ses.id AND e.institution_id=$1 AND e.is_active
      JOIN classmates c ON c.student_id=e.student_id
      WHERE ses.institution_id=$1 AND ses.attendance_date BETWEEN $3::date AND $4::date
    ), scores AS (
      SELECT c.student_id,coalesce(round(100.0*count(*) FILTER(WHERE m.status IN ('PRESENT','LATE','HALF_DAY'))
         /nullif(count(m.status),0),2),0) AS score
      FROM classmates c LEFT JOIN marks m ON m.student_id=c.student_id GROUP BY c.student_id
    )
    SELECT count(*)::int AS strength,
      coalesce(percentile_cont(0.5) WITHIN GROUP(ORDER BY score),0)::numeric(10,2) AS median_percent,
      coalesce(round(100.0*count(*) FILTER(WHERE score<=(SELECT score FROM scores WHERE student_id=$5))
        /nullif(count(*),0),2),0) AS my_percentile FROM scores`,
    [institution,section,from,to,student]);
  return result.rows[0] as {strength:number;median_percent:string;my_percentile:string};
}

export type Day={date:string;present:number;absent:number;late:number;leave:number;halfDay:number;marked:number};
export async function wardDays(institution:string,student:string,months:string[],client:Pick<typeof db,'query'>=db){
  const result=await client.query(`SELECT s.attendance_date::text AS date,
    count(*) FILTER(WHERE e.status='PRESENT')::int AS present,
    count(*) FILTER(WHERE e.status='ABSENT')::int AS absent,
    count(*) FILTER(WHERE e.status='LATE')::int AS late,
    count(*) FILTER(WHERE e.status='LEAVE')::int AS "leave",
    count(*) FILTER(WHERE e.status='HALF_DAY')::int AS "halfDay",
    count(*)::int AS marked
    FROM attendance_entries e JOIN attendance_sessions s ON s.id=e.session_id AND s.institution_id=e.institution_id
    JOIN unnest($3::date[]) AS months(start_date) ON s.attendance_date>=start_date
      AND s.attendance_date<start_date+interval '1 month'
    WHERE e.institution_id=$1 AND e.student_id=$2 AND e.is_active
    GROUP BY s.attendance_date ORDER BY s.attendance_date`,
    [institution,student,[...new Set(months)].map(month=>month+'-01')]);
  return result.rows as Day[];
}

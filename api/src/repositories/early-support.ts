import type {Client} from './people-import.js';
import type {Context} from './interventions.js';

type Class=Omit<Context,'student'>;
export type Source='Attendance'|'Exams'|'Assessments'|'Homework'|'Behaviour';
export type Evidence={student:string;recent:boolean;score:number;total:number;source:Source};
const keys=(s:Class)=>[s.institutionId,s.campusId,s.yearId,s.section,s.subject];

export async function observe(c:Client,s:Context,author:string,p:{area:string;outcome:string;day:string}){
  return (await c.query(`INSERT INTO planning_observations(institution_id,campus_id,year_id,section,subject,student,author,area,outcome,day)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,[...keys(s),s.student,author,p.area,p.outcome,p.day])).rows[0].id as string;
}

export async function active(c:Client,s:Class){
  return (await c.query(`SELECT student,count(*)::int AS plans FROM planning_interventions
    WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND section=$4 AND subject=$5 AND closed_at IS NULL
    GROUP BY student`,keys(s))).rows as {student:string;plans:number}[];
}

// Sources yield student, day, and a percentage. No individual marks or notes leave the repository.
const queries:Record<Source,string>={
  Attendance:`SELECT e.student_id AS student,a.attendance_date AS day,
    avg(CASE e.status WHEN 'ABSENT' THEN 0 WHEN 'HALF_DAY' THEN 50 ELSE 100 END) AS points
    FROM attendance_sessions a JOIN attendance_entries e ON e.session_id=a.id AND e.institution_id=$1 AND e.is_active
    WHERE a.institution_id=$1 AND a.campus_id=$2 AND (a.academic_year_id=$3 OR a.academic_year_id IS NULL)
      AND a.campus_course_section_id=$4 AND a.is_active AND a.status IN ('SUBMITTED','LOCKED')
      AND a.attendance_date BETWEEN $6 AND $7 AND e.status<>'LEAVE'
    GROUP BY e.student_id,a.attendance_date`,
  Exams:`SELECT mark.key AS student,(paper->>'date')::date AS day,
    100*(mark.value::text)::numeric/nullif((paper->>'max')::numeric,0) AS points
    FROM exam_cycles e CROSS JOIN LATERAL jsonb_array_elements(e.data->'papers') paper
    CROSS JOIN LATERAL jsonb_each(paper->'marks') mark
    WHERE e.institution_id=$1 AND e.campus_id=$2 AND e.academic_year_id=$3 AND e.section_id=$4
      AND e.state='Published' AND paper->>'subject'=$5::uuid::text AND jsonb_typeof(mark.value)='number'`,
  Assessments:`SELECT DISTINCT ON (r.student,r.item) r.student,(r.recorded AT TIME ZONE 'Asia/Kolkata')::date AS day,
    100.0*r.score/r.total AS points FROM lms_results r JOIN lms_items i ON i.id=r.item AND i.institution_id=$1
      AND i.campus_id=$2 AND i.year_id=$3 AND i.section=$4 AND i.subject=$5
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.year_id=$3 AND r.section=$4 AND r.subject=$5
      AND i.kind='Assessment' AND i.state='Published' AND r.total>0 AND r.score IS NOT NULL
    ORDER BY r.student,r.item,r.attempt DESC`,
  Homework:`SELECT st.id AS student,(h.due_at AT TIME ZONE 'Asia/Kolkata')::date AS day,
    CASE WHEN EXISTS(SELECT FROM homework_submissions hs WHERE hs.homework_id=h.id AND hs.student_id=st.id
      AND hs.is_active AND hs.status IN ('SUBMITTED','RESUBMITTED','EVALUATED')) THEN 100 ELSE 0 END AS points
    FROM homework h CROSS JOIN unnest($9::uuid[]) st(id)
    WHERE h.institution_id=$1 AND h.campus_id=$2 AND (h.academic_year_id=$3 OR h.academic_year_id IS NULL)
      AND (h.recipients IS NULL OR st.id=ANY(h.recipients)) AND h.section_id=$4 AND h.subject_id=$5 AND h.is_active AND h.status IN ('PUBLISHED','CLOSED')
      AND h.submission_mode<>'PRACTICE' AND h.due_at>=($6::date::timestamp AT TIME ZONE 'Asia/Kolkata') AND h.due_at<now()
      AND h.due_at<(($7::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')`,
  Behaviour:`SELECT student,day,min(CASE WHEN outcome='Needs support' THEN 0 ELSE 100 END) AS points
    FROM planning_observations WHERE institution_id=$1 AND campus_id=$2 AND year_id=$3 AND section=$4 AND subject=$5
      AND day BETWEEN $6 AND $7 GROUP BY student,day`
};

export async function evidence(c:Client,s:Class,students:string[],sources:Source[],from:string,to:string,split:string){
  const rows:Evidence[]=[];
  for(const source of sources){
    const result=await c.query(`WITH observations AS (${queries[source]})
      SELECT student::text AS student,day>=$8::date AS recent,round(avg(points))::int AS score,count(*)::int AS total
      FROM observations WHERE day BETWEEN $6::date AND $7::date AND student::text=ANY($9::uuid[]::text[])
      AND points IS NOT NULL AND $5::uuid IS NOT NULL GROUP BY 1,2`,[...keys(s),from,to,split,students]);
    for(const row of result.rows)rows.push({...row,source});
  }
  return rows;
}

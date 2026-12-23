import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import type {Resource} from '../services/library-reading.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
const scope='institution_id=$1 AND campus_id=$2';
export type Reader={manage:boolean;student?:string;staff?:string};
const params=(s:Scope,r:Reader)=>[...keys(s),r.manage,r.student??null,r.staff??null];

// Reuse the same predicate for listings, reading lists, and the actual file.
const visible=`r.active AND ($3::boolean OR r.audience='Campus'
  OR (r.audience='Staff' AND $5::uuid IS NOT NULL)
  OR (r.audience='Section' AND EXISTS (
    SELECT FROM student_academic_details d JOIN institution_academic_years y ON y.id=d.academic_year_id
      AND y.institution_id=$1 AND y.is_active AND y.is_current
    JOIN campus_course_sections cs ON cs.id=d.campus_course_section_id AND cs.campus_id=$2 AND cs.is_active
    WHERE d.student_id=$4 AND d.institution_id=$1 AND d.campus_id=$2 AND d.is_current AND d.is_active
      AND d.campus_course_section_id=r.section_id)))`;
export async function list(c:Client,s:Scope,r:Reader,tab:string,q:string,page:number,format='All') {
  const digital=tab==='Digital';
  const source=digital?'library_titles t':`library_reading a
    JOIN library_titles t ON t.id=a.title_id AND t.institution_id=a.institution_id AND t.campus_id=a.campus_id
    JOIN students st ON st.id=a.student_id AND st.institution_id=$1 AND st.campus_id=$2 AND st.is_active AND NOT st.soft_deleted`;
  const reading=digital?`LEFT JOIN library_reading a ON a.title_id=t.id AND a.institution_id=$1
    AND a.campus_id=$2 AND a.student_id=$4`:'';
  const where=digital?'r.title_id IS NOT NULL':`($3 OR a.student_id=$4) AND `+
    (tab==='Recommended'?'a.recommendation IS NOT NULL':'a.percentage IS NOT NULL');
  return (await c.query(`SELECT t.id,t.title,t.author,r.audience,r.section_id AS section,
      CASE WHEN r.document IS NOT NULL THEN 'PDF' WHEN r.url IS NOT NULL THEN 'Link' END AS format,
      a.percentage,coalesce(a.revision,0) AS revision,a.recommendation,a.completed_at AS completed
      ${digital?'':',st.full_name AS reader,st.admission_number AS admission'}
    FROM ${source} ${reading}
    LEFT JOIN library_resources r ON r.institution_id=$1 AND r.campus_id=$2 AND r.title_id=t.id AND ${visible}
    WHERE t.institution_id=$1 AND t.campus_id=$2 AND ${where}
      AND ($8='All' OR ($8='PDF' AND r.document IS NOT NULL) OR ($8='Link' AND r.url IS NOT NULL))
      AND strpos(lower(concat_ws(' ',t.title,t.author${digital?'':',st.full_name,st.admission_number'})),lower($6))>0
    ORDER BY ${digital?'lower(t.title)':'a.updated_at DESC,a.student_id'},t.id LIMIT 26 OFFSET $7`,
    [...params(s,r),q,(page-1)*25,format])).rows;
}
export async function open(c:Client,s:Scope,r:Reader,book:string) {
  const item=(await c.query(`SELECT r.url,encode(r.document,'base64') AS pdf FROM library_resources r
    WHERE r.institution_id=$1 AND r.campus_id=$2 AND r.title_id=$6 AND ${visible}`,[...params(s,r),book])).rows[0];
  if (item) await c.query(`INSERT INTO library_usage(institution_id,campus_id,title_id,opens) VALUES($1,$2,$3,1)
    ON CONFLICT(institution_id,campus_id,title_id) DO UPDATE SET opens=library_usage.opens+1`,[...keys(s),book]);
  return item;
}
export async function resource(c:Client,s:Scope,p:Resource,actor:string) {
  return (await c.query(`INSERT INTO library_resources(institution_id,campus_id,title_id,audience,section_id,url,document,updated_by)
    SELECT $1,$2,id,$4,$5,$6,$7,$8 FROM library_titles WHERE ${scope} AND id=$3
    ON CONFLICT(institution_id,campus_id,title_id) DO UPDATE SET audience=$4,section_id=$5,url=$6,document=$7,
      updated_by=$8,updated_at=now(),active=true`,
    [...keys(s),p.book,p.audience,p.section,p.url,p.pdf?Buffer.from(p.pdf,'base64'):null,actor])).rowCount;
}
export async function hide(c:Client,s:Scope,book:string,actor:string) {
  return (await c.query(`UPDATE library_resources SET active=false,updated_at=now(),updated_by=$4
    WHERE ${scope} AND title_id=$3 AND active`,[...keys(s),book,actor])).rowCount;
}
export async function progress(c:Client,s:Scope,book:string,student:string,percent:number,revision:number) {
  return (await c.query(`INSERT INTO library_reading(institution_id,campus_id,title_id,student_id,percentage,revision,started_at,completed_at)
    SELECT $1,$2,id,$4,$5::smallint,1,now(),CASE WHEN $5::smallint=100 THEN now() END FROM library_titles WHERE ${scope} AND id=$3
    ON CONFLICT(institution_id,campus_id,student_id,title_id) DO UPDATE SET percentage=$5::smallint,
      revision=library_reading.revision+1,updated_at=now(),started_at=coalesce(library_reading.started_at,now()),
      completed_at=CASE WHEN $5::smallint=100 THEN coalesce(library_reading.completed_at,now()) END
    WHERE library_reading.revision=$6`,[...keys(s),book,student,percent,revision])).rowCount;
}
export async function current(c:Client,s:Scope,book:string,student:string) {
  return (await c.query(`SELECT percentage,revision FROM library_reading WHERE ${scope} AND title_id=$3 AND student_id=$4`,
    [...keys(s),book,student])).rows[0]??{revision:0,percentage:null};
}
export async function recommend(c:Client,s:Scope,book:string,student:string,reason:string,actor:string) {
  return (await c.query(`INSERT INTO library_reading(institution_id,campus_id,title_id,student_id,recommendation,recommended_by,recommended_at)
    SELECT $1,$2,id,$4,$5,$6,now() FROM library_titles WHERE ${scope} AND id=$3
    ON CONFLICT(institution_id,campus_id,student_id,title_id) DO UPDATE SET
      recommendation=$5,recommended_by=$6,recommended_at=now(),updated_at=now()`,
    [...keys(s),book,student,reason,actor])).rowCount;
}
export async function report(c:Client,s:Scope,q:string,page:number) {
  return (await c.query(`WITH titles AS (
    SELECT id,title,author FROM library_titles WHERE ${scope} AND strpos(lower(title||' '||author),lower($3))>0
    ORDER BY lower(title),id LIMIT 26 OFFSET $4
  ) SELECT t.title,t.author,i.copies,l.issued,l.outstanding,l.overdue,l.waiting,l.fines,
      coalesce(u.opens,0) AS opens,a.readers,a.completed
    FROM titles t LEFT JOIN library_usage u ON u.institution_id=$1 AND u.campus_id=$2 AND u.title_id=t.id
    CROSS JOIN LATERAL (SELECT count(*) AS copies FROM library_copies WHERE ${scope} AND title_id=t.id) i
    CROSS JOIN LATERAL (SELECT count(issued) AS issued,count(*) FILTER(WHERE state='Issued') AS outstanding,
      count(*) FILTER(WHERE state='Issued' AND due<(now() AT TIME ZONE 'Asia/Kolkata')::date) AS overdue,
      count(*) FILTER(WHERE state='Waiting') AS waiting,coalesce(sum(fine) FILTER(WHERE settlement IS NULL),0) AS fines
      FROM library_loans WHERE ${scope} AND title_id=t.id) l
    CROSS JOIN LATERAL (SELECT count(percentage) AS readers,count(completed_at) AS completed
      FROM library_reading WHERE ${scope} AND title_id=t.id) a ORDER BY lower(t.title),t.id`,[...keys(s),q,(page-1)*25])).rows;
}

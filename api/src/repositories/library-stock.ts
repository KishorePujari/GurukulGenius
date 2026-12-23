import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId];
const where='institution_id=$1 AND campus_id=$2';
const copies=`FROM library_copies b JOIN library_titles t ON t.id=b.title_id AND t.institution_id=$1 AND t.campus_id=$2
  LEFT JOIN library_loans l ON l.institution_id=$1 AND l.campus_id=$2 AND l.copy_id=b.id AND l.state='Issued'
  WHERE b.institution_id=$1 AND b.campus_id=$2`;
export async function scan(c:Client,s:Scope,barcode:string){
  return (await c.query(`SELECT b.id,b.title_id AS book,b.barcode,b.shelf,t.title,coalesce(l.state,b.status) AS status,
    l.id AS loan,l.due::text,l.renewals,l.rules,(now() AT TIME ZONE 'Asia/Kolkata')::date-l.due AS late
    ${copies} AND b.barcode=$3`,[...keys(s),barcode])).rows[0];
}
export async function start(c:Client,s:Scope,actor:string){
  const id=(await c.query(`INSERT INTO library_counts(institution_id,campus_id,started_by)
    VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id`,[...keys(s),actor])).rows[0]?.id;
  if(!id)return;
  await c.query(`INSERT INTO library_count_lines(institution_id,campus_id,session_id,copy_id,barcode,title,shelf,expected)
    SELECT $1,$2,$3,b.id,b.barcode,t.title,b.shelf,coalesce(l.state,b.status) ${copies}`,[...keys(s),id]);
  return id as string;
}
export async function sessions(c:Client,s:Scope,page:number){
  return (await c.query(`SELECT id,started,closed FROM library_counts WHERE ${where}
    ORDER BY started DESC,id LIMIT 26 OFFSET $3`,[...keys(s),(page-1)*25])).rows;
}
export async function session(c:Client,s:Scope,id:string){
  return (await c.query(`SELECT started,closed FROM library_counts WHERE ${where} AND id=$3`,[...keys(s),id])).rows[0];
}
export async function mark(c:Client,s:Scope,id:string,actor:string,barcode:string,observed:string){
  return (await c.query(`UPDATE library_count_lines SET observed=$4,seen_at=clock_timestamp(),seen_by=$5
    WHERE ${where} AND session_id=$3 AND barcode=$6 RETURNING title,expected`,
    [...keys(s),id,observed,actor,barcode])).rows[0];
}
export async function close(c:Client,s:Scope,id:string,actor:string){
  await c.query(`UPDATE library_counts SET closed=clock_timestamp(),closed_by=$4 WHERE ${where} AND id=$3 AND closed IS NULL`,
    [...keys(s),id,actor]);
}
export async function review(c:Client,s:Scope,id:string,page:number,filter:string){
  const args=[...keys(s),id];
  const source=`FROM library_count_lines WHERE ${where} AND session_id=$3`;
  const problem=`((observed IS NULL AND expected IN ('Active','Damaged')) OR
    (observed IS NOT NULL AND expected IN ('Lost','Issued')) OR observed='Damaged' OR
    (expected='Damaged' AND observed='Found'))`;
  const totals=(await c.query(`SELECT count(*) AS total,count(observed) AS scanned,
    count(*) FILTER(WHERE observed IS NULL AND expected IN ('Active','Damaged')) AS missing,
    count(*) FILTER(WHERE expected='Issued') AS issued,count(*) FILTER(WHERE ${problem}) AS discrepancies
    ${source}`,args)).rows[0];
  const rows=(await c.query(`SELECT barcode,title,shelf,expected,observed,seen_at ${source}
    AND ($4='All' OR ($4='Review' AND ${problem}) OR ($4='Missing' AND observed IS NULL AND expected IN ('Active','Damaged')))
    ORDER BY barcode LIMIT 26 OFFSET $5`,[...args,filter,(page-1)*25])).rows;
  return {totals,items:rows.slice(0,25),more:rows.length>25};
}

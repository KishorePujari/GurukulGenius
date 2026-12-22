import type {Client} from './people-import.js';
import type {Context} from './alumni.js';
import {env} from '../config.js';

export async function list(c:Client,s:Context,view:string,search:string,page:number){
  const root=[s.institutionId,s.campusId,page*20];
  const person=[...root,s.account,s.student];
  const secret=env.STUDENT_PII_SECRET;
  switch(view){
    case 'Directory':
    case 'Reviews':
      return (await c.query(`SELECT m.id,m.batch,m.profession,m.mentor,st.full_name AS name,m.account=$4 AS mine
        FROM career_members m JOIN students st ON st.institution_id=$1 AND st.campus_id=$2 AND st.id=m.student
        WHERE m.institution_id=$1 AND m.campus_id=$2 AND NOT st.soft_deleted AND NOT st.is_active
          AND (CASE WHEN $5 THEN m.state='Pending' ELSE m.state='Approved' AND m.listed END)
          AND strpos(lower(st.full_name||' '||m.profession||' '||m.batch::text),lower($6))>0
        ORDER BY m.batch DESC,st.full_name,m.id LIMIT 21 OFFSET $3`,[...root,s.account,view==='Reviews',search])).rows;
    case 'Network':
      return (await c.query(`SELECT e.id,e.kind,e.state,e.sender=$4 AS mine,
        CASE WHEN e.sender=$4 THEN mentor.full_name WHEN e.kind='Connection' OR $6 THEN sender.full_name ELSE 'Learner' END AS name,
        pgp_sym_decrypt(e.question,$7) AS question,
        CASE WHEN $6 OR e.state='Answered' OR m.account=$4 THEN pgp_sym_decrypt(e.answer,$7) END AS answer
        FROM career_exchanges e JOIN career_members m ON m.institution_id=$1 AND m.campus_id=$2 AND m.id=e.recipient
        JOIN students sender ON sender.institution_id=$1 AND sender.campus_id=$2 AND sender.id=e.student
        JOIN students mentor ON mentor.institution_id=$1 AND mentor.campus_id=$2 AND mentor.id=m.student
        WHERE e.institution_id=$1 AND e.campus_id=$2 AND (
          ($6 AND e.state IN ('Review','Moderation') AND e.sender<>$4 AND m.account<>$4)
          OR (e.sender=$4 AND e.student=$5) OR (m.account=$4 AND m.student=$5 AND e.state NOT IN ('Review','Declined')))
        ORDER BY e.created_at DESC,e.id LIMIT 21 OFFSET $3`,[...person,s.manage,secret])).rows;
    case 'Timeline':
      return (await c.query(`SELECT id,day::text,pgp_sym_decrypt(details,$6)::jsonb AS details FROM career_milestones
        WHERE institution_id=$1 AND campus_id=$2 AND account=$4 AND student=$5
        ORDER BY day DESC,id LIMIT 21 OFFSET $3`,[...person,secret])).rows;
    case 'Applications':
      return (await c.query(`SELECT a.id,p.kind,p.title,p.organization,a.state,st.full_name AS name,
        pgp_sym_decrypt(a.statement,$7) AS statement FROM career_applications a
        JOIN career_posts p ON p.institution_id=$1 AND p.campus_id=$2 AND p.id=a.post
        JOIN students st ON st.institution_id=$1 AND st.campus_id=$2 AND st.id=a.student
        WHERE a.institution_id=$1 AND a.campus_id=$2 AND (CASE WHEN $6 THEN a.account<>$4 ELSE a.account=$4 AND a.student=$5 END)
        AND strpos(lower(st.full_name||' '||p.title||' '||a.state),lower($8))>0
        ORDER BY a.updated_at DESC,a.id LIMIT 21 OFFSET $3`,[...person,s.manage,secret,search])).rows;
    default:
      return (await c.query(`SELECT p.id,p.title,p.organization,p.kind,p.description,p.deadline::text,
        p.closed OR p.deadline<timezone('Asia/Kolkata',now())::date AS expired,a.state
        FROM career_posts p LEFT JOIN career_applications a ON a.institution_id=$1 AND a.campus_id=$2
          AND a.post=p.id AND a.account=$4 AND a.student=$5
        WHERE p.institution_id=$1 AND p.campus_id=$2 AND ($6 OR (NOT p.closed AND p.deadline>=timezone('Asia/Kolkata',now())::date))
          AND strpos(lower(p.organization||' '||p.title||' '||p.kind),lower($7))>0
        ORDER BY expired,p.deadline,p.id LIMIT 21 OFFSET $3`,[...person,s.manage,search])).rows;
  }
}

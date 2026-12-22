import type {Client} from './people-import.js';
import type {Scope} from './timetable.js';

const keys=(s:Scope)=>[s.institutionId,s.campusId,s.yearId];
const scope='institution_id=$1 AND campus_id=$2 AND year_id=$3';
export async function groups(c:Client,s:Scope){
  return (await c.query(`SELECT id,name,kind,description,coalesce(total,0)::int AS points FROM lms_groups
    LEFT JOIN (SELECT house,sum(delta) AS total FROM lms_house_points WHERE ${scope} GROUP BY house) p ON p.house=id
    WHERE ${scope} ORDER BY points DESC,name,id`,keys(s))).rows;
}
export async function members(c:Client,s:Scope,students:string[]){
  return (await c.query(`SELECT student,group_id AS id,kind,leadership,version FROM lms_group_members
    WHERE ${scope} AND student=ANY($4::uuid[])`,[...keys(s),students])).rows;
}
export async function create(c:Client,s:Scope,p:{kind:string;name:string;description:string}){
  return (await c.query(`INSERT INTO lms_groups(institution_id,campus_id,year_id,kind,name,description)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id`,[...keys(s),p.kind,p.name,p.description])).rows[0]?.id;
}
export async function find(c:Client,s:Scope,ids:string[]){
  return (await c.query(`SELECT id,kind FROM lms_groups WHERE ${scope} AND id=ANY($4::uuid[])`,[...keys(s),ids])).rows;
}
export async function membership(c:Client,s:Scope,student:string,previous:string|undefined,id:string,kind:string,role:string,remove:boolean){
  if(previous)await c.query(`DELETE FROM lms_group_members WHERE ${scope} AND student=$4 AND group_id=$5`,[...keys(s),student,previous]);
  if(!remove)await c.query(`INSERT INTO lms_group_members(institution_id,campus_id,year_id,student,group_id,kind,leadership)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[...keys(s),student,id,kind,role]);
}
export async function points(c:Client,s:Scope,actor:string,house:string,delta:number,reason:string,request:string,contest?:string){
  return (await c.query(`INSERT INTO lms_house_points(institution_id,campus_id,year_id,actor,house,delta,reason,request,contest)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`,[...keys(s),actor,house,delta,reason,request,contest])).rowCount;
}
export async function ledger(c:Client,s:Scope){
  return (await c.query(`SELECT house,delta,reason,recorded FROM lms_house_points WHERE ${scope}
    ORDER BY recorded DESC LIMIT 50`,keys(s))).rows;
}
export async function schedule(c:Client,s:Scope,p:{title:string;day:string;houses:string[]}){
  return (await c.query(`INSERT INTO lms_house_contests(institution_id,campus_id,year_id,title,day,houses)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id`,[...keys(s),p.title,p.day,p.houses])).rows[0]?.id;
}
export async function contests(c:Client,s:Scope,id?:string){
  return (await c.query(`SELECT id,title,day::text,houses,scores,revision FROM lms_house_contests WHERE ${scope}
    AND ($4::uuid IS NULL OR id=$4) ORDER BY day DESC,title`+(id?' FOR UPDATE':''),[...keys(s),id])).rows;
}
export async function score(c:Client,s:Scope,id:string,scores:number[]){
  await c.query(`UPDATE lms_house_contests SET scores=$5,revision=revision+1 WHERE ${scope} AND id=$4`,
    [...keys(s),id,JSON.stringify(scores)]);
}

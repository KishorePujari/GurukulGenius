import {db} from '../db.js';

export type Recommendation='Hidden'|'Optional'|'Conditional'|'Required';
export type Field={
  fieldKey:string;label:string;inputType:string;stage:string;sensitive:boolean;
  regions:string[];recommendation:Recommendation;overrides:Record<string,Recommendation>;
};
export type Template={
  code:string;title:string;version:number;aliases:string[];guidance:string;sourceUrl:string;
};
export async function catalogue(client:Pick<typeof db,'query'>=db){
  const templates=await client.query(`SELECT code,title,version,aliases,guidance,source_url AS "sourceUrl"
      FROM student_registration_templates ORDER BY code='IN' DESC,title`);
  const fields=await client.query(`SELECT f.field_key AS "fieldKey",f.label,f.input_type AS "inputType",f.stage,
      f.sensitive,f.regions,f.recommendation,
      coalesce(jsonb_object_agg(o.code,o.recommendation) FILTER (WHERE o.code IS NOT NULL),'{}') AS overrides
      FROM student_registration_fields f LEFT JOIN student_registration_overrides o USING(field_key)
      GROUP BY f.field_key ORDER BY f.field_key`);
  const rows=templates.rows as Template[];
  if(!rows.some(t=>t.code==='IN')||!fields.rowCount)throw Error('Student registration catalogue unavailable');
  return {templates:rows,fields:fields.rows as Field[]};
}
export async function campusState(institution:string,campus:string,client:Pick<typeof db,'query'>=db){
  const result=await client.query(
    'SELECT state FROM campuses WHERE institution_id=$1 AND id=$2 AND is_active',[institution,campus]);
  return result.rows[0] as {state:string|null}|undefined;
}

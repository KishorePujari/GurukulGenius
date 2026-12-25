import {env} from '../config.js';
import type {Client} from './people-import.js';
import type {Scope} from './enrollment.js';
import {SetupConflict} from './onboarding.js';

export async function registrationBoards(c:Client,id:string){
  return c.query(`SELECT b.id,b.board_name FROM product_boards b
    JOIN institution_enabled_boards e ON e.board_id=b.id
    WHERE e.institution_id=$1 AND e.is_enabled AND b.is_active
    ORDER BY b.sort_order,b.board_name`,[id]);
}
export async function defaultBoard(c:Client,id:string){
  const {rows}=await registrationBoards(c,id);
  return rows.length===1?rows[0].id as string:'';
}

export type Submission={revision:number;answers:Record<string,string>;labels:Record<string,string>};
export async function storeRegistration(c:Client,s:Scope,id:string,entry?:Submission){
  if(!entry?.revision)return;
  if(env.STUDENT_PII_SECRET.trim().length<32)throw new SetupConflict('Student data protection is unavailable.');
  const result=await c.query(`INSERT INTO student_registration_answers
    (institution_id,campus_id,student_id,revision,answers_cipher)
    SELECT institution_id,campus_id,id,$4,pgp_sym_encrypt($5,$6,'cipher-algo=aes256')
    FROM students WHERE institution_id=$1 AND campus_id=$2 AND id=$3
    ON CONFLICT(institution_id,campus_id,student_id) DO UPDATE SET
      revision=excluded.revision,answers_cipher=excluded.answers_cipher,updated_at=now()`,
    [s.institutionId,s.campusId,id,entry.revision,JSON.stringify(entry),env.STUDENT_PII_SECRET]);
  if(!result.rowCount)throw new SetupConflict('Student registration scope changed.');
}

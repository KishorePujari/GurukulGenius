import {z} from 'zod';
import {db} from '../src/db.js';
import {transaction} from '../src/repositories/onboarding.js';
import {archiveOne} from '../src/repositories/managed-evidence.js';

const school=z.string().uuid().parse(process.argv[2]);
const apply=process.argv[3]==='--apply';
try{
  for(const kind of ['book_documents','governance_events','quality_reviews'] as const){
    const counts=await db.query(`SELECT count(*) AS records,coalesce(sum(octet_length(encrypted)),0) AS bytes
      FROM ${kind} WHERE institution_id=$1 AND encrypted IS NOT NULL`,[school]);
    console.log(kind,counts.rows[0]);
    if(apply)for(let i=0;i<100;i++){
      if(!await transaction(c=>archiveOne(c,school,kind)))break;
    }
  }
}finally{await db.end();}

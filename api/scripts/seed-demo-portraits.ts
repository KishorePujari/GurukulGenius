import 'dotenv/config';
import sharp from 'sharp';
import {db} from '../src/db.js';
import {transaction} from '../src/repositories/onboarding.js';
import {saveFile} from '../src/services/managed-files.js';
import {register} from '../src/repositories/storage.js';

// Input sheets: 7x7 alternating primary portraits and 6x6 age-banded portraits.
async function tiles(file:string,n:number){
  const img=sharp(file);
  const {width,height}=await img.metadata();
  if(!width||width!==height)throw Error('Square sheet required');
  const size=Math.floor(width/n)-4;
  return Promise.all(Array.from({length:n*n},(_,i)=>img.clone().extract({
    left:Math.round(i%n*width/n)+2,top:Math.round(Math.floor(i/n)*height/n)+2,
    width:size,height:size}).jpeg({quality:88}).toBuffer()));
}
async function main(){
  const [primary,other,section,mode]=process.argv.slice(2);
  if(!['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL!).hostname)||
    process.env.NODE_ENV==='production'||(process.env.FILE_STORAGE_PROVIDER||'LOCAL_FS')!=='LOCAL_FS'||
    !section||!['fill','change-first'].includes(mode))throw Error('Local fixtures only');
  const young=await tiles(primary,7),ages=await tiles(other,6);
  await transaction(async c=>{
    const rows=(await c.query(`SELECT s.id,s.institution_id,s.campus_id,s.profile_photo_url,p.id actor,
      extract(year from age(s.date_of_birth)) years,s.gender,d.roll_number
      FROM students s JOIN institutions i ON i.id=s.institution_id
      JOIN student_academic_details d ON d.student_id=s.id AND d.institution_id=i.id AND d.campus_id=s.campus_id
      JOIN auth_profiles p ON p.institution_id=i.id AND p.display_name='Super Admin Test' AND p.is_active
      WHERE (i.code,i.name) IN (('GIS','Gurukul International School'),('GURU','Gurukul Genius Demo School'))
      AND s.student_email='student'||substr(s.admission_number,4)||'@'||lower(i.code)||'.invalid'
      AND s.admission_number ~ '^ADM[0-9]+$' AND s.student_unique_id LIKE i.code||'-%'
      AND d.is_current AND d.is_active AND s.is_active AND NOT s.soft_deleted
      AND ($1='all' OR d.campus_course_section_id::text=$1)
      ORDER BY i.code,d.campus_course_section_id,d.roll_number FOR UPDATE OF s`,[section])).rows;
    if(!rows.length||rows.length!==new Set(rows.map(r=>r.id)).size)throw Error('Check fixture scope');
    const refs=new Map<string,Awaited<ReturnType<typeof saveFile>>>();
    let count=0;
    for(const [i,r] of rows.entries()){
      const {institution_id:school,campus_id:campus,actor}=r;
      const path='/uploads/student-photos/'+r.id+'.jpg';
      const change=mode==='change-first';
      if(change&&(section==='all'||i>0||r.profile_photo_url!==path))continue;
      if(!change&&r.profile_photo_url)continue;
      const idx=Math.floor(i/2)%25*2+Number(r.gender==='MALE');
      const bytes=change?ages[4+idx%2]:r.years<9?(young[idx]??ages[1]):ages[(r.years<13?12:24)+idx%12];
      const key=school+':'+Buffer.from(bytes).toString('base64');
      const ref=refs.get(key);
      if(ref)await register(c,ref,path,actor,bytes.length,campus,async()=>{throw Error('Missing portrait');});
      else refs.set(key,await saveFile(school,actor,path,bytes,c,campus));
      await c.query('UPDATE students SET profile_photo_url=$4,updated_at=now() WHERE institution_id=$1 AND campus_id=$2 AND id=$3',[school,campus,r.id,path]);
      await c.query(`INSERT INTO audit_logs(tenant_institution_id,event_code,event_status,module_code,payload_json,created_at)
        VALUES($1,'DEMO_PORTRAIT','SUCCESS','STUDENTS',$2,now())`,[school,JSON.stringify({campus,student:r.id,mode})]);
      count++;
    }
    console.log({matched:rows.length,count});
  });
}
main().finally(()=>db.end());

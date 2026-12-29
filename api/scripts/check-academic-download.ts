import assert from 'node:assert/strict';
import {db} from '../src/db.js';
import {env} from '../src/config.js';
import {currentWindow,familyRegister,assignments,teacherHomework,publishedEvents,familyLeaves,circularFeed,notices} from '../src/repositories/offline-data.js';
import {delta,downloadSchema} from '../src/services/offline-data.js';

assert(['development','test'].includes(env.NODE_ENV));
assert(['localhost','127.0.0.1','[::1]'].includes(new URL(env.DATABASE_URL).hostname));
const c=await db.connect();
try {
  await c.query('BEGIN READ ONLY');
  const {rows:[fixture]}=await c.query(`SELECT i.id school,s.campus_id campus,s.id student,d.campus_course_section_id section,
    y.start_date::text AS day FROM institutions i JOIN students s ON s.institution_id=i.id
    JOIN institution_academic_years y ON y.institution_id=i.id AND y.is_current AND y.is_active
    JOIN student_academic_details d ON d.institution_id=i.id AND d.student_id=s.id AND d.campus_id=s.campus_id
    WHERE i.fixture_data AND s.is_active AND NOT s.soft_deleted AND d.is_current AND d.is_active
      AND d.campus_course_section_id IS NOT NULL LIMIT 1`);
  assert(fixture,'Local enrolled student fixture required');
  const {school,campus,student,section,day}=fixture;
  const year=await currentWindow(c,school,day);
  assert(year);
  const id='00000000-0000-4000-8000-000000000000';
  const actor={tenantId:school,campusId:campus,accountId:id,profileId:id,roleCode:'PARENT',roleCodes:['PARENT'],
    permissions:[],disabledFeatures:new Set<string>(),allowedCampusIds:[campus],isCompanyRole:false,isInstitutionAdminRole:false};
  for(const scope of [undefined,year]){
    const rows=await familyRegister(c,school,campus,student,year.end,scope);
    assert.equal(rows[0]?.id,'student');
    assert.equal((await familyRegister(c,school,id,student,day,scope)).length,0);
    const feeds={attendance:rows,homework:await assignments(c,school,campus,student,scope),
      calendar:await publishedEvents(c,school,campus,day,student,scope),
      leaves:await familyLeaves(c,school,{studentId:student,campusId:campus,fullName:'Fixture'},day,scope),
      circulars:await circularFeed(c,actor,campus,student,scope),notices:await notices(c,actor,student,scope)};
    await teacherHomework(c,school,campus,[section],scope);
    for(const [name,records] of Object.entries(feeds)){
      const versions=delta(records,[]).changed.map(({id,revision})=>({id,revision}));
      assert(downloadSchema.safeParse({institutionId:school,profileId:id,campusId:campus,role:'PARENT',
        ward:student,academic:scope?true:undefined,[name]:versions}).success,name);
      assert.equal(delta(records,versions).changed.length,0);
    }
  }
  console.log('Legacy and academic manifests, SQL, unchanged revisions and campus denial passed');
}finally{
  await c.query('ROLLBACK');
  c.release();
  await db.end();
}

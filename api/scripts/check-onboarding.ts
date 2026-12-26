import assert from 'node:assert/strict';
import { randomBytes, randomUUID, randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { facts, recordChange } from '../src/repositories/readiness.js';
import { evaluate } from '../src/services/readiness.js';
import { fetchProfiles } from '../src/services/auth-service.js';
import { db } from '../src/db.js';
import { provision, rotate, claim, SetupConflict, saveDraft, openDraft } from '../src/repositories/onboarding.js';
import { starters, schoolSchema } from '../src/services/onboarding.js';
import {registrationBoards} from '../src/repositories/registration-answers.js';
import {chooseCurrentYear,saveYear} from '../src/repositories/institution-setup.js';
import {saveSections,saveCampusBoards,setSectionDetails,sectionSeats} from '../src/repositories/institution-profile.js';

const client = await db.connect();
try {
  await client.query('BEGIN');
  for (const file of ['083_tenant_routing','084_institution_onboarding','085_institution_readiness']) {
    const migration = await readFile('sql/migrations/'+file+'.sql','utf8');
    await client.query(migration);
    await client.query(migration);
  }
  const actor = (await client.query('SELECT account_id AS "accountId", id AS "profileId", institution_id AS "tenantId",campus_id AS "campusId" FROM auth_profiles LIMIT 1')).rows[0];
  const mobile = '9'+randomInt(100000000,999999999);
  const password = randomUUID();
  const empty=schoolSchema.parse({requestId:randomUUID(),template:'COLLEGE',name:'Empty '+randomUUID(),shortName:'Empty',
    campusName:'City',address:'Test Road',city:'Test',state:'Test',pin:'500001',adminName:'Test Admin',mobile});
  const blank=await provision(client,actor,empty,starters.find(t=>t.code==='COLLEGE')!,'E'+empty.requestId.slice(0,8),null,randomUUID());
  for(const table of ['institution_academic_years','institution_courses','institution_enabled_boards','institution_subjects','attendance_policies']){
    assert.equal((await client.query('SELECT FROM '+table+' WHERE institution_id=$1',[blank.job.institutionId])).rowCount,0);
  }
  const boardId=(await client.query("INSERT INTO product_boards(board_code,board_name) VALUES($1,$1) RETURNING id",['QA'+randomUUID().slice(0,8)])).rows[0].id;
  for (const existing of [false,true]) {
    const requestId = randomUUID();
    const school = schoolSchema.parse({requestId,name:'Test '+requestId,shortName:'Test',address:'Main Road',
      profile:{primaryColor:'#112233'},
      city:'Test',state:'Test',pin:'500001',adminName:'Test Admin',mobile,template:'PRIMARY',classes:Array.from({length:5},(_,i)=>({name:'Class '+(i+1),sections:[{code:'A'}]})),
      startDate:'2026-04-01',endDate:'2027-03-31',daily:true,
      boardIds:[boardId]});
    const digest = randomBytes(32).toString('hex');
    if(existing){
      school.campuses=[{campusName:'North',address:'North Road',city:'Test',state:'Test',pin:'500002',
        classes:[{name:'Nursery'},{name:'Class 2',sections:[{code:'C',name:'Sunflower',displayName:'2C - 2nd Sunflower',capacity:35},{name:'ಲಿಲ್ಲಿ'}]}]}];
      const draft={...school,revision:0,step:2};
      assert.equal(await saveDraft(client,actor,draft),1);
      for(const key of ['profileId','tenantId','accountId','campusId']){
        await assert.rejects(openDraft({...actor,[key]:randomUUID()},requestId,client),SetupConflict);
      }
      assert.deepEqual((await openDraft(actor,requestId,client)).campuses,school.campuses);
      school.revision=await saveDraft(client,actor,{...draft,revision:1});
      assert.equal(school.revision,2);
      await assert.rejects(saveDraft(client,actor,{...draft,revision:1}),SetupConflict);
      await assert.rejects(provision(client,actor,{...school,revision:1},starters[1],'STALE',null,digest),SetupConflict);
    }
    const create = () => provision(client,actor,school,starters[1],'T'+requestId.slice(0,8),null,digest);
    const initial = await create();
    assert.equal(initial.replayed,false);
    await assert.rejects(openDraft(actor,requestId,client),SetupConflict);
    const id = initial.job.institutionId;
    assert.equal((await client.query('SELECT primary_color FROM institutions WHERE id=$1',[id])).rows[0].primary_color,'#112233');
    const inspect = async () => evaluate(await facts(client,id,true),true);
    assert.equal((await inspect()).state,'ONBOARDING');
    assert.equal((await create()).replayed,true);
    const currentYears=async()=> (await client.query(
      'SELECT id FROM institution_academic_years WHERE institution_id=$1 AND is_current AND is_active',[id])).rows.map(r=>r.id);
    const [original]=await currentYears();
    assert(original);
    const next={yearCode:'2027-28',displayName:'New term',startDate:'2027-04-01',endDate:'2028-03-31'};
    const later=await saveYear(client,id,actor,next);
    assert(later);
    assert.deepEqual(await currentYears(),[original]);
    assert.equal(await chooseCurrentYear(client,id,actor,later),true);
    assert.deepEqual(await currentYears(),[later]);
    assert.equal(await chooseCurrentYear(client,id,actor,original),true);
    assert.equal(await chooseCurrentYear(client,blank.job.institutionId,actor,later),false);
    assert.equal(await saveYear(client,blank.job.institutionId,actor,{...next,academicYearId:later}),null);
    assert.deepEqual(await currentYears(),[original]);
    await saveYear(client,id,actor,{...next,academicYearId:later,isCurrent:true});
    await saveYear(client,id,actor,{...next,academicYearId:later,isActive:false});
    assert.equal(await chooseCurrentYear(client,id,actor,later),false);
    assert.deepEqual(await currentYears(),[original]);
    const counts = await client.query(`SELECT count(*)::int AS sections FROM onboarding_jobs j
      JOIN campus_course_offerings o ON o.institution_id=j.institution_id
      JOIN campus_course_sections s ON s.campus_course_offering_id=o.id WHERE j.id=$1`,[requestId]);
    assert.equal(counts.rows[0].sections,existing?7:5);
    assert.equal((await client.query('SELECT FROM institution_subjects WHERE institution_id=$1',[id])).rowCount,0);
    await client.query("INSERT INTO institution_subjects(institution_id,subject_name) VALUES ($1,'Test subject')",[id]);
    if(existing){
      const sites=(await client.query('SELECT id,name FROM campuses WHERE institution_id=$1',[id])).rows;
      for(const site of sites)assert.equal((await registrationBoards(client,id,site.id)).rowCount,site.name==='North'?0:1);
      const north=await client.query(`SELECT k.course_name,s.section_name,s.section_code,s.section_title,l.seats,
        s.id,cp.id AS campus,o.course_id,o.academic_year_id
        FROM campus_course_offerings o JOIN campuses cp ON cp.id=o.campus_id AND cp.institution_id=$1
        JOIN institution_courses k ON k.id=o.course_id AND k.institution_id=$1
        LEFT JOIN campus_course_sections s ON s.campus_course_offering_id=o.id
        LEFT JOIN admission_limits l ON l.section_id=s.id AND l.institution_id=$1 AND l.campus_id=cp.id
        WHERE o.institution_id=$1 AND cp.name='North'`,[id]);
      assert.equal(north.rowCount,3);
      assert(north.rows.some(r=>r.course_name==='Nursery'&&!r.section_name));
      assert(north.rows.some(r=>r.section_name==='2C - 2nd Sunflower'&&r.section_title==='Sunflower'&&r.section_code==='C'&&r.seats===35));
      const saved=north.rows.find(r=>r.section_code==='C');
      const groups=[{courseId:saved.course_id,sectionNames:north.rows.filter(x=>x.id).map(x=>x.section_name)}];
      await saveSections(client,id,saved.campus,saved.academic_year_id,actor.accountId,groups);
      assert.equal((await client.query(`SELECT FROM campus_course_sections s JOIN admission_limits l ON l.section_id=s.id
        WHERE l.institution_id=$1 AND l.campus_id=$2 AND s.id=$3 AND s.is_active AND s.section_code='C'
          AND s.section_title='Sunflower' AND l.seats=35`,[id,saved.campus,saved.id])).rowCount,1);
      await saveCampusBoards(client,id,saved.campus,null);
      assert.equal((await registrationBoards(client,id,saved.campus)).rowCount,1);
      await saveCampusBoards(client,id,saved.campus,[boardId]);
      assert.equal((await registrationBoards(client,id,saved.campus)).rowCount,1);
      await saveCampusBoards(client,id,saved.campus,[]);
      assert.equal((await registrationBoards(client,id,saved.campus)).rowCount,0);
      const other=sites.find(s=>s.id!==saved.campus).id;
      assert.equal(await setSectionDetails(client,id,other,saved.id,{capacity:1}),false);
      assert.equal(await setSectionDetails(client,randomUUID(),saved.campus,saved.id,{capacity:1}),false);
      assert.equal(await setSectionDetails(client,id,saved.campus,saved.id,{code:'D',name:'Rose',capacity:36}),true);
      assert.deepEqual((await sectionSeats(client,id,saved.campus,[saved.id])).get(saved.id),{capacity:36,occupied:0});
    }
    const replacement = randomBytes(32).toString('hex');
    await rotate(client,actor,requestId,replacement);
    const accept = (hash:string) => claim(client,hash,mobile,password,existing,'DEMO');
    await assert.rejects(accept(digest),SetupConflict);
    await accept(replacement);
    await assert.rejects(accept(replacement),SetupConflict);
    assert.deepEqual((await inspect()).actions,['REVIEW']);
    await recordChange(client,actor,id,'ONBOARDING','ONBOARDING','REVIEW',0);
    assert.equal((await inspect()).state,'READY');
    await assert.rejects(recordChange(client,actor,id,'ONBOARDING','LIVE','LAUNCH',0),SetupConflict);
    const admin = (await client.query('SELECT id,account_id FROM auth_profiles WHERE institution_id=$1',[id])).rows[0];
    assert.equal((await client.query('SELECT FROM auth_profile_campuses WHERE profile_id=$1',[admin.id])).rowCount,existing?2:1);
    const visible = async () => (await fetchProfiles(admin.account_id,client)).some(p=>p.tenantId===id);
    assert.equal(await visible(),true);
    const role = async (code:string) => client.query(`UPDATE auth_profile_roles SET role_id=(SELECT id FROM roles WHERE role_code=$1)
      WHERE profile_id=$2`,[code,admin.id]);
    await role('TEACHER');
    assert.equal(await visible(),false);
    assert.equal((await inspect()).state,'ONBOARDING');
    await role('SUPER_ADMIN');
    await recordChange(client,actor,id,'ONBOARDING','LIVE','LAUNCH',1);
    await role('TEACHER');
    assert.equal(await visible(),true);
    await role('SUPER_ADMIN');
    assert.equal((await inspect()).state,'LIVE');
    await recordChange(client,actor,id,'LIVE','SUSPENDED','SUSPEND',2);
    assert.equal((await inspect()).state,'SUSPENDED');
    assert.equal(await visible(),false);
    assert.equal((await fetchProfiles(admin.account_id,client)).length,existing?1:0);
    await recordChange(client,actor,id,'SUSPENDED','LIVE','RESUME',3);
  }
  const result = await client.query(`SELECT count(distinct p.institution_id)::int AS schools, count(distinct a.id)::int AS accounts
    FROM auth_accounts a JOIN auth_profiles p ON p.account_id=a.id JOIN auth_profile_roles pr ON pr.profile_id=p.id
    JOIN roles r ON r.id=pr.role_id WHERE a.mobile=$1 AND r.role_code='SUPER_ADMIN'`,[mobile]);
  assert.deepEqual(result.rows[0],{schools:2,accounts:1});
  console.log('Onboarding checks passed');
} finally {
  await client.query('ROLLBACK');
  client.release();
  await db.end();
}

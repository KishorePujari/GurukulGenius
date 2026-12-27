import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { activationSchema, canOnboard, schoolSchema, draftSchema } from '../src/services/onboarding.js';

test('onboarding requires company scope, all grants and enabled capabilities', () => {
  const permissions = ['institution.manage','campus.manage','users.manage','onboarding.manage'];
  const actor = {isCompanyRole:true,permissions,disabledFeatures:new Set<string>()};
  assert.equal(canOnboard(actor),true);
  assert.equal(canOnboard({...actor,isCompanyRole:false}),false);
  for (const grant of permissions) {
    assert.equal(canOnboard({...actor,permissions:permissions.filter(p=>p!==grant)}),false);
  }
  for (const capability of ['INSTITUTION_ONBOARDING','USERS_MANAGEMENT','CAMPUS_MANAGEMENT','INSTITUTION_MANAGEMENT']) {
    assert.equal(canOnboard({...actor,disabledFeatures:new Set([capability])}),false);
  }
});

test('onboarding cannot target existing tenants or override server-selected roles', () => {
  const data = {requestId:randomUUID(),name:'School',shortName:'SS',template:'SCHOOL',
    address:'Main Road',city:'Test',state:'Test',pin:'500001',adminName:'Principal',mobile:'9000000000',
    startDate:'2026-04-01',endDate:'2027-03-31'};
  assert.equal(schoolSchema.parse(data).campusName,'Main Campus');
  const setup=(sections:object[])=>schoolSchema.safeParse({...data,classes:[{name:'Class 2',sections}]}).success;
  assert(setup([]));
  assert(setup([{code:'C',name:'Sunflower',displayName:'2C - 2nd Sunflower',capacity:35},{name:'ಲಿಲ್ಲಿ'}]));
  for(const invalid of [[{displayName:'Only'}],[{code:'A',capacity:0}],[{code:'C'},{code:'c'}],
    [{name:'Rose'},{name:' Rose '}],[{code:'B',displayName:'Lilly'},{name:'lilly'}]])assert(!setup(invalid));
  assert(!schoolSchema.safeParse({...data,classes:[{name:'Math'},{name:'Math'}]}).success);
  assert(!schoolSchema.safeParse({...data,classes:[{name:'Math'}],startDate:undefined,endDate:undefined}).success);
  const branch={campusName:'North',address:'North Road',city:'Test',state:'Test',pin:'500002'};
  assert.equal(schoolSchema.safeParse({...data,campuses:[branch]}).success,true);
  for(const campus of [{campusName:'MAIN  Campus'},{pin:''},{institutionId:randomUUID()}])
    assert.equal(schoolSchema.safeParse({...data,campuses:[{...branch,...campus}]}).success,false);
  const draft={requestId:data.requestId,step:1,revision:0,campuses:[{city:'A'}]};
  assert.equal(draftSchema.safeParse(draft).success,true);
  for(const profile of [{code:'A'},{primaryColor:'#12'},{unfinishedTheme:'{'}]){
    assert(draftSchema.safeParse({...draft,screen:'branding',profile}).success);
    assert(!schoolSchema.safeParse({...data,profile}).success);
  }
  assert(!draftSchema.safeParse({...draft,profile:{institutionId:randomUUID()}}).success);
  assert.equal(draftSchema.safeParse({...draft,profileId:randomUUID()}).success,false);
  for (const invalid of [{institutionId:randomUUID()},{role:'COMPANY_CEO'},{template:'OTHER'},
    {endDate:data.startDate},{pin:'000000'},{logo:'https://example.org/image'}]) {
    assert.equal(schoolSchema.safeParse({...data,...invalid}).success,false);
  }
});

test('invitation needs an opaque token and new accounts require a strong password', () => {
  const data = {invitation:'a'.repeat(64),mobile:'9000000000',existing:false,password:'short'};
  assert.equal(activationSchema.safeParse(data).success,false);
  assert.equal(activationSchema.safeParse({...data,password:randomUUID()}).success,true);
  assert.equal(activationSchema.safeParse({...data,existing:true,invitation:'123456'}).success,false);
});

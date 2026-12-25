import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {db} from '../src/db.js';
import {catalogue} from '../src/repositories/registration-catalogue.js';
import {templateFor,fieldsFor,admissionRequired} from '../src/services/registration-catalogue.js';

const registry=await catalogue().finally(()=>db.end());
const templates=registry.templates.map(t=>({...t,fields:fieldsFor(registry.fields,t.code)}));
for(const [name,code] of Object.entries({'  karnataka ':'KA','Andhra   Pradesh':'AP','Telangana':'TG',
  TS:'TG','IN-TG':'TG','ఆంధ్రప్రదేశ్':'AP','ಕರ್ನಾಟಕ':'KA','Kerala':'IN','':'IN'})){
  assert.equal(templateFor(templates,name).code,code);
}
for(const t of templates){
  const keys=new Set(t.fields.map(f=>f.fieldKey));
  assert.equal(keys.size,t.fields.length);
  assert(keys.has('governmentIds.pen')&&keys.has('academic.courseId'));
  assert.equal(keys.has('governmentIds.sats'),t.code==='KA');
  assert.equal(keys.has('governmentIds.childInfo'),t.code==='AP');
  assert.equal(keys.has('governmentIds.isms'),t.code==='TG');
  assert.equal(keys.has('identity.nameTelugu'),['AP','TG'].includes(t.code));
  assert(!t.fields.some(f=>f.stage==='Reporting'&&f.recommendation==='Required'));
}
for(const key of ['governmentIds.aadhaarNumber','governmentIds.apaar','parents.father.aadhaarNumber',
  'consent.apaar','academic.tcNumber','academic.tcDate']){
  assert(!admissionRequired(key,true,true,true));
}
assert(admissionRequired('identity.firstName',true,true,true));
assert(!admissionRequired('identity.firstName',true,false,true));
const browser=await chromium.launch({channel:'chrome'});
try{
  for(const width of [390,1366]){
    const page=await browser.newPage({viewport:{width,height:820}});
    page.setDefaultTimeout(5000);
    const profile={profileId:'actor',tenantId:'hq',roleCode:width===390?'COMPANY_ASSOCIATE':'COMPANY_CEO'};
    let requests=0;
    await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'test',activeProfile:p}),profile);
    await page.route('**/*',r=>{
      const path=new URL(r.request().url()).pathname.slice(1);
      if(['shell.js','styles.css','config.js','registration_templates.html','registration_templates.js','registration_templates.css'].includes(path))
        return r.fulfill({path:resolve('../web',path)});
      if(path.endsWith('/bootstrap'))return r.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,
        snapshot:{...profile,effectivePermissions:['students.manage']}}});
      if(path.endsWith('/field-policy/software')){
        requests++;
        assert.equal(r.request().headers().authorization,'Bearer test');
        return r.fulfill({json:requests===1?{ok:true,rules:[]}:{ok:true,templates}});
      }
      return r.abort();
    });
    await page.goto('https://localhost/registration_templates.html');
    await page.getByText(/server needs an update/).waitFor();
    await page.reload();
    await page.selectOption('#region','KA');
    await page.selectOption('#subset','stateSpecific');
    await page.getByText(/SATS enrolment number/).waitFor();
    await page.selectOption('#region','AP');
    await page.getByText(/Child Info student reference/).waitFor();
    await page.selectOption('#region','TG');
    await page.fill('#fieldSearch','ISMS');
    assert.equal(await page.locator('#catalogue li').count(),1);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.context().setOffline(true);
    await page.waitForSelector('#pageAccessStatus:has-text("Reconnect")');
    profile.roleCode='SUPER_ADMIN';
    await page.context().setOffline(false);
    await page.waitForSelector('#pageAccessStatus:has-text("do not have access")');
    assert.equal(requests,2);
    await page.close();
  }
  console.log('Template inheritance, privacy, mobile and desktop preview, offline lock and role denial passed.');
}finally{await browser.close();}

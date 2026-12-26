const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright-core');

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:820}});
      page.setDefaultTimeout(4500);
      const errors=[],created=[],profiles=[],campuses=[],sections=[];
      let draft;
      page.on('pageerror',e=>{errors.push(e.message);console.error(e);});
      const profile={profileId:'company',tenantId:'hq',roleCode:'COMPANY_CEO'};
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'test',activeProfile:p}),profile);
      await page.route('**/*',r=>{
        const file=new URL(r.request().url()).pathname.slice(1);
        if(['year_setup.js','academic_years_master.js','academic_years_master.html','shell.js','config.js','styles.css','onboarding.js','onboarding.css','onboarding.html','institution_redirect.js','institution_management.html','institution_management.js','readiness.js','campus_management.js','campus_management.html'].includes(file))
          return r.fulfill({path:path.resolve(__dirname,'../../web',file)});
        const ok=data=>r.fulfill({json:{ok:true,...data}});
        if(file.endsWith('/institution/institutions'))return ok({canManage:true,canOnboard:true,types:[{code:'PRIMARY',name:'Primary'}],
          institutions:[{institutionId:'one',name:'First School',code:'FIRST',institutionType:'PRIMARY',enabledBoardIds:['older'],enabledBoardNames:['State'],importActivation:'MANUAL',otpLoginEnabled:false,isActive:true}]});
        if(file.endsWith('/institution/institutions/upsert')){
          profiles.push(r.request().postDataJSON());
          return ok({institutionId:'one'});
        }
        if(file.endsWith('/masters/catalog'))return ok({rows:new URL(r.request().url()).searchParams.get('type')==='courses'?[{id:'grade',name:'Grade 2'}]:[]});
        if(file.endsWith('/institution/academic-years'))return ok({canManage:true,academicYears:[{academicYearId:'year',yearCode:'2026-27',
          displayName:'Current',isCurrent:true,isActive:true,startDate:'2026-04-01',endDate:'2027-03-31'}]});
        if(file.endsWith('/institution/campuses'))return ok({canManage:true,campuses:[{campusId:'north',name:'North',code:'NORTH',isActive:true,boardIds:[]}]});
        if(file.endsWith('/campuses/course-structure'))return ok({enabledCourseIds:['grade'],courseSections:[]});
        if(file.endsWith('/academics/sections'))return ok({canManage:true,rows:[{sectionId:'s',courseId:'grade',academicYearId:'year',
          sectionCode:'C',sectionTitle:'Sunflower',sectionName:'2C',capacity:35,occupied:12,isActive:true}]});
        if(file.endsWith('/sections/upsert')){sections.push(r.request().postDataJSON());return ok({});}
        if(file.endsWith('/campuses/upsert')){campuses.push(r.request().postDataJSON());return ok({});}
        if(file.endsWith('/bootstrap'))return ok({activeProfile:profile,profiles:[profile],
          snapshot:{...profile,effectivePermissions:['institution.manage','campus.manage','users.manage','onboarding.manage','masters.manage']}});
        if(file.endsWith('/templates'))return ok({templates:[{code:'PRIMARY',name:'Primary',classes:['Class 1','Class 2']}],boards:[{id:'board',name:'State board'}],daily:true});
        if(file.endsWith('/jobs'))return ok({rows:[]});
        if(file.endsWith('/drafts')){
          if(r.request().method()==='GET')return ok({rows:draft?[{id:draft.requestId,name:draft.name,updated:new Date()}]:[]});
          draft=r.request().postDataJSON();
          return ok({revision:++draft.revision});
        }
        if(draft&&file.endsWith('/drafts/'+draft.requestId))return ok({draft});
        if(file.endsWith('/jobs/create')){
          const data=r.request().postDataJSON();
          created.push(data);draft=null;
          return ok({job:{name:data.name},invitation:'a'.repeat(64)});
        }
        return r.abort();
      });
      await page.goto('https://localhost/onboarding.html');
      const fill=async values=>{
        for(const [key,value] of Object.entries(values))await page.fill('[name="'+key+'"]',value);
      };
      const school={name:'Example Academy',shortName:'Example'};
      const address={address:'Main Road',city:'City',state:'State',pin:'500001'};
      const admin={adminName:'School Admin',mobile:'9100000000'};
      await page.click('#guided');
      assert.equal(await page.inputValue('[name=template]'),'');
      assert.equal(await page.inputValue('[name=startDate]'),'');
      await page.selectOption('[name=template]','PRIMARY');
      await page.fill('#instLegalNameInput','Example Trust');
      await page.selectOption('[name=importActivation]','MANUAL');
      await page.click('#setupBranding >> xpath=../summary');
      await page.fill('#instFaviconUrlInput','https://example.org/favicon.png');
      await fill({startDate:'2026-07-01',endDate:'2027-06-30'});
      await fill(school);
      await page.click('#createSchool');
      await fill({...address,campusName:'Main'});
      await page.click('#mainChoices summary');
      assert.equal(await page.locator('#mainChoices :checked').count(),0);
      await page.check('#mainChoices .boards input');
      await page.check('#mainChoices [value="Class 2"]');
      await page.click('#mainChoices .class-settings:not([hidden]) button');
      for(const [key,value] of Object.entries({code:'C',name:'Sunflower',displayName:'2C - 2nd Sunflower',capacity:'35'}))
        await page.fill('[data-key='+key+']',value);
      await page.click('#addCampus');
      await page.fill('[data-field=campusName]','North');
      await page.click('#branches button:first-child');
      await page.click('#branches summary');
      await page.check('#branches [value="Class 1"]');
      await page.click('#saveDraft');
      await page.waitForSelector('#draftRows button');
      assert.equal(created.length,0);
      await page.reload();
      await page.click('#draftRows button');
      await page.waitForSelector('#branches input');
      assert.equal(await page.inputValue('[data-field=pin]'),address.pin);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.click('#createSchool');
      await fill(admin);
      await page.click('#createSchool');
      await page.waitForSelector('#setupReview');
      assert.equal(created.length,0);
      await page.click('#createSchool');
      await page.waitForSelector('#invitePanel');
      assert.equal(created[0].revision,1);
      assert.equal(created[0].profile.legalName,'Example Trust');
      assert.equal(created[0].profile.faviconUrl,'https://example.org/favicon.png');
      assert.equal(created[0].importActivation,'MANUAL');
      assert.deepEqual(created[0].boardIds,['board']);
      assert.deepEqual(created[0].classes,[{name:'Class 2',sections:[{code:'C',name:'Sunflower',displayName:'2C - 2nd Sunflower',capacity:35}]}]);
      assert.deepEqual(created[0].campuses,[{campusName:'North',...address,boardIds:[],classes:[{name:'Class 1',sections:[]}]}]);
      await page.click('#dismissInvite');
      await page.selectOption('[name=template]','PRIMARY');
      await fill({...school,...address,...admin,campusName:'Main'});
      await page.click('#createSchool');
      await page.waitForSelector('#invitePanel');
      assert.deepEqual(created[1].campuses,[]);
      assert.equal(created[1].daily,false);
      assert.deepEqual(created[1].classes,[]);
      assert.deepEqual(created[1].boardIds,[]);
      assert(!created[1].startDate);
      await page.click('#dismissInvite');
      await page.click('#closeInstitutionModalBtn');
      await page.locator('.inst-edit:visible').first().click();
      assert.equal(await page.inputValue('#instActivation'),'MANUAL');
      assert.equal(await page.inputValue('#instOtp'),'false');
      assert.equal(await page.inputValue('#instType'),'PRIMARY');
      await page.click('#institutionWizardStep2Btn');
      await page.selectOption('#instThemePresetInput','OCEAN_BLUE');
      await page.click('#institutionWizardStep3Btn');
      await page.click('#saveInstitutionBtn');
      await page.waitForSelector('#institutionModal',{state:'hidden'});
      assert.equal(profiles[0].primaryColor,'#0077B6');
      assert.deepEqual(profiles[0].enabledBoardIds,['older']);
      await page.click('#openInstitutionCreateBtn');
      await page.fill('#instCodeInput','NEW1');
      await page.fill('#instNameInput','New school');
      await page.click('#institutionWizardStep3Btn');
      await page.click('#saveInstitutionBtn');
      await page.waitForSelector('#institutionModal',{state:'hidden'});
      assert.equal(profiles[1].code,'NEW1');
      assert.deepEqual(profiles[1].enabledBoardIds,[]);
      page.setDefaultTimeout(5000);
      await page.locator('a[href*="campus_management.html?"]:visible').first().click();
      await page.locator('.campus-edit:visible').first().click();
      assert(await page.isDisabled('#campusInstitutionSelect'));
      assert.equal(await page.inputValue('#campusInstitutionSelect'),'one');
      await page.click('#campusWizardStep3Btn');
      await page.check('#campusBoards input');
      await page.click('[data-course-action="manage-sections"]');
      await page.click('.campus-section-edit-btn');
      assert.equal(await page.inputValue('#sectionTitle'),'Sunflower');
      assert.equal(await page.inputValue('#sectionSeats'),'35');
      await page.fill('#sectionSeats','37');
      await page.click('#saveCampusSectionEditorBtn');
      await page.waitForSelector('.campus-section-edit-btn');
      await page.click('#closeCampusSectionsModalBtn');
      await page.click('#saveCampusBtn');
      await page.waitForSelector('#campusModal',{state:'hidden'});
      assert.equal(sections[0].details.capacity,37);
      assert.deepEqual(campuses[0].boardIds,['older']);
      assert(!('courseSections' in campuses[0])&&!('enabledCourseIds' in campuses[0]));
      await page.getByText('Back to Institution Management',{exact:true}).click();
      await page.locator('a[href*="academic_years_master.html?"]:visible').first().click();
      await page.click('.academic-year-edit');
      assert(await page.isDisabled('#academicYearInstitutionSelect'));
      assert.equal(await page.inputValue('#academicYearInstitutionSelect'),'one');
      assert.equal(await page.inputValue('#academicYearCodeInput'),'2026-27');
      assert.equal(await page.inputValue('#academicYearDisplayNameInput'),'Current');
      assert.equal(await page.inputValue('#academicYearStartDateInput'),'2026-04-01');
      assert.equal(await page.inputValue('#academicYearEndDateInput'),'2027-03-31');
      await page.click('#closeAcademicYearModalBtn');
      await page.click('#openAcademicYearCreateBtn');
      await page.fill('#academicYearCodeInput','2027-28');
      await page.press('#academicYearCodeInput','Tab');
      assert.equal(await page.inputValue('#academicYearStartDateInput'),'2027-06-01');
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,'guided draft, resume, campus review and quick setup passed');
    }
  }finally{await browser.close();}
})();

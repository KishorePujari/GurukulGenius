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
      let institutionRequests=0;
      let tiles=0;
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'test',activeProfile:p}),profile);
      let staffChanges;
      await page.route('**/*',r=>{
        const file=new URL(r.request().url()).pathname.slice(1);
        if(file.startsWith('leaflet@1.9.4/dist/'))return r.fulfill({path:path.resolve(__dirname,'../node_modules/leaflet/dist',file.endsWith('.png')?'images':'',path.basename(file))});
        if(new URL(r.request().url()).hostname==='tile.openstreetmap.org'){
          tiles++;
          return r.fulfill({status:403,body:'Blocked'});
        }
        if(file.endsWith('/institution/institutions'))institutionRequests++;
        if(['class_sections.js','class_sections.html'].includes(file))
          return r.fulfill({path:path.resolve(__dirname,'../../web',file)});
        const campusOnly=profile.roleCode==='CAMPUS_ADMIN';
        if(['campus_setup.js','masters_catalog.js','courses_master.html','subjects_master.html','class_assignment_roles_institution.html','class_assignment_roles.js','year_setup.js','academic_years_master.js','academic_years_master.html','shell.js','config.js','styles.css','onboarding.js','onboarding.css','onboarding.html','institution_redirect.js','institution_management.html','institution_management.js','readiness.js','campus_management.js','campus_management.html'].includes(file))
          return r.fulfill({path:path.resolve(__dirname,'../../web',file)});
        const ok=data=>r.fulfill({json:{ok:true,...data}});
        if(file.endsWith('/section-assignments/composer'))return ok({canManage:true,section:{sectionId:'s',sectionName:'A'},
          roles:[{softwareRoleId:'head',displayName:'Class teacher'},{softwareRoleId:'subject',roleType:'SUBJECT',displayName:'Teacher'}],
          subjects:[{subjectId:'math',subjectName:'Math'}],teacherCandidates:[{staffId:'t',fullName:'Teacher'}],
          assignments:[{assignmentId:'existing',softwareRoleId:'head',staffId:'t',validFrom:'2026-04-01'}]});
        if(file.endsWith('/section-assignments/composer/upsert')){
          staffChanges=r.request().postDataJSON();
          return ok({});
        }
        if(file.endsWith('/institution/institutions'))return ok({canManage:true,canOnboard:true,canCreateInitialSetup:true,types:[{code:'PRIMARY',name:'Primary'}],
          institutions:[{institutionId:'one',name:'First School',code:'FIRST',institutionType:'PRIMARY',enabledBoardIds:['older'],enabledBoardNames:['State'],importActivation:'MANUAL',otpLoginEnabled:false,isActive:true}]});
        if(file.endsWith('/institution/institutions/upsert')){
          profiles.push(r.request().postDataJSON());
          return ok({institutionId:'one'});
        }
        if(file.endsWith('/academics/course-attendance-policy-mappings'))return ok({policyRows:[]});
        if(file.endsWith('/academics/section-assignment-roles/institution'))return ok({roles:[],canManage:true});
        if(file.endsWith('/masters/catalog'))return ok({rows:({countries:[{code:'IN',name:'India'}],
          states:[{code:'KA',name:'Karnataka'}],courses:[{id:'grade',name:'Grade 2'}]})[new URL(r.request().url()).searchParams.get('type')]||[]});
        if(file.endsWith('/campuses/postal'))return ok({places:[{city:'Bengaluru',district:'Bengaluru Urban',state:'Karnataka'}]});
        if(file.endsWith('/institution/academic-years'))return ok({canManage:!campusOnly,academicYears:[{academicYearId:'year',yearCode:'2026-27',
          displayName:'Current',isCurrent:true,isActive:true,startDate:'2026-04-01',endDate:'2027-03-31'}]});
        if(file.endsWith('/institution/campuses'))return ok({canManage:!campusOnly,
          primaryCampus:{id:'main',name:'Main',city:'Another city',addressLine1:'Main Road',country:'India'},
          campuses:[{campusId:'north',name:'North',code:'NORTH',isActive:true,boardIds:[]}]});
        if(file.endsWith('/campuses/course-structure'))return ok({enabledCourseIds:['grade'],courseSections:[],
          review:[{courseId:'grade',subjects:4,occupied:12,capacity:35}]});
        if(file.endsWith('/institution/campus-setup'))return ok({manage:false,live:true,people:[],
          campuses:[{id:'north',name:'North',year:'year',stage:'LIVE',total:1,completed:0,
            items:[{key:'staffing',page:'class_sections',label:'Assign section staff',level:'Recommended',
              examples:['Grade 2 / Sunflower'],count:1,status:'Pending'}]}]});
        if(file.endsWith('/academics/sections'))return ok({canManage:true,rows:[{sectionId:'s',courseId:'grade',academicYearId:'year',
          sectionCode:'C',sectionTitle:'Sunflower',sectionName:'2C',capacity:35,occupied:12,isActive:true}]});
        if(file.endsWith('/sections/upsert')){sections.push(r.request().postDataJSON());return ok({});}
        if(file.endsWith('/campuses/upsert')){campuses.push(r.request().postDataJSON());return ok({});}
        if(file.endsWith('/bootstrap'))return ok({activeProfile:profile,profiles:[profile],
          snapshot:{...profile,effectivePermissions:campusOnly?['campus.read','masters.view','students.manage','hr.manage','academics.manage','timetable.manage']:
            ['institution.manage','campus.manage','users.manage','onboarding.manage','masters.manage','academics.manage','timetable.manage']}});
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
      const next=()=>page.click('#createSchool');
      await page.waitForSelector('#stepTitle');
      assert.equal(await page.locator('#setupModes,#guided,#quick').count(),0);
      await page.focus('#stepTitle button');
      await page.waitForSelector('.gg-help-tip');
      await page.keyboard.press('Escape');
      assert(await page.isHidden('.gg-help-tip'));
      assert.equal(await page.inputValue('[name=template]'),'');
      assert.equal(await page.inputValue('[name=startDate]'),'');
      assert.equal(await page.locator('#setupTabs [role=tab]').count(),6);
      await next();
      await page.waitForSelector('#setupBranding');
      await page.click('#setupTab-admin');
      await fill(admin);
      await page.click('#saveDraft');
      await page.waitForFunction(()=>document.querySelector('#autoStatus').textContent==='Saved');
      assert.equal(draft.screen,'admin');
      await page.reload();
      await page.click('#draftList summary');
      await page.click('#draftRows button');
      await page.waitForSelector('#adminFields');
      assert.equal(await page.inputValue('[name=mobile]'),admin.mobile);
      assert.equal(await page.getAttribute('#setupTab-admin','data-progress'),'Complete');
      await page.focus('#setupTab-admin');
      await page.keyboard.press('End');
      await page.waitForSelector('#setupReview');
      await page.locator('#setupReview button').first().click();
      await page.waitForSelector('#identityFields');
      await page.click('#setupTab-review');
      await next();
      await page.waitForSelector('#identityFields [aria-invalid=true]');
      assert.equal(created.length,0);
      await page.selectOption('[name=template]','PRIMARY');
      await fill(school);
      await page.click('#setupIdentity details summary');
      await page.fill('#instLegalNameInput','Example Trust');
      await page.selectOption('[name=importActivation]','MANUAL');
      await next();
      await page.fill('#instFaviconUrlInput','https://example.org/favicon.png');

      await page.click('#createSchool');
      await fill({...address,campusName:'Main'});
      await page.click('#addCampus');
      await page.fill('[data-field=campusName]','North');
      await page.click('#branches button:first-child');
      await next();
      await fill({startDate:'2026-07-01',endDate:'2027-06-30'});
      await page.click('#mainChoices summary');
      assert.equal(await page.locator('#mainChoices :checked').count(),0);
      await page.check('#mainChoices .boards input');
      await page.check('#mainChoices [value="Class 2"]');
      await page.click('#mainChoices .class-settings:not([hidden]) button');
      for(const [key,value] of Object.entries({code:'C',name:'Sunflower',displayName:'2C - 2nd Sunflower',capacity:'35'}))
        await page.fill('[data-key='+key+']',value);
      await page.click('#branches summary');
      await page.check('#branches [value="Class 1"]');
      await page.waitForFunction(()=>document.querySelector('#autoStatus')?.textContent==='Saved');
      assert.equal(created.length,0);
      await page.reload();
      await page.click('#draftList summary');
      await page.click('#draftRows button');
      await page.waitForSelector('#branches summary');
      assert.equal(await page.inputValue('[data-field=pin]'),address.pin);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.click('#createSchool');
      await fill(admin);
      await page.click('#createSchool');
      await page.waitForSelector('#setupReview');
      assert.equal(created.length,0);
      await page.click('#createSchool');
      await page.waitForSelector('#invitePanel');
      assert(created[0].revision>=1);
      assert.equal(created[0].profile.legalName,'Example Trust');
      assert.equal(created[0].profile.faviconUrl,'https://example.org/favicon.png');
      assert.equal(created[0].importActivation,'MANUAL');
      assert.deepEqual(created[0].boardIds,['board']);
      assert.deepEqual(created[0].classes,[{name:'Class 2',sections:[{code:'C',name:'Sunflower',displayName:'2C - 2nd Sunflower',capacity:35}]}]);
      assert.deepEqual(created[0].campuses,[{campusName:'North',...address,boardIds:[],classes:[{name:'Class 1',sections:[]}]}]);
      await page.click('#dismissInvite');
      await page.selectOption('[name=template]','PRIMARY');
      await fill(school);await next();await next();
      await fill({...address,campusName:'Main'});await next();await next();
      await fill(admin);await next();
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
      await page.click('#createMinimum');
      await page.waitForSelector('#institutionModal',{state:'hidden'});
      assert.equal(profiles[1].code,'NEW1');
      assert.deepEqual(profiles[1].enabledBoardIds,[]);
      await page.click('#openInstitutionCreateBtn');
      await fill(school);
      await page.selectOption('[name=template]','PRIMARY');
      await page.click('#earlyBoards summary');
      await page.check('#earlyBoards input');
      await next();await next();
      await fill({campusName:'East',campusCode:'EAST'});
      await next();
      await fill({startDate:'2026-07-01',endDate:'2027-06-30',yearCode:'Y26'});
      await page.click('#later');
      await page.waitForSelector('#institutionModal',{state:'hidden'});
      assert.deepEqual(profiles[2].enabledBoardIds,['board']);
      assert.equal(profiles[2].initialSetup.yearCode,'Y26');
      assert.equal(profiles[2].initialSetup.campusCode,'EAST');
      assert.match(profiles[2].code,/^INST-/);
      page.setDefaultTimeout(5000);
      await page.locator('a[href*="campus_management.html?"]:visible').first().click();
      await page.locator('.campus-edit:visible').first().click();
      assert(await page.isDisabled('#campusInstitutionSelect'));
      assert.equal(await page.inputValue('#campusInstitutionSelect'),'one');
      await page.click('#campusWizardStep2Btn');
      await page.waitForFunction(()=>document.querySelector('#campusMapHint').textContent.includes('unavailable'));
      assert(tiles>0);
      await page.fill('#campusPostalCodeInput','560001');
      await page.click('#pinResults button');
      await page.click('#copyMain');
      assert.equal(await page.inputValue('#campusCityInput'),'Bengaluru');
      assert.equal(await page.inputValue('#campusAddressLine1Input'),'Main Road');
      await page.click('#manualLocation summary');
      await page.fill('#campusLatitudeInput','12.97');
      await page.fill('#campusLongitudeInput','77.59');
      assert(await page.isHidden('#campusMapWrap'));
      assert.match(await page.getAttribute('#campusExternalMap','href'),/mlat=12.97&mlon=77.59/);
      await page.click('#campusWizardStep3Btn');
      await page.check('#campusBoards input');
      assert.match(await page.innerText('.course-setup-name'),/4 active subject.*23 of 35 available/);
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
      assert.equal(campuses[0].latitude,12.97);
      assert.equal(campuses[0].longitude,77.59);
      assert.equal(campuses[0].district,'Bengaluru Urban');
      assert.equal(campuses[0].state,'Karnataka');
      assert.deepEqual(campuses[0].boardIds,['older']);
      assert(!('courseSections' in campuses[0])&&!('enabledCourseIds' in campuses[0]));
      await page.locator('summary:visible').filter({hasText:'Academic Structure'}).first().click();
      for(const name of ['courses_master','subjects_master','class_sections','manage_timetable']){
        const dest=await page.locator('a[href*="'+name+'.html?"]:visible').first().getAttribute('href');
        const scope=new URL(dest,page.url()).searchParams;
        assert.equal(scope.get('institutionId'),'one');
        assert.equal(scope.get('campusId'),name.endsWith('_master')?null:'north');
      }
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
      const before=institutionRequests;
      Object.assign(profile,{profileId:'admin',tenantId:'one',roleCode:'SUPER_ADMIN'});
      await page.evaluate(p=>localStorage.gg_auth=JSON.stringify({token:'test',activeProfile:p}),profile);
      await page.goto('https://localhost/campus_management.html');
      await page.waitForSelector('.campus-edit:visible');
      assert.equal(institutionRequests,before);
      assert.equal(await page.inputValue('#campusInstitutionSelect'),'one');
      assert(await page.isHidden('#campusInstitutionSelect'));
      assert(await page.isHidden('#campusInstitutionLink'));
      assert(await page.evaluate(()=>GGShell.canOpen('campus_management')&&!GGShell.canOpen('institution_management')));
      assert(await page.locator('.dash-nav a[href*="campus_management.html"]').count()>0);
      await page.locator('.campus-edit:visible').first().click();
      await page.waitForSelector('#campusModal');
      assert(await page.locator('.dash-nav a[href*="academic_years_master.html"]').count()>0);
      await page.goto('https://localhost/academic_years_master.html');
      await page.click('.academic-year-edit');
      assert.equal(await page.inputValue('#academicYearInstitutionSelect'),'one');
      assert(await page.isHidden('#academicYearInstitutionSelect'));
      assert(await page.isHidden('#yearBackLink'));
      for(const screen of ['courses_master','subjects_master','class_assignment_roles_institution']){
        await page.goto('https://localhost/'+screen+'.html');
        const selector=screen.startsWith('class_')?'#rolesInstitutionSelect':'#mastersInstitutionSelect';
        await page.waitForFunction(sel=>document.querySelector(sel)?.value==='one',selector,{timeout:4000});
        assert(await page.isHidden(selector),screen);
      }
      assert.equal(institutionRequests,before);
      Object.assign(profile,{profileId:'campus',campusId:'north',roleCode:'CAMPUS_ADMIN'});
      await page.evaluate(p=>localStorage.gg_auth=JSON.stringify({token:'test',activeProfile:p}),profile);
      await page.goto('https://localhost/campus_management.html?institutionId=one&setupSite=north');
      await page.waitForSelector('#campusSetup a[href*="class_sections"]');
      assert.equal(await page.locator('#campusSetup form').count(),0);
      await page.click('#campusSetup a[href*="class_sections"]');
      await page.waitForSelector('a[href*="setupSite=north"]');
      assert.equal(new URL(page.url()).searchParams.get('campusId'),'north');
      await page.waitForFunction(()=>document.querySelector('#classCampusSelect')?.value==='north');
      assert(await page.isHidden('#classInstitutionSelect'));
      assert(await page.isHidden('#classCampusSelect'));
      for(const key of ['class_sections','students','manage_timetable','academic_years_master','campus_management'])
        assert(await page.locator('.dash-nav a[href*="'+key+'.html"]').count()>0,key);
      for(const key of ['class_assignment_roles_institution','institution_management','rbac_matrix_institution'])
        assert.equal(await page.locator('.dash-nav a[href*="'+key+'.html"]').count(),0,key);
      await page.locator('.section-assign-btn:visible').first().click();
      await page.locator('.assignment-slot select').nth(1).selectOption('t');
      await page.click('.staff-assignment-dialog button:first-child');
      await page.waitForSelector('.staff-assignment-dialog',{state:'detached'});
      assert(staffChanges.partial);
      assert.deepEqual(staffChanges.assignments,[{softwareRoleId:'subject',staffId:'t',expectedId:null,institutionSubjectId:'math'}]);
      await page.click('#openSectionCreateBtn');
      await page.waitForFunction(()=>document.querySelector('#sectionEditorCampusInput')?.value==='north');
      assert.equal(await page.inputValue('#sectionEditorAcademicYearInput'),'year');
      await page.selectOption('#sectionEditorCourseInput','grade');
      await page.fill('#sectionCode','D');
      await page.fill('#sectionTitle','Lily');
      await page.fill('#sectionSeats','25');
      await page.click('#saveSectionEditorBtn');
      await page.waitForSelector('#saveSectionEditorBtn',{state:'hidden'});
      assert.equal(sections.at(-1).details.capacity,25);
      assert.equal(sections.at(-1).sectionName,'Lily');
      await page.goto('https://localhost/academic_years_master.html');
      await page.waitForFunction(()=>document.querySelector('#academicYearInstitutionSelect')?.value==='one');
      assert.equal(await page.locator('.academic-year-edit:enabled').count(),0);
      await page.goto('https://localhost/campus_management.html');
      await page.waitForFunction(()=>document.querySelector('#campusInstitutionSelect')?.value==='one');
      assert.equal(await page.locator('.campus-edit:enabled').count(),0);
      assert.equal(institutionRequests,before);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,'guided draft, resume, campus review and quick setup passed');
    }
  }finally{await browser.close();}
})();

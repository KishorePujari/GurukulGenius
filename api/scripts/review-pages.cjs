// Offline browser audit. Only locally served files and synthetic API responses.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path');
const web=path.resolve(__dirname,'../../web');
const read=name=>fs.readFileSync(path.join(web,name),'utf8');
const permissions=[...new Set([...read('shell.js').matchAll(/'([a-z_]+(?:\.[a-z_]+)+)'/g)]
  .map(m=>m[1]).filter(p=>!p.endsWith('.html')))];
const files=fs.readdirSync(web).filter(f=>f.endsWith('.html')&&(!process.env.PAGES||new RegExp(process.env.PAGES).test(f)));
const output=process.argv[2]||'page-review.json';
const results={};
async function review(browser,file){
  const errors=new Set(),page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.setDefaultTimeout(6000);
  const teacherReview=file==='homework_detail.html'&&process.env.HOMEWORK_REVIEW==='teacher';
  const requester=file==='attendance_leaves.html'&&process.env.LEAVE_REVIEW!=='staff';
  const role=requester?'PARENT':teacherReview?'TEACHER':file==='school_health.html'?'HEALTH_OFFICER':/parent|circulars_feed|circular_detail|^notice_board|homework_detail/.test(file)?'PARENT':
    /attendance_take|manage_homework|marks_entry|sync_center|payslips/.test(file)?'TEACHER':'COMPANY_CEO';
  const profile={roleCode:role,profileId:'self',tenantId:'school',campusId:'site',name:'Sample User',tenantName:'Sample School'};
  const result=results[file]={role,states:{}};
  page.on('pageerror',e=>errors.add(e.message.slice(0,110)));
  page.on('dialog',d=>{errors.add('native dialog');void d.dismiss()});
  await page.addInitScript(({profile,file})=>{
    localStorage.gg_ui_mode='neo';
    localStorage.gg_theme_mode='dark';
    if(!/^(index|forgot_password|dev_login|demo_login|activate_.*|donate|apply)\./.test(file))
      localStorage.gg_auth=JSON.stringify({token:'sample-token',activeProfile:profile});
    if(file==='sync_center.html')window.GGNative={supportsOfflineJobs:()=>true};
  },{profile,file});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.origin!=='https://localhost')return route.abort();
    if(name==='dev_test_users.js')return route.fulfill({body:'window.GG_DEV_TEST_USERS={users:[]}'});
    if(/^(assets\/brand\/)?[\w.-]+\.(html|js|css|png|svg|webmanifest)$/.test(name)&&fs.existsSync(path.join(web,name)))
      return route.fulfill({path:path.join(web,name)});
    if(!name.startsWith('v1/')||name.endsWith('/events'))return route.abort();
    if(file.endsWith('academic_calendar.html')&&name.startsWith('v1/timetable/')){
      const event={id:'e',kind:'Holiday',title:'Campus holiday',from:'2035-01-03',to:'2035-01-03'};
      return route.fulfill({json:{ok:true,schools:[{id:'school',name:'School'}],campuses:[{id:'site',name:'Campus'},{id:'west',name:'West'}],
        years:[{id:'year',name:'2035',start:'2035-01-01',end:'2035-12-31',current:true}],
        version:1,publishedVersion:1,mode:'reset',events:[event],workingDays:[1,2,3,4,5],
        plan:{days:[1,2,3,4,5],events:[event],slots:[],cover:[],unavailable:[]},history:[],issues:[],
        refs:{sections:[{id:'section',name:'Class 2 / Sunflower'}],teachers:[],subjects:[],assignments:[]}}});
    }
    if(name==='v1/attendance/ward-summary'&&file==='attendance_parent.html'){
      const month=url.searchParams.get('month');
      const daily=Array.from({length:20},(_,i)=>({date:month+'-'+String(i+1).padStart(2,'0'),
        [i===3?'absent':i===10?'leave':i===15?'late':'present']:1}));
      const totals={present:17,absent:1,leave:1,late:1,totalMarked:20,attendancePercent:90};
      return route.fulfill({json:{ok:true,daily,totals,student:{courseName:'Class 4',sectionName:'A',campusName:'Main Campus'},
        peer:{sectionStrength:32,medianPercent:88,myPercentile:72},trend:{previous:[],months:(url.searchParams.get('series')||month).split(',').map(month=>({month,totals}))}}});
    }
    if(file==='attendance_leaves.html'&&name==='v1/attendance/wards')
      return route.fulfill({json:{ok:true,rows:[{studentId:'child',fullName:'Student',sectionName:'Class 4 A'}]}});
    if(file==='attendance_leaves.html'&&name==='v1/attendance/leaves')
      return route.fulfill({json:{ok:true,canRequest:requester,canReview:!requester,canCancel:requester,rows:[
        {leave_request_id:'one',student_name:'Student',section_name:'Class 4 A',from_date:'2026-12-28',to_date:'2026-12-29',total_days:2,reason:'Family visit',status:'PENDING'},
        {leave_request_id:'two',student_name:'Student',section_name:'Class 4 A',from_date:'2026-11-12',to_date:'2026-11-12',total_days:1,reason:'Medical appointment',status:'APPROVED'}].filter(r=>!url.searchParams.get('status')||url.searchParams.get('status')===r.status)}});
    if(file==='homework_parent.html'&&name==='v1/homework/lookups')
      return route.fulfill({json:{ok:true,viewerType:'PARENT',institutions:[{id:'school',name:'School'}],wards:[{studentId:'child',fullName:'Student'}]}});
    if(file==='homework_parent.html'&&name==='v1/homework')
      return route.fulfill({json:{ok:true,rows:[
        {homeworkId:'math',title:'Fractions in everyday life',subjectName:'Mathematics',courseName:'Class 4',sectionName:'A',mode:'TEXT',dueAt:'2030-12-27T11:30Z'},
        {homeworkId:'reading',title:'Reading journal',subjectName:'English',mode:'CLASSROOM',submittedWards:1,dueAt:'2030-12-27T11:30Z'},
        {homeworkId:'science',title:'Observe the night sky',subjectName:'Science',mode:'PRACTICE'}]}});
    if(file==='homework_detail.html'&&name==='v1/homework/math')
      return route.fulfill({json:{ok:true,viewerType:role,scopedToWards:!teacherReview,canManage:teacherReview,canEvaluate:teacherReview,
        submissions:teacherReview?[{student_id:'child',attempt_number:1,text_answer:'Half an apple.',status:'SUBMITTED'}]:[],
        homework:{institution_id:'school',title:'Fractions in everyday life',
        course_name:'Class 4',section_name:'A',subject_name:'Mathematics',assigned_by:'Class teacher',assigned_at:'2030-12-23T08:30Z',
        description:'Find three examples of fractions at home.\nExplain one of them in your own words.',estimated_time_minutes:20,max_marks:10,
        status:'PUBLISHED',submission_mode:'TEXT',due_at:'2030-12-27T11:30Z'},tracking:{roster:[{id:'child',name:'Student'}],changes:[]}}});
    if(file==='circular_detail.html'&&name==='v1/circulars/lookups')return route.fulfill({json:{ok:true,canResponse:true}});
    if(file==='circular_detail.html'&&name==='v1/circulars/photo')
      return route.fulfill({json:{ok:true,row:{title:'Class Photo Registration',circular_type:'REGISTRATION',status:'PUBLISHED',
        campus_name:'Main Campus',created_by_name:'School Office',created_at:'2026-12-26T08:15Z',due_at:'2030-12-27T18:45Z',
        content_text:'Confirm whether your child would like to join the annual class photo order.',
        targeted:true,sharedResponse:true,respondedByMe:true,requires_response:true,response_mode:'YES_NO',myResponse:{yes_no_value:true}}}});
    if(file==='circulars_feed.html'&&name==='v1/circulars')
      return route.fulfill({json:{ok:true,canAcknowledge:true,total:2,totalPages:1,rows:[
        {circularId:'one',title:'Reading journal',campusName:'Main Campus',requiresAcknowledgement:true,createdAt:'2026-12-27T10:00Z',contentText:'Please check the reading journal and acknowledge this message.'},
        {circularId:'two',title:'Class photo registration',responseMode:'YES_NO',respondedByMe:true,myResponseDisplay:'Yes',createdAt:'2026-12-26T10:00Z'}]}});
    if(file==='notice_board.html'&&name==='v1/notices')
      return route.fulfill({json:{ok:true,total:1,totalPages:1,rows:[{noticeId:'one',title:'Library week',campusName:'Main Campus',
        createdAt:'2026-12-27T10:00Z',contentText:'Bring your favourite book.'}]}});
    if(file==='notice_board.html'&&name==='v1/notices/receipt')
      return route.fulfill({json:{ok:true,receipt:{readAt:'2026-12-28T10:00Z'}}});
    if(file==='manage_notice_board.html'&&name==='v1/notices/lookups')
      return route.fulfill({json:{ok:true,canManage:true,schoolWide:true,institutionId:'school',
        institutions:[{id:'school',name:'School'}],campuses:[{id:'site',name:'Campus'}],
        roles:[{roleCode:'PARENT',roleName:'Parents'}],
        sections:[{id:'class',name:'Class 2 / Sunflower',campus_id:'site',course_id:'course',course_name:'Class 2'}]}});
    if(file==='manage_circulars.html'&&name==='v1/circulars/lookups')
      return route.fulfill({json:{ok:true,canManage:true,institutionId:'school',
        institutions:[{id:'school',name:'School'}],campuses:[{id:'site',name:'Campus'}],
        roles:[{roleCode:'PARENT',roleName:'Parents'}],editor:{admin:true,leader:true,settings:{teacher_approval:true},
          sections:[{id:'class',name:'Class 2 / Sunflower',campus_id:'site'}],groups:[]}}});
    if(file==='manage_homework.html'&&name==='v1/homework/workflow')
      return route.fulfill({json:{ok:true,students:[{id:'pupil',name:'Sample student'}],groups:[],minutes:90,date:route.request().postDataJSON().date}});
    if(file==='manage_homework.html'&&name==='v1/homework/lookups')
      return route.fulfill({json:{ok:true,canCreate:true,canManage:true,periods:[],institutionId:'school',
        institutions:[{id:'school',name:'School'}],campuses:[{id:'site',name:'Campus'}],courses:[{id:'course',name:'Class 2'}],
        academicYears:[{id:'year',name:'Current',isCurrent:true}],subjects:[{id:'math',name:'Maths'},{id:'art',name:'Art'}],
        teaching:[{sectionId:'class',subjectId:'math'}],sections:[{id:'class',name:'Sunflower',courseId:'course',campusId:'site',academicYearId:'year'}]}});
    const layout={widgets:['inbox'],actions:['notifications_communication']};
    return route.fulfill({json:{ok:true,activeProfile:profile,profiles:[profile],requiresPasswordChange:file.startsWith('first_login'),
      snapshot:{...profile,effectivePermissions:permissions,effectiveFeatureFlags:[]},
      isEnabled:true,canManage:true,canManageSoftware:true,canCreate:true,
      institutions:[{id:'school',name:'School'}],schools:[{id:'school',name:'School'}],campuses:[{id:'site',name:'Campus'}],
      wards:[{studentId:'child',fullName:'Student'}],roles:[],access:{},items:[],rows:[],data:{},current:layout,available:layout,
      schoolsList:[],years:[],academicYears:[],courses:[],subjects:[],sections:[],messages:[],preferences:[],threads:[],total:0,
      title:'School campaign',mode:'Once',kind:'Donation',goal:10000,received:100,school:'School',campus:'Campus',section:'Class A',
      messageTypes:[],reminderTypes:[],profile:null,studentId:'child',institutionId:'school',campusId:'site'}});
  });
  try{
    const query=requester?'?mode=requester':teacherReview?'?id=math':file==='homework_detail.html'?'?id=math&from=parent':file==='circular_detail.html'?'?id=photo':file.startsWith('activate_')?'#'+'a'.repeat(64):'';
    await page.goto('https://localhost/'+file+query,{waitUntil:'load'});
    if(file==='attendance_parent.html'){
      await page.locator('#atpCalendar .gm-day[data-tone=PRESENT]').first().waitFor();
      await page.click('#atpPercentileInfoBtn');
      await page.locator('#atpPercentileInfoText').waitFor();
      await page.click('#atpPercentileInfoBtn');
    }
    if(file==='attendance_leaves.html'){
      await page.locator(requester?'.al-cancel':'.al-approve').waitFor();
      if(await page.isVisible('#alRequestBtn')!==requester||await page.isVisible('.al-reject')===requester)errors.add('Leave access controls');
      await page.selectOption('#alStatusFilter','APPROVED');
+      await page.waitForFunction(()=>document.querySelectorAll('.leave-entry').length===1);
      await page.selectOption('#alStatusFilter','');
      await page.waitForFunction(()=>document.querySelectorAll('.leave-entry').length===2);
    }
    if(file==='homework_parent.html'){
      await page.locator('#hwpFeed .news-done').waitFor();
      if(await page.locator('#hwpFeed a').count()!==3)errors.add('Missing homework links');
    }
    if(teacherReview){
      await page.locator('#hwProgress textarea[name=feedback]').waitFor();
      await page.locator('#hwProgress input[name=marks]').fill('8');
      if(!await page.isVisible('#hwAttachmentOpenBtn')||await page.isVisible('#hwParentView'))errors.add('Teacher controls');
    }else if(file==='homework_detail.html'){
      await page.locator('#hwProgress textarea[name=answer]').waitFor();
      if(await page.isVisible('#hwAttachmentOpenBtn')||await page.isVisible('.hw-files'))errors.add('Unexpected family attachment controls');
    }
    if(file==='circular_detail.html'){
      await page.locator('#cdResponseUi .news-done').filter({hasText:'Yes'}).waitFor();
      if(await page.isVisible('#cdSubmitResponseBtn')||await page.isVisible('#cdAudience'))errors.add('Redundant family controls');
    }
    const destination=({'hr_settings.html':'registration_designer.html','employee_salary.html':'staff_settings.html','timetable_exams.html':'timetable.html',
      'onboarding.html':'institution_management.html','readiness.html':'institution_management.html'})[file]||file;
    if(destination!==file)await page.waitForURL('**/'+destination+'*');
    await page.waitForFunction(()=>document.body.dataset.theme && !document.querySelector('#pageAccessStatus')?.textContent.trim());
    await page.waitForTimeout(200);
    result.destination=new URL(page.url()).pathname.slice(1);
    if(result.destination!==destination)errors.add('Unexpected redirect');
    result.initialTheme=await page.evaluate(()=>[document.body.dataset.uiMode,document.body.dataset.theme]);
    result.status=await page.evaluate(()=>document.querySelector('#pageAccessStatus')?.textContent.trim()||
      (document.querySelector('main')?.innerText.trim().length>12?'rendered':'limited'));
    if(result.initialTheme.join('/')!=='neo/dark')errors.add('Saved theme not applied');
    if(result.status!=='rendered')errors.add('Page content missing');
    if(file==='circulars_feed.html'&&await page.locator('.circular-tabs a').count()!==1)errors.add('Parent circular navigation');
    if(file==='circulars_feed.html'){
      await page.locator('#cfList [data-action=ack]').waitFor();
      await page.locator('#cfList .news-done').waitFor();
      if(await page.locator('.circular-tabs').isVisible())errors.add('Redundant tab');
    }
    if(file==='notice_board.html'){
      await page.getByText('Bring your favourite book.').waitFor();
      if(await page.locator('#nbBody summary').count())errors.add('Unexpected notice toggle');
      await page.locator('#nbBody small[data-state=done]').waitFor();
    }
    if(file==='academic_calendar.html')await page.locator('#ttAgenda .entry').filter({hasText:'Campus holiday'}).waitFor();
    if(file==='manage_academic_calendar.html'){
      await page.selectOption('#events [name=kind]','Half-day');
      await page.fill('#events [name=title]','Early closing');
      await page.fill('#events [name=cutoff]','12:30');
      await page.selectOption('#eventScope','selected');
      await page.check('#eventSections input');
      await page.click('#events button');
      await page.getByText(/Early closing.*12:30.*Sunflower/i).first().waitFor();
      await page.getByText('Copy or import dates').click();
      await page.selectOption('#sourceCampus','west');
      await page.click('#copyDates');
      await page.locator('#datePreview').getByText(/0 to add, 1 skipped/).waitFor();
    }
    if(file==='manage_notice_board.html'){
      await page.click('#mnAddBtn',{timeout:4000});
      await page.selectOption('#mnFormCampus','site');
      await page.selectOption('#mnScope','classes');
      await page.click('#mnSections summary');
      await page.click('[data-course="course"]');
      if(!await page.isChecked('#mnRole_PARENT')||!await page.isChecked('#mnSections input'))errors.add('Notice audience');
      await page.fill('#mnSendAt','2035-10-02T08:00');
      await page.locator('#mnTitle').focus();
      if(await page.inputValue('#mnFormStatus')!=='PUBLISHED')errors.add('Schedule control');
    }
    if(file==='manage_circulars.html'){
      await page.click('#mcAddBtn');
      await page.selectOption('#mcFormType','CONSENT');
      if(!await page.isVisible('#mcBoth')||await page.inputValue('#mcResponseMode')!=='CONSENT')errors.add('Guardian controls');
      await page.selectOption('#mcFormType','POLL');
      await page.selectOption('#mcSections','class');
      if(!await page.isChecked('#mcRole_PARENT')||await page.isVisible('#mcBoth')||!await page.isVisible('#mcResponseOptions'))errors.add('Poll targeting');
    }
    if(file==='manage_homework.html'){
      await page.locator('#hwOpenCreateBtn').click({timeout:4000});
      if(await page.isChecked('#hwDeadline')||await page.isVisible('#hwModalDueAt'))errors.add('Deadline enabled by default');
      await page.check('#hwDeadline');
      if(!await page.isVisible('#hwModalDueAt')||!await page.inputValue('#hwModalDueAt'))errors.add('Suggested deadline missing');
      await page.uncheck('#hwDeadline');
      await page.selectOption('#hwKind','ONLINE');
      if(!await page.isVisible('#hwMode'))errors.add('Online format missing');
      await page.selectOption('#hwKind','PRACTICE');
      if(await page.isVisible('#hwMode')||await page.inputValue('#hwModalDueAt'))errors.add('Practice control mismatch');
      await page.selectOption('#hwKind','CLASSROOM');
      await page.locator('#hwPeople option').first().waitFor({state:'attached',timeout:4000});
      if(await page.inputValue('#hwModalSubject')!=='math'||await page.inputValue('#hwModalSection')!=='class')errors.add('Homework defaults');
      await page.locator('#hwOptions summary').click();
      await page.selectOption('#hwAudience','selected');
      await page.selectOption('#hwPeople','pupil');
      if(!await page.isVisible('#hwPeople'))errors.add('Homework recipients hidden');
    }
    await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
    for(const width of [390,1366]){
      await page.setViewportSize({width,height:width===390?844:900});
      for(const mode of ['accessible','neo'])for(const theme of ['light','dark']){
        const key=width+'-'+(mode==='neo'?'Wow':'Classic')+'-'+theme;
        result.states[key]=await page.evaluate(async({mode,theme})=>{
          document.body.dataset.theme=theme;
          document.body.dataset.uiMode=mode;
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          const overflow=document.documentElement.scrollWidth-innerWidth;
          const clipped=[...document.querySelectorAll('.mobile-bottom-btn span,.dashboard-tabbar-browser')].some(e=>e.scrollWidth>e.clientWidth+1);
          const audit=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},
            resultTypes:['violations','incomplete']});
          const issues=Object.fromEntries(audit.violations.map(v=>[v.id,v.nodes.map(n=>n.target.join(' '))]));
          const contrast=audit.violations.find(v=>v.id==='color-contrast')?.nodes.map(n=>[n.target[0],n.any[0]?.data]);
          const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
          const focus=[...document.querySelectorAll('a[href],button,select,input,textarea,summary')].filter(e=>visible(e)&&!e.disabled);
          return {overflow,clipped,issues,contrast,manual:audit.incomplete.map(v=>v.id),controls:focus.length,
            smallItems:focus.filter(e=>e.offsetHeight<24&&e.offsetWidth<24).map(e=>e.id||String(e.className)||e.tagName),
            heading:!!document.querySelector('h1'),small:focus.filter(e=>e.offsetHeight<24&&e.offsetWidth<24).length};
        },{mode,theme});
        if(process.env.REVIEW_SHOTS&&new RegExp(process.env.REVIEW_SHOTS).test(file))
          await page.screenshot({path:path.join(path.dirname(output),file+'-'+key+'.png')});
      }
    }
  }catch(e){errors.add(e.message.slice(0,150))}
  finally{result.errors=[...errors];await page.close();}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  const queue=[...files];
  try{
    await Promise.all(Array.from({length:4},async()=>{
      while(queue.length){
        await review(browser,queue.shift());
        fs.writeFileSync(output,JSON.stringify(results));
      }
    }));
  }finally{await browser.close();}
  const counts={};
  for(const row of Object.values(results))for(const state of Object.values(row.states))
    for(const id of Object.keys(state.issues))counts[id]=(counts[id]||0)+1;
  console.log(files.length,'routes',counts);
  if(Object.values(results).some(row=>row.errors.length||Object.keys(row.states).length!==8||
    Object.values(row.states).some(s=>!s.heading||s.clipped||s.overflow||Object.keys(s.issues).length)))process.exitCode=1;
})();

const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for (const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:850}});
      await page.emulateMedia({reducedMotion:'reduce'});
      const checkColors=async name=>{
        if(!await page.evaluate(()=>!!window.axe))await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
        for(const mode of ['accessible','neo']){
          const issues=await page.evaluate(async mode=>{
            document.body.dataset.uiMode=mode;
            document.body.dataset.theme='dark';
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            const result=await axe.run(document,{runOnly:['color-contrast']});
            return result.violations.flatMap(v=>v.nodes.map(n=>[n.target,n.any[0]?.data?.fgColor,n.any[0]?.data?.bgColor]));
          },mode);
          if(issues.length)errors.push(JSON.stringify({name,mode,issues}));
          for(const field of await page.locator('#rhChoices label:visible,.gg-pref-line:visible,.hw-modal-layout > label:visible').all()){
            const color=await field.evaluate(el=>getComputedStyle(el).color);
            assert.notEqual(color,'rgb(51, 65, 85)',name+' has a light-theme label on dark');
          }
          if(process.env.REVIEW_SHOTS&&width===390)
            await page.screenshot({path:path.join(require('node:os').tmpdir(),name+'-'+mode+'.png')});
        }
      };
      page.setDefaultTimeout(3500);
      const errors=[],requests=[];
      page.on('pageerror',err=>errors.push(err.message));
      const profile={tenantId:'school',profileId:'self',roleCode:width===390?'PARENT':'TEACHER',name:'Sample User'};
      let pilot=true;
      let permissions=['dashboard.view','notifications.view','circular.view','admissions.approve','fees.view'];
      let delivery,responded,personal,assigned,changes;
      let roster=[],landing;
      const layout={widgets:['inbox'],actions:['circulars_feed','notifications_communication']};
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      await page.route('**/*',async route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file)||/^assets\/brand\/[\w-]+\.(svg|png)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/')) return route.abort();
        requests.push(file);
        if(file.endsWith('/students/list'))return route.fulfill({json:{ok:true,rows:roster}});
        if(file.endsWith('/attendance/capability-status'))return route.fulfill({json:{ok:true,isEnabled:true}});
        if(file.endsWith('/attendance/sessions') && new URL(route.request().url()).searchParams.get('pageSize')==='100')
          return route.fulfill({json:{ok:true,rows:[{sessionId:'prior',attendanceDate:'2026-07-14',periodNo:2}]}});
        if(file.endsWith('/attendance/leaves'))return route.fulfill({json:{ok:true,rows:[{studentId:'student1'}]}});
        if(file.endsWith('/attendance/lookups'))return route.fulfill({json:{ok:true,canTakeAttendance:true,
          currentLesson:new URL(route.request().url()).searchParams.has('currentLesson')?
            {sectionId:'sec',period:3,day:await page.evaluate(()=>window.GGAttendanceCommon.getTodayIso())}:undefined,
          institutions:[{id:'school',name:'School'}],campuses:[{id:'site',name:'Site'}],
          courses:[{id:'c',name:'Class 6'}],academicYears:[{id:'year',name:'Current',isCurrent:true}],
          sections:[{id:'sec',name:'A',campusId:'site',courseId:'c',academicYearId:'year'}]}});
        if(file.endsWith('/homework/lookups'))return route.fulfill({json:{ok:true,canCreate:true,viewerType:'TEACHER',
          institutions:[{id:'school',name:'School'}],campuses:[{id:'site',name:'Site'}],
          courses:[{id:'c',name:'Maths'}],subjects:[{id:'sub',name:'Maths'}],
          academicYears:[{id:'year',name:'Current',isCurrent:true}],
          sections:[{id:'sec',name:'A',campusId:'site',courseId:'c',academicYearId:'year'}],
          periods:[{sectionId:'sec',subjectId:'sub',campusId:'site',yearId:'year',period:2,phase:'Completed',
            topic:'Fractions',day:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date())}]}});
        if(file.endsWith('/notifications/preferences')){
          if(route.request().method()==='PATCH')changes=route.request().postDataJSON().updates;
          return route.fulfill({json:{ok:true,preferences:[
            {notificationCode:'SYSTEM',notificationName:'School alerts',enabled:true,isEditable:false},
            {notificationCode:'NEWS',notificationName:'School news',enabled:!changes,isEditable:true},
            {notificationCode:'OTHER',notificationName:'Other news',enabled:true,isEditable:true}
          ]}});
        }
        if(file.endsWith('/dashboard/landing'))return route.fulfill({json:{ok:true,revision:'default',data:{},
          available:layout,current:personal||layout,campuses:[],canManage:width===1366,...landing}});
        if(file.endsWith('/dashboard/personal')){
          personal=route.request().postDataJSON().layout;
          return route.fulfill({json:{ok:true}});
        }
        if(file.endsWith('/dashboard/assignments'))return route.fulfill({json:{ok:true,school:true,campuses:[],
          roles:[{code:'ATTENDANT',name:'Attendant',template:'Transport',pool:layout}],assignments:[],templates:{Transport:layout}}});
        if(file.endsWith('/dashboard/assign')){
          assigned=route.request().postDataJSON();
          return route.fulfill({json:{ok:true}});
        }
        if (file.endsWith('/approve')) delivery=route.request().postDataJSON().delivery;
        if (file.endsWith('/circulars/response')) responded=route.request().postDataJSON().studentId;
        const studentId=new URL(route.request().url()).searchParams.get('studentId');
        const feed=file.endsWith('/circulars');
        if(file.endsWith('/events')) return route.abort();
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,
          snapshot:{...profile,effectivePermissions:permissions,effectiveFeatureFlags:pilot?[
            {featureCode:'BOT_ASSISTANT',isEnabled:false},{featureCode:'FEES_MANAGEMENT',isEnabled:false}]:[]},
          schools:[{id:'school',name:'School'}],campuses:[{id:'campus',name:'Campus'}],
          access:{approve:true},sections:[],inviteChannels:['MANUAL','SMS'],
          items:[{name:'Applicant',id:'application',status:'Verified',version:1}],
          admission:'ADM',invitation:{status:'Manual',link:{token:'a'.repeat(64),name:'Parent',masked:'******1234'}},
          wards:['first','second'].map(studentId=>({studentId,fullName:studentId})),
          preferences:[],messageTypes:[],reminderTypes:[],threads:[],profile:null,
          rows:feed?[{circularId:'poll',title:'Poll for '+studentId,responseMode:'YES_NO'},
            {circularId:'options',title:'Choose activities',responseMode:'MULTI_SELECT',
              responseOptions:[{optionId:'read',optionLabel:'Reading'},{optionId:'play',optionLabel:'Sports'}]}]:[]}});
      });
      const check=async id=>{
        await page.locator('#'+id+'TabBtn.active[aria-selected=true]').waitFor({state:'attached'});
        assert.equal(await page.locator('.dashboard-tab-btn:visible').count(),width===390?0:pilot?4:5);
        assert.equal(await page.locator('.dashboard-tab-btn.active').count(),1);
        assert.equal(await page.locator('#pageAccessStatus').isVisible(),false);
      };
      await page.goto('https://localhost/dashboard.html');
      await check('dashboard');
      assert.equal(await page.locator('#botLauncher').isVisible(),false);
      assert.equal(await page.locator('#guruTabBtn').isVisible(),false);
      assert.equal(await page.locator('[data-mobile-action="guru"]').count(),0);
      assert.equal(await page.evaluate(()=>window.GGShell.canOpen('fees_collections')),false);
      pilot=false;
      permissions=permissions.filter(p=>p!=='fees.view');
      await page.reload();
      await check('dashboard');
      await page.locator('.gg-skip').focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'pageContent');
      const openProfile=async()=>{
        await page.click('#userAvatarBtn');
        if(width===390)await page.getByRole('link',{name:'My profile',exact:true}).click();
      };
      if(width===390){
        await page.click('#userAvatarBtn');
        await page.getByRole('dialog',{name:'Profile and settings'}).waitFor();
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'userAvatarBtn');
        for(const [key,pattern] of [['theme',/Switch to (light|dark) mode/i],['uiMode',/Switch to (Classic|Wow) style/i]]){
          const initial=await page.evaluate(key=>document.body.dataset[key],key);
          for(const restore of [false,true]){
            await page.click('#userAvatarBtn');
            await page.getByRole('button',{name:pattern}).click();
            assert.equal(await page.evaluate(key=>document.body.dataset[key],key)===initial,restore);
          }
        }
        await page.click('#rhOptions');
        await page.getByRole('button',{name:'Personalize',exact:true}).click();
      }else{
        await page.focus('#dashboardTabBtn');
        await page.keyboard.press('ArrowRight');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'tasksTabBtn');
        await page.keyboard.press('Home');
        assert.equal(await page.evaluate(()=>document.activeElement.id),'dashboardTabBtn');
        await page.click('#rhEdit');
      }
      await checkColors('editor');
      await page.click('[aria-label="Move Circulars down"]');
      await page.click('#rhSave');
      await page.getByText('Dashboard saved.').waitFor();
      assert.equal(personal.actions[0],'notifications_communication');
      assert.equal(await page.locator('#dashSubAttendancePane').isVisible(),false);
      assert.ok(!requests.some(x=>x.startsWith('v1/attendance/')));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(width===1366){
        await page.click('#rhAssign');
        await page.click('#rhSave');
        await page.getByText('Dashboard saved.').waitFor();
        assert.equal(assigned.roleCode,'ATTENDANT');
      }else assert.equal(await page.locator('#rhAssign').count(),0);
      await page.click(width===390?'#mobileBottomNav [data-mobile-route*="notifications_communication"]':'#notificationsTabBtn');
      await check('notifications');
      if(width===390)await openProfile();
      else await page.click('#profileTabBtn');
      await check('profile');
      await page.getByText(/Sample User/).first().waitFor();
      await page.getByText('School alerts',{exact:true}).waitFor();
      await checkColors('preferences');
      for(const style of ['neo','accessible'])for(const theme of ['dark','light']){
        await page.evaluate(([style,theme])=>{
          document.body.dataset.uiMode=style;
          document.body.dataset.theme=theme;
        },[style,theme]);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),style+' '+theme);
        await page.getByLabel('School news',{exact:true}).focus();
        assert.ok(await page.evaluate(()=>document.activeElement.type==='checkbox'));
      }
      assert.equal(await page.locator('#personalPreferencesPane input').count(),2);
      await page.getByLabel('School news',{exact:true}).uncheck();
      await page.click('#personalPrefsSaveBtn');
      await page.getByText('Preferences saved.',{exact:true}).waitFor();
      assert.deepEqual(changes,[{notificationCode:'NEWS',enabled:false}]);
      assert.equal(await page.locator('#personalStaffCard').isVisible(),false);
      if (width===390) assert.ok(!requests.some(url=>url.includes('/self/')));
      await page.click(width===390?'#mobileBottomNav [data-mobile-route$="#tasks"]':'#tasksTabBtn');
      await check('tasks');
      await page.locator('#tasksTabPane').waitFor();
      await page.getByRole('heading',{name:"Today's Work"}).waitFor();
      if(width===390)assert.ok(!requests.some(url=>url.endsWith('/hr-staff/tasks')));
      await page.click(width===390?'#mobileBottomNav [data-mobile-route="./dashboard.html"]':'#dashboardTabBtn');
      await check('dashboard');
      await openProfile();
      await check('profile');
      if (width===390) {
        await page.goto('https://localhost/circulars_feed.html');
        await page.getByText('Poll for first').waitFor();
        const option=page.locator('[data-option-id=read]');
        await option.click();
        assert.equal(await option.getAttribute('aria-pressed'),'true');
        await checkColors('poll');
        await option.click();
        assert.equal(await option.getAttribute('aria-pressed'),'false');
        await page.selectOption('#wardSelect','second');
        await page.getByText('Poll for second').waitFor();
        await page.click('[data-action=yes]');
        await page.getByText('Response saved.').waitFor();
        assert.equal(responded,'second');
        await page.reload();
        await page.getByText('Poll for second').waitFor();
      } else {
        await page.goto('https://localhost/admissions.html');
        await page.click('[data-op=approve]');
        await page.fill('[name=roll]','A1');
        await page.fill('[name=plan]','Standard');
        await page.click('#regCommit');
        await page.locator('#parentInvite').waitFor();
        assert.equal(delivery,'MANUAL');
        await page.goto('https://localhost/activate_user.html#'+'a'.repeat(64));
        await page.fill('[name=mobile]','9000000000');
        await page.check('[name=existing]');
        await page.fill('[name=password]','mock-password');
        await page.click('#activation button');
        await page.getByText(/Access activated/).waitFor();
        assert.ok(requests.includes('v1/invitations/activate'));
      }
      profile.roleCode='TEACHER';
      permissions=['dashboard.view','homework.view','homework.manage'];
      await page.goto('https://localhost/manage_homework.html?new=1');
      await page.locator('#hwModalTitleField').waitFor();
      if(width===390){
        assert.ok(await page.locator('#hwModalDescription').evaluate(e=>e.getBoundingClientRect().top <
          document.querySelector('#hwAdvancedDetails').getBoundingClientRect().top));
        await page.click('#hwAttachments summary');
        assert.ok(await page.locator('#hwModalAttachmentList').isVisible());
        await page.click('#hwAttachments summary');
        await page.locator('#hwModal .admin-modal-body').evaluate(e=>e.scrollTop=0);
      }
      await checkColors('homework');
      await page.evaluate(()=>window.GGShell.showErrorDialog('Please enter a title.'));
      await checkColors('validation');
      await page.click('#appErrorOkBtn');
      assert.equal(await page.inputValue('#hwModalTitleField'),'Fractions');
      assert.match(await page.textContent('#hwLessonDetail'),/Fractions/);
      assert.equal(await page.inputValue('#hwModalSection'),'sec');
      assert.ok(await page.isHidden('#hwModalSection'));
      assert.ok(await page.isVisible('#hwModalSection + .gg-fixed-choice'));
      assert.ok(await page.evaluate(()=>{
        const field=document.querySelector('#hwModalSection');
        const extra=new Option('Another section','sec2');
        field.add(extra);
        GGShell.showFixedChoice(field);
        const editable=field.getClientRects().length>0&&field.nextElementSibling.hidden;
        extra.remove();
        GGShell.showFixedChoice(field);
        return editable&&field.value==='sec';
      }));
      await page.fill('#hwModalTitleField','Custom title');
      await page.selectOption('#hwPeriod','');
      assert.ok(await page.isHidden('#hwLessonDetail'));
      await page.selectOption('#hwPeriod','0');
      assert.equal(await page.inputValue('#hwModalTitleField'),'Custom title');
      await page.focus('#hwCloseBtn');
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(()=>!!document.activeElement.closest('[role=dialog]')));
      await page.keyboard.press('Escape');
      await page.locator('#hwModalTitleField').waitFor({state:'hidden'});
      permissions=['dashboard.view','attendance.view','attendance.manage'];
      await page.goto('https://localhost/attendance_take.html?institutionId=school&section=sec');
      await page.getByText('No enrolled students found for this section.').waitFor();
      assert.ok(await page.isDisabled('#atSaveBtn'));
      assert.equal(await page.locator('[data-status-row]').count(),0);
      roster=[1,2].map(i=>({sectionId:'sec',studentId:'student'+i,rollNumber:i,fullName:'Student '+i}));
      await page.click('#atLoadBtn');
      await page.locator('[data-status-row]').first().waitFor({state:'attached'});
      if(width===390){
        assert.ok(await page.isHidden('#atFilters'));
        await page.click('#atHistory');
        await page.locator('#atSessionSelect').waitFor();
        await page.click('#atHistory');
        assert.ok(await page.isHidden('#atSessionSelect'));
        assert.equal(await page.locator('.at-student-card .at-approved:visible').count(),1);
        assert.ok(await page.locator('#atSaveBtn').evaluate(e=>e.getBoundingClientRect().bottom <=
          document.querySelector('#mobileBottomNav').getBoundingClientRect().top));
        await page.click('#atContext');
        await page.locator('#atFilters').waitFor();
        await page.click('#atContext');
        await page.selectOption('#atMobileView','carousel');
        await page.locator('.at-carousel-card').waitFor();
        await page.selectOption('#atMobileView','gallery');
        for (const mode of ['neo','accessible']) for (const theme of ['light','dark']) {
          const metrics=await page.evaluate(([mode,theme])=>{
            Object.assign(document.body.dataset,{uiMode:mode,theme});
            const rect=s=>document.querySelector(s).getBoundingClientRect();
            return [rect('.at-student-card').top,rect('#atSaveBtn').bottom,rect('#mobileBottomNav').top];
          },[mode,theme]);
          assert.ok(metrics[0]>0 && metrics[0]<360 && metrics[1]<=metrics[2],String(metrics));
        }
        await page.click('#atBulkMenu');
        await page.getByRole('button',{name:'Mark All Present',exact:true}).click();
      }else await page.click('#atAllPresent');
      assert.equal(await page.locator('[data-status-row="student1"] [data-status=LEAVE][aria-pressed=true]').count(),1);
      assert.equal(await page.locator('[data-status-row="student2"] [data-status=PRESENT][aria-pressed=true]').count(),1);
      assert.ok(await page.isEnabled('#atSaveBtn'));
      if(width===390){
        assert.deepEqual(await page.locator('.at-card-status:visible').allTextContents(),['Leave','Present']);
      }else{
        await page.locator('[data-status-row="student2"] .at-status-btn[data-status=LATE]').click();
        assert.equal(await page.locator('.at-status-btn[aria-pressed=true][data-status=LATE]').count(),1);
      }
      await checkColors('attendance');
      await page.goto('https://localhost/attendance_take.html');
      await page.locator('[data-status-row]').first().waitFor({state:'attached'});
      assert.equal(await page.inputValue('#atPeriod'),'3');
      assert.equal(await page.inputValue('#atSection'),'sec');
      assert.equal(await page.inputValue('#atCourse'),'c');
      assert.equal(await page.inputValue('#atAcademicYear'),'year');
      assert.ok(await page.isHidden('#atAcademicYear'));
      await page.route('**/attendance/policies/effective?*',route=>route.fulfill({
        json:{ok:true,attendanceMode:'TWICE_DAILY',afternoonStart:'00:00'}}));
      await page.reload();
      await page.locator('[data-status-row]').first().waitFor({state:'attached'});
      assert.equal(await page.inputValue('#atPeriod'),'2');
      assert.equal(await page.locator('#atPeriod option:checked').textContent(),'Afternoon');
      if(width===390)await page.click('#atContext');
      await page.selectOption('#atPeriod','1');
      await page.locator('.at-shell:not([inert]).has-roster').waitFor();
      assert.equal(await page.inputValue('#atPeriod'),'1');
      await page.unroute('**/attendance/policies/effective?*');
      permissions=[];
      await page.goto('https://localhost/personal_settings.html');
      await page.locator('#personalPasswordForm').waitFor();
      assert.equal(await page.locator('#notificationsTabBtn').isVisible(),false);
      assert.equal(await page.locator('#dashboardTabBtn').isVisible(),false);
      permissions=['dashboard.view','attendance.manage','homework.manage','timetable.view'];
      const session={sectionId:'sec',subjectId:'sub',campusId:'site',yearId:'year',period:2,phase:'Upcoming',
        course:'Grade 6',section:'A',subject:'Mathematics',topic:'Fractions',room:'Lab',day:'2026-07-14',start:'10:30',end:'11:15'};
      landing={serverTime:'2026-07-14T10:20:00+05:30',current:{actions:['attendance_take','manage_homework','timetable'],widgets:[]},
        periods:[{...session,start:'12:00',end:'12:45',period:3},session]};
      const home=async()=>{
        await page.goto('https://localhost/dashboard.html');
        await page.locator('#rhFocusTitle').waitFor();
      };
      await home();
      for(const style of ['neo','accessible'])for(const theme of ['dark','light']){
        await page.evaluate(([mode,theme])=>Object.assign(document.body.dataset,{uiMode:mode,theme}),[style,theme]);
        assert.equal(await page.textContent('#rhGreeting'),'Good morning, Sample');
        assert.equal(await page.textContent('#rhFocusTitle'),'Next class in 10 min');
        const art=await page.locator('#rhFocus').evaluate(el=>getComputedStyle(el,'::after').backgroundImage);
        assert.equal(art.includes('wow-maths.svg'),style==='neo');
        if(width===390){
          const layout=await page.evaluate(()=>({
            columns:getComputedStyle(document.querySelector('#roleHome .rh-actions')).gridTemplateColumns.split(' ').length,
            header:document.querySelector('.dash-top-strip').offsetHeight,
            options:document.querySelector('#rhOptions').offsetWidth
          }));
          assert.equal(layout.columns,3);
          assert.ok(layout.header<=62,JSON.stringify(layout));
          assert.equal(layout.options,44);
        }
        if(process.env.REVIEW_SHOTS)await page.screenshot({path:path.join(require('node:os').tmpdir(),'teacher-'+width+'-'+style+'-'+theme+'.png')});
        assert.match(await page.textContent('#rhFocusDetail'),/Mathematics.*Grade 6.*Fractions.*Lab/);
        assert.match(await page.getAttribute('#rhFocus a[href*="attendance_take"]','href'),/institutionId=school&section=sec&date=2026-07-14&period=2/);
        assert.match(await page.getAttribute('#rhFocus a[href*="manage_homework"]','href'),/period=2026-07-14%3Asec%3Asub%3A2/);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      const loads=requests.filter(x=>x==='v1/dashboard/landing').length;
      await page.evaluate(()=>{
        const start=Date.now();
        Date.now=()=>start+11*60000;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      assert.equal(await page.textContent('#rhFocusTitle'),'In class · 44 min left');
      assert.equal(requests.filter(x=>x==='v1/dashboard/landing').length,loads);
      profile.roleCode='PARENT';
      permissions=['dashboard.view','homework.view'];
      landing={serverTime:'2026-07-14T13:00:00+05:30',current:{actions:['homework_parent'],widgets:['homework']},
        studentId:'first',student:'First',data:{homework:{count:1,next:'2026-07-15T09:00:00+05:30'},fees:{overdue:7}}};
      await home();
      assert.equal(await page.textContent('#rhGreeting'),'Good afternoon, Sample');
      assert.match(await page.textContent('#rhFocus'),/Homework due/);
      assert.doesNotMatch(await page.textContent('#rhFocus'),/invoice/);
      profile.roleCode='DRIVER';
      permissions=['dashboard.view','transport.view'];
      landing={serverTime:'2026-07-14T18:00:00+05:30',current:{actions:['transport'],widgets:['routes']},
        data:{routes:{count:2,active:1}}};
      await home();
      assert.equal(await page.textContent('#rhGreeting'),'Good evening, Sample');
      assert.match(await page.textContent('#rhFocus'),/1 trip in progress/);
      landing.data.routes={count:0,active:0};
      await home();
      assert.match(await page.textContent('#rhFocus'),/No active routes assigned/);
      profile.roleCode='HR_ADMIN';
      permissions=['dashboard.view','hr.manage'];
      landing={current:{actions:['workflow_approvals'],widgets:[]},data:{approvals:{count:3}}};
      await home();
      assert.match(await page.textContent('#rhFocus'),/3 staff changes awaiting review/);
      assert.equal(await page.locator('#rhFocus a[href*="status=PENDING"]').count(),1);
      permissions=['dashboard.view'];
      await page.reload();
      await page.locator('#rhGreeting').waitFor();
      assert.equal(await page.locator('#rhFocus a[href*="status=PENDING"]').count(),0);
      assert.ok(await page.isHidden('#rhFocus'));
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,'tabs, tasks, profile and permission checks passed');
    }
  } finally {await browser.close();}
})();

const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for (const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(3500);
      const errors=[],requests=[];
      page.on('pageerror',err=>errors.push(err.message));
      const profile={tenantId:'school',profileId:'self',roleCode:width===390?'PARENT':'TEACHER',name:'Sample User'};
      let permissions=['dashboard.view','notifications.view','circular.view','admissions.approve'];
      let delivery,responded,personal,assigned,changes;
      const layout={widgets:['inbox'],actions:['circulars_feed','notifications_communication']};
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/')) return route.abort();
        requests.push(file);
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
          available:layout,current:personal||layout,campuses:[],canManage:width===1366}});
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
          snapshot:{...profile,effectivePermissions:permissions,effectiveFeatureFlags:[]},
          schools:[{id:'school',name:'School'}],campuses:[{id:'campus',name:'Campus'}],
          access:{approve:true},sections:[],inviteChannels:['MANUAL','SMS'],
          items:[{name:'Applicant',id:'application',status:'Verified',version:1}],
          admission:'ADM',invitation:{status:'Manual',link:{token:'a'.repeat(64),name:'Parent',masked:'******1234'}},
          wards:['first','second'].map(studentId=>({studentId,fullName:studentId})),
          preferences:[],messageTypes:[],reminderTypes:[],threads:[],profile:null,
          rows:feed?[{circularId:'poll',title:'Poll for '+studentId,responseMode:'YES_NO'}]:[]}});
      });
      const check=async id=>{
        await page.locator('#'+id+'TabBtn.active[aria-selected=true]').waitFor();
        assert.equal(await page.locator('.dashboard-tab-btn:visible').count(),5);
        assert.equal(await page.locator('.dashboard-tab-btn.active').count(),1);
        assert.equal(await page.locator('#pageAccessStatus').isVisible(),false);
      };
      await page.goto('https://localhost/dashboard.html');
      await check('dashboard');
      await page.locator('.gg-skip').focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'pageContent');
      await page.focus('#dashboardTabBtn');
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'tasksTabBtn');
      await page.keyboard.press('Home');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'dashboardTabBtn');
      await page.click('#rhEdit');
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
      await page.click('#notificationsTabBtn');
      await check('notifications');
      await page.click('#profileTabBtn');
      await check('profile');
      await page.getByText(/Sample User/).first().waitFor();
      await page.getByText('School alerts',{exact:true}).waitFor();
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
      await page.click('#tasksTabBtn');
      await check('tasks');
      await page.locator('#tasksTabPane').waitFor();
      await page.getByRole('heading',{name:"Today's Work"}).waitFor();
      if(width===390)assert.ok(!requests.some(url=>url.endsWith('/hr-staff/tasks')));
      await page.click('#dashboardTabBtn');
      await check('dashboard');
      await page.click('#userAvatarBtn');
      await check('profile');
      if (width===390) {
        await page.goto('https://localhost/circulars_feed.html');
        await page.getByText('Poll for first').waitFor();
        await page.selectOption('#wardSelect','second');
        await page.getByText('Poll for second').waitFor();
        await page.click('[data-action=yes]');
        await page.getByText('Circular feed loaded.').waitFor();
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
      assert.equal(await page.inputValue('#hwModalTitleField'),'Fractions');
      assert.equal(await page.inputValue('#hwModalSection'),'sec');
      await page.fill('#hwModalTitleField','Custom title');
      await page.selectOption('#hwPeriod','');
      await page.selectOption('#hwPeriod','0');
      assert.equal(await page.inputValue('#hwModalTitleField'),'Custom title');
      await page.focus('#hwCloseBtn');
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(()=>!!document.activeElement.closest('[role=dialog]')));
      await page.keyboard.press('Escape');
      await page.locator('#hwModalTitleField').waitFor({state:'hidden'});
      permissions=[];
      await page.goto('https://localhost/personal_settings.html');
      await page.locator('#personalPasswordForm').waitFor();
      assert.equal(await page.locator('#notificationsTabBtn').isVisible(),false);
      assert.equal(await page.locator('#dashboardTabBtn').isVisible(),false);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,'tabs, tasks, profile and permission checks passed');
    }
  } finally {await browser.close();}
})();

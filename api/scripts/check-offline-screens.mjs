import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {productionAsset} from '../../shared/release-web.mjs';

const browser=await chromium.launch({channel:'chrome'});
try {
  for(const mode of [false,'review','reconnect',true,'refresh','outage','teacher'])for(const screen of ['facilities','notifications_communication','personal_settings','fees_collections','library','exams_dashboard','students','homework_detail','homework_calendar','circular_detail','attendance_take','attendance_parent','manage_homework','homework_parent','timetable','notice_board','academic_calendar','attendance_leaves','circulars_feed']){
    if(screen==='facilities'&&mode!==true&&mode!=='refresh')continue;
    if(mode==='review'&&screen!=='homework_detail')continue;
    if(mode&&mode!=='review'&&!(mode===true&&['homework_detail','circular_detail','notifications_communication'].includes(screen))&&['notifications_communication','personal_settings','fees_collections','library','exams_dashboard','students','homework_detail','homework_calendar','circular_detail'].includes(screen))continue;
    const online=mode==='reconnect'||mode==='review'?false:mode;
    if(mode==='reconnect'&&!['attendance_leaves','notice_board'].includes(screen))continue;
    if(online==='teacher'&&screen!=='homework_parent')continue;
    if(online==='outage' && !['notice_board','attendance_parent'].includes(screen))continue;
    if(online==='refresh' && !['homework_parent','facilities'].includes(screen))continue;
    const page=await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(4000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(screen,e.stack);});
    await page.route('https://school.test/**',r=>r.request().url().endsWith('/offline-data.js')
      ?r.fulfill({contentType:'application/javascript',body:productionAsset('offline-data.js')})
      :r.fulfill({contentType:'text/html',
      body:'<body data-schedule="'+screen+'" data-title="Schedule" data-page="'+screen+'" data-mode="view"></body>'}));
    await page.goto('https://school.test/'+screen+'.html'+(screen==='notifications_communication'&&online?'?view=messages':screen==='attendance_leaves'?'?mode=requester':screen==='homework_detail'?'?from=parent&id=reading':screen==='homework_calendar'?'?from=feed':screen==='circular_detail'?'?id=c1':''));
    await page.context().setOffline(!online);
    await page.evaluate(({screen,online,mode})=>{
      const roleCode=mode!=='review'&&online!=='teacher'&&['fees_collections','library','exams_dashboard','homework_detail','homework_calendar','circular_detail','homework_parent','attendance_parent','notice_board','attendance_leaves','circulars_feed'].includes(screen)?'PARENT':'TEACHER';
      const profile={tenantId:'school',campusId:'campus',profileId:'profile',roleCode};
      const auth={session:'opaque',activeProfile:profile};
      localStorage.gg_auth=JSON.stringify(auth);
      localStorage.gg_active_ward_school_profile='student';
      window.GG_CONFIG={nativeApp:true,API_ROOT:location.origin,API_V1_ROOT:location.origin+'/v1'};
      window.GGSession={read:async()=>({...auth,token:'opaque'})};
      window.GGBundledScreen=!online && screen!=='homework_parent';
      if(online){
        window.GGSession.renew=async()=>false;
        window.GGSession.update=async()=>{};
        window.calls=[];
        window.downloads=[];
        window.fetch=async(url,options)=>{
          const path=new URL(url).pathname;
          calls.push(path);
          if(online==='outage'||online==='teacher')return new Response('',{status:503});
          if(path==='/v1/sync-telemetry/download'){
            downloads.push(JSON.parse(options.body));
            if(window.failOnce){
              window.failOnce=false;
              return new Response('',{status:503});
            }
            if(downloads.at(-1).notices)return Response.json({ok:true,feeds:{notices:{order:[],changed:[]}}});
            return Response.json({ok:true,feeds:{homework:{order:['new'],changed:[{
              id:'new',title:'Updated assignment',body:'Chapter two',revision:'a'.repeat(64),date:day,workRevision:3
            }]}}});
          }
          if(path==='/v1/auth/me/bootstrap')return new Promise(resolve=>{
            window.release=()=>resolve(online==='refresh'?Response.json({ok:true,profiles:[profile],activeProfile:profile,
              snapshot:{...profile,effectivePermissions:records['feed:navigation-v1'].permissions,effectiveFeatureFlags:[]}}):
              Response.json({ok:false,error:'Access denied'},{status:403}));
          });
          if(path==='/v1/enrollment/wards')return Response.json({ok:true,wards:[{studentId:'student',fullName:'Student'}]});
          if(path==='/v1/homework'){
            window.header=options.headers['X-GG-Rows'];
            return Response.json({ok:true,scopedToWards:true,ggParts:[['a'.repeat(32),{homeworkId:'new',
              status:'PUBLISHED',institutionId:'school',campusId:'campus',title:'Updated assignment',dueAt:day}]]});
          }
          return Response.json({ok:true,feeds:{}});
        };
      }
      const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
      const section={id:'section',name:'A',label:'Grade A',campusId:'campus',courseId:'course',academicYearId:'year',
        daily:true,taken:[],periods:[],students:[{id:'one',name:'First',roll:'1'},{id:'two',name:'Second',roll:'2',leave:true}]};
      const records={
        'feed:photo:/uploads/student-photos/one.jpg':{version:'11111111-1111-4111-8111-111111111111',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='},
        'feed:private:review:reading':{value:{homework:{campus_id:'campus',revision:2,status:'PUBLISHED',submission_mode:'TEXT'},
          tracking:{roster:[{id:'student',name:'Sam'}],changes:[]},canEvaluate:true,
          submissions:[{student_id:'student',submission_id:'attempt',attempt_version:'version',attempt_number:1,text_answer:'Essay'}]}},
        'feed:private:receipts:campus:year':{value:{schoolId:'school',campusId:'campus',yearId:'year',ward:'student',
          copies:[{plan:'Term one',receipt:'receipt1',invoice:'invoice1',amount:'500',expires:Date.now()+60000}]}},
        'feed:private:employee-leave':{value:{balances:[{leave_type:'CASUAL',balance_days:3}],requests:[]}},
        'feed:work:facilities':{school:'school',profileId:'profile',campus:'campus',role:roleCode,
          title:'Campus orders',rows:[{op:'repair',label:'Repair request'}]},
        'feed:private:inbox':{value:[{threadId:'th',unreadCount:1,title:'Welcome back'}]},
        'feed:private:thread:th':{value:[{body:'Private message'}]},
        'feed:private:family:campuses':{value:{campuses:[{id:'campus',name:'School'}]}},
        'feed:private:family:rooms:campus':{value:{prefs:{},rooms:[{room:'abc',label:'Class'}]}},
        'feed:private:family:history:campus:abc':{value:{replies:true,messages:[{body:'Family message'}]}},
        'feed:navigation-v1':{owner:JSON.stringify([location.origin+'/v1','opaque','school','profile',roleCode,'campus',roleCode==='PARENT'?'student':'']),
          wards:[{studentId:'student',campusId:'campus',fullName:'Sam'}],permissions:['facilities.view','communication.family','staff.leave.self','notifications.view','notifications.manage','fees.view','library.view','exams.view','students.view','dashboard.view','attendance.view','attendance.manage','homework.manage','noticeboard.view','timetable.view','circular.view'],
          flags:{},profile,pins:[]},
        'feed:attendance':{rows:[{id:'student',title:'Linked student',body:'Grade A',date:day},
          {id:day,title:day,body:'Period 1: PRESENT',date:day}]},
        'feed:notices':{rows:[{id:'notice',title:'School update',body:'Reading reminders',date:day,
          noticeVersion:'version',requiresAcknowledgement:true}]},
        'teacher-directory':{profileId:'profile',institutionId:'school',classes:[section]},
        'teacher-roster':{day:online?day:'2000-01-01',profileId:'profile',institutionId:'school',
          classes:[{...section,taken:[],students:section.students.map(s=>({...s,leave:s.id==='one'}))}]},
        'teacher-directory':{directoryOnly:true,profileId:'profile',institutionId:'school',
          classes:[{...section,yearEnd:day,students:section.students.map(({id,name,roll})=>({id,name,roll,
            ...(id==='one'?{photo:'/uploads/student-photos/one.jpg',photoVersion:'11111111-1111-4111-8111-111111111111'}:{})}))}],
          days:{[day]:[{id:'section',daily:true,periods:[],leave:['two']}]}},
        'feed:homework':{rows:[{id:'reading',title:'Reading',body:'Read <b>carefully</b>',date:day,undated:true,mode:screen==='homework_detail'?'TEXT':'PRACTICE',workRevision:2,workCampus:'campus',hasAttachments:true,
          ...(screen==='manage_homework'||mode==='review'?{editor:{profileId:'profile',courseId:'course',sectionId:'section',description:'Original',maxMarks:10},
            review:{roster:[{id:'student',name:'Sam'}],submissions:[{student_id:'student',submission_id:'attempt',attempt_version:'version',attempt_number:1,text_answer:'Essay'}]}}:{}),
          image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='}]},
        'feed:timetable':{rows:[{id:day,body:'09:00-10:00 Mathematics'}]},
        'feed:leaves':{rows:[{id:'student',title:'Reading Student',campusId:'campus',date:day,body:''}]},
        'feed:circulars':{rows:[{id:'c1',title:'Reading event',body:'Bring <b>books</b>',date:day,revision_number:3,ack:true}]},
        'feed:calendar':{rows:[{id:'c2',title:'Reading holiday',body:'School closed',date:day}]},
        'feed:homework-editor':{canCreate:true,institutions:[{id:'school',name:'School'}],
          campuses:[{id:'campus',name:'Main'}],courses:[{id:'course',name:'Grade'}],sections:[section],
          periods:[],subjects:[],academicYears:[]}
      };
      for(const key of ['fees','library','exams'])records['feed:view:'+key]={
        school:'school',studentId:'student',campus:'campus',yearId:'year',title:'Selected '+key,rows:[{title:'Example',body:'Scoped record'}]};
      window.writes={};
      if(screen==='notifications_communication')window.GGBackground=async cmd=>cmd.op==='status'&&window.received?'ok':'pending';
      window.webkit={messageHandlers:{ggRecords:{postMessage:async raw=>{
        const q=JSON.parse(raw),k=q.resource;
        if(q.op==='remove')delete writes[k];
        if(q.op==='put')writes[k]=JSON.parse(q.payload);
        if(q.op==='put'&&k==='workflow-pending'&&writes[k].confirmed)sessionStorage.confirmed='yes';
        const data=writes[k]||records[k],expires=Date.now()+60000;
        return data?{payload:JSON.stringify({syncedAt:Date.now(),expires,...data}),expires,revision:'rev'}:{};
      }}}};
    },{screen,online,mode});
    for(const file of ['styles.css','timetable.css'])await page.addStyleTag({content:productionAsset(file).toString()});
    for(const name of ['shell','session-sync','offline-work','offline-register','offline-workflows','offline-data','attendance_common','circular_tools','family','photo_capture',...(screen==='students'?['people_import','registration-fields']:[]),screen==='academic_calendar'?'timetable':screen==='exams_dashboard'?'exams':screen])
      await page.addScriptTag({content:productionAsset(name+'.js').toString()});
    if(screen==='facilities'){
      await page.getByText('Repair request',{exact:true}).click();
      const title=page.locator('#facCards input[name=title]');
      await title.fill('Broken light');
      await page.waitForFunction(()=>!!window.release);
      await page.evaluate(()=>release());
      if(online==='refresh'){
        await page.getByText('Show updated records').waitFor();
        assert.equal(await title.inputValue(),'Broken light');
        await page.evaluate(()=>{
          localStorage.gg_read_epoch=crypto.randomUUID();
          window.dispatchEvent(new Event('gg:reads-revoked'));
        });
      }else await page.getByText('Access denied',{exact:true}).waitFor();
      assert.equal(await title.count(),0);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Facilities protected edit',mode,'passed');
      continue;
    }
    if(screen==='manage_homework')await page.locator('#hwOpenCreateBtn').click();
    if(online && online!=='outage'&&online!=='teacher'){
      const controls={
        homework_parent:'#hwpFeed .hwp-card',circulars_feed:'#cfList article',notice_board:'#nbBody .news-copy',
        attendance_parent:'.gm-day[data-tone=PRESENT]',attendance_take:'#atSaveBtn',manage_homework:'#hwModalTitleField',
        academic_calendar:'.gm-day[data-tone=event]',attendance_leaves:'#leaveCalendar summary',timetable:'#ttAgenda .period',
        homework_detail:'#hwProgress textarea',circular_detail:'#cdAckBtn',notifications_communication:'.fc-room'
      };
      await page.locator(controls[screen]).first().waitFor();
      assert.equal(await page.locator('#localPreview').count(),0);
      await page.evaluate(()=>window.initialPage=document.getElementById('pageContent'));
      await page.waitForFunction(()=>!!window.release);
      await page.evaluate(()=>release());
      if(online==='refresh'){
        await page.getByText('Updated assignment').waitFor();
        assert.equal(await page.evaluate(()=>downloads[0].homework[0].id),'reading');
        assert.equal(await page.evaluate(()=>initialPage===document.getElementById('pageContent')),true);
        assert.equal(await page.locator('#hwpFeed').getByText('Reading',{exact:true}).count(),0);
        assert.equal(await page.locator('#hwpFeed a').count(),1);
        await page.evaluate(async()=>{
          const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('school:profile'));
          const target=Array.from(new Uint8Array(hash,0,16),b=>b.toString(16).padStart(2,'0')).join('');
          window.hint='homework:'+target+':'+ 'f'.repeat(32);
          GGShell.receiveHints(['homework:'+ '0'.repeat(32)+':'+ '1'.repeat(32),'bad']);
        });
        await page.waitForTimeout(650);
        assert.equal(await page.evaluate(()=>calls.filter(p=>p==='/v1/homework').length),0);
        await page.evaluate(()=>{
          downloads.length=0;
          GGShell.receiveHints([hint.slice(0,-1)+'a']);
          GGShell.receiveHints([hint]);
        });
        await page.waitForFunction(()=>writes['feed:homework']?.signal==='f'.repeat(32),null,{timeout:4000});
        await page.evaluate(()=>GGShell.receiveHints([hint]));
        await page.waitForTimeout(650);
        assert.equal(await page.evaluate(()=>calls.filter(p=>p==='/v1/homework').length),0);
        assert.deepEqual(await page.evaluate(()=>downloads.map(d=>Object.keys(d).sort())),
          [['academic','campusId','homework','images','institutionId','media','multiple','profileId','role','ward']]);
        await page.evaluate(()=>{
          downloads.length=0;
          delete window.GGData;
          window.failOnce=true;
          const edit=document.createElement('input');
          edit.id='unsaved';
          edit.value='Keep my work';
          document.body.append(edit);
          const recipient=hint.split(':')[1];
          GGShell.receiveHints(['notices:'+recipient+':'+ 'a'.repeat(32),
            'notices:'+ '0'.repeat(32)+':'+ 'b'.repeat(32)]);
        });
        await page.waitForFunction(()=>downloads.length===1);
        assert.equal(await page.evaluate(()=>localStorage.gg_hint_notices),undefined);
        await page.waitForFunction(()=>writes['feed:notices']?.signal==='a'.repeat(32),null,{timeout:9000});
        assert.equal(await page.locator('#unsaved').inputValue(),'Keep my work');
        assert.deepEqual(await page.evaluate(()=>downloads.map(d=>[d.institutionId,Object.keys(d).sort()])),
          Array(2).fill(['school',['academic','campusId','images','institutionId','media','multiple','notices','profileId','role','ward']]));
      }else{
        await page.getByText('Access denied',{exact:true}).waitFor();
        assert.deepEqual(await page.evaluate(()=>calls),['/v1/auth/me/bootstrap']);
      }
      assert.deepEqual(errors,[]);
      console.log(screen,'local controls and',online==='refresh'?'replacement':'denial','passed');
      await page.close();
      continue;
    }
    await page.waitForFunction(()=>window.GGShell?.savedScreen());
    assert.equal(await page.locator('#mainSidebar.hidden').count(),0);
    assert.ok(await page.locator('#mainSidebar a').count()>0);
    assert.ok(await page.locator('#mobileBottomNav').count());
    if(['library','fees_collections','exams_dashboard'].includes(screen)){
      await page.getByText('Scoped record').waitFor();
      if(screen==='fees_collections')await page.getByText('Receipt: Term one / 500').waitFor();
      const target={fees_collections:'#feeSummary',library:'#libItems',exams_dashboard:'#exBody'}[screen];
      await page.locator(target).getByText('Scoped record').waitFor();
      assert.equal(await page.locator('#pageAccessStatus + * button:visible').count(),0);
      if(screen==='library'){
        await page.locator('#libSearch').fill('not a title');
        await page.getByText('No matching records.').waitFor();
      }
      for(const field of ['school','campus','studentId']){
        assert.equal(await page.evaluate(async field=>{
          const source=GGShell.collection(),key='feed:view:'+source.name;
          writes[key]={...source.record(),[field]:'other'};
          try{return !!await GGData.collection(source.name,null);}
          finally{delete writes[key];}
        },field),false);
      }
      await page.evaluate(async()=>{
        const source=GGShell.collection(),name=source.name;
        const record={id:'one',date:'2026-01-01',title:'Current record',body:'Current record',revision:'c'.repeat(64)};
        if(name==='fees')Object.assign(record,{invoice:{plan:record.title,total:900,paid:0,balance:900,due:record.date}});
        window.deltas=[];
        window.fetch=async(url,options)=>{
          if(!String(url).endsWith('/sync-telemetry/download'))return new Response('',{status:503});
          const input=JSON.parse(options.body);
          deltas.push(input[name]);
          const order=deltas.length===3?[]:['one'];
          return Response.json({ok:true,feeds:{[name]:{order,changed:deltas.length===1?[record]:[]}}});
        };
      });
      await page.context().setOffline(false);
      await page.evaluate(()=>GGShell.collection().refresh());
      if(screen==='library')await page.locator('#libSearch').fill('');
      await page.getByText('Current record',{exact:true}).first().waitFor();
      await page.evaluate(()=>GGShell.collection().refresh());
      assert.deepEqual(await page.evaluate(()=>deltas[1]),[{id:'one',revision:'c'.repeat(64)}]);
      await page.evaluate(()=>GGShell.collection().refresh());
      await page.getByText('Current record',{exact:true}).first().waitFor({state:'detached'});
    }else if(screen==='personal_settings'){
      await page.locator('#personalLeaveFromInput').fill('2027-03-10');
      await page.locator('#personalLeaveToInput').fill('2027-03-11');
      await page.locator('#personalLeaveApplyBtn').click();
      await page.waitForFunction(()=>writes['workflow-pending']?.body.items[0].op==='employeeLeave');
    }else if(screen==='notifications_communication'){
      await page.getByText('Welcome back',{exact:true}).click();
      await page.getByText('Private message',{exact:true}).waitFor();
      await page.waitForFunction(()=>writes['workflow-pending']?.body.items[0].op==='alertRead');
      await page.evaluate(()=>window.GGFamily(document.getElementById('inboxCard')));
      await page.locator('.fc-room').click();
      await page.getByText('Family message').waitFor();
      await page.locator('#familyChat textarea').fill('Unsent');
      await page.waitForFunction(()=>writes['family:campus:abc']?.text==='Unsent');
      await page.locator('#familyChat [type=submit]').click();
      await page.waitForFunction(()=>writes['workflow-pending']?.body.items.some(i=>i.op==='chat'&&i.text==='Unsent'));
      await page.getByText(/Waiting to send/).first().waitFor();
      await page.waitForFunction(()=>!writes['family:campus:abc']);
      await page.evaluate(()=>{window.received=true;});
      await page.locator('#fcHistory .mine small').filter({hasText:'Sent'}).waitFor();
      assert.equal(await page.evaluate(()=>writes['workflow-pending'].confirmed),true);
    }else if(screen==='students'){
      const lookup=page.getByPlaceholder('Search name, roll or class');
      await lookup.fill('Second');
      await page.getByText('Second / 2 / Grade A').waitFor();
      assert.equal(await page.getByText('First / 1 / Grade A').count(),0);
    }else if(mode==='review'){
      await page.locator('#hwProgress [name=marks]').fill('8');
      await page.locator('#hwProgress textarea').fill('Nice work');
      await page.getByText('Save review').click();
      await page.waitForFunction(()=>writes['workflow-pending']?.body.items[0].change.feedback==='Nice work');
      assert.equal(await page.evaluate(()=>writes['workflow-pending'].body.items[0].version),'version');
      assert.equal(await page.evaluate(()=>writes['workflow-pending'].body.items[0].change.marks),8);
    }else if(screen==='homework_detail'){
      await page.locator('#hwProgress textarea').fill('My answer');
      await page.getByText('Submit work').click();
      await page.waitForFunction(()=>writes['workflow-pending']?.body.items[0].change.answer==='My answer');
      assert.equal(await page.evaluate(()=>JSON.stringify(writes['workflow-pending']).includes('opaque')),false);
      await page.getByText('Read <b>carefully</b>').waitFor();
    }else if(screen==='homework_calendar'){
      await page.locator('#hwcGrid .hwc-day-active').waitFor();
    }else if(screen==='circular_detail'){
      await page.getByText('Bring <b>books</b>').waitFor();
    }else if(screen==='attendance_take'){
      await page.waitForSelector('[data-gallery-student="one"]',{state:'attached'});
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('img[data-photo-version]')).some(i=>i.src.startsWith('blob:')&&i.naturalWidth));
      await page.evaluate(()=>document.getElementById('atAllPresent').click());
      await page.locator('#atSaveBtn').click();
      await page.waitForFunction(()=>writes['attendance-pending']);
      const rows=await page.evaluate(()=>writes['attendance-pending'].item.payload.registers[0].entries);
      assert.equal(await page.evaluate(()=>writes['attendance-pending'].item.payload.registers[0].attendanceDate),
        new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date()));
      assert.deepEqual(rows.map(r=>r.status),['PRESENT','LEAVE']);
    }else if(screen==='manage_homework'){
      await page.selectOption('#hwKind','PRACTICE');
      await page.locator('#hwModalTitleField').fill('Private title');
      assert(await page.locator('#hwSaveBtn').isVisible());
      await page.getByRole('button',{name:'Save private draft'}).click();
      await page.waitForFunction(()=>Object.keys(writes).length);
      assert.equal(await page.evaluate(()=>Object.values(writes)[0].value.fields.hwModalTitleField),'Private Title');
      assert.deepEqual(await page.evaluate(()=>{
        const f=Object.values(writes)[0].value.fields;
        return [f.hwKind,f.hwDeadline,f.hwModalDueAt];
      }),['PRACTICE','false','']);
      assert.equal(await page.evaluate(()=>writes['workflow-pending']),undefined);
      page.once('dialog',d=>d.accept());
      await page.locator('#hwSaveBtn').click();
      await page.waitForFunction(()=>writes['workflow-pending']?.body.items[0].op==='publishWork');
      await page.locator('#hwCloseBtn').click();
      await page.locator('.hw-edit').click();
      await page.locator('#hwModalTitleField').fill('Updated reading');
      page.once('dialog',d=>d.accept());
      await page.locator('#hwSaveBtn').click();
      await page.waitForFunction(()=>writes['workflow-pending']?.body.items.length===2);
      const edited=await page.evaluate(()=>writes['workflow-pending'].body.items[1].assignment);
      assert.equal(edited.homeworkId,'reading');
      assert.equal(edited.revision,2);
    }else if(screen==='homework_parent'){
      await page.getByText('Read <b>carefully</b>').waitFor();
      assert.match(await page.locator('#hwpFeed').innerText(),/Practice: no submission required.*No deadline/);
      await page.waitForFunction(()=>document.querySelector('#hwpFeed img')?.naturalWidth===1);
      assert.equal(await page.locator('#hwpFeed a').getAttribute('href'),'./homework_detail.html?from=parent&id=reading');
      await page.locator('a[href="#savedDeadlines"]').click();
      await page.locator('#savedDeadlines .gm-detail').getByText('No saved deadline').waitFor();
    }else if(screen==='attendance_parent'){
      await page.locator('.gm-detail').getByText('Period 1: PRESENT').waitFor();
      for(const width of [320,390,1366])for(const uiMode of ['neo','accessible'])for(const theme of ['light','dark']){
        await page.setViewportSize({width,height:844});
        const layout=await page.evaluate(({uiMode,theme})=>{
          Object.assign(document.body.dataset,{uiMode,theme});
          const g=document.querySelector('.gm-grid');
          return [getComputedStyle(g).gridTemplateColumns.split(' ').length,g.scrollWidth<=g.clientWidth+1,
            g.querySelector('button').getBoundingClientRect().height>=44];
        },{uiMode,theme});
        assert.deepEqual(layout,[7,true,true],width+' '+uiMode+' '+theme);
      }
      await page.locator('.gm-day:not([data-tone])').first().click();
      await page.locator('.gm-detail').getByText('No mark recorded').waitFor();
      await page.locator('.gm-day[data-tone=PRESENT]').click();
      await page.locator('.gm-detail').getByText('Period 1: PRESENT').waitFor();
      await page.locator('#atpHistory summary').click();
      await page.locator('#atpHistory').getByText(/Period 1: PRESENT/).waitFor();
      await page.getByText('Linked student').waitFor();
    }else if(screen==='academic_calendar'){
      await page.getByText('Reading holiday',{exact:true}).waitFor();
      await page.locator('.gm-day[data-tone=event]').click();
      await page.locator('.gm-detail').getByText(/Reading holiday/).waitFor();
    }else if(screen==='circulars_feed'){
      await page.getByText('Bring <b>books</b>').waitFor();
      await page.getByRole('button',{name:'Acknowledge'}).click();
      await page.waitForFunction(()=>writes['workflow-pending']?.body.items.some(i=>i.action==='ack'));
      assert.deepEqual(await page.evaluate(()=>writes['workflow-pending'].body.items.filter(i=>i.action==='ack')
        .map(i=>[i.op,i.circularId,i.studentId,i.revision])),[['circular','c1','student',3]]);
    }else if(screen==='attendance_leaves'){
      await page.locator('#leaveCalendar summary').click();
      await page.locator('#leaveCalendar .gm-grid').waitFor();
      await page.selectOption('#alStatusFilter','PENDING');
      await page.locator('#alReason').fill('Family visit');
      await page.locator('#alRequestBtn').click();
      await page.waitForFunction(()=>writes['workflow-pending']?.body?.items.length===1);
      await page.locator('#alRequestBtn').click();
      await page.getByText(/already covers these dates/).waitFor();
      assert.deepEqual(await page.evaluate(()=>writes['workflow-pending'].body.items.map(i=>[i.op,i.studentId,i.campusId])),
        [['leave','student','campus']]);
    }else if(screen==='notice_board'){
      await page.locator('#nbBody .news-copy').first().waitFor();
      await page.waitForFunction(()=>writes['workflow-pending']);
      await page.getByRole('button',{name:'Acknowledge'}).click();
      await page.waitForFunction(()=>writes['workflow-pending'].body.items.length===2);
      assert.deepEqual(await page.evaluate(()=>writes['workflow-pending'].body.items.map(i=>[i.action,i.studentId])),[['read','student'],['acknowledge','student']]);
    }else await page.getByText('09:00-10:00 Mathematics').waitFor();
    if(mode==='reconnect'){
      await page.route('**/auth/me/bootstrap',route=>route.fulfill({status:503}));
      const expected=await page.evaluate(()=>writes['workflow-pending'].body.items.map(i=>i.requestId));
      const batches=[];
      await page.route('**/sync-telemetry/workflows',async route=>{
        const body=route.request().postDataJSON();
        const accepted=body.items.map(i=>i.requestId);
        batches.push([body.institutionId,body.profileId,body.role,accepted]);
        if(screen==='attendance_leaves'&&batches.length===1)return route.fulfill({status:503});
        await route.fulfill({json:{ok:true,accepted,review:[]}});
      });
      // navigator.onLine can change before the application's online listener runs.
      if(screen==='attendance_leaves')await page.evaluate(()=>{
        window.reconnected=new Promise(resolve=>addEventListener('online',()=>resolve(true),{once:true}));
      });
      await page.context().setOffline(false);
      if(screen==='attendance_leaves'){
        await page.waitForFunction(()=>window.reconnected);
        await page.evaluate(()=>GGFlows.whenIdle());
        assert.equal(batches.length,1);
        assert.deepEqual(await page.evaluate(()=>writes['workflow-pending'].body.items.map(i=>i.requestId)),expected);
        await page.context().setOffline(true);
        await page.context().setOffline(false);
      }
      await page.waitForFunction(()=>sessionStorage.confirmed==='yes',null,{timeout:4000});
      if(screen==='attendance_leaves')await page.evaluate(async()=>{
        dispatchEvent(new Event('online'));
        await GGFlows.retry();
      });
      assert.deepEqual(batches,Array(screen==='attendance_leaves'?2:1).fill(['school','profile','PARENT',expected]));
      assert.deepEqual(errors,[]);
      console.log(screen,'reconnect passed');
      await page.close();
      continue;
    }
    await page.evaluate(()=>{localStorage.gg_read_epoch='revoked';dispatchEvent(new Event('gg:reads-revoked'));});
    assert.equal(await page.locator('#pageContent').count(),0);
    assert.deepEqual(errors,[]);
    console.log(screen,'passed');
    await page.close();
  }
}finally{await browser.close();}

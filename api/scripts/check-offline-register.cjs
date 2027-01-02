const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:360,height:740}});
    page.setDefaultTimeout(4000);
    await page.route('https://localhost/**',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}));
    await page.goto('https://localhost/');
    await page.evaluate(()=>{
      const p={tenantId:'school',profileId:'teacher',roleCode:'TEACHER'};
      window.auth={session:'session',activeProfile:p};
      localStorage.gg_auth=JSON.stringify(auth);
      window.GG_CONFIG={nativeApp:true,API_ROOT:location.origin,API_V1_ROOT:location.origin+'/v1'};
      window.GGSession={};
      window.GGShell={getActiveProfile:()=>p,canSync:()=>true,api:x=>x,getSessionToken:()=>'token',
        postJson:async()=>({ok:true})};
      window.jobs=[];
      window.GGBackground=async job=>{if(job.op==='queue')jobs.push(JSON.parse(JSON.stringify(job)));return 'pending';};
      window.downloads=0;
      window.fetch=async(url,init)=>{
        window.request=JSON.parse(init.body);
        downloads++;
        return Response.json({ok:true,profileId:'teacher',institutionId:'school',
          day:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date()),
          order:downloads===1?['A','B','C']:['A','B'],
          changed:(downloads===1?['A','B','C']:[]).map(id=>({id,revision:'a'.repeat(64),campusId:'campus',label:id,periods:[],daily:true,taken:[],
            students:[{id:id+'1',name:'Student One',roll:'1'},{id:id+'2',name:'Student Two',roll:'2',leave:true}]}))});
      };
    });
    for(const name of ['session-sync','offline-work','offline-register'])
      await page.addScriptTag({path:path.resolve(__dirname,'../../web/'+name+'.js')});
    assert.deepEqual(await page.evaluate(()=>{
      const {current,sessions}=GGAttendanceChoice;
      const a={id:'A',periods:[{period:1,start:'09:00',end:'10:00'}]};
      const b={id:'B',periods:[{period:3,start:'10:00',end:'11:00'}]};
      const twice={...b,attendanceMode:'TWICE_DAILY',afternoonStart:'13:15',taken:[1]};
      return [current([a,b],'10:00').group.id,current([a,b],'11:00').group===undefined,
        current([b,{...b,id:'C'}],'10:15').group===undefined,sessions(b,'10:15').period,
        sessions({...b,daily:true},'10:15').period,sessions(twice,'13:14').period,
        sessions(twice,'13:15').period,sessions(twice).numbers];
    }),['B',true,true,3,1,1,2,[1,2]]);
    assert.deepEqual(await page.evaluate(()=>{
      const {sessions,allowed,mark}=GGAttendanceChoice;
      const policy={rules:{lateAfter:'09:00'},allowedStatuses:['PRESENT','LATE','LEAVE'],allowLeaveMarking:false,
        periods:[{period:2,subject:'Math',start:'09:00',end:'10:00'}]};
      return [mark(policy,'PRESENT','09:00'),mark(policy,'PRESENT','09:01'),mark(policy,'ABSENT','',true),
        allowed(policy,'LEAVE'),allowed(policy,'ABSENT'),sessions(policy,'09:30').label(2)];
    }),['PRESENT','LATE','LEAVE',false,false,'Period 2 / Math']);
    assert.equal(await page.evaluate(async()=>{
      await Promise.all([GGRegister.refresh(),GGRegister.refresh()]);
      await GGRegister.refresh();
      return downloads;
    }),1);
    const result=await page.evaluate(async()=>{
      const pack=await GGRegister.refresh(true);
      return {request,ids:pack.classes.map(x=>x.id)};
    });
    assert.deepEqual(result.ids,['A','B']);
    assert.deepEqual(result.request.versions,['A','B','C'].map(id=>({id,revision:'a'.repeat(64)})));
    assert(!JSON.stringify(result.request).includes('Student One'));
    await page.context().setOffline(true);
    for(const i of [0,1]){
      await page.evaluate(async i=>{
        const pack=await GGRegister.forToday(auth.activeProfile),section=pack.classes[i];
        await GGRegister.enqueue(pack,section,1,section.students.map(()=>({value:'PRESENT'})),()=>GGRegister.matches(pack,auth.activeProfile));
      },i);
      await page.waitForFunction(n=>jobs.length===n,i+1);
    }
    const jobs=await page.evaluate(()=>window.jobs);
    assert.equal(jobs[0].expires,jobs[1].expires);
    assert.deepEqual(jobs[1].body.registers[0],jobs[0].body.registers[0]);
    assert.deepEqual(jobs[1].body.registers[1].entries,[{studentId:'B1',status:'PRESENT'},{studentId:'B2',status:'LEAVE'}]);
    assert(!JSON.stringify(jobs).includes('Student One'));
    assert.equal(await page.evaluate(async()=>{
      localStorage.gg_auth=JSON.stringify({...auth,activeProfile:{...auth.activeProfile,tenantId:'other'}});
      return await GGSync.read('teacher-roster') || await GGSync.read(GGWork.attendance);
    }),null);
    await page.evaluate(()=>{localStorage.gg_auth=JSON.stringify(auth);});
    await page.context().setOffline(false);
    await page.waitForFunction(async()=>!!(await GGSync.read(GGWork.attendance))?.lastSync);
    console.log('Offline register checks passed');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

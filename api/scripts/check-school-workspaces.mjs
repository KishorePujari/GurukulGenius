import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {productionAsset} from '../../shared/release-web.mjs';

const browser=await chromium.launch({channel:'chrome'});
try{
  for(const platform of ['android','ios']){
    const page=await browser.newPage({userAgent:platform==='android'?'GGAndroidShell/92':'iOS'});
    await page.clock.setFixedTime(new Date('2026-12-24T08:00:00Z'));
    await page.route('https://school.test/**',r=>r.fulfill({contentType:'text/html',body:'<body><main id="roleHome"></main></body>'}));
    await page.goto('https://school.test/');
    await page.evaluate(platform=>{
      window.GG_CONFIG={nativeApp:true,API_ROOT:location.origin,API_V1_ROOT:location.origin+'/v1'};
      window.GGSession={};
      const active={tenantId:'first',profileId:'a',roleCode:'TEACHER',campusId:'north'};
      window.second={tenantId:'second',profileId:'b',tenantName:'School B',roleCode:'PARENT',campusId:'south'};
      localStorage.gg_auth=JSON.stringify({session:'ref',activeProfile:active});
      window.GGShell={mountWorkspace(p,profiles,groups,id,routes,copy,valid,transport){window.destination=groups.find(g=>g.id===id);window.sender=transport;return document.createElement("section");},getActiveProfile:()=>active,getSessionToken:()=>'ref',api:x=>x,canSync:()=>false};
      const records=new Map();
      function record(raw){
        const q=JSON.parse(raw),k=JSON.stringify([q.scope,q.session,q.epoch,q.ward,q.resource]);
        if(q.op==='remove')records.delete(k);
        if(q.op==='put')records.set(k,q);
        return records.get(k)||{};
      }
      if(platform==='ios')window.webkit={messageHandlers:{ggRecords:{postMessage:async raw=>record(raw)}}};
      else window.prompt=(op,raw)=>{
        if(op!=='gg:records')throw Error();
        queueMicrotask(()=>GGRecordReply(JSON.parse(raw).id,record(raw)));
        return 'ok';
      };
      const now=Date.now();
      window.advance=()=>{const t=Date.now()+16*60000;Date.now=()=>t;};
      const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date(now));
      window.requests=[];
      window.jobs=new Map();
      window.GGBackground=async cmd=>{
        const old=jobs.get(cmd.kind);
        if(cmd.op==='status')return old?.id===cmd.id?old.state:'missing';
        if(cmd.op==='queue')jobs.set(cmd.kind,{...cmd,state:'pending'});
        return 'pending';
      };
      window.fetch=async(url,o)=>{
        const input=JSON.parse(o.body);
        requests.push(input);
        if(requests.length===3)return Response.json({ok:false},{status:403});
        const item=(id,title)=>({id,title,body:'<b>Text only</b>',revision:'a'.repeat(64),date:day});
        const imageRevision='f'.repeat(64);
        const homework=requests.length===1?{order:['h','old'],changed:[
          {...item('h','Read'),imageRevision,media:'data:image/png;base64,iVBORw0KGgo='},item('old','Removed')]}:
          {order:['h'],changed:[{...item('h','Revised'),imageRevision}]};
        const feeds=requests.length===2?{notices:{order:['news'],changed:[
          {...item('news','Announcement'),media:'data:image/png;base64,iVBORw0KGgo='}]}}:{};
        return Response.json({ok:true,profileId:'b',institutionId:'second',campusId:'south',role:'PARENT',day,
          offlineDays:2,groups:[{id:'child',campusId:'south',label:'Learner',homework,feeds,actions:['ticket'],attendance:{order:['s'],changed:[item('s','Present')]}},
            ...(requests.length===1?[{id:'sibling',campusId:'south',label:'Sibling',attendance:null,actions:['ticket'],
              homework:{order:['lesson'],changed:[item('lesson','Private sibling assignment')]}}]:[])]});
      };
    },platform);
    for(const name of ['session-sync','offline-data','school-workspaces'])await page.addScriptTag({content:productionAsset(name+'.js').toString()});
    await page.evaluate(async()=>{await GGSchools.prepare([second]);await GGSchools.prepare([second]);});
    assert.equal(await page.evaluate(()=>requests.length),1);
    await page.context().setOffline(true);
    await assert.rejects(page.evaluate(()=>GGSchools.open({...second,roleCode:'TEACHER'})));
    await assert.rejects(page.evaluate(()=>GGSchools.open({...second,tenantId:'first'})));
    await assert.rejects(page.evaluate(()=>GGSchools.open(second,'unlinked')));
    await page.evaluate(async()=>{
      await GGSync.write('attendance-pending',{item:{requestId:'original'}},60000);
      await GGSchools.open(second,'child',[GGShell.getActiveProfile(),second]);
    });
    const content=()=>page.evaluate(()=>JSON.stringify(destination));
    const leave=()=>page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    assert.match(await content(),/Learner/);
    assert.doesNotMatch(await content(),/Private sibling assignment/);
    const send=title=>page.evaluate(title=>sender.queue('ticket',{title,message:'Please call',department:'General',priority:'Normal'}),title);
    await send('First request');
    await leave();
    await assert.rejects(send('Stale form'));
    await page.evaluate(()=>GGSchools.open(second,'sibling'));
    assert.doesNotMatch(await content(),/Present|Removed/);
    assert.deepEqual(await page.evaluate(()=>sender.pending()),[]);
    await send('Second request');
    assert.deepEqual(await page.evaluate(()=>[...jobs.values()].map(j=>[j.body.profileId,j.body.workspace.profileId,j.body.items[0].studentId])),
      [['a','b','child'],['a','b','sibling']]);
    await page.evaluate(()=>{jobs.get('workspace1').state='ok';return GGSchools.ready();});
    await page.waitForFunction(async()=>(await GGSync.read('draft:workspace-v1'))?.jobs.length===1);
    assert.equal(await page.evaluate(async()=>(await GGSync.read('draft:workspace-v1')).jobs[0].group),'child');
    for(let n=0;n<99;n++)await send('Overflow '+n);
    await assert.rejects(send('Beyond capacity'),/full/);
    assert.equal(await page.evaluate(async()=>{
      const saved=(await GGSync.read('draft:workspace-v1')).jobs;
      return saved.filter(j=>jobs.get(j.kind)?.id===j.body.requestId).length;
    }),100);
    const last=await page.evaluate(()=>jobs.get('workspace99').id);
    await page.evaluate(()=>{jobs.delete('workspace99');return GGSchools.ready();});
    await page.waitForFunction(id=>jobs.get('workspace99')?.id===id,last);
    await page.evaluate(()=>{jobs.get('workspace2').state='ok';return GGSchools.ready();});
    await page.waitForFunction(async()=>(await GGSync.read('draft:workspace-v1')).jobs.length===99);
    await send('Recovered capacity');
    assert.equal(await page.evaluate(()=>jobs.get('workspace2').body.items[0].title),'Recovered capacity');
    await page.evaluate(()=>{for(const job of jobs.values())job.state='ok';return GGSchools.ready();});
    await page.waitForFunction(async()=>(await GGSync.read('feed:school:v1:selection'))?.chosen==='sibling');
    await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    await page.evaluate(()=>GGSchools.restoreSelection([GGShell.getActiveProfile(),second]));
    assert.match(await content(),/Sibling/);
    await leave();
    assert.equal(await page.evaluate(async()=>(await GGSync.read('attendance-pending')).item.requestId),'original');
    await page.evaluate(()=>GGSchools.open(second));
    assert.match(await content(),/Read.*Removed/);
    assert.match(await content(),/Present/);
    assert.equal(await page.locator('dialog b').count(),0);
    await page.evaluate(async()=>{
      window.dispatchEvent(new Event('pagehide'));
      await GGSchools.open(second,'sibling');
      GGData.provision=async()=>{throw Error('Simulated full media store');};
      window.dispatchEvent(new Event('pagehide'));
      advance();
    });
    await page.context().setOffline(false);
    await leave();
    await page.evaluate(()=>GGSchools.prepare([second]));
    await assert.rejects(page.evaluate(()=>GGSchools.open(second,'sibling')));
    await page.evaluate(()=>GGSchools.open(second));
    assert.equal(await page.evaluate(()=>requests[1].known[0].homework.length),2);
    assert.equal(await page.evaluate(()=>requests[1].known[0].homework[0].savedMedia),'f'.repeat(64));
    assert.equal(await page.evaluate(async()=>{
      const copy=await GGSync.read('feed:school:v1:'+JSON.stringify(['second','b','south','PARENT']));
      const revision=copy.groups[0].homework[0].file.revision;
      return (await GGSync.read('feed:media:'+revision+':0')).data;
    }),'data:image/png;base64,iVBORw0KGgo=');
    assert.match(await content(),/Revised/);
    assert.doesNotMatch(await content(),/Removed/);
    await leave();
    await assert.rejects(page.evaluate(()=>GGSchools.open({...second,campusId:'north'})));
    await page.evaluate(async()=>{advance();await GGSchools.prepare([second]);});
    await assert.rejects(page.evaluate(()=>GGSchools.open(second)));
    await page.evaluate(async()=>{
      const key='feed:school:v1:'+JSON.stringify(['second','b','south','PARENT']);
      await GGSync.write(key,{scope:key.slice('feed:school:v1:'.length),offlineDays:1,
        expires:Date.now()+86400001,groups:[]},86400001);
    });
    await assert.rejects(page.evaluate(()=>GGSchools.open(second)));
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.gg_auth).activeProfile.profileId),'a');
    console.log(platform,'school isolation, revisions, removal and denial passed');
    await page.close();

    const app=await browser.newPage({viewport:{width:390,height:844},userAgent:platform==='android'?'GGAndroidShell/92':'iOS'});
    app.setDefaultTimeout(6000);
    const errors=[];
    app.on('pageerror',error=>{errors.push(error.message);console.error(error.message);});
    await app.route('https://school.test/**',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
    await app.addInitScript(platform=>{
      Object.defineProperty(navigator,'onLine',{get:()=>false});
      window.GG_CONFIG={nativeApp:true,API_ROOT:location.origin,API_V1_ROOT:location.origin+'/v1'};
      const staff={tenantId:'one',profileId:'first',campusId:'east',roleCode:'TEACHER'};
      const family={tenantId:'two',profileId:'second',campusId:null,roleCode:'PARENT'};
      const auth={activeProfile:staff,session:'opaque'};
      localStorage.gg_auth=JSON.stringify(auth);
      window.GGSession={read:async()=>({...auth,token:'opaque'})};
      const store=(raw)=>{
        const q=JSON.parse(raw);
        if(q.op==='put')sessionStorage.setItem(q.resource,q.payload);
        if(q.op==='remove')sessionStorage.removeItem(q.resource);
        return {payload:sessionStorage.getItem(q.resource),expires:Date.now()+60000};
      };
      if(platform==='ios')window.webkit={messageHandlers:{ggRecords:{postMessage:async raw=>store(raw)}}};
      else window.prompt=(op,raw)=>{
        queueMicrotask(()=>GGRecordReply(JSON.parse(raw).id,store(raw)));
        return 'ok';
      };
      window.GGBackground=async cmd=>{
        if(cmd.op==='status'&&cmd.id===window.completedDraft)return 'ok';
        if(cmd.op==='queue'&&cmd.body.items[0].op==='privateDraft')window.draftJob=cmd;
        if(cmd.op==='queue'&&cmd.body.items[0].op==='chat')window.queuedLength=cmd.body.items[0].file.data.length;
        const assignment=cmd.body?.items?.[0]?.assignment;
        if(cmd.op==='queue'&&assignment?.attachments)window.deliveredAssignment=assignment;
        return 'pending';
      };
      const times={syncedAt:Date.now(),expires:Date.now()+60000};
      const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
      const visiting={tenantId:'three',profileId:'third',campusId:'south',roleCode:'TEACHER'};
      const teaching=JSON.stringify(['three','third','south','TEACHER']);
      sessionStorage['feed:school:v1:'+teaching]=JSON.stringify({...times,day,scope:teaching,offlineDays:1,
        groups:[{id:'south',campusId:'south',label:'South',actions:['publishWork','register','homework','privateDraft'],
          homework:[{id:'classwork',title:'Writing',workRevision:3,workCampus:'south',mode:'CLASSROOM',undated:true,
            editor:{profileId:'third',courseId:'course',sectionId:'section',academicYearId:'year',maxMarks:10},
            review:{roster:[{id:'one',name:'Ravi'},{id:'two',name:'Kiran'}],submissions:[
              {student_id:'one',submission_id:'attempt',attempt_version:'version',attempt_number:1,
                submission_file_url:'/uploads/homework-answers/answer.png',submission_file_name:'answer.png'}]}}],
          context:[{context:{drafts:{homework:'server-version'},permissions:['dashboard.view','attendance.manage','homework.manage'],disabled:['FEES_MANAGEMENT']}}],
          attendance:[{policy:{id:'section',name:'A',label:'Grade A',campusId:'south',courseId:'course',academicYearId:'year',
            daily:true,taken:[],periods:[]},members:[{id:'one',name:'Ravi',roll:'1'},{id:'two',name:'Kiran',roll:'2',leave:true}]}],
          classes:[{id:'section',courseId:'course',yearId:'year',title:'Grade 2',
            students:[{id:'one',name:'Ravi'},{id:'two',name:'Kiran'}]},
            {id:'parallel',title:'Grade 2 B',courseId:'course',yearId:'year'},
            {id:'older',title:'Old class',courseId:'course',yearId:'previous'}]}]});
      sessionStorage['feed:navigation-v1']=JSON.stringify({...times,permissions:['dashboard.view','attendance.manage'],
        flags:{},profile:staff,profiles:[staff,family,visiting],owner:JSON.stringify([location.origin+'/v1','opaque','one','first','TEACHER','east',''])});
      const scope=JSON.stringify(['two','second',null,'PARENT']);
      sessionStorage['feed:school:v1:'+scope]=JSON.stringify({...times,scope,offlineDays:1,
        day,groups:['Alice','Bob'].map((label,i)=>({id:'child'+i,label,campusId:'site'+i,actions:['chat','chatRead','circular','dashboardLayout','homework','alertRead'],
          alerts:[{threadId:'thread'+i,title:label+' update',unreadCount:1,isUnread:true,
            lastMessage:{messageId:'msg'+i,body:'School message'}}],
          context:[{context:{permissions:['dashboard.view','homework.view','circular.view','communication.family','notifications.view','attendance.view'],disabled:[]}}],
          landing:[{model:{current:{actions:['homework_parent'],widgets:['homework','inbox']},revision:'default',
            available:{actions:['homework_parent'],widgets:['homework','inbox']},data:{homework:{count:4}},student:label,studentId:'child'+i}}],
          chats:[{room:{room:'room'+i,label:label+' / Teacher',group:false,unread:i+1},messages:
            Array.from({length:10},(_,n)=>({id:String(20-n),mine:true,body:'Recent '+n}))}],
          circulars:[{id:'poll',title:'Workshop',body:'Pick',category:'POLL',mode:'SINGLE_SELECT',
            options:[{id:'books',label:'Reading'}],revision_number:1}],
          homework:[{id:'work'+i,title:label+' assignment',body:'Read',undated:true,workRevision:2,
            workCampus:'site'+i,mode:'FILE'}],notices:[],attendance:[]}))});
      sessionStorage['feed:school:v1:history:'+JSON.stringify([scope,'site1','child1','room1','11','page',true])]=
        JSON.stringify({...times,messages:[{id:'10',mine:true,body:'Older saved message'}]});
    },platform);
    const load=async activeNav=>{
      for(const name of ['shell','session-sync','school-workspaces','offline-data','role-dashboard'])await app.addScriptTag({content:productionAsset(name+'.js').toString()});
      if(activeNav==='dashboard'&&await app.evaluate(()=>!!JSON.parse(sessionStorage['feed:school:v1:selection']||'null')?.chosen)){
        await app.addScriptTag({content:productionAsset('dashboard.js').toString()});
        return;
      }
      if(['attendance_take','manage_homework','homework_parent','homework_detail','notifications_communication','circulars_feed'].includes(activeNav)){
        for(const name of ['offline-work','offline-workflows','offline-register','attendance_common','family','circular_tools',activeNav])
          await app.addScriptTag({content:productionAsset(name+'.js').toString()});
        return;
      }
      await app.evaluate(activeNav=>{
        GGShell.mountPage({activeNav,contentHtml:'<section id="roleHome">Original teacher</section>'});
        window.GGDashboardSync={};
        void GGShell.boot();
      },activeNav);
    };
    await app.goto('https://school.test/dashboard.html');
    await load('dashboard');
    const change=async(selector,value)=>{
      await Promise.all([app.waitForEvent('domcontentloaded'),app.selectOption(selector,value)]);
      await load('dashboard');
    };
    await change('#profileSelect','second');
    await app.locator('#metric-inbox').waitFor();
    assert.equal(await app.locator('#metric-homework').textContent(),'4');
    assert.equal(await app.locator('#metric-inbox').textContent(),'1');
    await app.locator('#rhEdit').click();
    await app.locator('[data-item="inbox"] input').uncheck();
    await app.locator('#rhSave').click();
    await app.locator('#metric-inbox').waitFor({state:'detached'});
    assert.deepEqual(await app.evaluate(()=>JSON.parse(sessionStorage['draft:workspace-v1']).jobs[0].body.items[0].layout.widgets),['homework']);
    assert.doesNotMatch(await app.textContent('#pageContent'),/Original teacher|Bob assignment/);
    assert.equal(await app.locator('.dash-nav a[href*="homework_parent"]').count(),1);
    await change('#wardSelect','child1');
    await app.locator('#metric-inbox').waitFor();
    assert.equal(await app.locator('#metric-inbox').textContent(),'2');
    await app.goto('https://school.test/homework_parent.html');
    await load('homework_parent');
    await app.locator('#hwpFeed').getByText('Bob assignment').waitFor();
    assert.doesNotMatch(await app.textContent('#pageContent'),/Original teacher|Alice assignment/);
    assert.equal(await app.evaluate(()=>JSON.parse(localStorage.gg_auth).activeProfile.profileId),'first');
    await app.goto('https://school.test/homework_detail.html?from=parent&id=work1');
    await load('homework_detail');
    const work=Buffer.alloc(220000);
    work.write('%PDF-1.4');
    await app.locator('#hwProgress input[type=file]').setInputFiles({name:'work.pdf',mimeType:'application/pdf',buffer:work});
    await app.getByText('Submit work',{exact:true}).click();
    await app.locator('#hwProgress form[data-pending=true]').waitFor();
    const submission=await app.evaluate(()=>JSON.parse(sessionStorage['draft:workspace-v1']).jobs.find(j=>j.body.items[0].op==='homework'));
    assert.equal(submission.body.workspace.studentId,'child1');
    assert.equal(submission.body.items[0].campusId,'site1');
    assert.equal(submission.parts,1);
    await app.goto('https://school.test/notifications_communication.html');
    await load('notifications_communication');
    await app.getByText('Bob update').waitFor();
    assert.equal(await app.getByText('Alice update').count(),0);
    await app.locator('#readAll').click();
    await app.getByText(/caught up/).waitFor();
    const receipt=await app.evaluate(()=>JSON.parse(sessionStorage['draft:workspace-v1']).jobs.find(j=>j.body.items[0].op==='alertRead').body);
    assert.equal(receipt.workspace.studentId,'child1');
    assert.equal(receipt.workspace.profileId,'second');
    assert.deepEqual(receipt.items[0].items,[{threadId:'thread1',messageId:'msg1'}]);
    await app.reload();
    await load('notifications_communication');
    await app.getByText(/caught up/).waitFor();
    await app.goto('https://school.test/notifications_communication.html?view=messages');
    await load('notifications_communication');
    await app.locator('.fc-room').click();
    await app.locator('#fcOlder').click();
    await app.getByText('Older saved message').waitFor();
    await app.locator('#familyChat textarea').fill('Offline test');
    const pdf=Buffer.alloc(2097152);
    pdf.write('%PDF-1.4');
    await app.locator('#fcFile').setInputFiles({name:'note.pdf',mimeType:'application/pdf',buffer:pdf});
    await app.locator('#familyChat button[type=submit]').click();
    const jobs=()=>app.evaluate(()=>JSON.parse(sessionStorage['draft:workspace-v1']).jobs.map(j=>j.body));
    await app.waitForFunction(()=>window.queuedLength===2796204);
    const chat=(await jobs()).find(j=>j.items[0].op==='chat');
    assert.equal(chat.items[0].file.data,undefined);
    assert.equal(chat.workspace.studentId,'child1');
    assert.equal(chat.items[0].room,'room1');
    assert.equal(chat.items[0].clientId,chat.requestId);
    assert.equal(chat.items[0].file.mime,'application/pdf');
    await app.goto('https://school.test/circulars_feed.html');
    await load('circulars_feed');
    await app.getByRole('button',{name:'Reading',exact:true}).click();
    await app.waitForFunction(()=>JSON.parse(sessionStorage['draft:workspace-v1']).jobs.some(j=>j.body.items[0].action==='SINGLE_SELECT'));
    const vote=(await jobs()).find(j=>j.items[0].action==='SINGLE_SELECT');
    assert.equal(vote.items[0].studentId,'child1');
    assert.deepEqual(vote.items[0].choices,['books']);
    await change('#profileSelect','third');
    await app.locator('#profileSelect').waitFor({state:'attached'});
    app.on('dialog',d=>d.accept());
    const compose=async(title,body,audience)=>{
      await app.goto('https://school.test/manage_homework.html');
      await load('manage_homework');
      await app.locator('#hwOpenCreateBtn').click();
      await app.locator('#hwModalSection').selectOption('section',{force:true});
      await app.locator('#hwModalTitleField').fill(title);
      await app.locator('#hwModalDescription').fill(body);
      await app.evaluate(()=>document.querySelector('#hwOptions').open=true);
      await app.locator('#hwAudience').selectOption(audience);
      await app.locator('#hwDeadline').uncheck({force:true});
    };
    await compose('Practice','Read chapter one','selected');
    await app.locator('#hwPeople').selectOption('two');
    await app.getByRole('button',{name:'Save private draft'}).click();
    await app.getByText(/Private draft saved on this device/).waitFor();
    const draft=await app.evaluate(()=>window.draftJob.body);
    assert.equal(draft.profileId,'first');
    assert.equal(draft.workspace.profileId,'third');
    assert.equal(draft.workspace.role,'TEACHER');
    assert.equal(draft.workspace.campusId,'south');
    assert.equal(draft.items[0].expected,'server-version');
    assert.equal(draft.items[0].fields.hwModalTitleField,'Practice');
    assert.equal(draft.items[0].action,'save');
    assert.equal(draft.items[0].requestId,draft.requestId);
    assert.equal(await app.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('draft:school:')&&k.includes('third')).length),1);
    await app.locator('#hwModalTitleField').fill('Changed');
    await app.getByRole('button',{name:'Restore draft'}).click();
    await app.waitForFunction(()=>document.getElementById('hwModalTitleField').value==='Practice');
    await app.locator('#hwModalTitleField').fill('Practice Revised');
    await app.getByRole('button',{name:'Save private draft'}).click();
    await app.waitForFunction(()=>JSON.parse(sessionStorage['draft:workspace-v1']).jobs.some(j=>
      !j.kind&&j.body.items[0].fields?.hwModalTitleField==='Practice Revised'));
    assert.equal(await app.evaluate(()=>draftJob.id),draft.requestId);
    await app.evaluate(async()=>{window.completedDraft=draftJob.id;await GGSchools.ready();});
    const revised=await app.evaluate(()=>window.draftJob.body.items[0]);
    assert.equal(revised.fields.hwModalTitleField,'Practice Revised');
    assert.equal(revised.expected,draft.items[0].revision);
    assert.notEqual(revised.requestId,draft.requestId);
    await app.evaluate(async()=>{window.completedDraft=draftJob.id;await GGSchools.ready();});
    await app.locator('#hwModalTitleField').fill('Practice');
    await app.locator('#hwPeople').selectOption('two');
    await app.locator('#hwSaveBtn').click();
    await app.waitForFunction(()=>JSON.parse(sessionStorage['draft:workspace-v1']).jobs.some(j=>j.body.items[0].op==='publishWork'));
    const publication=(await jobs()).find(j=>j.items[0].op==='publishWork');
    assert.equal(publication.workspace.profileId,'third');
    assert.equal(publication.items[0].assignment.dueAt,null);
    assert.deepEqual(publication.items[0].assignment.recipients,['two']);
    await app.evaluate(()=>{
      for(const k of Object.keys(sessionStorage))if(k.startsWith('draft:outgoing:')||k==='draft:workspace-v1')sessionStorage.removeItem(k);
    });
    await compose('Scheduled reading','Read both files','sections');
    await app.locator('#hwExtra').selectOption('parallel');
    assert.equal(await app.locator('#hwExtra option[value=older]').count(),0);
    await app.locator('#hwWhen').fill('2037-04-01T08:30');
    const large=Buffer.alloc(2500000);
    large.write('%PDF-1.4');
    await app.locator('#hwModalFiles').setInputFiles([
      {name:'chapter.pdf',mimeType:'application/pdf',buffer:large},
      {name:'note.txt',mimeType:'text/plain',buffer:Buffer.from('abc')}]);
    await app.getByText('note.txt',{exact:false}).first().waitFor({state:'attached'});
    await app.locator('#hwSaveBtn').click();
    await app.waitForFunction(()=>window.deliveredAssignment);
    const sent=await app.evaluate(()=>window.deliveredAssignment);
    assert.deepEqual(sent.sections,['parallel']);
    assert.equal(sent.recipients,undefined);
    assert.ok(Date.parse(sent.publishAt)>Date.now());
    assert.equal(sent.attachments.length,2);
    assert.equal(sent.attachments[0].fileDataUrl,'data:application/pdf;base64,'+large.toString('base64'));
    assert.equal(sent.attachments[1].fileName,'note.txt');
    await app.goto('https://school.test/homework_detail.html?id=classwork&institutionId=three');
    await load('homework_detail');
    for(const name of ['Ravi','Kiran']){
      await app.locator('#hwProgress summary').filter({hasText:name}).click();
      const form=app.locator('#hwProgress details').filter({hasText:name});
      if(name==='Ravi'){
        await app.evaluate(()=>{
          window.answerCalls=[];
          const original=window.fetch;
          window.fetch=async(url,options)=>{
            if(!String(url).endsWith('/sync-telemetry/school'))return original(url,options);
            const {profileId,institutionId,answer}=JSON.parse(options.body);
            answerCalls.push({profileId,institutionId,answer});
            return Response.json({ok:true,profileId,institutionId,answer,campusId:'south',role:'TEACHER',
              media:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='});
          };
        });
        for(let i=0;i<2;i++){
          await form.getByText('answer.png').click();
          await form.locator('img').nth(i).waitFor({state:'attached',timeout:3000});
        }
        assert.deepEqual(await app.evaluate(()=>answerCalls),[{profileId:'third',institutionId:'three',
          answer:{homeworkId:'classwork',campusId:'south',revision:3,studentId:'one',submissionId:'attempt',version:'version'}}]);
      }
      await form.locator('input[name=marks]').fill('7');
      await form.getByText('Save review').click();
      await form.locator('form[data-pending=true]').waitFor();
    }
    const grades=(await jobs()).filter(j=>j.items[0].op==='homework');
    assert.deepEqual(grades.map(j=>j.items[0].studentId).sort(),['one','two']);
    assert(grades.every(j=>j.workspace.profileId==='third'&&!j.workspace.studentId&&j.items[0].change.marks===7));
    await app.goto('https://school.test/manage_homework.html?institutionId=one');
    await load('manage_homework');
    await app.getByText(/different selection/).waitFor();
    assert.equal(await app.locator('#hwModalTitleField').count(),0);
    await app.goto('https://school.test/attendance_take.html');
    await load('attendance_take');
    await app.locator('[data-gallery-student="one"]').waitFor({state:'attached'});
    await app.evaluate(()=>document.getElementById('atAllPresent').click());
    await app.locator('#atSaveBtn').click();
    await app.waitForFunction(()=>JSON.parse(sessionStorage['draft:workspace-v1']).jobs.some(j=>j.body.items[0].op==='register'));
    const register=(await jobs()).find(j=>j.items[0].op==='register');
    assert.equal(register.workspace.profileId,'third');
    assert.deepEqual(register.items[0].entries.map(e=>e.status),['PRESENT','LEAVE']);
    await change('#profileSelect','first');
    await app.getByText('Original teacher').waitFor();
    assert.equal(await app.locator('.workspace-page').count(),0);
    await change('#profileSelect','second');
    await app.locator('#metric-inbox').waitFor();
    await app.evaluate(()=>{
      const key='feed:school:v1:selection';
      sessionStorage[key]=JSON.stringify({...JSON.parse(sessionStorage[key]),campus:'no-longer-authorized'});
    });
    await app.reload();
    await load('dashboard');
    await app.getByText(/This selection is no longer available/).waitFor();
    assert.equal(await app.locator('#roleHome').isVisible(),false);
    assert.equal(await app.locator('.workspace-page').count(),0);
    assert.deepEqual(errors,[]);
    console.log(platform,'bundled shell, role, school, campus, child and owner restoration passed');
    await app.close();
  }
}finally{await browser.close();}

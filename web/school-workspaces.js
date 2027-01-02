(function(){
  'use strict';
  const sync=window.GGSync,shell=window.GGShell;
  if(!sync?.nativeRecords||!window.GGSession)return;
  const ttl=8*3600000;
  const lifetime=days=>Number.isInteger(days)&&days>=1&&days<=7?days*86400000:ttl;
  const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  const scope=p=>JSON.stringify([p.tenantId,p.profileId,p.campusId||null,p.roleCode]);
  const key=p=>'feed:school:v1:'+scope(p);
  const extras=['fees','exams','library','calendar','timetable','notices','circulars','leaves','alerts','chats','chatFiles','classes','landing','context'];
  const versions=rows=>(rows||[]).filter(r=>!r.imageRevision||r.file?.expires>Date.now()+60000||r.retryMediaAfter>Date.now())
    .slice(0,100).map(({id,revision,imageRevision,file})=>({id,revision,savedMedia:file?imageRevision:undefined}));
  function guard(){
    const owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    return ()=>!!owner&&owner===sync.identity()&&epoch===localStorage.getItem('gg_read_epoch');
  }
  function usable(record,p){
    return record?.scope===scope(p)&&(record.offlineDays||record.day===day())&&record.syncedAt<=Date.now()&&
      record.expires<=record.syncedAt+lifetime(record.offlineDays)&&Date.now()<record.expires;
  }
  function merge(change,old){
    if(change===null)return null;
    const {order,changed}=change;
    if(!Array.isArray(order)||!Array.isArray(changed)||new Set(order).size!==order.length)throw Error();
    const map=new Map((old||[]).map(row=>[row.id,row]));
    for(const row of changed){
      if(!order.includes(row.id)||typeof row.title!=='string'||typeof row.body!=='string'||
        !/^[a-f0-9]{64}$/.test(row.revision))throw Error();
      const prior=map.get(row.id);
      const {media,...safe}=row;
      if(row.imageRevision&&row.imageRevision===prior?.imageRevision&&prior.file?.expires>Date.now())safe.file=prior.file;
      if(row.mediaDeferred)safe.retryMediaAfter=Date.now()+3600000;
      map.set(row.id,safe);
    }
    return order.map(id=>{if(!map.has(id))throw Error();return map.get(id);});
  }
  // Pages belong to the exact saved room and child, never the active owner's inbox.
  async function historyPage(p,g,room,before,current,expires,fileId){
    const chat=g.chats?.find(c=>c.room.room===room);
    if(!chat||!current()||Date.now()>=expires)throw Error('Reopen Messages.');
    const resource='feed:school:v1:history:'+JSON.stringify([scope(p),g.campusId,g.id,room,before||chat.room.latest,'page',!!before]);
    const cached=fileId?null:await sync.read(resource);
    if(!current())throw Error('Reopen Messages.');
    if(cached&&cached.expires>Date.now())return cached.messages;
    if(!navigator.onLine)throw Error('Connect to download earlier messages.');
    const response=await fetch(shell.api('/sync-telemetry/school'),{method:'POST',cache:'no-store',
      signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:p.tenantId,profileId:p.profileId,extended:true,interactive:true,known:[],
        history:{campusId:g.campusId,studentId:family(p)?g.id:undefined,room,before,fileId}})});
    if(!current())throw Error('Reopen Messages.');
    if([401,403].includes(response.status)){
      if(displayed?.scope===scope(p)&&displayed.group===g.id)displayed.close();
      throw Error('Conversation unavailable.');
    }
    const out=await response.json();
    if(!response.ok||!out.ok||!current()||out.profileId!==p.profileId||out.institutionId!==p.tenantId||
       out.role!==p.roleCode||out.groupId!==g.id||out.campusId!==g.campusId||out.room!==room||
       Date.now()>=expires)throw Error('Unable to load messages.');
    if(fileId&&out.fileId===fileId&&out.file)return out.file;
    if(!Array.isArray(out.messages)||out.messages.length>30)throw Error('Unable to load messages.');
    let cursor=before;
    for(const m of out.messages){
      if(!/^[1-9]\d{0,17}$/.test(m.id)||cursor&&BigInt(m.id)>=BigInt(cursor))throw Error('Invalid message order.');
      cursor=m.id;
    }
    await sync.write(resource,{messages:out.messages,expires},expires-Date.now());
    return out.messages;
  }
  async function answerFile(p,g,answer,current,expires){
    const valid=()=>current()&&Date.now()<expires&&p.roleCode==='TEACHER'&&g?.campusId===answer.campusId&&
      g.actions.includes('publishWork')&&g.homework?.some(r=>r.id===answer.homeworkId&&r.workCampus===g.campusId&&
        r.workRevision===answer.revision&&r.editor?.profileId===p.profileId&&r.review?.submissions.some(s=>
          s.student_id===answer.studentId&&s.submission_id===answer.submissionId&&s.attempt_version===answer.version));
    if(!valid())throw Error();
    const response=await fetch(shell.api('/sync-telemetry/school'),{method:'POST',cache:'no-store',redirect:'error',
      signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:p.tenantId,profileId:p.profileId,extended:true,interactive:true,known:[],answer})});
    if(!response.ok||!valid())throw Error();
    const out=await response.json();
    if(!valid()||!out.ok||out.profileId!==p.profileId||out.institutionId!==p.tenantId||out.role!==p.roleCode||
       out.campusId!==g.campusId||!Object.keys(answer).every(k=>out.answer?.[k]===answer[k])||
       typeof out.media!=='string'||out.media.length>11200000||!/^data:(image\/(jpeg|png)|application\/pdf);base64,/.test(out.media))throw Error();
    return out.media;
  }
  async function fillHistory(p,g,chat,current,expires){
    let rows=chat.messages;
    if(!chat.room.latest)return;
    if(!chat.hasHistory){
      rows=await historyPage(p,g,chat.room.room,undefined,current,expires);
      if(rows.length<30)return;
    }
    else if(rows.length<10)return;
    let pages=0;
    while(rows.length&&current()&&navigator.onLine&&!document.hidden&&!navigator.connection?.saveData){
      rows=await historyPage(p,g,chat.room.room,rows.at(-1).id,current,expires);
      if(rows.length<30)return;
      if(++pages%4===0)await new Promise(done=>setTimeout(done,250));
    }
  }
  async function fetchSchool(p,current,force=false,mediaTarget){
    const store=await sync.vault(key(p)),meta={};
    const copy=await store.read(meta);
    const old=usable(copy,p)?copy:null;
    if(!current()||!force&&old?.extended&&old.day===day()&&Date.now()-old.syncedAt<15*60000)return;
    const known=(old?.groups||[]).slice(0,12).map(g=>({
      id:g.id,campusId:g.campusId,homework:versions(g.homework),attendance:versions(g.attendance),dashboard:versions(g.dashboard),
      ...Object.fromEntries(extras.map(name=>[name,versions(g[name])]))
    }));
    // Leave headroom for gateway JSON limits even for large families.
    if(mediaTarget)for(const g of known)if(g.id===mediaTarget.groupId&&g.campusId===mediaTarget.campusId)
      g[mediaTarget.name]=g[mediaTarget.name].filter(row=>row.id!==mediaTarget.id);
    while(JSON.stringify(known).length>124000)known.pop();
    const response=await fetch(shell.api('/sync-telemetry/school'),{method:'POST',cache:'no-store',
      signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:p.tenantId,profileId:p.profileId,extended:true,interactive:true,familyRecords:family(p)||undefined,known,mediaTarget})});
    if(!current())return;
    if([401,403].includes(response.status)){
      await store.remove();
      return false;
    }
    if(!response.ok)return;
    const data=await response.json();
    if(!current())return;
    if(!data.ok||data.institutionId!==p.tenantId||data.profileId!==p.profileId||
      data.role!==p.roleCode||data.campusId!==(p.campusId||null)||data.day!==day())return store.remove();
    if(!Array.isArray(data.groups)||new Set(data.groups.map(g=>g.id)).size!==data.groups.length)return store.remove();
    const groups=data.groups.map(g=>{
      if(!g.id||!g.campusId||p.campusId&&g.campusId!==p.campusId)throw Error();
      const prior=old?.groups.find(x=>x.id===g.id&&x.campusId===g.campusId);
      return {id:g.id,label:g.label,campusId:g.campusId,
        ...Object.fromEntries(extras.map(name=>[name,merge(g.feeds?.[name]??null,prior?.[name])])),
        actions:data.offlineDays&&Array.isArray(g.actions)?g.actions:[],
        dashboard:merge(g.dashboard??null,prior?.dashboard),
        homework:merge(g.homework,prior?.homework),attendance:merge(g.attendance,prior?.attendance)};
    });
    const syncedAt=Date.now(),offlineDays=data.offlineDays;
    for(const [i,g] of groups.entries()){
      for(const name of ['homework','notices','chatFiles']){
        const changed=(name==='homework'?data.groups[i].homework:data.groups[i].feeds?.[name])?.changed;
        if(!changed?.some(row=>row.media))continue;
        const namespace=JSON.stringify([scope(p),g.campusId,g.id,name])+':';
        // Optional media must not block a new manifest that removes access.
        await window.GGData?.provision(g[name],changed,current,syncedAt,namespace).catch(()=>{});
      }
    }
    const expires=offlineDays?syncedAt+lifetime(offlineDays):Math.min(syncedAt+ttl,Date.parse(data.day+'T00:00:00+05:30')+86400000);
    if(!current())return;
    await store.save({groups,scope:scope(p),day:data.day,syncedAt,expires,offlineDays,extended:true},expires-syncedAt,meta,!copy);
    if(current()&&offlineDays){
      void (async()=>{
        for(const g of groups)for(const chat of g.chats||[]){
          if(!current()||document.hidden||!navigator.onLine)return;
          await fillHistory(p,g,chat,current,expires);
        }
      })().catch(()=>{ /* Continue on demand or during the next refresh. */ });
    }
    return true;
  }
  async function editor(p,current){
    if(!shell.canSync('manage_homework'))return;
    const old=await sync.read('feed:homework-editor');
    if(!current()||old?.expires>Date.now()&&Date.now()-old.syncedAt<15*60000)return;
    await window.GGRegister?.refresh().catch(()=>{});
    if(!current())return;
    const owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    const params=new URLSearchParams({token:shell.getSessionToken(),institutionId:p.tenantId});
    const out=await shell.mobileRead('homework/lookups',params,'sections',(s,result)=>
      result.canCreate&&(result.teaching?.some(t=>t.sectionId===s.id)||result.periods?.some(x=>x.sectionId===s.id&&x.campusId===s.campusId)));
    if(current()&&out?.ok)await sync.saveEditorContext(out,owner,epoch);
  }
  let resume,active;
  function prepare(profiles,force=false){
    void reconcile().catch(()=>{});
    const current=guard(),identity=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    resume=force=>current()?prepare(profiles,force):undefined;
    if(active?.identity===identity&&active.epoch===epoch)return active.task;
    const task=provision(profiles,current,force).finally(()=>{if(active?.task===task)active=null;});
    active={identity,epoch,task};
    return task;
  }
  function resumeVisible(event){
    if(!document.hidden&&navigator.onLine&&!displayed?.open)resume?.(event.type==='online')?.catch(()=>{});
  }
  window.addEventListener('online',resumeVisible);
  document.addEventListener('visibilitychange',resumeVisible);
  async function provision(profiles,current,force){
    for(const p of profiles){
      if(!current()||!navigator.onLine||document.hidden)return;
      if(!role(p)||shell.getActiveProfile()?.roleCode?.startsWith('COMPANY_'))continue;
      if(p.profileId===shell.getActiveProfile()?.profileId&&p.roleCode==='TEACHER'){
        await editor(p,current).catch(()=>{});
        if(p.campusId)continue;
      }
      try{await fetchSchool(p,current,force);}catch{ /* A failed school must not prevent the next download. */ }
    }
  }
  function node(tag,text){
    const el=document.createElement(tag);
    el.textContent=text;
    return el;
  }
  let displayed,sequence=0;
  const selection='feed:school:v1:selection';
  let saving=Promise.resolve();
  function remember(value,required=false){
    const current=guard();
    const pending=saving.then(async()=>{
      if(!current())throw Error();
      const store=await sync.vault(selection);
      if(!store||!current())throw Error();
      if(!value)return store.remove();
      const syncedAt=Date.now();
      if(!(value.expires>syncedAt))throw Error();
      await store.save({...value,syncedAt},value.expires-syncedAt);
    });
    saving=pending.catch(()=>{});
    return required?pending:saving;
  }
  const role=p=>p.roleCode&&!p.roleCode.startsWith('COMPANY_')?
    p.roleName||p.roleCode.toLowerCase().replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase()):null;
  const family=p=>['PARENT','STUDENT'].includes(p.roleCode);
  const resource='draft:workspace-v1';
  const slots=Array.from({length:100},(_,i)=>'workspace'+i);
  let serial=Promise.resolve(),retry;
  const names={privateDraft:'Private draft',homework:'Homework submission',dashboardLayout:'Dashboard preferences',leave:'Request leave',employeeLeave:'My leave',ticket:'Ask for help',register:'Take attendance',
    publishWork:'Publish homework',chat:'Message',chatRead:'Read receipt',alertRead:'Alerts',circular:'Circular response',notice:'Notice acknowledgement'};

  const partKey=(job,i)=>'draft:outgoing:'+JSON.stringify([job.scope,job.group,job.body.requestId,i]);
  async function stageFile(job,current){
    const item=job.body.items[0];
    const data=item.op==='chat'?item.file?.data:item.op==='homework'?item.change.file:
      item.op==='publishWork'&&item.assignment.attachments?.length?JSON.stringify(item.assignment.attachments):null;
    if(!data||data.length<120000)return;
    if(data.length>11200000)throw Error('size');
    job.parts=Math.ceil(data.length/480000);
    for(let i=0;i<job.parts;i++){
      if(!current())throw Error();
      const store=await sync.vault(partKey(job,i));
      if(!current())throw Error();
      await store.save({syncedAt:Date.now(),expires:job.expires,data:data.slice(i*480000,(i+1)*480000)});
    }
    if(item.op==='chat')item.file={mime:item.file.mime};
    else if(item.op==='publishWork')item.assignment={...item.assignment,attachments:undefined};
    else item.change={...item.change,file:undefined};
  }
  // Commit before handing off. An interrupted handoff reuses the original request ID.
  function sameDraft(a,b){
    const x=a.body.items[0],y=b.body.items[0];
    return x.op==='privateDraft'&&y.op===x.op&&x.kind===y.kind&&a.scope===b.scope&&
      a.group===b.group&&a.body.workspace.campusId===b.body.workspace.campusId;
  }
  function reconcile(change){
    const current=guard();
    const run=serial.then(async()=>{
      if(!current())throw Error();
      const store=await sync.vault(resource),meta={};
      const saved=await store.read(meta);
      const before=JSON.stringify(saved?.jobs);
      const jobs=[],dispatch=[];
      const finished=[];
      const persist=()=>store.save({syncedAt:Date.now(),jobs,expires:Math.max(...jobs.map(j=>j.expires))},ttl,meta,!saved);
      for(const job of saved?.jobs||[]){
        if(!current())throw Error();
        const cmd={id:job.body.requestId,kind:job.kind};
        if(job.expires<=Date.now()||change?.remove===cmd.id&&job.review){
          if(job.kind&&await window.GGBackground({...cmd,op:'cancel'})!=='ok')throw Error();
          if(job.body.items[0].op==='privateDraft'){
            for(const next of saved.jobs)if(!next.kind&&sameDraft(job,next))next.review=true;
          }
          finished.push(job);
          continue;
        }
        if(!job.kind){jobs.push(job);continue;}
        const state=await Promise.resolve().then(()=>window.GGBackground({...cmd,op:'status'})).catch(()=>'unavailable');
        if(state==='ok'){
          finished.push(job);
          if(job.body.items[0].op==='chat')sent.add(cmd.id);
          if(!change&&displayed?.scope===job.scope&&displayed.group===job.group)displayed.refresh?.();
          continue;
        }
        job.review=['blocked','conflict','expired'].includes(state);
        if(state==='missing'||state==='auth'||state==='unavailable'){
          try{await handoff(job,false,current);}
          catch(error){
            if(error.message==='missing-part')job.review=true;
          }
        }
        jobs.push(job);
      }
      if(!current())throw Error();
      if(change?.body){
        if(!change.valid())throw Error();
        const item=change.body.items[0];
        if(item.recorded+ttl<=Date.now()||item.recorded>Date.now()+60000)throw Error('expired');
        if(jobs.some(j=>sameDraft(j,change)&&j.body.requestId===item.requestId))return jobs;
        if(item.op==='privateDraft'){
          const prior=jobs.filter(j=>sameDraft(j,change));
          if(prior.some(j=>j.review))throw Error('pending');
          const last=prior.at(-1);
          if(last){
            const prev=last.body.items[0];
            if(last.kind)item.expected=prev.revision||null;
            else{
              // Only replace a version that has never been handed to the OS.
              item.expected=prev.expected;
              jobs.splice(jobs.indexOf(last),1);
            }
          }
        }
        if(jobs.length>=slots.length)throw Error('full');
        if(item.op==='dashboardLayout'&&jobs.some(j=>j.scope===change.scope&&j.body.workspace.campusId===item.campusId&&
          j.body.items[0].op===item.op))throw Error('pending');
        if(jobs.some(j=>{
          const other=j.body.items[0];
          if(j.scope!==change.scope||j.group!==change.group||item.op!==other.op)return false;
          if(item.op==='privateDraft')return false;
          if(item.op==='chatRead')return item.room===other.room&&item.ids.every(id=>other.ids.includes(id));
          if(item.op==='alertRead')return item.items.every(r=>other.items.some(o=>o.threadId===r.threadId&&o.messageId===r.messageId));
          if(item.op==='chat')return item.requestId===other.requestId;
          if(item.op==='homework')return item.homeworkId===other.homeworkId&&item.studentId===other.studentId;
          if(item.op==='dashboardLayout')return false;
          if(item.op==='publishWork'&&item.assignment.homeworkId)return item.assignment.homeworkId===other.assignment.homeworkId;
          if(item.op==='publishWork')return JSON.stringify({...item.assignment,attachments:undefined})===
            JSON.stringify({...other.assignment,attachments:undefined});
          if(item.op==='circular')return item.circularId===other.circularId&&item.action===other.action;
          if(item.op==='notice')return item.noticeId===other.noticeId&&item.action===other.action;
          if(item.op==='ticket')return item.title===other.title&&item.message===other.message;
          if(item.op==='register')return item.campusCourseSectionId===other.campusCourseSectionId&&
            item.attendanceDate===other.attendanceDate&&item.periodNo===other.periodNo;
          return item.fromDate<=other.toDate&&item.toDate>=other.fromDate;
        }))throw Error('duplicate');
        const job={kind:null,scope:change.scope,group:change.group,body:change.body,expires:Math.min(change.expires,item.recorded+ttl)};
        await stageFile(job,()=>current()&&change.valid());
        if(!current()||!change.valid())throw Error();
        jobs.push(job);
      }
      for(const job of jobs){
        if(job.kind||job.review||jobs.some(other=>other.kind&&sameDraft(other,job)))continue;
        const slot=slots.find(k=>!jobs.some(j=>j.kind===k));
        if(!slot)break;
        job.kind=slot;
        dispatch.push(job);
      }
      if(change?.body||dispatch.length||saved&&JSON.stringify(jobs)!==before){
        if(!current()||change?.body&&!change.valid())throw Error();
        if(jobs.length)await persist();
        else await store.remove();
      }
      if(dispatch.length){
        const committed=await store.read();
        for(const job of dispatch){
          if(!current()||!committed?.jobs.some(j=>j.kind===job.kind&&j.body.requestId===job.body.requestId))throw Error();
          await handoff(job,true,current).catch(()=>{});
        }
      }
      for(const job of finished)for(let i=0;current()&&i<job.parts;i++)
        await (await sync.vault(partKey(job,i)))?.remove().catch(()=>{});
      clearTimeout(retry);
      if(jobs.some(j=>!j.review)&&!document.hidden)retry=setTimeout(wake,15000);
      if(current())displayed?.showJobs?.(jobs);
      return jobs;
    });
    serial=run.catch(()=>{});
    return run;
  }
  async function handoff(job,userSave,current){
    if(!current()||!shell.getSessionToken())return;
    let body=job.body;
    const owner=ownerProfile();
    if(owner.profileId!==body.profileId||owner.tenantId!==body.institutionId)return;
    if(job.parts){
      const item=body.items[0];
      if(!['chat','homework','publishWork'].includes(item.op)||!Number.isInteger(job.parts)||job.parts<1||job.parts>24)throw Error();
      let data='';
      for(let i=0;i<job.parts;i++){
        const part=await sync.read(partKey(job,i));
        if(!current())throw Error();
        if(!part?.data)throw Error('missing-part');
        data+=part.data;
      }
      body={...body,items:[item.op==='chat'?{...item,file:{...item.file,data}}:
        item.op==='publishWork'?{...item,assignment:{...item.assignment,attachments:JSON.parse(data)}}:
        {...item,change:{...item.change,file:data}}]};
    }
    if(!current()||job.expires<=Date.now()||!shell.getSessionToken())return;
    await window.GGBackground({op:'queue',kind:job.kind,id:body.requestId,expires:job.expires,userSave,
      root:window.GG_CONFIG.API_ROOT,body:{...body,token:shell.getSessionToken()}});
  }
  function wake(){
    if(!document.hidden)void reconcile().catch(()=>{});
  }
  window.addEventListener('online',wake);
  document.addEventListener('visibilitychange',wake);

  const sent=new Set();
  function submit(p,group,copy,valid,op,data){
    const owner=ownerProfile(),requestId=op==='chat'?data.clientId:op==='privateDraft'?data.requestId:crypto.randomUUID();
    const recorded=op==='privateDraft'?data.recorded:Date.now();
    const child=family(p)?{studentId:group.id}:{};
    const body={requestId,profileId:owner.profileId,institutionId:owner.tenantId,
      workspace:{institutionId:p.tenantId,profileId:p.profileId,campusId:group.campusId,role:p.roleCode,...child},
      items:[{...data,op,requestId,recorded,campusId:group.campusId,...(op.startsWith('chat')?{}:child)}]};
    return reconcile({scope:copy.scope,group:group.id,expires:copy.expires,body,valid});
  }
  const ownerProfile=()=>shell.workspaceOwner?.()||shell.getActiveProfile();
  async function select(p,id,profiles){
    const current=guard();
    const owner=ownerProfile();
    if(!owner||!role(owner)||!role(p)||!profiles.some(q=>scope(q)===scope(p)))throw Error();
    if(scope(p)===scope(owner)&&(!id||id===JSON.parse(sync.identity())[6])){
      await remember(null,true);
    }else{
      const copy=await sync.read(key(p));
      if(!current()||!usable(copy,p))throw Error();
      const group=id?copy.groups.find(g=>g.id===id):copy.groups[0];
      if(!group||!group.campusId||p.campusId&&group.campusId!==p.campusId)throw Error();
      await remember({scope:copy.scope,chosen:group.id,campus:group.campusId,expires:copy.expires},true);
    }
    if(current()){
      document.body.replaceChildren();
      location.replace('./dashboard.html');
    }
  }
  const routeFor={publishWork:'manage_homework',homework:'homework_parent',fees:'fees_collections',library:'library',exams:'exams_dashboard',calendar:'academic_calendar',notices:'notice_board',
    circulars:'circulars_feed',timetable:'timetable',leave:'leaves_root',employeeLeave:'personal_settings',ticket:'support'};
  async function campusChoices(p){
    const current=guard();
    if(!p||p.campusId||family(p)||!role(p))return [];
    const copy=await sync.read(key(p));
    if(!current()||!usable(copy,p)||!copy.groups?.every(g=>g.id===g.campusId))return [];
    return copy.groups.map(({id,label})=>({id,label}));
  }
  async function open(p,studentId,profiles=[p],limit=Infinity){
    const request=++sequence;
    const current=guard(),copy=await sync.read(key(p));
    const valid=()=>current()&&Date.now()<limit&&usable(copy,p)&&profiles.some(candidate=>scope(candidate)===scope(p));
    if(!valid()||document.hidden||!role(p)||!Array.isArray(copy.groups))throw Error();
    if(request!==sequence)return;
    const chosen=studentId||copy.groups[0]?.id;
    const groups=chosen?copy.groups.filter(g=>g.id===chosen):[];
    if(chosen&&groups.length!==1||groups.some(g=>p.campusId&&g.campusId!==p.campusId))throw Error();
    if(!groups.length||!shell.mountWorkspace)throw Error();
    const dialog={open:true,scope:copy.scope,group:chosen,close(){
      if(!this.open)return;
      this.open=false;
      this.onclose?.();
    }};
    const destination=groups[0];

    const access=()=>valid()&&displayed===dialog&&dialog.open;
    const queue=async(op,data)=>{
      if(!access()||!destination.actions?.includes(op))throw Error('Refresh your access.');
      try{await submit(p,destination,copy,access,op,data);}
      catch(e){
        if(e.message==='pending')throw Error('Review your previous change first.');
        if(e.message==='duplicate'&&op==='homework')throw Error('An answer is already waiting to send.');
        if(e.message==='duplicate'&&!['notice','chatRead','alertRead'].includes(op))throw Error('Already waiting to send.');
        if(e.message==='full')throw Error('Pending work is full. Sync your saved changes before adding more.');
        if(e.message!=='duplicate')throw Error('Unable to save. Check pending work and try again.');
      }
      return 'Waiting to send';
    };
    const transport={queue,scope:JSON.stringify([copy.scope,chosen,destination?.campusId]),
      draftRevision:kind=>access()?destination.context?.[0]?.context?.drafts?.[kind]:undefined,
      answer:data=>answerFile(p,copy.groups.find(g=>g.id===chosen&&g.campusId===destination.campusId),data,access,Math.min(limit,copy.expires)),
      download:(room,id)=>historyPage(p,copy.groups.find(g=>g.id===chosen),room,undefined,access,Math.min(limit,copy.expires),id),
      history:(room,before)=>historyPage(p,copy.groups.find(g=>g.id===chosen),room,before,access,Math.min(limit,copy.expires)),
      file:(room,id)=>access()&&copy.groups.find(g=>g.id===chosen&&g.campusId===destination.campusId)
        ?.chatFiles?.find(f=>f.room===room&&f.id===id&&f.file?.expires>Date.now()),
      receipts:()=>[...sent],pending:async()=>{
        const jobs=(await sync.read(resource))?.jobs||[];
        return access()?jobs.filter(j=>j.scope===copy.scope&&j.group===chosen&&!j.review&&
          j.body.workspace.campusId===destination.campusId).map(j=>j.body.items[0]):[];
      }};
    let reader;
    const check=()=>{if(!valid())dialog.close();};
    const events=['storage','gg:unlocked','gg:reads-revoked','gg:ward-changed'];
    let refreshing=false,retryTimer,delay=5000;
    transport.recover=(name,id)=>reconnect({name,id,groupId:chosen,campusId:destination.campusId});
    const reconnect=async(target)=>{
      if(!valid()||!dialog.open||refreshing||document.hidden||!navigator.onLine)return;
      refreshing=true;
      clearTimeout(retryTimer);
      try{
        const refreshed=await fetchSchool(p,()=>valid()&&dialog.open,true,target?.groupId?target:undefined);
        if(!dialog.open||!valid())return;
        if(refreshed===false)return dialog.close();
        if(!refreshed&&usable(await sync.read(key(p)),p))throw Error();
        if(!refreshed)return dialog.close();
        const updated=await sync.read(key(p));
        const refreshedGroup=updated?.groups.find(g=>g.id===chosen&&g.campusId===groups[0]?.campusId);
        if(!refreshedGroup||!valid())return dialog.close();
        if(!shell.savedScreen?.()&&!dirty&&shell.continueWorkspace&&p.profileId!==ownerProfile().profileId){
          if(await shell.continueWorkspace(p,family(p)?chosen:null))return;
        }
        if(updated.expires>=copy.expires&&updated.day===copy.day&&JSON.stringify(updated.groups)===JSON.stringify(copy.groups))return;
        // Retain unsaved input only while both its destination and authority
        // (including the attendance roster) are unchanged.
        const editing=dirty;
        const grant=g=>[g.id,g.campusId,g.label,g.actions,g.context,g.classes,g.attendance];
        if(editing&&updated.expires>=copy.expires&&updated.day===copy.day&&
           JSON.stringify(updated.groups.map(grant))===JSON.stringify(copy.groups.map(grant))&&
           !transport.refreshChats&&['manage_homework','attendance_take','support','personal_settings'].includes(location.pathname.split('/').pop().replace(/\.html$/,'')))return;
        if(!dialog.open)return;
        if(transport.refreshCollection&&updated.day===copy.day&&updated.expires>=copy.expires&&
           JSON.stringify(updated.groups.map(grant))===JSON.stringify(copy.groups.map(grant))&&
           transport.refreshCollection(refreshedGroup)){
          copy.groups=updated.groups;
          return;
        }
        if(transport.refreshChats&&Array.isArray(refreshedGroup.chats)&&refreshedGroup.actions.includes('chat')&&
           updated.expires>=copy.expires&&JSON.stringify(updated.groups.map(grant))===JSON.stringify(copy.groups.map(grant))){
          copy.groups=updated.groups;
          await transport.refreshChats(refreshedGroup.chats);
          return;
        }
        location.reload();
      }catch{
        if(!valid()||!usable(await sync.read(key(p)),p))dialog.close();
        else if(dialog.open){
          retryTimer=setTimeout(reconnect,delay);
          delay=Math.min(300000,delay*2);
        }
      }finally{refreshing=false;}
    };
    dialog.refresh=reconnect;
    window.addEventListener('online',reconnect);
    window.addEventListener('gg:inbox-changed',reconnect);
    let dirty=false,leaving=false;
    const markDirty=()=>{dirty=true;};
    const hide=()=>{leaving=true;dialog.close();};
    window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
    window.addEventListener('pagehide',hide);
    for(const name of events)window.addEventListener(name,check);
    document.addEventListener('visibilitychange',check);
    const timer=setTimeout(()=>dialog.close(),Math.max(1,Math.min(copy.expires,limit)-Date.now()));
    dialog.onclose=()=>{
      clearTimeout(retryTimer);
      document.removeEventListener('visibilitychange',reconnect);
      window.removeEventListener('gg:access-verified',reconnect);
      clearTimeout(timer);
      window.removeEventListener('online',reconnect);
      window.removeEventListener('gg:inbox-changed',reconnect);
      window.removeEventListener('pagehide',hide);
      for(const name of events)window.removeEventListener(name,check);
      document.removeEventListener('visibilitychange',check);
      reader?.removeEventListener('input',markDirty);
      if(displayed!==dialog)return;
      displayed=null;
      reader?.replaceChildren();
      if(!leaving){
        document.body.replaceChildren();
        void remember(null).then(()=>location.replace('./dashboard.html'));
      }
    };
    displayed?.close();
    displayed=dialog;
    const pending=await transport.pending();
    if(!access())throw Error();
    const model=destination.landing?.[0]?.model;
    const edit=pending.find(i=>i.op==='dashboardLayout'&&i.revision===model?.revision);
    const projection=model&&{...model,campuses:[],canManage:false,
      current:edit?(edit.layout||model.defaults):model.current,
      personalize:destination.actions.includes('dashboardLayout')&&model.available?
        layout=>queue('dashboardLayout',{layout,revision:model.revision}):null,
      messageCount:destination.chats?.reduce((sum,r)=>sum+Number(r.room.unread||0),0),
      serverTime:copy.day+'T12:00:00+05:30'};
    const routes=new Set(['dashboard']);
    if(p.roleCode==='TEACHER'&&destination.context?.[0]?.context&&destination.attendance?.some(r=>r.members?.length))
      routes.add('students');
    for(const [feed,route] of Object.entries({homework:'homework_parent',attendance:family(p)?'attendance_parent':'attendance_take',
        calendar:'academic_calendar',notices:'notice_board',circulars:'circulars_feed',timetable:'timetable',chats:'notifications_communication',alerts:'notifications_communication'}))
      if(destination[feed])routes.add(route);
    for(const action of destination.actions)if(routeFor[action])routes.add(routeFor[action]);
    reader=shell.mountWorkspace(p,profiles,copy.groups,chosen,routes,copy,access,transport,projection);
    reader.addEventListener('input',markDirty);
    dialog.showJobs=jobs=>{
      const list=reader.querySelector('#tasksListWrap');
      if(!list||!access())return;
      list.replaceChildren();
      for(const job of jobs){
        if(job.scope!==copy.scope||job.group!==chosen||job.body.workspace.campusId!==destination.campusId)continue;
        const item=job.body.items[0];
        const line=node('p',[names[item.op],item.assignment?.title||item.title,job.review?'Needs review':'Waiting to send'].filter(Boolean).join(': '));
        if(job.review){
          const discard=node('button','Discard');
          discard.className='pill';
          discard.onclick=()=>{if(access()&&confirm('Discard this saved change?'))void reconcile({remove:item.requestId});};
          line.append(discard);
        }
        list.append(line);
      }
    };
    document.addEventListener('visibilitychange',reconnect);
    window.addEventListener('gg:access-verified',reconnect);
    if(navigator.onLine&&((shell.savedScreen&&!shell.savedScreen())||Date.now()-copy.syncedAt>2000))retryTimer=setTimeout(reconnect,0);
    wake();
    if(access())await remember({scope:copy.scope,chosen,campus:groups[0]?.campusId,expires:Math.min(copy.expires,limit)});
  }
  async function restoreSelection(profiles,limit=Infinity){
    const current=guard();
    const previous=await sync.read(selection);
    if(!current())return;
    const selected=profiles.find(p=>scope(p)===previous?.scope);
    if(selected&&!displayed&&previous.expires>Date.now()){
      const copy=await sync.read(key(selected));
      if(!current())return false;
      if(previous.campus&&!copy?.groups.some(g=>g.id===previous.chosen&&g.campusId===previous.campus)){
        await remember(null);
        return false;
      }
      if(document.hidden)await new Promise(resolve=>document.addEventListener('visibilitychange',resolve,{once:true}));
      if(!current()||Date.now()>=previous.expires)return false;
      try{await open(selected,previous.chosen,profiles,limit);return true;}catch{if(current()&&!document.hidden)await remember(null);}
    }
    return false;
  }
  const fileHint='Choose up to eight non-empty files, 8 MB total, with names under 181 characters.';
  function checkFiles(files){
    if(files.length>8||files.some(f=>!f.size||!f.name||f.name.length>180||/[/\\\x00-\x1f]/.test(f.name))||
      files.reduce((sum,f)=>sum+f.size,0)>8388608)throw Error('files');
  }
  async function ownedJobs(){
    const current=guard(),p=ownerProfile();
    if(!p||scope(p)!==scope(shell.getActiveProfile()))return [];
    const child=family(p)?JSON.parse(sync.identity())[6]:undefined;
    const jobs=await reconcile();
    if(!current())return [];
    return jobs.filter(j=>j.scope===scope(p)&&j.body.workspace.studentId===child&&
      (!p.campusId||j.body.workspace.campusId===p.campusId)).map(j=>{
      const item=j.body.items[0];
      return {id:item.requestId,review:j.review,expires:j.expires,
        label:[names[item.op],item.assignment?.title].filter(Boolean).join(': '),
        chat:item.op==='chat'&&!j.review?{clientId:item.clientId,text:item.text,op:item.op,
          room:item.room,recorded:item.recorded,campusId:item.campusId}:null,
        discard:()=>current()&&j.review&&reconcile({remove:item.requestId})};
    });
  }
  async function queueOwned(op,data,campusId,studentId,chatAccess){
    const p=ownerProfile(),saved=shell.savedScreen(),current=guard();
    const valid=()=>current()&&scope(p)===scope(shell.getActiveProfile())&&
      (saved?saved.valid():op==='chat'&&chatAccess?.());
    if(!valid()||!campusId||p.campusId&&p.campusId!==campusId||
       (family(p)?!studentId||studentId!==JSON.parse(sync.identity())[6]:!!studentId))
      throw Error('Reconnect to check your access.');
    try{
      await submit(p,{id:studentId||campusId,campusId},{scope:scope(p),expires:saved?.record?.expires??Date.now()+ttl},valid,op,data);
      return 'Waiting to send.';
    }catch(e){
      throw Error(({duplicate:'Already waiting to send.',full:'Finish syncing earlier requests first.'})[e.message]||
        'Could not save. Check your access and available storage.');
    }
  }
  window.GGSchools={refresh:()=>displayed?.refresh?.(),ownedJobs,receipts:()=>[...sent],queueOwned,checkFiles,fileHint,prepare,open,select,campusChoices,restoreSelection,ready:async()=>!(await reconcile()).length};
})();

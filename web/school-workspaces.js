(function(){
  'use strict';
  const sync=window.GGSync,shell=window.GGShell;
  if(!sync?.nativeRecords||!window.GGSession)return;
  const ttl=8*3600000;
  const lifetime=days=>Number.isInteger(days)&&days>=1&&days<=7?days*86400000:ttl;
  const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  const scope=p=>JSON.stringify([p.tenantId,p.profileId,p.campusId||null,p.roleCode]);
  const key=p=>'feed:school:v1:'+scope(p);
  const versions=rows=>(rows||[]).slice(0,100).map(({id,revision})=>({id,revision}));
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
      map.set(row.id,row);
    }
    return order.map(id=>{if(!map.has(id))throw Error();return map.get(id);});
  }
  async function fetchSchool(p,current,force=false){
    const store=await sync.vault(key(p)),meta={};
    const copy=await store.read(meta);
    const old=usable(copy,p)?copy:null;
    if(!current()||!force&&old&&old.day===day()&&Date.now()-old.syncedAt<15*60000)return;
    const known=(old?.groups||[]).slice(0,12).map(g=>({
      id:g.id,homework:versions(g.homework),attendance:versions(g.attendance),dashboard:versions(g.dashboard)
    }));
    const response=await fetch(shell.api('/sync-telemetry/school'),{method:'POST',cache:'no-store',
      signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:p.tenantId,profileId:p.profileId,known})});
    if(!current())return;
    if([401,403].includes(response.status))return store.remove();
    if(!response.ok)return;
    const data=await response.json();
    if(!current())return;
    if(!data.ok||data.institutionId!==p.tenantId||data.profileId!==p.profileId||
      data.role!==p.roleCode||data.campusId!==(p.campusId||null)||data.day!==day())return store.remove();
    const groups=data.groups.map(g=>{
      if(!g.id||!g.campusId||p.campusId&&g.campusId!==p.campusId)throw Error();
      const prior=old?.groups.find(x=>x.id===g.id&&x.campusId===g.campusId);
      return {id:g.id,label:g.label,campusId:g.campusId,
        actions:data.offlineDays&&Array.isArray(g.actions)?g.actions:[],
        dashboard:merge(g.dashboard??null,prior?.dashboard),
        homework:merge(g.homework,prior?.homework),attendance:merge(g.attendance,prior?.attendance)};
    });
    const syncedAt=Date.now(),offlineDays=data.offlineDays;
    const expires=offlineDays?syncedAt+lifetime(offlineDays):Math.min(syncedAt+ttl,Date.parse(data.day+'T00:00:00+05:30')+86400000);
    if(!current())return;
    await store.save({groups,scope:scope(p),day:data.day,syncedAt,expires,offlineDays},expires-syncedAt,meta,!copy);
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
  function prepare(profiles){
    void reconcile().catch(()=>{});
    const current=guard(),identity=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    resume=()=>current()?prepare(profiles):undefined;
    if(active?.identity===identity&&active.epoch===epoch)return active.task;
    const task=provision(profiles,current).finally(()=>{if(active?.task===task)active=null;});
    active={identity,epoch,task};
    return task;
  }
  function resumeVisible(){
    if(!document.hidden&&navigator.onLine&&!displayed?.open)resume?.()?.catch(()=>{});
  }
  window.addEventListener('online',resumeVisible);
  document.addEventListener('visibilitychange',resumeVisible);
  async function provision(profiles,current){
    for(const p of profiles){
      if(!current()||!navigator.onLine||document.hidden)return;
      if(!role(p)||shell.getActiveProfile()?.roleCode?.startsWith('COMPANY_'))continue;
      if(p.profileId===shell.getActiveProfile()?.profileId&&p.roleCode==='TEACHER'){
        await editor(p,current).catch(()=>{});
        if(p.campusId)continue;
      }
      try{await fetchSchool(p,current);}catch{ /* A failed school must not prevent the next download. */ }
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
  function remember(value){
    const current=guard();
    saving=saving.then(async()=>{
      if(!current())return;
      const store=await sync.vault(selection);
      if(!store||!current())return;
      if(!value)return store.remove();
      const syncedAt=Date.now();
      if(value.expires>syncedAt)await store.save({...value,syncedAt},value.expires-syncedAt);
    }).catch(()=>{});
    return saving;
  }
  const role=p=>p.roleCode&&!p.roleCode.startsWith('COMPANY_')?
    p.roleName||p.roleCode.toLowerCase().replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase()):null;
  const family=p=>['PARENT','STUDENT'].includes(p.roleCode);
  const resource='draft:workspace-v1';
  const slots=Array.from({length:6},(_,i)=>'workspace'+i);
  let serial=Promise.resolve(),retry;
  const names={leave:'Request leave',employeeLeave:'My leave',ticket:'Ask for help',register:'Take attendance'};

  // Commit before handing off. An interrupted handoff reuses the original request ID.
  function reconcile(change){
    const current=guard();
    const run=serial.then(async()=>{
      if(!current())throw Error();
      const store=await sync.vault(resource),meta={};
      const saved=await store.read(meta);
      const jobs=[];
      const persist=()=>store.save({syncedAt:Date.now(),jobs,expires:Math.max(...jobs.map(j=>j.expires))},ttl,meta,!saved);
      for(const job of saved?.jobs||[]){
        if(!current())throw Error();
        const cmd={id:job.body.requestId,kind:job.kind};
        if(job.expires<=Date.now()||change?.remove===cmd.id&&job.review){
          if(await window.GGBackground({...cmd,op:'cancel'})!=='ok')throw Error();
          continue;
        }
        const state=await window.GGBackground({...cmd,op:'status'});
        if(state==='ok')continue;
        job.review=['blocked','conflict','expired'].includes(state);
        if(state==='missing'||state==='auth'||state==='unavailable')await handoff(job,false,current);
        jobs.push(job);
      }
      if(!current())throw Error();
      if(change?.body){
        if(!change.valid())throw Error();
        const kind=slots.find(k=>!jobs.some(j=>j.kind===k));
        if(!kind)throw Error('full');
        const item=change.body.items[0];
        if(jobs.some(j=>{
          const other=j.body.items[0];
          if(j.scope!==change.scope||j.group!==change.group||item.op!==other.op)return false;
          if(item.op==='ticket')return item.title===other.title&&item.message===other.message;
          if(item.op==='register')return item.campusCourseSectionId===other.campusCourseSectionId&&
            item.attendanceDate===other.attendanceDate&&item.periodNo===other.periodNo;
          return item.fromDate<=other.toDate&&item.toDate>=other.fromDate;
        }))throw Error('duplicate');
        const job={kind,scope:change.scope,group:change.group,body:change.body,expires:Math.min(change.expires,item.recorded+ttl)};
        jobs.push(job);
        await persist();
        if(!(await store.read())?.jobs.some(j=>j.body.requestId===job.body.requestId))throw Error();
        await handoff(job,true,current);
      }else if(saved&&JSON.stringify(jobs)!==JSON.stringify(saved.jobs)){
        if(jobs.length)await persist();
        else await store.remove();
      }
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
    const body=job.body,owner=shell.getActiveProfile();
    if(owner.profileId!==body.profileId||owner.tenantId!==body.institutionId)return;
    await window.GGBackground({op:'queue',kind:job.kind,id:body.requestId,expires:job.expires,userSave,
      root:window.GG_CONFIG.API_ROOT,body:{...body,token:shell.getSessionToken()}});
  }
  function wake(){
    if(!document.hidden)void reconcile().catch(()=>{});
  }
  window.addEventListener('online',wake);
  document.addEventListener('visibilitychange',wake);

  function addForm(section,op,p,group,copy,valid,message,row){
    const form=node('form','');
    function field(label,type,max){
      const wrap=node('label',label),el=node(type==='select'?'select':'input','');
      if(type!=='select')el.type=type;
      if(max)el.maxLength=max;
      el.required=true;
      wrap.append(el);
      form.append(wrap);
      return el;
    }
    let values;
    if(op==='register'){
      const period=field('Period','number');
      period.min=1;period.max=20;
      const marks=row.members.map(m=>{
        const select=field([m.roll,m.name,m.leave?'On leave':''].filter(Boolean).join(' '),'select');
        select.add(new Option('Choose',''));
        for(const status of ['Present','Absent','Late','Leave','Half day'])
          select.add(new Option(status,status.toUpperCase().replace(' ','_')));
        return {id:m.id,select};
      });
      values=()=>{
        if(copy.day!==day()||row.periods.includes(+period.value))throw Error('period');
        return {campusCourseSectionId:row.id,attendanceDate:copy.day,periodNo:+period.value,
          entries:marks.map(m=>({studentId:m.id,status:m.select.value}))};
      };
    }else if(op==='ticket'){
      const title=field('Subject','text',140),body=field('Message','text',2500);
      values=()=>({title:title.value.trim(),message:body.value.trim(),priority:'Normal',department:'General'});
    }else{
      const type=op==='employeeLeave'?field('Leave type','text',40):null;
      const from=field('From','date'),to=field('To','date'),reason=field('Reason','text',500);
      from.onchange=()=>{to.min=from.value;if(!to.value)to.value=from.value;};
      values=()=>{
        const totalDays=1+(to.valueAsNumber-from.valueAsNumber)/86400000;
        if(totalDays<1||totalDays>365)throw Error('dates');
        return {fromDate:from.value,toDate:to.value,reason:reason.value.trim(),
          ...(type?{leaveType:type.value.trim(),totalDays}:{})};
      };
    }
    const send=node('button',op==='register'?'Save attendance':'Send request');
    send.className='pill';
    form.append(send);
    form.onsubmit=async e=>{
      e.preventDefault();
      if(send.disabled||!valid())return;
      send.disabled=true;
      try{
        const owner=shell.getActiveProfile(),requestId=crypto.randomUUID();
        const child=family(p)?{studentId:group.id}:{};
        const data=values();
        if(Object.values(data).includes(''))throw Error();
        const body={requestId,profileId:owner.profileId,institutionId:owner.tenantId,
          workspace:{institutionId:p.tenantId,profileId:p.profileId,campusId:group.campusId,role:p.roleCode,...child},
          items:[{op,requestId,recorded:Date.now(),campusId:group.campusId,...child,...data}]};
        await reconcile({scope:copy.scope,group:group.id,expires:copy.expires,body,valid});
        form.reset();
        form.closest('details').open=false;
        message.textContent='';
      }catch(error){
        message.textContent=({full:'Finish syncing earlier requests first.',duplicate:'This is already waiting to send.',
          period:'Check the date and choose an unmarked period.',dates:'Check the leave dates.'})[error.message]||
          'Could not save. Check the details and try again.';
        message.scrollIntoView({block:'nearest'});
      }finally{send.disabled=false;}
    };
    section.append(form);
  }
  const label=p=>[role(p),p.tenantName,p.campusName].filter(Boolean).join(' / ');
  async function open(p,studentId,profiles=[p]){
    const request=++sequence;
    const current=guard(),copy=await sync.read(key(p));
    const valid=()=>current()&&usable(copy,p)&&profiles.some(candidate=>scope(candidate)===scope(p));
    if(!valid()||document.hidden||!role(p)||!Array.isArray(copy.groups))throw Error();
    if(request!==sequence)return;
    const chosen=studentId||copy.groups[0]?.id;
    const groups=chosen?copy.groups.filter(g=>g.id===chosen):[];
    if(chosen&&groups.length!==1||groups.some(g=>p.campusId&&g.campusId!==p.campusId))throw Error();
    const dialog=document.createElement('dialog');
    dialog.className='dash-card school-workspace';
    const title=node('h2',label(p));
    title.id='schoolWorkspaceTitle';
    dialog.setAttribute('aria-labelledby',title.id);
    const close=node('button','Back to '+label(shell.getActiveProfile()));
    close.className='pill';
    close.onclick=()=>dialog.close();
    dialog.append(close,title);
    const message=node('p','');
    message.setAttribute('role','status');
    function picker(name,items,index,choose){
      if(items.length<2)return;
      const field=node('label',name),select=document.createElement('select');
      items.forEach((item,i)=>select.add(new Option(item,String(i),false,i===index)));
      select.onchange=async()=>{
        const next=select.selectedIndex;
        select.selectedIndex=index;
        if(!valid())return dialog.close();
        try{await choose(next);}catch{message.textContent='Connect to refresh access for this selection.';}
      };
      field.append(select);
      dialog.append(field);
    }
    const choices=profiles.filter(candidate=>role(candidate));
    picker('School, campus or role',choices.map(label),choices.findIndex(q=>scope(q)===scope(p)),i=>{
      const next=choices[i];
      if(scope(next)===scope(shell.getActiveProfile()))return dialog.close();
      return open(next,undefined,profiles);
    });
    picker(family(p)?'Child':'Campus',copy.groups.map(g=>g.label),
      copy.groups.findIndex(g=>g.id===chosen),i=>open(p,copy.groups[i].id,profiles));
    dialog.append(message);
    const menu=document.createElement('nav');
    menu.setAttribute('aria-label','Available pages');
    dialog.append(menu);
    if(!groups.length)dialog.append(node('p','No available classes or students.'));
    for(const group of groups){
      dialog.append(node('h3',group.label));
      const pending=node('div','');
      pending.setAttribute('role','status');
      dialog.append(pending);
      dialog.showJobs=jobs=>{
        if(!dialog.open||!valid())return;
        pending.replaceChildren();
        for(const job of jobs.filter(j=>j.scope===copy.scope&&j.group===group.id)){
          const item=job.body.items[0];
          const summary=item.title||item.fromDate||group.attendance?.find(r=>r.id===item.campusCourseSectionId)?.title;
          const line=node('p',[names[item.op],summary,job.review?'Needs review':'Waiting to send'].filter(Boolean).join(' / '));
          if(job.review){
            const discard=node('button','Discard');
            discard.type='button';
            discard.className='pill';
            discard.onclick=()=>{
              if(valid()&&confirm('Discard this unsent request?'))void reconcile({remove:item.requestId}).catch(()=>{message.textContent='Could not discard.';});
            };
            line.append(node('span',' '+(item.message||item.reason||'')+' '),discard);
          }
          pending.append(line);
        }
      };
      for(const row of group.dashboard||[])if(row.id!=='actions')dialog.append(node('p',row.title+': '+row.body));
      const forms=(group.actions||[]).filter(op=>['leave','employeeLeave','ticket'].includes(op));
      for(const [kind,label] of [...forms.map(op=>[op,names[op]]),['homework','Homework'],['attendance','Attendance']]){
        const rows=group[kind];
        if(!rows&&!forms.includes(kind))continue;
        const section=document.createElement('details');
        const action=node('button',rows?label+' ('+rows.length+')':label);
        action.className='pill';
        action.onclick=()=>{
          if(!valid())return dialog.close();
          for(const other of dialog.querySelectorAll('details'))other.open=other===section;
          section.scrollIntoView({block:'nearest'});
        };
        menu.append(action);
        section.append(node('summary',label));
        if(!rows){
          addForm(section,kind,p,group,copy,()=>valid()&&dialog.open,message);
          dialog.append(section);
          continue;
        }
        if(!rows.length)section.append(node('p',kind==='homework'?'No recent assignments.':'No attendance recorded.'));
        if(kind==='attendance'&&rows.some(r=>r.id==='student')&&window.GGDates){
          window.GGDates.savedAttendance(section,rows);
          dialog.append(section);
          continue;
        }
        for(const row of rows){
          const body=node('p',row.body);
          body.style.whiteSpace='pre-line';
          section.append(node('h4',row.title));
          if(kind==='homework')section.append(node('small',row.undated?'No deadline':'Due '+new Date(row.date).toLocaleString()));
          section.append(body);
          if(kind==='attendance'&&copy.day===day()&&group.actions?.includes('register')&&row.members?.length){
            const editor=node('details','');
            editor.append(node('summary','Take attendance'));
            addForm(editor,'register',p,group,copy,()=>valid()&&dialog.open,message,row);
            section.append(editor);
          }
        }
        dialog.append(section);
      }
    }
    const proceed=node('button','Continue online');
    proceed.className='pill';
    proceed.hidden=!navigator.onLine||!shell.continueWorkspace;
    proceed.onclick=async()=>{
      if(!valid()||!dialog.open)return dialog.close();
      proceed.disabled=true;
      try{
        if(!await shell.continueWorkspace(p,family(p)?chosen:''))
          message.textContent='Check your connection and finish syncing pending work before continuing.';
      }finally{proceed.disabled=false;}
    };
    dialog.append(proceed);
    const check=()=>{if(!valid())dialog.close();};
    const events=['storage','gg:unlocked','gg:reads-revoked','gg:ward-changed'];
    const reconnect=async()=>{
      if(!valid()||!dialog.open)return;
      try{
        const refreshed=await fetchSchool(p,()=>valid()&&dialog.open,true);
        if(!dialog.open||!valid())return;
        if(!refreshed&&usable(await sync.read(key(p)),p))throw Error();
        if(!refreshed)return dialog.close();
        const updated=await sync.read(key(p));
        const refreshedGroup=updated?.groups.find(g=>g.id===chosen&&g.campusId===groups[0]?.campusId);
        if(!refreshedGroup||!valid())return dialog.close();
        if(JSON.stringify(refreshedGroup)===JSON.stringify(groups[0])&&
           [...dialog.querySelectorAll('form input,form select')].some(field=>field.value))return;
        if(!dialog.open)return;
        try{await open(p,chosen,profiles);}catch{dialog.close();}
      }catch{
        if(!valid()||!usable(await sync.read(key(p)),p))dialog.close();
        else message.textContent='Showing saved records. Could not refresh this selection.';
      }
    };
    window.addEventListener('online',reconnect);
    const hide=()=>{dialog.replaceChildren();dialog.close();};
    window.addEventListener('pagehide',hide);
    for(const name of events)window.addEventListener(name,check);
    document.addEventListener('visibilitychange',check);
    const timer=setTimeout(()=>dialog.close(),Math.max(1,copy.expires-Date.now()));
    dialog.onclose=()=>{
      clearTimeout(timer);
      window.removeEventListener('online',reconnect);
      window.removeEventListener('pagehide',hide);
      if(displayed===dialog){
        displayed=null;
        if(current()&&dialog.childElementCount)void remember(null);
      }
      for(const name of events)window.removeEventListener(name,check);
      document.removeEventListener('visibilitychange',check);
      dialog.remove();
    };
    displayed?.close();
    displayed?.remove();
    displayed=dialog;
    document.body.append(dialog);
    dialog.showModal();
    wake();
    await remember({scope:copy.scope,chosen,expires:copy.expires});
  }
  async function restoreSelection(profiles){
    const current=guard();
    const previous=await sync.read(selection);
    if(!current())return;
    const selected=profiles.find(p=>scope(p)===previous?.scope);
    if(selected&&!displayed&&previous.expires>Date.now()&&!document.hidden){
      try{await open(selected,previous.chosen,profiles);}catch{if(current())await remember(null);}
    }
  }
  window.GGSchools={prepare,open,restoreSelection,ready:async()=>!(await reconcile()).length};
})();

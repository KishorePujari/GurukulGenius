(function(){
  'use strict';
  const sync=window.GGSync, work=window.GGWork, shell=window.GGShell;
  if(!sync.mobile || !window.GGSession)return;
  const key='teacher-roster';
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  function matches(pack,p){
    return p?.roleCode==='TEACHER' && pack?.profileId===p.profileId &&
      pack.institutionId===p.tenantId && pack.day===today();
  }
  async function refresh(force=false){
    const epoch=localStorage.getItem('gg_read_epoch');
    const owner=sync.identity(),p=shell.getActiveProfile();
    if(!owner || p?.roleCode!=='TEACHER')return;
    if(!shell.canSync('attendance_take'))return sync.write(key,{},0);
    const cached=await sync.read(key);
    if(owner!==sync.identity())return;
    if(!force && matches(cached,p) && Date.now()-cached.syncedAt<3600000)return cached;
    if(!force && (navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType||'')))return cached;
    const response=await fetch(shell.api('/attendance/offline-roster'),{
      cache:'no-store',headers:{Authorization:'Bearer '+shell.getSessionToken()}});
    if(owner!==sync.identity())return;
    if([401,403].includes(response.status))return sync.write(key,{},0);
    if(!response.ok)throw Error('Class lists unavailable');
    const pack=await response.json();
    if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch') || !pack.ok || !matches(pack,p))return;
    const expires=Math.min(Date.now()+work.lifetime,Date.parse(pack.day+'T00:00:00+05:30')+86400000);
    await sync.write(key,{...pack,expires},expires-Date.now());
    return pack;
  }

  function controls(anchor){
    if(!sync.identity() || shell.getActiveProfile()?.roleCode!=='TEACHER' || !shell.canSync('attendance_take'))return;
    const bar=document.createElement('details'), title=document.createElement('summary');
    const update=async force=>{
      try{
        const pack=await refresh(force);
        title.textContent=pack?.classes.length?'Offline classes ready: '+pack.classes.length:'No offline classes available';
      }catch{title.textContent='Unable to refresh offline classes';}
    };
    title.textContent='Preparing offline classes';
    bar.append(title,work.button('Update class lists',()=>update(true)),
      work.button('Open saved classes',()=>location.assign('./attendance_take.html?offline=1')));
    anchor.before(bar);
    void update(false);
  }

  async function enqueue(pack,section,periodNo,marks,valid){
    await work.reconcile();
    const store=await sync.vault(work.attendance),previous={};
    const old=await store.read(previous);
    const prior=old?.item?.payload.registers;
    if(old?.error || old?.conflict || (old?.item && !prior))throw Error('Review pending attendance online first.');
    if(prior?.length>=20)throw Error('Sync pending registers before adding another.');
    if(prior?.some(r=>r.campusCourseSectionId===section.id && r.periodNo===periodNo && r.attendanceDate===pack.day))
      throw Error('Already saved on this device.');
    const entries=section.students.map((s,i)=>({studentId:s.id,status:marks[i].value}));
    if(entries.some(e=>!e.status))throw Error('Mark all students before saving.');
    const register={requestId:crypto.randomUUID(),expectedVersion:'0',campusId:section.campusId,
      campusCourseSectionId:section.id,attendanceDate:pack.day,periodNo,entries};
    const payload={profileId:pack.profileId,institutionId:pack.institutionId,expectedVersion:'0',
      requestId:crypto.randomUUID(),registers:[...(prior||[]),register]};
    if(JSON.stringify(payload).length>750000)throw Error('Sync pending registers before adding another.');
    // Labels stay in the encrypted local review copy, never in the upload.
    const labels=[...(old?.item?.labels||[]),...section.students.map(s=>section.label+' P'+periodNo+' / '+s.roll+' '+s.name)];
    const record={syncedAt:prior?old.syncedAt:Date.now(),item:{payload,labels}};
    if(!valid())throw Error('Reconnect to refresh your class lists.');
    await store.save(record,work.lifetime,old?previous:undefined);
    const status=await work.background(null,record,'queue',true).catch(()=>null);
    return 'Saved on device until '+new Date(record.syncedAt+work.lifetime).toLocaleTimeString()+
      (status==='pending'?'. Background sync scheduled.':'. Reconnect and check Sync Center.');
  }

  function node(tag,text){
    const el=document.createElement(tag);
    if(text)el.textContent=text;
    return el;
  }
  async function openOffline(auth,activate){
    const owner=sync.identity(),p=auth.activeProfile;
    if(!owner || p?.roleCode!=='TEACHER')return false;
    const pack=await sync.read(key);
    const epoch=localStorage.getItem('gg_read_epoch');
    const valid=()=>owner===sync.identity() && epoch===localStorage.getItem('gg_read_epoch') &&
      matches(pack,p) && Date.now()>=pack.syncedAt && Date.now()<pack.syncedAt+work.lifetime;
    if(!valid() || !pack.classes.length)return false;
    const pending=await sync.read(work.attendance);
    if(!valid())return false;
    for(const r of pending?.item?.payload?.registers||[]){
      if(r.attendanceDate===pack.day)pack.classes.find(c=>c.id===r.campusCourseSectionId)?.taken.push(r.periodNo);
    }
    activate();
    const main=node('main'),choose=node('select'),period=node('select'),list=node('div');
    const message=node('p'),schedule=node('div'),search=node('input');
    main.id='savedClasses';
    choose.setAttribute('aria-label','Class and section');
    period.setAttribute('aria-label','Attendance period');
    search.placeholder='Find by name or roll number';
    search.type='search';
    search.setAttribute('aria-label',search.placeholder);
    message.setAttribute('role','status');
    pack.classes.forEach((c,i)=>choose.add(new Option(c.label,i)));
    let marks=[],dirty=false,busy=false,selected=0;
    const section=()=>pack.classes[selected];
    const reconnect=work.button('Return to dashboard',()=>{
      if(!busy && (!dirty || confirm('Leave without saving these marks?')))location.replace('./dashboard.html');
    });
    const all=work.button('Mark unmarked present',()=>{
      marks.forEach(m=>{if(!m.value)m.value='PRESENT';});
      dirty=true;
      search.value='';
      search.oninput();
    });
    const save=work.button('Save attendance',async()=>{
      if(busy || !valid())return;
      busy=true;
      const group=section(),n=Number(period.value);
      choose.disabled=period.disabled=save.disabled=all.disabled=true;
      marks.forEach(m=>m.disabled=true);
      try{
        message.textContent=await enqueue(pack,group,n,marks,valid);
        group.taken.push(n);
        dirty=false;
      }catch(e){message.textContent=e.name==='Error'?e.message:'Could not save. Keep this screen open and retry.';}
      finally{
        busy=false;
        choose.disabled=period.disabled=false;
        lock();
        message.scrollIntoView({block:'nearest'});
      }
    });
    function lock(){
      const c=section(),blocked=c.taken.includes(Number(period.value));
      save.disabled=all.disabled=blocked;
      marks.forEach((m,i)=>m.disabled=blocked||c.students[i].leave);
    }
    function rows(){
      const c=section();
      search.value='';
      list.replaceChildren();
      message.textContent=c.taken.includes(Number(period.value))?'Already recorded. Reconnect to review.':c.students.length+' students';
      marks=c.students.map(s=>{
        const label=node('label',s.roll+' '+s.name),select=node('select');
        for(const [value,text] of Object.entries({'':'Unmarked',PRESENT:'Present',ABSENT:'Absent',LATE:'Late',HALF_DAY:'Half day',LEAVE:'Leave'}))
          select.add(new Option(text,value));
        if(s.leave)select.value='LEAVE';
        select.onchange=()=>{dirty=true;};
        label.append(select);
        list.append(label);
        return select;
      });
      lock();
    }
    function show(){
      const c=section();
      schedule.textContent=c.periods.map(l=>'P'+l.period+' '+l.start+' - '+l.end).join(' / ');
      const numbers=c.daily?[1]:c.periods.length?[...new Set(c.periods.map(l=>l.period))]:Array.from({length:20},(_,i)=>i+1);
      period.replaceChildren(...numbers.map(n=>new Option(c.daily?'Daily attendance':'Period '+n,n)));
      period.dataset.previous=period.value;
      rows();
    }
    search.oninput=()=>section().students.forEach((s,i)=>{
      marks[i].parentNode.hidden=!(s.roll+' '+s.name).toLowerCase().includes(search.value.trim().toLowerCase());
    });
    choose.onchange=()=>{
      if(dirty && !confirm('Discard unsaved marks?')){choose.selectedIndex=selected;return;}
      dirty=false;
      selected=choose.selectedIndex;
      show();
    };
    period.onchange=()=>{
      if(dirty && !confirm('Discard unsaved marks?')){period.value=period.dataset.previous;return;}
      dirty=false;
      period.dataset.previous=period.value;
      rows();
    };
    main.append(node('h2','Offline classes'),node('div',pack.day+' / Updated '+new Date(pack.syncedAt).toLocaleTimeString()),
      reconnect,choose,schedule,period,search,all,message,list,save);
    document.body.replaceChildren(main);
    show();
    function check(){
      if(!valid())main.replaceChildren(node('p','Reconnect to update class lists.'),reconnect);
    }
    setTimeout(check,Math.min(pack.syncedAt+work.lifetime,Date.parse(pack.day+'T00:00:00+05:30')+86400000)-Date.now()+50);
    document.addEventListener('visibilitychange',check);
    window.addEventListener('pageshow',check);
    window.addEventListener('storage',check);
    window.addEventListener('gg:reads-revoked',check);
    window.addEventListener('online',()=>{if(valid())void work.retry().catch(()=>{});});
    return true;
  }
  window.GGRegister={refresh,controls,openOffline};
})();

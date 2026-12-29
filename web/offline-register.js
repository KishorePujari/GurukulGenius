(function(){
  'use strict';
  const clock=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
  function current(groups,time=clock()){
    const active=groups.flatMap(group=>(group.periods||[]).filter(p=>p.start && p.start<=time && time<p.end)
      .map(p=>({group,period:p.period})));
    if(active.length===1)return active[0];
    return groups.length===1?{group:groups[0]}:{};
  }
  function sessions(group,time=clock()){
    const daily=group.daily||group.attendanceMode==='ONCE_DAILY';
    const twice=group.attendanceMode==='TWICE_DAILY';
    const numbers=daily?[1]:twice?[1,2]:group.periods?.length?[...new Set(group.periods.map(x=>x.period))].sort((a,b)=>a-b):
      Array.from({length:group.attendanceMode==='EVERY_PERIOD'?group.requiredPeriodsPerDay||20:20},(_,i)=>i+1);
    const period=daily?1:twice?(time>=(group.afternoonStart||'12:00')?2:1):current([group],time).period||numbers[0];
    return {numbers,period,label:n=>daily?'Daily attendance':twice?(n===1?'Morning':'Afternoon'):['Period '+n,group.periods?.find(p=>p.period===n)?.subject].filter(Boolean).join(' / ')};
  }
  function allowed(policy,status){
    return !status||((!policy?.allowedStatuses?.length||policy.allowedStatuses.includes(status))&&
      (status!=='LEAVE'||policy.allowLeaveMarking!==false));
  }
  function mark(policy,status,arrival,approved){
    if(approved)return 'LEAVE';
    return status==='PRESENT'&&policy?.rules?.lateAfter&&arrival?.slice(0,5)>policy.rules.lateAfter?'LATE':status;
  }
  window.GGAttendanceChoice={current,sessions,allowed,mark,clock};
  const sync=window.GGSync, work=window.GGWork, shell=window.GGShell;
  if(!sync.mobile || !window.GGSession)return;
  const key='teacher-roster';
  const directoryKey='teacher-directory';
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  function owns(pack,p){
    return p?.roleCode==='TEACHER' && pack?.profileId===p.profileId &&
      pack.institutionId===p.tenantId && Array.isArray(pack.classes) &&
      pack.classes.every(c=>c.campusId && (!p.campusId || c.campusId===p.campusId));
  }
  function matches(pack,p){
    return p?.roleCode==='TEACHER' && pack?.profileId===p.profileId &&
      pack.institutionId===p.tenantId && pack.day===today();
  }
  // Never infer today's leave, previous marks or period from yesterday's register.
  async function forToday(p){
    const current=await sync.read(key);
    if(matches(current,p)&&current.expires>Date.now())return current;
    const directory=await sync.read(directoryKey);
    if(!owns(directory,p)||!(directory.expires>Date.now()))return null;
    const day=today(),plans=directory.days?.[day];
    if(!Array.isArray(plans))return directory;
    const classes=directory.classes.flatMap(group=>{
      const plan=plans.find(d=>d.id===group.id);
      if(!plan||day>group.yearEnd)return [];
      const leave=new Set(plan.leave);
      return [{...group,...plan,taken:plan.taken||[],students:group.students.map(s=>({...s,leave:leave.has(s.id)}))}];
    });
    return {...directory,directoryOnly:false,day,classes,
      expires:Math.min(directory.expires,Date.parse(day+'T00:00:00+05:30')+86400000)};
  }
  let running;
  function refresh(force=false,signalled=false){
    const scope=JSON.stringify([sync.identity(),localStorage.getItem('gg_read_epoch')]);
    if(running?.scope===scope)return signalled?running.task.catch(()=>{}).then(()=>{
      if(scope===JSON.stringify([sync.identity(),localStorage.getItem('gg_read_epoch')]))return refresh(false,true);
    }):running.task;
    const task=download(force).finally(()=>{if(running?.task===task)running=null;});
    running={scope,task};
    return task;
  }
  async function download(force){
    const epoch=localStorage.getItem('gg_read_epoch');
    const owner=sync.identity(),p=shell.getActiveProfile();
    if(!owner || p?.roleCode!=='TEACHER')return;
    if(!shell.canSync('attendance_take'))return Promise.all([key,directoryKey].map(k=>sync.write(k,{},0)));
    const store=await sync.vault(key);
    if(!store || owner!==sync.identity())return;
    const cached=await store.read();
    if(owner!==sync.identity())return;
    const signal=shell.marker?.('roster')||'';
    if(!navigator.onLine || (!force && matches(cached,p) && (!signal || cached.signal===signal) &&
      Date.now()-cached.syncedAt<1800000))return cached;
    if(!force && (navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType||'')))return cached;
    const directory=await sync.vault(directoryKey);
    const saved=await directory.read();
    if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch'))return;
    const prior=owns(saved,p)?saved.classes:owns(cached,p)?cached.classes:[];
    const versions=prior.filter(c=>c.revision).slice(0,100).map(({id,revision})=>({id,revision}));
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
    const response=await fetch(shell.api('/attendance/offline-roster'),{
      method:'POST',redirect:'error',cache:'no-store',signal:controller.signal,
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:p.tenantId,profileId:p.profileId,campusId:p.campusId||null,versions,directory:true})
    }).finally(()=>clearTimeout(timer));
    if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch'))return;
    if([401,403].includes(response.status))return Promise.all([store.remove(),directory.remove()]);
    if(!response.ok)throw Error('Class lists unavailable');
    const pack=await response.json();
    if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch') || !pack.ok || !matches(pack,p))return;
    if(!shell.canSync('attendance_take'))return Promise.all([store.remove(),directory.remove()]);
    if(!Array.isArray(pack.classes)){
      const {order,changed}=pack;
      if(!Array.isArray(order)||!Array.isArray(changed)||new Set(order).size!==order.length)throw Error('Invalid roster');
      const byId=new Map(prior.map(c=>[c.id,c]));
      for(const row of changed){
        if(!/^[a-f0-9]{64}$/.test(row.revision))throw Error('Invalid roster revision');
        byId.set(row.id,row);
      }
      pack.classes=order.map(id=>byId.get(id));
      delete pack.order;
      delete pack.changed;
    }
    if(pack.classes.some(c=>!c?.campusId || (p.campusId && c.campusId!==p.campusId) || !Array.isArray(c.students)))
      throw Error('Invalid class list');
    const syncedAt=Date.now();
    if(!pack.classes.length)await directory.remove();
    else if(pack.daily){
      const daily=new Map(pack.daily.map(d=>[d.id,d]));
      const end=Math.min(...pack.classes.map(c=>Date.parse(c.yearEnd+'T00:00:00+05:30')+86400000));
      if(!(end>syncedAt))throw Error('Invalid academic year');
      const classes=pack.classes.map(c=>{
        const settings=daily.get(c.id);
        if(!settings||settings.campusId!==c.campusId||settings.yearId!==c.yearId)throw Error('Class changed');
        const leave=new Set(settings.leave);
        return {...c,...settings,students:c.students.map(s=>({...s,leave:leave.has(s.id)}))};
      });
      const until=Math.min(end,syncedAt+366*86400000);
      const days={...pack.upcoming,[pack.day]:pack.daily};
      await directory.save({institutionId:p.tenantId,profileId:p.profileId,classes:pack.classes,
        days,syncedAt,expires:until,directoryOnly:true},until-syncedAt);
      pack.classes=classes;
      delete pack.daily;
      delete pack.upcoming;
    }
    const expires=Math.min(syncedAt+work.lifetime,Date.parse(pack.day+'T00:00:00+05:30')+86400000);
    await store.save({...pack,syncedAt,expires,signal},expires-syncedAt);
    if(owner===sync.identity()&&epoch===localStorage.getItem('gg_read_epoch')){
      if(typeof window.CustomEvent==='function')
        window.dispatchEvent(new CustomEvent('gg:directory-updated',{detail:pack.classes}));
      void shell.preparePhotos?.(pack.classes).catch(()=>{});
    }
    return pack;
  }

  function controls(){
    if(!sync.identity() || shell.getActiveProfile()?.roleCode!=='TEACHER' || !shell.canSync('attendance_take'))return;
    return refresh(!!sync.nativeRecords).catch(()=>undefined);
  }

  async function enqueue(pack,section,periodNo,marks,valid){
    if(section.closed || !sessions(section).numbers.includes(periodNo))
      throw Error('Attendance is not scheduled for this session.');
    await work.reconcile();
    const store=await sync.vault(work.attendance),previous={};
    const old=await store.read(previous);
    const prior=old?.item?.payload.registers;
    if(old?.error || old?.conflict || (old?.item && !prior))throw Error('Review pending attendance online first.');
    if(prior?.length>=20)throw Error('Sync pending registers before adding another.');
    if(prior?.some(r=>r.campusCourseSectionId===section.id && r.periodNo===periodNo && r.attendanceDate===pack.day))
      throw Error('Already saved on this device.');
    const entries=section.students.map((s,i)=>({studentId:s.id,status:mark(section,marks[i].value,marks[i].inTime,s.leave),
      inTime:marks[i].inTime||undefined,outTime:marks[i].outTime||undefined,remarks:marks[i].remarks||undefined}));
    if(entries.some(e=>e.remarks?.length>500))throw Error('Limit remarks to 500 characters.');
    if(entries.some((e,i)=>!section.students[i].leave&&!allowed(section,e.status)))throw Error('Check the allowed attendance marks.');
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
    await store.save(record,work.lifetime,old?previous:undefined,!old);
    const status=await work.background(null,record,'queue',true).catch(()=>null);
    return status==='pending'?'Saved on this device. Attendance will be sent when connected.':
      'Saved on this device. Reconnect and check Sync Center.';
  }

  function node(tag,text){
    const el=document.createElement(tag);
    if(text)el.textContent=text;
    return el;
  }
  async function openOffline(auth,activate){
    const owner=sync.identity(),p=auth.activeProfile;
    if(!owner || p?.roleCode!=='TEACHER')return false;
    const pack=await forToday(p);
    const epoch=localStorage.getItem('gg_read_epoch');
    const valid=()=>owner===sync.identity() && epoch===localStorage.getItem('gg_read_epoch') &&
      matches(pack,p) && Date.now()>=pack.syncedAt && Date.now()<pack.expires;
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
    let marks=[],dirty=false,busy=false,selected=pack.classes.indexOf(current(pack.classes).group);
    choose.selectedIndex=selected;
    choose.setAttribute('title','Choose your class');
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
      const c=section(),blocked=c.closed||c.taken.includes(Number(period.value));
      save.disabled=all.disabled=blocked;
      marks.forEach((m,i)=>m.disabled=blocked||c.students[i].leave);
    }
    function rows(){
      const c=section();
      search.value='';
      list.replaceChildren();
      message.textContent=c.closed?'No attendance scheduled for this class today.':
        c.taken.includes(Number(period.value))?'Already recorded. Reconnect to review.':c.students.length+' students';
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
      if(!c){
        message.textContent='Choose your class to see students.';
        search.disabled=save.disabled=all.disabled=period.disabled=true;
        return;
      }
      search.disabled=period.disabled=false;
      const options=sessions(c);
      period.replaceChildren(...options.numbers.map(n=>new Option(options.label(n),n)));
      period.value=String(options.period);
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
    setTimeout(check,pack.expires-Date.now()+50);
    document.addEventListener('visibilitychange',check);
    window.addEventListener('pageshow',check);
    window.addEventListener('storage',check);
    window.addEventListener('gg:reads-revoked',check);
    window.addEventListener('online',()=>{if(valid())void work.retry().catch(()=>{});});
    return true;
  }
  window.GGRegister={refresh,controls,openOffline,matches,owns,forToday,enqueue};
})();

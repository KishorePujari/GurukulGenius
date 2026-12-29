(function(){
  'use strict';
  const sync=window.GGSync,shell=window.GGShell;
  if(!sync?.nativeRecords||!window.GGSession)return;
  const ttl=8*3600000;
  const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  const scope=p=>JSON.stringify([p.tenantId,p.profileId,p.campusId||null,p.roleCode]);
  const key=p=>'feed:school:v1:'+scope(p);
  const versions=rows=>(rows||[]).slice(0,100).map(({id,revision})=>({id,revision}));
  function guard(){
    const owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    return ()=>!!owner&&owner===sync.identity()&&epoch===localStorage.getItem('gg_read_epoch');
  }
  function usable(record,p){
    return record?.scope===scope(p)&&record.day===day()&&record.syncedAt<=Date.now()&&
      record.expires<=record.syncedAt+ttl&&Date.now()<record.expires;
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
  async function fetchSchool(p,current){
    const store=await sync.vault(key(p)),meta={};
    const copy=await store.read(meta);
    const old=usable(copy,p)?copy:null;
    if(!current()||old&&Date.now()-old.syncedAt<15*60000)return;
    const known=(old?.groups||[]).slice(0,12).map(g=>({
      id:g.id,homework:versions(g.homework),attendance:versions(g.attendance)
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
        homework:merge(g.homework,prior?.homework),attendance:merge(g.attendance,prior?.attendance)};
    });
    const syncedAt=Date.now(),expires=Math.min(syncedAt+ttl,Date.parse(data.day+'T00:00:00+05:30')+86400000);
    await store.save({groups,scope:scope(p),day:data.day,syncedAt,expires},expires-syncedAt,meta,!copy);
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
    const current=guard(),identity=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    resume=()=>current()?prepare(profiles):undefined;
    if(active?.identity===identity&&active.epoch===epoch)return active.task;
    const task=provision(profiles,current).finally(()=>{if(active?.task===task)active=null;});
    active={identity,epoch,task};
    return task;
  }
  function resumeVisible(){
    if(!document.hidden&&navigator.onLine)resume?.()?.catch(()=>{});
  }
  window.addEventListener('online',resumeVisible);
  document.addEventListener('visibilitychange',resumeVisible);
  async function provision(profiles,current){
    for(const p of profiles){
      if(!current()||!navigator.onLine||document.hidden)return;
      if(!['TEACHER','PARENT','STUDENT'].includes(p.roleCode))continue;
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
  async function open(p,studentId){
    const current=guard(),copy=await sync.read(key(p));
    const valid=()=>current()&&usable(copy,p);
    if(!valid()||document.hidden)throw Error();
    const groups=studentId?copy.groups.filter(g=>g.id===studentId):copy.groups;
    if(studentId&&groups.length!==1)throw Error();
    const dialog=document.createElement('dialog');
    dialog.className='dash-card';
    dialog.style.cssText='width:min(94vw,42rem);max-height:85dvh;overflow:auto;color:inherit';
    const title=node('h2',p.tenantName);
    title.id='schoolWorkspaceTitle';
    dialog.setAttribute('aria-labelledby',title.id);
    const close=node('button','Close');
    close.className='pill';
    close.onclick=()=>dialog.close();
    dialog.append(close,title,node('p',[p.roleName,p.campusName,'Last updated '+new Date(copy.syncedAt).toLocaleString()].filter(Boolean).join(' / ')));
    if(!groups.length)dialog.append(node('p','No available classes or students.'));
    for(const group of groups){
      dialog.append(node('h3',group.label));
      for(const [kind,label] of [['homework','Homework'],['attendance','Attendance']]){
        const rows=group[kind];
        if(!rows)continue;
        const section=document.createElement('details');
        section.append(node('summary',label));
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
        }
        dialog.append(section);
      }
    }
    const check=()=>{if(!valid()||document.hidden)dialog.close();};
    const events=['storage','gg:unlocked','gg:reads-revoked','gg:ward-changed','pagehide'];
    for(const name of events)window.addEventListener(name,check);
    document.addEventListener('visibilitychange',check);
    const timer=setTimeout(()=>dialog.close(),Math.max(1,copy.expires-Date.now()));
    dialog.onclose=()=>{
      clearTimeout(timer);
      for(const name of events)window.removeEventListener(name,check);
      document.removeEventListener('visibilitychange',check);
      dialog.remove();
    };
    document.body.append(dialog);
    dialog.showModal();
  }
  async function showChooser(profiles){
    const host=document.getElementById('roleHome');
    if(!host||document.getElementById('schoolChooser'))return;
    const current=guard();
    const bar=node('div','');
    bar.id='schoolChooser';
    bar.className='rh-actions';
    for(const p of profiles){
      if(!usable(await sync.read(key(p)),p)||!current())continue;
      const button=node('button',[p.tenantName,p.roleName,p.campusName].filter(Boolean).join(' / '));
      button.className='pill';
      button.onclick=()=>open(p).catch(()=>{button.textContent='Go online to update this school.';});
      bar.append(button);
    }
    if(bar.childElementCount&&current()){
      bar.prepend(node('strong','Saved school records'));
      host.before(bar);
    }
  }
  window.GGSchools={prepare,open,showChooser};
})();

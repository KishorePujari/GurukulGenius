(function(){
  'use strict';
  const sync=window.GGSync, shell=window.GGShell;
  if(!sync?.mobile || !window.GGSession)return;
  const feeds={homework:{page:'homework_parent',name:'Homework',limit:20,minutes:15},
    notices:{page:'notice_board',name:'Notice Board',limit:15,minutes:45}};
  const lifetime=8*3600000;
  const key=name=>'feed:'+name;
  const family=p=>['PARENT','STUDENT'].includes(p.roleCode);
  const wardId=p=>family(p)?localStorage.getItem('gg_active_ward_'+p.tenantId+'_'+p.profileId)||'':'';
  const eligible=(p,name)=>!p.roleCode.startsWith('COMPANY_') && shell.canSync(feeds[name].page) &&
    (name!=='homework' || (family(p) && wardId(p) && shell.getActiveWard()?.studentId===wardId(p)));
  const valid=row=>!row.until || Date.parse(row.until)>Date.now();
  function merge(name,previous,change){
    const limit=feeds[name].limit;
    if(!Array.isArray(change.order)||!Array.isArray(change.changed)||change.order.length>limit||
       change.changed.length>limit || new Set(change.order).size!==change.order.length)throw Error('Invalid manifest');
    const map=new Map((previous?.rows||[]).map(row=>[row.id,row]));
    for(const row of change.changed){
      if(typeof row.title!=='string'||typeof row.body!=='string'||row.title.length>400||row.body.length>8000||
         !/^[a-f0-9]{64}$/.test(row.revision)||!Number.isFinite(Date.parse(row.date)))throw Error('Invalid record');
      map.set(row.id,{id:row.id,title:row.title,body:row.body,revision:row.revision,date:row.date,until:row.until});
    }
    return change.order.map(id=>{
      if(!map.has(id))throw Error('Incomplete offline data');
      return map.get(id);
    }).filter(valid);
  }

  let running,started=false,reader=false;
  async function download(owner,force){
    const p=shell.getActiveProfile();
    if(!p || !owner || reader)return;
    const input={institutionId:p.tenantId,profileId:p.profileId,role:p.roleCode,campusId:p.campusId||null};
    const requested=[];
    await sync.prune();
    for(const [name,policy] of Object.entries(feeds)){
      if(owner!==sync.identity())return;
      const store=await sync.vault(key(name));
      if(!store || owner!==sync.identity())return;
      const previous=await store.read();
      if(owner!==sync.identity())return;
      if(!eligible(p,name)){
        if(previous)await store.remove();
        continue;
      }
      const age=Date.now()-previous?.syncedAt;
      const slow=navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType||'');
      if(!navigator.onLine || (!force && (slow || (age>=0 && age<policy.minutes*60000))))continue;
      if(name==='homework')input.ward=wardId(p);
      input[name]=(previous?.rows||[]).map(({id,revision})=>({id,revision}));
      requested.push({name,store,previous});
    }
    if(!requested.length || owner!==sync.identity())return;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
    try{
      const res=await fetch(shell.api('/sync-telemetry/download'),{method:'POST',cache:'no-store',redirect:'error',
        headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
        signal:controller.signal,body:JSON.stringify(input)});
      if(owner!==sync.identity())return;
      if([401,403].includes(res.status)){
        await Promise.all(Object.keys(feeds).map(async name=>{
          if(owner===sync.identity())await (await sync.vault(key(name)))?.remove();
        }));
        throw Error('Access unavailable');
      }
      if(!res.ok)throw Error('Unable to update');
      const out=await res.json();
      if(out.ok!==true || !out.feeds)throw Error('Invalid download');
      for(const {name,store,previous} of requested){
        if(owner!==sync.identity())return;
        if(!out.feeds[name] || !eligible(p,name)){await store.remove();continue;}
        const rows=merge(name,previous,out.feeds[name]);
        const syncedAt=Date.now();
        await store.save({rows,syncedAt,expires:syncedAt+lifetime},lifetime);
      }
      await sync.prune();
    }finally{clearTimeout(timer);}
  }
  function refresh(force=false){
    const owner=sync.identity();
    if(!owner)return Promise.resolve();
    if(running?.owner===owner)return force?running.task.then(()=>refresh(true)):running.task;
    const task=download(owner,force).finally(()=>{if(running?.task===task)running=null;});
    running={owner,task};
    return task;
  }
  function start(){
    const auto=()=>{if(!document.hidden)void refresh().catch(()=>{});};
    if(!started){
      started=true;
      window.addEventListener('online',auto);
      window.addEventListener('gg:ward-changed',auto);
      document.addEventListener('visibilitychange',auto);
    }
    auto();
  }
  function node(tag,text){
    const el=document.createElement(tag);
    el.textContent=text;
    return el;
  }
  async function open(auth,activate){
    const owner=sync.identity();
    const epoch=localStorage.getItem('gg_read_epoch');
    if(!owner || !auth?.token || auth.isDemo || auth.requiresPasswordChange)return false;
    const main=node('main','');
    main.id='savedClasses';
    const back=window.GGWork.button('Reconnect',()=>location.replace('./dashboard.html'));
    const content=node('section','');
    const menu=node('nav','');
    menu.setAttribute('aria-label','Offline menu');
    main.append(node('h2','Saved on this device'),node('p','Offline. Queued changes need a connection to sync.'),menu,back,content);
    const shortcut=(title,target)=>menu.append(window.GGWork.button(title,()=>{
      if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch') || Date.now()>=expiry)return;
      if(target.tagName==='DETAILS')target.open=true;
      target.scrollIntoView({block:'start'});
      target.tabIndex=-1;
      target.focus({preventScroll:true});
    }));
    let expiry=await window.GGFlows?.render(content,shortcut)??Infinity;
    for(const [name,policy] of Object.entries(feeds)){
      const copy=await sync.read(key(name));
      if(!copy || copy.expires<=Date.now() || copy.syncedAt>Date.now())continue;
      const records=copy.rows.filter(valid);
      if(!records.length)continue;
      expiry=Math.min(expiry,copy.expires);
      const heading=node('h3',policy.name);
      shortcut(policy.name,heading);
      content.append(heading,node('p','Updated '+new Date(copy.syncedAt).toLocaleString()));
      for(const row of records){
        if(row.until)expiry=Math.min(expiry,Date.parse(row.until));
        const card=node('details','');
        card.className='dash-card';
        card.append(node('summary',row.title),node('p',(name==='homework'?'Due ':'Posted ')+new Date(row.date).toLocaleString()),
          node('p',row.body));
        content.append(card);
      }
    }
    const roster=auth.activeProfile?.roleCode==='TEACHER' && await sync.read('teacher-roster');
    if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch'))return false;
    if(!content.childElementCount){
      if(!window.GGRegister)return false;
      if(await window.GGRegister.openOffline(auth,activate))return true;
      if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch'))return false;
      menu.remove();
      content.append(node('p','No current offline copies for this profile. Reconnect, open a supported page and select your class or week. Wait for "saved offline until" before disconnecting.'));
    }
    if(roster?.classes?.length && window.GGRegister)menu.append(window.GGWork.button('Take attendance',async()=>{
      if(owner===sync.identity() && await window.GGRegister.openOffline(auth,activate))main.remove();
    }));
    reader=true;
    activate();
    document.body.replaceChildren(main);
    const check=()=>{
      if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch') || Date.now()>=expiry)
        main.replaceChildren(node('p','Reconnect to update saved items.'),back);
    };
    if(Number.isFinite(expiry))setTimeout(check,Math.max(1,expiry-Date.now()+50));
    for(const event of ['gg:unlocked','storage','pageshow','gg:reads-revoked','gg:ward-changed'])window.addEventListener(event,check);
    document.addEventListener('visibilitychange',check);
    check();
    return true;
  }
  window.GGData={start,refresh,open,feeds,eligible};
})();

(function(){
  'use strict';
  const sync=window.GGSync, shell=window.GGShell;
  if(!sync?.mobile || !window.GGSession)return;
  const feeds={homework:{page:'homework_parent',name:'Homework',limit:1000,minutes:15},
    attendance:{page:'attendance_parent',name:'Student and attendance',limit:402,minutes:15},
    calendar:{page:'academic_calendar',name:'Holidays and events',limit:1000,minutes:60},
    circulars:{page:'circulars_feed',name:'Circulars',limit:300,minutes:15},
    leaves:{page:'leaves_root',name:'Leaves',limit:501,minutes:15},
    workspace:{page:'dashboard',name:'My work',limit:32,minutes:30},
    timetable:{page:'timetable',name:'Timetable and subjects',limit:402,minutes:30},
    notices:{page:'notice_board',name:'Notice Board',limit:300,minutes:45}};
  const lifetime=8*3600000;
  const key=name=>'feed:'+name;
  const family=p=>['PARENT','STUDENT'].includes(p.roleCode);
  const wardId=p=>family(p)?localStorage.getItem('gg_active_ward_'+p.tenantId+'_'+p.profileId)||'':'';
  const eligible=(p,name)=>!!p && (name==='workspace'||!p.roleCode.startsWith('COMPANY_')) && shell.canSync(feeds[name].page) &&
    (name==='notices' || (!family(p)&&['calendar','workspace','circulars'].includes(name)) ||
      (p.roleCode==='TEACHER' && (name==='timetable'||(sync.nativeRecords&&name==='homework'))) ||
      (family(p) && wardId(p) && shell.getActiveWard()?.studentId===wardId(p)));
  const valid=row=>!row.until || Date.parse(row.until)>Date.now();
  const chunkKey=(revision,n)=>'feed:media:'+revision+':'+n;
  const mediaType=url=>typeof url==='string'&&url.length<=11200000&&
    /^data:(image\/(?:png|jpeg)|application\/pdf|audio\/mpeg|video\/mp4);base64,/.exec(url)?.[1];
  async function provision(rows,changed,current,syncedAt){
    if(!sync.nativeRecords)return;
    const filesById=new Map(changed.map(r=>[r.id,r.media]));
    for(const row of rows){
      const media=filesById.get(row.id);
      const urls=Array.isArray(media)?media:[media];
      if(!urls.length||urls.length>8||!urls.every(mediaType)||urls.reduce((n,url)=>n+url.length,0)>11200000)continue;
      const span=512000,files=[];
      const expires=Math.min(syncedAt+lifetime,row.until?Date.parse(row.until):Infinity);
      for(const [index,url] of urls.entries()){
        const revision=row.revision+':'+index,parts=Math.ceil(url.length/span);
        for(let i=0;i<parts;i++){
          if(!current())return;
          const store=await sync.vault(chunkKey(revision,i));
          if(!store||!current())return;
          await store.save({syncedAt,data:url.slice(i*span,(i+1)*span)},expires-syncedAt);
        }
        files.push({revision,parts,expires});
      }
      row.file=files.length===1?files[0]:{files,expires};
    }
  }

  function attachment(host,row,ready=()=>{},label='Open saved attachment'){
    if(!row.file||!sync.nativeRecords)return;
    if(row.file.files){
      const seen=new Set(),files=row.file.files;
      files.forEach((file,index)=>attachment(host,{...row,file},()=>{
        seen.add(index);
        if(seen.size===files.length)ready();
      },'Open attachment '+(index+1)+' of '+files.length));
      return;
    }
    const saved=shell.savedScreen();
    const current=()=>host.isConnected&&saved?.valid()&&valid(row)&&Date.now()<row.file.expires;
    const open=node('button',label);
    open.type='button';open.className='pill';host.append(open);
    open.onclick=async()=>{
      if(open.disabled)return;
      open.disabled=true;
      const view=node('div','Opening attachment...');
      open.replaceWith(view);
      let task;
      const fail=()=>{
        const player=view.querySelector('audio,video');
        if(player){player.pause();player.removeAttribute('src');player.load();}
        if(task){void task.destroy().catch(()=>{});task=null;}
        view.replaceChildren(node('p','Reconnect to review this attachment.'));
      };
      const expiry=setTimeout(fail,Math.max(0,row.file.expires-Date.now()));
      const observer=new MutationObserver(()=>{
        if(view.isConnected)return;
        observer.disconnect();clearTimeout(expiry);fail();
      });
      observer.observe(document.body,{childList:true,subtree:true});
      try{
        if(!current()||!Number.isInteger(row.file.parts)||row.file.parts<1||row.file.parts>22)return fail();
        let url='';
        for(let i=0;i<row.file.parts;i++){
          const chunk=await sync.read(chunkKey(row.file.revision,i));
          if(!current()||!chunk?.data)return fail();
          url+=chunk.data;
        }
        const type=mediaType(url);
        if(!type)return fail();
        if(type==='application/pdf'){
          if(!window.GGPdf&&!window.GGBundledScreen){
            await new Promise((resolve,reject)=>{
              const script=document.createElement('script');
              script.onload=resolve;script.onerror=reject;
              script.src=window.GGAsset?.('./offline-pdf.js')||'./offline-pdf.js';document.head.append(script);
            });
          }
          if(!window.GGPdf||!current())return fail();
          const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
          task=window.GGPdf.getDocument({data:bytes,isEvalSupported:false,useWasm:false,
            disableFontFace:true,useSystemFonts:true,maxImageSize:8000000,stopAtErrors:true});
          task.onPassword=fail;
          const pdf=await task.promise;
          if(!current())return fail();
          const canvas=node('canvas'),prev=node('button','Previous'),next=node('button','Next'),label=node('span');
          prev.type=next.type='button';
          canvas.style.maxWidth='100%';
          let page=1;
          async function draw(n){
            prev.disabled=next.disabled=true;
            try{
              const sheet=await pdf.getPage(n);
              if(!current())return fail();
              const size=sheet.getViewport({scale:1});
              const viewport=sheet.getViewport({scale:Math.min(2,1600/Math.max(size.width,size.height))});
              canvas.width=viewport.width;canvas.height=viewport.height;
              await sheet.render({canvas,viewport,annotationMode:0}).promise;
              if(!current())return fail();
              sheet.cleanup();page=n;label.textContent=' Page '+n+' of '+pdf.numPages+' ';
              prev.disabled=n===1;next.disabled=n===pdf.numPages;
              if(n===pdf.numPages)ready();
            }catch{fail();}
          }
          prev.onclick=()=>draw(page-1);next.onclick=()=>draw(page+1);
          view.replaceChildren(canvas,node('br'),prev,label,next);
          await draw(1);
        }else{
          const image=type.startsWith('image/');
          const media=node(image?'img':type.split('/')[0]);
          media.style.maxWidth='100%';
          if(image){media.alt='Saved attachment';media.onload=()=>current()&&ready();}
          else{media.controls=true;media.playsInline=true;media.onloadeddata=()=>current()&&ready();}
          media.onerror=fail;view.replaceChildren(media);media.src=url;
        }
      }catch{fail();}
    };
  }
  function merge(name,previous,change){
    const limit=feeds[name].limit;
    if(!Array.isArray(change.order)||!Array.isArray(change.changed)||change.order.length>limit||
       change.changed.length>limit || new Set(change.order).size!==change.order.length)throw Error('Invalid manifest');
    const ids=new Set(change.order),received=new Set();
    const map=new Map((previous?.rows||[]).map(row=>[row.id,row]));
    for(const row of change.changed){
      if(!ids.has(row.id)||received.has(row.id))throw Error('Invalid change set');
      received.add(row.id);
      if(typeof row.title!=='string'||typeof row.body!=='string'||row.title.length>400||row.body.length>(name==='notices'?10000:8000)||
         !/^[a-f0-9]{64}$/.test(row.revision)||!Number.isFinite(Date.parse(row.date)))throw Error('Invalid record');
      const extra=name==='notices'?{noticeVersion:row.noticeVersion,pinned:row.pinned===true,requiresAcknowledgement:row.requiresAcknowledgement,
        priorityLevel:row.priorityLevel,campusId:row.campusId,readAt:row.readAt,acknowledgedAt:row.acknowledgedAt,
        hasAttachments:row.hasAttachments}:{};
      if(name==='circulars')for(const key of ['revision_number','deadline','mode','ack','category','options','done'])extra[key]=row[key];
      if(name==='homework'){
        extra.undated=row.undated===true;extra.mode=row.mode;
        for(const k of ['workRevision','workCampus','allowRetry','completion','lastAttempt'])extra[k]=row[k];
      }
      if(['notices','homework'].includes(name)){
        extra.hasAttachments=!!row.hasAttachments;
        const old=map.get(row.id);
        if(sync.nativeRecords&&/^[a-f0-9]{64}$/.test(row.imageRevision)){
          extra.imageRevision=row.imageRevision;
          if(row.mediaDeferred)extra.retryMediaAfter=Date.now()+3600000;
          if(old?.imageRevision===row.imageRevision&&old.file?.expires>Date.now()+60000)extra.file=old.file;
        }
        if(sync.nativeRecords&&typeof row.image==='string'&&row.image.length<175000&&
          /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(row.image))extra.image=row.image;
      }
      if(name==='attendance'&&row.id==='student')extra.rangeStart=row.rangeStart;
      if(name==='calendar')extra.through=row.through;
      if(name==='leaves'&&row.id==='student')extra.campusId=row.campusId;
      map.set(row.id,{id:row.id,title:row.title,body:row.body,revision:row.revision,date:row.date,until:row.until,...extra});
    }
    return change.order.map(id=>{
      if(!map.has(id))throw Error('Incomplete offline data');
      return map.get(id);
    }).filter(valid);
  }

  let running,started=false,reader=false;
  async function download(owner,force,only,target){
    const p=shell.getActiveProfile();
    if(!p || !owner || reader)return;
    const epoch=localStorage.getItem('gg_read_epoch');
    const current=()=>owner===sync.identity() && epoch===localStorage.getItem('gg_read_epoch');
    const input={institutionId:p.tenantId,profileId:p.profileId,role:p.roleCode,campusId:p.campusId||null};
    if(sync.nativeRecords&&!p.roleCode.startsWith('COMPANY_'))input.academic=true;
    const requested=[];
    await sync.prune();
    for(const [name,policy] of Object.entries(feeds)){
      if(only && !only.includes(name))continue;
      if(!current())return;
      const store=await sync.vault(key(name));
      if(!store || owner!==sync.identity())return;
      const previous=await store.read();
      if(!current())return;
      if(!eligible(p,name)){
        if(previous)await store.remove();
        if(name==='timetable' && current() && !shell.canSync('timetable'))
          await (await sync.vault('feed:work:timetable'))?.remove();
        continue;
      }
      const age=Date.now()-previous?.syncedAt;
      const slow=navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType||'');
      const signal=shell.marker?.(name)||'';
      const dirty=signal && signal!==previous?.signal;
      const minutes=shell.pushReady?.() && ['homework','timetable'].includes(name)?60:policy.minutes;
      if(!navigator.onLine || (!force && (slow || (!dirty && (only || (age>=0 && age<minutes*60000))))))continue;
      if(family(p) && wardId(p))input.ward=wardId(p);
      input[name]=[];
      // Only re-request a bounded set of missing attachments per refresh.
      let mediaSlots=4;
      for(const row of previous?.rows||[]){
        if(target===row.id)continue;
        const retryMedia=sync.nativeRecords&&!navigator.connection?.saveData&&
          !(row.retryMediaAfter>Date.now())&&mediaSlots>0;
        if(row.file?.expires<=Date.now()+60000&&retryMedia){mediaSlots--;continue;}
        if(force&&row.hasAttachments&&retryMedia){
          if(!row.file&&!row.image){mediaSlots--;continue;}
          if(row.file){
            let missing=false;
            for(const file of row.file.files||[row.file])for(let i=0;i<file.parts;i++){
              if(!current())return;
              if(!await sync.read(chunkKey(file.revision,i))){missing=true;break;}
            }
            if(missing){mediaSlots--;continue;}
          }
        }
        if(retryMedia&&row.imageRevision&&!row.file){mediaSlots--;continue;}
        input[name].push({id:row.id,revision:row.revision,
          ...(['notices','homework'].includes(name)&&row.file&&row.imageRevision?{savedMedia:row.imageRevision}:{})});
      }
      requested.push({name,store,previous,signal});
    }
    if(!requested.length || !current())return;
    if(sync.nativeRecords&&(input.homework||input.notices)&&!navigator.connection?.saveData)input.images=input.media=input.multiple=true;
    if(target){input.mediaTarget=target;input.images=input.media=input.multiple=true;}
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),target?60000:15000);
    try{
      const res=await fetch(shell.api('/sync-telemetry/download'),{method:'POST',cache:'no-store',redirect:'error',
        headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
        signal:controller.signal,body:JSON.stringify(input)});
      if(!current())return;
      if([401,403].includes(res.status)){
        const summaries=Object.values(shell.savedRoutes||{}).filter(r=>/^feed:(view|private):/.test(r)).map(r=>r.slice(5));
        await Promise.all([...Object.keys(feeds),'work:timetable',...summaries].map(async name=>{
          if(current())await (await sync.vault(key(name)))?.remove();
        }));
        throw Error('Access unavailable');
      }
      if(!res.ok)throw Error('Unable to update');
      const out=await res.json();
      if(out.ok!==true || !out.feeds)throw Error('Invalid download');
      for(const {name,store,previous,signal} of requested){
        if(!current())return;
        if(name==='timetable' && out.feeds[name] && Array.isArray(out.feeds[name].order)){
          const manual=await sync.vault('feed:work:timetable');
          const saved=await manual?.read();
          const dates=out.feeds[name].order;
          if(saved && (!dates.length || saved.rows.some(r=>dates.includes(r.label))))await manual.remove();
        }
        if(!out.feeds[name] || !eligible(p,name)){await store.remove();continue;}
        const rows=merge(name,previous,out.feeds[name]);
        const syncedAt=Date.now();
        const expires=syncedAt+(name==='workspace'?3600000:sync.academicLifetime?.(p,syncedAt)??lifetime);
        if(name==='notices'||name==='homework'){
          await provision(rows,out.feeds[name].changed,current,syncedAt).catch(()=>{});
          const keep=new Set(rows.flatMap(r=>r.file?.files||[r.file]).map(f=>f?.revision));
          for(const old of previous?.rows||[])for(const file of old.file?.files||[old.file]){
            if(!file||keep.has(file.revision))continue;
            for(let i=0;i<file.parts&&i<22;i++){
              if(!current())return;
              await (await sync.vault(chunkKey(file.revision,i)))?.remove();
            }
          }
        }
        if(!current())return;
        await store.save({rows,syncedAt,expires,signal},expires-syncedAt);
      }
      await sync.prune();
    }finally{clearTimeout(timer);}
  }
  function refresh(force=false,only=null,target){
    const owner=sync.identity();
    if(!owner)return Promise.resolve();
    if(running?.owner===owner){
      if(!force && !only && !running.only)return running.task;
      return running.task.catch(()=>{}).then(()=>owner===sync.identity()?refresh(force,only,target):undefined);
    }
    const task=download(owner,force,only,target).finally(()=>{if(running?.task===task)running=null;});
    running={owner,task,only};
    return task;
  }
  function start(){
    const auto=(event)=>{
      if(document.hidden || reader)return;
      const checkRoster=event?.type==='gg:unlocked'||event?.type==='online'||
        (!event&&location.pathname.endsWith('/dashboard.html'));
      void refresh(checkRoster).catch(()=>{});
      void window.GGRegister?.refresh(checkRoster).catch(()=>{});
    };
    if(!started){
      started=true;
      window.addEventListener('online',auto);
      window.addEventListener('gg:ward-changed',auto);
      window.addEventListener('gg:unlocked',auto);
      document.addEventListener('visibilitychange',auto);
      setInterval(auto,15*60000);
    }
    auto();
  }
  function node(tag,text){
    const el=document.createElement(tag);
    el.textContent=text;
    return el;
  }
  async function open(auth,activate,host){
    const owner=sync.identity();
    const epoch=localStorage.getItem('gg_read_epoch');
    if(!owner || !auth?.token || auth.isDemo || auth.requiresPasswordChange)return false;
    const main=node('main','');
    main.id='savedClasses';
    const back=window.GGWork.button('Reconnect',()=>location.replace('./dashboard.html'));
    const content=node('section','');
    const menu=node('nav','');
    menu.setAttribute('aria-label',host?'Quick actions':'Offline menu');
    main.className='dash-main';
    main.append(node('h2','Dashboard'));
    if(host)main.append(menu,content);
    else main.append(node('p','Offline. Queued changes need a connection to sync.'),menu,back,content);
    const path=(window.GGPreparedRoute||location.pathname.split('/').pop()).replace(/\.html$/,'');
    const route=Object.values(window.GGFlows?.routes||{}).includes(path)?path:null;
    const linked=new Set();
    const link=(title,page)=>{
      if(host && !shell.canSync(page==='academic_planning'?'planning':page))return;
      if(linked.has(page))return;
      linked.add(page);
      menu.append(window.GGWork.button(title,()=>location.assign('./'+page+'.html')));
    };
    const shortcut=(title,target)=>menu.append(window.GGWork.button(title,()=>{
      if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch') || Date.now()>=expiry)return;
      if(target.tagName==='DETAILS')target.open=true;
      target.scrollIntoView({block:'start'});
      target.tabIndex=-1;
      target.focus({preventScroll:true});
    }));
    let expiry=await window.GGFlows?.render(content,route?null:shortcut,route,shell.savedScreen?link:null)??Infinity;
    if(route){
      main.querySelector('h2').textContent=({marks_entry:'Draft marks',academic_planning:'Lesson planning',
        transport:'Bus boarding',hostel:'Hostel attendance',manage_library:'Library',school_store:'Kit distribution',facilities:'Facilities',
        fixed_assets:'Physical verification',support:'Support tickets',governance:'Campus compliance',accreditation:'Accreditation'})[route];
      link('Dashboard','dashboard');
      if(!content.childElementCount)content.append(node('p','No saved selection. Open this page online to prepare it for offline use.'));
    }
    let linkedWeek=false;
    for(const [name,policy] of Object.entries(route?{}:feeds)){
      if(host&&!shell.canSync(policy.page))continue;
      const copy=await sync.read(key(name));
      if(!copy || copy.expires<=Date.now() || copy.syncedAt>Date.now())continue;
      const records=copy.rows.filter(valid);
      if(!records.length)continue;
      expiry=Math.min(expiry,copy.expires);
      if(window.GGShell?.savedScreen && ['timetable','homework','notices','attendance','calendar','circulars'].includes(name)){
        if(name==='timetable')linkedWeek=true;
        link(policy.name,policy.page);
        continue;
      }
      const heading=node('h3',policy.name);
      shortcut(policy.name,heading);
      content.append(heading,node('p','Updated '+new Date(copy.syncedAt).toLocaleString()));
      for(const row of records){
        if(row.until)expiry=Math.min(expiry,Date.parse(row.until));
        const card=node('details','');
        card.className='dash-card';
        if(['workspace','calendar','attendance','leaves','circulars'].includes(name)){
          const text=node('p',row.body);
          text.style.whiteSpace='pre-line';
          card.append(node('summary',row.title),text);
          if(name==='workspace'||row.id==='student')card.open=true;
          content.append(card);
          continue;
        }
        if(name==='timetable'){
          const text=node('p',row.body);
          text.style.whiteSpace='pre-line';
          card.append(node('summary',row.title),text);
          content.append(card);
          continue;
        }
        card.append(node('summary',row.title),node('p',(name==='homework'&&!row.undated?'Due ':'Posted ')+new Date(row.date).toLocaleString()),
          node('p',row.body));
        content.append(card);
      }
    }
    if(!route && window.GGShell?.savedScreen && !linkedWeek && ['TEACHER','PARENT','STUDENT'].includes(auth.activeProfile?.roleCode)){
      const week=await sync.read('feed:work:timetable');
      if(week?.rows?.length && week.expires>Date.now()){
        link('Timetable','timetable');
        expiry=Math.min(expiry,week.expires);
      }
    }
    const roster=!route&&auth.activeProfile?.roleCode==='TEACHER' && (!host||shell.canSync('attendance_take')) &&
      await (window.GGRegister?.forToday?.(auth.activeProfile)??sync.read('teacher-roster'));
    if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch'))return false;
    if(roster?.classes?.length && roster.expires>Date.now() && window.GGRegister?.matches(roster,auth.activeProfile)){
      expiry=Math.min(expiry,roster.expires);
      const directory=node('details',''),query=node('input',''),list=node('ul','');
      directory.className='dash-card';
      query.type='search';
      query.placeholder='Name, roll or class';
      query.setAttribute('aria-label','Search assigned students');
      const matches=node('p','');
      matches.setAttribute('role','status');
      const search=()=>{
        if(!directory.isConnected||owner!==sync.identity()||Date.now()>=expiry ||
          epoch!==localStorage.getItem('gg_read_epoch'))return;
        const term=query.value.trim().toLowerCase();
        list.replaceChildren();
        let count=0;
        for(const section of roster.classes)for(const student of section.students){
          const label=[student.name,student.roll,section.label].filter(Boolean).join(' · ');
          if(!label.toLowerCase().includes(term))continue;
          if(++count<=40)list.append(node('li',label));
        }
        matches.textContent=count>40?'Showing 40 of '+count+'. Narrow your search.':count+' matches';
      };
      query.addEventListener('input',search);
      directory.addEventListener('toggle',search);
      directory.append(node('summary','My students'),query,matches,list);
      content.append(directory);
      shortcut('My students',directory);
    }
    if(!route && window.GGShell?.savedScreen && auth.activeProfile?.roleCode==='TEACHER'){
      const editor=await sync.read('feed:homework-editor');
      if(editor?.expires>Date.now()){link('Add Homework','manage_homework');expiry=Math.min(expiry,editor.expires);}
      if(roster?.classes?.length){link('Take attendance','attendance_take');expiry=Math.min(expiry,roster.expires);}
    }
    if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch'))return false;
    if(!content.childElementCount && !menu.childElementCount){
      if(host)return false;
      if(!window.GGRegister)return false;
      if(await window.GGRegister.openOffline(auth,activate))return true;
      if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch'))return false;
      menu.remove();
      content.append(node('p','No current offline copies for this profile. Reconnect, open a supported page and select your class or week. Wait for "saved offline until" before disconnecting.'));
    }
    if(!window.GGShell?.savedScreen && roster?.classes?.length && window.GGRegister)menu.append(window.GGWork.button('Take attendance',async()=>{
      if(owner===sync.identity() && await window.GGRegister.openOffline(auth,activate))main.remove();
    }));
    reader=true;
    activate();
    if(host){
      main.className='dash-card';
      host.replaceChildren(main);
    }else document.body.replaceChildren(main);
    const check=()=>{
      if(owner!==sync.identity() || epoch!==localStorage.getItem('gg_read_epoch') || Date.now()>=expiry)
        main.replaceChildren(node('p','Reconnect to update saved items.'),back);
    };
    if(Number.isFinite(expiry))setTimeout(check,Math.max(1,Math.min(2147483647,expiry-Date.now()+50)));
    for(const event of ['gg:unlocked','storage','pageshow','gg:reads-revoked','gg:ward-changed'])window.addEventListener(event,check);
    document.addEventListener('visibilitychange',check);
    check();
    return true;
  }
  function saveFiles(host,name,id){
    const owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    if(!sync.nativeRecords||!owner||!host||shell.savedScreen?.()||!eligible(shell.getActiveProfile(),name))return;
    const button=node('button','Save attachments offline (up to 8 MB)');
    button.type='button';button.className='pill';
    const current=()=>owner===sync.identity()&&epoch===localStorage.getItem('gg_read_epoch')&&button.isConnected;
    button.onclick=async()=>{
      if(!current())return;
      button.disabled=true;
      try{
        if(!navigator.onLine)throw Error();
        await refresh(true,[name],id);
        if(!current())return;
        const row=(await sync.read(key(name)))?.rows.find(r=>r.id===id);
        if(!row?.file||row.file.expires<=Date.now())throw Error();
        for(const file of row.file.files||[row.file])for(let i=0;i<file.parts;i++)
          if(!current()||!await sync.read(chunkKey(file.revision,i)))throw Error();
        if(current())button.textContent='Attachments saved';
      }catch{
        if(current()){button.disabled=false;button.textContent='Not saved. Check connection and file size, then retry.';}
      }
    };
    host.append(button);
  }
  window.GGData={start,refresh,open,feeds,eligible,attachment,saveFiles};
})();

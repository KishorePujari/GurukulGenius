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
  const familyPages={fees_collections:'fees',library:'library',exams_dashboard:'exams'};
  for(const [page,name] of Object.entries(familyPages))
    feeds[name]={page,name,limit:100,minutes:30,family:true};
  const lifetime=8*3600000;
  const key=name=>'feed:'+(feeds[name]?.family?'view:':'')+name;
  const family=p=>['PARENT','STUDENT'].includes(p.roleCode);
  const wardId=p=>family(p)?localStorage.getItem('gg_active_ward_'+p.tenantId+'_'+p.profileId)||'':'';
  const eligible=(p,name)=>!!p && (!feeds[name].family||sync.nativeRecords&&family(p)) && (name==='workspace'||!p.roleCode.startsWith('COMPANY_')) && shell.canSync(feeds[name].page) &&
    (name==='notices' || (!family(p)&&['calendar','workspace','circulars'].includes(name)) ||
      (p.roleCode==='TEACHER' && (name==='timetable'||(sync.nativeRecords&&name==='homework'))) ||
      (family(p) && wardId(p) && shell.getActiveWard()?.studentId===wardId(p)));
  const valid=row=>!row.until || Date.parse(row.until)>Date.now();
  const chunkKey=(revision,n)=>'feed:media:'+revision+':'+n;
  const mediaType=url=>typeof url==='string'&&url.length<=11200000&&
    /^data:(image\/(?:png|jpeg)|application\/pdf|audio\/(?:mpeg|mp4|ogg|webm)|video\/(?:mp4|webm));base64,/.exec(url)?.[1];
  async function provision(rows,changed,current,syncedAt,namespace=''){
    if(!sync.nativeRecords)return;
    const filesById=new Map(changed.map(r=>[r.id,r.media]));
    for(const row of rows){
      const media=filesById.get(row.id);
      const urls=Array.isArray(media)?media:[media];
      if(!urls.length||urls.length>8||!urls.every(mediaType)||urls.reduce((n,url)=>n+url.length,0)>11200000)continue;
      const span=512000,files=[];
      const expires=Math.min(syncedAt+lifetime,row.until?Date.parse(row.until):Infinity);
      for(const [index,url] of urls.entries()){
        const revision=namespace+row.revision+':'+index,parts=Math.ceil(url.length/span);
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

  // A feed is bound once per screen. Only committed native records may reach
  // observers. An alternate selection must never read the owner's vault.
  const pages={...familyPages,homework_parent:'homework',homework_detail:'homework',notice_board:'notices',
    circulars_feed:'circulars',circular_detail:'circulars',attendance_parent:'attendance',
    homework_calendar:'homework',timetable:'timetable',academic_calendar:'calendar',attendance_leaves:'leaves'};
  function sourceFor(page,p){
    if(!sync.nativeRecords||!p||!Object.hasOwn(pages,page)||p.roleCode.startsWith('COMPANY_'))return;
    if(Object.hasOwn(familyPages,page)&&(!family(p)||location.search))return;
    if(['homework_parent','attendance_parent'].includes(page)&&!family(p))return;
    if(page==='attendance_leaves'&&(!family(p)||new URLSearchParams(location.search).get('mode')!=='requester'))return;
    if(['homework_calendar','timetable','academic_calendar'].includes(page)&&!family(p)&&p.roleCode!=='TEACHER')return;
    if(page==='homework_detail'&&!family(p)&&p.roleCode!=='TEACHER')return;
    if(page==='circular_detail'&&new URLSearchParams(location.search).get('from')==='manage')return;
    if(page==='notice_board'&&!p.campusId)return;
    if(pages[page]==='circulars'&&!family(p)&&!p.campusId)return;
    return pages[page];
  }
  async function collection(name,selection=shell.savedScreen?.()){
    const p=shell.getActiveProfile(),owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    if(!owner||!Object.hasOwn(feeds,name)||!shell.canOpen(feeds[name].page))return;
    const [, ,school,profile,role,campus,child]=JSON.parse(owner);
    const current=()=>owner===sync.identity()&&epoch===localStorage.getItem('gg_read_epoch')&&
      p===shell.getActiveProfile()&&shell.canOpen(feeds[name].page)&&
      (selection?selection.valid():!shell.workspaceOwner?.()&&school===p.tenantId&&profile===p.profileId&&
        role===p.roleCode&&(campus??null)===(p.campusId??null)&&eligible(p,name)&&
        (!family(p)||!!child&&child===shell.getActiveWard()?.studentId));
    if(!current())return;
    const read=async()=>{
      if(!current())return;
      const record=selection?selection.record:await sync.read(key(name));
      if(!current()||!(record?.syncedAt<=Date.now()&&Date.now()<record.expires)||!Array.isArray(record.rows))return;
      if(feeds[name].family&&!selection&&(record.school!==school||record.studentId!==child||
        record.campus!==(shell.getActiveWard()?.campusId||campus)))return;
      return record;
    };
    let record=await read();
    if(!record||!current())return;
    const listeners=new Set();
    let revision=0,timer;
    const available=()=>current()&&record&&Date.now()<record.expires;
    const notify=()=>{for(const listener of listeners)listener();};
    const expire=()=>{
      clearTimeout(timer);
      if(!available())return notify();
      timer=setTimeout(expire,Math.min(2147483647,record.expires-Date.now()+1));
    };
    expire();
    if(selection?.transport){
      selection.transport.refreshCollection=group=>{
        if(!available()||!Array.isArray(group[name])||group.id!==selection.groupId||group.campusId!==selection.campusId)return false;
        const id=location.pathname.endsWith('_detail.html')?new URLSearchParams(location.search).get('id'):null;
        const rows=group[name].filter(row=>(!id||row.id===id)&&valid(row));
        if(id&&!rows.length)return false;
        if(JSON.stringify(rows)!==JSON.stringify(record.rows)){
          record.rows=rows;
          notify();
        }
        return true;
      };
    }
    if(!selection)window.addEventListener('gg:committed',async event=>{
      if(event.detail!==name||!current())return;
      const generation=++revision;
      const next=await read().catch(()=>null);
      if(generation!==revision||!current())return;
      record=next;
      if(record)expire();
      notify();
    });
    return {name,record:()=>available()?record:null,valid:()=>!!available(),rows:()=>available()?record.rows.filter(valid):[],
      subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
      refresh:async()=>!current()?undefined:selection?window.GGSchools?.refresh?.():refresh(true,[name])};
  }
  const committed=name=>window.dispatchEvent(new CustomEvent('gg:committed',{detail:name}));
  async function intact(row,current){
    if(!row?.file||!valid(row)||!current())return false;
    const files=row.file.files||[row.file];
    if(!files.length||files.length>8)return false;
    for(const file of files){
      if(!(file.expires>Date.now())||!Number.isInteger(file.parts)||file.parts<1||file.parts>22)return false;
      for(let i=0;i<file.parts;i++)if(!current()||!(await sync.read(chunkKey(file.revision,i)).catch(()=>null))?.data)return false;
    }
    return current()&&row.file.expires>Date.now();
  }
  function attachment(host,row,ready=()=>{},label='Open saved attachment',access){
    if(!row.file||!sync.nativeRecords)return;
    if(row.file.files){
      const seen=new Set(),files=row.file.files;
      files.forEach((file,index)=>attachment(host,{...row,file},()=>{
        seen.add(index);
        if(seen.size===files.length)ready();
      },'Open attachment '+(index+1)+' of '+files.length,access));
      return;
    }
    const saved=access||shell.savedScreen();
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
        const name=shell.collection?.()?.name;
        if(!access&&view.isConnected&&['homework','notices'].includes(name)&&saved?.valid()&&valid(row))
          saveFiles(view,name,row.id,ready);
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
          if(!window.GGPdf){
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
      if(name==='circulars')for(const key of ['revision_number','deadline','mode','ack','category','options','done','pinned','privatePoll','collection','campusId'])extra[key]=row[key];
      if(name==='homework'){
        if(sync.nativeRecords&&row.editor?.profileId===shell.getActiveProfile()?.profileId&&
          shell.getActiveProfile()?.roleCode==='TEACHER'&&shell.canSync('manage_homework')){
          extra.editor=row.editor;
          extra.review=row.review;
        }
        extra.undated=row.undated===true;extra.mode=row.mode;
        for(const k of ['workRevision','workCampus','allowRetry','completion','lastAttempt','subjectName','courseName','sectionName'])extra[k]=row[k];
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
      if(feeds[name].family)for(const k of ['invoice','summary','credit','yearId','papers','result','due'])
        if(Object.hasOwn(row,k))extra[k]=row[k];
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

  let running,started=false;
  async function download(owner,force,only,target){
    const p=shell.getActiveProfile();
    if(!p || !owner ||shell.workspaceOwner?.())return;
    const [,,school,profile,role,campus]=JSON.parse(owner);
    if(school!==p.tenantId||profile!==p.profileId||role!==p.roleCode||(campus??null)!==(p.campusId??null))return;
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
      let previous=await store.read();
      if(!current())return;
      if(!eligible(p,name)){
        if(previous)await store.remove();
        if(name==='timetable' && current() && !shell.canSync('timetable'))
          await (await sync.vault('feed:work:timetable'))?.remove();
        continue;
      }
      if(policy.family&&previous&&!previous.delta)previous=null;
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
        shell.invalidateLocalAccess?.();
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
        if(!out.feeds[name] || !eligible(p,name)){await store.remove();if(current())committed(name);continue;}
        const rows=merge(name,previous,out.feeds[name]);
        const syncedAt=Date.now();
        const expires=syncedAt+(feeds[name].family?lifetime:name==='workspace'?3600000:sync.academicLifetime?.(p,syncedAt)??lifetime);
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
        const context=feeds[name].family?{delta:true,school,studentId:input.ward,campus:shell.getActiveWard()?.campusId||campus,
          title:({fees:'Fees',library:'Issued books',exams:'Exams'})[name],yearId:rows[0]?.yearId}:{};
        await store.save({rows,syncedAt,expires,signal,...context},expires-syncedAt);
        if(current())committed(name);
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
      if(document.hidden)return;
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
  function saveFiles(host,name,id,ready){
    const owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    const saved=shell.savedScreen?.();
    if(!sync.nativeRecords||!owner||!host||!['homework','notices'].includes(name)||
       (saved?.transport?!saved.transport.recover:!eligible(shell.getActiveProfile(),name)))return;
    const button=node('button','Download attachments');
    button.type='button';button.className='pill';
    const current=()=>owner===sync.identity()&&epoch===localStorage.getItem('gg_read_epoch')&&button.isConnected&&
      (!saved||saved.valid()&&(saved.verified||saved.transport));
    button.onclick=async()=>{
      if(!current())return;
      button.disabled=true;
      try{
        if(!navigator.onLine)throw Error();
        if(saved?.transport)await saved.transport.recover(name,id);
        else await refresh(true,[name],id);
        if(!current())return;
        const row=(saved?.transport?saved.record:await sync.read(key(name)))?.rows.find(r=>r.id===id);
        if(!await intact(row,current))throw Error();
        if(current()){
          button.textContent='Attachments saved';
          attachment(host,row,ready,'Open saved attachment',{valid:current});
        }
      }catch{
        if(current()){button.disabled=false;button.textContent='Not saved. Check connection and file size, then retry.';}
      }
    };
    host.append(button);
  }
  window.GGData={sourceFor,collection,start,refresh,feeds,eligible,attachment,saveFiles,provision,intact};
})();

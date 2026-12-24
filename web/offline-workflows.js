(function(){
  'use strict';
  const sync=window.GGSync,shell=window.GGShell;
  if(!sync?.mobile || !window.GGSession)return;
  const names={timetable:'Timetable',marks_entry:'Draft marks',planning:'Lesson planning',
    transport:'Bus boarding',hostel:'Hostel attendance',manage_library:'Library loans',
    library_issue:'Issue a book',school_store:'Kit distribution'};
  const page=k=>k==='library_issue'?'manage_library':k;
  const domain=k=>page(k)==='manage_library'?'library':k;
  window.addEventListener('gg:feed-change',event=>{
    const status=document.getElementById('offlinePrepared');
    if(status && status.dataset.domain===event.detail)
      status.textContent='This selection has changed. Finish your edits, then reload before working offline.';
  });
  const key=k=>'feed:work:'+k;
  const queue='workflow-pending',lifetime=8*3600000;
  const can=k=>shell.canSync(page(k));
  const element=(tag,text)=>{const n=document.createElement(tag);n.textContent=text||'';return n;};
  const generation=()=>localStorage.getItem('gg_read_epoch');
  const owner=()=>JSON.stringify([sync.identity(),generation()]);
  const session=()=>JSON.parse(localStorage.getItem('gg_auth')||'null')?.activeProfile;
  const permission={notice:'notice_board',marks:'marks_entry',lesson:'planning',roll:'hostel',ride:'transport',handover:'school_store'};
  let chain=Promise.resolve();
  function serial(fn){
    const expected=owner();
    const task=chain.then(()=>{
      if(!sync.identity() || expected!==owner())throw Error('Session changed');
      return fn(()=>owner()===expected);
    });
    chain=task.catch(()=>{});
    return task;
  }

  function capture(k,school,campus,title,rows){
    const p=shell.getActiveProfile();
    if(!sync.identity() || !names[k] || !p || !can(k) || p.roleCode.startsWith('COMPANY_') ||
       p.tenantId!==school || !campus || (p.campusId && p.campusId!==campus) ||
       (k!=='timetable' && ['PARENT','STUDENT'].includes(p.roleCode)))return;
    const saved={title,campus,rows,signal:shell.marker?.(domain(k))||''};
    const status=document.getElementById('offlinePrepared')||element('small');
    status.id='offlinePrepared';
    status.dataset.domain=domain(k);
    status.setAttribute('role','status');
    if(!status.isConnected)document.querySelector('.dash-main')?.prepend(status);
    void serial(async valid=>{
      const store=await sync.vault(key(k));
      if(!store || !valid())return;
      if(!rows.length || rows.length>500 || JSON.stringify(saved).length>180000){
        await store.remove();
        status.textContent=rows.length?'Selection too large for offline use.':'No available offline actions for this selection.';
        return;
      }
      const syncedAt=Date.now();
      await store.save({...saved,syncedAt,expires:syncedAt+lifetime},lifetime);
      await sync.prune();
      status.textContent=names[k]+' saved offline until '+new Date(syncedAt+lifetime).toLocaleTimeString();
    }).catch(()=>{status.textContent='Offline copy unavailable. Check device storage.';});
  }

  function handoff(record,op){
    const body=record.body;
    const command={kind:'workflows',id:body.requestId,op};
    if(op==='queue')Object.assign(command,{expires:record.syncedAt+lifetime,userSave:true,
      root:window.GG_CONFIG.API_ROOT,body:{...body,token:shell.getSessionToken()}});
    return window.GGBackground?.(command);
  }

  async function flush(valid,manual=false){
    const store=await sync.vault(queue),prev={};
    const saved=await store?.read(prev);
    if(!saved?.body || !valid() || (saved.review&&!manual))return;
    const {body}=saved,p=session();
    if(body.profileId!==p.profileId || body.institutionId!==p.tenantId || body.role!==p.roleCode)return;
    const status=await handoff(saved,'status');
    if(!valid())return;
    if(status==='ok'){
      await store.save({syncedAt:Date.now(),confirmed:true},lifetime,prev);
      return;
    }
    if(!navigator.onLine || !valid() || !shell.api)return;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
    try{
      const res=await fetch(shell.api('/sync-telemetry/workflows'),{method:'POST',cache:'no-store',redirect:'error',
        signal:controller.signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...body,token:shell.getSessionToken()})});
      if(!valid() || (!res.ok && res.status!==409))return;
      const out=await res.json();
      if(!valid() || !Array.isArray(out.accepted) || !Array.isArray(out.review))return;
      const remaining=body.items.filter(x=>!out.accepted.includes(x.requestId));
      if(remaining.some(x=>!out.review.includes(x.requestId)))return;
      await store.save(remaining.length?{...saved,body:{...body,items:remaining},review:true}:
        {syncedAt:Date.now(),confirmed:true},lifetime,prev);
      await handoff(saved,'cancel');
    }finally{clearTimeout(timer);}
  }
  const retry=()=>serial(flush).catch(()=>{});
  async function enqueue(item,label,expected){
    return serial(async valid=>{
      const store=await sync.vault(queue),prev={};
      const saved=await store.read(prev),p=session();
      if(!valid() || expected!==owner())throw Error('Session changed.');
      if(saved?.review)throw Error('Review conflicting records in Sync Center first.');
      const entries=saved?.body?.items||[];
      if(item.op==='notice' && entries.some(x=>x.op==='notice'&&x.noticeId===item.noticeId&&x.revision===item.revision&&
         (x.action===item.action||x.action==='acknowledge')))return 'Saved locally. Waiting to sync.';
      if(entries.length>=100)throw Error('Reconnect to sync pending records first.');
      const recorded=Date.now(),requestId=crypto.randomUUID();
      const body={institutionId:p.tenantId,profileId:p.profileId,role:p.roleCode,requestId:crypto.randomUUID(),
        items:[...entries,{...item,recorded,requestId}]};
      if(JSON.stringify(body).length>180000)throw Error('Upload pending work first.');
      const record={syncedAt:entries.length?saved.syncedAt:recorded,body,epoch:generation(),
        labels:{...(saved?.epoch===generation()?saved.labels:{}),[requestId]:label}};
      await store.save(record,lifetime,saved?prev:undefined);
      if(!valid())throw Error('Session changed.');
      const result=await handoff(record,'queue');
      return 'Saved locally until '+new Date(record.syncedAt+lifetime).toLocaleTimeString()+
        (result==='pending'?'. Awaiting confirmation.':'. Reconnect and check Sync Center.');
    });
  }

  function field(container,name,options,attrs={}){
    const label=element('label',name);
    const input=element(options?'select':'input');
    if(options)for(const o of options)input.add(new Option(o.name||o,o.id||o));
    Object.assign(input,{required:true},attrs);
    label.append(input);
    container.append(label);
    return input;
  }
  function editor(container,r){
    const {op}=r;
    if(op==='marks'){
      const fields=r.students.map(s=>{
        const status=field(container,s.name,s.value===undefined?['Score','Absent','Exempt','Pending']:['Score','Absent','Exempt']);
        const score=field(container,'Score / '+r.max,null,{type:'number',min:0,max:r.max,step:'any',required:false});
        if(typeof s.value==='number')score.value=s.value;
        else status.value=s.value||'Pending';
        status.onchange=()=>{score.disabled=status.value!=='Score';score.required=!score.disabled;};
        status.onchange();
        return {s,status,score};
      });
      return ()=>{
        const values={};
        for(const {s,status,score} of fields)if(status.value!=='Pending')
          values[s.id]=status.value==='Score'?score.valueAsNumber:status.value;
        if(!Object.keys(values).length)throw Error('Enter marks or select a status.');
        return {op,id:r.id,yearId:r.yearId,version:r.version,paper:r.paper,values};
      };
    }
    if(op==='lesson'){
      const teacher=field(container,'Teacher',r.teachers);
      const day=field(container,'Teaching date',null,{type:'date',min:r.start,max:r.end});
      const period=field(container,'Period',null,{type:'number',min:1,max:20});
      const topic=field(container,'Topic',null,{maxLength:120});
      const activity=field(container,'Learning activity',null,{maxLength:1500});
      return ()=>({op,section:r.section,subject:r.subject,yearId:r.yearId,unit:r.unit,teacher:teacher.value,
        day:day.value,period:period.valueAsNumber,topic:topic.value,activity:activity.value});
    }
    if(op==='ride'){
      const mark=field(container,'Passenger status',r.boarded?['Alighted']:['Boarded','Absent']);
      return ()=>({op,route:r.route,trip:r.trip,student:r.student,mark:mark.value});
    }
    if(op==='roll'){
      const status=field(container,'Roll call',r.away?['Out']:['Present','Absent']);
      return ()=>({op,stay:r.stay,building:r.building,date:r.date,slot:r.slot,status:status.value});
    }
    if(op==='issue')return ()=>({op,book:r.book,barcode:r.barcode,kind:r.kind,borrower:r.borrower});
    if(op==='return'){
      const action=field(container,'Loan action',r.canRenew?['Return','Renew']:['Return']);
      return ()=>({op:action.value.toLowerCase(),id:r.id,due:r.due});
    }
    if(op==='handover'){
      const items=r.items.filter(i=>i.skus.length).map(i=>({
        sku:field(container,i.label,i.skus),qty:field(container,'Quantity',null,{type:'number',min:0,max:i.remaining,value:0})}));
      return ()=>{
        const lines=items.filter(i=>i.qty.valueAsNumber>0).map(i=>({sku:i.sku.value,quantity:i.qty.valueAsNumber}));
        if(!lines.length)throw Error('Select an available item and quantity.');
        return {op,id:r.id,version:r.version,lines};
      };
    }
  }

  async function render(content,shortcut){
    await chain;
    const expected=owner();
    let expires=Infinity;
    for(const [k,name] of Object.entries(names)){
      if(k==='timetable' && shell.savedScreen)continue;
      const pack=await sync.read(key(k));
      if(!pack?.rows?.length || pack.expires<=Date.now() || pack.syncedAt>Date.now() || owner()!==expected)continue;
      expires=Math.min(pack.expires,expires);
      const card=element('details');
      card.className='dash-card';
      card.append(element('summary',name+' / '+pack.title),element('p','Saved '+new Date(pack.syncedAt).toLocaleString()));
      content.append(card);
      shortcut?.(name,card);
      const signal=await shell.savedMarker?.(domain(k),session());
      if(owner()!==expected)return 0;
      if(signal && pack.signal!==signal){
        card.append(element('p','This selection has changed. Reconnect and open it again before using it offline.'));
        continue;
      }
      if(k==='timetable'){
        for(const r of pack.rows)card.append(element('h4',r.label),element('p',r.periods.join(' | ')||'No periods'));
        continue;
      }
      card.append(element('p',k==='transport'?'Not live. Follow school safety procedures and contact dispatch directly.':
        'Not confirmed until synced. Reconnect for approvals or changes.'));
      for(const r of pack.rows){
        const row=element('details'),summary=element('summary',r.label);
        row.append(summary);
        card.append(row);
        row.ontoggle=()=>{
          if(!row.open || row.childElementCount>1)return;
          const form=element('form'),msg=element('p');
          msg.setAttribute('role','status');
          const submit=element('button',r.op==='marks'?'Queue draft marks':'Queue '+name.toLowerCase());
          submit.className='pill';
          const build=editor(form,r);
          form.append(submit,msg);
          row.append(form);
          form.onsubmit=async event=>{
            event.preventDefault();
            if(submit.disabled || owner()!==expected || Date.now()>=pack.expires)return;
            submit.disabled=true;
            try{
              const item=build();
              const description=[pack.title,r.label,item.op==='marks'?r.students.filter(s=>Object.hasOwn(item.values,s.id))
                .map(s=>s.name+': '+item.values[s.id]).join('; '):''].filter(Boolean).join(' / ');
              const result=await enqueue({...item,campusId:pack.campus},description,expected);
              if(expected!==owner())return;
              msg.textContent=result;
              summary.textContent=r.label+' / Queued';
              form.replaceChildren(msg);
              if(item.mark==='Boarded'){
                r.boarded=true;
                row.append(window.GGWork.button('Record drop-off',()=>{
                  row.replaceChildren(summary);row.ontoggle();
                }));
              }else if(item.op==='issue'){
                card.replaceChildren(element('summary','Book issue queued'),msg);
                pack.rows=[];
              }else pack.rows=pack.rows.filter(entry=>entry!==r);
              const store=await sync.vault(key(k)),prev={};
              const prior=await store?.read(prev);
              if(expected===owner() && prior?.syncedAt===pack.syncedAt)
                await store.save(pack,lifetime,prev);
            }catch(e){
              if(form.contains(submit)){
                msg.textContent=e.name==='Error'?e.message:'Unable to save. Check Sync Center.';
                submit.disabled=false;
              }
            }
          };
        };
      }
    }
    return expires;
  }

  async function panel(anchor){
    const expected=owner();
    const box=element('section');
    box.className='dash-card';
    anchor.after(box);
    const show=async()=>{
      const record=await sync.read(queue);
      if(expected!==owner() || !record?.body){box.remove();return;}
      if(!box.isConnected)anchor.after(box);
      box.replaceChildren(element('h3',record.review?'Review conflicting records':'Pending offline records'),
        element('p','Expires '+new Date(record.syncedAt+lifetime).toLocaleString()));
      for(const item of record.body.items){
        const row=element('details');
        row.append(element('summary',item.op+' / '+new Date(item.recorded).toLocaleTimeString()));
        if(record.epoch===generation() && can(permission[item.op]||'manage_library')){
          row.append(element('p',record.labels[item.requestId]));
          if(record.review)row.append(element('p',item.topic?item.topic+' / '+item.activity:
            item.lines?item.lines.map(l=>l.sku+': '+l.quantity).join(', '):
            item.mark||item.status||item.barcode||item.due));
        }
        box.append(row);
      }
      box.append(window.GGWork.button('Retry and verify',async()=>{
        await serial(valid=>flush(valid,true)).catch(()=>{});
        await show();
        window.dispatchEvent(new Event('gg:workflow-sync'));
      }));
      if(record.review)box.append(window.GGWork.button('Discard reviewed conflicts',async()=>{
        if(expected!==owner() || !confirm('Discard all listed conflicts? Confirmed records are not reversed.'))return;
        await serial(async valid=>{
          const store=await sync.vault(queue);
          const latest=await store.read();
          if(valid() && latest?.review && latest.body.requestId===record.body.requestId)await store.remove();
        });
        await show();
        window.dispatchEvent(new Event('gg:workflow-sync'));
      }));
    };
    await show();
    window.addEventListener('gg:workflow-render',show);
    window.addEventListener('gg:reads-revoked',()=>box.remove());
    window.addEventListener('gg:ward-changed',()=>box.remove());
  }

  window.addEventListener('online',retry);
  window.addEventListener('gg:unlocked',retry);
  async function notice(row,action){
    const p=session();
    if(!p||p.tenantId!==row.institutionId||!row.revision||p.roleCode.startsWith('COMPANY_')||
       (row.visibleUntil&&Date.parse(row.visibleUntil)<=Date.now()))throw Error('Notice unavailable');
    return enqueue({op:'notice',campusId:p.campusId||null,noticeId:row.noticeId,revision:row.revision,action},
      action==='read'?'Notice read':'Notice acknowledgement',owner());
  }
  window.GGFlows={capture,render,retry,panel,notice,summary:async()=>{
    const record=await sync.read(queue);
    return {count:record?.body?.items?.length||0,review:!!record?.review,expires:record?.syncedAt+lifetime};
  }};
})();

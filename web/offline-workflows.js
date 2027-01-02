(function(){
  'use strict';
  const sync=window.GGSync,shell=window.GGShell;
  if(!sync?.mobile || !window.GGSession)return;
  const names={timetable:'Timetable',marks_entry:'Draft marks',planning:'Lesson planning',
    transport:'Bus boarding',hostel:'Hostel attendance',manage_library:'Library loans',
    library_issue:'Issue a book',school_store:'Kit distribution',facilities:'Facilities',
    support:'Support tickets',fixed_assets:'Physical verification',governance:'Campus compliance',accreditation:'Accreditation'};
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
  const permission={alertRead:'notifications_communication',publishWork:'manage_homework',employeeLeave:'personal_settings',homework:'homework_parent',leave:'leaves_root',ticket:'support',respond:'support',observe:'fixed_assets',compliance:'governance',amend:'governance',
    cycle:'accreditation',indicator:'accreditation',assessment:'accreditation',
    repair:'facilities',progress:'facilities',dispatch:'facilities',circular:'circulars_feed',notice:'notice_board',marks:'marks_entry',lesson:'planning',roll:'hostel',ride:'transport',handover:'school_store'};
  Object.assign(permission,{chat:'notifications_communication',chatRead:'notifications_communication'});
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

  function capture(k,school,campus,title,rows,technicians){
    const p=shell.getActiveProfile();
    const familySupport=k==='support'&&['PARENT','STUDENT'].includes(p?.roleCode);
    if(!sync.identity() || !names[k] || !p || !can(k) || p.roleCode.startsWith('COMPANY_') ||
       p.tenantId!==school || !campus || (p.campusId && p.campusId!==campus && !familySupport) ||
       (!['timetable','support'].includes(k) && ['PARENT','STUDENT'].includes(p.roleCode)))return;
    if(familySupport&&rows.some(r=>!r.studentId||r.studentId!==JSON.parse(sync.identity())[6]))return;
    const saved={title,school,profileId:p.profileId,role:p.roleCode,campus,rows,technicians,signal:shell.marker?.(domain(k))||''};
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
        status.textContent=rows.length?'Choose fewer records to use them offline.':'';
        return;
      }
      const syncedAt=Date.now();
      await store.save({...saved,syncedAt,expires:syncedAt+lifetime},lifetime);
      await sync.prune();
      status.textContent='';
    }).catch(()=>{status.textContent='Offline copy unavailable. Check device storage.';});
  }

  async function handoff(record,op){
    const body=record.body;
    const command={kind:'workflows',id:body.requestId,op};
    if(op==='queue')Object.assign(command,{expires:record.syncedAt+lifetime,userSave:true,
      root:window.GG_CONFIG.API_ROOT,body:{...body,token:shell.getSessionToken()}});
    return window.GGBackground?.(command);
  }

  const blocked=record=>record?.review?record.body.items:record?.blocked||[];
  function reconciled(saved,items,reasons={}){
    if(!items.length)return {syncedAt:Date.now(),confirmed:true};
    return {...saved,blocked:[],body:{...saved.body,items},review:true,
      reasons:Object.fromEntries(items.map(i=>[i.requestId,reasons[i.requestId]||saved.reasons?.[i.requestId]])),
      labels:Object.fromEntries(items.map(i=>[i.requestId,saved.labels?.[i.requestId]||'']))};
  }
  async function flush(valid,selected,receiptOnly=false){
    const store=await sync.vault(queue),prev={};
    const saved=await store?.read(prev);
    if(!saved?.body || !valid() || (saved.review&&!selected))return;
    const p=session(),held=blocked(saved);
    const body=selected?{...saved.body,items:held.filter(i=>i.requestId===selected)}:saved.body;
    if(selected&&(!saved.review||!body.items.length))return;
    if(!p||body.profileId!==p.profileId || body.institutionId!==p.tenantId || body.role!==p.roleCode)return;
    const ward=JSON.parse(sync.identity())[6];
    if(['PARENT','STUDENT'].includes(p.roleCode)&&body.items.some(i=>i.studentId&&i.studentId!==ward))return;
    const status=selected?null:await handoff(saved,'status').catch(()=>null);
    if(!valid())return;
    if(status==='ok'){
      await store.save(reconciled(saved,held),lifetime,prev);
      return body.items.filter(item=>item.op==='chat').map(item=>item.clientId);
    }
    if(receiptOnly)return;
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
      if(out.accepted.length+out.review.length!==body.items.length||
        remaining.some(x=>!out.review.includes(x.requestId))||
        body.items.some(i=>out.review.includes(i.requestId)===out.accepted.includes(i.requestId)))return;
      const conflicts=held.filter(i=>i.requestId!==selected).concat(remaining);
      await store.save(reconciled(saved,conflicts,out.reasons),lifetime,prev);
      if(!selected)await handoff(saved,'cancel');
    }finally{clearTimeout(timer);}
  }
  const retry=()=>serial(flush).catch(()=>{});
  async function enqueue(item,label,expected){
    return serial(async valid=>{
      const store=await sync.vault(queue),prev={};
      const saved=await store.read(prev),p=session();
      if(!valid() || expected!==owner())throw Error('Session changed.');
      const held=blocked(saved),entries=saved?.review?[]:saved?.body?.items||[];
      if(item.op==='publishWork'&&[...entries,...held].some(x=>x.op===item.op&&
        (item.assignment.homeworkId?item.assignment.homeworkId===x.assignment.homeworkId:
          !x.assignment.homeworkId&&x.assignment.sectionId===item.assignment.sectionId&&x.assignment.title===item.assignment.title)))
        throw Error('This assignment is already queued.');
      if(item.op==='homework'&&[...held,...entries].some(x=>x.op===item.op&&x.homeworkId===item.homeworkId&&x.studentId===item.studentId))
        throw Error('Work already saved for this student. Check Sync Center.');
      if(['leave','employeeLeave'].includes(item.op) && [...entries,...held].some(x=>x.op===item.op&&x.studentId===item.studentId&&
        x.fromDate<=item.toDate&&x.toDate>=item.fromDate))throw Error('A saved request already covers these dates.');
      if(held.length && saved.epoch!==generation())throw Error('Review older work in Sync Center first.');
      if(item.op==='circular'){
        const same=entries.filter(x=>x.op==='circular'&&x.circularId===item.circularId&&
          x.studentId===item.studentId&&x.revision===item.revision);
        if(item.action==='read'&&same.length)return 'Saved locally. Waiting to sync.';
        if(same.some(x=>x.action===item.action))throw Error('Already saved. Reconnect to check the recorded response.');
      }
      if(item.op==='notice' && entries.some(x=>x.op==='notice'&&x.noticeId===item.noticeId&&x.studentId===item.studentId&&x.revision===item.revision&&
         (x.action===item.action||x.action==='acknowledge')))return 'Saved locally. Waiting to sync.';
      if(entries.length+held.length>=100)throw Error('Reconnect to sync pending records first.');
      const recorded=Date.now(),requestId=crypto.randomUUID();
      const body={institutionId:p.tenantId,profileId:p.profileId,role:p.roleCode,requestId:crypto.randomUUID(),
        items:[...entries,{...item,recorded,requestId}]};
      if(JSON.stringify(body).length+JSON.stringify(held).length>180000)throw Error('Upload pending work first.');
      const record={syncedAt:entries.length||held.length?saved.syncedAt:recorded,body,epoch:generation(),
        blocked:held,reasons:saved?.reasons,
        labels:{...(saved?.epoch===generation()?saved.labels:{}),[requestId]:label}};
      await store.save(record,lifetime,saved?prev:undefined,!saved);
      if(!valid())throw Error('Session changed.');
      // The durable write is authoritative even if the native scheduler is interrupted.
      const result=await handoff(record,'queue').catch(()=>null);
      if(!valid())throw Error('Session changed.');
      if(!result&&navigator.onLine)setTimeout(()=>{if(valid())void retry();},0);
      return result==='pending'?'Saved. Waiting to send to your school.':'Saved on this device. Check Sync Center when connected.';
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
    if(op==='cycle'||op==='quality'){
      const short=(name,maxLength=140)=>field(container,name,null,{minLength:2,maxLength});
      const date=name=>field(container,name,null,{type:'date',min:'1900-01-01'});
      const percent=(name,min=1)=>field(container,name,null,{type:'number',min,max:100});
      if(op==='cycle'){
        const name=short('Cycle name'),framework=short('Framework'),deadline=date('Review date');
        return ()=>({op,name:name.value.trim(),framework:framework.value.trim(),deadline:deadline.value});
      }
      container.append(element('p','Queue one change for this draft, then sync and reopen it. Attach evidence online.'));
      const mode=field(container,'Action',[...(r.indicators.length?['Assess indicator']:[]),...(r.owners.length?['Add indicator']:[])]);
      const fields=element('div');
      container.append(fields);
      const base={id:r.id,revision:r.revision};
      let read;
      mode.onchange=()=>{
        fields.replaceChildren();
        if(mode.value==='Add indicator'){
          const domain=short('Domain'),name=short('Indicator name'),owner=field(fields,'Owner',r.owners);
          fields.append(domain.parentElement,name.parentElement);
          const target=percent('Target'),weight=percent('Weight');
          fields.append(target.parentElement,weight.parentElement);
          read=()=>({...base,op:'indicator',domain:domain.value.trim(),name:name.value.trim(),owner:owner.value,
            target:target.valueAsNumber,weight:weight.valueAsNumber});
          return;
        }
        const indicator=field(fields,'Indicator',r.indicators),score=percent('Score',0),notes=short('Assessment notes',2000);
        const improvement=short('Corrective action',2000),due=date('Due date');
        fields.append(score.parentElement,notes.parentElement,improvement.parentElement,due.parentElement);
        const update=()=>{
          const gap=score.valueAsNumber<r.indicators[indicator.selectedIndex].target;
          for(const input of [improvement,due])input.parentElement.hidden=input.disabled=!gap;
        };
        indicator.onchange=score.oninput=update;update();
        read=()=>({...base,op:'assessment',indicator:indicator.value,score:score.valueAsNumber,notes:notes.value.trim(),
          ...improvement.disabled?{}:{improvement:improvement.value.trim(),due:due.value}});
      };
      mode.onchange();
      return ()=>read();
    }
    const text=(label,maxLength)=>field(container,label,null,{minLength:3,maxLength,pattern:'.*\\S.*\\S.*\\S.*'});
    const entry=(label,maxLength)=>field(container,label,null,{maxLength,pattern:'.*\\S.*'});
    if(op==='ticket'||op==='respond'){
      let read;
      if(op==='ticket')read=window.GGFlows.editTicket(container,r);
      else{
        const action=field(container,'Action',r.actions),message=entry('Message',2500);
        read=()=>({op,studentId:r.studentId,message:message.value.trim(),id:r.id,revision:r.revision,action:action.value});
      }
      container.append(element('p','Not sent until connected. Contact staff directly for urgent issues.'));
      return read;
    }
    if(op==='observe'){
      const stock=r.kind==='Stock';
      const quantity=stock&&field(container,'Count',null,{type:'number',min:0,max:999999999999});
      const condition=!stock&&field(container,'Condition',['Found','Missing','Moved','Damaged']);
      const note=field(container,'Note for exceptions',null,{required:false,maxLength:200});
      container.append(element('p','Counts are final once accepted. They do not adjust stock.'));
      return ()=>{
        const state=stock?'Counted':condition.value;
        if(!stock&&state!=='Found'&&note.value.trim().length<3)throw Error('Explain the exception in at least three characters.');
        return {op,entry:{id:r.id,kind:r.kind,code:r.code,condition:state,note:note.value.trim(),
          actual:stock?quantity.valueAsNumber:state==='Missing'?0:1}};
      };
    }
    if(op==='compliance'||op==='amend'){
      const create=op==='compliance';
      const kind=create&&field(container,'Kind',['Requirement','Affiliation','Statutory document','Inspection']);
      const title=create&&text('Title',140),authority=create&&text('Authority',140);
      const action=!create&&field(container,'Action',r.kind==='Inspection'?['Update','Findings']:['Update']);
      const responsible=field(container,'Responsible profile',[{id:'',name:'Choose a profile'},...r.technicians]);
      responsible.options[0].value='';responsible.value=r.owner||'';
      const due=field(container,'Due date',null,{type:'date',min:'1900-01-01',value:r.due||''});
      const notes=entry('Notes',2000);
      return ()=>({op,owner:responsible.value,due:due.value,notes:notes.value.trim(),...(create?
        {kind:kind.value,title:title.value.trim(),authority:authority.value.trim()}:
        {action:action.value,id:r.id,revision:r.revision})});
    }
    if(op==='repair'){
      const title=text('Problem',100),location=text('Location',100),details=text('Details',500);
      const priority=field(container,'Priority',['Normal','Urgent']);
      container.append(element('p','For urgent safety issues, contact campus staff directly. Nothing is sent until you reconnect.'));
      return ()=>({op,title:title.value.trim(),location:location.value.trim(),details:details.value.trim(),priority:priority.value});
    }
    if(op==='dispatch'){
      const technician=field(container,'Technician',r.technicians),due=field(container,'Due',null,{type:'date',min:r.day});
      return ()=>({op,id:r.id,version:r.version,technician:technician.value,due:due.value});
    }
    if(op==='progress'){
      const note=text('Update to '+r.state+' / Notes',500);
      return ()=>({op,id:r.id,version:r.version,state:r.state,note:note.value.trim()});
    }
    if(op==='marks')return window.GGFlows.editMarks(container,r);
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

  const routes={marks_entry:'marks_entry',planning:'academic_planning',transport:'transport',hostel:'hostel',
    manage_library:'manage_library',library_issue:'manage_library',school_store:'school_store',facilities:'facilities',
    fixed_assets:'fixed_assets',support:'support',governance:'governance',accreditation:'accreditation'};
  const targets={marks_entry:'exBody',academic_planning:'bookContent',transport:'busRows',hostel:'bookContent',
    manage_library:'libItems',school_store:'cards',facilities:'facCards',fixed_assets:'assetRows',
    support:'tickets',governance:'govRows',accreditation:'qaReport'};

  async function selections(route,current){
    await chain;
    const p=shell.getActiveProfile(),result=[];
    if(!current()||!p||p.roleCode.startsWith('COMPANY_')||shell.workspaceOwner?.())return result;
    const family=['PARENT','STUDENT'].includes(p.roleCode);
    const query=new URLSearchParams(location.search),child=family?shell.getActiveWard?.():null;
    if(family&&(!child?.studentId||child.studentId!==JSON.parse(sync.identity())[6]))return result;
    for(const [k,path] of Object.entries(routes)){
      if(route&&path!==route||!can(k)||family&&k!=='support')continue;
      const pack=await sync.read(key(k));
      if(!current()||!pack?.rows?.length||!pack.campus||!(pack.syncedAt<=Date.now()&&Date.now()<pack.expires&&
         pack.expires<=pack.syncedAt+lifetime)||pack.school&&pack.school!==p.tenantId||
         pack.profileId&&pack.profileId!==p.profileId||pack.role&&pack.role!==p.roleCode)continue;
      const campus=child?.campusId||p.campusId;
      if(campus&&pack.campus!==campus||family&&pack.rows.some(r=>r.studentId!==child.studentId))continue;
      if(route&&[['institutionId',p.tenantId],['campusId',pack.campus],['studentId',child?.studentId]]
        .some(([name,value])=>query.has(name)&&query.get(name)!==value))continue;
      const signal=await shell.savedMarker?.(domain(k),p);
      if(current()&&(!signal||signal===pack.signal))result.push({k,path,pack});
    }
    return result;
  }

  async function mount(host,route){
    const content=Object.hasOwn(targets,route)&&host.querySelector('#'+targets[route]);
    if(!content||!sync.identity())return false;
    const expected=owner(),current=()=>owner()===expected&&content.isConnected&&!shell.workspaceOwner?.();
    const sets=await selections(route,current);
    if(!current())return false;
    const root=content.closest('section.schedule');
    if(!root)return false;
    for(const control of root.querySelectorAll('button,input,select,textarea,form')) {
      control.disabled=true;
      (control.closest('label')||control).hidden=true;
    }
    content.hidden=false;
    content.classList.add('workflow-actions');
    content.replaceChildren();
    if(!sets.length)content.append(element('p','Connect to load this selection.'));
    for(const {k,pack} of sets){
      const card=element('article');
      card.className='dash-card';
      card.append(element('h3',pack.title||names[k]));
      content.append(card);
      let stale=false;
      const usable=()=>!stale&&current()&&can(k)&&Date.now()<pack.expires&&pack.syncedAt<=Date.now();
      const check=event=>{
        if(event?.detail===domain(k)||!usable()){
          stale=true;
          card.replaceChildren(element('p','Reconnect to update this selection.'));
        }
      };
      for(const event of ['storage','gg:unlocked','gg:reads-revoked','gg:ward-changed','gg:feed-change','pageshow'])
        window.addEventListener(event,check);
      document.addEventListener('visibilitychange',check);
      setTimeout(check,Math.max(1,pack.expires-Date.now()+1));
      if(k==='transport')card.append(element('p','Not live. Follow school safety procedures and contact dispatch directly.'));
      for(const r of pack.rows){
        const row=element('details'),summary=element('summary',r.label);
        row.append(summary);
        card.append(row);
        row.ontoggle=()=>{
          if(!usable()||!row.open || row.childElementCount>1)return;
          const form=element('form'),msg=element('p');
          msg.setAttribute('role','status');
          const submit=element('button',r.op==='marks'?'Save draft marks':'Save');
          submit.className='pill';
          const build=editor(form,['dispatch','amend','compliance'].includes(r.op)?{...r,technicians:pack.technicians}:r);
          form.append(submit,msg);
          row.append(form);
          form.onsubmit=async event=>{
            event.preventDefault();
            if(submit.disabled||!usable())return;
            submit.disabled=true;
            try{
              const signal=await shell.savedMarker?.(domain(k),session());
              if(!usable()||signal&&signal!==pack.signal)return check({detail:domain(k)});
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
    return true;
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
      box.replaceChildren(element('h3',record.review?'Work to review':'Waiting to send'),
        element('p','Connect and send before '+new Date(record.syncedAt+lifetime).toLocaleString()+'.'));
      const held=blocked(record);
      for(const item of [...(record.review?[]:record.body.items),...held]){
        const row=element('details');
        const conflict=held.includes(item);
        const titles={chat:'Message',chatRead:'Message read',alertRead:'Alerts',publishWork:'Homework',employeeLeave:'Staff leave',homework:'Homework',leave:'Student leave',
          ticket:'Support request',respond:'Support reply',observe:'Asset check',compliance:'Compliance record',
          amend:'Compliance update',cycle:'Review cycle',indicator:'Quality indicator',assessment:'Assessment',
          repair:'Repair request',progress:'Work update',dispatch:'Work assignment',circular:'Circular',
          notice:'Notice',marks:'Marks',lesson:'Lesson',roll:'Hostel attendance',ride:'Bus attendance',
          handover:'Kit distribution',issue:'Book issue',return:'Book return',renew:'Book renewal'};
        row.append(element('summary',(conflict?'Needs review: ':'Pending: ')+(titles[item.op]||'Saved work')+' / '+new Date(item.recorded).toLocaleTimeString()));
        if(conflict){
          const explanations={access:'Your access changed.',invalid:'The entry needs correction.',expired:'The offline save period ended.'};
          row.append(element('p',explanations[record.reasons?.[item.requestId]]||'The server could not accept this version. Compare it with the latest record.'));
          if(!record.review)row.append(element('p','Finish syncing pending items before retrying this entry.'));
          else if(record.epoch===generation()&&can(permission[item.op]||'manage_library'))
            row.append(window.GGWork.button('Retry this entry',async()=>{
              if(expected!==owner())return;
              await serial(valid=>flush(valid,item.requestId)).catch(()=>{});
              await show();
              window.dispatchEvent(new Event('gg:workflow-sync'));
            }));
          row.append(window.GGWork.button('Discard this conflict',async()=>{
            if(expected!==owner()||!confirm('Discard only this unsynced entry?'))return;
            await serial(async valid=>{
              const store=await sync.vault(queue),prev={};
              const latest=await store.read(prev);
              if(!valid()||latest?.body?.requestId!==record.body.requestId)return;
              const rest=blocked(latest).filter(i=>i.requestId!==item.requestId);
              const next=latest.review?reconciled(latest,rest):{...latest,blocked:rest};
              if(next.labels)delete next.labels[item.requestId];
              if(next.reasons)delete next.reasons[item.requestId];
              await store.save(next,lifetime,prev);
            });
            await show();
            window.dispatchEvent(new Event('gg:workflow-sync'));
          }));
        }
        if(record.epoch===generation() && can(permission[item.op]||'manage_library')){
          row.append(element('p',record.labels[item.requestId]));
          if(record.review)row.append(element('p',item.topic?item.topic+' / '+item.activity:
            item.lines?item.lines.map(l=>l.sku+': '+l.quantity).join(', '):
            item.entry?item.entry.code+' / '+item.entry.condition+' / '+item.entry.actual:
            item.change?.answer||item.change?.feedback||item.change?.outcome||item.change?.filename||item.message||item.notes||(item.details?[item.title,item.location,item.details].join(' / '):item.note||item.mark||item.status||item.barcode||item.due)));
        }
        box.append(row);
      }
      if(!record.review)box.append(window.GGWork.button('Retry and verify',async()=>{
        await retry();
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
  async function circular(row,action,choices=[]){
    const saved=shell.savedScreen?.();
    const source=shell.collection?.();
    if(source&&!source.rows().includes(row))throw Error('Refresh Circulars.');
    if(saved?.transport){
      if(!saved.valid()||!saved.record.rows.includes(row)||!row?.revision_number)throw Error('Refresh Circulars.');
      return saved.transport.queue('circular',{circularId:row.id,revision:row.revision_number,action,choices});
    }
    const p=session();
    if(!p||p.roleCode.startsWith('COMPANY_')||!row.revision_number||!shell.savedScreen?.()?.valid())
      throw Error('Reconnect to refresh Circulars.');
    const family=['PARENT','STUDENT'].includes(p.roleCode);
    const studentId=family?JSON.parse(sync.identity())[6]:undefined;
    if(family&&!studentId)throw Error('Reconnect to check student access.');
    return enqueue({op:'circular',campusId:p.campusId||null,circularId:row.id,revision:row.revision_number,
      studentId,action,choices},action==='ack'?'Circular acknowledgement':action==='read'?'Circular read':'Poll answer',owner());
  }
  async function notice(row,action){
    const saved=shell.savedScreen?.();
    if(saved?.transport){
      if(!saved.valid()||!saved.record.rows.some(r=>r.id===row.noticeId&&r.noticeVersion===row.revision&&
        (!r.until||Date.parse(r.until)>Date.now())))throw Error('Notice unavailable');
      return saved.transport.queue('notice',{noticeId:row.noticeId,revision:row.revision,action});
    }
    const p=session();
    if(!p||p.tenantId!==row.institutionId||!row.revision||p.roleCode.startsWith('COMPANY_')||
       (row.visibleUntil&&Date.parse(row.visibleUntil)<=Date.now()))throw Error('Notice unavailable');
    const studentId=['PARENT','STUDENT'].includes(p.roleCode)?JSON.parse(sync.identity())[6]||undefined:undefined;
    if(row.studentId&&row.studentId!==studentId)throw Error('Student changed');
    return enqueue({op:'notice',studentId,campusId:p.campusId||null,noticeId:row.noticeId,revision:row.revision,action},
      action==='read'?'Notice read':'Notice acknowledgement',owner());
  }
  function leave(fromDate,toDate,reason){
    const saved=shell.savedScreen(),studentId=saved?.transport?saved.groupId:JSON.parse(sync.identity())[6];
    const child=saved?.record.rows.find(r=>r.id==='student');
    if(!studentId||!child?.campusId||!saved.valid()||!can('leaves_root'))throw Error('Reconnect to check student access.');
    if(!fromDate||!toDate||fromDate>toDate)throw Error('Choose a valid start and end date.');
    if(saved.record.rows.some(r=>['PENDING','APPROVED'].includes(r.title)&&r.id!=='student'&&
      r.date<=toDate&&r.body>=fromDate))throw Error('A request already covers these dates.');
    if(saved.transport){
      if(child.campusId!==saved.campusId)throw Error('Check student access.');
      return saved.transport.queue('leave',{fromDate,toDate,reason});
    }
    return enqueue({op:'leave',studentId,campusId:child.campusId,fromDate,toDate,reason},'Student leave',owner());
  }
  function homework(payload,revision,version){
    const {campusId,studentId,homeworkId,attempt,token,institutionId,...change}=payload;
    const p=session(),saved=shell.savedScreen();
    if(saved?.transport){
      const profile=shell.getActiveProfile(),review=change.action==='review';
      if(!saved.valid()||institutionId!==profile?.tenantId||campusId!==saved.campusId||
         (review?profile.roleCode!=='TEACHER'||!can('manage_homework')||
           !saved.record.rows.some(r=>r.id===homeworkId&&r.editor?.profileId===profile.profileId&&r.review?.roster.some(s=>s.id===studentId)):
           change.action!=='submit'||studentId!==saved.groupId)||
         !saved.record.rows.some(r=>r.id===homeworkId&&r.workRevision===revision&&r.workCampus===campusId))
        throw Error('Reconnect to check homework access.');
      if(change.file?.length>11185000)throw Error('Choose a file up to 8 MB.');
      return saved.transport.queue('homework',{homeworkId,attempt,change,revision,version,...(review?{studentId}:{})});
    }
    if(!saved?.valid()||!p||p.tenantId!==institutionId||p.campusId&&p.campusId!==campusId||
       !saved.record.rows.some(r=>r.id===homeworkId&&r.workRevision===revision)||
       !(change.action==='review'?p.roleCode==='TEACHER'&&can('manage_homework'):
         ['PARENT','STUDENT'].includes(p.roleCode)&&studentId===JSON.parse(sync.identity())[6]&&can('homework_parent')))
      throw Error('Reconnect to check homework access.');
    if(change.file?.length>11185000)throw Error('Choose a file up to 8 MB.');
    if(change.file?.length>140000)return window.GGSchools.queueOwned('homework',{homeworkId,attempt,change,revision,version},campusId,studentId);
    return enqueue({op:'homework',campusId,studentId,homeworkId,attempt,change,revision,version},'Homework '+change.action,owner());
  }
  function employeeLeave(leaveType,fromDate,toDate,totalDays,reason){
    const saved=shell.savedScreen(),p=saved?.transport?shell.getActiveProfile():session();
    if(!saved?.valid()||!p?.campusId||!shell.canUse('staff.leave.self','LEAVE_POLICY_MANAGEMENT')||
       !saved.record.value.balances.some(b=>b.leave_type===leaveType))throw Error('Connect to check your leave balance.');
    if(reason.length>500||totalDays>365||fromDate>toDate)throw Error('Check dates and keep the reason within 500 characters.');
    if(saved.transport)return saved.transport.queue('employeeLeave',{leaveType,fromDate,toDate,totalDays,reason});
    return enqueue({op:'employeeLeave',campusId:p.campusId,leaveType,fromDate,toDate,totalDays,reason},'My leave',owner());
  }
  function publishWork(payload){
    const {token,institutionId,campusId,sections,recipients,group,publishAt,status,homeworkId,revision,...assignment}=payload;
    const saved=shell.savedScreen(),p=saved?.transport?shell.getActiveProfile():session();
    if(!saved?.valid()||!can('manage_homework')||p?.roleCode!=='TEACHER'||institutionId!==p.tenantId||
      !campusId||p.campusId&&p.campusId!==campusId||!assignment.courseId||!assignment.sectionId)
      throw Error('Check your assigned campus and section.');
    if(homeworkId||revision!==undefined){
      if(!homeworkId||!Number.isInteger(revision)||revision<1||status!=='PUBLISHED'||sections?.length||publishAt)
        throw Error('Reopen this assignment before editing.');
      Object.assign(assignment,{homeworkId,revision});
    }
    if(recipients!==null&&recipients!==undefined){
      if(!Array.isArray(recipients)||!recipients.length||recipients.length>500)throw Error('Check the selected students.');
      assignment.recipients=recipients;
    }
    if(sections?.length)assignment.sections=sections;
    if(publishAt)assignment.publishAt=publishAt;
    if(saved.transport){
      const primary=saved.record.classes.find(c=>c.id===assignment.sectionId&&c.courseId===assignment.courseId);
      if(!primary||campusId!==saved.campusId||sections?.some(id=>!saved.record.classes.some(c=>
        c.id===id&&c.courseId===primary.courseId&&c.yearId===primary.yearId))||
        recipients?.some(id=>!primary.students?.some(s=>s.id===id)))throw Error('Check the class and recipients.');
      return saved.transport.queue('publishWork',{assignment});
    }
    if(assignment.attachments?.length||publishAt||sections?.length)
      return window.GGSchools.queueOwned('publishWork',{assignment},campusId);
    return enqueue({op:'publishWork',campusId,assignment},'Publish: '+assignment.title,owner());
  }
  function alertRead(items){
    const p=session();
    if(!p||p.roleCode.startsWith('COMPANY_')||!shell.canOpen('notifications_communication')||!items.length||items.length>100)throw Error();
    return enqueue({op:'alertRead',campusId:p.campusId||null,items},'Alerts',owner());
  }
  function chat(item){
    if(!['chat','chatRead'].includes(item.op)||!['PARENT','TEACHER'].includes(session()?.roleCode)||
       !shell.canUse('communication.family','COMMUNICATION_DIRECT_MESSAGE')||!shell.canOpen('notifications_communication'))throw Error();
    if(session().roleCode==='PARENT'){
      const studentId=JSON.parse(sync.identity())[6];
      const recipient=item.room.split(':')[2];
      if(!studentId||recipient&&studentId!==recipient)throw Error('Select the child for this conversation.');
      item={...item,studentId};
    }
    return enqueue(item,'Messages',owner());
  }
  const chatReceipt=()=>serial(valid=>flush(valid,null,true)).catch(()=>null);
  window.GGFlows={chatReceipt,chat,alertRead,capture,mount,selections,retry,whenIdle:()=>chain,panel,circular,notice,leave,homework,publishWork,employeeLeave,routes,summary:async()=>{
    const record=await sync.read(queue);
    const conflicts=blocked(record).length;
    return {count:(record?.review?0:record?.body?.items?.length||0)+conflicts,conflicts,review:!!record?.review,expires:record?.syncedAt+lifetime};
  }};
})();

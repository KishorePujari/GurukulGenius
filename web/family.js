window.GGFamily=async function(inbox){
  'use strict';
  const shell=window.GGShell,profile=shell.getActiveProfile(),sync=window.GGSync;
  const owner=sync?.identity(),saved=shell.savedScreen?.();
  const transport=saved?.transport;
  const child=owner&&profile.roleCode==='PARENT'?JSON.parse(owner)[6]:undefined;
  const epoch=localStorage.getItem('gg_read_epoch');
  const connected=()=>!transport&&(!saved||saved.verified)&&navigator.onLine;
  const valid=()=>epoch===localStorage.getItem('gg_read_epoch')&&owner===sync?.identity()&&profile.profileId===shell.getActiveProfile()?.profileId&&
    (!saved||saved.valid())&&shell.canUse('communication.family','COMMUNICATION_DIRECT_MESSAGE');
  if(!valid())return;
  const card=document.createElement('article');
  card.className='dash-card';
  card.id='familyChat';
  card.innerHTML=`
    <label hidden>Campus<select id="fcCampus"></select></label>
    <details hidden><summary>Message alerts</summary>
      <p>Private message alerts are required. Choose whether to receive class discussion alerts.</p>
      <label><input type="checkbox" id="fcGroups"> Class groups</label>
      <button class="pill" id="fcSave">Save choices</button>
    </details>
    <p role="status"></p>
    <div class="fc-layout">
      <aside aria-label="Chats">
        <div class="fc-line"><input type="search" placeholder="Search chats" aria-label="Search chats">
          <button class="pill" id="fcNew">New chat</button></div>
        <div id="fcFilters" class="fc-line"></div>
        <div id="fcRooms"></div>
      </aside>
      <div id="fcEmpty">Choose a chat or start a new one.</div>
      <section hidden>
        <div class="fc-line fc-title">
          <button id="fcBack" aria-label="Back to chats">&#8592;</button>
          <strong></strong>
          <button id="fcMenu" aria-expanded="false" aria-label="Chat options">&#8942;</button>
        </div>
        <div id="fcOptions" hidden>
          <button class="pill" data-key="pinned"></button>
          <button class="pill" data-key="muted"></button>
          <button class="pill" data-key="archived"></button>
          <button class="pill" id="fcReplies"></button>
        </div>
        <small id="fcAudience"></small>
        <div id="fcHistory">
          <button class="pill" id="fcOlder">Earlier messages</button>
          <ol aria-label="Message history"></ol>
        </div>
        <form>
          <button type="button" id="fcQuote" hidden></button>
          <input id="fcFile" type="file" hidden accept="image/jpeg,image/png,application/pdf,video/mp4,video/webm,audio/mp4,audio/webm,audio/ogg">
          <input id="fcVoice" type="file" hidden accept="audio/mp4,audio/webm,audio/ogg" capture>
          <button type="button" id="fcRemove" hidden></button>
          <div class="fc-line">
            <button type="button" id="fcAttach" aria-label="Attach file">+</button>
            <textarea rows="1" maxlength="3000" aria-label="Message" placeholder="Message"></textarea>
            <button type="button" id="fcMic" aria-label="Attach voice note"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/></svg></button>
            <button type="submit" class="pill primary">Send</button>
          </div>
        </form>
      </section>
    </div>`;
  const get=q=>card.querySelector(q),campus=get('#fcCampus'),status=get('[role=status]');
  const section=get('section'),form=get('form'),text=get('textarea'),file=get('#fcFile'),list=get('ol');
  const replies=get('#fcReplies'),older=get('#fcOlder'),history=get('#fcHistory'),search=get('[type=search]');
  let busy=false,rooms=[],selected='',before,open=false,filter='All',editable=false,replyTo,resource;
  const drafts=new Map(),reads=new Set();
  let pending=Promise.resolve(),timer;
  function persist(value){
    clearTimeout(timer);
    const key=resource,quote=replyTo;
    if(!owner||!key)return;
    pending=pending.then(async()=>{
      if(!valid())return;
      if(value)await sync.write(key,{text:value,replyTo:quote},8*3600000);
      else await (await sync.vault(key))?.remove();
    }).catch(()=>{status.textContent='Unable to save your draft. Keep this chat open.';});
  }
  text.oninput=()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>persist(text.value),400);
  };
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&selected)persist(text.value);
    else if(!document.hidden){refresh();watchReceipt();}
  });
  function historyKey(room,before){
    return 'family:history:'+campus.value+':'+room+(before?':before:'+before:'');
  }
  async function api(action,extra={},prefetch=false){
    if(!valid())throw Error('Please reopen Messages.');
    if(transport){
      const rows=saved.record.rows;
      if(action==='campuses')return {campuses:[{id:saved.campusId,name:profile.campusName||profile.tenantName}]};
      if(action==='rooms')return {rooms:rows.map(r=>({...r.room})),prefs:{groups:false},offline:true};
      const chat=rows.find(r=>r.room.room===selected);
      if(!chat||campus.value!==saved.campusId)throw Error('Conversation unavailable.');
      if(action==='history'){
        const paged=extra.before||chat.hasHistory===false;
        const messages=paged?await transport.history(selected,extra.before):chat.messages;
        return {offline:true,messages,more:messages.length===(paged?30:10),teacher:profile.roleCode==='TEACHER',
          replies:!chat.room.group||!!chat.room.replies};
      }
      if(action==='send'||action==='read'){
        await transport.queue(action==='send'?'chat':'chatRead',{room:selected,...extra});
        return {queued:true};
      }
      throw Error('Connect to continue.');
    }
    const readable=['campuses','rooms','history'].includes(action);
    const store=readable?shell.privateView('notifications_communication',action==='history'?
      historyKey(selected,extra.before):'family:'+action+(action==='campuses'?'':':'+campus.value)):null;
    const boundCampus=campus.value,boundRoom=selected;
    const currentRequest=()=>valid()&&boundCampus===campus.value&&boundRoom===selected;
    const payload={institutionId:profile.tenantId,campusId:campus.value||undefined,room:selected,...extra,
      ...(child?{studentId:child}:{})};
    const request=async header=>{
      const response=await fetch(shell.api('/family/'+action),{method:'POST',headers:{
        Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json',
        ...(header?{'X-GG-Rows':header}:{})
      },body:JSON.stringify(payload),cache:'no-store',redirect:'error'}).catch(()=>null);
      if(!response||response.status>=500||response.status===408)return {ok:false,offline:true};
      if([401,403].includes(response.status))return {ok:false,denied:true};
      return response.json();
    };
    const field=action==='rooms'?'rooms':action==='history'?'messages':null;
    if(store&&extra.before){
      const cached=await store.read().catch(()=>null);
      if(!currentRequest())throw Error('Please reopen Messages.');
      if(cached?.value&&connected())return cached.value;
    }
    const result=!connected()?null:field&&sync?.nativeRecords&&!extra.before?
      await sync.incremental('family/'+action,JSON.stringify([campus.value,action==='history'?selected:null,child]),
        field,request,()=>true):await request();
    if(!currentRequest())throw Error('Please reopen Messages.');
    if(!result||result.offline){
      if(prefetch)throw Error('History unavailable.');
      if(store){
        const copy=await store.read();
        if(!copy?.value||!currentRequest())throw Error('Connect to load this chat.');
        setTimeout(()=>card.remove(),Math.max(0,copy.expires-Date.now()));
        return {...copy.value,offline:true};
      }
      if(action==='send'&&extra.file&&window.GGSchools){
        const child=profile.roleCode==='PARENT'?JSON.parse(owner)[6]:undefined;
        if(child&&selected.split(':')[2]&&selected.split(':')[2]!==child)
          throw Error('Switch to the child for this conversation first.');
        await window.GGSchools.queueOwned('chat',{room:selected,...extra},campus.value,child,valid);
        return {queued:true};
      }
      if((action==='send'&&!extra.file||action==='read')&&window.GGFlows?.chat){
        await window.GGFlows.chat({op:action==='send'?'chat':'chatRead',campusId:campus.value,room:selected,...extra});
        return {queued:true};
      }
      throw Error('Connect to continue.');
    }
    if(result.denied){
      if(readable){card.replaceChildren('This conversation is no longer available.');shell.denySavedView?.();}
      throw Error('You no longer have access to this action.');
    }
    const out=result;
    if(!out.ok)throw Error(out.error==='Outside school messaging hours.'?'Please send during school messaging hours.':'Could not complete that action. Check your selection and try again.');
    if(store){
      const {openRoom,alertCampus,...snapshot}=out;
      await store.save(snapshot).catch(()=>{});
    }
    return out;
  }
  async function run(fn){
    if(busy||!valid())return;
    busy=true;campus.disabled=true;status.textContent='';
    card.setAttribute('aria-busy','true');
    try{await fn();}catch(e){status.textContent=e.message;}
    finally{busy=false;campus.disabled=false;card.removeAttribute('aria-busy');}
  }
  const make=(tag,value,cls)=>{
    const el=document.createElement(tag);
    if(value!=null)el.textContent=value;
    if(cls)el.className=cls;
    return el;
  };
  const day=t=>new Date(t).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
  const clock=t=>new Date(t).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
  const current=()=>rooms.find(r=>r.room===selected);
  function render(){
    const filters=get('#fcFilters'),box=get('#fcRooms');
    filters.replaceChildren();box.replaceChildren();
    for(const f of ['All','Unread','Groups','Private','Archived']){
      if(f==='Archived'&&!rooms.some(r=>r.archived)&&filter!==f)continue;
      const b=make('button',f,'pill');
      b.setAttribute('aria-pressed',String(filter===f));
      b.onclick=()=>{filter=f;render();};
      filters.append(b);
    }
    const q=search.value.toLocaleLowerCase().trim();
    const shown=rooms.filter(r=>(r.label+' '+(r.preview||'')).toLocaleLowerCase().includes(q)&&
      (filter==='New'?true:filter==='Archived'?r.archived:!r.archived&&
        (filter==='All'||(filter==='Unread'?r.unread:filter==='Groups'?r.group:!r.group))));
    if(filter==='New')box.append(make('h4','Start a conversation'));
    for(const r of shown){
      const b=make('button',null,'fc-room'),copy=make('span'),meta=make('span');
      b.setAttribute('aria-current',String(selected===r.room));
      const title=r.label.split(' / ').filter(Boolean);
      const name=r.group?title.slice(0,-1).join(' ')||r.label:
        profile.roleCode==='PARENT'?title[1]||r.label:title[0];
      const context=r.group?title.at(-1):title.filter((_,i)=>profile.roleCode==='PARENT'?i!==1:i!==0).join(' · ');
      const avatar=make('span',name.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase(),'fc-avatar');
      avatar.setAttribute('aria-hidden','true');
      if(!r.group&&profile.roleCode==='TEACHER'&&studentPhotos.has(r.room.split(':')[2])){
        const photo=studentPhotos.get(r.room.split(':')[2]);
        const img=make('img');img.alt='';img.loading='lazy';
        img.dataset.privateFile=photo.photo;img.dataset.school=profile.tenantId;img.dataset.photoVersion=photo.photoVersion;
        img.style.position='absolute';
        avatar.append(img);
        img.style.opacity='0';
        img.onload=()=>{img.style.opacity='1';};
      }
      copy.append(make('strong',name),make('small',context),make('span',r.preview?(r.mine?'You: ':'')+r.preview:r.group?'Class group':'Private chat'));
      if(r.sent)meta.append(make('small',day(r.sent)===day(Date.now())?clock(r.sent):day(r.sent)));
      if(r.pinned)meta.append(make('small','Pinned'));
      if(r.group&&r.muted)meta.append(make('small','Muted'));
      if(r.unread)meta.append(make('b',String(Number(r.unread))));
      b.append(avatar,copy,meta);
      b.onclick=()=>run(()=>choose(r));
      box.append(b);
    }
    if(!shown.length)box.append(make('p',filter==='Unread'?'No unread chats.':'No conversations found.'));
    window.dispatchEvent(new CustomEvent('gg:chat-count',{detail:{count:rooms.reduce((n,r)=>n+Number(r.unread||0),0)}}));
  }
  search.oninput=render;
  get('#fcNew').onclick=()=>{filter='New';search.value='';render();search.focus();};
  function quote(id,body){
    replyTo=id;
    get('#fcQuote').hidden=!id;
    get('#fcQuote').textContent=id?'Replying to: '+body.slice(0,80)+' ×':'';
  }
  function attachment(){
    get('#fcRemove').hidden=!file.files.length;
    get('#fcRemove').textContent=(file.files[0]?.name||'')+' ×';
  }
  function leave(){
    retryId=undefined;
    if(selected&&resource){
      persist(text.value);
      drafts.set(resource,{text:text.value,files:file.files,replyTo});
    }
    resource=undefined;selected='';form.reset();quote();attachment();
    list.replaceChildren();section.hidden=true;get('#fcEmpty').hidden=false;
    card.classList.remove('in-chat');get('#fcOptions').hidden=true;
    get('#fcMenu').setAttribute('aria-expanded','false');
    render();
  }
  get('#fcBack').onclick=()=>run(leave);
  async function download(id,target){
    const room=selected,site=campus.value;
    const current=()=>valid()&&room===selected&&site===campus.value&&target.isConnected;
    const store=sync?.nativeRecords&&window.GGData&&shell.privateView('notifications_communication',
      'chat-file:'+JSON.stringify([transport?.scope||'',site,room,id]));
    const copy=await store?.read().catch(()=>null);
    if(!current())return;
    const display=row=>{
      const host=document.createElement('div');
      target.after(host);
      window.GGData.attachment(host,row,()=>{},'Open saved file',{valid:current});
      host.querySelector('button')?.click();
    };
    for(const row of [copy?.value,transport?.file(room,id)]){
      if(row&&await window.GGData.intact(row,current))return display(row);
    }
    if(!current())return;
    const f=transport?await transport.download(room,id):(await api('file',{id})).file;
    if(!current())return;
    if(store&&f?.data){
      const row={id,revision:crypto.randomUUID()};
      await window.GGData.provision([row],[{id,media:'data:'+f.mime+';base64,'+f.data}],current,Date.now()).catch(()=>{});
      if(!current())return;
      if(row.file)await store.save(row).catch(()=>{});
      if(!current())return;
    }
    const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data),x=>x.charCodeAt(0))],{type:f.mime}));
    if(/^(video|audio|image)\//.test(f.mime)){
      const media=make(f.mime.startsWith('image')?'img':f.mime.split('/')[0]);
      media.src=url;media.controls=true;media.alt='Message attachment';target.after(media);
    }else{
      const a=make('a');a.href=url;a.download='school-message.pdf';a.click();
    }
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  let messages=[],offline=false,hours;
  let receiptTimer;
  // Check only the local worker receipt. A restored API tunnel does not fire "online".
  function watchReceipt(delay=1500){
    clearTimeout(receiptTimer);
    if(!window.GGBackground||document.hidden||!messages.some(m=>m.queued))return;
    receiptTimer=setTimeout(async()=>{
      if(!valid()||!card.isConnected||document.hidden||!selected)return;
      const ids=transport?transport.receipts():await window.GGFlows?.chatReceipt?.();
      if(!valid()||!selected)return;
      const receipts=transport?ids:[...ids||[],...window.GGSchools?.receipts()||[]];
      if(receipts?.length){
        for(const m of messages)if(m.queued&&receipts.includes(m.clientId))m.queued=false;
        const top=history.scrollTop;
        bubbles();history.scrollTop=top;
      }
      watchReceipt(Math.min(delay*2,30000));
    },delay);
  }
  function options(){
    const r=current();
    for(const b of card.querySelectorAll('[data-key]')){
      const key=b.dataset.key;
      b.hidden=offline||key==='muted'&&(!r.group||!editable);
      b.textContent=({pinned:['Pin','Unpin'],muted:['Mute','Unmute'],archived:['Archive','Unarchive']})[key][Number(!!r[key])];
      b.onclick=()=>run(async()=>{
        const r=current();
        const state={pinned:!!r.pinned,muted:r.group&&editable&&!!r.muted,archived:!!r.archived};
        state[key]=!state[key];
        await api('configure',state);
        Object.assign(r,state);
        if(key==='archived')leave();
        await load();
      });
    }
    get('#fcMenu').hidden=offline;
  }
  get('#fcMenu').onclick=()=>{
    const menu=get('#fcOptions');
    menu.hidden=!menu.hidden;get('#fcMenu').setAttribute('aria-expanded',String(!menu.hidden));
  };
  function bubbles(){
    list.replaceChildren();
    let last;
    for(const m of messages){
      if(m.sent&&day(m.sent)!==last)list.append(make('li',last=day(m.sent),'fc-day'));
      const row=make('li',null,m.mine?'mine':'received');
      if(!m.mine&&m.id)row.dataset.chatMessage=m.id;
      if(!m.mine&&current().group)row.append(make('strong',m.teacher?'Teacher':'Parent'));
      if(m.quote)row.append(make('blockquote',m.quote));
      row.append(make('p',m.body));
      if(m.mime){
        const button=make('button','Open '+m.mime.split('/')[1].toUpperCase(),'pill');
        button.onclick=()=>run(()=>download(m.id,button));row.append(button);
      }
      const footer=make('div',null,'fc-line');
      const receipt=m.queued?'Waiting to send':m.seen?'Read'+(m.total>1?' by '+m.seen+' of '+m.total:''):
        m.delivered?'Delivered'+(m.total>1?' to '+m.delivered+' of '+m.total:''):'Sent';
      footer.append(make('small',(m.sent?clock(m.sent):'')+(m.mine?' · '+receipt:'')));
      if(m.id&&!form.hidden){
        const b=make('button','Reply');b.onclick=()=>{quote(m.id,m.body);text.focus();};footer.append(b);
      }
      row.append(footer);list.append(row);
    }
    if(!messages.length)list.append(make('li',transport&&current()?.latest?'Connect to view earlier messages.':'No messages yet.','fc-day'));
  }
  let prefetching;
  async function earlierPages(room,site,cursor){
    if(prefetching||!sync?.nativeRecords||transport||navigator.connection?.saveData)return;
    prefetching=true;
    try{
      for(let n=1;connected()&&valid()&&room===selected&&site===campus.value&&!document.hidden&&!navigator.connection?.saveData;n++){
        const page=await api('history',{before:cursor},true);
        const next=page.messages.at(-1)?.id;
        if(page.messages.length!==30||!/^[1-9]\d{0,17}$/.test(next)||BigInt(next)>=BigInt(cursor))return;
        cursor=next;
        if(n%4===0)await new Promise(done=>setTimeout(done,250));
      }
    }finally{prefetching=false;}
  }
  async function show(earlier=false,refreshing=false){
    const r=current();
    if(!r)return;
    const out=await api('history',{before:earlier?before:undefined});
    if(!valid()||current()!==r)return;
    if(earlier&&out.messages.some(m=>messages.some(existing=>existing.id===m.id)))throw Error('Check the latest messages before loading more.');
    const height=history.scrollHeight,top=history.scrollTop;
    const bottom=height-top-history.clientHeight<50;
    offline=!!out.offline;open=out.replies;
    section.hidden=false;get('#fcEmpty').hidden=true;card.classList.add('in-chat');
    get('.fc-title strong').textContent=r.label.replaceAll(' / ',' · ');
    replies.hidden=offline||!r.group||!out.teacher;
    replies.textContent=open?'Close parent replies':'Allow parent replies';
    get('#fcAudience').textContent=r.group?(open?'Shared with all linked families. Keep personal details private.':'Only the teacher can post.'):'Private chat';
    if(!out.teacher&&hours?.opens)get('#fcAudience').textContent+=' · Messaging hours: '+hours.opens+' to '+hours.closes+' ('+hours.timezone+')';
    form.hidden=!open&&!out.teacher;
    get('#fcMic').hidden=get('#fcAttach').hidden=offline&&!transport&&!window.GGSchools;
    const incoming=out.messages.slice().reverse();
    const start=refreshing&&incoming.length&&incoming[0].id?messages.findIndex(m=>m.id===incoming[0].id):-1;
    if(start<=0){
      older.hidden=transport?!out.more:out.messages.length<30;
      before=out.messages.at(-1)?.id;
    }
    messages=earlier?[...incoming,...messages]:start>0?[...messages.slice(0,start),...incoming]:incoming;
    if(!earlier&&owner){
      const queued=transport?{body:{items:await transport.pending()}}:await sync.read('workflow-pending').catch(()=>null);
      const outgoing=transport?[]:await window.GGSchools?.ownedJobs().catch(()=>[])||[];
      if(!valid())return;
      for(const item of [...(queued?.review?[]:queued?.body?.items||[]),...outgoing.map(j=>j.chat).filter(Boolean)]){
        if(item.op==='chat'&&item.campusId===campus.value&&item.room===selected&&!messages.some(m=>m.clientId===item.clientId))
          messages.push({mine:true,queued:true,body:item.text,sent:item.recorded,clientId:item.clientId});
      }
    }
    options();bubbles();watchReceipt();
    if(!out.offline&&!older.hidden&&before&&!refreshing)void earlierPages(selected,campus.value,before).catch(()=>{});
    history.scrollTop=earlier?history.scrollHeight-height:refreshing&&!bottom?top:history.scrollHeight;
    const ids=incoming.filter(m=>!m.mine&&m.id&&!reads.has(m.id)).map(m=>m.id);
    if(ids.length&&(!transport||r.unread)&&!document.hidden&&(!refreshing||bottom)){
      await api('read',{ids});
      ids.forEach(id=>reads.add(id));
      r.unread=Math.max(0,Number(r.unread||0)-ids.length);render();
    }
    if(!document.hidden&&valid()&&current()===r){
      const alerts=incoming.filter(m=>!m.mine&&m.alertId&&reads.has(m.id)).map(m=>m.alertId);
      if(!transport&&alerts.length)void window.GGDevice?.dismissMessages?.(alerts).catch(()=>{});
    }
  }
  async function choose(r){
    leave();selected=r.room;
    await show();
    resource='family:'+(transport?transport.scope+':':'')+campus.value+':'+selected;
    await pending;
    const draft=drafts.get(resource)||(owner&&await sync.read(resource).catch(()=>null));
    if(draft&&valid()&&!form.hidden){
      text.value=draft.text||'';
      if(draft.files)file.files=draft.files;
      attachment();
      const m=messages.find(x=>x.id&&x.id===draft.replyTo);
      if(m)quote(m.id,m.body);
    }
    render();
  }
  async function load(update=false,alertThread){
    const previous=current();
    const out=await api('rooms',{alertThread:alertThread||target});
    if(!out.offline){alertThread=alertThread||target;target=undefined;}
    if(!valid())return;
    rooms=out.rooms.filter(r=>!child||transport||!r.room.split(':')[2]||r.room.split(':')[2]===child);
    hours=out.hours;
    editable=!!out.alertsEditable&&!out.offline;
    get('details').hidden=!editable||location.hash!=='#preferences';
    get('#fcGroups').checked=out.prefs.groups;
    if(selected&&!current())leave();
    if(current())options();
    render();
    if(alertThread&&!out.offline&&out.openRoom){
      const target=rooms.find(r=>r.room===out.openRoom);
      if(target)await choose(target);
    }
    if(update&&current()&&(previous?.latest!==current().latest||!document.hidden))await show(false,true);
    const receipts=rooms.filter(r=>r.unread&&r.latest&&!r.mine&&!delivered.has(r.latest))
      .slice(0,100).map(r=>({room:r.room,id:r.latest}));
    if(!out.offline&&receipts.length){
      receipts.forEach(r=>delivered.add(r.id));
      void api('delivered',{receipts}).catch(()=>receipts.forEach(r=>delivered.delete(r.id)));
    }
  }
  const delivered=new Set(),studentPhotos=new Map();
  async function upload(f){
    if(/^image\/(jpeg|png)$/.test(f.type)&&f.size>300000&&window.createImageBitmap){
      const img=await createImageBitmap(f);
      const canvas=make('canvas'),scale=Math.min(1,1600/Math.max(img.width,img.height));
      canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
      const smaller=await new Promise(resolve=>canvas.toBlob(resolve,f.type,.82));
      if(smaller&&smaller.size<f.size)f=smaller;
    }
    if(f.size>8388608)throw Error('Choose a file up to 8 MB.');
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=()=>reject(Error('Unable to read file.'));reader.readAsDataURL(f);
    });
    return {mime:f.type,data};
  }
  get('#fcAttach').onclick=()=>file.click();
  get('#fcMic').onclick=()=>get('#fcVoice').click();
  get('#fcVoice').onchange=e=>{
    if(e.target.files.length){file.files=e.target.files;attachment();}
  };
  file.onchange=attachment;
  get('#fcRemove').onclick=()=>{file.value='';attachment();};
  get('#fcQuote').onclick=()=>quote();
  let retryId;
  form.oninput=()=>{retryId=undefined;};
  form.onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const f=file.files[0],body=text.value.trim()||(f?'Attachment':'');
      if(!body)throw Error('Enter a message.');
      text.disabled=true;form.querySelector('[type=submit]').disabled=true;
      try{
        const payload={text:body,clientId:retryId??=crypto.randomUUID(),replyTo};
        if(f)payload.file=await upload(f);
        const result=await api('send',payload);
        retryId=undefined;quote();persist('');form.reset();attachment();drafts.delete(resource);
        if(result.queued){
          messages.push({mine:true,queued:true,body,sent:Date.now(),clientId:payload.clientId});bubbles();
          history.scrollTop=history.scrollHeight;watchReceipt();
        }else{await show(false,true);await load();}
      }finally{text.disabled=false;form.querySelector('[type=submit]').disabled=false;}
    });
  };
  campus.onchange=()=>run(async()=>{leave();rooms=[];render();await load();});
  older.onclick=()=>run(()=>show(true));
  replies.onclick=()=>run(async()=>{await api('discussion',{replies:!open});await show();});
  get('#fcSave').onclick=()=>run(async()=>{
    await api('preferences',{direct:true,groups:get('#fcGroups').checked});
    status.textContent='Message alerts saved.';
  });
  let refreshTimer;
  if(transport)transport.refreshChats=async rows=>{
    if(!valid())return;
    saved.record.rows=rows;
    if(busy)return refresh();
    await run(()=>load(true));
  };
  function refresh(){
    clearTimeout(refreshTimer);
    if((!saved||saved.verified||transport)&&!document.hidden&&card.isConnected)refreshTimer=setTimeout(()=>{
      if(busy)return refresh();
      void run(()=>load(true));
    },450);
  }
  window.addEventListener('gg:inbox-changed',refresh);
  async function reconnect(){
    if(transport)return;
    if(!valid()||document.hidden||!navigator.onLine)return;
    if(saved?.verified)return refresh();
    if(saved){
      if(busy||file.files.length)return;
      if(resource)persist(text.value);
      await pending;
      await window.GGFlows?.whenIdle();
      if(valid()&&saved.verified===undefined)await shell.recoverDashboard?.();
    }else refresh();
  }
  window.addEventListener('online',reconnect);
  function resumeHistory(){
    if(!transport&&valid()&&selected&&before&&!older.hidden&&!document.hidden&&connected())
      void earlierPages(selected,campus.value,before).catch(()=>{});
  }
  window.addEventListener('online',resumeHistory);
  document.addEventListener('visibilitychange',resumeHistory);
  window.addEventListener('gg:unlocked',reconnect);
  if(saved)window.addEventListener('gg:inbox-changed',reconnect);
  inbox.after(card);
  let target;
  shell.onVerified?.(async()=>{
    if(!saved||transport||!valid())return;
    if(busy)return refresh();
    await run(async()=>{
      const {campuses,alertCampus}=await api('campuses',{alertThread:target});
      if(!valid())return;
      const next=alertCampus||campus.value;
      if(!campuses.some(c=>c.id===next))return card.replaceChildren('Select an available campus.');
      campus.replaceChildren(...campuses.map(c=>new Option(c.name,c.id)));
      campus.value=next;
      campus.parentElement.hidden=campuses.length===1;
      await load(true,target);
      target=undefined;
    });
  });
  await run(async()=>{
    const url=new URL(location.href);
    const tap=url.searchParams.get('alertThread');
    const alertThread=/^[a-f0-9-]{36}$/i.test(tap||'')?tap:undefined;
    if(!connected())target=alertThread;
    if(tap){
      url.searchParams.delete('alertThread');
      window.history.replaceState(null,'',url.href);
    }
    const {campuses,alertCampus}=await api('campuses',{alertThread});
    if(!campuses.length)return card.replaceChildren('No conversations available.');
    if(location.hash==='#preferences')get('details').open=true;
    for(const x of campuses)campus.add(new Option(x.name,x.id));
    campus.parentElement.hidden=campuses.length===1;
    if(campuses.some(x=>x.id===profile.campusId))campus.value=profile.campusId;
    if(alertThread&&campuses.some(x=>x.id===alertCampus))campus.value=alertCampus;
    if(!transport&&profile.roleCode==='TEACHER'&&owner&&shell.canSync?.('attendance_take')){
      const roster=await sync.read('teacher-directory').catch(()=>null);
      if(valid()&&roster?.institutionId===profile.tenantId&&roster.profileId===profile.profileId&&roster.expires>Date.now())for(const group of roster.classes||[]){
        for(const student of group.students||[])if(student.photo&&student.photoVersion)studentPhotos.set(student.id,student);
      }
    }
    await load(false,alertThread);
  });
};

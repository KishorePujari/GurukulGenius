window.GGFamily=async function(inbox){
  'use strict';
  const shell=window.GGShell,profile=shell.getActiveProfile();
  const card=document.createElement('article');
  card.className='dash-card dash-card-primary';
  card.id='familyChat';
  card.innerHTML=`
    <style>
      #familyChat{min-width:0;grid-column:1/-1}
      #familyChat [hidden]{display:none!important}
      #familyChat .controls{display:flex;flex-wrap:wrap;gap:.6rem;align-items:center}
      #familyChat select,#familyChat textarea,#familyChat input{max-width:100%;box-sizing:border-box}
      #familyChat select,#familyChat textarea{width:100%;min-height:44px}
      #familyChat input[type=checkbox]{display:inline-block;width:18px;height:18px;min-height:0;vertical-align:middle}
      #familyChat button,#familyChat summary{min-height:42px;cursor:pointer}
      #familyChat summary{line-height:42px}
      #familyChat ol{list-style:none;max-height:24rem;overflow:auto;padding:0;margin:.7rem 0}
      #familyChat li{width:fit-content;max-width:86%;padding:.7rem 1rem;border:1px solid #8099b960;border-radius:15px;margin:.45rem 0;overflow-wrap:anywhere}
      #familyChat li.mine{margin-left:auto;background:#357aff16}
      #familyChat li p{white-space:pre-wrap;margin:.3rem 0}
      #familyChat form{display:grid;gap:.6rem}
      #familyChat [role=status]:empty{display:none}
    </style>
    <div class="dash-card-head"><h3>Family conversations</h3><button class="pill" id="fcRefresh">Refresh</button></div>
    <label hidden>Campus<select id="fcCampus"></select></label>
    <details><summary>Message alerts</summary><div class="controls">
      <label><input type="checkbox" id="fcDirect"> Private messages</label>
      <label><input type="checkbox" id="fcGroups"> Class groups</label>
      <button class="pill" id="fcSave">Save alerts</button>
    </div><p>Applies to this campus. Your Direct Message notification settings also apply.</p></details>
    <label>Conversation<select id="fcRoom"></select></label>
    <section hidden>
      <p id="fcAudience"></p>
      <button id="fcReplies" class="pill"></button>
      <button id="fcOlder" class="pill">Earlier messages</button>
      <ol aria-label="Message history"></ol>
      <form>
        <label>Message<textarea required rows="3" maxlength="3000" placeholder="Write a message"></textarea></label>
        <div class="controls"><label>JPEG, PNG or PDF (2 MB)<br><input type="file" accept="image/jpeg,image/png,application/pdf"></label>
        <button class="pill primary">Send</button></div>
      </form>
    </section>
    <p role="status"></p>`;
  const get=q=>card.querySelector(q),campus=get('#fcCampus'),room=get('#fcRoom'),status=get('[role=status]');
  const section=get('section'),form=get('form'),text=get('textarea'),file=get('[type=file]'),list=get('ol');
  const replies=get('#fcReplies'),older=get('#fcOlder');
  let busy=false,rooms=[],selected='',before,open=false;
  const drafts=new Map();
  const sync=window.GGSync,owner=sync?.identity();
  const saved=shell.savedScreen?.();
  if(saved){
    get('#fcRefresh').hidden=true;
    file.closest('label').hidden=true;
    form.querySelector('button').textContent='Save draft';
  }
  let pending=Promise.resolve(),timer,resource;
  function persist(value){
    clearTimeout(timer);
    const key=resource;
    if(!owner||!key)return;
    pending=pending.then(async()=>{
      if(sync.identity()===owner&&(!saved||saved.valid()))await sync.write(key,{text:value},value?8*3600000:1);
    }).catch(()=>{status.textContent='Local draft storage unavailable. Keep this conversation open.';});
  }
  text.oninput=()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>persist(text.value),400);
  };
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&selected&&text.value)persist(text.value);
  });
  async function api(action,extra={}){
    const readable=['campuses','rooms','history'].includes(action);
    const store=readable?shell.privateView?.('notifications_communication','family:'+action+
      (action==='campuses'?'':':'+campus.value)+(action==='history'?':'+selected:'')):null;
    if(saved){
      const copy=await store?.read();
      if(!copy?.value||!saved.valid())throw Error('Connect to load this conversation.');
      setTimeout(()=>card.remove(),Math.max(0,copy.expires-Date.now()));
      return copy.value;
    }
    const res=await fetch(shell.api('/family/'+action),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'
    },body:JSON.stringify({institutionId:profile.tenantId,campusId:campus.value||undefined,room:selected,...extra})});
    if([401,403].includes(res.status)&&store?.valid())shell.denySavedView?.();
    if(action==='campuses'&&res.status===403)return {campuses:[]};
    const out=await res.json();
    if(!out.ok)throw new Error(out.error||'Unable to load messages.');
    if(store&&!extra.before){
      const value=action==='campuses'?{campuses:out.campuses.map(({id,name})=>({id,name}))}:
        action==='rooms'?{prefs:{},rooms:out.rooms.map(({room,label,group})=>({room,label,group}))}:
        {teacher:out.teacher,replies:out.replies,messages:out.messages.map(({mine,teacher,sent,seen,total,body})=>({mine,teacher,sent,seen,total,body}))};
      await store.save(value).catch(()=>{});
    }
    return out;
  }
  async function run(fn){
    if(busy)return;
    busy=true;status.textContent='';
    const controls=card.querySelectorAll('button,select,input,textarea');
    controls.forEach(x=>x.disabled=true);
    try{await fn();}catch(e){status.textContent=e.message;}
    finally{busy=false;controls.forEach(x=>x.disabled=false);}
  }
  function remember(){
    if(selected)persist(text.value);
    resource=undefined;
    if(selected)drafts.set(selected,{text:text.value,files:file.files});
    form.reset();selected='';section.hidden=true;list.replaceChildren();
  }
  async function download(id){
    const {file:f}=await api('file',{id});
    const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data),x=>x.charCodeAt(0))],{type:f.mime}));
    const a=document.createElement('a');
    a.href=url;a.download='school-message-'+id+'.'+f.mime.split('/')[1];a.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function show(earlier=false){
    const current=rooms.find(x=>x.room===selected);
    if(!current)return;
    const out=await api('history',{before:earlier?before:undefined});
    open=out.replies;
    section.hidden=false;
    replies.hidden=!!saved||!current.group||!out.teacher;
    replies.textContent=open?'Close parent replies':'Allow parent replies';
    get('#fcAudience').textContent=current.group?
      'Shared with the teacher and all linked families in this section. '+(open?'Keep personal details private.':'Only the teacher can post.'):
      'Private conversation between this parent and teacher.';
    form.hidden=!open&&!out.teacher;
    older.hidden=!!saved||out.messages.length<30;
    before=out.messages.at(-1)?.id;
    if(!earlier)list.replaceChildren();
    const height=list.scrollHeight;
    for(const msg of out.messages){
      const row=document.createElement('li'),meta=document.createElement('small'),body=document.createElement('p');
      if(msg.mine)row.className='mine';
      meta.textContent=(msg.mine?'You':msg.teacher?'Teacher':'Parent')+' · '+new Date(msg.sent).toLocaleString()+
        (msg.mine?' · Read by '+msg.seen+' of '+msg.total:'');
      body.textContent=msg.body;row.append(meta,body);
      if(msg.mime){
        const button=document.createElement('button');button.className='pill';
        button.textContent='Download '+msg.mime.split('/')[1].toUpperCase();
        button.onclick=()=>run(()=>download(msg.id));row.append(button);
      }
      list.prepend(row);
    }
    if(!list.children.length)list.textContent='No messages yet.';
    list.scrollTop=earlier?list.scrollHeight-height:list.scrollHeight;
    const ids=out.messages.filter(x=>!x.mine).map(x=>x.id);
    if(!saved&&ids.length&&!document.hidden)await api('read',{ids});
    if(!earlier&&older.hidden&&!document.hidden)room.selectedOptions[0].textContent=label(current);
  }
  const label=x=>(x.group?'Class group: ':'Private: ')+x.label;
  async function choose(){
    remember();selected=room.value;
    if(!selected)return;
    resource='family:'+campus.value+':'+selected;
    const draft=drafts.get(selected);
    await show();
    if(draft){text.value=draft.text;file.files=draft.files;}
    else if(owner&&sync.identity()===owner&&!form.hidden){
      await pending;
      const local=await sync.read(resource).catch(()=>null);
      if(local?.text){text.value=local.text;status.textContent='Restored unsent text from this device. Reattach any files before sending.';}
    }
  }
  async function load(keep=false){
    const previous=selected;
    remember();room.replaceChildren();
    const out=await api('rooms');
    rooms=out.rooms;
    get('#fcDirect').closest('details').hidden=!out.alertsEditable;
    get('#fcDirect').checked=out.prefs.direct;get('#fcGroups').checked=out.prefs.groups;
    room.add(new Option(rooms.length?'Choose a conversation':'No linked conversations on this campus',''));
    for(const x of rooms)room.add(new Option((x.unread?'Unread · ':'')+label(x),x.room));
    if(keep&&rooms.some(x=>x.room===previous)){room.value=previous;await choose();}
  }
  form.onsubmit=e=>{
    e.preventDefault();
    if(saved){
      if(!saved.valid()||!resource)return;
      status.textContent='Draft saved on this device. Reconnect to send.';
      persist(text.value);
      return;
    }
    run(async()=>{
      const f=file.files[0],payload={text:text.value};
      if(!text.value.trim())throw new Error('Enter a message.');
      if(f){
        if(f.size>2097152)throw new Error('Choose a file up to 2 MB.');
        const data=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result.split(',')[1]);
          reader.onerror=()=>reject(new Error('Unable to read file.'));reader.readAsDataURL(f);
        });
        payload.file={mime:f.type,data};
      }
      await api('send',payload);persist('');form.reset();drafts.delete(selected);
      await show();
    });
  };
  campus.onchange=()=>run(()=>load());
  room.onchange=()=>run(choose);
  older.onclick=()=>run(()=>show(true));
  replies.onclick=()=>run(async()=>{await api('discussion',{replies:!open});await show();});
  get('#fcRefresh').onclick=()=>run(()=>load(true));
  get('#fcSave').onclick=()=>run(async()=>{
    await api('preferences',{direct:get('#fcDirect').checked,groups:get('#fcGroups').checked});
    status.textContent='Message alerts saved.';
  });
  await run(async()=>{
    const {campuses}=await api('campuses');
    if(!campuses.length)return;
    inbox.after(card);
    if(location.hash==='#preferences')get('details').open=true;
    for(const x of campuses)campus.add(new Option(x.name,x.id));
    campus.parentElement.hidden=campuses.length===1;
    if(campuses.some(x=>x.id===profile.campusId))campus.value=profile.campusId;
    await load();
  });
};

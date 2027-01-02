(function(){
  'use strict';
  const sync=window.GGSync;
  const shell=window.GGShell;
  const lifetime=8*60*60*1000;
  const draftLifetime=sync.mobile?7*24*60*60*1000:lifetime;
  const retention=(scope,record)=>scope && record?.value?.action==='save'?draftLifetime:lifetime;
  function trace(event){
    if (window.GGNative?.supportsOfflineJobs) console.info('GGSync:'+event);
  }
  function button(label,handler){
    const b=document.createElement('button');
    b.className='pill';
    b.type='button';
    b.textContent=label;
    b.onclick=handler;
    return b;
  }

  function draftScope(kind,institutionId){
    const profile=shell.workspaceOwner?.()||shell.getActiveProfile();
    const scope={kind,institutionId:institutionId||profile.tenantId,profileId:profile.profileId,campusId:profile.campusId||undefined};
    if(scope.institutionId!==profile.tenantId) delete scope.campusId;
    return scope;
  }

  function draftKey(scope){return 'draft:'+JSON.stringify(scope);}
  const attendance='attendance-pending';
  const pending=new Map();
  const marker='gg_pending_web';
  let ownerKey,notice,expiryTimer,indexWrites=Promise.resolve();
  function warn(event){
    if (!pending.size || ownerKey!==sync.identity()) return;
    event.preventDefault();
    event.returnValue='';
  }
  function stopRecovery(){
    clearTimeout(expiryTimer);
    window.removeEventListener('beforeunload',warn);
    window.removeEventListener('online',reconnect);
    window.removeEventListener('offline',render);
    notice?.remove();
    notice=null;
    pending.clear();
    ownerKey=null;
    try {sessionStorage.removeItem(marker);} catch (_) {}
  }
  function moduleFor(key){
    if (key===attendance) return {label:'Attendance',page:'attendance_take'};
    const scope=JSON.parse(key.slice(6));
    return scope.kind==='homework'?{scope,label:'Homework',page:'manage_homework'}:
      {scope,label:'Communication',page:'notifications_communication'};
  }
  function permitted(key){
    const {scope,page}=moduleFor(key);
    const profile=shell.getActiveProfile();
    return (!shell.canSync || shell.canSync(page)) && (!scope ||
      (scope.profileId===profile?.profileId && scope.institutionId===profile.tenantId));
  }
  function render(){
    if (!pending.size || ownerKey!==sync.identity()) return stopRecovery();
    if (!notice) {
      notice=document.createElement('aside');
      notice.id='webPendingWork';
      notice.setAttribute('aria-label','Unsynced work');
      notice.setAttribute('aria-live','polite');
      (document.querySelector('.dash-main')||document.body).prepend(notice);
    }
    notice.replaceChildren();
    for (const [key,entry] of pending) {
      const {label,page}=moduleFor(key);
      const row=document.createElement('div');
      const text=document.createElement('span');
      const canRetry=permitted(key) && !entry.blocked;
      text.textContent=label+': '+(!canRetry?'Review required.':entry.failed?'Save failed.':'Waiting to sync.')+' Keep this tab open.';
      row.append(text);
      if (canRetry && navigator.onLine) {
        const action=button('Retry',()=>recover(key));
        action.disabled=entry.busy;
        action.setAttribute('aria-label','Retry '+label);
        row.append(action);
      }
      if (permitted(key) && !location.pathname.endsWith('/'+page+'.html')) {
        const link=document.createElement('a');
        link.href='./'+page+'.html';
        link.textContent='Review';
        row.append(link);
      }
      notice.append(row);
    }
  }
  function persistIndex(){
    if (!pending.size) return stopRecovery();
    const owner=ownerKey;
    sessionStorage.setItem(marker,'1');
    window.addEventListener('beforeunload',warn);
    window.addEventListener('online',reconnect);
    window.addEventListener('offline',render);
    clearTimeout(expiryTimer);
    const times=[...pending.values()].map(entry=>entry.expires);
    expiryTimer=setTimeout(()=>{
      for (const [key,item] of pending) if (item.expires<=Date.now()) pending.delete(key);
      void persistIndex();
    },Math.max(1,Math.min(...times)-Date.now()));
    render();
    // Only a flag lives in sessionStorage. The resource keys are encrypted like the work itself.
    indexWrites=indexWrites.catch(()=>{}).then(async()=>{
      if (owner!==ownerKey || owner!==sync.identity() || !pending.size) return;
      await sync.write('web-outbox-index',{keys:[...pending.keys()]},lifetime);
    });
    return indexWrites;
  }
  function track(key,value,expires){
    if (sync.mobile || !sync.identity()) return;
    if (ownerKey && ownerKey!==sync.identity()) stopRecovery();
    if (value.item || value.value?.action) {
      ownerKey=sync.identity();
      pending.set(key,{expires,failed:!!value.failed,blocked:!!(value.conflict||value.error)});
    } else if (!pending.delete(key)) return;
    return persistIndex();
  }
  async function recover(key){
    const entry=pending.get(key);
    const owner=ownerKey;
    if (!entry || entry.blocked || entry.busy || !navigator.onLine || !permitted(key) || ownerKey!==sync.identity()) return;
    entry.busy=true;
    render();
    try {
      const result=await retry(moduleFor(key).scope);
      if (!result && entry===pending.get(key)) {
        pending.delete(key);
        await persistIndex();
      }
      if (result && owner===sync.identity()) {
        window.dispatchEvent(new CustomEvent('gg:web-retry',{detail:{key,result}}));
      }
    } catch {entry.failed=true;}
    finally {entry.busy=false;render();}
  }
  function reconnect(){
    render();
    for (const key of pending.keys()) void recover(key);
  }
  async function resumeRecovery(){
    const owner=sync.identity();
    if (!owner || sync.mobile || !sessionStorage.getItem(marker) || ownerKey===owner) return;
    const index=await sync.read('web-outbox-index');
    for (const key of index?.keys||[]) {
      const value=await sync.read(key);
      if (owner!==sync.identity()) return;
      if (value?.item || value?.value?.action) {
        ownerKey=owner;
        pending.set(key,{expires:value.syncedAt+lifetime,failed:!!value.failed,blocked:!!(value.error||value.conflict)});
      }
    }
    if (owner!==sync.identity()) return;
    await persistIndex();
    if (navigator.onLine) {
      for (const [key,entry] of pending) {
        if (!entry.failed && !location.pathname.endsWith('/'+moduleFor(key).page+'.html')) void recover(key);
      }
    }
  }
  function job(scope,record){
    const body=scope?{...scope,...record.value}:record.item?.payload;
    const id=scope?record.value?.revision||record.value?.expected:body?.requestId;
    if (!id || !body || body.profileId!==shell.getActiveProfile()?.profileId ||
        body.institutionId!==shell.getActiveProfile()?.tenantId || (scope && !record.value?.action)) return;
    return {kind:scope?.kind||'attendance',id,body};
  }
  async function background(scope,record,op,userSave=false){
    if (!sync.mobile || !window.GGBackground || !record || !sync.identity()) return;
    const item=job(scope,record);
    if (!item) {trace('scope-mismatch');return;}
    const {kind,id,body}=item;
    if(op!=='queue' && op!=='restore') return window.GGBackground({op,kind,id});
    const result=await window.GGBackground({op,kind,id,...(userSave?{userSave:true}:{}),expires:record.expires??record.syncedAt+retention(scope,record),
      root:window.GG_CONFIG.API_ROOT,body:{...body,token:shell.getSessionToken()}});
    if (!['pending','ok','conflict','blocked','occupied','auth'].includes(result)) trace('handoff-unconfirmed');
    return result;
  }
  async function recoverMobileDrafts(){
    const owner=sync.identity();
    if (!owner || !sync.mobile || !window.GGBackground) return;
    for (const kind of ['homework','message','attendance']) {
      if(sync.identity()!==owner)return;
      try{await recoverKind(kind,owner);}
      catch{trace('recovery-deferred');}
    }
  }
  async function recoverKind(kind,owner){
      const scope=kind==='attendance'?null:draftScope(kind),key=scope?draftKey(scope):attendance;
      if (!permitted(key)) return;
      const record=await sync.read(key);
      if (sync.identity()!==owner) return;
      if (!record || !job(scope,record) || record.conflict || record.error) return;
      const status=await background(scope,record,'status');
      if (!['missing','auth'].includes(status)) return;
      const latest=await sync.read(key);
      if (sync.identity()===owner && latest && !latest.conflict && !latest.error &&
          job(scope,latest)?.id===job(scope,record)?.id) await background(scope,latest,status==='auth'?'queue':'restore');
  }
  async function reconcile(scope){
    if (!sync.mobile || !window.GGBackground) return;
    const store=await sync.vault(scope?draftKey(scope):attendance);
    const previous={};
    const record=await store?.read(previous);
    if (!record || record.conflict || record.error) return;
    const status=await background(scope,record,'status');
    if (!['ok','conflict','blocked'].includes(status)) return;
    const next=status==='ok'?confirmed(scope,record):{...record,conflict:status==='conflict',failed:true,
      error:status==='conflict'?'Review the changes before saving again.':'Couldn’t sync. Check that you still have permission to save this work.'};
    await store.save(next,lifetime,previous);
    if (status==='ok' || !scope) await background(scope,record,'cancel');
  }
  function confirmed(scope,record){
    const next={syncedAt:Date.now(),lastSync:Date.now()};
    if (scope) next.value=record.value.action==='clear'?null:{revision:record.value.revision,fields:record.value.fields};
    return next;
  }
  const attempts=new Map();
  function retry(scope){
    const key=scope?draftKey(scope):attendance;
    if (attempts.has(key)) return attempts.get(key);
    const task=attempt(scope).finally(()=>attempts.delete(key));
    attempts.set(key,task);
    return task;
  }
  async function attempt(scope){
    const owner=sync.identity();
    await reconcile(scope);
    const store=await sync.vault(scope?draftKey(scope):attendance);
    const previous={};
    const record=await store?.read(previous);
    const action=scope?record?.value?.action:record?.item;
    if (!owner || !action || owner!==sync.identity() || !navigator.onLine || record.conflict || record.error) return record;
    const payload=scope?{...scope,...record.value}:record.item.payload;
    const profile=shell.getActiveProfile();
    if (profile?.profileId!==payload.profileId || (!scope && profile.tenantId!==payload.institutionId)) return record;
    const url=scope?'/sync-telemetry/draft':'/attendance/sessions/upsert';
    const out=await shell.postJson(shell.api(url),{...payload,token:shell.getSessionToken()})
      .catch(()=>({ok:false,offline:true}));
    if (owner!==sync.identity()) return;
    let next;
    const retryable=out?.offline || out?.retryable || out?.error==='Profile unavailable' || typeof out?.ok!=='boolean';
    if (out?.ok===true) {
      next=confirmed(scope,record);
    } else {
      next={...record,conflict:!!out?.conflict,failed:!out?.offline};
      if (!retryable && !out?.conflict) next.error=out?.error||'Review required.';
    }
    await store.save(next,lifetime,previous);
    await background(scope,record,retryable?'queue':scope && record.value.action==='save' && !out?.ok?'review':'cancel');
    return next;
  }

  function draft(kind,anchor,institutionId,controls,beforeField,afterRestore){
    const owner=sync.identity();
    if (!owner || !crypto.subtle || !window.indexedDB) return;
    const scope=draftScope(kind,institutionId);
    const selected=shell.savedScreen?.();
    const local=selected?.transport;
    const resource=local?'draft:school:'+JSON.stringify([local.scope,kind]):draftKey(scope);
    const bar=document.createElement('div');
    bar.style.cssText='display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;grid-column:1/-1';
    const msg=document.createElement('span');
    msg.setAttribute('role','status');
    anchor.before(bar);
    const fields=controls.filter(Boolean);
    const capture=()=>Object.fromEntries(fields.map(f=>[f.id||f.name+':'+f.value,
      f.type==='checkbox'?String(f.checked):f.multiple?Array.from(f.selectedOptions,o=>o.value).join(','):f.value]));
    const valid=()=>owner===sync.identity() && (shell.savedScreen?.()?.valid()??true);
    let queue=Promise.resolve();
    let current;
    let used=false, busy=0;
    const run=fn=>{
      busy++;
      return queue=queue.then(async()=>{
        if (!valid()) return;
        await fn();
      }).catch(()=>{
        trace('draft-operation-failed');
        msg.textContent='Draft operation failed. Keep this form open and check Sync Center.';
      }).finally(()=>{busy--;});
    };
    const store=async value=>{
      if (!valid()) return;
      if(local){
        const expires=Math.min(selected.record.expires,(value?.recorded??Date.now())+
          (value?.action==='save'?draftLifetime:lifetime));
        if(expires<=Date.now())throw Error('Access expired');
        if(value)await sync.write(resource,{value,expires},expires-Date.now());
        else await (await sync.vault(resource)).remove();
        current=value;
        return;
      }
      const prior=await sync.read(resource);
      if (!valid()) return;
      // Reading a draft (including an empty response) is not a successful upload.
      const lastSync=prior?.value && (value?.action || (value?.revision && value.revision===prior.value.revision))
        ? prior?.lastSync : undefined;
      await sync.write(resource,{value,lastSync},retention(scope,{value}));
      if (prior?.value?.action && !value?.action) await background(scope,prior,'cancel');
      current=value;
    };
    const request=payload=>shell.postJson(shell.api('/sync-telemetry/draft'),{...scope,...payload,token:shell.getSessionToken()});
    async function flush(handoff){
      if (!valid()) return;
      if(local){
        if(!current?.action||current.queued){
          msg.textContent=current?.fields?'Private draft available.':'Private drafts exclude attachments.';
          return;
        }
        const {action,expected,revision,fields,requestId,recorded}=current;
        try{
          await local.queue('privateDraft',{kind,action,expected,revision,fields,requestId,recorded});
        }catch{
          msg.textContent='Saved on this device only. Check your access and pending work.';
          return;
        }
        if(!valid())return;
        await store({...current,queued:true});
        msg.textContent=action==='save'?'Private draft saved on this device. Backup queued. Not published.':'Private draft removal queued.';
        return;
      }
      if (current?.action) {
        msg.textContent=sync.mobile?(current.action==='save'?'Saved privately on this device for up to 7 days. Not sent or published.':'Removal pending for up to 8 hours.'):
          'Local only (this tab, up to 8 hours). Not sent or published.';
        if (sync.mobile && window.GGBackground) {
          const record=await sync.read(resource);
          const queued=record && !record.conflict && !record.error &&
            ((handoff && await handoff)==='pending'?'pending':await background(scope,record,'queue',handoff===false));
          if (queued==='pending') msg.textContent='Saved on device. Background backup scheduled. Not sent or published.';
          else if (!queued || queued==='unavailable') msg.textContent='Saved locally only. Keep this form open and retry in Sync Center.';
        }
        if (!navigator.onLine) return;
        const result=await retry(scope);
        if (!valid()) return;
        if (!result || result.value?.action) {
          msg.textContent+=result?.conflict?' Conflict: restore your copy and review before discarding.':
            sync.mobile?' Backup unavailable. Check Sync Center.':' Backup failed. Keep this tab open and retry.';
          return;
        }
        current=result.value;
      }
      msg.textContent=current?'Private draft synced. Attachments excluded.':'Private drafts exclude attachments.';
    }
    function refresh(){
      return run(async()=>{
        if(local||selected?.verified===false){
          current=(await sync.read(resource))?.value;
          if(local&&current?.requestId&&!current.queued)await flush();
          else if(current?.fields)msg.textContent='Private draft available.';
          return;
        }
        if(!local)await reconcile(scope);
        current=(await sync.read(resource))?.value;
        if (!local && !current?.action && navigator.onLine && valid()) {
          const out=await request({action:'read'});
          if(out?.ok) await store(out.draft);
          else {msg.textContent=out?.error||'Backup unavailable';return;}
        }
        if (!navigator.onLine && current && !current.action) msg.textContent='Saved draft available offline.';
        else await flush();
      });
    }
    function save(){
      if (!valid()) return;
      trace('private-save');
      const values=capture();
      const revision=crypto.randomUUID();
      const makeDraft=()=>({action:'save',revision,...(local?{requestId:crypto.randomUUID(),recorded:Date.now()}:{}),expected:local?
        (current?.queued?(current.revision||null):current?.expected??local.draftRevision(kind)??null):
        (current?.action?current.expected:current?.revision)||null,fields:values});
      // A WebView can be paused as soon as the user leaves. Hand off in the tap
      // while the revision is known, before any IndexedDB read or network wait.
      const immediate=!local && !busy && sync.mobile && window.GGNative?.supportsOfflineJobs?.()?makeDraft():null;
      const handoff=immediate?background(scope,{value:immediate,syncedAt:Date.now()},'queue',true):false;
      return run(async()=>{
        if(local&&current?.queued&&JSON.stringify(current.fields)===JSON.stringify(values))return;
        await store(immediate||makeDraft());
        used=true;
        await flush(handoff);
      });
    }
    function discard(){
      return run(async()=>{
        const saved=await sync.read(resource);
        if (!valid()) return;
        if(local){
          const expected=current?.queued?current.revision:current?.expected;
          if(expected){
            await store({action:'clear',expected,requestId:crypto.randomUUID(),recorded:Date.now()});
            await flush();
          }else{
            await store(null);
            msg.textContent='Private draft discarded.';
          }
          used=false;
          return;
        }
        if (saved?.conflict || saved?.error) {
          await background(scope,saved,'cancel');
          await sync.write(resource,{},0);
          current=null;
          used=false;
          msg.textContent='Local copy discarded. Reopen this form to load the server draft.';
          return;
        }
        const expected=current?.action?current.expected:current?.revision;
        await store(expected?{action:'clear',expected}:null);
        used=false;
        await flush();
      });
    }
    bar.append(button('Save private draft',save),button('Restore draft',()=>run(async()=>{
      current=(await sync.read(resource))?.value;
      if (!current?.fields || !valid()) {msg.textContent='No saved draft available.';return;}
      for (const f of fields) {
        beforeField?.(f);
        const v=current.fields[f.id||f.name+':'+f.value];
        if (typeof v!=='string') continue;
        if (f.type==='checkbox') f.checked=v==='true';
        else f.value=v;
      }
      used=true;
      afterRestore?.(current.fields);
      msg.textContent='Restored. Review all fields and recipients before submitting.';
    })),button('Discard draft',discard),msg);
    const resume=()=>{if(!document.hidden && current?.action) void refresh();};
    const updated=event=>{
      if (event.detail.key!==resource || !valid()) return;
      current=event.detail.result.value;
      msg.textContent=current?.action?(event.detail.result.conflict?'Conflict: review your local copy.':'Backup unavailable. Keep this tab open.'):
        current?'Private draft synced. Attachments excluded.':'Private draft removed.';
    };
    const online=window.GGNative?.supportsOfflineJobs?.()?resume:refresh;
    if (sync.mobile) window.addEventListener('online',online);
    else window.addEventListener('gg:web-retry',updated);
    document.addEventListener('visibilitychange',resume);
    const unsubscribe=selected?.verified===false?shell.onVerified?.(refresh):null;
    refresh();
    return {save,autosave:()=>{if(!busy&&(used||!current))return save();},finish:()=>used?discard():undefined,dispose(){
      unsubscribe?.();
      window.removeEventListener('online',online);
      window.removeEventListener('gg:web-retry',updated);
      document.removeEventListener('visibilitychange',resume);
      bar.remove();
    }};
  }
  window.GGWork={draft,lifetime,draftLifetime,button,retry,draftScope,draftKey,attendance,background,reconcile,recoverMobileDrafts,
    track,resumeRecovery,stopRecovery,hasPending:()=>pending.size>0};
})();

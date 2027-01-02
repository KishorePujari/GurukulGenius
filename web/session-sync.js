(function(){
  'use strict';
  const encoder=new TextEncoder();
  const keyName='gg_snapshot_key';
  const generationName='gg_mobile_vault';
  const mobile=window.GG_CONFIG?.nativeApp ?? (!!window.GGNative || /\bGurukulGeniusMobile\b/.test(navigator.userAgent||''));
  const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)))).join('.');
  const ttl=30*60*1000;
  function academicLifetime(profile,now=Date.now()){
    const end=Date.parse(profile?.academicYearEnd+'T00:00:00+05:30')+86400000;
    return Number.isFinite(end)?Math.max(0,Math.min(end-now,366*86400000)):8*3600000;
  }
  const storage='snapshots';
  const tasks=new Map();
  let connection;

  if (!mobile && 'serviceWorker' in navigator && window.isSecureContext && location.protocol!=='file:' && location.pathname?.endsWith('/academic_calendar.html')) {
    navigator.serviceWorker.register('./calendar-worker.js',{scope:'./academic_calendar.html'})
      .catch(()=>{ /* Embedded browsers may not support service workers. */ });
  }

  function open(){
    if (!connection) connection=new Promise((resolve,reject)=>{
      const req=indexedDB.open('gg-session-sync',1);
      req.onupgradeneeded=()=>req.result.createObjectStore(storage).createIndex('expires','expires');
      req.onsuccess=()=>{
        const db=req.result;
        db.onversionchange=()=>{
          db.close();
          connection=null;
        };
        resolve(db);
      };
      req.onerror=()=>reject(req.error);
    });
    return connection;
  }

  async function transaction(mode,operation){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(storage,mode);
      const result=operation(tx.objectStore(storage));
      tx.oncomplete=()=>resolve(result?.result);
      tx.onabort=()=>reject(tx.error);
    });
  }

  function identity(draft=false){
    const auth=JSON.parse(localStorage.getItem('gg_auth')||'null');
    const p=auth?.activeProfile;
    const session=window.GGSession?(draft && auth?.draftSession || auth?.session):auth?.token;
    if (!session || auth.isDemo || auth.requiresPasswordChange || !p?.profileId || !p.tenantId) return null;
    const ward=['PARENT','STUDENT'].includes(p.roleCode)
      ? localStorage.getItem('gg_active_ward_'+p.tenantId+'_'+p.profileId)||'' : '';
    return JSON.stringify([window.GG_CONFIG?.API_V1_ROOT,session,p.tenantId,p.profileId,p.roleCode,p.campusId,ward]);
  }

  // Keep the non-exportable key in the WebView store, never in localStorage
  // or the native JS bridge. The random generation is only a revocation handle.
  async function mobileKey(scope,draft){
    let generation=draft?'private-draft-v1':localStorage.getItem(generationName);
    if (!generation) {
      generation=crypto.randomUUID();
      localStorage.setItem(generationName,generation);
    }
    const current=()=>identity(draft)===scope && (draft || localStorage.getItem(generationName)===generation);
    const handle='key:'+await digest(scope+'|'+generation);
    let key=await transaction('readonly',store=>store.get(handle));
    if (!key && current()){
      const candidate=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
      // Serialize concurrent first-use requests; never replace an existing key.
      await transaction('readwrite',store=>{
        const req=store.get(handle);
        req.onsuccess=()=>{
          if (!req.result && current()) store.add(candidate,handle);
        };
      });
      key=await transaction('readonly',store=>store.get(handle));
    }
    if (!key || key.extractable || !current()) throw new Error('Mobile storage unavailable');
    return {key,current,tag:generation};
  }

  async function tabKey(scope){
    let raw=sessionStorage.getItem(keyName);
    if (!raw) {
      raw=JSON.stringify([...crypto.getRandomValues(new Uint8Array(32))]);
      sessionStorage.setItem(keyName,raw);
    }
    const key=await crypto.subtle.importKey('raw',new Uint8Array(JSON.parse(raw)),'AES-GCM',false,['encrypt','decrypt']);
    return {key,tag:raw,current:()=>identity()===scope && sessionStorage.getItem(keyName)===raw};
  }

  const androidRecords=mobile && /\bGGAndroidShell\/92\b/.test(navigator.userAgent||'');
  const iosRecords=window.webkit?.messageHandlers?.ggRecords;
  const nativeRecords=!!(window.GGSession && (androidRecords || iosRecords));
  const waiting=new Map();
  if(androidRecords)window.GGRecordReply=(id,value)=>waiting.get(id)?.(value);
  async function record(input){
    const text=JSON.stringify(input);
    if(iosRecords)return iosRecords.postMessage(text);
    return new Promise((resolve,reject)=>{
      const id=crypto.randomUUID();
      const timer=setTimeout(()=>finish(null),15000);
      function finish(value){
        clearTimeout(timer);
        waiting.delete(id);
        if(!value)reject(Error('Offline storage unavailable or record changed.'));
        else resolve(value);
      }
      waiting.set(id,finish);
      try{
        if(window.prompt('gg:records',JSON.stringify({...input,id}))!=='ok')finish(null);
      }catch{finish(null);}
    });
  }

  function nativeVault(resource){
    const expected=identity();
    if(!expected)return null;
    const [,session,tenant,profile,role,campus,ward]=JSON.parse(expected);
    const disposable=resource.startsWith('feed:') || ['teacher-directory','teacher-roster','recent-students'].includes(resource);
    const generation=()=>disposable?localStorage.getItem('gg_read_epoch')||'':'';
    const epoch=generation();
    const current=()=>expected===identity() && epoch===generation();
    const request=async(op,extra={})=>{
      if(!current())throw Error('Profile changed');
      const input={op,resource,session,ward,epoch,
        scope:[window.GG_CONFIG.API_ROOT,tenant,profile,campus,role],...extra};
      let out;
      for(let attempt=0;;attempt++){
        try{out=await record(input);break;}
        catch(error){
          // A WebView transition can interrupt a native read. Never replay writes.
          if(op!=='get'||!disposable||attempt>=2||!current())throw error;
          await new Promise(resolve=>setTimeout(resolve,100*(attempt+1)));
          if(!current())throw Error('Profile changed');
        }
      }
      if(!current())throw Error('Profile changed');
      return out;
    };
    // Never return legacy data unless native ownership checks and import succeeded.
    const prior=async()=>resource!=='feed:navigation-v1' && !resource.startsWith('feed:dashboard:') &&
      !resource.startsWith('feed:school:') && !resource.startsWith('feed:photo:') &&
      window.indexedDB && localStorage.getItem(generationName) && current()
      ? vault(resource,false,true):null;
    return {
      async remove(){
        await (await prior())?.remove();
        await request('remove');
      },
      async read(previous){
        let row=await request('get');
        if(!row.payload){
          const old=await prior(),meta={};
          const value=await old?.read(meta);
          if(value && meta.expires>Date.now()){
            await request('put',{payload:JSON.stringify(value),expires:meta.expires,missing:true});
            row=await request('get');
            if(row.payload)await old.remove();
          }
        }
        if(!current())throw Error('Profile changed');
        if(!row.payload || row.expires<=Date.now())return null;
        if(previous)previous.iv=row.revision;
        const value=JSON.parse(row.payload);
        if(resource.startsWith('draft:'))value.expires=row.expires;
        return value;
      },
      async save(value,lifetime=ttl,previous,missing=false){
        const expires=resource.startsWith('draft:') && value.expires?value.expires:value.syncedAt+lifetime;
        if(expires<=Date.now())return this.remove();
        await request('put',{payload:JSON.stringify(value),expires,revision:previous?.iv,missing});
        try {await (await prior())?.remove();}catch{ /* Native commit already succeeded. */ }
      }
    };
  }

  // Immutable parts first, single revision-checked manifest last. Never join
  // fragments across owners or use a partially evicted snapshot.
  function academicVault(resource,store){
    const prefix='feed:part:'+resource.slice(5)+':';
    const owner=identity(),epoch=localStorage.getItem('gg_read_epoch');
    const current=()=>owner===identity()&&epoch===localStorage.getItem('gg_read_epoch');
    const part=(manifest,i)=>{
      if(!current()||!/^[a-f0-9-]{36}$/.test(manifest.batch))throw Error('Context changed');
      return nativeVault(prefix+manifest.batch+':'+i);
    };
    const clean=async manifest=>{
      if(!manifest?.batch)return;
      for(let i=0;current()&&i<Math.min(manifest.parts,48);i++)await part(manifest,i).remove();
    };
    return {
      async read(previous){
        const value=await store.read(previous);
        if(!value?.batch)return value;
        if(!Number.isInteger(value.parts)||value.parts<1||value.parts>48)return null;
        const rows=[];
        for(let i=0;i<value.parts;i++){
          const chunk=await part(value,i).read();
          if(!Array.isArray(chunk?.rows)||chunk.batch!==value.batch||!current())return null;
          rows.push(...chunk.rows);
        }
        if(rows.length!==value.count)return null;
        const {batch,parts,count,...meta}=value;
        return {...meta,rows};
      },
      async remove(){
        const old=await store.read();
        await store.remove();
        await clean(old);
      },
      async save(value,lifetime=ttl,previous,missing=false){
        const version={};
        const old=await store.read(version);
        if(missing&&old)return;
        const {rows,...meta}=value;
        let publish=value;
        if(Array.isArray(rows)&&encoder.encode(JSON.stringify(value)).length>900000){
          const batch=crypto.randomUUID();
          let parts=0,bytes=0,group=[];
          const flush=async()=>{
            if(parts>=48)throw Error('Storage limit reached');
            await part({batch},parts++).save({batch,syncedAt:value.syncedAt,rows:group},lifetime);
            bytes=0;group=[];
          };
          for(const row of rows){
            const size=encoder.encode(JSON.stringify(row)).length+1;
            if(group.length&&bytes+size>600000)await flush();
            group.push(row);bytes+=size;
          }
          if(group.length)await flush();
          publish={...meta,batch,parts,count:rows.length};
        }
        await store.save(publish,lifetime,previous||version,missing);
        await clean(old).catch(()=>{});
      }
    };
  }

  async function vault(resource,legacy=false,webOnly=false){
    if(nativeRecords && !webOnly){
      const store=nativeVault(resource);
      return store&&/^feed:(homework|attendance|leaves|calendar|timetable|notices|circulars|view:fees|view:library|view:exams)$/.test(resource)
        ?academicVault(resource,store):store;
    }
    if (!window.crypto?.subtle || !window.indexedDB) return null;
    const draft=!!(!legacy && mobile && window.GGSession && (resource.startsWith('draft:') || resource==='workflow-pending' || resource==='attendance-pending') &&
      JSON.parse(localStorage.getItem('gg_auth')||'null')?.draftSession);
    const scope=identity(draft);
    if (!scope) return null;
    const {key,tag,current:active}=await (mobile?mobileKey(scope,draft):tabKey(scope));
    const disposable=mobile && (resource.startsWith('feed:') || resource==='teacher-roster');
    const generation=()=>disposable?localStorage.getItem('gg_read_epoch')||'':'';
    const epoch=generation();
    const current=()=>active() && generation()===epoch;
    const id=await digest(scope+'|'+tag+'|'+resource+(epoch?'|'+epoch:''));
    const params=(iv,expires)=>({name:'AES-GCM',iv,additionalData:encoder.encode(id+'|'+expires)});
    const store={
      async remove(){
        await transaction('readwrite',db=>{if(current())db.delete(id);});
      },
      async read(previous){
        let entry=await transaction('readonly',db=>db.get(id));
        // Migrate only an unexpired record in the original signed-in session.
        if (!entry && draft && identity()===scope && localStorage.getItem(generationName)) {
          const old=await (await vault(resource,true,true))?.read();
          if (old && current() && identity()===scope) {
            await store.save(old,ttl,null,true);
            entry=await transaction('readonly',db=>db.get(id));
          }
        }
        if (!entry || entry.expires<=Date.now() || !current()) return null;
        const bytes=await crypto.subtle.decrypt(params(entry.iv,entry.expires),key,entry.data);
        if (previous) {previous.iv=entry.iv;previous.expires=entry.expires;}
        if (!current()) return null;
        const value=JSON.parse(new TextDecoder().decode(bytes));
        if (resource.startsWith('draft:')) value.expires=entry.expires;
        return value;
      },
      async save(value,lifetime=ttl,previous,onlyIfMissing=false){
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const expires=resource.startsWith('draft:') && value.expires
          ? value.expires : value.syncedAt+lifetime;
        const data=await crypto.subtle.encrypt(params(iv,expires),key,encoder.encode(JSON.stringify(value)));
        if (!current()) throw new Error('Session changed');
        await transaction('readwrite',store=>{
          // Do not replace newer work if a retry finishes after another edit.
          if (onlyIfMissing) {
            const existing=store.get(id);
            existing.onsuccess=()=>{if(!existing.result && current()) store.add({expires,iv,data},id);};
          } else if (previous) {
            const existing=store.get(id);
            existing.onsuccess=()=>{
              const row=existing.result;
              if (!row || row.expires<=Date.now() || String(row.iv)!==String(previous.iv)) {
                store.transaction.abort();
                return;
              }
              store.put({expires,iv,data,...(resource.startsWith('feed:')?{feed:true}:{})},id);
            };
          } else store.put({expires,iv,data,...(resource.startsWith('feed:')?{feed:true}:{})},id);
          const req=store.index('expires').openCursor(IDBKeyRange.upperBound(Date.now()));
          req.onsuccess=()=>{const cursor=req.result;if(cursor){cursor.delete();cursor.continue();}};
        });
        if (!mobile && current() && (resource==='attendance-pending' || resource.startsWith('draft:'))) {
          await window.GGWork?.track(resource,value,expires);
        }
      }
    };
    return store;
  }

  function merge(previous,change){
    if (change.mode==='reset') return {publishedVersion:change.publishedVersion,events:change.events,workingDays:change.workingDays};
    if (!previous) throw new Error('Missing calendar baseline. Refresh to reload.');
    if (change.mode==='unchanged' && previous.publishedVersion===change.publishedVersion) return previous;
    if (change.mode!=='delta' || change.publishedVersion<=previous.publishedVersion) throw new Error('Invalid calendar revision.');
    const events=new Map(previous.events.map(item=>[item.id,item]));
    change.removed.forEach(id=>events.delete(id));
    change.events.forEach(event=>events.set(event.id,event));
    return {publishedVersion:change.publishedVersion,workingDays:change.workingDays,events:[...events.values()]};
  }

  async function clear(){
    void window.GGBackground?.({op:'clear'});
    window.GGWork?.stopRecovery();
    try {
      sessionStorage.removeItem('gg_pending_web');
      localStorage.removeItem(generationName);
      sessionStorage.removeItem(keyName);
      await transaction('readwrite',store=>store.clear());
    } catch (_) { /* Storage is optional. */ }
  }

  function read(resource){
    const result=vault(resource).then(store=>store?.read());
    // An unavailable pending record must not be replaced by a server refresh.
    if(nativeRecords && (resource.startsWith('draft:') || resource==='attendance-pending' || resource==='workflow-pending'))return result;
    return result.catch(()=>null);
  }

  function calendar(scope,labels,fetchChange){
    const resource=JSON.stringify(['calendar',scope.institutionId,scope.campusId,scope.yearId,scope.studentId]);
    const owner=identity();
    const task=JSON.stringify([owner,resource]);
    if (tasks.has(task)) return tasks.get(task);
    const request=(async()=>{
      const store=await vault(resource).catch(()=>null);
      const old=await store?.read().catch(()=>null);
      let change;
      try { change=await fetchChange(old?.data.publishedVersion||0,old?.data.selection); }
      catch(error){
        if (error.offline && old && old.syncedAt+ttl>Date.now() && owner===identity()) return {...old,offline:true};
        if (!error.offline) await store?.save({syncedAt:0}).catch(()=>{});
        throw error;
      }
      if (owner!==identity()) throw new Error('Profile changed. Refresh the calendar.');
      const data=merge(old?.data,change);
      if(change.selection)data.selection=change.selection;
      const value={scope,labels,data,syncedAt:Date.now()};
      if (store) {
        await store.save(value).catch(()=>{});
        const last=await vault('last-calendar').catch(()=>null);
        await last?.save({resource,syncedAt:value.syncedAt}).catch(()=>{});
        if (window.GGSession && scope.institutionId===window.GGShell?.getActiveProfile()?.tenantId) {
          await window.GGSession.calendar(data.events.length,value.syncedAt+ttl).catch(()=>{});
        }
      }
      return value;
    })().finally(()=>tasks.delete(task));
    tasks.set(task,request);
    return request;
  }

  async function lastCalendar(){
    const last=await read('last-calendar');
    return last && read(last.resource);
  }

  async function write(resource,value,lifetime){
    const store=await vault(resource);
    if (!store) throw new Error('Local storage unavailable');
    await store.save({...value,syncedAt:Date.now()},lifetime);
  }
  // Only disposable feeds participate in the space budget. Never evict queued work.
  async function prune(){
    if(nativeRecords)return;
    await transaction('readwrite',store=>{
      let bytes=0;
      const req=store.index('expires').openCursor(null,'prev');
      req.onsuccess=()=>{
        const row=req.result;
        if(!row)return;
        if(row.value.feed){
          if(row.key<=Date.now() || bytes+row.value.data.byteLength>2*1024*1024)row.delete();
          else bytes+=row.value.data.byteLength;
        }
        row.continue();
      };
    });
  }
  // The baseline is bound to the exact query and the encrypted native owner.
  async function incremental(resource,query,field,request,retain){
    if(!nativeRecords || !identity() || !window.GGShell.runtimeEnabled('rowSync'))return request();
    const owner=identity(),epoch=localStorage.getItem('gg_read_epoch');
    const current=()=>owner===identity() && epoch===localStorage.getItem('gg_read_epoch');
    const store=await vault('feed:baseline:'+resource);
    const previous={};
    const cached=await store?.read(previous).catch(()=>null);
    const old=cached?.query===query?cached.parts:[];
    if(!current())throw Error('Profile changed');
    let out=await request(['v2',...old.map(part=>part[0])].join(','));
    if(!current())throw Error('Profile changed');
    if(!out?.ok){
      if(out?.denied)await store?.remove().catch(()=>{});
      return out;
    }
    if(!out.ggParts){
      if(cached)await store.remove().catch(()=>{});
      if(!current())throw Error('Profile changed');
      return out;
    }
    const parts=[];
    try{
      if(!Array.isArray(out.ggParts)||out.ggParts.length>150)throw Error();
      for(const part of out.ggParts){
        const pair=Number.isInteger(part)?old[part]:part;
        if(!Array.isArray(pair)||pair.length!==2||!/^[a-f0-9]{32}$/.test(pair[0])||
          !pair[1]||typeof pair[1]!=='object')throw Error();
        parts.push(pair);
      }
    }catch{
      out=await request();
      if(!current())throw Error('Profile changed');
      return out;
    }
    delete out.ggParts;
    out[field]=parts.map(pair=>pair[1]);
    const selected=parts.filter(([,row])=>retain(row,out));
    if(selected.length && JSON.stringify(selected).length<250000){
      await store?.save({syncedAt:Date.now(),query,parts:selected},ttl,cached?previous:undefined,!cached).catch(()=>{});
    }else if(cached)await store?.remove().catch(()=>{});
    if(!current())throw Error('Profile changed');
    return out;
  }

  async function saveEditorContext(out,owner,epoch){
    const sync=window.GGSync,p=window.GGShell.getActiveProfile();
    const valid=()=>owner===sync.identity() && epoch===localStorage.getItem('gg_read_epoch');
    if(!window.GGSession || !owner || !valid() || p?.roleCode!=='TEACHER' || out.institutionId!==p.tenantId)return;
    const store=await sync.vault('feed:homework-editor');
    if(!store || !valid())return;
    const campus=p.campusId || (out.campuses.length===1?out.campuses[0].id:null);
    if(!campus || !out.canCreate || !window.GGShell.canSync('manage_homework'))return store.remove();
    const roster=await sync.read('teacher-directory')||await sync.read('teacher-roster');
    if(!valid())return;
    const periods=(out.periods||[]).filter(x=>x.campusId===campus);
    const sections=out.sections.filter(s=>s.campusId===campus &&
      (out.teaching?.some(x=>x.sectionId===s.id)||periods.some(x=>x.sectionId===s.id) || (roster?.expires>Date.now() && roster.classes?.some(c=>c.id===s.id && c.campusId===campus))));
    if(!sections.length)return store.remove();
    const syncedAt=Date.now();
    const expires=Math.min(syncedAt+academicLifetime(p,syncedAt),roster?.expires||Infinity);
    const teaching=out.teaching?.filter(t=>sections.some(s=>s.id===t.sectionId));
    await store.save({syncedAt,expires,canCreate:true,sections,periods,teaching,settings:out.settings,
      institutions:out.institutions.filter(i=>i.id===p.tenantId),campuses:out.campuses.filter(c=>c.id===campus),
      courses:out.courses.filter(c=>sections.some(s=>s.courseId===c.id)),
      subjects:out.subjects.filter(s=>teaching?.some(x=>!x.subjectId||x.subjectId===s.id)||periods.some(x=>x.subjectId===s.id)),
      academicYears:out.academicYears.filter(y=>sections.some(s=>s.academicYearId===y.id))},expires-syncedAt);
  }

  window.GGSync={calendar,lastCalendar,clear,merge,ttl,read,write,identity,mobile,vault,prune,nativeRecords,incremental,saveEditorContext,academicLifetime};
})();

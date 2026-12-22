(async function(){
  'use strict';
  if (!window.GG_CONFIG?.nativeApp) {
    location.replace('./dashboard.html');
    return;
  }
  const shell=window.GGShell, sync=window.GGSync, work=window.GGWork;
  shell.mountPage({title:'Sync Center',activeNav:'sync_center',contentHtml:`
    <article class="dash-card" id="syncCenter">
      <header><h2>Sync Center</h2><span id="connection" class="sync-tag"></span></header>
      <p id="scopeNote"></p>
      <header><strong role="status" id="syncSummary">Checking saved work...</strong>
        <button class="pill" id="retryAll" type="button" disabled>Retry all</button></header>
      <div id="syncGroups"></div>
    </article>`});
  await shell.boot();
  if (shell.networkUnavailable()) {
    window.addEventListener('online',()=>location.reload(),{once:true});
    return;
  }
  const owner=sync.identity();
  if (!owner || !shell.canSync('sync_center')) return;
  const byId=id=>document.getElementById(id);
  const summary=byId('syncSummary'), groups=byId('syncGroups'), all=byId('retryAll');
  byId('scopeNote').textContent='Current school and profile on '+(sync.mobile?'this device.':'this tab.')+
    ' Retrying a private draft never sends or publishes it.';
  const modules=[
    {key:'attendance_take',label:'Attendance'},
    {key:'manage_homework',label:'Homework',kind:'homework'},
    {key:'notifications_communication',label:'Communication',kind:'message'},
    {key:'students',label:'Student directory',snapshot:'recent-students'},
    {key:'academic_calendar',label:'Academic calendar',snapshot:'last-calendar'}
  ];
  const valid=()=>owner===sync.identity() && shell.canSync('sync_center');
  const stamp=time=>new Date(time).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
  function node(tag,text,style){
    const el=document.createElement(tag);
    if (style) el.className=style;
    if (text) el.textContent=text;
    return el;
  }
  async function inspect(module){
    const scope=module.kind?work.draftScope(module.kind):null;
    const key=module.snapshot || (scope?work.draftKey(scope):work.attendance);
    if (!module.snapshot) await work.reconcile(scope);
    const store=await sync.vault(key);
    if (!store) throw new Error('Storage unavailable');
    const data=await store.read();
    const other=data?.item && data.item.payload.institutionId!==shell.getActiveProfile().tenantId;
    const pending=!!(data?.item || data?.value?.action);
    const review=!!(data?.error || data?.conflict || other);
    // Older builds stamped empty draft reads as successful syncs.
    const last=module.snapshot?data?.syncedAt:module.kind && !data?.value?null:data?.lastSync;
    const expires=data?.syncedAt+(module.snapshot?sync.ttl:work.lifetime);
    const status=other?'Switch school':data?.conflict?'Conflict':review?'Review needed':
      data?.failed?'Failed':pending?'Pending':module.snapshot?(last?'Available offline':'No recent copy'):
      last?'Synced':module.kind && data?.value?.fields?'Draft available':'Nothing queued';
    return {...module,scope,pending,review,last,expires,status,other,remove:data?.value?.action==='clear'};
  }
  function row(item){
    const line=node('div',null,'sync-row'), copy=node('div',null,'sync-copy');
    const actions=node('div',null,'sync-actions');
    const tag=node('span',item.status,'sync-tag');
    tag.dataset.state=item.review?'review':item.pending?'pending':'done';
    copy.append(node('h3',item.label));
    if (item.pending) copy.append(node('p',item.other?'Resume in the original school.':
      (item.kind?(item.remove?'Remove private draft':'Back up private draft'):'Save register')+
      ' · Queued '+stamp(item.expires-work.lifetime)));
    if (item.last) copy.append(node('p','Last sync: '+stamp(item.last)));
    if (item.pending || (item.snapshot && item.last)) {
      const details=node('details');
      details.append(node('summary','Local copy expires '+stamp(item.expires)));
      details.append(node('p',item.snapshot?'Open this screen online to refresh the copy.':
        item.review?'Open the original screen to compare and resolve changes. Automatic retry is paused.':
        item.kind?'Only draft fields are backed up. Attachments are excluded.':'Retries use the original register version.'));
      copy.append(details);
    }
    if (item.review || item.status==='Failed') copy.append(node('p',item.review?
      'Review in the original screen before saving again.':'Check your connection and server settings, then retry.'));
    actions.append(tag);
    if (item.pending && !item.review) {
      const retry=work.button('Retry',()=>refresh(item.key));
      retry.disabled=!navigator.onLine;
      retry.setAttribute('aria-label','Retry '+item.label);
      actions.append(retry);
    }
    const link=node('a',item.review?'Review':'Open');
    link.href='./'+item.key+'.html';
    link.setAttribute('aria-label',link.textContent+' '+item.label);
    actions.append(link);
    line.append(copy,actions);
    return line;
  }
  let busy=false,timer;
  async function refresh(target){
    if (busy) return;
    busy=true;
    clearTimeout(timer);
    all.disabled=true;
    groups.replaceChildren();
    summary.textContent=target?'Retrying saved work...':'Checking saved work...';
    try {
      if (!valid()) return;
      const allowed=modules.filter(m=>shell.canSync(m.key));
      const inspectAll=()=>Promise.all(allowed.map(inspect));
      let items=await inspectAll();
      if (target && navigator.onLine) {
        for (const item of items) {
          if (!valid()) return;
          if (!navigator.onLine) break;
          if (item.pending && !item.review && shell.canSync(item.key) && (target==='all'||target===item.key))
            await work.retry(item.scope);
        }
        items=await inspectAll();
      }
      if (!valid()) return;
      byId('connection').textContent=navigator.onLine?'Online':'Offline';
      const ready=items.filter(i=>i.pending&&!i.review).length;
      const blocked=items.filter(i=>i.review).length;
      summary.textContent=ready+blocked?ready+' awaiting sync · '+blocked+(blocked===1?' needs review':' need review'):'No uploads waiting';
      all.disabled=!ready || !navigator.onLine;
      all.hidden=!items.some(i=>!i.snapshot);
      for (const snapshots of [false,true]) {
        const rows=items.filter(i=>!!i.snapshot===snapshots);
        if (!rows.length) continue;
        const section=node('section',null,'sync-group');
        section.append(node('h2',snapshots?'Offline copies':'Uploads'),...rows.map(row));
        groups.append(section);
      }
      const expiry=Math.min(...items.map(i=>i.expires).filter(Number.isFinite));
      if (Number.isFinite(expiry)) timer=setTimeout(()=>refresh(),Math.max(50,expiry-Date.now()+1));
    } catch {
      summary.textContent='Could not verify saved work. Refresh this page before retrying.';
    } finally {busy=false;}
  }
  all.onclick=()=>refresh('all');
  for(const event of ['online','offline','pageshow']) window.addEventListener(event,()=>refresh());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) void refresh();});
  await refresh();
})();

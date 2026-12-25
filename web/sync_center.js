(async function(){
  'use strict';
  if (!window.GG_CONFIG?.nativeApp) {
    location.replace('./dashboard.html');
    return;
  }
  const shell=window.GGShell, sync=window.GGSync, work=window.GGWork;
  shell.mountPage({title:'Sync Center',activeNav:'sync_center',contentHtml:`
    <article class="dash-card" id="syncCenter">
      <header><h2>Sync status</h2><span id="connection" class="sync-tag"></span></header>
      <p id="scopeNote"></p>
      <header><strong role="status" id="syncSummary">Checking saved work...</strong>
        <button class="pill" id="retryAll" type="button" disabled>Retry all</button></header>
      <div id="syncGroups"></div>
    </article>
    <article class="dash-card" id="deviceHealth">
      <details id="syncHelp">
        <summary>Having trouble syncing?</summary>
        <header><p id="serviceState" role="status"></p><button class="pill" id="checkHealth" type="button">Check again</button></header>
        <div id="deviceChecks"></div>
        <p id="settingsHelp" role="status"></p>
      </details>
      <details id="reportSettings" hidden>
        <summary>Privacy and optional error reports</summary>
        <p id="diagnosticInfo" hidden>Reports include your app and phone software versions, device family, which updates you received, and which features worked or failed. We use them to improve updates and keep them for up to 7 days. Reports exclude messages, locations and draft contents.</p>
        <label id="diagnosticOption" hidden><input type="checkbox" id="shareDiagnostics" aria-describedby="diagnosticInfo">
          Automatically share reports for this profile on this device. Turn off to stop future reports.</label>
        <p role="status" id="diagnosticStatus"></p>
      </details>
    </article>`});
  const byId=id=>document.getElementById(id);
  function showChecks(state){
    const list=byId('deviceChecks');
    list.replaceChildren();
    function check(label,status,tip,target){
      const line=node('div',null,'health-check');
      line.append(node('strong',label),node('span',status));
      if (tip) line.append(node('p',tip));
      if (target) {
        const button=node('button','Review settings','pill');
        button.type='button';
        button.setAttribute('aria-label','Review '+label+' settings');
        button.onclick=async()=>{
          try {
            if (!(await window.GGDevice.settings(target))?.ok) throw Error();
          } catch {
            byId('settingsHelp').textContent='Open Settings on your phone and select Gurukul Genius to review permissions.';
          }
        };
        line.append(button);
      }
      list.append(line);
    }
    if (!['ios','android'].includes(state?.platform)) {
      check('Phone settings','Not checked','Unlock or update the app, then check again.');
      return;
    }
    const ios=state.platform==='ios';
    const alertLabels={on:'Allowed',off:'Off',quiet:'Quiet delivery',partial:'Some categories muted',unrequested:'Not requested'};
    check('Notifications',alertLabels[state.alerts]||'Unknown',state.alerts==='on'?null:
      'Allow alerts for school updates and reminders before unsynced drafts expire.',state.alerts==='on'?null:'alerts');
    const available=state.background==='available';
    const guidance={
      xiaomi:'Check Battery saver > No restrictions and Background autostart.',
      samsung:'Check Battery > Background usage limits and remove the app from Sleeping apps.',
      oppo:'Check App battery management and allow background activity and auto-launch.',
      huawei:'Check App launch and allow automatic launch and background activity.',
      vivo:'Check Autostart and background power consumption settings.'
    };
    check(ios?'Background App Refresh':'Background activity',
      ({available:ios?'On':'No reported limit',restricted:'Restricted',off:'Off'})[state.background]||'Check manually',
      available?null:ios?'Check Settings > General > Background App Refresh. If locked, ask your device administrator.':
      (state.standbyLimited?'Android standby may delay uploads even on Wi-Fi. ':'')+
      (guidance[state.maker]||'Allow background activity so work can upload while the app is closed.'),available?null:'background');
    check(ios?'Low Power Mode':'Battery Saver',state.lowPower?'On':'Off',
      state.lowPower?'Power saving may delay uploads. Charge your phone or retry here while the app is open.':null);
    if (!ios) check('Background data',state.dataSaver?'Limited':'No reported limit',
      state.dataSaver?'Connect to Wi-Fi or allow background data for this app.':null,state.dataSaver?'data':null);
    if (state.autostartGuide) check('Background autostart','Manual check',
      'If uploads stall after closing the app, check that Gurukul Genius can start automatically.','autostart');
  }
  let probe;
  async function diagnose(){
    probe?.abort();
    const current=probe=new AbortController();
    const service=byId('serviceState');
    byId('settingsHelp').textContent='';
    service.textContent=navigator.onLine?'Checking school service...':'Offline. Connect to Wi-Fi or mobile data, then check again.';
    Promise.resolve().then(()=>window.GGDevice?.health()).catch(()=>null).then(state=>{
      if (current===probe) showChecks(state);
    });
    if (!navigator.onLine) return;
    const timeout=setTimeout(()=>current.abort(),5000);
    try {
      const response=await fetch(window.GG_CONFIG.API_V1_ROOT+'/health',{
        credentials:'omit',cache:'no-store',redirect:'error',signal:current.signal
      });
      if (!response.ok || (await response.json()).ok!==true) throw Error();
      if (current===probe) service.textContent='Connected to your school.';
    } catch {
      if (current===probe) service.textContent='Can’t reach your school. Check your connection or try again later.';
    } finally { clearTimeout(timeout); }
  }
  await shell.boot();
  if (shell.networkUnavailable()) {
    byId('syncHelp').open=true;
    // Only the device panel may leave the access-controlled content grid.
    byId('pageAccessStatus').nextElementSibling.after(byId('deviceHealth'));
    byId('checkHealth').onclick=()=>location.reload();
    window.addEventListener('online',()=>location.reload(),{once:true});
    window.addEventListener('gg:unlocked',diagnose);
    await diagnose();
    return;
  }
  const owner=sync.identity();
  if (!owner || !shell.canSync('sync_center')) return;
  const summary=byId('syncSummary'), groups=byId('syncGroups'), all=byId('retryAll');
  if(window.GGFlows){
    await window.GGFlows.retry();
    await window.GGFlows.panel(byId('scopeNote'));
  }
  const modules=[
    ...Object.entries(window.GGData?.feeds||{}).filter(([name])=>window.GGData.eligible(shell.getActiveProfile(),name))
      .map(([name,feed])=>({key:feed.page,label:feed.name,snapshot:'feed:'+name})),
    {key:'attendance_take',label:'Attendance'},
    ...(sync.mobile && window.GGSession && shell.getActiveProfile()?.roleCode==='TEACHER'
      ?[{key:'attendance_take',label:'My class lists',snapshot:'teacher-roster'}]:[]),
    {key:'manage_homework',label:'Homework',kind:'homework'},
    {key:'notifications_communication',label:'Communication',kind:'message'},
    {key:'students',label:'Student directory',snapshot:'recent-students'},
    {key:'academic_calendar',label:'Academic calendar',snapshot:'last-calendar'}
  ];
  const valid=()=>owner===sync.identity() && shell.canSync('sync_center');
  if(window.GGData){
    const update=work.button('Refresh offline data',async()=>{
      update.disabled=true;
      try{
        await window.GGData.refresh(true);
        await window.GGRegister?.refresh(true);
        if(valid())await refresh();
      }catch{summary.textContent='Could not update saved copies. Reconnect and retry.';}
      finally{update.disabled=false;}
    });
    byId('scopeNote').after(update);
  }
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
    const last=(module.snapshot==='teacher-roster'&&!data?.classes?.length) ||
      (module.snapshot==='feed:timetable'&&!data?.rows?.length)?null:
      module.snapshot?data?.syncedAt:module.kind && !data?.value?null:data?.lastSync;
    const expires=data?.expires??data?.syncedAt+(module.snapshot?sync.ttl:work.lifetime);
    const status=data?.needsCampus?'Select a campus profile':other?'Switch school':data?.conflict?'Conflict':review?'Review needed':
      data?.failed?'Failed':pending?'Pending':module.snapshot?(last?'Available offline':'No recent copy'):
      last?'Synced':module.kind && data?.value?.fields?'Draft available':'Nothing queued';
    return {...module,scope,pending,review,last,expires,queued:data?.syncedAt,status,other,remove:data?.value?.action==='clear'};
  }
  function row(item){
    const line=node('div',null,'sync-row'), copy=node('div',null,'sync-copy');
    const actions=node('div',null,'sync-actions');
    const tag=node('span',item.status,'sync-tag');
    tag.dataset.state=item.review?'review':item.pending?'pending':'done';
    copy.append(node('h3',item.label));
    if (item.pending) copy.append(node('p',item.other?'Resume in the original school.':
      (item.kind?(item.remove?'Remove private draft':'Back up private draft'):'Save register')+
      ' · Queued '+stamp(item.queued)));
    if (item.pending && !item.remove && item.expires-Date.now()<=86400000) {
      const warning=node('strong','Less than a day left. Sync or review this '+(item.kind?'draft':'register')+' before '+stamp(item.expires)+'.');
      warning.setAttribute('role','status');
      copy.append(warning);
    }
    if (item.last) copy.append(node('p','Last sync: '+stamp(item.last)));
    if (item.pending || (item.snapshot && item.last)) {
      const details=node('details');
      details.append(node('summary','Local copy expires '+stamp(item.expires)));
      details.append(node('p',item.snapshot?.startsWith('feed:')?'Use Refresh offline data to update the saved text.':item.snapshot?'Open this screen online to refresh the copy.':
        item.review?'Open the original screen to compare and resolve changes. Automatic retry is paused.':
        item.kind?'Attachments aren’t included in private drafts.':'If someone else changed attendance, you’ll be asked to review it.'));
      copy.append(details);
    }
    if (item.review || item.status==='Failed') copy.append(node('p',item.review?
      'Review the changes before saving again.':'Check your connection and try again.'));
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
    const showCopies=!!groups.querySelector('details.sync-group[open]');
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
      byId('connection').textContent=navigator.onLine?'':'Offline';
      byId('connection').hidden=navigator.onLine;
      if(target==='all')await window.GGFlows?.retry();
      const extra=await window.GGFlows?.summary();
      if(!valid())return;
      window.dispatchEvent(new Event('gg:workflow-render'));
      const conflicts=extra?.conflicts??(extra?.review?extra.count:0);
      const ready=items.filter(i=>i.pending&&!i.review).length+(extra?.count||0)-conflicts;
      const blocked=items.filter(i=>i.review).length+conflicts;
      summary.textContent=[ready && ready+' awaiting sync',blocked && blocked+(blocked===1?' needs review':' need review')]
        .filter(Boolean).join(' · ')||'No uploads waiting';
      const note=byId('scopeNote');
      note.hidden=!items.some(i=>i.kind&&!i.remove&&(i.pending||i.review||i.status==='Draft available'));
      note.textContent=note.hidden?'':'Syncing a private draft won’t send or publish it.';
      all.disabled=!ready || !navigator.onLine;
      all.hidden=!ready;
      for (const snapshots of [false,true]) {
        const rows=items.filter(i=>!!i.snapshot===snapshots && (i.pending || i.review || i.last || i.status==='Draft available'));
        if (!rows.length) continue;
        const section=node(snapshots?'details':'section',null,'sync-group');
        if(snapshots)section.open=showCopies;
        section.append(snapshots?node('summary','Saved for offline use ('+rows.length+')'):node('h2','Saved work'),...rows.map(row));
        groups.append(section);
      }
      const expiry=Math.min(extra?.count?extra.expires:Infinity,...items.flatMap(i=>i.pending && i.expires-Date.now()>86400000
        ? [i.expires-86400000] : [i.expires]).filter(Number.isFinite));
      if (Number.isFinite(expiry)) timer=setTimeout(()=>refresh(),Math.max(50,expiry-Date.now()+1));
    } catch {
      summary.textContent='Could not verify saved work. Refresh this page before retrying.';
    } finally {busy=false;}
  }
  all.onclick=()=>refresh('all');
  window.addEventListener('gg:workflow-sync',()=>refresh());
  function checkAll(){
    if (!valid()) return;
    if(byId('syncHelp').open)void diagnose();
    void refresh();
  }
  byId('checkHealth').onclick=checkAll;
  byId('syncHelp').ontoggle=()=>{if(byId('syncHelp').open)void diagnose();};
  for(const event of ['online','offline','gg:unlocked']) window.addEventListener(event,checkAll);
  window.addEventListener('pageshow',event=>{if(event.persisted) checkAll();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) checkAll();});
  checkAll();
})();

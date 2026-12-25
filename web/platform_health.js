(async function(){
  'use strict';
  const shell=window.GGShell;
  shell.mountPage({title:'Platform Health',activeNav:'platform_health',contentHtml:`
    <div class="ops">
      <article class="dash-card">
        <header><h2>Platform Health</h2><button class="pill" id="opsRefresh">Refresh</button></header>
        <p id="opsStatus" role="status">Checking services...</p>
      </article>
      <article id="releases" class="dash-card" hidden>
        <details><summary>Mobile releases</summary>
          <p>Choose a published store build. Below the minimum, everyone must update regardless of the optional percentage. A school cannot lower the global minimum.</p>
          <form id="releaseForm">
            <label>Platform<select name="platform"><option value="android">Android</option><option value="ios">iOS</option></select></label>
            <label>Package or bundle ID<input name="appId" value="com.evervictus.gurukulgenius" required maxlength="180"></label>
            <label>Audience<select name="institutionId"></select></label>
            <label id="storeField" hidden>Numeric Apple App Store ID<input name="storeId" inputmode="numeric" pattern="[1-9][0-9]{4,17}"></label>
            <label>Minimum supported build<input name="minimum" type="number" min="1" required></label>
            <label>Latest store build<input name="latest" type="number" min="1" required></label>
            <label>Optional offer (%)<input name="percent" type="number" min="0" max="100" required></label>
            <label>Policy<select name="enabled"><option value="yes">Active</option><option value="no">Disabled (inherit global)</option></select></label>
            <label>Change reason<input name="reason" required minlength="4" maxlength="180"></label>
            <label>Store availability<select name="available"><option value="no">Not confirmed</option><option value="yes">Available to all targeted users</option></select></label>
            <p id="releasePreview"></p>
            <button class="pill primary" id="saveRelease">Publish release policy</button>
            <button class="pill" type="button" id="reloadRelease">Reload policies</button>
          </form>
          <p id="releaseStatus" role="status"></p>
          <h3>Recent changes</h3><ul id="releaseHistory"></ul>
        </details>
      </article>
      <article id="rollout" class="dash-card" hidden>
        <header><h2>Compatibility &amp; rollouts</h2><strong id="revision"></strong></header>
        <p>Limit a feature without changing school permissions. Zero pauses it. The lowest matching percentage wins.</p>
        <p>For automatic rollback, edit one existing mobile or all-platform rule and increase only its percentage. Diagnostic uploads, restores and combined edits are excluded.</p>
        <div id="ruleList"></div>
        <details id="newRule"><summary>Add a restriction</summary>
          <form id="ruleEditor">
            <div class="ruleFields">
              <label>Feature<select name="feature"></select></label>
              <label>Institution<select name="institutionId"></select></label>
              <label>Platform<select name="platform"></select></label>
              <label>Manufacturer<select name="maker"></select></label>
              <label>Enabled profiles (%)<input name="percent" type="number" min="0" max="100" required placeholder="0 to pause"></label>
            </div>
            <div class="ruleFields" id="versionFields" hidden>
              <label>Minimum OS<input type="number" min="1" name="minOS"></label>
              <label>Maximum OS<input type="number" min="1" name="maxOS"></label>
              <label>Minimum build<input type="number" min="1" name="minBuild"></label>
              <label>Maximum build<input type="number" min="1" name="maxBuild"></label>
            </div>
            <p id="ruleHint"></p>
            <div class="ruleActions"><button type="submit" class="pill">Stage rule</button></div>
          </form>
        </details>
        <form id="publishRules" class="rulePublish">
          <label>Progression<select id="progression" name="progression">
            <option value="manual">Manual only</option>
            <option value="auto">Automatic to 100% if healthy</option>
          </select></label>
          <p>Automatic: increase one Android or iOS rule to the next step: 10%, 25%, 50%, 75%, 100%. Each step requires 30 stable minutes, 20 outcomes and at least 98% health and success. Diagnostics are excluded.</p>
          <label>Change reason<input name="reason" required minlength="4" maxlength="180" placeholder="Why is this change needed?"></label>
          <div class="ruleActions">
            <button id="publishPolicy" class="pill primary" disabled>Publish staged changes</button>
            <button id="stopPlan" class="pill" hidden>Stop automatic increases</button>
            <button type="button" id="reloadRules" class="pill">Discard &amp; reload</button>
          </div>
          <details><summary>Restore a previous version</summary>
            <label>Version<select name="restore"></select></label>
            <button class="pill" id="restorePolicy">Publish selected version</button>
          </details>
        </form>
        <p id="ruleStatus" role="status"></p>
      </article>
      <div class="ops" id="opsPanel"></div>
    </div>`});
  const panel=document.getElementById('opsPanel');
  const status=document.getElementById('opsStatus');
  const button=document.getElementById('opsRefresh');
  const byId=id=>document.getElementById(id);
  const rollout=byId('rollout'),editor=byId('ruleEditor'),publish=byId('publishRules');
  const fields=editor.elements,feedback=byId('ruleStatus');
  const features={liveInbox:'Live inbox',liveTransport:'Live bus updates',nativeGps:'Background bus GPS',
    diagnostics:'Diagnostic uploads',rowSync:'Incremental list sync'};
  const platforms={all:'All platforms',android:'Android',ios:'iOS',web:'Web'};
  const makers={all:'All manufacturers',apple:'Apple',xiaomi:'Xiaomi / Redmi / Poco',samsung:'Samsung',
    google:'Google',oppo:'Oppo',vivo:'Vivo',huawei:'Huawei',other:'Other Android'};
  let policy,staged=[],editing=-1,loading=false,generation=0;
  const releases=byId('releases'),form=byId('releaseForm'),f=form.elements;
  let registry,releaseBusy=false;
  function selected(){
    return registry?.policies.find(p=>p.platform===f.platform.value&&p.appId===f.appId.value.trim()&&
      p.institutionId===(f.institutionId.value||null));
  }
  function preview(){
    const item=selected();
    byId('releasePreview').textContent=(item?'Editing v'+item.version:'New policy')+
      (f.enabled.value==='no'?' / Remove this update policy.':' / Required below '+(f.minimum.value||'?')+
        ' / Offer build '+(f.latest.value||'?')+' to '+(f.percent.value||'0')+'% of supported older builds.');
  }
  function chooseRelease(){
    const item=selected();
    const ios=f.platform.value==='ios';
    byId('storeField').hidden=!ios;f.storeId.required=ios;
    for(const key of ['minimum','latest','percent','storeId'])f[key].value=item?.[key]??'';
    f.enabled.value=item?.enabled===false?'no':'yes';
    f.reason.value='';f.available.value='no';preview();
  }
  for(const field of [f.appId,f.platform,f.institutionId])field.onchange=chooseRelease;
  form.oninput=preview;
  async function loadReleases(input){
    if(releaseBusy)return;
    const start=generation;
    releaseBusy=true;form.inert=true;
    try{
      const res=await window.GGShell.platformFetch(shell.api('/monitoring/releases'),{method:input?'PUT':'GET',redirect:'error',
        cache:'no-store',signal:AbortSignal.timeout(12000),body:input?JSON.stringify(input):undefined,
        headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'}});
      if(start!==generation)return;
      if([401,403].includes(res.status)){clearPolicy();return;}
      const data=await res.json();
      if(start!==generation)return;
      if(!res.ok||!data.ok)throw Error(data.error||'Release policies unavailable.');
      registry=data;
      const school=f.institutionId.value;
      const names=Object.fromEntries(data.schools.map(s=>[s.id,s.name]));
      options(f.institutionId,{'':'All schools',...names});
      if(names[school])f.institutionId.value=school;
      byId('releaseHistory').replaceChildren(...data.history.map(p=>{
        const li=document.createElement('li');
        li.textContent='v'+p.version+' / '+p.platform+' / '+p.appId+' / '+(p.institutionId?names[p.institutionId]||'Inactive school':'All schools')+
          ' / '+(p.enabled?'Minimum '+p.minimum+', latest '+p.latest+', '+p.percent+'%':'Disabled')+' / '+p.reason;
        return li;
      }));
      chooseRelease();releases.hidden=false;
      byId('releaseStatus').textContent=input?'Release policy saved.':'';
    }catch(error){
      if(start===generation&&registry)byId('releaseStatus').textContent=error.message;
    }finally{releaseBusy=false;form.inert=false;}
  }
  byId('reloadRelease').onclick=()=>loadReleases();
  form.onsubmit=event=>{
    event.preventDefault();
    if(!registry)return;
    const enabled=f.enabled.value==='yes',available=f.available.value==='yes';
    if(enabled&&!available)return byId('releaseStatus').textContent='Confirm store availability first.';
    void loadReleases({version:selected()?.version||0,platform:f.platform.value,appId:f.appId.value.trim(),
      institutionId:f.institutionId.value||null,minimum:Number(f.minimum.value),latest:Number(f.latest.value),
      percent:Number(f.percent.value),storeId:f.platform.value==='ios'?f.storeId.value.trim():null,
      reason:f.reason.value,enabled,available});
  };
  function clearPolicy(){
    generation++;
    releases.hidden=true;registry=null;form.reset();f.institutionId.replaceChildren();byId('releaseHistory').replaceChildren();
    rollout.hidden=true;
    policy=null;staged=[];
    resetEditor();publish.reset();
    fields.institutionId.replaceChildren();
    publish.elements.restore.replaceChildren();
    byId('ruleList').replaceChildren();
    byId('revision').textContent=feedback.textContent='';
  }
  function options(select,choices){
    select.replaceChildren(...Object.entries(choices).map(([value,label])=>new Option(label,value)));
  }
  options(fields.feature,features);
  options(fields.platform,platforms);
  function platformChanged(){
    const platform=fields.platform.value;
    const android=platform==='android',mobile=android||platform==='ios';
    options(fields.maker,Object.fromEntries(Object.entries(makers).filter(([key])=>
      key==='all'||(android?key!=='apple':mobile&&key==='apple'))));
    fields.maker.disabled=!android;
    byId('versionFields').hidden=!mobile;
    byId('ruleHint').textContent=mobile?
      'Use '+(android?'Android API level':'iOS major version')+'. Leave ranges blank for all versions. Device filters apply on compatible clients.':
      'All-platform restrictions also apply at the gateway. Existing connections close on renewal.';
  }
  fields.platform.onchange=platformChanged;
  function resetEditor(){
    editor.reset();editing=-1;platformChanged();byId('newRule').open=false;
  }
  function drawRules(){
    const list=byId('ruleList');
    list.replaceChildren();
    const dirty=JSON.stringify(policy.rules)!==JSON.stringify(staged);
    byId('revision').textContent='Version '+policy.version+(dirty?' / Unpublished changes':'');
    byId('publishPolicy').disabled=!dirty||!policy.configured;
    byId('stopPlan').hidden=!policy.automatic;
    byId('stopPlan').disabled=dirty;
    byId('restorePolicy').disabled=dirty||!policy.version||!policy.configured;
    if(!staged.length)list.textContent='No restrictions. Standard feature settings apply.';
    staged.forEach((r,i)=>{
      const line=document.createElement('div'),text=document.createElement('span'),title=document.createElement('b');
      line.className='event'+(r.percent===0?' warn':'');
      title.textContent=features[r.feature]+' / '+(r.percent===0?'Paused':r.percent+'% enabled');
      const institution=r.institutionId?policy.schools.find(s=>s.id===r.institutionId)?.name||'Inactive institution':'All institutions';
      const range=(label,min,max)=>min||max?' / '+label+' '+(min||1)+' to '+(max||'latest'):'';
      text.append(title,institution+' / '+platforms[r.platform]+' / '+makers[r.maker]+
        range(r.platform==='android'?'API':'OS',r.minOS,r.maxOS)+range('Build',r.minBuild,r.maxBuild));
      line.append(text);
      for(const action of ['Edit','Remove']){
        const control=document.createElement('button');
        control.type='button';control.className='pill';control.textContent=action;
        control.onclick=()=>{
          resetEditor();
          if(action==='Remove'){staged.splice(i,1);drawRules();return;}
          editing=i;fields.platform.value=r.platform;platformChanged();
          for(const [key,value] of Object.entries(r))fields[key].value=value??'';
          byId('newRule').open=true;fields.percent.focus();
        };
        line.append(control);
      }
      list.append(line);
    });
  }
  editor.onsubmit=event=>{
    event.preventDefault();
    const platform=fields.platform.value;
    const r={feature:fields.feature.value,institutionId:fields.institutionId.value||null,
      percent:Number(fields.percent.value),platform,maker:fields.maker.value};
    for(const name of ['minOS','maxOS','minBuild','maxBuild'])
      r[name]=byId('versionFields').hidden?null:Number(fields[name].value)||null;
    if((r.minOS&&r.maxOS&&r.minOS>r.maxOS)||(r.minBuild&&r.maxBuild&&r.minBuild>r.maxBuild))
      return feedback.textContent='Minimum cannot exceed maximum.';
    if(platform==='web'&&['nativeGps','diagnostics'].includes(r.feature))
      return feedback.textContent='Choose a mobile platform for this feature.';
    if(editing<0 && staged.length>=64)return feedback.textContent='Limit of 64 rules reached.';
    staged[editing<0?staged.length:editing]=r;
    resetEditor();drawRules();feedback.textContent='Review the audience and publish to apply changes.';
  };
  async function loadRules(change){
    if(loading)return;
    const start=generation;
    loading=true;rollout.inert=true;
    try{
      const response=await window.GGShell.platformFetch(shell.api('/monitoring/compatibility'),{
        method:change?'PUT':'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000),
        headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
        body:change?JSON.stringify(change):undefined});
      if(start!==generation)return;
      if([401,403].includes(response.status)){clearPolicy();return;}
      const out=await response.json();
      if(start!==generation)return;
      if(!response.ok||!out.ok)throw Error(out.error||'Unable to load restrictions.');
      policy=out;staged=out.rules.slice();
      options(fields.institutionId,{'':'All institutions',...Object.fromEntries(out.schools.map(s=>[s.id,s.name]))});
      publish.elements.restore.replaceChildren(...out.history.filter(v=>v.version!==out.version)
        .map(v=>new Option('v'+v.version+' / '+v.reason,String(v.version))),new Option('v0 / Standard settings','0'));
      publish.reset();resetEditor();drawRules();
      feedback.textContent=!out.configured?'Configure a signing secret before publishing.':change?'Published version '+out.version+'.':'';
      byId('newRule').hidden=publish.hidden=false;
      rollout.hidden=false;
    }catch(error){
      if(start!==generation)return;
      if(policy)feedback.textContent=error.message;
      else {
        byId('newRule').hidden=publish.hidden=true;
        byId('ruleList').replaceChildren();
        rollout.hidden=false;feedback.textContent='Unable to load restrictions. Check the compatibility migration.';
      }
    }finally{loading=false;rollout.inert=false;}
  }
  publish.onsubmit=event=>{
    event.preventDefault();
    if(!policy)return;
    const restore=event.submitter===byId('restorePolicy');
    const reason=publish.elements.reason.value.trim();
    if(reason.length<4)return feedback.textContent='Provide a change reason.';
    const stop=event.submitter===byId('stopPlan');
    const automatic=byId('progression').value==='auto';
    void loadRules({version:policy.version,reason,...(stop?{stop:true}:restore?
      {restore:Number(publish.elements.restore.value)}:{rules:staged,...(automatic?{automatic:true}:{})})});
  };
  byId('reloadRules').onclick=()=>loadRules();
  const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const time=date=>new Date(date).toLocaleString();
  const age=seconds=>seconds<60?seconds+'s':Math.floor(seconds/60)+'m';
  function devices(data){
    const labels={
      alerts_off:'Notifications off',alerts_limited:'Alerts quiet or muted',background_limited:'Background activity restricted',
      data_saver:'Data Saver enabled',sync_failed:'Sync failed',sync_delayed:'Work pending over an hour',
      expiry_risk:'Draft expires within 24 hours',storage_unavailable:'Offline storage unavailable',
      no_camera:'Camera unavailable',no_biometrics:'Biometrics unavailable',no_location:'Location API missing',
      no_background_sync:'Background sync unavailable',no_media_capture:'Media capture API missing',
      runtime_error:'App screen error',push_registration_failed:'Push registration failed'
    };
    const title='<h3>Device intelligence</h3>';
    if(!data)return title+'<p>Device monitoring unavailable.</p>';
    return title+'<p>Last 24 hours &middot; '+escape(data.reporting)+' reporting profiles &middot; '+
      escape(data.affected)+' with issues or limitations. Latest report per profile, not a device count.</p>'+
      (data.groups.map(g=>`<div class="event warn"><b>${escape(labels[g.issue]||g.issue)} &middot; ${escape(g.affected)} profiles</b>
        <span>${g.platform==='ios'?'iOS':'Android API'} ${escape(g.os)} / ${escape(g.maker)} / Build ${escape(g.build)}
        &middot; ${escape(g.region)} &middot; ${escape(g.schools)} schools</span></div>`).join('')||
      (data.reporting?'No issues reported.':'Waiting for opted-in mobile profiles.'));
  }
  function riskSummary(g){
    if(!g.risk)return '';
    const {level,projection,advice,flagged}=g.risk;
    const exclusions=g.exclusions||[];
    const historical=g.state==='rolled_back';
    const forecast=projection?'Estimated failures per 100 similar profiles: '+escape(projection.expected)+
      ' (95% upper estimate: '+escape(projection.upper)+').':'Fewer than 20 outcomes. No reliable estimate yet.';
    const action=historical?'Test the affected builds before starting another rollout.':
      g.stale&&g.state!=='expired'?'Restore monitoring before expanding.':
      g.stopped||g.state==='expired'?'Review results before starting a new rollout.':
      exclusions.some(c=>c.recovery?.failures>=2)?'Test the failed build before publishing a replacement policy.':
      exclusions.length?'Keep the wider rollout on hold during automatic recovery.':advice;
    const groups=exclusions.length?exclusions:flagged;
    return '<h4>'+escape(level)+' risk'+(historical?' before rollback':'')+'</h4><p>'+forecast+
      '</p><p><b>Recommendation:</b> '+escape(action)+'</p>'+
      (groups.length?'<p>'+ (exclusions.length?(historical?'Previously excluded':'Excluded from this increase'):'Flagged for review')+
        '</p>'+groups.map(c=>'<div class="event warn"><b>'+escape(c.maker)+' / '+
        (c.platform==='ios'?'iOS ':'Android API ')+escape(c.os)+' / Build '+escape(c.build)+
        '</b><span>'+escape(c.errors)+' of '+escape(c.attempts)+' failed</span>'+
        (!historical&&c.recovery?'<span>Recovery: '+escape(g.stopped||g.state==='expired'?'Stopped':c.recovery.status)+
          ' / '+escape(g.stopped?0:c.recovery.percent)+'% enabled / '+escape(c.recovery.reports)+' reports / '+
          escape(c.recovery.successes)+' successful / '+escape(c.recovery.failures)+' failed trials</span>':'')+
        '</div>').join(''):'');
  }
  function guard(g){
    const title='<h3>Rollout guard</h3>';
    if(!g?.state)return title+'<p>No monitored expansion reported. Check the central worker if you just increased a percentage.</p>';
    const overdue=g.stale&&!['rolled_back','expired'].includes(g.state);
    const labels={collecting:'Collecting reports',healthy:'Below rollback threshold',warning:'Failure spike under review',
      rolled_back:'Automatically rolled back',expired:'Observation ended'};
    const message=overdue?'Check overdue':labels[g.state];
    const p=g.progression;
    let progress='';
    if(p){
      const status=g.state==='rolled_back'||g.state==='expired'||overdue||g.state==='warning'?message:
        g.stopped?'Stopped by operator':!p.next?'Final stage':p.hold||'Stable since '+time(g.stable_since);
      progress='<p>'+escape(p.percent)+'% enabled'+(p.next?' / Next: '+escape(p.next)+'%':'')+
        ' / '+escape(status)+'</p><p>'+escape(p.successes)+' of '+escape(p.attempts)+
        ' successful profiles / '+escape(p.unhealthy)+' reporting serious issues.</p>';
    }
    return title+'<div class="event '+(overdue||['warning','rolled_back'].includes(g.state)?'warn':'')+'"><b>'+
      escape(message)+' / '+escape(features[g.feature])+'</b><span>Evaluated v'+escape(g.version)+
      ' / Active v'+escape(g.current)+' / '+time(g.checked_at)+'</span></div><p>'+
      escape(g.failures)+' of '+escape(g.samples)+' comparable profiles reported new serious issues.</p>'+progress+riskSummary(g)+
      '<p>Requires 20 profiles and at least 5 failures affecting 20% or more for 2 minutes. Global rules require failures at two schools. Observation lasts 24 hours.</p>';
  }
  function changeQueue(q){
    const title='<h3>Mobile sync queue &middot; Active institution</h3>';
    if(!q||![q.events,q.waiting,q.retrying,q.final].every(n=>Number.isSafeInteger(n)&&n>=0))
      return title+'<p>Queue status unavailable.</p>';
    return title+'<dl>'+[['Pending changes',q.events],['Waiting to send',q.waiting],
      ['In progress or retrying',q.retrying],['Final attempt reached',q.final]]
      .map(([label,n])=>`<div><dt>${label}</dt><dd>${n.toLocaleString()}</dd></div>`).join('')+
      '</dl>'+(q.truncated?'<p>Partial counts: a queue exceeded 10,000 entries.</p>':'')+
      (q.final?'<p class="warn">If final attempts persist, check the notification worker and Firebase delivery errors.</p>':'')+
      '<p>These counts track server work, not confirmed updates on phones.</p>';
  }
  function render(data){
    if(policy&&data.rollout?.current>policy.version)
      feedback.textContent='A newer policy is active. Discard and reload before editing or stopping progression.';
    const open=data.incidents.filter(e=>!e.resolved);
    const expanded=new Set([...panel.querySelectorAll('details[open]')].map(el=>el.id));
    const regionCards=data.regions.map(({region,metrics:m,check:c,jobs},i)=>{
      const active=open.filter(e=>e.region===region);
      const stale=!c || c.age>120;
      const missing=m.age===null || m.age>75;
      const state=stale?'Watchdog overdue':missing?'API overdue':active.length?'Needs attention':'Operational';
      const measures=[
        ['Requests',m.count.toLocaleString()],['HTTP 5xx',m.failed],
        ['P95 latency',m.p95===null?'No traffic':m.p95>10000?'>10 s':'<= '+m.p95+' ms'],
        ['Database',c?.db_ms==null?'Unknown':c.db_ms+' ms'],
        ['Queued now',c?.backlog==null?'Unknown':c.backlog===10000?'10,000+':c.backlog],
        ['API memory',m.rss===null?'Unknown':m.rss+' MB'],
        ['DB connections busy',m.pool?(m.pool.total-m.pool.idle)+' / '+m.pool.max:'Unknown'],
        ['Peak DB waiters',m.pool?m.peakWaiting:'Unknown']
      ];
      const errors=Object.entries(m.errors).map(([group,n])=>escape(group)+': '+n).join(' / ');
      return `<article class="dash-card">
        <header><h3>${escape(region)}</h3><strong class="${stale||missing||active.length?'warn':''}">${state}</strong></header>
        <p>Last 5 minutes &middot; API sample: ${m.age===null?'missing':age(m.age)+' ago'} &middot; Watchdog: ${c?age(c.age)+' ago':'missing'}</p>
        <dl>${measures.map(([label,value])=>`<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>
        ${errors?'<p>Server errors by area: '+errors+'</p>':''}
        <details id="region${i}" ${expanded.has('region'+i)?'open':''}><summary>Background jobs (${jobs.length})</summary>
        <div class="jobs">${jobs.map(j=>{
          const missing=active.some(e=>e.problem===j.job+' heartbeat missing');
          return `<div><header><b>${escape(j.job)}</b><strong class="${missing||!j.healthy?'warn':''}">${missing?'Overdue':j.healthy?'Last run OK':'Failed'}</strong></header>
          <small>${age(j.age)} ago &middot; ${j.elapsed} ms &middot; ${j.failures} failed runs</small>
          ${j.last_failure?'<small>Last failure: '+time(j.last_failure)+'</small>':''}</div>`;
        }).join('')||'Waiting for jobs to report.'}</div></details></article>`;
    }).join('');
    const event=e=>`<div class="event ${e.resolved?'':'warn'}"><b>${escape(e.region)} / ${escape(e.problem)}</b>
      <span>${e.resolved?'Resolved':'Opened'} ${time(e.resolved||e.opened)} &middot; Alert ${e.delivered?'processed':e.attempts?'retry pending':'queued'}</span></div>`;
    const closed=data.incidents.filter(e=>e.resolved);
    panel.innerHTML=`<article class="dash-card"><h3>Open incidents (${open.length})</h3>
      ${open.map(event).join('')||'No open incidents recorded.'}</article>
      <article class="dash-card" aria-live="polite">${guard(data.rollout)}</article>
      <article class="dash-card">${devices(data.devices)}</article>
      <article class="dash-card" id="changeQueue">${changeQueue(data.queue)}</article>
      ${regionCards||'<article class="dash-card">No telemetry yet. Check the API and monitor worker.</article>'}
      <article class="dash-card"><h3>Recently resolved</h3>${closed.map(event).join('')||'No recent resolutions.'}</article>`;
  }
  async function refresh(){
    if(button.disabled || document.hidden)return;
    button.disabled=true;
    try{
      const token=shell.getSessionToken();
      const options={headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error'};
      const [res,sync]=await Promise.all([
        window.GGShell.platformFetch(shell.api('/monitoring'),{...options,signal:AbortSignal.timeout(12000)}),
        window.GGShell.platformFetch(shell.api('/sync-telemetry'),{...options,signal:AbortSignal.timeout(4000)})
          .then(r=>r.ok?r.json():null).catch(()=>null)
      ]);
      if([401,403].includes(res.status))clearPolicy();
      if(!res.ok)throw Error();
      const data=await res.json();
      if(token!==shell.getSessionToken())throw Error();
      render({...data,queue:sync?.ok?sync.queue:null});
      if(!policy && !loading)void loadRules();
      if(!registry&&!releaseBusy)void loadReleases();
      status.textContent='Updated '+new Date().toLocaleTimeString()+' / Refreshes every 30 seconds';
    }catch{
      panel.replaceChildren();
      status.textContent='Monitoring unavailable. Check your connection and company permissions.';
    }finally{button.disabled=false;}
  }
  await shell.boot();
  button.onclick=refresh;
  document.addEventListener('visibilitychange',refresh);
  setInterval(refresh,30000);
  await refresh();
})();

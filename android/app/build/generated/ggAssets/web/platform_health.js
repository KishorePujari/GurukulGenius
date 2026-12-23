(async function(){
  'use strict';
  const shell=window.GGShell;
  shell.mountPage({title:'Platform Health',activeNav:'platform_health',contentHtml:`
    <div class="ops">
      <article class="dash-card">
        <header><h2>Platform Health</h2><button class="pill" id="opsRefresh">Refresh</button></header>
        <p id="opsStatus" role="status">Checking services...</p>
      </article>
      <div class="ops" id="opsPanel"></div>
    </div>`});
  const panel=document.getElementById('opsPanel');
  const status=document.getElementById('opsStatus');
  const button=document.getElementById('opsRefresh');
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
  function render(data){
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
      <article class="dash-card">${devices(data.devices)}</article>
      ${regionCards||'<article class="dash-card">No telemetry yet. Check the API and monitor worker.</article>'}
      <article class="dash-card"><h3>Recently resolved</h3>${closed.map(event).join('')||'No recent resolutions.'}</article>`;
  }
  async function refresh(){
    if(button.disabled || document.hidden)return;
    button.disabled=true;
    try{
      const res=await fetch(shell.api('/monitoring'),{headers:{Authorization:'Bearer '+shell.getSessionToken()},
        cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
      if(!res.ok)throw Error();
      render(await res.json());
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

(function(){
  'use strict';
  const device=window.GGDevice,shell=window.GGShell;
  const day=86400000,events=['runtime_error','push_registration_failed'];
  let timer,busy=false,controller;
  const status=document.getElementById('diagnosticStatus');
  const say=text=>{if(status) status.textContent=text;};
  function schedule(delay=1500){
    clearTimeout(timer);
    timer=setTimeout(()=>report().catch(()=>{}),delay);
  }
  async function inspect(state,key){
    const issues=new Set();
    if (state.alerts==='off') issues.add('alerts_off');
    if (['partial','quiet'].includes(state.alerts)) issues.add('alerts_limited');
    if (['restricted','off'].includes(state.background)) issues.add('background_limited');
    if (state.dataSaver) issues.add('data_saver');
    if (state.camera===false) issues.add('no_camera');
    if (state.biometrics===false) issues.add('no_biometrics');
    if (!navigator.geolocation) issues.add('no_location');
    if (!navigator.mediaDevices?.getUserMedia) issues.add('no_media_capture');
    if (!window.GGNative?.supportsOfflineJobs?.() && !window.webkit?.messageHandlers?.ggOffline)
      issues.add('no_background_sync');
    for (const code of events) {
      const time=Number(localStorage.getItem(key+':'+code));
      if (time && Date.now()-time<day) issues.add(code);
      else if(time) localStorage.removeItem(key+':'+code);
    }
    const work=window.GGWork;
    if (!window.crypto?.subtle || !window.indexedDB) issues.add('storage_unavailable');
    else if (work && window.GGSync?.identity()) {
      for(const [module,kind] of [['attendance_take',null],['manage_homework','homework'],['notifications_communication','message']]){
        if (!shell.canSync(module)) continue;
        try {
          const store=await window.GGSync.vault(kind?work.draftKey(work.draftScope(kind)):work.attendance);
          if (!store) {issues.add('storage_unavailable');continue;}
          const record=await store.read();
          if (!record?.item && !record?.value?.action) continue;
          if (record.failed || record.error) issues.add('sync_failed');
          if (Date.now()-record.syncedAt>3600000) issues.add('sync_delayed');
          if (kind && record.value.action==='save' && record.expires-Date.now()<day) issues.add('expiry_risk');
        } catch {issues.add('storage_unavailable');}
      }
    }
    return [...issues].sort();
  }
  async function report(){
    if(shell.runtimeEnabled?.('diagnostics')===false)return;
    const key=device.key(),profile=shell.getActiveProfile();
    if (!key || !profile || busy || document.hidden || !localStorage.getItem(key)) return;
    if (!navigator.onLine) {say('Waiting for a connection.');return;}
    const consent=localStorage.getItem(key);
    const current=()=>shell.runtimeEnabled?.('diagnostics')!==false && device.key()===key && localStorage.getItem(key)===consent &&
      profile.profileId===shell.getActiveProfile()?.profileId && profile.tenantId===shell.getActiveProfile()?.tenantId;
    const last=JSON.parse(localStorage.getItem(key+':last')||'{}');
    if (last.retry>Date.now()) {schedule(last.retry-Date.now());return;}
    busy=true;
    let timeout;
    try {
      const state=await device.health();
      if(!state?.build || !state.os){say('Update the app to share diagnostics.');return;}
      const {platform,maker,os,build}=state;
      const revision=shell.compatibilityRevision?.();
      const recoveryId=shell.recoveryId?.();
      const result=JSON.parse(sessionStorage.getItem(key+':outcome')||'null');
      const outcome=result&&result.revision===revision&&result.recoveryId===recoveryId&&Date.now()-result.at<600000?
        {feature:result.feature,success:result.success}:undefined;
      const snapshot=JSON.stringify({platform,maker,os,build,issues:await inspect(state,key),revision,recoveryId,outcome});
      if(!current()) return;
      const due=last.at+(snapshot===last.snapshot?(recoveryId?300000:day/2):60000);
      if(due>Date.now()){
        say('Last shared '+new Date(last.at).toLocaleString());
        schedule(Math.min(3600000,due-Date.now()));
        return;
      }
      controller=new AbortController();
      timeout=setTimeout(()=>controller.abort(),8000);
      const response=await fetch(shell.api('/sync-telemetry/device'),{
        method:'POST',redirect:'error',credentials:'omit',signal:controller.signal,
        headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
        body:JSON.stringify({...JSON.parse(snapshot),institutionId:profile.tenantId,profileId:profile.profileId})
      });
      if(response.status!==204) throw Error();
      if(!current()) return;
      localStorage.setItem(key+':last',JSON.stringify({at:Date.now(),snapshot}));
      say('Diagnostics shared.');schedule(recoveryId?300000:3600000);
    } catch {
      if(!current())return;
      const delay=Math.min(3600000,(last.delay||30000)*2);
      localStorage.setItem(key+':last',JSON.stringify({...last,delay,retry:Date.now()+delay}));
      say('Diagnostics unavailable. Will retry automatically.');schedule(delay);
    } finally {clearTimeout(timeout);busy=false;}
  }
  function start(){
    const key=device.key();
    if (!key) return;
    const toggle=document.getElementById('shareDiagnostics');
    if(toggle){
      const paused=shell.runtimeEnabled?.('diagnostics')===false;
      if(paused){
        controller?.abort();
        say('Reporting paused by platform support. You can still turn sharing off.');
      }
      toggle.disabled=paused&&!localStorage.getItem(key);
      document.getElementById('diagnosticOption').hidden=false;
      const settings=document.getElementById('reportSettings');
      if(settings)settings.hidden=false;
      document.getElementById('diagnosticInfo').hidden=false;
      toggle.checked=!!localStorage.getItem(key);
      toggle.onchange=()=>{
        if(device.key()!==key)return;
        if(toggle.checked){
          localStorage.setItem(key,String(Date.now()));
          schedule(0);
        } else {
          clearTimeout(timer);controller?.abort();
          localStorage.removeItem(key);
          sessionStorage.removeItem(key+':outcome');
          for(const name of ['last',...events])localStorage.removeItem(key+':'+name);
          say('Automatic sharing off.');
        }
      };
    }
    if(localStorage.getItem(key))schedule();
  }
  for(const event of ['online','gg:issue','gg:unlocked'])window.addEventListener(event,()=>schedule());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
  window.GGDiagnostics={start};
})();

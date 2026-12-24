(function () {
  'use strict';

  function trimSlash(value) {
    return String(value || '').replace(/\/+$/, '');
  }

  function readApiRootFromStorage() {
    try {
      return trimSlash(localStorage.getItem('gg_api_root') || '');
    } catch (_err) {
      return '';
    }
  }

  function getDefaultApiRoot() {
    if (window.location.protocol === 'file:') {
      return 'http://localhost:3000';
    }
    return trimSlash(window.location.origin || 'http://localhost:3000');
  }

  if (!window.GGNative && /\bGGAndroidShell\/90\b/.test(navigator.userAgent||'')) {
    const call=op=>window.prompt('gg:device',op);
    const root=call('gateway');
    if(!root || root==='unavailable')throw Error('Unlock the app to continue.');
    window.GGNative=Object.freeze({
      sessionGateway:()=>root,supportsOfflineJobs:()=>true,supportsSyncRecovery:()=>true,
      getPushToken:()=>call('push'),getPendingNotificationOpen:()=>call('pending'),
      clearPendingNotificationOpen:()=>call('clearPending')
    });
  }
  const android=!!window.GGNative?.sessionGateway;
  const ios=!!window.webkit?.messageHandlers?.ggSession;
  var apiRoot = android ? window.GGNative.sessionGateway() : ios ? location.origin :
    trimSlash(window.GG_API_ROOT || '') ||
    (window.location.protocol==='file:' && readApiRootFromStorage()) ||
    getDefaultApiRoot();

  window.GG_CONFIG = {
    nativeApp:android || ios || !!window.GGNative?.supportsOfflineJobs || !!window.webkit?.messageHandlers?.ggOffline,
    API_ROOT: apiRoot,
    API_V1_ROOT: apiRoot + '/v1',
    BRAND_PRODUCT_URL: 'https://gurukulgenius.com',
    BRAND_COMPANY_URL: 'https://evervictus.com'
  };
  // Normalize legacy page requests before they reach the network, including after native renewal.
  if (window.fetch) {
    const send=window.fetch.bind(window);
    window.fetch=async(input,options={})=>{
      if (typeof input!=='string' || !input.includes('?')) return send(input,options);
      const url=new URL(input,apiRoot+'/');
      const tokens=url.searchParams.getAll('token');
      if (!tokens.length || url.origin!==new URL(apiRoot).origin || !url.pathname.startsWith('/v1/')) return send(input,options);
      const headers=new Headers(options.headers);
      const bearer='Bearer '+tokens[0];
      if (tokens.length!==1 || !tokens[0] || (headers.has('authorization') && headers.get('authorization')!==bearer))
        throw Error('Ambiguous session');
      headers.set('Authorization',bearer);
      url.searchParams.delete('token');
      return send(url.href,{...options,headers,redirect:'error'});
    };
  }
  if (android || ios) {
    const command=async(op,extra={})=>{
      const message=JSON.stringify({op,...extra});
      const response=android?window.prompt('gg:session',message):
        await window.webkit.messageHandlers.ggSession.postMessage(message);
      if (!response || response==='unavailable') throw Error('Unlock the app to continue.');
      return JSON.parse(response);
    };
    const originalFetch=window.fetch.bind(window);
    let auth=null,renewing=null;
    let stored;
    try {stored=JSON.parse(localStorage.getItem('gg_auth')||'null');}
    catch {localStorage.removeItem('gg_auth');}
    if(stored?.token) localStorage.removeItem('gg_auth');
    localStorage.removeItem('gg_native_session_token');
    if (stored?.token) localStorage.removeItem('gg_push_registration_key');
    function owner(p){
      return JSON.stringify([apiRoot,p?.tenantId,p?.profileId,p?.campusId,p?.roleCode]);
    }
    async function save(value,credentials){
      const {token,refreshToken,...metadata}=value;
      if (credentials) {
        const p=value.activeProfile;
        const saved=await command('save',{token,refreshToken,session:metadata.session,
          draftSession:metadata.draftSession,
          owner:owner(p),
          expiresAt:metadata.expiresAt,
          previous:auth?.session===metadata.session?auth.token:undefined,
          persist:!value.isDemo && !value.requiresPasswordChange});
        if (saved.draftSession) metadata.draftSession=saved.draftSession;
      }
      auth={...metadata,token};
      localStorage.setItem('gg_auth',JSON.stringify(metadata));
      return auth;
    }
    async function start(value){
      if (!localStorage.getItem('gg_draft_reauth') || value.isDemo || value.requiresPasswordChange) {
        if (window.GGSync?.mobile) await window.GGSync.clear();
        else await window.GGBackground({op:'clear'});
      }
      localStorage.removeItem('gg_mobile_vault');
      const signedIn=await save({...value,session:crypto.randomUUID()},true);
      localStorage.removeItem('gg_draft_reauth');
      return signedIn;
    }
    async function expire(){
      if (!auth) return;
      auth=null;
      localStorage.setItem('gg_draft_reauth','1');
      for(const key of ['gg_auth','gg_mobile_vault','gg_push_registration_key']) localStorage.removeItem(key);
      await command('expire');
    }
    async function end(){
      localStorage.removeItem('gg_draft_reauth');
      const token=auth?.token;
      auth=null;
      localStorage.removeItem('gg_auth');
      localStorage.removeItem('gg_mobile_vault');
      localStorage.removeItem('gg_push_registration_key');
      if (token) void originalFetch(apiRoot+'/v1/auth/logout',{method:'POST',keepalive:true,redirect:'error',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({token})}).catch(()=>{});
      await command('end');
    }
    async function read(){
      if (auth) return auth;
      const meta=JSON.parse(localStorage.getItem('gg_auth')||'null');
      if (!meta?.session) return null;
      const saved=await command('read',{session:meta.session,owner:owner(meta.activeProfile)});
      if (!saved.token) {
        localStorage.removeItem('gg_auth');
        localStorage.removeItem('gg_mobile_vault');
        return null;
      }
      if (saved.draftSession && !meta.draftSession) {
        meta.draftSession=saved.draftSession;
        localStorage.setItem('gg_auth',JSON.stringify(meta));
      }
      auth={...meta,token:saved.token,expiresAt:saved.expiresAt||meta.expiresAt};
      return auth;
    }
    async function rotate(){
      const old=auth;
      const native=await command('renew',{session:old.session,previous:old.token});
      if(native.busy) throw new TypeError('Background renewal in progress. Retry shortly.');
      if(native.token && old===auth && native.expiresAt) {
        auth={...old,token:native.token,expiresAt:native.expiresAt};
        window.dispatchEvent(new CustomEvent('gg:renewed',{detail:{token:auth.token}}));
        return true;
      }
      const {refreshToken}=native;
      if (!refreshToken || old!==auth) return false;
      const res=await originalFetch(apiRoot+'/v1/auth/refresh',{method:'POST',redirect:'error',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({refreshToken})});
      if (old!==auth) return false;
      if (res.status===401 || res.status===403) {await expire();location.replace('./index.html?reason=session-expired');return false;}
      if (!res.ok) throw new TypeError('Session renewal unavailable');
      const out=await res.json();
      if(old!==auth || !out.ok || !out.token || !out.refreshToken) return false;
      if (out.activeProfile?.profileId!==old.activeProfile?.profileId ||
          out.activeProfile?.tenantId!==old.activeProfile?.tenantId) {
        await end();location.replace('./index.html?reason=session-expired');return false;
      }
      await save({...old,...out},true);
      window.dispatchEvent(new CustomEvent('gg:renewed',{detail:{token:auth.token}}));
      if (auth.requiresPasswordChange) {
        await window.GGBackground({op:'clear'});
        location.replace('./first_login_password_change.html');
        return false;
      }
      return true;
    }
    function renew(){
      if (!renewing) renewing=rotate().finally(()=>{renewing=null;});
      return renewing;
    }
    // Update only authenticated requests to our configured gateway, before dispatch.
    const issued=new Set();
    window.fetch=async(input,options={})=>{
      if(!auth || !navigator.onLine || auth.isDemo || auth.requiresPasswordChange || typeof input!=='string' ||
         !input.startsWith(apiRoot+'/v1/') || input.includes('/auth/refresh')) return originalFetch(input,options);
      issued.add(auth.token);
      const headers=new Headers(options.headers);
      const url=new URL(input);
      const json=typeof options.body==='string' && options.body.startsWith('{')?JSON.parse(options.body):null;
      const bearer=headers.get('Authorization')?.replace(/^Bearer /,'');
      const query=url.searchParams.get('token');
      if (![bearer,query,json?.token].some(t=>issued.has(t))) return originalFetch(input,options);
      if (Date.parse(auth.expiresAt)<=Date.now()+15000 && !await renew()) throw Error('Sign in again');
      if (!auth) throw Error('Session closed');
      if (issued.has(bearer)) headers.set('Authorization','Bearer '+auth.token);
      if (issued.has(query)) url.searchParams.set('token',auth.token);
      if (issued.has(json?.token)) options={...options,body:JSON.stringify({...json,token:auth.token})};
      return originalFetch(url.href,{...options,headers,redirect:'error'});
    };
    window.addEventListener('pagehide',()=>{
      if (document.body) document.body.style.visibility='hidden';
    });
    window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});
    window.GGDevice={health:()=>command('deviceHealth'),settings:target=>command('deviceSettings',{target}),
      compatibility:()=>command('compatibility')};
    window.GGTrip=(action,scope={})=>command('tripLocation',{...scope,action});
    const diagnosticKey=()=>{
      const p=JSON.parse(localStorage.getItem('gg_auth')||'null')?.activeProfile;
      return p?.tenantId && p?.profileId?'gg_diag:'+p.tenantId+':'+p.profileId:null;
    };
    window.GGDevice.key=diagnosticKey;
    window.GGDevice.flag=code=>{
      try {
        const key=diagnosticKey();
        if(key && localStorage.getItem(key) && ['runtime_error','push_registration_failed'].includes(code)){
          localStorage.setItem(key+':'+code,String(Date.now()));
          window.dispatchEvent(new Event('gg:issue'));
        }
      } catch {}
    };
    for(const event of ['error','unhandledrejection'])
      window.addEventListener(event,()=>window.GGDevice.flag('runtime_error'));
    window.GGSession={start,read,end,expire,renew,update:value=>{
      if (!auth || value.session!==auth.session) throw Error('Session closed');
      return save({...value,token:auth.token,expiresAt:auth.expiresAt},false);
    },
      calendar:(count,expires)=>command('calendar',{count,expires}),
      offline:()=>command('offline')};
  }
  // Only installed shells provide a background queue. Never send payloads to a browser dialog.
  window.GGBackground = async function(command) {
    try {
      if (window.GGNative?.supportsOfflineJobs?.()) return window.prompt('gg:offline',JSON.stringify(command));
      const handler=window.webkit?.messageHandlers?.ggOffline;
      if (handler) return await handler.postMessage(JSON.stringify(command));
    } catch (_) { /* Keep the WebView copy available for foreground retries. */ }
    return 'unavailable';
  };
})();

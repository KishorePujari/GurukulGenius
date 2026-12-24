(async function(){
  'use strict';
  const session=window.GGSession;
  try{
    const auth=await session.read();
    if(!auth?.token || !GGSync.identity() || auth.isDemo || auth.requiresPasswordChange)return session.offline();
    Object.assign(window.GGShell,{
      getActiveProfile:()=>auth.activeProfile,
      getSessionToken:()=>auth.token,
      api:path=>GG_CONFIG.API_V1_ROOT+path,
      postJson:async()=>({offline:true,ok:false})
    });
    // The native uploader owns retries while the gateway is unavailable.
    if(await GGData.open(auth,()=>{}) || await GGRegister.openOffline(auth,()=>{}))return;
  }catch{ /* No usable local session or cached data. */ }
  await session.offline();
})();

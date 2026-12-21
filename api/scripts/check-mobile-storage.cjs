// Optional integration check: run with playwright-core and Chrome on PATH.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');

async function check(mode){
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'gg-restart-'));
  let context;
  async function launch(){
    context=await chromium.launchPersistentContext(profile,{
      channel:'chrome',headless:true,userAgent:mode==='ios'?'Test GurukulGeniusMobile':'Test'
    });
    const page=await context.newPage();
    await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main></main>'}));
    await page.goto('https://school.test/');
    if(mode==='android') await page.evaluate(()=>window.GGNative={});
    await page.addScriptTag({path:path.resolve(__dirname,'../../web/session-sync.js')});
    return page;
  }
  try {
    let page=await launch();
    await page.evaluate(async()=>{
      localStorage.gg_auth=JSON.stringify({token:'session',activeProfile:{tenantId:'school',profileId:'teacher'}});
      await Promise.all(['draft','attendance-pending','recent-students'].map(name=>GGSync.write(name,{value:name})));
      await GGSync.write('expired',{value:1},0);
    });
    await context.close();
    page=await launch();
    const result=await page.evaluate(async()=>{
      const values=await Promise.all(['draft','attendance-pending','recent-students','expired'].map(name=>GGSync.read(name)));
      const auth=localStorage.gg_auth;
      localStorage.gg_auth=auth.replace('teacher','parent');
      const other=await GGSync.read('draft');
      localStorage.gg_auth=auth;
      const keys=await new Promise((resolve,reject)=>{
        const db=indexedDB.open('gg-session-sync');
        db.onsuccess=()=>{
          const all=db.result.transaction('snapshots').objectStore('snapshots').getAll();
          all.onsuccess=()=>resolve(all.result.filter(x=>x instanceof CryptoKey).map(k=>k.extractable));
          all.onerror=()=>reject(all.error);
        };
      });
      await GGSync.clear();
      return {values:values.map(v=>v?.value||null),other,keys,after:await GGSync.read('draft')};
    });
    assert.deepEqual(result.values,mode==='browser'?[null,null,null,null]:['draft','attendance-pending','recent-students',null]);
    assert.equal(result.other,null);
    assert.equal(result.after,null);
    if(mode!=='browser') assert.deepEqual(result.keys,[false,false]);
    console.log(mode,'restart, isolation, expiry and clearing passed');
  } finally {
    await context?.close();
    fs.rmSync(profile,{recursive:true,force:true});
  }
}
(async()=>{for(const mode of ['android','ios','browser']) await check(mode);})();

const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const fs=require('node:fs');
    for(const file of ['shell','offline-register','offline-data','dashboard']){
      const source=fs.readFileSync(path.resolve(__dirname,'../../web/'+file+'.js'),'utf8');
      assert.doesNotMatch(source,/savedClasses|openOffline|GGData\?*\.open\(|savedReader/);
    }
    assert(!fs.readFileSync(path.resolve(__dirname,'../../shared/release-web.txt'),'utf8').includes('offline-reader.js'));
    const login=require('node:fs').readFileSync(path.resolve(__dirname,'../../web/index.html'),'utf8')
      .replace(/<script[^>]*><\/script>/g,'');
    for(const mode of ['first','missing','saved','manual']){
      const page=await browser.newPage();
      page.setDefaultTimeout(3000);
      await page.route('**/*',route=>route.fulfill({contentType:'text/html',
        body:route.request().url().includes('index.html')?login:'<body></body>'}));
      await page.goto('http://localhost/index.html'+(mode==='manual'?'?reason=retry':''));
      await page.evaluate(mode=>{
        Object.defineProperty(navigator,'onLine',{value:false});
        window.GGSync={mobile:true,identity:()=>mode==='first'?null:'test'};
        window.GGSession={read:async()=>mode==='missing'?null:{token:'test'}};
        window.fetch=async()=>{throw new TypeError('Offline');};
      },mode);
      await page.addScriptTag({path:path.resolve(__dirname,'../../web/app.js')});
      if(mode==='manual')await page.locator('#resumeSessionBtn').click();
      if(mode==='manual'||mode==='saved')await page.waitForURL('**/dashboard.html');
      else {
        assert(await page.locator('#resumeSessionBtn').isHidden());
        assert.match(await page.locator('#message').textContent(),/Connect/);
        assert.match(page.url(),/index.html$/);
      }
      await page.close();
    }
    console.log('Offline login: first use, missing session, automatic and manual resume passed');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

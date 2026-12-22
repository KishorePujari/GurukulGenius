const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(4000);
      const profile={tenantId:'school',profileId:'self',roleCode:'SUPER_ADMIN',name:'Sample User'};
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      const actions={};
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if (!file.startsWith('v1/')||file.endsWith('/events')) return route.abort();
        const op=file.split('/').pop();
        if(file.includes('/store/'))actions[op]=route.request().postDataJSON();
        const order={po:'PO1',vendor:'Supplier',state:'Approved',category:'Supplies',lines:[{sku:'PEN',price:150,quantity:8,received:0}]};
        const stock={sku:'PEN',unit:'box',name:'Pens',stock:'4',minimum:2};
        const tab=actions.read?.tab;
        const rows=tab==='stock'?[stock]:tab==='orders'?[order]:[{...order,ref:'GR1',state:null,lines:[{sku:'PEN',quantity:3,price:150}]}];
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['procurement.view'],effectiveFeatureFlags:[]},rows,access:{stock:true,manage:true,invoice:true,damage:true,transfer:true},
          destinations:[{id:'dest',name:'Destination'}],
          schools:[{id:'school',name:'School'}],campuses:[{id:'main',name:'Main campus'}],categories:['Supplies']}});
      });
      await page.goto('https://localhost/procurement.html');
      const click=act=>page.click('[data-act="'+act+'"]');
      const fill=(name,value)=>page.fill('#storeForm [name="'+name+'"]',value);
      const save=async()=>{await page.click('#storeSave');await page.waitForSelector('#enrollDialog',{state:'hidden'});};
      await click('order');
      for(const [k,v] of Object.entries({po:'PO1',vendor:'Supplier',purpose:'Test',sku:'PEN',quantity:'8',price:'1.50'}))await fill(k,v);
      await page.selectOption('[name=category]','Supplies');
      await save();
      assert.equal(actions.order.lines[0].price,150);
      await click('receive:0');
      await fill('ref','GR1');
      await fill('purpose','Delivery');
      await fill('PEN','3');
      await save();
      assert.equal(actions.receive.lines[0].quantity,3);
      await click('invoice:0');
      await fill('bill','SUP01');
      await fill('amount','4.50');
      await save();
      assert.equal(actions.invoice.amount,450);
      assert.equal(actions.invoice.campusId,'main');
      await click('stock');
      await click('issue:0');
      await fill('ref','IS01');
      await fill('purpose','Class');
      await fill('quantity','1');
      await save();
      assert.equal(actions.issue.lines[0].sku,'PEN');
      await click('damage:0');
      await page.selectOption('[name=operation]','Quarantine');
      await fill('ref','DAM1');await fill('quantity','1');await fill('reason','Broken');
      await save();
      assert.equal(actions.damage.operation,'Quarantine');
      await click('dispatch:0');
      await page.selectOption('[name=destination]','dest');
      await fill('ref','MOVE1');await fill('quantity','1');await fill('reason','Requested');
      await save();
      assert.equal(actions.dispatch.destination,'dest');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Store passed at',width);
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

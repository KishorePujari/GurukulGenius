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
        if(file.includes('/books/')) actions[op]=route.request().postDataJSON();
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,snapshot:{...profile,
          effectivePermissions:['fees.books.view','fees.books.manage','fees.books.approve'],effectiveFeatureFlags:[]},
          schools:[{id:'school',name:'School'}],campuses:[{id:'main',name:'Main campus'}],access:{manage:true,approve:true,close:true,export:true},
          schedules:[],version:'test',report:{start:'2021-04-01',end:'2022-03-31',trial:[],holds:{},assets:'0',liabilities:'0',equity:'0',result:'0'},
          categories:['Rent'],bills:[{campus:'main',id:'bill',vendor:'Office',amount:10000,paid:2500,state:'Approved',category:'Rent'}],
          cash:100,summary:[{campus:'main',debit:'Expense: Rent',credit:'Vendor payable',income:0,expense:10000,amount:10000}],
          budgets:[],journal:[],vendors:[]}});
      });
      await page.goto('https://localhost/expense_books.html');
      const click=act=>page.click('[data-act="'+act+'"]');
      const fill=(name,value)=>page.fill('#bookForm [name="'+name+'"]',value);
      const save=async()=>{await page.click('#bookSave');await page.waitForSelector('#enrollDialog',{state:'hidden'});};
      await click('create');
      await fill('vendor','Office');
      await fill('amount','100.01');
      await fill('bill','B01');
      await fill('purpose','Building');
      await save();
      assert.equal(actions.create.amount,10001);
      assert.equal(actions.create.campusId,'main');
      await click('pay:0');
      assert.match(await page.innerText('#bookFields'),/No funds will be sent/);
      await fill('reference','UTR111');
      await save();
      assert.equal(actions.pay.amount,7500);
      await click('schedule:0');
      await save();
      assert.equal(actions.schedule.id,'bill');
      await click('summary');
      await page.getByText('Account movements').waitFor();
      await click('annual');
      await page.getByText('Trial balance').waitFor();
      await click('close');
      await fill('reason','Test signoff');
      await save();
      assert.equal(actions.close.version,'test');
      assert.equal(actions.close.campusId,null);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Expense books passed at',width);
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

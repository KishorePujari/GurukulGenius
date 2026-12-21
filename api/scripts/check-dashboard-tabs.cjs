const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for (const width of [390,1366]) {
      const page=await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(3500);
      const errors=[],requests=[];
      page.on('pageerror',err=>errors.push(err.message));
      const profile={tenantId:'school',profileId:'self',roleCode:width===390?'PARENT':'TEACHER',name:'Sample User'};
      let permissions=['dashboard.view','notifications.view'];
      await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
      await page.route('**/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        if (/^[a-z_.-]+\.(js|html|css)$/.test(file))
          return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if(!file.startsWith('v1/')) return route.abort();
        requests.push(file);
        if(file.endsWith('/events')) return route.abort();
        return route.fulfill({json:{ok:true,profiles:[profile],activeProfile:profile,
          snapshot:{...profile,effectivePermissions:permissions,effectiveFeatureFlags:[]},
          preferences:[],messageTypes:[],reminderTypes:[],threads:[],rows:[],profile:null}});
      });
      const check=async id=>{
        await page.locator('#'+id+'TabBtn.active[aria-selected=true]').waitFor();
        assert.equal(await page.locator('.dashboard-tab-btn:visible').count(),5);
        assert.equal(await page.locator('.dashboard-tab-btn.active').count(),1);
        assert.equal(await page.locator('#pageAccessStatus').isVisible(),false);
      };
      await page.goto('https://localhost/dashboard.html');
      await check('dashboard');
      await page.click('#notificationsTabBtn');
      await check('notifications');
      await page.click('#profileTabBtn');
      await check('profile');
      await page.getByText(/Sample User/).first().waitFor();
      assert.equal(await page.locator('#personalStaffCard').isVisible(),false);
      if (width===390) assert.ok(!requests.some(url=>url.includes('/self/')));
      await page.click('#tasksTabBtn');
      await check('tasks');
      await page.locator('#tasksTabPane').waitFor();
      await page.click('#dashboardTabBtn');
      await check('dashboard');
      await page.click('#userAvatarBtn');
      await check('profile');
      permissions=[];
      await page.reload();
      await page.locator('#personalPasswordForm').waitFor();
      assert.equal(await page.locator('#notificationsTabBtn').isVisible(),false);
      assert.equal(await page.locator('#dashboardTabBtn').isVisible(),false);
      assert.deepEqual(errors,[]);
      await page.close();
      console.log(width,'tabs, tasks, profile and permission checks passed');
    }
  } finally {await browser.close();}
})();

const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const {packRows}=require('../src/middleware/row-sync.ts');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:390,height:820}});
    page.setDefaultTimeout(5000);
    const profile={tenantId:'school',profileId:'parent',roleCode:'PARENT',name:'Parent'};
    const errors=[],headers=[];
    let summaries=0,denied=false,badges=0;
    let rows=Array.from({length:20},(_,id)=>({id,title:'Test '+id,body:'a'.repeat(280)}));
    await page.addInitScript(p=>localStorage.gg_auth=JSON.stringify({token:'mock',activeProfile:p}),profile);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),file=url.pathname.slice(1);
      if(/^[a-z_.-]+\.(js|html|css)$/.test(file))
        return route.fulfill({path:path.resolve(__dirname,'../../web',file)});
      if(!file.startsWith('v1/')||file.endsWith('/events'))return route.abort();
      if(file.endsWith('/inbox/summary')){
        badges++;
        return route.fulfill({json:{ok:true,unreadMessages:3,newestUnread:'abc'}});
      }
      if(file==='v1/attendance/ward-summary'){
        summaries++;
        assert.equal(url.searchParams.get('studentId'),'child');
        const months=url.searchParams.get('series').split(',');
        assert.equal(months.length,12);
        const date=url.searchParams.get('month')+'-07';
        return route.fulfill({json:{ok:true,totals:{present:1,halfDay:1},daily:[{date,present:1,halfDay:1}],
          trend:{previous:[],months:months.map(month=>({month,totals:{present:1}}))}}});
      }
      if(file==='v1/homework'){
        assert.equal(url.searchParams.has('token'),false);
        assert.equal(route.request().headers().authorization,'Bearer mock');
        const header=route.request().headers()['x-gg-rows'];
        headers.push(header);
        if(denied)return route.fulfill({status:403,json:{ok:false,error:'Denied'}});
        const body={ok:true,rows};
        const result=packRows(body,header);
        if(headers.length===2){
          assert.ok(result.ggDelta);
          console.log('Synthetic refresh bytes (JSON vs patch + baseline):',JSON.stringify(body).length,
            JSON.stringify(result).length+header.length);
        }
        return route.fulfill({json:result});
      }
      return route.fulfill({json:{ok:true,activeProfile:profile,profiles:[profile],wards:[{studentId:'child',fullName:'Child'}],
        academicYears:[{name:'2026-2027',isCurrent:true}],institutions:[{id:'school'}],
        snapshot:{...profile,effectivePermissions:['attendance.view','notifications.view'],effectiveFeatureFlags:[]}}});
    });
    await page.goto('https://localhost/attendance_parent.html');
    await page.locator('#atpCalendar .gm-day[data-tone=HALF_DAY]').click();
    await page.locator('.gm-detail').getByText('Half day: 1 / Present: 1').waitFor();
    assert.equal(summaries,1);
    const read=()=>page.evaluate(()=>GGShell.getJson(GGShell.api('/homework?token=mock&page=1')));
    await page.evaluate(async()=>{
      const get=()=>GGShell.getJson(GGShell.api('/homework?token=mock&page=1'));
      const [a,b]=await Promise.all([get(),get()]);
      a.rows[1].title='Changed locally';
      if(b.rows[1].title!=='Test 1')throw Error('Shared mutable rows');
    });
    assert.deepEqual(headers,['v1']);
    rows=[{...rows[0],title:'Server update'},...rows.slice(1,-1).reverse()];
    assert.deepEqual((await read()).rows,rows);
    denied=true;
    assert.equal((await read()).ok,false);
    denied=false;
    await read();
    assert.equal(headers.at(-1),'v1');
    await page.evaluate(()=>GGShell.getJson(GGShell.api('/homework?token=mock&page=2')));
    assert.equal(headers.at(-1),'v1');
    await page.locator('#inboxBell b').filter({hasText:'3'}).waitFor();
    assert.equal(badges,1);
    assert.deepEqual(errors,[]);
    console.log('Single attendance summary, concurrent reads, deltas, page isolation and denial passed');
  }finally{await browser.close();}
})();

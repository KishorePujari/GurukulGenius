import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {productionAsset} from '../../shared/release-web.mjs';

const browser=await chromium.launch({channel:'chrome'});
try {
  for(const screen of ['attendance_take','manage_homework','homework_parent','timetable']){
    const page=await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(4000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(screen,e.stack);});
    await page.route('https://school.test/**',r=>r.fulfill({contentType:'text/html',
      body:'<body data-schedule="timetable" data-title="My Timetable"></body>'}));
    await page.goto('https://school.test/'+screen+'.html');
    await page.context().setOffline(true);
    await page.evaluate(screen=>{
      const roleCode=screen==='homework_parent'?'PARENT':'TEACHER';
      const profile={tenantId:'school',campusId:'campus',profileId:'profile',roleCode};
      const auth={session:'opaque',activeProfile:profile};
      localStorage.gg_auth=JSON.stringify(auth);
      localStorage.gg_active_ward_school_profile='student';
      window.GG_CONFIG={nativeApp:true,API_ROOT:location.origin,API_V1_ROOT:location.origin+'/v1'};
      window.GGSession={read:async()=>({...auth,token:'opaque'})};
      window.GGBundledScreen=screen!=='homework_parent';
      const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
      const section={id:'section',name:'A',label:'Grade A',campusId:'campus',courseId:'course',academicYearId:'year',
        daily:true,taken:[],periods:[],students:[{id:'one',name:'First',roll:'1'},{id:'two',name:'Second',roll:'2',leave:true}]};
      const records={
        'teacher-roster':{day,profileId:'profile',institutionId:'school',classes:[section]},
        'feed:homework':{rows:[{title:'Reading',body:'Read <b>carefully</b>',date:day}]},
        'feed:timetable':{rows:[{id:day,body:'09:00-10:00 Mathematics'}]},
        'feed:homework-editor':{canCreate:true,institutions:[{id:'school',name:'School'}],
          campuses:[{id:'campus',name:'Main'}],courses:[{id:'course',name:'Grade'}],sections:[section],
          periods:[],subjects:[],academicYears:[]}
      };
      window.writes={};
      window.webkit={messageHandlers:{ggRecords:{postMessage:async raw=>{
        const q=JSON.parse(raw),k=q.resource;
        if(q.op==='put')writes[k]=JSON.parse(q.payload);
        const data=writes[k]||records[k],expires=Date.now()+60000;
        return data?{payload:JSON.stringify({syncedAt:Date.now(),expires,...data}),expires,revision:'rev'}:{};
      }}}};
    },screen);
    for(const file of ['styles.css','timetable.css'])await page.addStyleTag({content:productionAsset(file).toString()});
    for(const name of ['shell','session-sync','offline-work','offline-register','offline-workflows','offline-data','attendance_common',screen])
      await page.addScriptTag({content:productionAsset(name+'.js').toString()});
    await page.locator('#pageAccessStatus').filter({hasText:'Offline'}).waitFor();
    if(screen==='attendance_take'){
      await page.waitForSelector('[data-gallery-student="one"]',{state:'attached'});
      await page.evaluate(()=>document.getElementById('atAllPresent').click());
      await page.locator('#atSaveBtn').click();
      await page.waitForFunction(()=>writes['attendance-pending']);
      const rows=await page.evaluate(()=>writes['attendance-pending'].item.payload.registers[0].entries);
      assert.deepEqual(rows.map(r=>r.status),['PRESENT','LEAVE']);
    }else if(screen==='manage_homework'){
      await page.locator('#hwModalTitleField').fill('Private title');
      assert(!await page.locator('#hwSaveBtn').isVisible());
      await page.getByRole('button',{name:'Save private draft'}).click();
      await page.waitForFunction(()=>Object.keys(writes).length);
      assert.equal(await page.evaluate(()=>Object.values(writes)[0].value.fields.hwModalTitleField),'Private Title');
    }else if(screen==='homework_parent'){
      await page.getByText('Read <b>carefully</b>').waitFor();
      assert.equal(await page.locator('#hwpFeed a').count(),0);
    }else await page.getByText('09:00-10:00 Mathematics').waitFor();
    await page.evaluate(()=>{localStorage.gg_read_epoch='revoked';dispatchEvent(new Event('gg:reads-revoked'));});
    assert.equal(await page.locator('#pageContent').count(),0);
    assert.deepEqual(errors,[]);
    console.log(screen,'passed');
    await page.close();
  }
}finally{await browser.close();}

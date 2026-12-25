const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:820}});
      const profile={tenantId:'school',profileId:'teacher',roleCode:'TEACHER',campusId:'main'};
      const writes=[];
      let reachable=false,bootstrap=true;
      let permissions=['attendance.manage','homework.manage','students.view'];
      page.setDefaultTimeout(4000);
      page.on('pageerror',err=>console.error(err));
      await page.route('**/*',r=>{
        const file=new URL(r.request().url()).pathname.slice(1);
        if (/^(sync_center.html|sync_center.js|sync_center.css|shell.js|config.js|styles.css|session-sync.js|offline-work.js)$/.test(file))
          return r.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if (!file.startsWith('v1/')) return r.abort();
        if (file==='v1/health') {
          assert.equal(r.request().headers().authorization,undefined);
          return r.fulfill({status:reachable?200:503,json:{ok:reachable}});
        }
        if (!bootstrap && file.endsWith('/bootstrap')) return r.fulfill({status:503,json:{ok:false}});
        if (file.endsWith('/bootstrap')) return r.fulfill({json:{ok:true,activeProfile:profile,profiles:[profile],
          snapshot:{...profile,effectivePermissions:permissions,effectiveFeatureFlags:[]}}});
        if (r.request().method()==='POST') {
          writes.push([file,r.request().postDataJSON()]);
          if (file.endsWith('/draft')) return r.fulfill({status:409,json:{ok:false}});
        }
        return r.fulfill({json:{ok:true}});
      });
      await page.addInitScript(p=>{
        localStorage.gg_auth=JSON.stringify({token:'mock-token',activeProfile:p});
        const bridge=raw=>{
          const {kind,id,op,body}=JSON.parse(raw);
          if (op==='clear') {sessionStorage.clear();return 'ok';}
          if (op==='queue') {
            if(body.token!=='mock-token'||body.profileId!=='teacher') throw Error('Wrong session');
            sessionStorage[kind]=id;
            return 'pending';
          }
          if (sessionStorage[kind]!==id) return 'missing';
          if (op==='cancel') sessionStorage.removeItem(kind);
          return kind==='attendance'?'ok':'conflict';
        };
        window.GGNative={};
        window.GGDevice={
          health:async()=>({platform:innerWidth<600?'android':'ios',alerts:window.reviewed?'on':'off',
            os:36,build:1,background:'restricted',lowPower:true,dataSaver:true,autostartGuide:innerWidth<600}),
          settings:async target=>{window.reviewed=target;return {ok:true};}
        };
        if (innerWidth<600) {
          window.GGNative.supportsOfflineJobs=()=>true;
          window.prompt=(_,raw)=>bridge(raw);
        } else window.webkit={messageHandlers:{ggOffline:{postMessage:bridge}}};
      },profile);
      await page.goto('https://localhost/sync_center.html');
      await page.getByText('No uploads waiting').waitFor();
      const health=page.locator('#deviceHealth');
      assert.ok(await page.locator('#retryAll').isHidden());
      assert.ok(await page.locator('#deviceChecks').isHidden());
      await page.locator('#syncHelp summary').click();
      await health.getByText(/reach your school/).waitFor();
      assert.doesNotMatch(await health.innerText(),/Android API|Build 1|Compatibility/);
      await health.getByText(width===390?'Background autostart':'Background App Refresh',{exact:true}).waitFor();
      await health.getByRole('button',{name:'Review Notifications settings'}).click();
      assert.equal(await page.evaluate(()=>window.reviewed),'alerts');
      reachable=true;
      await page.evaluate(()=>window.dispatchEvent(new Event('gg:unlocked')));
      await health.getByText('Allowed',{exact:true}).waitFor();
      await health.getByText(/Connected to your school/).waitFor();
      assert.equal(writes.length,0);
      await page.addScriptTag({path:path.resolve(__dirname,'../../web/device-intelligence.js')});
      await page.evaluate(()=>{
        GGDevice.key=()=> 'test-consent';
        GGShell.compatibilityRevision=()=>6;
        GGShell.recoveryId=()=> '197f0428-dca3-4418-a8b3-e0d986cd2038';
        sessionStorage.setItem('test-consent:outcome',JSON.stringify({feature:'rowSync',success:true,revision:6,recoveryId:GGShell.recoveryId(),at:Date.now()}));
        GGDevice.health=async()=>({platform:innerWidth<600?'android':'ios',maker:innerWidth<600?'xiaomi':'apple',
          os:innerWidth<600?34:18,build:12,alerts:'off',camera:false,secret:'private'});
        GGDiagnostics.start();
      });
      assert.equal(writes.length,0);
      let attempts=0;
      await page.route('**/sync-telemetry/device',route=>{
        const body=route.request().postDataJSON();
        assert.equal(route.request().headers().authorization,'Bearer mock-token');
        assert.deepEqual(Object.keys(body).sort(),['build','institutionId','issues','maker','os','outcome','platform','profileId','recoveryId','revision']);
        assert.equal(body.recoveryId,'197f0428-dca3-4418-a8b3-e0d986cd2038');
        assert.deepEqual(body.outcome,{feature:'rowSync',success:true});
        assert.equal(body.revision,6);
        assert.ok(body.issues.includes('alerts_off') && body.issues.includes('no_camera'));
        return route.fulfill({status:++attempts===1?503:204});
      });
      assert.ok(await page.locator('#shareDiagnostics').isHidden());
      await page.locator('#reportSettings summary').click();
      assert.ok(await page.locator('#diagnosticInfo').isVisible());
      await page.locator('#shareDiagnostics').check();
      await page.getByText(/Will retry automatically/).waitFor();
      await page.evaluate(()=>{
        localStorage.removeItem('test-consent:last');
        GGDiagnostics.start();
      });
      await page.getByText('Diagnostics shared.').waitFor();
      await page.evaluate(()=>GGDiagnostics.start());
      await page.getByText(/Last shared/).waitFor();
      assert.equal(attempts,2);
      await page.locator('#shareDiagnostics').uncheck();
      assert.equal(await page.evaluate(()=>localStorage.getItem('test-consent:last')),null);
      await page.evaluate(async()=>{
        const key=GGWork.draftKey(GGWork.draftScope('homework'));
        await GGSync.write(key,{value:null,lastSync:Date.now()},GGWork.lifetime);
      });
      await page.reload();
      const homework=page.locator('.sync-row').filter({hasText:'Homework'});
      await page.getByText('No uploads waiting').waitFor();
      assert.equal(await homework.count(),0);
      await page.evaluate(async()=>{
        const key=GGWork.draftKey(GGWork.draftScope('homework'));
        if(GGWork.draftLifetime!==604800000 || GGWork.lifetime!==28800000) throw Error('Unexpected retention');
        const store=await GGSync.vault(key);
        const syncedAt=Date.now()-6*86400000-1000;
        await store.save({syncedAt,value:{action:'save',revision:'aging',fields:{title:'private'}}},GGWork.draftLifetime);
        const saved=await store.read();
        if(saved.expires!==syncedAt+604800000) throw Error('Wrong deadline');
      });
      await page.reload();
      await homework.getByText(/Less than a day left/).waitFor();
      await page.evaluate(async()=>{
        const scope=GGWork.draftScope('homework');
        await GGSync.write(GGWork.draftKey(scope),{value:{action:'save',revision:'original',fields:{title:'Private title'}}},GGWork.lifetime);
        await GGSync.write(GGWork.attendance,{item:{payload:{institutionId:'school',profileId:'teacher',requestId:'original-id'}}},GGWork.lifetime);
        await GGSync.write('recent-students',{recent:['Private name']});
      });
      await page.reload();
      await page.getByText(/2 awaiting sync/).waitFor();
      assert.doesNotMatch(await page.locator('#syncCenter').innerText(),/Private title|Private name|Communication/);
      assert.equal(await page.locator('a[href="./sync_center.html"]').count(),1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.locator('#retryAll').click();
      await page.getByText('1 needs review',{exact:true}).waitFor();
      assert.equal(writes.length,2);
      assert.equal(writes[0][1].requestId,'original-id');
      assert.equal(writes[1][1].revision,'original');
      assert.equal(writes[1][0],'v1/sync-telemetry/draft');
      assert.ok(await page.locator('#retryAll').isDisabled());
      await page.reload();
      await page.getByText('Conflict',{exact:true}).waitFor();
      assert.equal(writes.length,2);
      await page.evaluate(()=>{
        const anchor=document.createElement('div');
        document.getElementById('syncCenter').prepend(anchor);
        GGWork.draft('homework',anchor,null,[]);
      });
      await page.getByText('Discard draft',{exact:true}).click();
      await page.getByText(/Local copy discarded/).waitFor();
      assert.equal(writes.length,2);
      const handoff=await page.evaluate(async()=>{
        const scope=GGWork.draftScope('homework');
        const results=[];
        for (const [s,key,value] of [
          [null,GGWork.attendance,{item:{payload:{institutionId:'school',profileId:'teacher',requestId:'a'}}}],
          [scope,GGWork.draftKey(scope),{value:{action:'save',revision:'b',fields:{title:'private'}}}]
        ]) {
          await GGSync.write(key,value,GGWork.lifetime);
          results.push(await GGWork.background(s,await GGSync.read(key),'queue'));
        }
        return results;
      });
      assert.deepEqual(handoff,['pending','pending']);
      await page.reload();
      await page.getByText('Conflict',{exact:true}).waitFor();
      await page.getByText('Synced',{exact:true}).waitFor();
      assert.equal(writes.length,2);
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('attendance')),null);
      if (width===390) {
        const recovery=await page.evaluate(async()=>{
          const scope=GGWork.draftScope('homework'),key=GGWork.draftKey(scope);
          const ops=[];
          let state='missing';
          window.GGBackground=async cmd=>{
            if(cmd.op==='status')return state;
            ops.push([cmd.op,cmd.id]);
            state=cmd.op==='cancel'?'missing':'pending';
            return state;
          };
          await GGSync.write(key,{value:{action:'save',revision:'recover',fields:{title:'still private'}}},GGWork.lifetime);
          await GGWork.recoverMobileDrafts();
          await GGWork.recoverMobileDrafts();
          const results=[];
          for(const status of [502,200,200]){
            const success=results.length===2;
            window.fetch=async()=>new Response(success?'{"ok":true}':'<html>unavailable</html>',{status});
            await GGWork.retry(scope);
            const stored=await GGSync.read(key);
            results.push([stored.value.revision,stored.value.action||null,!!stored.lastSync]);
          }
          return {ops,results};
        });
        assert.deepEqual(recovery.ops,['restore','queue','queue','cancel'].map(op=>[op,'recover']));
        assert.deepEqual(recovery.results,[['recover','save',false],['recover','save',false],['recover',null,true]]);
        const tap=await page.evaluate(async()=>{
          const scope=GGWork.draftScope('homework'),key=GGWork.draftKey(scope);
          const ops=[];
          window.GGBackground=async cmd=>{
            if(cmd.op==='status')return 'pending';
            ops.push({op:cmd.op,id:cmd.id});
            return 'pending';
          };
          window.fetch=async()=>new Response('{"ok":true,"draft":null}');
          const anchor=document.createElement('div');
          document.body.append(anchor);
          const form=GGWork.draft('homework',anchor,null,[]);
          const bar=anchor.previousElementSibling;
          for(let i=0;i<100&&!bar.querySelector('span').textContent;i++)await new Promise(r=>setTimeout(r,10));
          window.fetch=async()=>{throw new TypeError('Server unreachable');};
          bar.querySelector('button').click();
          const immediate=ops.length===1 && ops[0].op==='queue';
          for(let i=0;i<100 && ops.length<2;i++)await new Promise(r=>setTimeout(r,10));
          const local=await GGSync.read(key);
          form.dispose();
          return {immediate,queued:ops.length>=2 && ops.every(o=>o.op==='queue' && o.id===local.value.revision),
            pending:local.value.action==='save'};
        });
        assert.deepEqual(tap,{immediate:true,queued:true,pending:true});
      }
      const isolation=await page.evaluate(async()=>{
        const prior=localStorage.gg_auth;
        const generation=localStorage.gg_mobile_vault;
        const meta=JSON.parse(prior);
        const scope=GGWork.draftScope('homework'), key=GGWork.draftKey(scope);
        window.GGSession={};
        meta.session='original-session';
        localStorage.gg_auth=JSON.stringify(meta);
        await GGSync.write(key,{value:{action:'save',revision:'migration'}},GGWork.lifetime);
        const original=await GGSync.read(key);
        meta.draftSession=meta.session;
        localStorage.gg_auth=JSON.stringify(meta);
        const migrated=await GGSync.read(key);
        localStorage.removeItem('gg_mobile_vault');
        meta.session='new-session';
        localStorage.gg_auth=JSON.stringify(meta);
        const resumed=await GGSync.read(key);
        meta.activeProfile.tenantId='other-school';
        localStorage.gg_auth=JSON.stringify(meta);
        const other=await GGSync.read(key);
        localStorage.gg_auth=prior;
        localStorage.gg_mobile_vault=generation;
        delete window.GGSession;
        return [migrated?.expires===original.expires,resumed?.value.revision,other];
      });
      assert.deepEqual(isolation,[true,'migration',null]);
      permissions=['students.view'];
      await page.reload();
      const copies=page.locator('details.sync-group > summary');
      await copies.waitFor();
      assert.ok(await page.getByText('Available offline').isHidden());
      await copies.click();
      await page.getByText('Available offline').waitFor();
      assert.doesNotMatch(await page.locator('#syncCenter').innerText(),/Attendance|Homework/);
      bootstrap=false;
      await page.reload();
      await health.getByText('Restricted',{exact:true}).waitFor();
      assert.equal(await page.locator('#syncCenter').isVisible(),false);
      console.log(width,'passed');
      await page.close();
    }
  } finally {await browser.close();}
})();

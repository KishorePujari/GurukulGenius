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
      let permissions=['attendance.manage','homework.manage','students.view'];
      page.setDefaultTimeout(4000);
      page.on('pageerror',err=>console.error(err));
      await page.route('**/*',r=>{
        const file=new URL(r.request().url()).pathname.slice(1);
        if (/^(sync_center.html|sync_center.js|sync_center.css|shell.js|config.js|styles.css|session-sync.js|offline-work.js)$/.test(file))
          return r.fulfill({path:path.resolve(__dirname,'../../web',file)});
        if (!file.startsWith('v1/')) return r.abort();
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
        if (innerWidth<600) {
          window.GGNative.supportsOfflineJobs=()=>true;
          window.prompt=(_,raw)=>bridge(raw);
        } else window.webkit={messageHandlers:{ggOffline:{postMessage:bridge}}};
      },profile);
      await page.goto('https://localhost/sync_center.html');
      await page.getByText('No uploads waiting').waitFor();
      await page.evaluate(async()=>{
        const key=GGWork.draftKey(GGWork.draftScope('homework'));
        await GGSync.write(key,{value:null,lastSync:Date.now()},GGWork.lifetime);
      });
      await page.reload();
      const homework=page.locator('.sync-row').filter({hasText:'Homework'});
      await homework.getByText('Nothing queued',{exact:true}).waitFor();
      assert.doesNotMatch(await homework.innerText(),/Last sync/);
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
      await page.getByText(/0 awaiting sync.*1 needs review/).waitFor();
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
      permissions=['students.view'];
      await page.reload();
      await page.getByText('Available offline').waitFor();
      assert.doesNotMatch(await page.locator('#syncCenter').innerText(),/Attendance|Homework/);
      console.log(width,'passed');
      await page.close();
    }
  } finally {await browser.close();}
})();

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {randomUUID} from 'node:crypto';

const source=readFileSync(new URL('../../web/config.js',import.meta.url),'utf8');
const activeProfile={profileId:'p',tenantId:'t'};
for (const platform of ['android','ios']) {
  test(platform+' mobile credentials, concurrent renewal, profile isolation and logout',async()=>{
    const metadata=new Map<string,string>();
    const storage={getItem:(k:string)=>metadata.get(k),setItem:(k:string,v:string)=>metadata.set(k,v),
      removeItem:(k:string)=>metadata.delete(k)};
    const root='https://gateway.example';
    let credentials:any,refreshes=0,redirect='',offline=false,changeProfile=false,expired=false;
    let paused:any;
    const commands=(text:string)=>{
      const m=JSON.parse(text);
      if(m.op==='save') {
        credentials=m;
        credentials.draftSession = paused?.owner===m.owner ? paused.draftSession : m.draftSession||m.session;
        paused=null;
        return JSON.stringify({draftSession:credentials.draftSession});
      }
      if(m.op==='expire') {
        paused={owner:credentials.owner,draftSession:credentials.draftSession};
        credentials=null;
      }
      if(m.op==='end') credentials=null;
      if(m.op==='offline') offline=true;
      if(m.op==='read') return JSON.stringify({token:credentials?.token});
      if(m.op==='renew' && platform==='android' && credentials.token!==m.previous)
        return JSON.stringify({token:credentials.token,expiresAt:credentials.expiresAt});
      if(m.op==='renew') return JSON.stringify({refreshToken:credentials.refreshToken});
      return '{}';
    };
    const requests:any[]=[];
    const window:any={addEventListener(){},dispatchEvent(){},fetch:async(url:string,init:any)=>{
      if(url===root+'/v1/auth/refresh'){
        refreshes++;
        assert.equal(init.redirect,'error');
        assert.equal(JSON.parse(init.body).refreshToken,credentials.refreshToken);
        if(expired) return Response.json({ok:false},{status:401});
        return Response.json({ok:true,token:'renewed-secret',refreshToken:'next-secret',
          expiresAt:new Date(Date.now()+600000).toISOString(),
          activeProfile:changeProfile?{...activeProfile,tenantId:'other'}:activeProfile});
      }
      requests.push({url,...init});
      return Response.json({ok:true});
    }};
    if(platform==='android'){
      window.prompt=(channel:string,text:string)=>channel==='gg:device' && text==='gateway'?root:commands(text);
    } else window.webkit={messageHandlers:{ggSession:{postMessage:commands}}};
    const network=window.fetch;
    const load=()=>{
      window.fetch=network;
      return runInNewContext(source,{window,location:{origin:root,search:'?apiRoot=https://wrong.example',
      replace:(url:string)=>{redirect=url;}},localStorage:storage,crypto:{randomUUID},
      navigator:{onLine:true,userAgent:platform==='android'?'GGAndroidShell/90':''},CustomEvent:class {},Headers,URL,URLSearchParams});
    };
    load();
    const value={token:'first-secret',refreshToken:'refresh-secret',expiresAt:new Date(0).toISOString(),activeProfile};
    await window.GGSession.start(value);
    assert.ok(credentials.persist);
    assert.doesNotMatch(metadata.get('gg_auth')!,/secret/);
    load();
    const old=await window.GGSession.read();
    assert.equal(old.token,value.token);
    const url=root+'/v1/test';
    await Promise.all([window.fetch(url,{headers:{Authorization:'Bearer '+old.token}}),
      window.fetch(url+'?token='+old.token),window.fetch(url,{method:'POST',body:JSON.stringify({token:old.token})})]);
    assert.equal(refreshes,1);
    assert.equal(requests[0].headers.get('Authorization'),'Bearer renewed-secret');
    assert.equal(requests[1].url,url);
    assert.equal(requests[1].headers.get('Authorization'),'Bearer renewed-secret');
    assert.equal(JSON.parse(requests[2].body).token,'renewed-secret');
    await window.GGSession.update(old);
    assert.doesNotMatch(metadata.get('gg_auth')!,/secret/);
    assert.equal((await window.GGSession.read()).session,old.session);
    if(platform==='android'){
      credentials.token='background-secret';
      assert.equal(await window.GGSession.renew(),true);
      assert.equal((await window.GGSession.read()).token,credentials.token);
      assert.equal(refreshes,1);
      assert.doesNotMatch(metadata.get('gg_auth')!,/secret/);
    }
    await window.GGSession.offline();
    assert.ok(offline);
    expired=true;
    assert.equal(await window.GGSession.renew(),false);
    assert.equal(credentials,null);
    assert.equal(metadata.get('gg_draft_reauth'),'1');
    const again=await window.GGSession.start(value);
    assert.notEqual(again.session,old.session);
    assert.equal(again.draftSession,old.draftSession);
    assert.equal(await window.GGSession.renew(),false);
    const other=await window.GGSession.start({...value,activeProfile:{...activeProfile,tenantId:'second'}});
    assert.notEqual(other.draftSession,old.draftSession);
    expired=false;
    changeProfile=true;
    assert.equal(await window.GGSession.renew(),false);
    assert.match(redirect,/session-expired/);
    assert.equal(credentials,null);
    assert.equal(metadata.has('gg_auth'),false);
    await window.GGSession.start({...value,isDemo:true});
    assert.equal(credentials.persist,false);
    await window.GGSession.end();
    assert.equal(requests.at(-1).url,root+'/v1/auth/logout');
  });
}

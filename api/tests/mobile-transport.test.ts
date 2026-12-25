import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {randomUUID} from 'node:crypto';
import {productionAsset} from '../../shared/release-web.mjs';

const source=productionAsset('config.js').toString();
const origin='https://gateway.example.org';
for(const platform of ['android','ios']){
  test(platform+' v91 gateway: opaque session, single renewal, binary, events and cancellation',async()=>{
    const storage=new Map<string,string>();
    const localStorage={getItem:(k:string)=>storage.get(k),setItem:(k:string,v:string)=>storage.set(k,v),
      removeItem:(k:string)=>storage.delete(k)};
    let ref='',wakeups=0,browserCalls=0;
    const listeners=new Map<string,()=>Promise<void>>();
    const requests:any[]=[];
    const session=(text:string)=>{
      const cmd=JSON.parse(text);
      if(cmd.op==='recovery')return JSON.stringify({pending:true});
      if(cmd.op==='save'){
        assert.equal(storage.get('gg_draft_reauth'),'1');
        assert.equal(cmd.token,'one-use-ticket');
        assert.equal(cmd.refreshToken,undefined);
        ref=cmd.session;
      }
      if(cmd.op==='read')return JSON.stringify({token:ref});
      if(cmd.op==='end')ref='';
      return '{}';
    };
    const http=(text:string)=>{
      const cmd=JSON.parse(text);
      requests.push(cmd);
      if(cmd.cancel)return 'ok';
      const reply=(event:any)=>queueMicrotask(()=>window.GGHttpReply(cmd.id,event));
      const json=(body:any)=>reply({status:200,text:JSON.stringify(body)});
      if(cmd.path==='/v1/auth/login')json({ok:true,token:'one-use-ticket',expiresAt:new Date(0).toISOString(),
        activeProfile:{profileId:'teacher',tenantId:'school'}});
      else if(cmd.path==='/v1/auth/refresh'){
        wakeups++;
        json({ok:true,rotated:true,token:ref,expiresAt:new Date(Date.now()+600000).toISOString()});
      }else if(cmd.path==='/v1/files/read')reply({status:200,type:'image/png',base64:'AAEC'});
      else if(cmd.path==='/v1/notifications/inbox/events'){
        reply({status:200,type:'text/event-stream',stream:true});
        reply({chunk:btoa('data: ready\n\n')});
      }else json({ok:true});
      return 'ok';
    };
    const window:any={addEventListener:(key:string,fn:()=>Promise<void>)=>listeners.set(key,fn),dispatchEvent(){}};
    if(platform==='android')window.prompt=(key:string,data:string)=>key==='gg:device'?origin:
      key==='gg:http'?http(data):key==='gg:session'?session(data):'ok';
    else window.webkit={messageHandlers:{ggSession:{postMessage:session},ggHttp:{postMessage:async(t:string)=>http(t)},
      ggOffline:{postMessage:async()=>'ok'}}};
    const load=()=>{
      window.fetch=async()=>{browserCalls++;throw Error('Unexpected browser request');};
      runInNewContext(source,{window,localStorage,location:{origin},crypto:{randomUUID},Headers,Response,URL,
        navigator:{onLine:true,userAgent:platform==='android'?'GGAndroidShell/91':''},atob,ReadableStream,
        setTimeout,clearTimeout,DOMException,CustomEvent:class {}});
    };
    load();
    const login=await window.fetch(origin+'/v1/auth/login',{method:'POST',body:'{}'});
    await window.GGSession.start(await login.json());
    assert.doesNotMatch(storage.get('gg_auth')!,/ticket|refreshToken|"token"/);
    load();
    assert.equal((await window.GGSession.read()).token,ref);
    const headers={Authorization:'Bearer '+ref,'X-GG-App':'android:example:91'};
    const url=origin+'/v1/auth/me/context';
    await Promise.all([window.fetch(url,{headers}),window.fetch(url+'?token='+ref)]);
    assert.equal(wakeups,1);
    assert.equal(requests.at(-1).path,'/v1/auth/me/context');
    assert.equal(requests.at(-1).session,ref);
    const count=requests.length;
    for(const invalid of ['https://other.example/v1/test',origin+'/v1/../outside',url+'?token=wrong',
      url+'?token='+ref+'&token='+ref])
      await assert.rejects(window.fetch(invalid,{headers}));
    assert.equal(requests.length,count);
    const image=await window.fetch(origin+'/v1/files/read',{method:'POST',body:JSON.stringify({token:ref})});
    assert.deepEqual([...new Uint8Array(await image.arrayBuffer())],[0,1,2]);
    const controller=new AbortController();
    const events=await window.fetch(origin+'/v1/notifications/inbox/events',{headers,signal:controller.signal});
    const reader=events.body.getReader();
    assert.equal(new TextDecoder().decode((await reader.read()).value),'data: ready\n\n');
    controller.abort();
    assert.equal(requests.at(-1).cancel,true);
    await listeners.get('online')!();
    assert.equal(wakeups,2);
    await window.GGSession.end();
    assert.equal(requests.at(-1).path,'/v1/auth/logout');
    assert.equal(browserCalls,0);
    assert.equal(ref,'');
  });
}

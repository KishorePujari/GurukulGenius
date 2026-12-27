import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import type {Express,Request,Response} from 'express';
import {createGateway} from '../src/routes/gateway.js';
import {actions as enrollment} from '../src/services/enrollment.js';
import {actions as specials} from '../src/services/special-collections.js';
import {actions as meetings} from '../src/services/parent-meetings.js';
import {actions as events} from '../src/services/events.js';
import {actions as groups} from '../src/services/student-groups.js';
import {interventionActions} from '../src/services/interventions.js';

// Express records :action once. Expand the validated literal enums, including their imported spreads.
function actions(base:string){
  const fixed:Record<string,string>={
    dashboard:'landing personal assignments assign',payroll:'schools options load mark save defaults prepare publish cancel',
    'academics/year-setup':'options preview confirm','people-import':'options template preview confirm history',
    invitations:'activate schools options list issue revoke',licenses:'list billing rates generate checkout save storage',
    'public-admissions':'info apply save resume status upload pay accept','public-giving':'campaign start status cancel pdf impact certificate',
    timetable:'schools options wards read calendar generate recommend save publish teacherHours'
  };
  if(fixed[base])return fixed[base].split(' ');
  if(base==='enrollment')return enrollment.options;
  const aliases:Record<string,string>={fees:'manual-fees','fees/accounts':'payment-routes','fees/finance':'finance',
    'fees/books':'books',store:'procurement','store/assets':'assets','store/distribution':'distribution'};
  const source=readFileSync(new URL('../src/services/'+(aliases[base]||base)+'.ts',import.meta.url),'utf8');
  const enums=[...source.matchAll(/z\.enum\(\[('(?:schools|campuses)'[^\]]*)\]\)/g)];
  assert.equal(enums.length,1,'Register dispatcher '+base);
  const spreads:Record<string,readonly string[]>={specials,'ptm.actions':meetings,'events.actions':events,
    'groups.actions':groups,interventionActions};
  const list=enums[0][1].split(',').map(s=>s.trim()).filter(Boolean).flatMap(s=>{
    if(s.startsWith('...')){
      assert(spreads[s.slice(3)],'Missing spread '+s);
      return spreads[s.slice(3)];
    }
    assert(/^'\w+'$/.test(s),s);
    return s.slice(1,-1);
  });
  return base==='transport'?[...list,'live','sharing']:list;
}

export function endpoints(app:Express){
  const keys=new Set<string>();
  function add(method:string,path:string){
    path=path.replace(/\/$/,'');
    if(path.endsWith('/:action')){
      for(const op of actions(path.slice(4,-8)))add(method,path.replace(':action',op));
    }else keys.add(method.toUpperCase()+' '+path);
  }
  const mounts=[...readFileSync(new URL('../src/server.ts',import.meta.url),'utf8')
    .matchAll(/app\.use\('([^']+)',\s*\w+\);/g)].map(m=>m[1]);
  function visit(stack:any[],prefix=''){
    for(const layer of stack){
      if(layer.handle?.stack){
        const matches=[...new Set(mounts.filter(path=>layer.regexp.exec(path)?.[0]===path))];
        assert.equal(matches.length,1,String(layer.regexp));
        visit(layer.handle.stack,matches[0]);
      }
      if(!layer.route)continue;
      for(const suffix of [layer.route.path].flat()){
        if(suffix instanceof RegExp){assert.match(String(suffix),/institution-logos/);continue;}
        const path=prefix+suffix;
        for(const method of Object.keys(layer.route.methods)){
          if(method!=='_all')add(method,path);
          else if(path.startsWith('/v1/monitoring/')){add('GET',path);add('PUT',path);}
          else{
            assert.equal(prefix,'/v1/dashboard');
            if(suffix==='/')add('GET',path);
            add('POST',path);
          }
        }
      }
    }
  }
  visit(app._router.stack);
  // Two routers use middleware instead of Express method registrations.
  for(const path of ['schools','schools/:id/readiness','templates','jobs','drafts','drafts/:id'])add('GET','/v1/onboarding/'+path);
  add('POST','/v1/onboarding/drafts');
  for(const path of ['schools/:id/readiness','jobs/create','jobs/:id/invitation'])add('POST','/v1/onboarding/'+path);
  for(const path of ['context','registry'])add('GET','/v1/routing/'+path);
  for(const path of ['assignments','servers'])add('PUT','/v1/routing/'+path);
  return [...keys].sort();
}

// Synthetic gateway calls: no HTTP destinations or writes. A next() is not a domain authorization result.
export async function boundaries(app:Express,roles:string[],tenantId:string,foreign:string){
  const paths=endpoints(app);
  const protectedPaths:string[]=[];
  let checked=0;
  const middleware=createGateway({mode:'gateway',secret:'',workerCode:'',targets:new Map(),
    placement:async()=>({code:'LOCAL',enabled:true}),
    getAuthContext:async({token})=>({ok:true,accountId:'fixture',profiles:[{
      profileId:'fixture',roleCode:token,roleCodes:[token],tenantId,campusId:null,name:'Fixture',offlineAccessDays:1,verifiedAtMs:Date.now()
    }],requiresPasswordChange:false,
      activeProfile:{profileId:'fixture',roleCode:token,roleCodes:[token],tenantId,campusId:null,name:'Fixture'}})});
  for(const key of paths){
    const [method,template]=key.split(' ');
    // Static guest assets are served before the API gateway.
    if(method==='GET'&&/^\/(?:registration-fields\.js|apply\.(?:html|css|js)|donate\.(?:html|css|js)|public-theme\.(?:css|js))$/.test(template)){
      if(process.env.ENDPOINT_REPORT==='1')console.log('Public web asset:',key);
      continue;
    }
    if(/^\/v1\/(?:public-giving\/|public-admissions\/|health$|ready$|(?:invitations|onboarding)\/activate$|fees\/payment-callback\/)/.test(template)||
      template.endsWith('/callbacks/delivery')||
      (/^\/v1\/auth(?:\/|$)/.test(template)&&!/^\/v1\/auth\/(users|roles|password\/reset\/(approvals|approval\/review))/.test(template))){
      if(process.env.ENDPOINT_REPORT==='1')console.log('Separate contract, not gateway-tested:',key);
      continue;
    }
    const check=async(role:string,school:string,expected:number)=>{
      let status=0;
      const path=template.replace(/:\w+/g,school);
      const req={path,method,query:method==='GET'?{institutionId:school}:{},body:method==='GET'?{}:{institutionId:school,profileId:'fixture'},
        get:(name:string)=>name==='authorization'&&role?'Bearer '+role:undefined};
      const res={status(code:number){status=code;return this;},json(){}};
      await middleware(req as unknown as Request,res as unknown as Response,()=>{status=204;});
      assert.equal(status,expected,key+' '+(role||'anonymous'));
    };
    await check('',tenantId,401);
    for(const role of roles){
      await check(role,tenantId,204);
      await check(role,foreign,template!=='/v1/sync-telemetry/school'&&['COMPANY_CEO','COMPANY_ASSOCIATE'].includes(role)?204:403);
    }
    if(process.env.ENDPOINT_REPORT==='1')console.log('Gateway session and school checks passed:',key);
    protectedPaths.push(key);
    checked++;
  }
  console.log('Gateway boundaries:',checked,'protected method/path pairs x',roles.length,'roles;',
    paths.length-checked,'public, session or callback contracts excluded');
  return protectedPaths;
}

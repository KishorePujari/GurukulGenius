(() => {
  'use strict';
  const shell=window.GGShell;
  const requests=new WeakMap();
  const element=(tag,text,cls)=>{
    const node=document.createElement(tag);
    if(text)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  };
  function button(label,fn){
    const b=element('button',label,'pill');
    b.type='button';b.onclick=fn;
    return b;
  }
  function link(page,params,label){
    const a=element('a',label,'pill');
    a.href='./'+page+'.html?'+new URLSearchParams(params);
    return a;
  }
  const pending=t=>['Pending','Overdue'].includes(t.status);
  const post=body=>shell.postJson(shell.api('/institution/campus-setup'),{...body,token:shell.getSessionToken()});
  function mount(host,institutionId,work){
    if(!host||!institutionId||!shell.canOpen('campus_management'))return;
    const ticket={};
    requests.set(host,ticket);
    host.replaceChildren();
    work?.replaceChildren();
    const params=new URLSearchParams(location.search);
    const current=()=>requests.get(host)===ticket&&host.isConnected;
    const openSite=params.get('setupSite');
    const status=element('p');status.setAttribute('role','status');
    const root=element('details',null,'dash-card');
    const title=element('summary','Campus setup');
    const content=element('div');
    root.append(title,status,content);
    if(!work)host.append(root);
    let sequence=0;
    function guide(site,t){
      if(!t.page||!shell.canOpen(t.page))return null;
      const q={institutionId,campusId:site.id,setupSite:site.id,setupStep:t.key};
      if(site.year)q.academicYearId=site.year;
      return link(t.page,q,t.label);
    }
    async function load(siteId){
      const n=++sequence;
      status.textContent='Checking setup…';
      content.replaceChildren();
      const out=await post({action:work?'SUMMARY':'READ',institutionId,campusId:siteId});
      if(!current()||sequence!==n)return;
      if(!out.ok||!out.campuses){
        status.textContent=out.error||'Unable to check campus setup.';
        content.append(button('Retry',()=>load()));
        return;
      }
      status.textContent='';
      const sites=out.campuses;
      const remaining=sites.flatMap(site=>site.items.filter(pending).map(t=>({site,t})));
      if(work){
        const mine=remaining.filter(({t})=>t.mine);
        for(const {site,t} of mine){
          const row=element('div',null,'responsive-card-actions');
          row.append(element('strong',site.name+' · '+(t.status==='Overdue'?'Overdue':'Due')+' '+t.due),guide(site,t)||element('span',t.label));
          work.append(row);
        }
        const next=mine[0]||remaining.find(({t})=>t.page);
        if(!next&&!sites.some(s=>out.manage&&s.stage!=='LIVE'))return;
        const card=element('article',null,'dash-card');
        card.append(element('h3','Campus setup'));
        if(next)card.append(element('p',next.site.name+' · '+next.t.label));
        card.append(link('campus_management',{institutionId,setupSite:next?.site.id||sites.find(s=>s.stage!=='LIVE').id},'Continue setup'));
        host.append(card);
        return;
      }
      title.textContent='Campus setup · '+sites.reduce((v,s)=>v+s.completed,0)+' of '+sites.reduce((v,s)=>v+s.total,0)+' checks complete';
      if(out.school)content.append(element('p','Institution: '+out.school.score+'% complete'+
        (out.school.missing.length?' · Still needed: '+out.school.missing.join(', '):'')));
      content.append(button(siteId?'All campuses':'Refresh',()=>load()));
      if(!sites.length)content.append(element('p','No active campuses available.'));
      for(const site of sites){
        const card=element('section',null,'dash-card');
        const stage={LIVE:out.live?'Live':'Waiting for institution launch',DRAFT:'Draft',ONBOARDING:site.ready?'Ready for launch':'In setup'}[site.stage];
        card.append(element('h3',site.name+' · '+stage),element('p',site.completed+' of '+site.total+' checks complete'));
        content.append(card);
        if(!siteId){card.append(button('Review setup',()=>load(site.id)));continue;}
        const message=element('p');message.setAttribute('role','status');
        card.append(message,button('Recheck',()=>load(site.id)));
        async function save(data){
          card.inert=true;
          const result=await post({...data,institutionId,campusId:site.id,revision:site.revision});
          card.inert=false;
          if(!current()||sequence!==n)return;
          if(result.ok)return load(site.id);
          message.textContent=result.error||'Changes could not be saved.';
          message.scrollIntoView({block:'nearest'});
        }
        if(out.manage&&site.stage==='DRAFT')card.append(button('Start setup',()=>save({action:'START'})));
        if(site.canLaunch)card.append(button('Go live',e=>{
          e.currentTarget.replaceWith(button('Confirm campus sign-in for '+site.name,()=>save({action:'LAUNCH'})));
        }));
        if(out.manage&&!out.live)card.append(element('p','The institution must be live before campus sign-in can begin.'));
        const next=site.items.find(t=>pending(t)&&t.page);
        if(next)card.append(element('h4','Next: '+next.label));
        const finished=element('details');
        finished.append(element('summary','Completed and not applicable'));
        for(const t of site.items){
          const row=element('section',null,'dash-card');
          const done=['Complete','Not applicable'].includes(t.status);
          (done?finished:card).append(row);
          row.append(element('strong',t.label),element('p',t.level+' · '+t.status+(t.count?' · '+t.count+' affected':'')+
            (t.examples.length?' · '+t.examples.join(', '):'')));
          if(done)continue;
          const task=t.assignment;
          const person=out.people.find(p=>p.id===task?.owner);
          if(t.due)row.append(element('p',(t.mine?'Assigned to you':person?.name||'Assigned')+' · Due '+t.due));
          if(task?.reason)row.append(element('p',task.reason+(task.until?' · Until '+task.until:'')));
          const action=guide(site,t);
          if(action){action.textContent='Open';action.setAttribute('aria-label','Open: '+t.label);row.append(action);}
          if(!out.manage)continue;
          const controls=element('details');
          controls.append(element('summary','Manage task'));
          row.append(controls);
          function form(label,fields,action){
            const f=element('form',null,'responsive-card-actions');
            for(const [name,caption,type,optional] of fields){
              const l=element('label',caption);
              const input=element(type==='select'?'select':'input');
              input.name=name;input.required=!optional;
              if(type==='select'){
                input.add(new Option('Choose administrator',''));
                for(const p of out.people)input.add(new Option(p.name,p.id));
              }else {input.type=type;if(type==='text'){input.maxLength=240;input.minLength=3;}}
              l.append(input);f.append(l);
            }
            f.append(element('button',label,'pill'));
            f.onsubmit=e=>{e.preventDefault();void save({action,key:t.key,...Object.fromEntries([...new FormData(f)].filter(([,v])=>v))});};
            controls.append(f);
          }
          form('Assign',[['owner','Administrator','select'],['due','Due date','date']],'ASSIGN');
          if(['Recommended','Optional'].includes(t.level))form('Postpone',[['reason','Reason (no personal details)','text'],['until',t.level==='Optional'?'Until (blank to exempt)':'Until','date',t.level==='Optional']],'DEFER');
          if(task)controls.append(button('Clear task settings',()=>save({key:t.key,action:'RESET'})));
        }
        if(finished.childElementCount>1)card.append(finished);
      }
    }
    if(work)void load();
    else if(openSite&&params.get('institutionId')===institutionId){root.open=true;void load(openSite);}
    else root.ontoggle=()=>{if(root.open&&!sequence)void load();};
  }
  window.mountCampusSetup=mount;
})();

window.attachReadiness = function (host,afterChange) {
  'use strict';
  const shell = window.GGShell;
  host.innerHTML=`<div class="launch setup">
      <article class="dash-card">
        <div class="row"><h3>Institution readiness</h3><button class="pill" id="closeChecks">Close</button></div>
        <p role="status" id="launchMessage"></p>
        <section hidden id="launchReview">
          <div class="row"><h3 id="schoolTitle" tabindex="-1"></h3><button class="pill" id="reloadChecks">Refresh</button></div>
          <aside>
            <div class="row"><strong id="lifeState"></strong><span id="score"></span></div>
            <progress id="progress" aria-label="Setup completion" max="100"></progress>
            <p id="explanation"></p>
            <div class="row" id="actions"></div>
          </aside>
          <h4>Launch checklist</h4>
          <p>Only required checks block a new launch. On setup pages, verify the institution name before making changes.</p>
          <div id="checks"></div>
          <div id="siteChecks"></div>
          <section id="pilot" hidden>
            <h4>Pilot acceptance</h4>
            <p id="pilotBuild" style="overflow-wrap:anywhere"></p>
            <p id="pilotHelp">Record a test ticket only, such as QA-123. No personal data. Approvals expire after 14 days or a build or region change before launch.</p>
            <div id="tests"></div>
            <h4>Regional health</h4>
            <div id="health" role="status"></div>
          </section>
        </section>
      </article>
      <dialog id="verifyLaunch" aria-labelledby="actionTitle">
        <h3 id="actionTitle"></h3><p id="consequence"></p>
        <form method="dialog" class="row">
          <button class="pill" value="cancel" autofocus>Cancel</button>
          <button class="pill" id="approve" value="confirm">Confirm</button>
        </form>
      </dialog>
    </div>`;
  const el = id=>document.getElementById(id);
  const message = el('launchMessage'), dialog = el('verifyLaunch');
  let current,sequence=0;
  const actions = {
    START:['Start onboarding','Begin setup. School access remains limited to setup administrators.'],
    REVIEW:['Confirm feature review','Confirm that you reviewed the enabled modules and institution overrides. This does not enable any features.'],
    LAUNCH:['Go live','Allow active school profiles to sign in with their assigned permissions.'],
    SUSPEND:['Suspend','End active school sessions and block school access. Other schools remain accessible.'],
    RESUME:['Resume','Restore access for this previously live school. Users must sign in again.'],
    ARCHIVE:['Archive','Permanently close this school to sign-in. Records are retained. This cannot be reversed here.']
  };
  const pages = {institution_management:'institution_management',branding:'institution_management',
    campus_management:'campus_management',year:'academic_years_master',users:'users',teacher:'users',
    students:'students',courses_master:'courses_master',subjects_master:'subjects_master',
    institution_config:'institution_config',server_routing:'server_routing'};
  async function api(path,body) {
    const response = await window.GGShell.platformFetch(shell.api('/onboarding/schools'+path),{
      method:body?'POST':'GET',headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:body?JSON.stringify(body):undefined
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || 'Could not load readiness.');
    return result;
  }
  function button(title,fn) {
    const node = document.createElement('button');
    node.className = 'pill';
    node.textContent = title;
    node.onclick = fn;
    return node;
  }
  function render(school) {
    current=school;
    el('launchReview').hidden = false;
    el('schoolTitle').textContent = school.name+' ('+school.code+')';
    el('lifeState').textContent = school.state;
    el('score').textContent = school.score+'% complete';
    el('progress').value = school.score;
    const missing = school.checks.filter(c=>c.required && !c.done).length;
    const descriptions = {
      LIVE:'School access is live. Checklist changes do not suspend access.',
      DRAFT:'Start onboarding to prepare this institution for launch.',
      READY:'All launch requirements are met. Go live to open school access.',
      SUSPENDED:'School access is suspended.',ARCHIVED:'Archived. School access is closed.',
      ONBOARDING:missing+' required checks remaining. Only setup administrators can sign in.'
    };
    el('explanation').textContent = descriptions[school.state]+(school.corporate?' Company-linked schools are protected from lifecycle changes.':'');
    el('actions').replaceChildren();
    for (const action of school.actions) {
      const [label,detail] = actions[action];
      const control = button(label,()=>{
        el('actionTitle').textContent = label+': '+school.name+' ('+school.code+')';
        el('consequence').textContent = detail;
        el('approve').textContent = label;
        dialog.returnValue = '';
        dialog.onclose = ()=>{
          if (dialog.returnValue==='confirm') load(school.id,{action,version:school.version,release:school.pilot?.release});
        };
        dialog.showModal();
      });
      if (action==='LAUNCH') control.classList.add('create');
      el('actions').append(control);
    }
    el('checks').replaceChildren();
    for (const check of school.checks) {
      const line = document.createElement('div');
      line.className = 'row entry';
      const state = document.createElement('strong'), label = document.createElement('span');
      state.textContent = check.done?'Complete':check.required?'Required':'Optional';
      label.textContent = check.label;
      line.append(state,label);
      if (pages[check.key] && (!check.done || ['institution_config','server_routing'].includes(check.key))) {
        const link = document.createElement('a');
        const invite = check.key==='users' && school.job && !school.activated;
        link.href = invite?'./institution_management.html?job='+school.job:'./'+pages[check.key]+'.html?institutionId='+school.id+'&schoolCode='+encodeURIComponent(school.code);
        if(pages[check.key]==='institution_management')link.href+='&edit=1';
        link.textContent = invite?'Manage invitation':check.key==='institution_config'?'Review features':check.done?'Manage':'Complete setup';
        line.append(link);
      }
      el('checks').append(line);
    }
    const pilot=school.pilot;
    el('pilot').hidden=!pilot;
    if(!pilot) return;
    el('pilotBuild').textContent=(pilot.launched?'Launched '+new Date(pilot.launched).toLocaleString()+' | ':'Candidate: ')+pilot.release;
    el('pilotHelp').hidden=!pilot.editable;
    el('tests').replaceChildren();
    for(const item of pilot.items){
      const line=document.createElement('form'), text=document.createElement('span');
      line.className='row entry';
      text.textContent=(item.reference||'Pending')+' | '+item.label;
      line.append(text);
      if(pilot.editable){
        const input=document.createElement('input');
        if(!item.reference){
          input.required=true;
          input.placeholder='QA-123';
          input.pattern='[A-Z]{2,12}-[0-9]{1,8}';
          input.maxLength=21;
          input.style.width='9rem';
          input.setAttribute('aria-label','Test ticket: '+item.label);
          line.append(input);
        }
        const submit=button(item.reference?'Revoke':'Sign off',null);
        submit.setAttribute('aria-label',submit.textContent+': '+item.label);
        line.append(submit);
        line.onsubmit=e=>{
          e.preventDefault();
          load(school.id,{action:'ACCEPT',version:school.version,release:pilot.release,item:item.key,
            reference:item.reference?null:input.value});
        };
      }
      el('tests').append(line);
    }
    health(pilot);
  }
  function health(pilot){
    el('health').replaceChildren(...pilot.health.map(h=>{
      const p=document.createElement('p');
      p.textContent=h.scope+' | '+(h.healthy?'Healthy':'Needs attention')+' | '+h.detail;
      return p;
    }));
  }
  setInterval(async()=>{
    if(document.hidden || el('launchReview').hidden || !current?.pilot || current.state!=='LIVE' || dialog.open) return;
    const ticket=sequence;
    try {
      const {school}=await api('/'+encodeURIComponent(current.id)+'/readiness');
      if(ticket!==sequence) return;
      if(school.version!==current.version) render(school);
      else health(school.pilot);
    } catch {
      if(ticket===sequence) el('health').textContent='Live monitoring unavailable. Refresh to retry.';
    }
  },60000);
  async function load(id,change) {
    const ticket = ++sequence;
    el('launchReview').hidden = true;
    message.textContent = change?'Saving change...':'Checking readiness...';
    try {
      const result = await api('/'+encodeURIComponent(id)+'/readiness',change);
      if (ticket!==sequence) return;
      render(result.school);
      window.mountCampusSetup?.(el('siteChecks'),id);
      if(change)afterChange();
      message.textContent = change?'Saved.':'';
      const url = new URL(location.href);
      url.search='';url.searchParams.set('institutionId',id);url.searchParams.set('readiness','1');
      try { history.replaceState(null,'',url); } catch { /* local preview */ }
    } catch (error) {
      if (ticket!==sequence) return;
      message.textContent = error.message+' ';
      message.append(button('Refresh',()=>load(id)));
    }
  }
  el('reloadChecks').onclick=()=>load(current.id);
  el('closeChecks').onclick=()=>{
    sequence++;current=null;host.hidden=true;el('launchReview').hidden=true;
    const url=new URL(location.href);url.search='';
    try{history.replaceState(null,'',url);}catch{}
    document.getElementById('institutionSearchInput')?.focus();
  };
  return id=>{
    host.hidden=false;
    host.scrollIntoView({block:'start'});
    return load(id);
  };
};

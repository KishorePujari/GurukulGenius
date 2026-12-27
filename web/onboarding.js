window.attachInstitutionSetup=async function(host,profile){
  'use strict';
  const shell = window.GGShell;
  host.innerHTML=`
    <article class="dash-card setup">

      <p id="setupStatus" role="status">Loading setup options...</p>
      <section id="invitePanel" hidden>
        <h3 id="schoolCreated" tabindex="-1"></h3>
        <p>Share privately with the administrator. The single-use link expires in 48 hours and cannot be retrieved later.</p>
        <p id="localWarning" hidden>Local preview only. For remote invitations use the hosted HTTPS site.</p>
        <div class="row">
          <button class="pill" id="copyInvite">Copy activation link</button>
          <button class="pill" id="dismissInvite">Close</button>
        </div>
        <input id="manualLink" aria-label="Activation link" readonly hidden>
      </section>
      <form id="newSchool" hidden>
        <fieldset>
          <div class="row" id="discardOptions" hidden>
            <span>Discard unsaved changes? Previously saved drafts will stay available.</span>
            <button type="button" class="pill" id="keepEditing">Keep editing</button>
            <button type="button" class="pill" id="discardChanges">Discard changes</button>
          </div>
          <details hidden id="draftList">
            <summary>Resume setup</summary>
            <button class="pill" type="button" id="newSetup">Start new</button>
            <div id="draftRows"></div>
            <div class="row"><button type="button" class="pill" id="prevDraft">Previous</button>
              <button type="button" class="pill" id="nextDraft">Next</button></div>
          </details>
          <div id="setupTabs" class="wizard-steps wizard-steps-tabs"></div>
          <progress id="setupProgress" max="5" aria-label="Sections ready"></progress>
          <h3 id="stepTitle" tabindex="-1"></h3>
          <div class="split">
          <div>
            <div class="fields" id="identityFields">
              <div id="setupIdentity" class="wide"></div>
              <details id="earlyBoards" class="wide" hidden><summary>Boards (optional)</summary>
                <p>These boards apply to the institution. If you continue, they become the first campus’s selections.</p>
              </details>
            </div>
            <div id="setupBranding"></div>
            <div id="yearSlot"></div>
            <div id="campusFields">
            <h4 id="primaryLabel">Campus address</h4>
            <div id="primaryName">
              <label>Campus code (optional)<input name="campusCode" maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{1,39}" placeholder="MAIN"></label>
            </div>
            <div class="fields">
              <label>Street address<input name="address" minlength="2" maxlength="200" required></label>
              <label>City<input name="city" minlength="2" maxlength="80" required></label>
              <label>State<input name="state" minlength="2" maxlength="80" required></label>
              <label>PIN code<input name="pin" inputmode="numeric" pattern="[1-9][0-9]{5}" required></label>
            </div>
            <div id="mainChoices"></div>
            <div id="branches"></div>
            <button type="button" class="pill" id="addCampus" hidden>Add campus</button>
            </div>
            <div id="adminFields">

            <h4>First Super Admin</h4>
            <div class="fields">
              <label>Full name<input name="adminName" minlength="2" maxlength="120" required></label>
              <label>Mobile number<input name="mobile" inputmode="tel" pattern="[0-9]{10,15}" maxlength="15" placeholder="10 to 15 digits" required></label>
            </div>
            </div>
            <details id="yearFields" open>
              <summary>Academic year</summary>
              <div class="fields">
                <label id="campusNameLabel" class="wide">Campus name<input name="campusName" minlength="2" maxlength="120" required></label>
                <p class="wide">Academic year dates are needed only when adding classes or programmes.</p>
                <label>Year code (optional)<input name="yearCode" maxlength="20" pattern="\\S+"></label>
                <label>Starts<input type="date" name="startDate"></label>
                <label>Ends<input type="date" name="endDate"></label>
              </div>
            </details>
            <div id="setupReview" hidden></div>
          </div>
          <aside>
            <img id="schoolMark" width="64" height="64" alt="Institution logo" hidden>
            <h3 id="previewName"></h3>
            <p id="previewCampus"></p>
            <h4>Included in setup</h4>
            <p id="previewClasses"></p>
            <p id="previewSubjects"></p>
            <label class="check"><input name="daily" type="checkbox">Daily attendance</label>
            <p id="inviteHint" hidden>After creation, share the private activation link with the administrator. No SMS will be sent.</p>
            <div class="setup-actions">
              <button type="button" class="pill" id="back" hidden>Back</button>
              <button type="button" class="pill" id="createMinimum">Create now</button>
              <button type="button" class="pill" id="later" hidden>Assign administrator later</button>
              <button class="pill create" id="createSchool">Continue</button>
            </div>
            <small id="autoStatus" role="status"></small>
            <button type="button" class="pill" id="saveDraft" disabled>Save draft</button>
            <div role="status" id="formStatus"></div>
          </aside>
          </div>
        </fieldset>
      </form>
    </article>
    <details id="inviteHistory" class="dash-card setup">
      <summary>Administrator invitations</summary><div class="row"><button class="pill" id="allInvites">Show all</button></div><div id="schoolHistory"></div>
      <div class="row"><button class="pill" id="previousJobs">Prev</button>
        <span id="jobsPage"></span><button class="pill" id="nextJobs">Next</button></div>
      <div role="status" id="historyStatus"></div>
    </details>`;
  profile.mount();
  const el = id => document.getElementById(id);
  const form = el('newSchool'), fields = form.elements, status = el('setupStatus');
  let options, requestId, link, page = 1;
  let step=0,revision=0,dirty=false,draftPage=1,storedLogo;
  const steps=['Institution details','Branding (optional)','Campuses','Academic structure (optional)','Administrator','Review & create'];
  const screens=['details','branding','campuses','academics','admin','review'];
  const legacy=[0,0,1,1,2,3];
  const tabs=steps.map((name,i)=>{
    const tab=document.createElement('button');
    tab.type='button';
    tab.id='setupTab-'+screens[i];
    tab.className='pill wizard-step-btn wizard-step-tab';
    tab.textContent=name.replace(' (optional)','');
    tab.setAttribute('aria-controls','setupPanel');
    el('setupTabs').append(tab);
    return tab;
  });
  const showTabs=shell.wizardTabs(tabs,move,{label:'Institution setup'});
  const panel=el('identityFields').parentElement;
  panel.id='setupPanel';
  panel.setAttribute('role','tabpanel');
  const hints=[
    'Enter a name to create the institution now, or continue to set up campuses and invite a Super Admin.',
    'Keep the default theme or choose a logo and colours. You can change these later.',
    'A campus is a physical branch. Add only the locations this institution operates.',
    'Choose boards and classes separately for each campus. Dates are needed for classes, not for boards alone.',
    'The first Super Admin can manage all campuses. The activation link expires after 48 hours.',
    'Check the campuses and administrator before creating the institution.'
  ];
  el('yearSlot').append(el('yearFields'));
  el('primaryName').prepend(el('campusNameLabel'));
  let timer,saving,changes=0,submitting=false;
  const auto=el('autoStatus');
  const branches=el('branches');
  const keys=['campusName','address','city','state','pin'];
  const main=el('mainChoices');
  function node(tag,parent,text,cls){
    const item=document.createElement(tag);
    if(text)item.textContent=text;
    if(cls)item.className=cls;
    parent.append(item);
    return item;
  }
  function button(parent,text,action){
    const b=node('button',parent,text,'pill');
    b.type='button';b.onclick=action;
  }
  function optionsFor(host,data={}){
    if(host===main)el('earlyBoards').querySelector('.boards')?.remove();
    host.replaceChildren();
    if(options.academic===false)return;
    const panel=node('details',host,'','campus-options');
    node('summary',panel,'Boards, classes and sections (optional)');
    panel.open=!!(data.classes?.length||data.boardIds?.length);
    const check=(parent,name,value,selected)=>{
      const label=node('label',parent,'','check');
      const input=node('input',label);
      input.type='checkbox';input.value=value;input.checked=!!selected;
      node('span',label,name);
      return input;
    };
    if(options.boards.length){
      node('h5',panel,'Boards');
      const boards=node('div',panel,'','choice-grid boards');
      for(const b of options.boards)check(boards,b.name,b.id,data.boardIds?.includes(b.id));
    }
    node('h5',panel,'Classes or programmes');
    const grid=node('div',panel,'','choice-grid classes');
    const row=node('div',panel,'','row');
    const custom=node('input',row);
    custom.placeholder='Custom class or programme';custom.maxLength=80;
    custom.setAttribute('aria-label',custom.placeholder);
    const selected=node('div',panel,'','selected-classes');
    function addSection(container,data={}){
      const line=node('div',container,'','section-fields');
      for(const [key,title] of [['code','Section code'],['name','Section name'],['displayName','Display name'],['capacity','Capacity']]){
        const input=node('input',node('label',line,title));
        input.dataset.key=key;input.value=data[key]??'';
        if(key==='capacity'){
          const caption=document.createElement('span');
          caption.append(title,shell.helpButton('section capacity','The maximum number of students in this section. Leave blank if no limit is set.'));
          input.parentElement.firstChild.replaceWith(caption);
          input.type='number';input.min='1';input.max='10000';}
        else input.maxLength=key==='code'?20:80;
      }
      button(line,'Remove section',()=>{line.remove();changed();});
      return line;
    }
    function addClass(name,group){
      const input=check(grid,name,name,group);
      const box=node('div',selected,'','class-settings');
      box.dataset.course=name;
      node('strong',box,name);
      const lines=node('div',box);
      button(box,'Add section',()=>{addSection(lines).querySelector('input').focus();changed();});
      for(const section of group?.sections||[])addSection(lines,section);
      box.hidden=!input.checked;
      input.onchange=()=>{
        box.hidden=!input.checked;
        box.querySelectorAll('input').forEach(i=>i.disabled=box.hidden);
        changed();
      };
    }
    const names=options.templates.find(t=>t.code===fields.template.value)?.classes||[];
    for(const name of new Set([...names,...(data.classes||[]).map(c=>c.name)]))
      addClass(name,data.classes?.find(c=>c.name===name));
    const add=()=>{
      const name=custom.value.trim();
      if(!name)return custom.focus();
      const prior=[...grid.querySelectorAll('input')].find(i=>i.value.toLowerCase()===name.toLowerCase());
      if(prior){if(!prior.checked)prior.click();prior.focus();}
      else addClass(name,{});
      custom.value='';changed();
    };
    button(row,'Add class',add);
    custom.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add();}};
    node('p',panel,'Sections are optional. Enter a code or name, or both. Example: C, Sunflower, 2C - 2nd Sunflower.');
  }
  function selections(host){
    const boardHost=host===main&&el('earlyBoards').querySelector('.boards')?el('earlyBoards'):host;
    const boardIds=[...boardHost.querySelectorAll('.boards input:checked')].map(i=>i.value);
    const classes=[...host.querySelectorAll('.class-settings:not([hidden])')].map(box=>({
      name:box.dataset.course,
      sections:[...box.querySelectorAll('.section-fields')].map(row=>Object.fromEntries(
        [...row.querySelectorAll('input')].filter(i=>i.value.trim()).map(i=>[i.dataset.key,i.type==='number'?Number(i.value):i.value.trim()])))
    }));
    return {boardIds,classes};
  }
  fields.template.onchange=()=>{
    for(const host of [main,...branches.querySelectorAll('.branch-choices')])optionsFor(host,selections(host));
    placeBoards();
    changed();
  };
  const readCampus=node=>Object.fromEntries(keys.map(k=>[k,node.querySelector('[name="'+k+'"]').value.trim()]));
  function campuses(){
    return [...branches.children].map(node=>({...Object.fromEntries(keys.map(k=>[k,node.querySelector('[data-field="'+k+'"]').value.trim()])),...selections(node)}));
  }
  function addCampus(data={}){
    const box=document.createElement('section');
    box.innerHTML='<h4></h4><div class="fields"></div><div class="row"><button type="button" class="pill">Copy main address</button><button type="button" class="pill">Remove campus</button></div>';
    for(const key of keys){
      const label=fields[key].parentElement.cloneNode(true);
      label.removeAttribute('id');
      const input=label.querySelector('input');
      input.removeAttribute('name');
      input.dataset.field=key;
      if(key==='campusName'||key==='city')input.setAttribute('data-title-case','');
      input.value=data[key]||'';
      box.querySelector('.fields').append(label);
    }
    const [copy,remove]=box.querySelectorAll('.row button');
    copy.onclick=()=>{
      for(const k of keys.slice(1))box.querySelector('[data-field="'+k+'"]').value=fields[k].value;
      changed();
    };
    remove.onclick=()=>{box.remove();changed();el('addCampus').focus();};
    optionsFor(node('div',box,'','branch-choices'),data);
    branches.append(box);
    return box;
  }
  el('addCampus').onclick=()=>{const box=addCampus();changed();box.querySelector('input').focus();};
  function showStep(){
    placeBoards();
    const title=el('stepTitle');
    title.replaceChildren('Step '+(step+1)+' of 6: '+steps[step],shell.helpButton(steps[step],hints[step]));
    panel.setAttribute('aria-labelledby',tabs[step].id);
    el('identityFields').hidden=step!==0;
    el('setupBranding').hidden=step!==1;
    el('yearSlot').hidden=step!==3;
    el('campusFields').hidden=step!==2&&step!==3;
    el('campusFields').classList.toggle('academic-view',step===3);
    el('addCampus').hidden=step!==2;
    el('adminFields').hidden=step!==4;
    el('setupReview').hidden=step!==5;
    el('back').hidden=step===0;
    el('createSchool').textContent=step===5?'Create institution':'Continue';
    el('formStatus').textContent='';
    preview();
    if(!form.hidden)title.focus();
  }
  function placeBoards(){
    const early=el('earlyBoards');
    const grid=main.querySelector('.boards')||early.querySelector('.boards');
    early.hidden=!grid||step!==0;
    if(!grid)return;
    if(step===0)early.append(grid);
    else main.querySelector('h5').after(grid);
  }
  function move(to){
    step=to;showStep();
    if(dirty||revision)queueSave();
  }
  el('back').onclick=()=>move(step-1);
  function queueSave(){
    dirty=true;changes++;
    clearTimeout(timer);
    auto.textContent='Changes pending';
    el('saveDraft').disabled=false;
    timer=setTimeout(()=>void saveDraft(),900);
  }
  function changed(){
    if(submitting)return;
    queueSave();
    el('discardOptions').hidden=true;
    el('formStatus').textContent='';
    preview();
  }
  function collect(draft=false){
    const data=Object.fromEntries(new FormData(form));
    data.profile=profile.read(draft);
    delete data.otpLoginEnabled;
    delete data.isActive;
    if(!data.campusCode)delete data.campusCode;
    if(!data.yearCode)delete data.yearCode;
    if(!data.template)delete data.template;
    if(!data.startDate)delete data.startDate;
    if(!data.endDate)delete data.endDate;
    Object.assign(data,selections(main));
    data.daily=!!options.daily&&!fields.daily.disabled&&fields.daily.checked;
    data.campuses=campuses();
    data.requestId=requestId ||= crypto.randomUUID();
    if(revision)data.revision=revision;
    return data;
  }
  async function listDrafts(target=1){
    try{
      const result=await api('drafts?page='+target);
      draftPage=target;
      el('draftList').hidden=!result.rows.length&&target===1;
      el('prevDraft').disabled=target===1;
      el('nextDraft').disabled=!result.more;
      el('draftRows').replaceChildren();
      for(const item of result.rows){
        const row=document.createElement('div'),label=document.createElement('span'),button=document.createElement('button');
        row.className='row entry';
        label.textContent=(item.name||'Untitled school')+' · '+new Date(item.updated).toLocaleString();
        button.type='button';button.className='pill';button.textContent='Resume';
        button.onclick=()=>resume(item.id);
        row.append(label,button);el('draftRows').append(row);
      }
    }catch(err){status.textContent=err.message;}
  }
  function switchSetup(action){
    if(saving)return saving.then(()=>switchSetup(action));
    if(!dirty)return action();
    clearTimeout(timer);
    el('discardOptions').hidden=false;
    el('keepEditing').focus();
    el('discardChanges').onclick=()=>{
      el('discardOptions').hidden=true;
      action();
    };
  }
  el('keepEditing').onclick=()=>{el('discardOptions').hidden=true;el('stepTitle').focus();queueSave();};
  el('newSetup').onclick=()=>switchSetup(()=>{defaults();status.textContent='';});
  el('prevDraft').onclick=()=>listDrafts(draftPage-1);
  el('nextDraft').onclick=()=>listDrafts(draftPage+1);
  async function resume(id){
    if(dirty)return switchSetup(()=>loadDraft(id));
    return loadDraft(id);
  }
  async function loadDraft(id){
    const group=form.querySelector('fieldset');
    group.disabled=true;
    try{
      const {draft}=await api('drafts/'+id);
      defaults();
      profile.restore(draft.profile||{});
      requestId=id;revision=draft.revision;
      step=screens.includes(draft.screen)?screens.indexOf(draft.screen):[0,2,4,5][draft.step]||0;
      el('draftList').open=false;
      for(const field of form.querySelectorAll('[name]')){
        if(field.name==='daily')field.checked=!!draft.daily;
        else if(draft[field.name]!=null)field.value=draft[field.name];
      }
      const initial={...draft,boardIds:draft.boardIds||(draft.boardId?[draft.boardId]:[])};
      optionsFor(main,initial);
      const unavailable=(draft.template&&!fields.template.value)||[initial,...draft.campuses||[]].some(c=>c.boardIds?.some(id=>!options.boards.some(b=>b.id===id)));
      if(unavailable)step=0;
      for(const campus of draft.campuses||[])addCampus(campus);
      storedLogo=draft.logo;
      if(storedLogo){el('schoolMark').src=storedLogo;el('schoolMark').hidden=false;}
      status.textContent=unavailable?'A template or board is no longer available. Review your choices.':'';
    }catch(err){status.textContent=err.message;}
    finally{group.disabled=false;showStep();}
  }
  async function saveDraft(){
    clearTimeout(timer);
    if(saving)return saving.then(ok=>ok&&dirty?saveDraft():ok);
    if(!dirty)return true;
    const version=changes;
    saving=(async()=>{
      try{
        auto.textContent='Saving…';
        const data=collect(true);
        data.logo=selectedLogo(data);
        const result=await api('drafts',{...data,revision,step:legacy[step],screen:screens[step]});
        revision=result.revision;
        dirty=changes!==version;
        if(!dirty)auto.textContent='Saved';
        el('saveDraft').disabled=!dirty;
        return true;
      }catch(err){
        auto.textContent='Not saved. '+(err instanceof SyntaxError?'Check advanced theme settings.':err.message);
        el('saveDraft').disabled=false;
        return false;
      }
    })();
    try{return await saving;}finally{saving=null;}
  }
  el('saveDraft').onclick=()=>void saveDraft();
  async function api(path, data) {
    const response = await window.GGShell.platformFetch(shell.api('/onboarding/'+path), {
      method:data ? 'POST' : 'GET',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:data ? JSON.stringify(data) : undefined
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || 'Unable to finish setup.');
    return result;
  }
  function preview() {
    const template = options.templates.find(t=>t.code===fields.template.value);
    el('previewName').textContent = fields.namedItem('name').value || template?.name || 'Your institution';
    const sites=[{...readCampus(form),...selections(main)},...campuses()];
    const count=branches.childElementCount+1;
    el('primaryLabel').textContent=step===3?fields.campusName.value:'Main campus';
    el('createMinimum').hidden=step>1||count>1||keys.some(k=>fields[k].value.trim())||
      ['campusCode','yearCode','startDate','endDate','adminName','mobile'].some(k=>fields[k].value.trim())||
      !!sites[0].classes.length;
    el('later').hidden=step!==3||!profile.canSetup()||count>1||sites[0].classes.length>0||
      keys.slice(1).some(k=>fields[k].value.trim())||!!fields.adminName.value||!!fields.mobile.value;
    el('later').textContent='Create campus & year without invitation';
    el('createMinimum').title='Create just the institution. Add campuses and an administrator later.';
    el('inviteHint').hidden=step<4&&el('createMinimum').hidden;
    el('inviteHint').textContent=step<4?'Create now saves just the institution. Continue to add campuses and an administrator.':
      'After creation, share the private activation link with the administrator. No SMS will be sent.';
    el('addCampus').disabled=count>=50;
    [...branches.children].forEach((node,i)=>node.querySelector('h4').textContent=step===3?sites[i+1].campusName:'Campus '+(i+2));
    el('previewCampus').textContent = [count>1?count+' campuses':fields.campusName.value,
      fields.startDate.value&&fields.endDate.value?fields.startDate.value+' to '+fields.endDate.value:''].filter(Boolean).join(' | ');
    const issues=[0,1,2,3,4].map(i=>checkSection(i,false,step===5));
    const remaining=issues.filter(Boolean).length;
    el('setupProgress').value=5-remaining;
    const started=[fields.namedItem('name').value||fields.shortName.value||template,true,
      count>1||keys.some(k=>fields[k].value.trim()),true,fields.adminName.value||fields.mobile.value];
    showTabs(step,[...issues.map((issue,i)=>!issue?'Complete':step===5?'Needs attention':started[i]?'In progress':'Not started'),
      remaining?'Not ready':'Ready']);
    if(step===5){
      const review=el('setupReview');
      review.replaceChildren();
      node('h4',review,remaining?'Check these sections before creating':'Ready to create');
      issues.forEach((issue,i)=>{
        if(issue)button(review,steps[i]+': '+issue.message,()=>problem(i,issue.input,issue.message));
      });
      const line=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;review.append(node);};
      line('h4',fields.namedItem('name').value+' ('+fields.shortName.value+')');
      line('p',template?.name);
      for(const c of sites){
        line('h4',c.campusName);line('p',[c.address,c.city,c.state,c.pin].join(', '));
        line('p',options.boards.filter(b=>c.boardIds.includes(b.id)).map(b=>b.name).join(', ')||'No boards selected');
        for(const group of c.classes){
          line('strong',group.name);
          line('p',group.sections.map(r=>[r.code,r.name,r.displayName,r.capacity&&r.capacity+' seats'].filter(Boolean).join(' / ')).join('; ')||'No sections');
        }
      }
      line('h4','First Super Admin');
      line('p',fields.adminName.value+' · Mobile ending '+fields.mobile.value.slice(-4));
      line('p','The administrator will have access to all campuses.');
    }
    const classes=sites.flatMap(c=>c.classes);
    el('previewClasses').textContent=classes.length?classes.length+' class offerings, '+classes.flatMap(c=>c.sections).length+' sections':'No classes selected';
    el('previewSubjects').textContent=sites.map(c=>c.classes.map(g=>g.name).join(', ')).filter(Boolean).join(' / ');
    if(!classes.length)fields.daily.checked=false;
    fields.daily.parentElement.hidden =step!==3||!options.daily||!classes.length;
    fields.daily.disabled=!options.daily||!classes.length;
  }
  function defaults() {
    el('earlyBoards').querySelector('.boards')?.remove();
    el('earlyBoards').open=false;
    form.reset();
    form.querySelectorAll('.step-error').forEach(n=>n.remove());
    form.querySelectorAll('[aria-invalid]').forEach(n=>n.removeAttribute('aria-invalid'));
    profile.restore({});
    el('discardOptions').hidden=true;
    clearTimeout(timer);auto.textContent='';el('saveDraft').disabled=true;
    el('draftList').open=false;
    el('instOtp').value='false';
    step=revision=0;dirty=false;storedLogo=undefined;branches.replaceChildren();
    optionsFor(main);
    requestId = null;
    el('schoolMark').hidden = true;
    showStep();
  }
  const selectedLogo=data=>data.profile.logoUrl?undefined:storedLogo;
  function showInvite(name, token) {
    const url = new URL('./activate_admin.html', location.href);
    url.hash = token;
    link = url.href;
    el('manualLink').hidden = true;
    el('manualLink').value = '';
    el('invitePanel').hidden = false;
    el('localWarning').hidden = location.protocol==='https:';
    el('schoolCreated').textContent = name+' | Invitation ready';
    el('schoolCreated').focus();
  }
  el('copyInvite').onclick = async () => {
    try {
      await navigator.clipboard.writeText(link);
      status.textContent = 'Activation link copied.';
    } catch {
      el('manualLink').hidden = false;
      el('manualLink').value = link;
      el('manualLink').select();
      status.textContent = 'Copy the selected link.';
    }
  };
  el('dismissInvite').onclick = () => {
    link = el('manualLink').value = status.textContent = '';
    el('invitePanel').hidden = true;
  };
  let selectedJob = new URLSearchParams(location.search).get('job');
  async function history(target) {
    try {
      const result = await api('jobs?page='+target+(selectedJob?'&job='+encodeURIComponent(selectedJob):''));
      page = target;
      el('previousJobs').disabled = page===1;
      el('nextJobs').disabled = !result.more;
      el('jobsPage').textContent = 'Page '+page;
      el('schoolHistory').textContent = result.rows.length ? '' : 'No institutions onboarded yet.';
      el('historyStatus').textContent = '';
      for (const job of result.rows) {
        const row = document.createElement('div');
        row.className = 'row entry';
        const label = document.createElement('span');
        label.textContent = [job.name,job.code,new Date(job.created).toLocaleDateString(),job.invitation].join(' | ');
        const linkToSchool = document.createElement('a');
        linkToSchool.className = 'pill';
        linkToSchool.href = './institution_management.html?readiness=1&institutionId='+encodeURIComponent(job.institutionId);
        linkToSchool.textContent = 'Check readiness';
        row.append(label,linkToSchool);
        if (job.invitation!=='Activated') {
          const button = document.createElement('button');
          button.className = 'pill';
          button.textContent = 'Replace link';
          button.onclick = async () => {
            if (!button.dataset.confirm) {
              button.dataset.confirm = 'yes';
              button.textContent = 'Invalidate old link and replace';
              return;
            }
            button.disabled = true;
            try {
              const result = await api('jobs/'+job.id+'/invitation',{});
              status.textContent = '';
              showInvite(job.name,result.invitation);
              await history(page);
            } catch (err) { el('historyStatus').textContent = err.message; }
            finally { button.disabled = false; }
          };
          row.append(button);
        }
        el('schoolHistory').append(row);
      }
    } catch (err) { el('historyStatus').textContent = err.message; }
  }
  el('previousJobs').onclick = () => history(page-1);
  el('nextJobs').onclick = () => history(page+1);
  form.oninput=e=>{
    if(e.target.type!=='file')changed();
    form.querySelectorAll('.step-error').forEach(n=>n.remove());
    e.target.removeAttribute('aria-invalid');
  };
  form.noValidate=true;
  function problem(index,input,message){
    form.querySelectorAll('.step-error').forEach(n=>n.remove());
    move(index);
    for(let p=input.parentElement;p&&p!==form;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
    input.setAttribute('aria-invalid','true');
    const hint=document.createElement('small');
    hint.className='step-error';hint.textContent=message;hint.setAttribute('role','alert');
    input.after(hint);
    input.focus();
    return false;
  }
  function checkSection(i,minimum,review){
    const issue=(input,message)=>({input,message});
    const later=minimum&&step===3;
    if(i<2){
      const result=review?profile.validate(i):{ok:true};
      if(!result.ok)return issue(el(i?'setupBranding':'identityFields').querySelector('.input-invalid')||fields.namedItem('name'),result.message);
      if(!minimum&&i===0&&fields.shortName.value.trim().length<2)
        return issue(fields.shortName,'Enter a short name with at least two characters.');
    }
    const selector=['#identityFields','#setupBranding','#campusFields','#yearFields','#adminFields'][i];
    const inputs=[...el(selector.slice(1)).querySelectorAll('input,select')];
    if(i===3)inputs.push(...form.querySelectorAll('.class-settings:not([hidden]) .section-fields input'));
    for(const input of inputs){
      if(input.disabled||input.type==='hidden'||(i===2&&input.closest('.campus-options')))continue;
      if(review&&input.type==='text')input.value=input.value.trim();
      if(minimum&&[fields.shortName,fields.template].includes(input))continue;
      if(minimum&&i===2&&profile.canSetup()&&!keys.slice(1).some(k=>fields[k].value.trim())&&!branches.childElementCount&&
        !fields.adminName.value&&!fields.mobile.value&&keys.slice(1).includes(input.name)&&step!==5)continue;
      if(!input.validity.valid||(input.required&&(!input.value.trim()||input.value.trim().length<input.minLength)))
        return issue(input,(input.closest('label')?.firstChild.textContent.trim()||'Field')+': '+(input.validationMessage||'Enter at least '+input.minLength+' characters.'));
    }
    if(i===2){
      const names=new Set();
      for(const input of [fields.campusName,...branches.querySelectorAll('[data-field=campusName]')]){
        const name=input.value.trim().toLowerCase().replace(/\s+/g,' ');
        if(name&&names.has(name))return issue(input,'Give each campus a different name.');
        names.add(name);
      }
    }
    if(i===3){
      for(const row of form.querySelectorAll('.class-settings:not([hidden]) .section-fields')){
        const code=row.querySelector('[data-key=code]'),name=row.querySelector('[data-key=name]');
        if(!code.value.trim()&&!name.value.trim())return issue(code,'Enter a section code or name, or remove the section.');
      }
      const dates=fields.startDate.value&&fields.endDate.value&&fields.startDate.value<fields.endDate.value;
      if(!dates&&(later||[selections(main),...campuses()].some(s=>s.classes.length)||fields.startDate.value||fields.endDate.value||fields.yearCode.value))
        return issue(fields.startDate.value?fields.endDate:fields.startDate,'Enter a start date and a later end date.');
    }
    return null;
  }
  function validate(minimum){
    form.querySelectorAll('.step-error').forEach(n=>n.remove());
    form.querySelectorAll('[aria-invalid]').forEach(n=>n.removeAttribute('aria-invalid'));
    const last=minimum?(step===3?3:1):4;
    for(let i=0;i<=last;i++){
      const issue=checkSection(i,minimum,true);
      if(issue)return problem(i,issue.input,issue.message);
    }
    return true;
  }
  el('createMinimum').onclick=()=>submit(true);
  el('later').onclick=()=>submit(true);
  form.onsubmit=e=>{e.preventDefault();void submit(false);};
  async function submit(minimum){
    if(submitting)return;
    if(!minimum&&step<5){move(step+1);return;}
    if(!validate(minimum))return;
    submitting=true;
    const group=form.querySelector('fieldset');
    form.inert=true;
    try{
      if(!await saveDraft())return;
      const data=collect();
      group.disabled=true;
      el('formStatus').textContent='Creating institution...';
      if(minimum){
        const payload={...data.profile,token:shell.getSessionToken(),name:data.name,
          code:data.profile.code||'INST-'+data.requestId.slice(0,12).toUpperCase(),
          shortTitle:data.shortName||undefined,institutionType:data.template,
          importActivation:data.importActivation,enabledBoardIds:data.boardIds,
          draft:revision?{id:data.requestId,revision}:undefined};
        if(step===3)payload.initialSetup={campusName:data.campusName,campusCode:data.campusCode||'MAIN',
          startDate:data.startDate,endDate:data.endDate,yearCode:data.yearCode||data.startDate.slice(0,4)+'-'+data.endDate.slice(0,4)};
        const out=await shell.postJson(shell.api('/institution/institutions/upsert'),payload);
        if(!out.ok)throw Error(out.error||'Could not create institution.');
        group.disabled=false;
        await profile.created();
        await profile.saved();
        return;
      }
      data.logo=selectedLogo(data);
      const result = await api('jobs/create',data);
      defaults();
      profile.saved();
      el('formStatus').textContent = '';
      el('dismissInvite').click();
      status.textContent = result.replayed ? 'Already created. Check history to replace the invitation if needed.' : 'Institution created.';
      if (result.invitation) showInvite(result.job.name,result.invitation);
      else status.scrollIntoView();
      selectedJob = null;
      await listDrafts();
      await history(1);
    } catch (err) { el('formStatus').textContent = err.message; }
    finally { group.disabled=false;form.inert=false;submitting=false; }
  };
  try {

    options = await api('templates');

    defaults();
    status.textContent = '';
    form.hidden = false;
    await history(1);
    el('allInvites').onclick=()=>{selectedJob=null;history(1);};
    return {
      reset:defaults,
      leave:async()=>{
        if(submitting)return false;
        form.inert=true;
        try{
          if(await saveDraft())return true;
          el('discardOptions').hidden=false;
          el('discardChanges').onclick=()=>{dirty=false;profile.created();};
          return false;
        }finally{form.inert=false;}
      },
      open:()=>{
        for(const target of [main,...branches.querySelectorAll('.branch-choices')])optionsFor(target,selections(target));
        showStep();
        void listDrafts();
        if(selectedJob)el('inviteHistory').open=true;
        if(selectedJob)el('schoolHistory').scrollIntoView();
      },
      clear:()=>el('dismissInvite').click()
    };
  } catch (err) { status.textContent = err.message;throw err; }
};

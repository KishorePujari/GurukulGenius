(async function () {
  'use strict';
  const shell = window.GGShell;
  shell.mountPage({title:'Onboard Institution',activeNav:'onboarding',contentHtml:`
    <article class="dash-card setup">
      <h3>Onboard Institution</h3>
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
          <div class="row">
            <button type="button" class="pill" id="quick">Quick setup</button>
            <button type="button" class="pill" id="guided">Guided setup</button>
            <button type="button" class="pill" id="newSetup">Start new</button>
          </div>
          <div class="row" id="discardOptions" hidden>
            <span>Discard unsaved changes? Previously saved drafts will stay available.</span>
            <button type="button" class="pill" id="keepEditing">Keep editing</button>
            <button type="button" class="pill" id="discardChanges">Discard changes</button>
          </div>
          <section hidden id="draftList">
            <h4>My saved setups</h4>
            <div id="draftRows"></div>
            <div class="row"><button type="button" class="pill" id="prevDraft">Previous</button>
              <button type="button" class="pill" id="nextDraft">Next</button></div>
          </section>
          <h3 hidden id="stepTitle" tabindex="-1"></h3>
          <div class="split">
          <div>
            <div class="fields" id="identityFields">
              <label>Institution name<input name="name" minlength="2" maxlength="120" required></label>
              <label>Short name<input name="shortName" minlength="2" maxlength="40" required></label>
              <label>Starter template<select name="template" required></select></label>
              <label>Board (optional)<select name="boardId"><option value="">Set up later</option></select></label>
              <label class="wide">Logo (optional, PNG or JPEG up to 3 MB)<input id="schoolLogo" type="file" accept="image/jpeg,image/png"></label>
            </div>
            <div id="campusFields">
            <h4 id="primaryLabel">Campus address</h4>
            <div id="primaryName"></div>
            <div class="fields">
              <label>Street address<input name="address" minlength="2" maxlength="200" required></label>
              <label>City<input name="city" minlength="2" maxlength="80" required></label>
              <label>State<input name="state" minlength="2" maxlength="80" required></label>
              <label>PIN code<input name="pin" inputmode="numeric" pattern="[1-9][0-9]{5}" required></label>
            </div>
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
            <details id="yearFields">
              <summary>Campus and academic year</summary>
              <div class="fields">
                <label id="campusNameLabel" class="wide">Campus name<input name="campusName" value="Main Campus" minlength="2" maxlength="120" required></label>
                <label>Starts<input type="date" name="startDate" required></label>
                <label>Ends<input type="date" name="endDate" required></label>
              </div>
            </details>
            <div id="review" hidden></div>
          </div>
          <aside>
            <img id="schoolMark" width="64" height="64" alt="Institution logo" hidden>
            <h3 id="previewName"></h3>
            <p id="previewCampus"></p>
            <h4>Included in setup</h4>
            <p id="previewClasses"></p>
            <p id="previewSubjects"></p>
            <label class="check"><input name="daily" type="checkbox" checked>Daily attendance</label>
            <h4>Administrator invitation</h4>
            <p>After creation, copy the activation link and send it privately. No SMS will be sent.</p>
            <div class="row">
              <button type="button" class="pill" id="back" hidden>Back</button>
              <button type="button" class="pill" id="saveDraft">Save draft</button>
            </div>
            <button class="pill create" id="createSchool">Onboard institution</button>
            <div role="status" id="formStatus"></div>
          </aside>
          </div>
        </fieldset>
      </form>
    </article>
    <article class="dash-card setup">
      <div class="row"><h3>Onboarding history</h3><a class="pill" href="./readiness.html">Institution readiness</a></div>
      <a href="./onboarding.html">Show all invitations</a><div id="schoolHistory"></div>
      <div class="row"><button class="pill" id="previousJobs">Prev</button>
        <span id="jobsPage"></span><button class="pill" id="nextJobs">Next</button></div>
      <div role="status" id="historyStatus"></div>
    </article>`});
  const el = id => document.getElementById(id);
  const form = el('newSchool'), fields = form.elements, status = el('setupStatus');
  let options, requestId, link, page = 1;
  let guided=false,step=0,revision=0,dirty=false,draftPage=1,storedLogo;
  const steps=['School and academic year','Campuses','First administrator','Review and create'];
  const branches=el('branches');
  const keys=['campusName','address','city','state','pin'];
  const readCampus=node=>Object.fromEntries(keys.map(k=>[k,node.querySelector('[name="'+k+'"]').value.trim()]));
  function campuses(){
    return [...branches.children].map(node=>Object.fromEntries(keys.map(k=>[k,node.querySelector('[data-field="'+k+'"]').value.trim()])));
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
      input.value=data[key]||'';
      box.querySelector('.fields').append(label);
    }
    const [copy,remove]=box.querySelectorAll('button');
    copy.onclick=()=>{
      for(const k of keys.slice(1))box.querySelector('[data-field="'+k+'"]').value=fields[k].value;
      changed();
    };
    remove.onclick=()=>{box.remove();changed();el('addCampus').focus();};
    branches.append(box);
    return box;
  }
  el('addCampus').onclick=()=>{const box=addCampus();changed();box.querySelector('input').focus();};
  function showStep(){
    el('quick').setAttribute('aria-pressed',String(!guided));
    el('guided').setAttribute('aria-pressed',String(guided));
    el('quick').disabled=!!branches.childElementCount;
    el('stepTitle').hidden=!guided;
    el('stepTitle').textContent='Step '+(step+1)+' of 4: '+steps[step];
    el('identityFields').hidden=el('yearFields').hidden=guided&&step!==0;
    el('yearFields').open=guided;
    el('yearFields').querySelector('summary').textContent=guided?'Academic year':'Campus and academic year';
    if(guided)el('primaryName').append(el('campusNameLabel'));
    else el('yearFields').querySelector('.fields').prepend(el('campusNameLabel'));
    el('primaryLabel').textContent=guided?'Main campus':'Campus address';
    el('campusFields').hidden=guided&&step!==1;
    el('addCampus').hidden=!guided;
    el('adminFields').hidden=guided&&step!==2;
    el('review').hidden=!guided||step!==3;
    el('back').hidden=!guided||step===0;
    el('createSchool').textContent=guided&&step<3?'Continue':'Onboard institution';
    el('formStatus').textContent='';
    preview();
    if(guided)el('stepTitle').focus();
  }
  el('quick').onclick=()=>{guided=false;step=0;showStep();};
  el('guided').onclick=()=>{guided=true;step=0;showStep();};
  el('back').onclick=()=>{step--;showStep();};
  function changed(){
    dirty=true;
    el('discardOptions').hidden=true;
    if(!revision)requestId=null;
    el('formStatus').textContent='';
    preview();
  }
  function collect(){
    const data=Object.fromEntries(new FormData(form));
    if(!data.boardId)delete data.boardId;
    data.daily=options.daily && !!options.templates.find(t=>t.code===data.template)?.classes.length && fields.daily.checked;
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
    if(!dirty)return action();
    el('discardOptions').hidden=false;
    el('keepEditing').focus();
    el('discardChanges').onclick=()=>{
      el('discardOptions').hidden=true;
      action();
    };
  }
  el('keepEditing').onclick=()=>{el('discardOptions').hidden=true;el('saveDraft').focus();};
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
      requestId=id;revision=draft.revision;step=draft.step;guided=true;
      for(const field of form.querySelectorAll('[name]')){
        if(field.name==='daily')field.checked=!!draft.daily;
        else if(draft[field.name]!=null)field.value=draft[field.name];
      }
      const unavailable=!fields.template.value || (draft.boardId&&!fields.boardId.value);
      if(unavailable){step=0;fields.template.value ||= options.templates[0].code;}
      for(const campus of draft.campuses||[])addCampus(campus);
      storedLogo=draft.logo;
      if(storedLogo){el('schoolMark').src=storedLogo;el('schoolMark').hidden=false;}
      status.textContent=unavailable?'A template or board is no longer available. Review your choices.':'';
    }catch(err){status.textContent=err.message;}
    finally{group.disabled=false;showStep();}
  }
  el('saveDraft').onclick=async()=>{
    const data=collect(),group=form.querySelector('fieldset');
    group.disabled=true;
    try{
      data.logo=await selectedLogo();
      const result=await api('drafts',{...data,revision,step});
      revision=result.revision;dirty=false;
      el('discardOptions').hidden=true;
      el('formStatus').textContent='Draft saved. Resume it from My saved setups.';
      status.textContent='';
      await listDrafts();
    }catch(err){el('formStatus').textContent=err.message;}
    finally{group.disabled=false;}
  };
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
    el('previewName').textContent = fields.namedItem('name').value || template.name;
    const count=branches.childElementCount+1;
    el('quick').disabled=count>1;
    el('addCampus').disabled=count>=50;
    [...branches.children].forEach((node,i)=>node.querySelector('h4').textContent='Campus '+(i+2));
    el('previewCampus').textContent = (count>1?count+' campuses':fields.campusName.value)+' | '+fields.startDate.value+' to '+fields.endDate.value;
    if(guided&&step===3){
      const review=el('review');
      review.replaceChildren();
      const line=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;review.append(node);};
      line('h4',fields.namedItem('name').value+' ('+fields.shortName.value+')');
      line('p',template.name+' · '+(fields.boardId.value?fields.boardId.selectedOptions[0].text:'Board not set'));
      for(const c of [readCampus(form),...campuses()]){
        line('h4',c.campusName);line('p',[c.address,c.city,c.state,c.pin].join(', '));
      }
      line('h4','First Super Admin');
      line('p',fields.adminName.value+' · Mobile ending '+fields.mobile.value.slice(-4));
      line('p','The same academic year and starter template will apply to every campus. The administrator will have access to all campuses.');
    }
    const classes = template.classes;
    el('previewClasses').textContent = classes.length
      ? classes[0]+' to '+classes.at(-1)+' with section A in each class.' : 'Campus and academic year only.';
    el('previewSubjects').textContent = template.subjects.join(', ');
    fields.daily.parentElement.hidden = fields.daily.disabled = !options.daily || !classes.length;
  }
  function defaults() {
    form.reset();
    el('discardOptions').hidden=true;
    guided=false;step=revision=0;dirty=false;storedLogo=undefined;branches.replaceChildren();
    const now = new Date();
    const year = now.getFullYear() - (now.getMonth()<3 ? 1 : 0);
    fields.startDate.value = year+'-04-01';
    fields.endDate.value = (year+1)+'-03-31';
    requestId = null;
    el('schoolMark').hidden = true;
    showStep();
  }
  const selectedLogo=()=>el('schoolLogo').files.length?logo(el('schoolLogo').files[0]):storedLogo;
  async function logo(file) {
    if (!file) return;
    if (!['image/png','image/jpeg'].includes(file.type) || file.size>3*1024*1024) throw new Error('Select a JPEG or PNG up to 3 MB.');
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    const scale = Math.min(1,160/Math.max(bitmap.width,bitmap.height));
    canvas.width = Math.max(1,Math.round(bitmap.width*scale));
    canvas.height = Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close();
    return canvas.toDataURL();
  }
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
        linkToSchool.href = './readiness.html?institutionId='+encodeURIComponent(job.institutionId);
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
  form.oninput = changed;
  form.noValidate=true;
  form.addEventListener('invalid',e=>{ if (e.target.closest('details')) e.target.closest('details').open = true; },true);
  el('schoolLogo').onchange = async () => {
    el('schoolMark').hidden = true;
    el('formStatus').textContent = '';
    try {
      const src = await logo(el('schoolLogo').files[0]);
      if (src) { el('schoolMark').src = src; el('schoolMark').hidden = false; }
    } catch (err) { el('formStatus').textContent = err.message; }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const groups=[['identityFields','yearFields'],['campusFields'],['adminFields']];
    for(let i=0;i<groups.length;i++){
      if(guided&&step<3&&i!==step)continue;
      for(const id of groups[i]){
        for(const input of el(id).querySelectorAll('input,select')){
          if(input.type==='text')input.value=input.value.trim();
          if(!input.checkValidity() || (input.required && input.value.length<input.minLength)){
            if(guided){step=i;showStep();}
            if(input.closest('details'))input.closest('details').open=true;
            input.focus();input.reportValidity();
            el('formStatus').textContent='Check the highlighted field before continuing.';
            return;
          }
        }
      }
      if(i===1){
        const names=[readCampus(form),...campuses()].map(c=>c.campusName.toLowerCase().replace(/\s+/g,' '));
        if(new Set(names).size!==names.length){
          if(guided){step=1;showStep();}
          el('formStatus').textContent='Give each campus a different name.';return;
        }
      }
    }
    if(fields.startDate.value>=fields.endDate.value){
      if(guided){step=0;showStep();}
      el('yearFields').open=true;fields.endDate.focus();
      el('formStatus').textContent='End date must be after start date.';return;
    }
    if(guided&&step<3){step++;showStep();return;}
    const data=collect();
    const group = form.querySelector('fieldset');
    group.disabled = true;
    el('formStatus').textContent = 'Creating institution...';
    try {
      data.logo = await selectedLogo();
      const result = await api('jobs/create',data);
      defaults();
      el('formStatus').textContent = '';
      el('dismissInvite').click();
      status.textContent = result.replayed ? 'Already created. Check history to replace the invitation if needed.' : 'Institution created.';
      if (result.invitation) showInvite(result.job.name,result.invitation);
      else status.scrollIntoView();
      selectedJob = null;
      await listDrafts();
      await history(1);
    } catch (err) { el('formStatus').textContent = err.message; }
    finally { group.disabled = false; }
  };
  try {
    await shell.boot();
    options = await api('templates');
    options.templates.forEach(t=>fields.template.add(new Option(t.name,t.code)));
    options.boards.forEach(b=>fields.boardId.add(new Option(b.name,b.id)));
    defaults();
    status.textContent = '';
    form.hidden = false;
    await listDrafts();
    await history(1);
    if (selectedJob) el('schoolHistory').scrollIntoView();
  } catch (err) { status.textContent = err.message; }
})();

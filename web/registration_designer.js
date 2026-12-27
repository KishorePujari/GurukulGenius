(async function(){
  'use strict';
  const shell=window.GGShell;
  shell.mountPage({title:'Registration Settings',activeNav:'registration_designer',contentHtml:`
    <article class="dash-card rd">
      <header><h3>Registration settings</h3><span id="rdVersion"></span></header>
      <div class="rdFilters">
        <label>Registration type<select id="rdKind"></select></label>
        <label hidden>Applies to<select id="rdScope"><option value="">All campuses</option></select></label>
      </div>
      <p id="rdNotice"></p>
      <div class="rdFilters" id="rdCompany" hidden>
        <label>Institution<select id="rdSchool"></select></label>
        <a href="./registration_templates.html" target="_blank" rel="noopener">View state guidance</a>
      </div>
      <p id="rdStatus" role="status">Loading school settings...</p>
      <fieldset id="rdTools" hidden>
        <div class="rdActions">
          <button class="pill" id="rdProof" hidden>Add document</button>
          <button class="pill" id="rdNew">Add field</button>
          <button class="pill" id="rdDraft">Save draft</button>
          <button class="pill" id="rdPreview">Preview form</button>
          <button class="pill rdPrimary" id="rdPublish">Publish</button>
        </div>
        <div class="rdFilters"><label>Campus for guidance<select id="rdCampus"></select></label>
          <label>Board<select id="rdBoard"></select></label></div>
        <section id="rdLibrary">
          <details id="rdGuide"><summary>Review suggested fields</summary>
            <p id="rdContext"></p><ul id="rdSuggestions"></ul>
          </details>
          <div class="rdFilters">
            <label>Search fields<input type="search" id="rdSearch" placeholder="Name, language, transport..."></label>
            <label>Show<select id="rdFilter"><option value="">Campus fields</option><option value="all">All fields</option><option value="custom">Custom fields</option>
              <option value="changed">School changes</option><option>Application</option><option>Admission</option>
              <option>Post-admission</option><option>Reporting</option></select></label>
          </div>
          <div class="rdActions" id="rdViews">
            <button class="pill" data-view="all">All fields</button>
            <button class="pill" data-view="docs">Documents</button>
            <button class="pill" data-view="rules">Rules</button>
          </div>
          <p id="rdHint"></p>
          <div id="rdRows"></div>
        </section>
        <section id="rdTest" hidden>
          <p>Use sample answers only. Nothing you enter here is submitted or saved.</p>
          <h4 id="rdTitle"></h4>
          <form autocomplete="off" id="rdSample"><div id="rdInputs"></div>
            <button class="pill rdPrimary">Check answers</button> <span id="rdResult" role="status"></span>
          </form>
        </section>
      </fieldset>
      <dialog id="rdEditor" aria-labelledby="rdHeading">
        <form id="rdEdit">
          <h3 id="rdHeading"></h3>
          <div class="rdFilters">
            <label>Field label<input id="rdLabel" maxlength="90" required></label>
            <label>Visibility<select id="rdMode"><option value="inherit">Use default</option>
              <option value="optional">Optional</option><option value="required">Required when shown</option>
              <option value="hidden">Hidden</option></select></label>
            <label>Field type<select id="rdType"><option value="text">Short text</option><option value="number">Number</option>
              <option value="date">Date</option><option value="email">Email</option><option value="phone">Phone</option>
              <option value="boolean">Yes / No</option><option value="select">Dropdown</option></select></label>
            <label>Collection stage<select id="rdStage"><option>Application</option><option>Admission</option><option>Post-admission</option></select></label>
          </div>
          <label hidden>Applies to<select id="rdAudience"></select></label>
          <label hidden>Choices, one per line<textarea rows="4" id="rdChoices"></textarea></label>
          <div class="rdFilters" id="rdLimits">
            <label><span id="rdLow"></span><input type="number" id="rdMin"></label>
            <label><span id="rdHigh"></span><input type="number" id="rdMax"></label>
          </div>
          <div class="rdFilters">
            <label>Show only when<select id="rdParent"></select></label>
            <label>Answer equals<input id="rdEquals" maxlength="90" list="rdExamples"></label>
            <datalist id="rdExamples"></datalist>
          </div>
          <p id="rdError" role="alert"></p>
          <div class="rdActions"><button type="button" class="pill" id="rdReset"></button>
            <button type="button" class="pill" id="rdCancel">Cancel</button><button class="pill rdPrimary">Apply</button></div>
        </form>
      </dialog>
      <dialog id="rdConfirm" aria-labelledby="rdConfirmTitle">
        <h3 id="rdConfirmTitle">Publish school settings?</h3>
        <p>Publish <strong id="rdTarget"></strong>? Existing records will not change.</p>
        <div class="rdActions"><button class="pill" id="rdKeep">Keep editing</button>
          <button class="pill rdPrimary" id="rdAccept">Publish settings</button></div>
      </dialog>
      <dialog id="rdSwitch" aria-labelledby="rdSwitchTitle">
        <h3 id="rdSwitchTitle">Discard unsaved changes?</h3>
        <p>Keep editing to save a draft before switching.</p>
        <div class="rdActions"><button class="pill" id="rdStay">Keep editing</button>
          <button class="pill" id="rdDiscard">Discard and switch</button></div>
      </dialog>
    </article>`});
  const $=key=>document.getElementById('rd'+key);
  const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
  const status=text=>$('Status').textContent=text;
  const groups={employee:'Employee details',identity:'Student',parents:'Parents and guardians',governmentIds:'Government identifiers',
    academic:'Academic details',contact:'Address',health:'Health',social:'Social information',
    consent:'Consent',hostel:'Hostel',transport:'Transport',documents:'Document requests',custom:'Custom fields'};
  const group=f=>groups[f.fieldKey.split('.')[0]]||'Other';
  const custom=k=>k.startsWith('custom.');
  let data,changes,dirty=false,editing,base;
  const all=()=>[...changes.values()].filter(f=>custom(f.fieldKey)).concat(data.fields.map(f=>({...f,...changes.get(f.fieldKey)})));
  const version=()=>$('Version').textContent=dirty?'Unsaved changes':data.draft?'Saved draft':
    data.publishedRevision?'Published version '+data.publishedRevision:'School defaults';
  let baseline=new Map();
  async function request(action,fields,school){
    if(!shell.canOpen('registration_designer'))throw Error('Reconnect or check your school access.');
    const body=action&&{institutionId:data.institutionId,revision:data.revision,fields:fields??[...changes.values()],action};
    if(action==='preview'){
      body.campusId=$('Campus').value||undefined;
      body.boardId=$('Board').value||undefined;
    }
    const params=new URLSearchParams({registrationType:$('Kind').value});
    if(school)params.set('institutionId',school);
    if($('Scope').value)params.set('overrideCampusId',$('Scope').value);
    if(body)Object.assign(body,{registrationType:$('Kind').value,overrideCampusId:$('Scope').value||undefined});
    const query=body?'':'?'+params;
    const res=await shell.platformFetch(shell.api('/students/field-policy/designer'+query),{method:body?'POST':'GET',cache:'no-store',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    const out=await res.json();
    if(!res.ok||!out.ok)throw Error(out.error||'Unable to load school settings.');
    return out;
  }
  async function run(work){
    $('Kind').disabled=$('Scope').disabled=$('Tools').disabled=$('School').disabled=true;
    status('');
    try{await work();}catch(e){status(e.message);}
    finally{$('Kind').disabled=$('Scope').disabled=$('Tools').disabled=$('School').disabled=false;}
  }
  const campusMode=()=>!!$('Scope').value;
  const readOnly=()=>data.access==='review';
  const allowNew=()=>!campusMode()&&!readOnly();
  const effective=f=>!f.visible?'Hidden':f.required?'Required':'Optional';
  function selectMode(f,mode){
    if(mode==='hidden'&&dependent(f.fieldKey,status))return false;
    changes.set(f.fieldKey,{...changes.get(f.fieldKey),fieldKey:f.fieldKey,mode});
    dirty=true;version();
    status('Save a draft to continue later, or publish to update the school form.');
    return true;
  }
  let view='all';
  $('Views').onclick=e=>{
    if(e.target.dataset.view){
      view=e.target.dataset.view;
      $('Search').value=$('Filter').value='';
      list();
    }
  };
  function list(){
    for(const b of $('Views').children)b.setAttribute('aria-pressed',String(view===b.dataset.view));
    $('Hint').textContent=view==='docs'&&currentKind==='employee'?'Record receipt or verification of each document in Employee Management. Keep original documents with the school.':
      view==='rules'?'Fields with requirements, limits or conditions. Choose Advanced to change a rule.':'';
    const filter=$('Filter').value,search=$('Search').value.toLowerCase().trim();
    $('Rows').replaceChildren();
    let last;
    for(const f of all()){
      if(view==='docs'&&!f.proof&&f.inputType!=='document')continue;
      if(view==='rules'&&!(f.audience||f.when||f.min!=null||f.max!=null||f.mode==='required'||baseline.get(f.fieldKey)?.required))continue;
      if(!filter&&!custom(f.fieldKey)&&!baseline.has(f.fieldKey))continue;
      if(filter==='custom'?!custom(f.fieldKey):filter==='changed'?!changes.has(f.fieldKey):filter&&filter!=='all'&&filter!==f.stage)continue;
      if(![group(f),f.label,f.fieldKey].join(' ').toLowerCase().includes(search))continue;
      if(group(f)!==last){last=group(f);$('Rows').append(node('h4',last));}
      const row=node('div',''),edit=node('button','Advanced');
      row.className='rdRow';edit.className='pill';edit.type='button';
      edit.setAttribute('aria-label','Advanced settings for '+f.label);
      edit.hidden=readOnly();
      if(campusMode()){
        edit.textContent='Reset';
        edit.setAttribute('aria-label','Use school default for '+f.label);
        edit.disabled=!changes.has(f.fieldKey);
        edit.onclick=()=>{changes.delete(f.fieldKey);dirty=true;list();};
      }else edit.onclick=()=>editor({...f,...changes.get(f.fieldKey)});
      const info=node('div',''),rule=baseline.get(f.fieldKey);
      info.append(node('strong',f.label),node('small',[f.proof?'Document':f.stage,f.audience?.replace(/.*:/,'').replaceAll('_',' '),f.sensitive&&'Sensitive',f.when&&'Conditional'].filter(Boolean).join(' · ')));
      const note=node('small','');
      info.append(note);
      const choices=node('div','');
      choices.className='rdModes';
      choices.setAttribute('role','radiogroup');
      choices.setAttribute('aria-label',f.label);
      const inherited=rule?effective(rule).toLowerCase():'';
      let selected=f.mode&&f.mode!=='inherit'?f.mode:inherited;
      function describe(){
        note.textContent=f.scopeLocked?'Set by institution':rule?.locked?'Required':rule?.boardRule?'Board rules take priority. Check preview.':
          !rule&&!custom(f.fieldKey)?'Not used at this campus':
          changes.get(f.fieldKey)?.mode&&changes.get(f.fieldKey).mode!=='inherit'?'':'School default';
      }
      describe();
      for(const text of ['Required','Optional','Hidden']){
        const mode=text.toLowerCase(),label=node('label',''),input=node('input','');
        input.type='radio';input.name='mode-'+f.fieldKey;input.value=mode;
        input.checked=mode===selected;
        input.disabled=readOnly()||rule?.locked||!!(campusMode()&&(!rule||f.scopeLocked))||
          (mode==='required'&&!custom(f.fieldKey)&&!f.canRequire);
        input.onchange=()=>{
          if(!selectMode(f,mode)){
            for(const item of choices.querySelectorAll('input'))item.checked=item.value===selected;
            note.textContent=$('Status').textContent;
            return;
          }
          selected=mode;edit.disabled=false;describe();
        };
        label.append(input,node('span',text));choices.append(label);
      }
      row.append(info,choices,edit);
      $('Rows').append(row);
    }
    if(!last)$('Rows').textContent='No fields match these filters.';
    version();
  }
  async function guidance(){
    // Resolve inherited values without applying the school's draft or changing it.
    const out=await request('preview',[]);
    baseline=new Map(out.rules.map(f=>[f.fieldKey,f]));
    const region=out.template;
    const boards=out.availableBoards||data.boards;
    $('Board').replaceChildren(new Option('School defaults',''),...boards.map(b=>new Option(b.name,b.id)));
    $('Board').value=out.boardId||'';
    $('Board').parentElement.hidden=boards.length<2;
    const board=boards.find(b=>b.id===out.boardId);
    $('Context').textContent=[region.title,board?.name,$('Kind').value==='student'&&!$('Campus').value&&'School defaults. Select a campus for state-specific guidance.',region.guidance,'Suggestions do not change your form.'].filter(Boolean).join(' · ');
    $('Suggestions').replaceChildren();
    for(const field of out.rules){
      if(!field.label||!field.recommendation)continue;
      const reason=field.boardRule?'Board rule':field.stateSpecific?region.title:'Default';
      $('Suggestions').append(node('li',field.label+' · '+effective(field)+' ('+reason+')'));
    }
    list();
  }
  function limits(){
    const type=base?.inputType||$('Type').value,num=type==='number';
    $('Choices').parentElement.hidden=type!=='select'||!!$('Edit').dataset.proof;
    $('Limits').hidden=!['number','text','phone'].includes(type);
    $('Low').textContent=num?'Minimum value':'Minimum characters';
    $('High').textContent=num?'Maximum value':'Maximum characters';
    for(const key of ['Min','Max']){
      $(key).disabled=$('Limits').hidden;
      $(key).step=num?'any':'1';$(key).min=num?'-1000000000':'0';$(key).max=num?'1000000000':'2000';
    }
  }
  function parent(){
    const f=all().find(f=>f.fieldKey===$('Parent').value);
    $('Equals').required=!!f;$('Equals').parentElement.hidden=!f;
    const choices=f?.inputType==='boolean'?['Yes','No']:f?.choices||[];
    $('Examples').replaceChildren(...choices.map(v=>new Option(v,v)));
    $('Equals').placeholder=choices.join(' / ');
  }
  function editor(f){
    editing=f?.fieldKey||'custom.'+crypto.randomUUID().replaceAll('-','');
    base=data.fields.find(x=>x.fieldKey===editing);
    const employee=currentKind==='employee';
    $('Audience').parentElement.hidden=!employee;
    $('Audience').replaceChildren(new Option('All employees',''),new Option('Teaching','TEACHING'),new Option('Non-teaching','NON_TEACHING'),
      ...['FULL_TIME','PART_TIME','VISITING','INTERN','CONTRACT'].map(v=>new Option(v.replace('_',' '),'job:'+v)),
      ...(data.roles||[]).map(r=>new Option(r.name,'role:'+r.code)));
    if(f?.audience&&!Array.from($('Audience').options).some(o=>o.value===f.audience))$('Audience').add(new Option(f.audience,f.audience));
    $('Audience').value=f?.audience||'';
    $('Edit').dataset.proof=f?.proof?'1':'';
    $('Heading').textContent=f?.proof?'Document checklist item':f?'Edit '+f.label:'Add custom field';
    $('Error').textContent='';
    $('Label').value=f?.label||'';$('Label').disabled=!!base?.sensitive;
    $('Mode').options[0].disabled=!base;
    $('Mode').options[2].disabled=!!base&&!base.canRequire;
    $('Parent').parentElement.hidden=base?.inputType==='document';
    $('Mode').value=f?.mode||(base?'inherit':'optional');
    $('Type').parentElement.hidden=$('Stage').parentElement.hidden=!!base||!!f?.proof;
    $('Stage').parentElement.hidden=!!base||employee;
    $('Type').value=base?'text':f?.inputType||'text';
    $('Stage').value=f?.stage||(employee?'Admission':'Application');
    $('Choices').value=f?.choices?.join('\n')||'';
    $('Min').value=f?.min??'';$('Max').value=f?.max??'';
    $('Parent').replaceChildren(new Option('Always show when enabled',''));
    for(const item of all()){
      if(item.fieldKey===editing||item.sensitive||item.mode==='hidden'||(item.regions&&!item.regions.includes('IN')))continue;
      $('Parent').add(new Option(group(item)+' / '+item.label,item.fieldKey));
    }
    $('Parent').value=f?.when?.key||'';
    $('Equals').value=f?.when?.equals||'';
    $('Reset').hidden=!changes.has(editing);
    $('Reset').textContent=base?'Use defaults':'Remove field';
    limits();parent();$('Editor').showModal();
  }
  function finish(){
    dirty=true;$('Editor').close();list();status('Changes are local until you save a draft or publish.');
  }
  $('Edit').onsubmit=e=>{
    e.preventDefault();
    const f={fieldKey:editing,mode:$('Mode').value};
    if($('Edit').dataset.proof)f.proof=true;
    if(currentKind==='employee'&&$('Audience').value)f.audience=$('Audience').value;
    const label=$('Label').value.trim();
    const error=text=>$('Error').textContent=text;
    if(!label)return error('Enter a field label.');
    if(label!==base?.label)f.label=label;
    if(!base){
      f.stage=$('Stage').value;f.inputType=$('Type').value;
      if(f.inputType==='select'){
        f.choices=$('Choices').value.split('\n').map(x=>x.trim()).filter(Boolean);
        if(f.choices.length<2||new Set(f.choices.map(x=>x.toLowerCase())).size!==f.choices.length)
          return error('Enter at least two distinct choices.');
      }
    }
    if(!$('Limits').hidden){
      if($('Min').value)f.min=Number($('Min').value);
      if($('Max').value)f.max=Number($('Max').value);
      if(f.min>f.max)return error('Maximum must not be below minimum.');
    }
    if($('Parent').value)f.when={key:$('Parent').value,equals:$('Equals').value.trim()};
    if(f.mode==='hidden'&&dependent())return;
    changes.set(editing,f);finish();
  };
  function dependent(key=editing,show=text=>$('Error').textContent=text){
    const child=all().find(f=>f.when?.key===key);
    if(child)show('Remove the condition on '+child.label+' first.');
    return !!child;
  }
  $('Reset').onclick=()=>{if(!base&&dependent())return;changes.delete(editing);finish();};
  $('Cancel').onclick=()=>$('Editor').close();
  $('Type').onchange=limits;
  $('Parent').onchange=()=>{$('Equals').value='';parent();};
  $('Proof').onclick=()=>{view='docs';editor({proof:true,label:'',inputType:'select',choices:['Received','Verified'],mode:'required'});};
  $('New').onclick=()=>{view='all';editor();};
  $('Filter').onchange=$('Search').oninput=list;
  function sample(out){
    $('Title').textContent=out.template.title+' · Form preview';
    $('Inputs').replaceChildren();$('Result').textContent='';
    if(currentKind==='employee'){
      const columns=out.rules.filter(f=>f.visible&&!f.proof&&!/^employee\.(bank|panNumber|aadhaarNumber|profilePhotoUrl)/.test(f.fieldKey));
      const summary=node('details','');
      summary.append(node('summary','Excel import columns'),node('p',['Employee code','First name','Last name','Mobile','Category','Employment type','Staff role',...columns.map(f=>f.label)].join(' · ')),node('p','Use individual registration when identity numbers, bank details, a photo or document checks are required.'));
      $('Inputs').append(summary);
    }
    const controls=new Map();
    for(const stage of ['Application','Admission','Post-admission','Reporting']){
      const grid=node('div','');grid.className='rdFilters';
      for(const f of out.rules.filter(f=>f.stage===stage&&f.visible)){
        const choices=f.inputType==='boolean'?['Yes','No']:f.choices;
        const field=document.createElement(choices?'select':'input');
        if(choices)field.append(new Option('Choose...',''),...choices.map(x=>new Option(x,x)));
        else{
          field.type=({number:'number',date:'date',phone:'tel',email:'email',document:'file'})[f.inputType]||'text';
          if(field.type==='tel')field.pattern='[0-9]{7,15}';
          if(field.type==='number')field.step='any';
          for(const attr of ['min','max'])if(f[attr]!=null)field.setAttribute(attr+(field.type==='number'?'':'length'),f[attr]);
        }
        const label=node('label',f.label+(f.required?' *':'')+(f.audience?' ('+f.audience.replace(/.*:/,'').replaceAll('_',' ')+')':''));
        label.append(field);grid.append(label);field.required=f.required;
        controls.set(f.fieldKey,{f,field,label});
      }
      if(grid.children.length)$('Inputs').append(node('h4',stage),grid);
    }
    function refresh(){
      $('Result').textContent='';
      function visible(item){
        if(!item)return false;
        const rule=item.f.when;
        if(!rule)return true;
        const p=controls.get(rule.key);
        return visible(p)&&p.field.value.trim()===rule.equals;
      }
      for(const item of controls.values()){
        const hide=!visible(item);
        item.label.hidden=hide;item.field.disabled=hide||!item.f.editable;
        if(hide)item.field.value='';
        item.field.setCustomValidity(item.f.required&&!item.field.value.trim()?'Complete this field.':'');
      }
    }
    $('Sample').oninput=refresh;
    $('Sample').onsubmit=e=>{e.preventDefault();$('Result').textContent='Sample answers passed. Nothing was saved.';};
    refresh();
  }
  async function preview(){
    $('Sample').hidden=true;
    sample(await request('preview'));
    $('Sample').hidden=false;$('Library').hidden=true;$('Test').hidden=false;
    $('New').hidden=true;$('Preview').textContent='Back to settings';
  }
  $('Board').onchange=$('Campus').onchange=e=>run(async()=>{
    if(e.target===$('Campus'))$('Board').value='';
    $('Rows').replaceChildren();$('Suggestions').replaceChildren();$('Context').textContent='';
    $('Sample').hidden=true;$('Title').textContent='';
    await guidance();
    if(!$('Test').hidden)await preview();
  });
  $('Preview').onclick=()=>{
    if($('Test').hidden)return run(preview);
    $('Inputs').replaceChildren();$('Test').hidden=true;$('Library').hidden=false;$('New').hidden=!allowNew();
    $('Preview').textContent='Preview form';
  };
  function save(publish){
    run(async()=>{
      const out=await request(publish?'publish':'draft');
      data.revision=out.revision;dirty=false;
      data.draft=!publish;
      if(campusMode()){
        const campus=data.campuses.find(c=>c.id===$('Scope').value);
        $('Scope').selectedOptions[0].textContent=campus.name+(publish?'':' (draft)');
      }
      if(publish)data.publishedRevision=out.revision;
      version();status(publish?'School settings published.':'Draft saved. Published rules are unchanged.');
    });
  }
  $('Draft').onclick=()=>save(false);
  $('Publish').onclick=()=>{
    $('Target').textContent=[$('Kind').selectedOptions[0].textContent,$('School').selectedOptions[0]?.textContent||
      shell.getActiveProfile()?.tenantName||'this institution',$('Scope').selectedOptions[0].textContent.replace(/ \(draft\)$/,'')].join(' / ');
    $('Confirm').showModal();
  };
  $('Keep').onclick=()=>$('Confirm').close();
  $('Accept').onclick=()=>{$('Confirm').close();save(true);};
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true;}});
  await shell.boot();
  if(!shell.canOpen('registration_designer'))return;
  const types=shell.registrationTypes();
  for(const key of types)$('Kind').add(new Option(key==='student'?'Students':'Employees',key));
  $('Kind').parentElement.hidden=types.length<2;
  if(types.includes('employee')&&new URLSearchParams(location.search).get('type')==='employee')$('Kind').value='employee';
  let currentKind=$('Kind').value,currentScope='';
  async function openSchool(id,initial){
    currentKind=$('Kind').value;currentScope=$('Scope').value;
    $('Notice').textContent='';
    $('Company').querySelector('a').hidden=currentKind!=='student';
    dirty=false;
    $('Tools').hidden=true;
    $('Version').textContent='';
    $('Rows').replaceChildren();$('Inputs').replaceChildren();$('Suggestions').replaceChildren();
    $('Search').value=$('Filter').value='';
    $('Test').hidden=true;$('Library').hidden=$('New').hidden=false;
    $('Preview').textContent='Preview form';
    $('Guide').open=false;
    $('Board').replaceChildren();
    $('Campus').replaceChildren(new Option('All campuses',''));
    data=changes=editing=base=null;
    baseline.clear();
    if(!id&&!initial)return status('Choose an institution to manage its registration form.');
    const next=initial||await request(undefined,undefined,id);
    if(!next.institutionId||id&&next.institutionId!==id)throw Error('Institution changed. Reload the page.');
    data=next;
    changes=new Map((data.draft??data.published).map(f=>[f.fieldKey,f]));
    $('Scope').replaceChildren(new Option('All campuses',''));
    for(const item of data.campuses){
      $('Campus').add(new Option(item.name,item.id));
      $('Scope').add(new Option(item.name+(item.pending?' (draft)':''),item.id));
    }
    $('Scope').value=currentScope;
    if(currentScope&&!campusMode())throw Error('Campus unavailable. Reload settings.');
    $('Scope').parentElement.hidden=!data.campuses.length;
    $('Campus').value=currentScope;
    $('Campus').parentElement.hidden=campusMode()||!data.campuses.length||currentKind==='employee';
    $('Draft').hidden=readOnly();
    $('Draft').textContent=data.access==='propose'?'Save proposal':'Save draft';
    $('Publish').hidden=readOnly()||data.access==='propose';
    view='all';
    $('Proof').hidden=currentKind!=='employee'||!allowNew();
    $('New').hidden=!allowNew();
    $('Notice').textContent=readOnly()?(data.canPropose?'Select a campus to propose changes.':'View published settings only.'):
      data.access==='propose'?'Save your proposed changes for an administrator to review.':
      campusMode()?'Only this campus changes. Reset a field to use the school default.':
      'Changes apply to all campuses when published.';
    if(currentKind==='employee')$('Notice').textContent+=' First name, mobile and campus are required.';
    $('Tools').hidden=false;
    await guidance();
  }
  let pending;
  function switchContext(event){
    const id=$('School').value,kind=$('Kind').value,scope=event.target===$('School')?'':$('Scope').value;
    const apply=()=>{
      $('School').value=id;$('Kind').value=kind;$('Scope').value=scope;
      if(!scope){
        $('Scope').replaceChildren(new Option('All campuses',''));
        $('Scope').parentElement.hidden=true;
      }
      run(()=>openSchool($('Company').hidden?shell.getActiveProfile().tenantId:id));
    };
    if(!dirty)return apply();
    pending=apply;
    $('School').value=data.institutionId;
    $('Kind').value=currentKind;
    $('Scope').value=currentScope;
    $('Switch').showModal();
  }
  $('School').onchange=$('Kind').onchange=$('Scope').onchange=switchContext;
  $('Stay').onclick=()=>$('Switch').close();
  $('Discard').onclick=()=>{$('Switch').close();pending();};
  await run(async()=>{
    const initial=await request();
    if(!initial.institutions)return openSchool(null,initial);
    $('Company').hidden=false;
    $('School').replaceChildren(new Option('Choose institution',''),
      ...initial.institutions.map(item=>new Option(item.name,item.id)));
    if(initial.institutions.length===1)$('School').value=initial.institutions[0].id;
    await openSchool($('School').value);
  });
})();

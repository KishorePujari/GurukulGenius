(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const options=items=>items.map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
  const templates={
    'Parent satisfaction':['The school keeps me informed.','My child feels safe at school.','I receive helpful support when I raise concerns.','Overall, I am satisfied with the school.'],
    'Teacher evaluation':['Lessons are explained clearly.','The teacher treats learners with respect.','Feedback helps students improve.'],
    'Student feedback':['I understand my lessons.','I feel safe and respected.','I can get help when I need it.','I enjoy learning at school.']
  };
  const button=(op,name,id='')=>`<button type="button" class="pill" data-op="${op}" data-id="${esc(id)}">${esc(name)}</button>`;
  shell.mountPage({activeNav:'surveys',title:'Surveys',contentHtml:`
    <section class="schedule" id="surveys">
      <article class="dash-card"><div class="line"><h2>Surveys &amp; Feedback</h2>
        <button type="button" class="pill" id="svNew" hidden>New survey</button></div>
        <div class="sv-tools">
          <label hidden>Institution<select id="svSchool"></select></label>
          <label hidden>Campus<select id="svCampus"></select></label>
          <span id="svContext"></span><button class="pill" id="svReload">Refresh</button>
        </div>
        <p>Anonymous feedback. Reports unlock only after closing and at least five responses.</p>
        <div class="line"><span role="status" id="svStatus"></span>
          <button class="pill" id="svPrev" disabled>Prev</button><button class="pill" id="svNext" disabled>Next</button></div>
      </article>
      <div id="svList"></div>
      <dialog id="svDialog" aria-labelledby="svHeading"><form id="svForm" autocomplete="off"></form></dialog>
    </section>`});
  await shell.boot();
  const school=$('svSchool'),campus=$('svCampus'),status=$('svStatus'),list=$('svList');
  const dialog=$('svDialog'),form=$('svForm'),field=k=>form.elements.namedItem(k);
  let busy=false,page=1,rows=[],current,action;
  async function api(op,extra={}){
    const response=await fetch(shell.api('/surveys/'+op),{method:'POST',cache:'no-store',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:school.value||undefined,campusId:campus.value||undefined,...extra})});
    const result=await response.json();
    if(!response.ok||!result.ok)throw Error(result.error||'Survey unavailable.');
    return result;
  }
  function choose(el,items,id){
    el.innerHTML=options(items);
    el.parentElement.hidden=items.length<2;
    if(items.some(r=>r.id===id))el.value=id;
    if(!items.length)throw Error('No eligible campus for this profile.');
  }
  const subtitle=r=>[r.category,r.teacher,r.audience==='PARENT'?'Parents':'Students',r.questions.length+' statements'].filter(Boolean).join(' / ');
  async function load(reset=false,next=1,message=''){
    if(busy)return;
    busy=true;
    const controls=[school,campus,$('svReload')];
    controls.forEach(el=>el.disabled=true);
    $('svNew').hidden=$('svPrev').disabled=$('svNext').disabled=true;
    list.replaceChildren();
    $('svContext').textContent='';
    status.textContent='Loading surveys...';
    try{
      const profile=shell.getActiveProfile();
      if(!school.value)choose(school,(await api('schools')).schools,profile?.tenantId);
      if(reset||!campus.value){
        campus.replaceChildren();
        choose(campus,(await api('options')).campuses,profile?.campusId);
      }
      const data=await api('list',{page:next});
      page=next;
      rows=data.rows;
      $('svContext').textContent=school.selectedOptions[0].text+' / '+campus.selectedOptions[0].text;
      $('svNew').hidden=!data.manage;
      $('svPrev').disabled=page===1;
      $('svNext').disabled=!data.more;
      status.textContent=message||'Page '+page+' / '+rows.length+' surveys';
      list.innerHTML=rows.map(r=>{
        const label=r.closed?'Closed':r.done?'Submitted':'Open';
        const item=data.manage?(r.closed?button('report','View report',r.id):button('close','Close survey',r.id)):
          !r.closed&&!r.done?button('respond','Give feedback',r.id):'';
        return `<article class="dash-card sv-card ${r.closed||r.done?'finished':''}">
          <div class="line"><h3>${esc(r.title)}</h3><b>${label}</b></div><p>${esc(subtitle(r))}</p>
          <div class="line"><span>Closing date: ${esc(r.deadline)} (IST)</span>${item}</div></article>`;
      }).join('')||'<article class="dash-card">No surveys available in this campus.</article>';
    }catch(e){status.textContent=e.message;}
    finally{busy=false;controls.forEach(el=>el.disabled=false);}
  }
  function show(title,html,submit){
    form.innerHTML=`<div class="line"><h3 id="svHeading">${esc(title)}</h3>${button('dismiss','Back')}</div>
      ${html}<div role="alert" id="svError"></div>${submit?`<button type="submit" class="pill">${submit}</button>`:''}`;
    dialog.showModal();
  }
  function create(){
    action='create';
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date()).slice(0,10);
    show('New anonymous survey',`
      <label>Template<select name="category">${Object.keys(templates).map(k=>'<option>'+k+'</option>').join('')}</select></label>
      <label>Survey title<input name="title" required minlength="3" maxlength="160"></label>
      <label>Audience<select name="audience"><option value="PARENT">Parents</option><option value="STUDENT">Students</option></select></label>
      <label hidden>Teacher with active class assignments<select name="teacher"></select></label>
      <label>Closing date (IST)<input type="date" name="deadline" required min="${today}"></label>
      <label>Positive statements, one per line (1-10)<textarea name="questions" rows="6" maxlength="1610" required></textarea></label>
      <small>Changing the template replaces the statements. Use 3-160 characters each. Ratings range from 1 (strongly disagree) to 5 (strongly agree).</small>
      <div class="sv-note">Publishing immediately invites eligible users on this campus. Statements cannot be edited after publishing.</div>`,'Publish survey');
    const category=field('category');
    category.onchange=async()=>{
      const teacher=field('teacher'),isTeacher=category.value==='Teacher evaluation';
      field('questions').value=templates[category.value].join('\n');
      field('audience').disabled=!isTeacher;
      field('audience').value=category.value==='Student feedback'?'STUDENT':'PARENT';
      teacher.parentElement.hidden=!isTeacher;
      teacher.required=isTeacher;
      teacher.replaceChildren();
      $('svError').textContent='';
      if(!isTeacher)return;
      try{
        const {teachers}=await api('teachers');
        if(!teacher.isConnected||category.value!=='Teacher evaluation')return;
        teacher.innerHTML='<option value="">Choose a teacher</option>'+options(teachers);
        if(!teachers.length)$('svError').textContent='No teaching assignments found in this campus.';
      }catch(e){if(teacher.isConnected)$('svError').textContent=e.message;}
    };
    category.onchange();
  }
  function respond(r){
    show(r.title,`<p>${esc(subtitle(r))}</p>
      <div class="sv-note">Your account is marked as having participated to prevent duplicates. Managers receive only group totals, not your answers or comment. Do not include names or personal details.</div>
      <strong>1 = Strongly disagree / 3 = Neutral / 5 = Strongly agree</strong>
      ${r.questions.map((q,i)=>`<fieldset><legend>${i+1}. ${esc(q)}</legend>
        <div class="sv-scale">${[1,2,3,4,5].map(n=>`<label><input type="radio" required name="q${i}" value="${n}"><span>${n}</span></label>`).join('')}</div>
      </fieldset>`).join('')}
      <label>Optional comment<textarea name="comment" maxlength="1000"></textarea></label>
      <small>English keywords estimate sentiment. Comment text is discarded. For issues requiring a reply, use Helpdesk.</small>`,'Submit anonymously');
  }
  function report(r,d){
    if(d.suppressed)return show(r.title,'<p>Results are private because fewer than five accounts responded.</p>');
    show(r.title,`<p>${esc(subtitle(r))}</p><div class="sv-score">${d.average} / 5</div>
      <p>${d.responses} responses. Favorable means a rating of 4 or 5.</p>
      ${d.results.map(v=>`<section><b>${esc(v.question)}</b>
        <meter aria-label="Favorable share" min="0" max="100" value="${v.favorable}"></meter>
        ${v.mean} / 5 average · ${v.favorable}% favorable</section>`).join('')}
      <h3>Comment sentiment</h3>
      ${d.sentiment?Object.entries(d.sentiment).map(([k,v])=>esc(k)+': '+v).join(' / '):'Hidden until at least five comments are received.'}
      <small>English keyword estimates can miss nuance. Use these results for discussion, not as a staff performance verdict.</small>
      <h3>Suggested improvements</h3>
      ${d.recommendations.map(x=>`<div class="sv-note"><b>${esc(x.question)}</b><br>${esc(x.step)}</div>`).join('')||
        'All statements reached 75% favorable. Repeat next term to check progress.'}`);
  }
  list.onclick=async e=>{
    const {op,id}=e.target.dataset;
    if(busy||!op)return;
    action=op;
    current=rows.find(r=>r.id===id);
    if(op==='respond')return respond(current);
    if(op==='close')return show(current.title,'<p>Closing is permanent. If fewer than five accounts responded, the results will remain hidden.</p>','Close permanently');
    try{
      const r=current,d=await api('report',{id});
      if(!busy&&!dialog.open&&rows.includes(r))report(r,d);
    }catch(err){status.textContent=err.message;}
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    if(busy||action==='report')return;
    busy=true;
    let body;
    try{
      if(action==='create'){
        const value=k=>field(k).value;
        body={category:value('category'),title:value('title'),deadline:value('deadline'),audience:value('audience'),
          teacher:value('category')==='Teacher evaluation'?value('teacher'):undefined,
          questions:value('questions').split('\n').map(q=>q.trim()).filter(Boolean)};
      }else if(action==='respond'){
        body={id:current.id,ratings:current.questions.map((_,i)=>Number(field('q'+i).value)),comment:field('comment').value};
      }else body={id:current.id};
      await api(action,body);
      dialog.close();
    }catch(err){$('svError').textContent=err.message;return;}
    finally{busy=false;}
    await load(false,1,{create:'Survey published.',respond:'Thank you. Feedback submitted.',close:'Survey closed.'}[action]);
  };
  form.onclick=e=>{if(!busy&&e.target.dataset.op==='dismiss')dialog.close();};
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>form.replaceChildren();
  school.onchange=()=>load(true);
  campus.onchange=()=>load();
  $('svNew').onclick=create;
  $('svPrev').onclick=()=>load(false,page-1);
  $('svNext').onclick=()=>load(false,page+1);
  $('svReload').onclick=()=>load(false,page);
  await load(true);
})();

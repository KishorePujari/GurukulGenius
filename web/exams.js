(async function(){
  'use strict';
  const shell=window.GGShell;
  const {mode,page,title}=document.body.dataset;
  const manage=mode==='manage',entry=mode==='entry';
  shell.mountPage({activeNav:page,title,contentHtml:`
    <section class="schedule exams" id="examRoot">
      <article class="dash-card">
        <div class="line"><h2>${title}</h2>
          <button class="pill" id="reloadExam">Refresh</button>
          ${manage?'<button class="pill primary" id="newExam">New exam</button>':''}
        </div>
        <div class="fields">
          <label hidden>Institution<select id="exSchool"></select></label>
          <label hidden>Campus<select id="exCampus"></select></label>
          <label hidden>Academic year<select id="exYear"></select></label>
          <label hidden>Exam<select id="exChoice"></select></label>
        </div>
        <div class="status" id="exStatus" role="status"></div>
      </article>
      <div id="exBody"></div>
      <dialog id="exDialog" aria-labelledby="exQuestion">
        <form method="dialog"><h3 id="exQuestion"></h3>
          <div class="line"><button class="pill" value="cancel" autofocus>Cancel</button>
          <button class="pill primary" value="yes">Confirm</button></div>
        </form>
      </dialog>
    </section>`});
  const $=id=>document.getElementById(id);
  const root=$('examRoot'),body=$('exBody'),status=$('exStatus'),school=$('exSchool'),campus=$('exCampus'),year=$('exYear'),choice=$('exChoice');
  let refs,exam,canExport,canEnter,dirty=false,pending=false;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const selected=el=>el.selectedOptions[0]?.text||'';
  const button=(label,id,primary=false)=>'<button type="button" class="pill'+(primary?' primary':'')+'" id="'+id+'">'+label+'</button>';
  const fields=(label,name,value='',type='text',attrs='')=>`<label>${label}<input name="${name}" type="${type}" required value="${esc(value)}" ${attrs}></label>`;
  const options=(items,value)=>items.map(x=>`<option value="${esc(x.id)}" ${x.id===value?'selected':''}>${esc(x.name)}</option>`).join('');
  const select=(label,name,items,value)=>`<label>${label}<select required name="${name}">${options(items,value)}</select></label>`;
  const context=()=>({mode,institutionId:school.value||undefined,campusId:campus.value||undefined,yearId:year.value||undefined,
    studentId:shell.getActiveWard()?.studentId||undefined});
  async function api(action,values={}) {
    const res=await fetch(shell.api('/exams/'+action),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'
    },body:JSON.stringify({...context(),...values})});
    if(res.status===403||res.status===401)shell.denySavedView?.();
    const data=await res.json();
    if (!data.ok) throw new Error(data.error||'Exam request failed.');
    return data;
  }
  function confirmAction(text) {
    const d=$('exDialog');
    $('exQuestion').textContent=text;d.returnValue='';
    return new Promise(resolve=>{d.onclose=()=>resolve(d.returnValue==='yes');d.showModal();});
  }
  function message(text,error=false) {
    status.textContent=text;
    status.classList.toggle('error',error);
    if (text) status.scrollIntoView({block:'nearest'});
  }
  async function run(fn) {
    if (root.inert) return;
    root.inert=true;
    message('');
    try { await fn(); }
    catch(e) { message(e.message,true); }
    finally {
      root.inert=false;
      if (pending) {pending=false;await run(loadOptions);}
    }
  }
  function fill(el,items,id) {
    el.innerHTML=options(items,id);
    el.parentElement.hidden=el===choice?!items.length:items.length<2;
    el.dataset.current=el.value;
  }
  async function loadOptions() {
    body.replaceChildren();
    fill(choice,[]);
    fill(year,[]);fill(campus,[]);
    const data=await api('options');
    fill(campus,data.campuses,shell.getActiveProfile()?.campusId);
    fill(year,data.years,data.years.find(x=>x.current)?.id);
    await list();
  }
  async function list(id) {
    body.replaceChildren();exam=null;dirty=false;fill(choice,[]);
    if (!year.value||!campus.value) return message('No accessible campus or academic year.');
    const data=await api('list');
    refs=data.refs;canExport=data.canExport;canEnter=data.canEnter;
    fill(choice,data.items.map(x=>({id:x.id,name:x.name+' / '+x.term+' / '+x.sectionName+' / '+x.state})),id);
    if (!choice.value) return message(manage?'Create the first exam for this academic year.':'No exams available for this selection.');
    await detail();
  }
  async function detail() {
    body.replaceChildren();dirty=false;
    const snapshot=shell.familySnapshot?.(school.value,campus.value);
    const data=await api('detail',{id:choice.value});
    if (pending) return;
    if(mode==='view'){
      const x=data.exam;
      const rows=x.papers.map(p=>({title:p.subjectName,paper:{subjectName:p.subjectName,date:p.date,start:p.start,end:p.end,
        component:p.component,room:p.room,teacherName:p.teacherName,max:p.max,pass:p.pass},body:[p.date,p.start,p.end,p.component].filter(Boolean).join(' / ')}));
      if(x.state==='Published'&&data.card){
        const c=data.card;
        rows.unshift({title:'Published result',body:[c.total+' / '+c.max,c.grade,c.status].join(' · ')});
        for(const r of c.rows)rows.push({title:r.subject,body:r.value+' / '+r.max+' · '+r.grade});
      }
      snapshot?.(x.name+' · '+x.term,rows);
    }
    exam=data.exam;
    if (manage&&exam.state==='Draft') return setup();
    body.innerHTML=`<article class="dash-card">
      <div class="line"><h3>${esc(exam.name)}</h3><strong class="badge">${esc(exam.state)}</strong></div>
      <p>${[exam.type,exam.term,exam.sectionName,selected(campus),selected(year)].map(esc).join(' / ')}</p>
      <div id="overview"></div></article><div id="papers"></div>`;
    if (data.analytics) return analytics(data.analytics);
    if (entry||manage) return marking(data.additional,data.departed);
    if (data.card) reportCard(data.card);
    schedule(exam.papers);
  }
  function schedule(papers){
    $('papers').innerHTML='<article class="dash-card"><h3>Exam schedule</h3><div class="results">'+
      [...papers].sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start)).map(p=>
        `<section class="day"><h3>${esc(p.subjectName)} / ${esc(p.component)}</h3>
          <strong>${esc(p.date)} &middot; ${esc(p.start)} to ${esc(p.end)}</strong>
          <span>${esc(p.room)} / ${esc(p.teacherName)}</span><small>Maximum ${esc(p.max)} &middot; Pass ${esc(p.pass)}</small></section>`
      ).join('')+'</div></article>';
  }
  async function save(action,extra={}) {
    const out=await api(action,{id:exam?.id,version:exam?.version||0,...extra});
    dirty=false;
    await list(out.id);
    if (extra.paper!==undefined) {
      const picker=$('overview')?.querySelector('[name=paper]');
      const index=exam.papers.findIndex((p,i)=>(p.index??i)===extra.paper);
      if (picker&&index>=0) { picker.value=picker.dataset.current=String(index);picker.renderPaper(); }
    }
    message(out.notification||({publish:'Results published.',schedule:'Schedule released.',submit:'Marks submitted for review.',approve:'Paper approved.',request:'Correction sent for review.'}[action]||'Changes saved.'));
  }
  function setup() {
    const e=exam||{};
    const scale=e.scale||[90,80,70,60,35,0].map((min,i)=>({min,grade:['A+','A','B','C','D','F'][i]}));
    body.innerHTML=`<form id="exSetup" class="dash-card">
      <h3>${exam?'Edit draft':'New exam'}</h3>
      <div class="fields">
       ${fields('Exam name','name',e.name)}${fields('Exam type','type',e.type||'Unit test')}
       ${fields('Term / semester','term',e.term||'Term 1')}${select('Section','section',refs.sections,e.section)}
      </div>
      <details class="ex-scale"><summary>Grading scale</summary>
        <p>The highest minimum percentage reached determines the grade. Include a band starting at zero.</p>
        <div id="gradeBands"></div>${button('Add grade','addGrade')}</details>
      <div class="line"><h3>Papers</h3>${button('Add paper','addPaper')}</div>
      <p>Weights are relative. A student must pass every non-exempt paper.</p>
      <div id="exRows"></div>
      <div class="line"><button class="pill primary">Save draft</button>${exam?button('Release schedule','release'):''}</div>
    </form>`;
    const form=$('exSetup'),section=form.elements.section;
    function band(g={}) {
      const row=document.createElement('div');
      row.className='fields';
      row.innerHTML=fields('Minimum %','minimum',g.min,'number','min="0" max="100" step="0.01"')+
        fields('Grade','grade',g.grade,'text','maxlength="12"')+'<button type="button" class="pill">Remove</button>';
      row.querySelector('button').onclick=()=>{row.remove();dirty=true;};
      $('gradeBands').append(row);
    }
    scale.forEach(band);
    $('addGrade').onclick=()=>{band();dirty=true;};
    form.addEventListener('invalid',ev=>{
      if (ev.target.closest('.ex-scale')) form.querySelector('.ex-scale').open=true;
    },true);
    function add(p={}) {
      const row=document.createElement('section');
      row.className='paper';
      const numeric=(label,key,value)=>fields(label,key,p[key]??value,'number','min="0" step="any" max="10000"');
      row.innerHTML=`<div class="fields">${select('Subject','subject',[])}${fields('Component','component',p.component||'Theory')}
        ${select('Evaluator','teacher',[])}${fields('Room','room',p.room)}
        ${fields('Date','date',p.date,'date')}${fields('Start','start',p.start||'09:00','time')}${fields('End','end',p.end||'10:00','time')}
        ${numeric('Maximum','max',100)}${numeric('Pass mark','pass',35)}${numeric('Weight','weight',100)}
        <button type="button" class="pill">Remove</button></div>`;
      const [subject,teacher]=row.querySelectorAll('select');
      const teachers=id=>{
        const mapped=refs.assignments.filter(x=>x.section===section.value&&x.subject===subject.value);
        teacher.innerHTML=options(refs.teachers.filter(t=>!mapped.length||mapped.some(x=>x.teacher===t.id)),id);
      };
      row.refresh=()=>{
        const course=refs.sections.find(x=>x.id===section.value)?.course;
        const mapped=refs.subjects.filter(x=>x.course===course);
        const items=mapped.length?mapped:refs.subjects;
        subject.innerHTML=options([...new Map(items.map(x=>[x.id,x])).values()],subject.value||p.subject);
        teachers(teacher.value||p.teacher);
      };
      subject.onchange=()=>teachers(teacher.value);
      row.refresh();
      row.querySelector('button').onclick=()=>{row.remove();dirty=true;};
      $('exRows').append(row);
    }
    section.onchange=()=>[...$('exRows').children].forEach(r=>r.refresh());
    (e.papers||[{}]).forEach(add);
    $('addPaper').onclick=()=>{add();dirty=true;};
    form.onsubmit=ev=>{
      ev.preventDefault();
      run(async()=>{
        const {name,type,term}=Object.fromEntries(new FormData(form));
        const grades=[...$('gradeBands').children].map(row=>({
          min:Number(row.querySelector('[name=minimum]').value),grade:row.querySelector('[name=grade]').value.trim()
        }));
        if (!grades.some(g=>g.min===0)||new Set(grades.map(g=>g.min)).size!==grades.length)
          throw new Error('Use unique grade thresholds and include zero.');
        const papers=[...$('exRows').children].map(r=>Object.fromEntries([...r.querySelectorAll('input,select')].map(f=>[f.name,f.type==='number'?Number(f.value):f.value])));
        if (!papers.length) throw new Error('Add at least one paper.');
        await save('configure',{definition:{name,type,term,scale:grades,section:section.value,papers}});
      });
    };
    if (exam) $('release').onclick=async()=>{
      if (dirty) return message('Save your changes before releasing the schedule.',true);
      if (await confirmAction('Release this schedule and lock the papers and class roster?')) run(()=>save('schedule'));
    };
  }
  const studentLabel=(s,i)=>s.name+' ('+(s.admission||'#'+(i+1))+')';
  function scoreRows(students,p,editable){
      return students.map((s,i)=>{
        const value=p.marks[s.id];
        const name=esc(studentLabel(s,i));
        return `<div class="mark"><strong>${name}</strong>${editable?`
          <select aria-label="Status for ${name}">${options(['Marks','Absent','Exempt'].map(x=>({id:x,name:x})),value)}</select>
          <input type="number" aria-label="Marks for ${name}" min="0" max="${esc(p.max)}" step="any" placeholder="Pending" value="${typeof value==='number'?value:''}">`:
          `<span>${esc(value)}</span><span>${value==='Exempt'?'-':value==='Absent'||value<p.pass?'Below pass':'Pass'}</span>`}</div>`;
      }).join('');
  }
  function scoreValue(row){
    const [kind,input]=row.querySelectorAll('select,input');
    input.disabled=kind.value!=='Marks';
    return input.disabled?kind.value:input.value===''?undefined:Number(input.value);
  }
  if(entry&&window.GGFlows)window.GGFlows.editMarks=(form,r)=>{
    const marks=Object.fromEntries(r.students.map(s=>[s.id,s.value]));
    const scores=document.createElement('div');
    scores.id='scores';
    scores.innerHTML=scoreRows(r.students,{marks,max:r.max},true);
    form.append(scores);
    const read=()=>{
      const values={};
      r.students.forEach((s,i)=>{
        const value=scoreValue(scores.children[i]);
        if(value!==undefined)values[s.id]=value;
        scores.children[i].querySelector('input').required=typeof s.value!=='undefined';
      });
      return values;
    };
    scores.oninput=read;
    read();
    return ()=>{
      const values=read();
      if(!Object.keys(values).length)throw Error('Enter marks or select a status.');
      return {op:r.op,id:r.id,yearId:r.yearId,version:r.version,paper:r.paper,values};
    };
  };
  function marking(additional=0,departed=[]) {
    const ready=!additional&&!departed.length&&exam.papers.every(p=>p.status==='Approved'&&!p.request);
    $('overview').innerHTML=`<div class="fields">${select('Paper','paper',exam.papers.map((p,i)=>({id:i,name:p.subjectName+' / '+p.component+' / '+p.status+(p.request?' / Correction pending':'')})),0)}</div>
      <p>${exam.papers.filter(p=>p.status==='Approved').length} of ${exam.papers.length} papers approved &middot; ${exam.students.length} students</p>
      ${departed.length?'<p>No longer enrolled: '+departed.map((s,i)=>esc(studentLabel(s,i))).join(', ')+'</p>'+
        fields('Reason for roster change','rosterReason','','text','minlength="3" maxlength="400"'):''}
      ${additional||departed.length?button('Update roster (add '+additional+', remove '+departed.length+')','addStudents'):''}
      ${manage&&exam.state==='Scheduled'?(ready?`<details class="ex-scale"><summary>Report card remarks (optional)</summary>
      ${exam.students.map((s,i)=>`<label>${esc(studentLabel(s,i))}<input data-remark="${esc(s.id)}" maxlength="240" value="${esc(exam.remarks?.[s.id])}"></label>`).join('')}</details>
      <label class="tick"><input id="notifyExam" type="checkbox">Notify students and parents</label>
      ${button('Publish results','publishExam',true)}`:'<p>Approve all papers and resolve corrections to publish.</p>'):''}`;
    if ($('addStudents')) $('addStudents').onclick=async()=>{
      if (dirty) return message('Save your changes first.',true);
      const reason=$('overview').querySelector('[name=rosterReason]');
      if (reason&&!reason.reportValidity()) return;
      if (await confirmAction('Reopen all papers for entry and approval? Current students keep their marks. Departed students will remain only in the audit history.'))
        run(()=>save('roster',{reason:reason?.value}));
    };
    if ($('publishExam')) $('publishExam').onclick=async()=>{
      const remarks=Object.fromEntries([...body.querySelectorAll('[data-remark]')].filter(r=>r.value.trim()).map(r=>[r.dataset.remark,r.value.trim()]));
      if (await confirmAction('Publish these results and remarks to students and families?')) run(()=>save('publish',{notify:$('notifyExam').checked,remarks}));
    };
    const picker=$('overview').querySelector('select');
    if (manage&&canExport&&exam.state==='Published') {
      $('overview').insertAdjacentHTML('beforeend','<div class="line">'+
        select('Report card','recipient',exam.students.map((s,i)=>({...s,name:studentLabel(s,i)})))+
        button('Download PDF','downloadStudent')+button('Print card','printStudent')+button('Print section','printSection')+'</div>');
      const student=()=>$('overview').querySelector('[name=recipient]').value;
      $('downloadStudent').onclick=()=>exportCards(false,student());
      $('printStudent').onclick=()=>exportCards(true,student());
      $('printSection').onclick=async()=>{
        if (await confirmAction('Print all '+exam.students.length+' report cards in this section?')) exportCards(true,undefined,true);
      };
    }
    function render() {
      const p=exam.papers[Number(picker.value)],paper=p.index??Number(picker.value);
      const editable=p.status==='Draft'&&(entry||canEnter);
      if(entry)window.GGFlows?.capture('marks_entry',school.value,campus.value,exam.name+' / '+exam.sectionName,
        editable?[{op:'marks',id:exam.id,yearId:year.value,version:exam.version,paper,
          label:p.subjectName+' / '+p.component,max:p.max,students:exam.students.map((s,i)=>({
            id:s.id,name:s.name+' / '+(i+1),value:p.marks[s.id]}))}]:[]);
      const rows=scoreRows(exam.students,p,editable);
      const req=p.request;
      const correction=req?`<p>Correction requested for ${esc(exam.students.find(s=>s.id===req.student)?.name)}:
        ${esc(p.marks[req.student])} to ${esc(req.value)}. ${esc(req.reason)}</p>
        ${manage?fields('Review reason','reason')+'<div class="line">'+button('Reject','reject')+button('Accept correction','accept',true)+'</div>':''}`:
        `<details><summary>Request a correction</summary><div class="fields">
          ${select('Student','student',exam.students.map((s,i)=>({...s,name:studentLabel(s,i)})))}
          ${fields('New mark, Absent or Exempt','replacement')}${fields('Reason','reason')}
          ${button('Request correction','request')}</div></details>`;
      $('papers').innerHTML=`<article class="dash-card"><h3>${esc(p.subjectName)} / ${esc(p.component)}</h3>
        <p>${p.status} &middot; Maximum ${p.max} &middot; Pass ${p.pass} &middot; ${esc(p.teacherName)}</p>
        <div class="line"><strong id="pendingCount" role="status"></strong></div>
        <div class="fields"><label>Find student<input id="markSearch" type="search" placeholder="Name or admission"></label>
        <label>Show<select id="markFilter"><option>All</option><option>Missing</option><option>Below pass</option><option>Absent</option><option>Exempt</option></select></label></div>
        <div id="scores">${rows}</div>
        <div class="line">${editable?button('Save draft','draft')+button('Submit marks','submit',true):
          manage&&p.status==='Submitted'&&!req?button('Approve and lock','approve',true):''}</div>
        ${p.status==='Draft'?'':correction}</article>`;
      const inputs=[...$('scores').children];
      function marks() {
        const values={};
        let below=0,missing=0;
        const filter=$('markFilter').value,query=$('markSearch').value.trim().toLowerCase();
        inputs.forEach((r,i)=>{
          const id=exam.students[i].id;
          const v=editable?scoreValue(r):p.marks[id];
          if (v!==undefined) values[id]=v;
          else missing++;
          const low=v==='Absent'||typeof v==='number'&&v<p.pass;
          if (low) below++;
          const matches=filter==='All'||filter==='Missing'&&v===undefined||filter==='Below pass'&&low||v===filter;
          r.hidden=(!matches||!studentLabel(exam.students[i],i).toLowerCase().includes(query))&&!r.contains(document.activeElement);
        });
        $('pendingCount').textContent=missing+' missing of '+inputs.length+' / '+below+' below pass';
        return values;
      }
      marks();
      $('markSearch').oninput=$('markFilter').onchange=marks;
      if (editable) {
        $('scores').oninput=marks;
        $('scores').onfocusout=()=>setTimeout(()=>{if ($('scores')?.firstElementChild===inputs[0]) marks();},0);
      }
      for (const action of ['draft','submit','approve','request','accept','reject']) {
        const el=$(action);
        if (!el||!$('papers').contains(el)) continue;
        el.onclick=async()=>{
          let values;
          if (editable) {
            values=marks();
            const invalid=$('scores').querySelector('input:invalid');
            if (invalid) {
              $('markSearch').value='';$('markFilter').value='All';marks();
              return invalid.reportValidity();
            }
            if (action==='submit'&&Object.keys(values).length!==inputs.length) {
              $('markSearch').value='';$('markFilter').value='Missing';marks();
              return message('Complete the missing marks or choose Absent or Exempt.',true);
            }
          }
          const read=name=>$('papers').querySelector('[name='+name+']')?.value.trim();
          if (action==='request') {
            const v=read('replacement');
            if (!v||(!['Absent','Exempt'].includes(v)&&!Number.isFinite(Number(v)))) return message('Enter a mark, Absent or Exempt.',true);
            values={[read('student')]:['Absent','Exempt'].includes(v)?v:Number(v)};
          }
          const question={submit:'Submit and lock these marks for review?',approve:'Approve and lock this paper?',
            accept:'Apply this change and withdraw any published results until reapproved?',reject:'Reject this correction?'};
          if (question[action]&&!await confirmAction(question[action])) return;
          run(()=>save(action,{paper,values,reason:['request','accept','reject'].includes(action)?read('reason'):undefined}));
        };
      }
    }
    picker.dataset.current='0';
    picker.renderPaper=render;
    picker.onchange=()=>switchTo(picker,render);
    render();
  }
  function analytics(a) {
    $('overview').innerHTML=`<div class="grade"><strong>${a.average??'-'}%</strong>Weighted class average
      <span>${a.passed} passed / ${a.count} assessed / ${a.exempt} exempt</span></div>
      <div class="results">${a.papers.map(p=>`<div class="day"><h3>${esc(p.name)}</h3>
      <progress max="${p.max}" value="${p.average??0}" aria-label="Mean marks"></progress>
      Average ${p.average??'-'} / ${p.max} &middot; ${p.failed} below pass</div>`).join('')}</div>`;
  }
  function exportCards(print,studentId=shell.getActiveWard()?.studentId,wholeSection=false) {
    run(async()=>{
      const out=await api('export',{id:exam.id,version:exam.version,studentId,wholeSection});
      if (pending) return;
      const render=print?window.printExamCards:window.downloadExamCard;
      render(out,selected(school),selected(campus),selected(year));
    });
  }
  function reportCard(c) {
    $('overview').innerHTML=`<h3>${esc(c.name)}</h3>
      <div class="grade"><strong>${c.percentage===null?'-':c.percentage+'%'}</strong>
      <span>Weighted grade ${esc(c.grade)} / ${c.status}</span><span>Total ${c.total} / ${c.max}</span></div>
      <div class="results">${(c.breakdown||[]).map(s=>`<div class="day"><strong>${esc(s.name)}</strong>
      <span>${s.percentage===null?'-':s.percentage+'%'} / ${esc(s.grade)} / ${esc(s.status)}</span></div>`).join('')}</div>
      ${c.remark?'<p class="history">Remarks: '+esc(c.remark)+'</p>':''}
      ${c.rows.map(r=>`<div class="mark"><strong>${esc(r.subject)} / ${esc(r.component)}</strong>
      <span>${esc(r.value)} / ${r.max}</span><span>${esc(r.grade)} / ${r.status}</span></div>`).join('')}
      <div class="line">${canExport?button('Download PDF','downloadCard',true)+button('Print card','printCard'):''}</div>`;
    if (canExport) {
      $('downloadCard').onclick=()=>exportCards(false);
      $('printCard').onclick=()=>exportCards(true);
    }
  }
  async function switchTo(field,fn) {
    if (dirty&&!await confirmAction('Discard unsaved changes?')) {
      if (field) field.value=field.dataset.current;
      return;
    }
    if (field) field.dataset.current=field.value;
    dirty=false;
    run(fn);
  }
  body.addEventListener('input',event=>{
    if (event.target.closest('#exSetup,#scores,[data-remark],#papers details,[name=reason]')) dirty=true;
  });
  window.addEventListener('beforeunload',ev=>{if (dirty) {ev.preventDefault();ev.returnValue='';}});
  school.onchange=()=>switchTo(school,loadOptions);
  campus.onchange=()=>switchTo(campus,list);
  year.onchange=()=>switchTo(year,list);
  choice.onchange=()=>switchTo(choice,detail);
  $('reloadExam').onclick=()=>switchTo(null,()=>campus.value&&year.value?list(choice.value):start());
  if (manage) $('newExam').onclick=()=>switchTo(null,()=>{
    if (!refs||!campus.value||!year.value) return message('Load a campus and academic year first.',true);
    exam=null;choice.value='';choice.dataset.current='';setup();
  });
  async function start() {
    const data=await api('schools');
    fill(school,data.schools,shell.getActiveProfile()?.tenantId);
    if (!school.value) throw new Error('No accessible school.');
    await loadOptions();
  }
  await shell.boot();
  if(shell.savedScreen?.()){
    const saved=shell.familyView();
    if(!saved)return;
    $('reloadExam').hidden=true;
    status.textContent=new Date(saved.syncedAt).toLocaleString();
    const rows=saved.rows.filter(row=>!row.paper);
    body.innerHTML='<article class="dash-card"><h3>'+esc(saved.title)+'</h3><div id="overview">'+
      rows.map(row=>'<div class="mark"><strong>'+esc(row.title)+'</strong><span>'+esc(row.body)+'</span></div>').join('')+
      '</div></article><div id="papers"></div>';
    const papers=saved.rows.filter(row=>row.paper).map(row=>row.paper);
    if(papers.length)schedule(papers);
    return;
  }
  window.addEventListener('gg:ward-changed',()=>{
    if (mode!=='view') return;
    body.replaceChildren();fill(choice,[]);
    if (root.inert) pending=true;else run(loadOptions);
  });
  await run(start);
})();

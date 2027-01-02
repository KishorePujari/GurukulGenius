(async function () {
  'use strict';
  const shell=window.GGShell;
  const {schedule:key,title}=document.body.dataset;
  const calendar=key==='academic_calendar', dates=key==='manage_academic_calendar';
  const builder=key==='manage_timetable',cover=key==='teacher_substitutions',manage=dates||builder||cover;
  const target=manage?new URLSearchParams(location.search):new URLSearchParams();
  const targetSchool=target.get('institutionId'),targetCampus=target.get('campusId');
  const names=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
  const dateOf=iso=>new Date(iso+'T12:00:00Z');
  const shift=(iso,n)=>new Date(dateOf(iso).getTime()+86400000*n).toISOString().slice(0,10);
  const weekday=d=>dateOf(d).getUTCDay();
  const pretty=d=>dateOf(d).toLocaleDateString('en-IN',{timeZone:'UTC',day:'numeric',month:'short'});
  const input=(label,name,type='text',extra='')=>'<label>'+label+'<input required type="'+type+'" name="'+name+'" '+extra+'></label>';
  const select=(label,name)=>'<label>'+label+'<select required name="'+name+'"></select></label>';
  const timeFields=input('Start','start','time')+input('End','end','time');
  const range=input('From','from','date')+input('Through','to','date');
  const form=(id,heading,fields,button)=>'<form id="'+id+'"><h3>'+heading+'</h3><div class="fields">'+fields+
    '<button class="pill primary">'+button+'</button></div></form>';
  const editor=dates?
    '<details><summary>Copy or import dates</summary><div class="fields"><label>Source campus<select id="sourceCampus"></select></label><label>Source year<select id="sourceYear"></select></label>'+
    '<button class="pill" id="copyDates">Preview from draft</button><label>Calendar file<input type="file" accept=".json" id="dateFile"></label><button class="pill" id="importDates">Preview file</button><button class="pill" id="exportDates">Export dates</button></div>'+
    '<p>Only dates are copied. Weekly schedules stay unchanged. Check shifted dates before publishing.</p><div id="datePreview" aria-live="polite"></div></details>'+
    '<h3>Weekly working days</h3><div class="line" id="workdays"></div>'+
    '<details><summary>Alternate Saturdays</summary><label>First working Saturday<input id="firstSaturday" type="date"></label>'+
    '<button id="alternate" class="pill">Add every second Saturday</button><p>Uses the Saturday timetable. Existing holidays and overrides take priority.</p></details>'+
    '<p id="yearImpact" role="status"></p><p>Holidays and vacations close classes and attendance. Events do not change the school day. Use Working for make-up classes.</p>'+
    form('events','Calendar entry',select('Type','kind')+input('Title','title','text','maxlength="80"')+range+
      input('Closing time','cutoff','time')+'<label>Applies to<select id="eventScope"><option value="all">Entire campus</option><option value="selected">Selected classes or sections</option></select></label>'+
      '<fieldset hidden id="eventSections"></fieldset><label hidden>Timetable to follow<select name="pattern"></select></label>','Add dates')+
    '<button class="pill" id="cancelEvent" hidden type="button">Cancel edit</button>':
    builder?form('slots','Weekly periods',select('Type','kind')+select('Day','day')+timeFields+
      input('Period','period','number','min="1" max="20" value="1"')+select('Section','section')+
      select('Subject','subject')+select('Teacher','teacher')+input('Room or lab','room','text','maxlength="80"')+
      input('Label','title','text','maxlength="80"'),'Add period'):
    form('recommend','Find cover for approved leave and unavailable hours',range,'Find cover')+
    '<div id="coverPreview" aria-live="polite"></div>'+
    form('cover','Assign a substitute',input('Date','date','date')+select('Lesson','slot')+select('Substitute','teacher'),'Assign cover')+
    '<details><summary>Record teacher unavailability</summary>'+
    form('unavailable','Unavailable hours',select('Teacher','teacher')+range+timeFields,'Add unavailable time')+'</details>';
  shell.mountPage({title,activeNav:key,contentHtml:`
    <section class="schedule">
      <article class="dash-card">
        <div class="line"><h2>${title}</h2><strong class="badge" id="revision"></strong></div>
        <div class="fields">
          <label hidden>Institution<select id="ttSchool"></select></label>
          <label hidden>Campus<select id="ttCampus"></select></label>
          <label hidden>Academic year<select id="ttYear"></select></label>
        </div>
        <div class="line"><span id="ttScope"></span><button class="pill" id="ttRefresh">Refresh</button></div>
        ${manage?'<div class="line" id="scheduleLinks"><a href="./manage_academic_calendar.html">Working days</a><a href="./manage_timetable.html">Weekly periods</a><a href="./teacher_substitutions.html">Substitutions</a></div>':''}
        <div class="status" id="ttStatus" role="status"></div>
      </article>
      <div id="ttContent" hidden>
        ${manage?`<article class="dash-card">
          ${builder?`<details id="workload"><summary>Teacher workload</summary>
            <p>Weekly lessons at this campus. Check the busiest day against teaching limits before publishing.</p>
            <label>Teacher<select id="workTeacher"></select></label>
            <div id="workAssign" hidden>
              <label>Class and section<select id="workSection"></select></label>
              <button type="button" class="pill" id="workEdit">Assign staff</button>
            </div>
            <label class="tick"><input type="checkbox" id="workExceptions">Needs attention only</label>
            <div id="workRows"></div>
          </details><details><summary>Campus working hours</summary>
            <p>All classes, breaks and assemblies must fit. Leave both blank to use the period times.</p>
            <div class="fields"><label>Open<input id="campusOpen" type="time"></label>
            <label>Close<input id="campusClose" type="time"></label></div>
          </details><details id="generator">
            <summary>Generate weekly timetable</summary>
            <p>Existing lessons stay in place and count toward weekly targets. Add breaks and assemblies first.</p>
            <form id="generateForm">
              <div class="fields">
                <label>Rooms, separated by commas<input required id="roomPool" placeholder="101, 102, Lab"></label>
                <label>Daily limit per teacher<input required id="dayLimit" type="number" min="1" max="20"></label>
                <label>Weekly limit per teacher<input required id="weekLimit" type="number" min="1" max="140"></label>
              </div>
              <div class="line"><h3>Period times</h3><button type="button" class="pill" id="addWindow">Add period</button></div>
              <div id="bellTimes"></div>
              <h3>Weekly targets</h3>
              <p>Use 0 to skip a subject. Only assigned teachers are considered.</p>
              <div class="line"><input type="number" id="allCount" min="0" max="140" value="3" aria-label="Periods per subject">
                <button type="button" id="setAll" class="pill">Apply to all subjects</button></div>
              <div id="targetList"></div>
              <label>Generation mode<select id="regenerate"><option value="">Fill gaps and keep existing lessons</option></select></label>
              <p id="readiness" role="status"></p>
              <div class="line"><button class="pill primary">Preview timetable</button>
              <button class="pill" id="keepSettings">Use settings without generating</button></div>
            </form>
            <div id="proposal" aria-live="polite"></div>
          </details>`:''}
          ${editor}
          <div class="status error" id="conflicts"></div>
          <div class="line"><span id="draftState"></span><button class="pill" id="savePlan">Save draft</button>
          <button class="pill" id="discardPlan" hidden>Discard local edits</button>
          <button class="pill primary" id="reviewPlan">Review &amp; publish</button></div>
          <dialog id="discardDialog" aria-label="Discard local edits">
            <p>Discard your unsaved edits and reload the latest draft?</p>
            <form method="dialog" class="line"><button class="pill" value="cancel" autofocus>Cancel</button>
            <button class="pill" value="discard">Discard edits</button></form>
          </dialog>
          <details><summary>Compare with published week</summary><div id="weekChanges"></div></details>
          <div id="draftEntries"></div>
        </article>
        <article class="dash-card"><details><summary>Publication history</summary><div id="versions"></div></details></article>
        <dialog id="publishDialog" aria-labelledby="publishTitle">
          <h3 id="publishTitle">Publish campus schedule?</h3><p id="publishSummary"></p>
          <p>This replaces the published calendar, weekly periods and substitutions for this academic year.</p>
          <p>Changed substitutions automatically notify affected teachers according to their preferences.</p>
          <label class="tick"><input type="checkbox" id="notifyPlan">Notify campus teachers and families</label>
          <form method="dialog" class="line"><button class="pill" value="cancel" autofocus>Cancel</button>
          <button class="pill primary" value="publish">Publish</button></form>
        </dialog>`:`
        <article class="dash-card">
          <div class="line"><h3 id="ttRange"></h3>
            <button class="pill" id="previous">Prev</button><button class="pill" id="today">Today</button><button class="pill" id="next">Next</button>
          </div>
          <div class="fields" id="ttFilters" hidden>
            <label>Section<select id="ttSection"></select></label>
            <label>Teacher<select id="ttTeacher"></select></label>
          </div>
          <div id="ttAgenda"></div>
        </article>`}
      </div>
    </section>`});
  const el=id=>document.getElementById(id);
  const school=el('ttSchool'),campus=el('ttCampus'),year=el('ttYear'),status=el('ttStatus');
  const node=(tag,text,cls)=>{
    const n=document.createElement(tag);
    if (text!==undefined) n.textContent=text;
    if (cls) n.className=cls;
    return n;
  };
  const link=(title,path)=>{const a=node('a',title);a.href=path;return a;};
  const fill=(field,items,value)=>{
    field.replaceChildren(...items.map(i=>new Option(i.name,i.id)));
    if (items.some(i=>String(i.id)===String(value))) field.value=value;
  };
  const options=(field,items,value)=>{
    fill(field,items,value);
    field.parentElement.hidden=items.length<=1;
  };
  let data,plan,refs,term,years=[],anchor=today,dirty=false,busy=false,wardPending=false;
  const label=(type,id)=>refs[type].find(x=>x.id===id)?.name||'Unavailable';
  const context=()=>({manage,institutionId:school.value,campusId:campus.value,yearId:year.value,
    studentId:shell.getActiveWard()?.studentId||undefined});
  const first=()=>calendar?anchor.slice(0,7)+'-01':shift(anchor,-((weekday(anchor)+6)%7));
  const message=(text,error=false)=>{
    status.textContent=text;
    status.classList.toggle('error',error);
    if (error) status.scrollIntoView({block:'nearest'});
  };
  async function api(action,body) {
    const p=shell.getActiveProfile();
    if(action==='read' && key==='timetable' && window.GGSync?.nativeRecords && p?.tenantId===body.institutionId &&
      (!p.campusId || p.campusId===body.campusId) && (p.roleCode==='TEACHER' ||
        (['PARENT','STUDENT'].includes(p.roleCode) && body.studentId))){
      return window.GGSync.incremental('week',JSON.stringify(body),'days',
        header=>request(action,body,header),(_,out)=>!out.filters);
    }
    return request(action,body);
  }
  async function request(action,body,header) {
    if (calendar && !navigator.onLine) throw Object.assign(new Error('No connection. Open this calendar online first.'),{offline:true});
    const response=await fetch(shell.api('/timetable/'+action),{
      method:'POST',headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json',
        ...(header?{'X-GG-Rows':header}:{})},
      body:JSON.stringify(body)
    }).catch(()=>{throw Object.assign(new Error('Cannot reach the school server.'),{offline:true});});
    const result=await response.json();
    if (!response.ok || !result.ok) {
      if(key==='timetable' && window.GGSync?.nativeRecords && [401,403].includes(response.status)){
        localStorage.setItem('gg_read_epoch',crypto.randomUUID());
        window.dispatchEvent(new Event('gg:reads-revoked'));
      }
      if (calendar) await window.GGSync.clear();
      throw new Error(result.error||'Unable to load the schedule.');
    }
    return result;
  }
  let refreshPending=false;
  async function run(fn) {
    if (busy) return;
    busy=true;
    const root=el('ttContent');
    root.inert=true;
    for (const control of [school,campus,year,el('ttRefresh')]) control.disabled=true;
    message('Loading schedule...');
    try { await fn(); }
    catch(error) { message(error.message,true); }
    finally {
      root.inert=busy=false;
      for (const control of [school,campus,year,el('ttRefresh')]) control.disabled=dirty;
      if(targetSchool)school.disabled=true;
      if(targetCampus)campus.disabled=true;
      if (wardPending) {
        wardPending=false;
        refreshPending=false;
        await run(getOptions);
      } else if(refreshPending){
        refreshPending=false;
        await run(read);
      }
    }
  }
  const eventLabel=e=>[e.category,e.title,e.cutoff&&'Closes at '+e.cutoff,
    e.sections&&(manage?e.sections.map(id=>label('sections',id)).join(', '):'Selected classes')].filter(Boolean).join(' | ')+(e.pattern==null?'':' | '+names[e.pattern]+' timetable');
  const countLabel=(n,label)=>n+' '+label+(n===1?'':'s');
  function dayRule(schedule,date,section){
    const family=!manage&&['PARENT','STUDENT'].includes(shell.getActiveProfile()?.roleCode);
    const matches=schedule.events.filter(e=>e.kind!=='Event'&&e.from<=date&&date<=e.to&&
      (!e.sections||family||e.sections.includes(section)));
    const exception=matches.find(e=>e.category==='Emergency')||matches.find(e=>e.sections)||matches[0];
    return {working:exception?exception.kind==='Working':(schedule.workingDays||schedule.days).includes(weekday(date)),
      pattern:exception?.pattern??weekday(date),cutoff:exception?.cutoff};
  }
  function impact(){
    let open=0,closed=0,lessons=0;
    const slots=plan.slots.filter(s=>s.kind==='Lesson');
    for(let date=term.start;date<=term.end;date=shift(date,1)){
      const active={...plan,events:plan.events.filter(e=>e.from<=date&&date<=e.to)};
      const rule=dayRule(active,date);
      if(rule.working)open++;else closed++;
      const rules=new Map();
      for(const slot of slots){
        if(!rules.has(slot.section))rules.set(slot.section,dayRule(active,date,slot.section));
        const r=rules.get(slot.section);
        if(r.working&&r.pattern===slot.day&&(!r.cutoff||slot.end<=r.cutoff))lessons++;
      }
    }
    return [countLabel(open,'working day'),countLabel(closed,'closed day'),countLabel(lessons,'lesson')+' across campus'].join(' | ');
  }
  function renderMonth() {
    const start=first(),next=dateOf(start);
    next.setUTCMonth(next.getUTCMonth()+1);
    const end=next.toISOString().slice(0,10);
    el('ttRange').textContent=dateOf(start).toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'});
    const grid=node('div',undefined,'month');
    for (const name of [...names.slice(1),names[0]]) grid.append(node('strong',name.slice(0,3)));
    for (let n=0;n<(weekday(start)+6)%7;n++) grid.append(node('span'));
    const events=data.events.filter(e=>e.from<end&&e.to>=start).sort((a,b)=>a.from.localeCompare(b.from));
    let workingCount=0,closedCount=0;
    for (let date=start;date<end;date=shift(date,1)) {
      const cell=node('div',undefined,'cell');
      cell.append(node('strong',String(Number(date.slice(-2)))));
      if (date===today) cell.classList.add('today');
      if (date>=term.start&&date<=term.end) {
        const entries=events.filter(e=>e.from<=date&&e.to>=date);
        const work=dayRule(data,date).working;
        if(work)workingCount++;else closedCount++;
        if (!work) cell.classList.add('closed');
        if (entries.length) cell.classList.add('event');
        entries.forEach(e=>cell.append(node('small',eventLabel(e))));
        cell.setAttribute('aria-label',date+(work?' working':' closed')+' '+entries.map(e=>e.title).join(', '));
      }
      grid.append(cell);
    }
    const area=el('ttAgenda');
    area.replaceChildren(node('p',[countLabel(workingCount,'working day'),countLabel(closedCount,'closed day'),
      countLabel(events.length,'calendar event')].join(' | ')),grid,node('p','Striped dates are non-working days. Events for this month:'));
    for (const event of events) area.append(node('p',pretty(event.from)+(event.to!==event.from?' to '+pretty(event.to):'')+' | '+event.kind+': '+eventLabel(event),'entry'));
    if (!events.length) area.append(node('p','No calendar exceptions this month.'));
  }
  function dayPicker(area){
    if(key!=='timetable')return;
    const cards=Array.from(area.children);
    if(!cards.length)return;
    const bar=node('div',undefined,'week-picker');
    const all=node('button','Week','pill');
    all.type='button';
    const controls=[all];
    function show(index){
      cards.forEach((card,i)=>card.hidden=index>=0&&i!==index);
      controls.forEach((control,i)=>control.setAttribute('aria-pressed',String(i===index+1)));
    }
    all.onclick=()=>show(-1);
    bar.append(all);
    cards.forEach((card,i)=>{
      const title=card.querySelector('h3').textContent;
      const b=node('button',title.slice(0,3)+' '+title.split('|').pop().trim().split(' ')[0],'pill');
      b.type='button';
      b.setAttribute('aria-label',title);
      b.onclick=()=>show(i);
      controls.push(b);
      bar.append(b);
    });
    area.prepend(bar);
    const active=window.matchMedia('(max-width: 760px)').matches?cards.findIndex(c=>c.classList.contains('today')):-1;
    show(active);
    if(active>=0)bar.scrollLeft=Math.max(0,controls[active+1].offsetLeft-bar.clientWidth/2);
  }
  function renderWeek() {
    const area=el('ttAgenda');
    area.className='agenda';
    area.replaceChildren();
    el('ttRange').textContent=pretty(first())+' to '+pretty(shift(first(),6))+' '+shift(first(),6).slice(0,4);
    if(key==='timetable')window.GGFlows?.capture('timetable',school.value,campus.value,el('ttRange').textContent,
      data.days.map(d=>({label:d.date,periods:d.slots.filter(s=>s.kind!=='Lesson' ||
        ((!el('ttSection').value||el('ttSection').value===s.section)&&(!el('ttTeacher').value||el('ttTeacher').value===s.teacherId)))
        .map(s=>s.start+' - '+s.end+' / '+(s.kind==='Lesson'?s.subject+' / '+s.sectionName+' / '+s.room+
          (s.unavailable?' / Cover needed':''):s.title))})));
    for (const day of data.days) {
      const card=node('section',undefined,'day'+(day.date===today?' today':''));
      card.append(node('h3',names[weekday(day.date)]+' | '+pretty(day.date)));
      data.events.filter(e=>e.from<=day.date&&e.to>=day.date).forEach(e=>card.append(node('p',eventLabel(e),'badge')));
      const section=el('ttSection').value,teacher=el('ttTeacher').value;
      const slots=day.slots.filter(s=>s.kind!=='Lesson' ||
        ((!section||section===s.section) && (!teacher||teacher===s.teacherId)));
      if (!slots.length) card.append(node('p',!day.inYear?'Outside academic year':day.working?'No scheduled periods':'Non-working day'));
      for (const slot of slots) {
        const period=node('div',undefined,'period');
        period.append(node('time',slot.start+' - '+slot.end));
        if (slot.kind==='Lesson') {
          period.append(node('strong','P'+slot.period+' | '+slot.subject),node('span',slot.sectionName+' | '+slot.room),
            node('small',slot.teacher+(slot.substitute?' (substitute)':'')+(slot.unavailable?' | Cover needed':'')));
          if (data.canMark && !slot.unavailable) {
            const params=new URLSearchParams({institutionId:school.value,section:slot.section,date:day.date,period:slot.period});
            period.append(link('Take attendance','./attendance_take.html?'+params));
          }
        } else period.append(node('strong',slot.title));
        card.append(period);
      }
      for (const task of data.homework.filter(t=>t.date===day.date)) {
        card.append(link((task.undated?'Homework posted: ':'Homework due: ')+task.title,'./homework_detail.html?id='+encodeURIComponent(task.id)+'&from=parent'));
      }
      area.append(card);
    }
    dayPicker(area);
  }
  const describe=s=>names[s.day]+' '+s.start+' - '+s.end+' | '+(s.kind==='Lesson'?
    'P'+s.period+' | '+label('sections',s.section)+' | '+label('subjects',s.subject)+' | '+label('teachers',s.teacher)+' | '+s.room:s.title);
  function coverOptions() {
    const f=el('cover').elements;
    const date=f.date.value;
    const rule=date&&dayRule(plan,date);
    const lessons=plan.slots.filter(s=>rule?.working&&s.kind==='Lesson'&&s.day===rule.pattern).sort((a,b)=>a.start.localeCompare(b.start));
    fill(f.slot,lessons.map(s=>({id:s.id,name:describe(s)})),f.slot.value);
    fill(f.teacher,refs.teachers.filter(t=>t.id!==lessons.find(s=>s.id===f.slot.value)?.teacher),f.teacher.value);
    if (!lessons.length) f.slot.add(new Option('No lessons on this day',''));
  }
  function renderCover(){
    const preview=el('coverPreview'),form=el('recommend'),f=form.elements;
    preview.replaceChildren();
    const resetEnd=()=>{
      const end=shift(f.from.value,6);
      f.to.value=end>term.end?term.end:end;
    };
    resetEnd();
    f.from.onchange=()=>{if(f.from.value)resetEnd();};
    form.oninput=()=>preview.replaceChildren();
    form.onsubmit=e=>{
      e.preventDefault();
      preview.replaceChildren();
      run(async()=>{
        const out=await api('recommend',{...context(),plan,version:data.version,from:f.from.value,to:f.to.value});
        message('');
        preview.append(node('h3',out.changes.length+' proposed | '+out.gaps.length+' unresolved'),
          node('p','Limits: '+out.limits.daily+' periods daily, '+out.limits.weekly+' weekly. Existing cover is kept when available.'));
        const slots=new Map(plan.slots.map(x=>[x.id,x]));
        const title=x=>{
          const s=slots.get(x.slot);
          return x.date+' | '+s.start+' | P'+s.period+' | '+label('sections',s.section)+' / '+label('subjects',s.subject);
        };
        for(const x of out.gaps)preview.append(node('p',title(x)+': '+x.reason,'status error'));
        for(const x of out.changes){
          const row=node('div',undefined,'entry');
          row.append(node('strong',title(x)),node('p',label('teachers',x.previous)+' to '+
            label('teachers',x.teacher??slots.get(x.slot).teacher)),node('p',x.reason+' | After assignment: '+x.daily+' today, '+x.weekly+' this week'));
          preview.append(row);
        }
        if(!out.changes.length)return;
        const apply=node('button','Apply recommendations to draft','pill primary');
        apply.onclick=()=>{
          const updates=new Set(out.changes.map(x=>x.date+x.slot));
          plan.cover=plan.cover.filter(x=>!updates.has(x.date+x.slot));
          for(const {date,slot,teacher} of out.changes)if(teacher)plan.cover.push({date,slot,teacher});
          changed();
          el('conflicts').textContent=out.gaps.map(x=>title(x)+': '+x.reason).join(' ');
          message('Applied locally. Teachers are notified only when changes are published.');
        };
        preview.append(apply);
      });
    };
  }
  function lessonOptions() {
    const f=el('slots').elements;
    const lesson=f.kind.value==='Lesson';
    for (const k of ['period','section','teacher','subject','room','title']) {
      f[k].disabled=f[k].parentElement.hidden=k==='title'?lesson:!lesson;
    }
    const section=refs.sections.find(s=>s.id===f.section.value);
    const mapped=refs.subjects.filter(s=>s.course===section?.course);
    fill(f.subject,[...new Map((mapped.length?mapped:refs.subjects).map(s=>[s.id,s])).values()],f.subject.value);
    const assigned=refs.assignments.filter(a=>a.section===section?.id&&a.subject===f.subject.value);
    fill(f.teacher,refs.teachers.filter(t=>!assigned.length||assigned.some(a=>a.teacher===t.id)),f.teacher.value);
  }
  let appliedSettings;
  function renderGenerator(){
    appliedSettings=undefined;
    const settings=data.settings;
    const form=el('generateForm'),review=el('proposal'),times=el('bellTimes'),list=el('targetList');
    const clear=()=>review.replaceChildren();
    clear();
    el('roomPool').value=settings?.rooms.join(', ')??[...new Set(plan.slots.filter(x=>x.kind==='Lesson').map(x=>x.room))].join(', ');
    el('dayLimit').value=settings?.daily??6;
    el('weekLimit').value=settings?.weekly??25;
    times.replaceChildren();
    const addWindow=(start,end)=>{
      clear();
      const row=node('div',undefined,'fields');
      row.innerHTML=timeFields+'<button type="button" class="pill">Remove last</button>';
      row.querySelector('[name=start]').value=start;
      row.querySelector('[name=end]').value=end;
      const update=()=>{
        [...times.children].forEach((r,i)=>{
          r.firstChild.firstChild.textContent='Period '+(i+1)+' start';
          r.lastChild.hidden=i!==times.children.length-1||i===0;
        });
        el('addWindow').disabled=times.children.length>=20;
      };
      row.lastChild.onclick=()=>{clear();row.remove();update();};
      times.append(row);
      update();
    };
    for(const p of settings?.periods??[{start:'09:00',end:'09:45'},{start:'09:45',end:'10:30'},
      {start:'10:45',end:'11:30'},{start:'11:30',end:'12:15'}])addWindow(p.start,p.end);
    el('addWindow').onclick=()=>addWindow(times.lastChild.querySelector('[name=end]').value,'');
    list.replaceChildren();
    const targets=[];
    const saved=new Map(settings?.targets.map(t=>[t.section+t.subject,t]));
    const skipped=new Set(settings?.skipped?.map(t=>t.section+t.subject));
    const bellEditors=new Map();
    const mode=el('regenerate');
    mode.length=1;
    for(const section of refs.sections){
      mode.add(new Option('Regenerate unlocked lessons: '+section.name,section.id));
      const group=node('details'),fields=node('div',undefined,'fields');
      group.append(node('summary',section.name),fields);
      const shift=node('div',undefined,'fields');
      shift.innerHTML='<label>Shift start (optional)<input type="time"></label><label>Shift end<input type="time"></label>';
      const [start,end]=shift.querySelectorAll('input');
      const savedShift=settings?.targets.find(t=>t.section===section.id)?.shift;
      start.value=savedShift?.start||'';end.value=savedShift?.end||'';
      const override=node('label','Custom bell times (optional)'),bells=node('input');
      bells.placeholder='08:30-09:00, 09:05-09:35';
      bells.value=(settings?.custom?.[section.id]||[]).map(p=>p.start+'-'+p.end).join(', ');
      override.append(bells);
      shift.append(override);
      bellEditors.set(section.id,bells);
      group.insertBefore(shift,fields);
      for(const subject of refs.subjects.filter(x=>x.course===section.course)){
        const label=node('label',subject.name),field=node('input');
        field.type='number';field.min=0;field.max=140;field.required=true;
        const initial=saved.get(section.id+subject.id)??subject.target??{};
        field.value=skipped.has(section.id+subject.id)?0:initial.count??(settings?0:3);
        const limits=shell.periodTarget(initial);
        field.oninvalid=()=>{group.open=true;};
        const cell=node('div');
        label.append(field);cell.append(label,limits.box);fields.append(cell);
        targets.push({section:section.id,subject:subject.id,field,read(){
          if((start.value||end.value)&&(!start.value||start.value>=end.value))throw Error('Check the shift times for '+section.name);
          return {section:section.id,subject:subject.id,...limits.read(Number(field.value)),
            shift:start.value?{start:start.value,end:end.value}:undefined};
        }});
      }
      if(fields.children.length)list.append(group);
    }
    if(!targets.length)list.append(node('p','Map subjects to active courses before generating.'));
    const assigned=new Set(refs.assignments.map(x=>x.section+x.subject));
    const ready=()=>{
      const active=targets.filter(t=>Number(t.field.value));
      el('readiness').textContent=refs.sections.length+' sections | '+refs.teachers.length+' teachers | '+
        active.reduce((n,t)=>n+Number(t.field.value),0)+' weekly periods | '+
        active.filter(t=>!assigned.has(t.section+t.subject)).length+' targets without an assignment';
    };
    form.oninput=form.onchange=()=>{clear();ready();};
    ready();
    el('setAll').onclick=()=>{
      const value=el('allCount');
      if(!value.value||!value.reportValidity())return;
      clear();
      targets.forEach(t=>t.field.value=value.value);
      ready();
    };
    form.onsubmit=e=>{
      e.preventDefault();
      clear();
      let requirements;
      try{requirements=targets.filter(t=>Number(t.field.value)).map(t=>t.read());}
      catch(error){return message(error.message,true);}
      const custom={};
      for(const [id,field] of bellEditors)if(field.value.trim()){
        const periods=field.value.split(',').map(pair=>pair.trim().split(/\s*-\s*/));
        if(periods.some(p=>p.length!==2||p.some(x=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(x))))
          return message('Check bell times for '+label('sections',id)+'. Use 08:30-09:00, 09:05-09:35.',true);
        custom[id]=periods.map(([start,end])=>({start,end}));
      }
      const settings={
        custom,skipped:targets.filter(t=>!Number(t.field.value)).map(({section,subject})=>({section,subject})),
        rooms:el('roomPool').value.split(',').map(r=>r.trim()).filter(Boolean),
        daily:Number(el('dayLimit').value),weekly:Number(el('weekLimit').value),
        periods:[...times.children].map(row=>({start:row.querySelector('[name=start]').value,end:row.querySelector('[name=end]').value})),
        targets:requirements
      };
      if(!settings.targets.length)return message('Set at least one weekly target.',true);
      if(e.submitter===el('keepSettings')){
        appliedSettings=settings;
        changed();
        return message('Settings applied locally. Save the draft to keep them.');
      }
      run(async()=>{
        const selected=mode.value;
        const included=selected?requirements.filter(t=>t.section===selected):requirements;
        if(!included.length)throw Error('Set at least one target for the selected section.');
        const covered=new Set(plan.cover.map(c=>c.slot));
        const slots=selected?plan.slots.filter(l=>l.kind!=='Lesson'||l.section!==selected||l.locked||covered.has(l.id)):plan.slots;
        const out=await api('generate',{...context(),version:data.version,plan:{...plan,slots},settings:{...settings,targets:included}});
        message('');
        const missing=out.unplaced.reduce((n,t)=>n+t.remaining,0);
        const total=included.reduce((n,t)=>n+t.count,0);
        review.append(node('p',(total-missing)+' of '+total+' required periods covered | '+settings.rooms.length+' rooms | '+out.issues.length+' conflicts'));
        review.append(node('h3',out.additions.length+' proposed | '+missing+' unplaced'));
        if(selected)review.append(node('p',(plan.slots.length-slots.length)+' unlocked lessons will be replaced. Locked lessons and dated cover stay in place.'));
        for(const t of out.unplaced)review.append(node('p',label('sections',t.section)+' / '+label('subjects',t.subject)+
          ': '+t.remaining+' unplaced. '+t.reason+'.','status error'));
        for(const issue of out.issues)review.append(node('p',issue,'status error'));
        const loads=node('details'),lessons=node('details');
        loads.append(node('summary','Teacher workload at this campus'));
        for(const t of out.loads)loads.append(node('p',label('teachers',t.teacher)+' | '+t.weekly+' weekly, '+t.peak+' busiest day',
          t.weekly>settings.weekly||t.peak>settings.daily?'status error':'entry'));
        lessons.append(node('summary','Proposed lessons'));
        for(const s of out.additions)lessons.append(node('p',describe(s),'entry'));
        const apply=node('button',missing?'Apply partial draft':'Apply to draft','pill primary');
        apply.onclick=()=>{
          appliedSettings=settings;
          plan.slots=[...slots,...out.additions];
          changed();
          el('conflicts').textContent=out.issues.join(' ');
          message('Applied locally. Save the draft to keep these lessons and settings.');
        };
        review.append(loads,lessons,apply);
        review.scrollIntoView({block:'nearest'});
      });
    };
  }
  function clashes(a,b){
    return a.kind!=='Event'&&b.kind!=='Event'&&a.from<=b.to&&b.from<=a.to&&
      (a.category==='Emergency')===(b.category==='Emergency')&&
      (!a.sections&&!b.sections||a.sections?.some(id=>b.sections?.includes(id)));
  }
  function setupCopy(){
    const source=el('sourceCampus'),period=el('sourceYear'),file=el('dateFile'),preview=el('datePreview');
    fill(source,Array.from(campus.options,o=>({id:o.value,name:o.text})),campus.value);
    fill(period,years,year.value);
    file.value='';
    preview.replaceChildren();
    source.onchange=period.onchange=file.onchange=()=>preview.replaceChildren();
    el('exportDates').onclick=()=>{
      const payload={format:'calendar-1',institutionId:school.value,campusId:campus.value,yearId:year.value,start:term.start,events:plan.events};
      const a=node('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));
      a.download='calendar-'+term.start+'.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
    el('copyDates').onclick=()=>run(async()=>{
      preview.replaceChildren();
      if(source.value===campus.value&&period.value===year.value)throw Error('Choose a different campus or year.');
      const start=years.find(y=>y.id===period.value).start;
      const result=await api('read',{...context(),campusId:source.value,yearId:period.value,start});
      review({campusId:source.value,yearId:period.value,start,events:result.plan.events});
    });
    el('importDates').onclick=()=>run(async()=>{
      preview.replaceChildren();
      const doc=file.files[0];
      if(!doc||doc.size>2000000)throw Error('Choose a calendar JSON file up to 2 MB.');
      const item=await doc.text().then(t=>{try{return JSON.parse(t);}catch{return null;}});
      if(item?.format!=='calendar-1'||item.institutionId!==school.value||!Array.from(campus.options).some(o=>o.value===item.campusId)
        ||!years.some(y=>y.id===item.yearId&&y.start===item.start)||!Array.isArray(item.events)||item.events.length>500)
        throw Error('Choose a calendar exported from an accessible campus and year of this institution.');
      review(item);
    });
    function review(src){
      const rollover=src.yearId!==year.value,add=[],valid=new Set(refs.sections.map(s=>s.id));
      const adjust=d=>{
        if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return '';
        const date=(Number(d.slice(0,4))+Number(term.start.slice(0,4))-Number(src.start.slice(0,4)))+d.slice(4);
        return date>=term.start&&date<=term.end&&Number.isFinite(+dateOf(date))&&shift(date,0)===date?date:'';
      };
      const signature=e=>JSON.stringify([e.kind,e.title,e.from,e.to,e.category,e.pattern,e.cutoff,[...(e.sections||[])].sort()]);
      const seen=new Set(plan.events.map(signature));
      for(const entry of src.events){
        if(!entry||typeof entry.title!=='string'||!entry.title.trim()||entry.title.length>80||
           !['Holiday','Working','Vacation','Event'].includes(entry.kind)||
           Object.keys(entry).some(k=>!['id','title','kind','from','to','sections','category','cutoff','pattern'].includes(k))||
           ('category' in entry&&!(entry.kind==='Holiday'?entry.category==='Emergency':entry.kind==='Event'&&['Exam','PTM','Sports','School event'].includes(entry.category)))||
           ('pattern' in entry&&(entry.kind!=='Working'||!names.hasOwnProperty(entry.pattern)||!Number.isInteger(entry.pattern)))||
           ('cutoff' in entry&&(entry.kind!=='Working'||typeof entry.cutoff!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.cutoff)||entry.cutoff==='00:00')))
          throw Error('Check the entries in the calendar file.');
        if(rollover&&(entry.category==='Emergency'||entry.title==='Working Saturday'))continue;
        if('sections' in entry&&(rollover||src.campusId!==campus.value||!Array.isArray(entry.sections)||!entry.sections.length||
          entry.sections.length>500||entry.sections.some(id=>!valid.has(id))))continue;
        const e={...entry,id:crypto.randomUUID(),from:adjust(entry.from),to:adjust(entry.to)};
        if(!e.from||!e.to||e.to<e.from||seen.has(signature(e))||plan.events.some(x=>clashes(e,x))||add.some(x=>clashes(e,x)))continue;
        seen.add(signature(e));add.push(e);
      }
      if(plan.events.length+add.length>500)throw Error('This would exceed 500 calendar entries.');
      message('');
      preview.append(node('p',add.length+' to add, '+(src.events.length-add.length)+' skipped (duplicates, conflicts, out-of-year or local exceptions).'));
      for(const e of add)preview.append(node('p',e.from+' to '+e.to+' | '+e.kind+' | '+eventLabel(e)));
      if(!add.length)return;
      const apply=node('button','Add to current draft','pill');
      apply.onclick=()=>{plan.events.push(...add);changed();message('Review the dates and save your draft.');};
      preview.append(apply);
    }
  }
  function editEvent(item){
    const form=el('events'),f=form.elements;
    form.dataset.edit=item?.id||'';
    f.kind.value=item?.category||(item?.cutoff?'Half-day':item?.kind)||'Holiday';
    f.cutoff.value=item?.cutoff||'';
    el('eventScope').value=item?.sections?'selected':'all';
    el('eventScope').onchange();
    for(const box of el('eventSections').querySelectorAll('input'))box.checked=!!item?.sections?.includes(box.value);
    f.title.value=item?.title||'';
    f.from.value=item?.from||(today<term.start||today>term.end?term.start:today);
    f.to.value=item?.to||f.from.value;
    f.pattern.value=item?.pattern??'';
    f.kind.onchange();
    form.querySelector('button').textContent=item?'Update dates':'Add dates';
    el('cancelEvent').hidden=!item;
    if(item)f.title.focus();
  }
  function changed() {
    if(dates)el('datePreview').replaceChildren();
    if(cover)el('coverPreview').replaceChildren();
    if(builder)el('proposal').replaceChildren();
    dirty=true;
    message('');
    for (const field of [school,campus,year,el('ttRefresh')]) field.disabled=true;
    el('conflicts').textContent='';
    renderEntries();
  }
  function renderWorkload(){
    const picker=el('workTeacher'),filter=el('workExceptions'),box=el('workRows');
    const selected=picker.value||(picker.options.length?'':target.get('teacherId'));
    fill(picker,[{id:'',name:'All teachers'},...refs.teachers],selected);
    if(selected)el('workload').open=true;
    picker.onchange=filter.onchange=renderWorkload;
    const sectionPicker=el('workSection');
    el('workAssign').hidden=!refs.sections.length||!shell.canUse('academics.manage','ACADEMICS_MANAGEMENT');
    fill(sectionPicker,refs.sections,sectionPicker.value);
    el('workEdit').disabled=dirty;
    el('workEdit').onclick=()=>shell.assignSectionStaff(school.value,sectionPicker.value,()=>run(read));
    box.replaceChildren();
    const settings=appliedSettings??data.settings;
    const targets=new Map(settings?.targets?.map(t=>[t.section+t.subject,t.count]));
    const rows=new Map(refs.teachers.map(t=>[t.id,{...t,days:Array(7).fill(0),published:0,duties:[],weekly:0}]));
    const counts=new Map();
    for(const s of plan.slots){
      if(s.kind!=='Lesson')continue;
      const row=rows.get(s.teacher);
      if(row){row.days[s.day]++;row.weekly++;}
      const k=s.section+s.subject;
      counts.set(k,(counts.get(k)||0)+1);
    }
    for(const s of data.publishedSlots??[])if(s.kind==='Lesson'&&rows.has(s.teacher))rows.get(s.teacher).published++;
    for(const a of refs.assignments)rows.get(a.teacher)?.duties.push(a);
    for(const t of rows.values()){
      if(picker.value&&picker.value!==t.id)continue;
      const limit=data.teacherLimits?.[t.id],peak=Math.max(...t.days),flags=[];
      const daily=Math.min(settings?.daily??Infinity,limit?.daily??Infinity);
      const weekly=Math.min(settings?.weekly??Infinity,limit?.weekly??Infinity);
      if(limit?.needsHours)flags.push('Visiting hours missing in Staff Management');
      if(peak>daily)flags.push('Above daily limit of '+daily);
      if(t.weekly>weekly)flags.push('Above weekly limit of '+weekly);
      if(!t.duties.length)flags.push('No subject assignments');
      if(!t.weekly)flags.push('No draft lessons');
      const card=node('article',undefined,'entry');
      card.append(node('strong',t.name),node('p','Draft: '+t.weekly+' | Published: '+t.published+' | Busiest day: '+peak));
      const actions=node('div',undefined,'admin-actions');
      const windows=limit?.windows??[];
      const restrictions=(plan.teachingHours??[]).filter(w=>w.teacher===t.id);
      const describeHours=w=>w.days.map(i=>names[i]).join(', ')+' '+w.start+' - '+w.end+
        (w.from?' from '+w.from:'')+(w.to?' through '+w.to:'');
      if(!windows.length&&!restrictions.length&&!limit?.needsHours)card.append(node('p','Campus working hours'));
      for(const w of windows)card.append(node('p','Employee hours: '+describeHours(w)));
      for(const w of restrictions)card.append(node('p','Year restriction: '+describeHours(w)));
      if(!dirty&&shell.canOpen('staff_settings')){
        actions.append(link('View employee hours','./staff_settings.html?'+new URLSearchParams({
          institutionId:school.value,campusId:campus.value,hoursFor:t.id
        })));
      }
      for(const section of new Set(t.duties.map(a=>a.section))){
        const duties=t.duties.filter(a=>a.section===section).map(a=>{
          const key=a.section+a.subject,n=counts.get(key)||0,goal=targets.get(key);
          if(n<(goal??0)&&!flags.includes('Below subject target'))flags.push('Below subject target');
          return label('subjects',a.subject)+' '+n+(goal==null?'':'/'+goal);
        });
        card.append(node('p',label('sections',section)+' (class totals): '+duties.join(', ')));
      }
      if(filter.checked&&!flags.length)continue;
      if(flags.length)card.append(node('p',flags.join(' / '),'status error'));
      card.append(actions);box.append(card);
    }
    if(!box.childElementCount)box.append(node('p',rows.size?'No teachers need attention.':'No active teachers at this campus.'));
  }
  function renderEntries() {
    if(builder)renderWorkload();
    el('draftState').textContent=dirty?'Unsaved changes':data.version===data.publishedVersion?'Published':'Draft';
    el('savePlan').disabled=!dirty;
    el('discardPlan').hidden=!dirty;
    const box=el('draftEntries');
    const comparison=el('weekChanges');
    comparison.replaceChildren();
    const old=new Map((data.publishedSlots||[]).map(s=>[s.id,s]));
    for(const s of plan.slots){
      if(!old.delete(s.id))comparison.append(node('p','Added: '+describe(s)));
    }
    for(const s of old.values())comparison.append(node('p','Removed: '+describe(s)));
    if(!comparison.childElementCount)comparison.textContent='No weekly periods added or removed.';
    box.replaceChildren();
    function entry(text,group,item) {
      const row=node('div',undefined,'line entry');
      const remove=node('button','Remove','pill');
      remove.onclick=()=>{
        if (group==='slots' && plan.cover.some(c=>c.slot===item.id)) return message('Remove the dated substitution first.',true);
        if(group==='events'&&el('events').dataset.edit===item.id)editEvent(null);
        plan[group]=plan[group].filter(v=>v!==item);
        changed();
      };
      row.append(node('span',text),remove);
      if(builder&&group==='slots'&&item.kind==='Lesson'){
        const lock=node('button',item.locked?'Unlock':'Lock','pill');
        lock.onclick=()=>{item.locked=!item.locked;changed();};
        row.insertBefore(lock,remove);
        remove.disabled=!!item.locked;
      }
      if(group==='events'){
        const edit=node('button','Edit','pill');
        edit.onclick=()=>editEvent(item);
        row.insertBefore(edit,remove);
      }
      box.append(row);
    }
    if (dates) {
      el('yearImpact').textContent=impact();
      for (const e of [...plan.events].sort((a,b)=>a.from.localeCompare(b.from))) entry(e.from+' to '+e.to+' | '+e.kind+' | '+eventLabel(e),'events',e);
    } else if (builder) {
      for (const s of [...plan.slots].sort((a,b)=>(a.day||7)-(b.day||7)||a.start.localeCompare(b.start))) entry(describe(s),'slots',s);
    } else {
      for (const c of plan.cover) entry(c.date+' | '+describe(plan.slots.find(s=>s.id===c.slot))+' → '+label('teachers',c.teacher),'cover',c);
      for (const a of plan.unavailable) entry(a.from+' to '+a.to+' | '+a.start+' - '+a.end+' | '+label('teachers',a.teacher),'unavailable',a);
    }
    if (!box.children.length) box.append(node('p','No entries yet.'));
  }
  function renderEditor() {
    plan=data.plan;
    refs=data.refs;
    for (const input of document.querySelectorAll('.schedule input[type=date]')) {
      input.min=term.start;input.max=term.end;
      input.value=today<term.start||today>term.end?term.start:today;
    }
    if (dates) {
      el('workdays').replaceChildren();
      el('alternate').onclick=()=>{
        const first=el('firstSaturday').value;
        if(!first||weekday(first)!==6||first<term.start||first>term.end)return message('Select a Saturday in this academic year.',true);
        if(plan.days.includes(6))return message('Uncheck Saturday in weekly working days first.',true);
        const entries=[];
        for(let d=first;d<=term.end&&entries.length<=500;d=shift(d,14)){
          if(!plan.events.some(e=>!e.sections&&e.kind!=='Event'&&e.from<=d&&d<=e.to))
            entries.push({id:crypto.randomUUID(),kind:'Working',title:'Working Saturday',from:d,to:d});
        }
        if(entries.length+plan.events.length>500)return message('Too many calendar entries.',true);
        plan.events.push(...entries);changed();message(entries.length+' working Saturdays added.');
      };
      [1,2,3,4,5,6,0].forEach(n=>{
        const day=node('label',names[n],'tick'),check=node('input');
        check.type='checkbox';
        check.checked=plan.days.includes(n);
        check.onchange=()=>{
          plan.days=check.checked?[...plan.days,n]:plan.days.filter(x=>x!==n);
          changed();
        };
        day.prepend(check);
        el('workdays').append(day);
      });
      const f=el('events').elements;
      f.kind.replaceChildren(...['Holiday','Vacation','Emergency','Working','Half-day','Event','Exam','PTM','Sports','School event'].map(t=>new Option(t,t)));
      f.pattern.replaceChildren(new Option('Actual weekday',''),...names.map((name,i)=>new Option(name,String(i))));
      f.kind.onchange=()=>{
        f.pattern.disabled=f.pattern.parentElement.hidden=!['Working','Half-day'].includes(f.kind.value);
        f.cutoff.disabled=f.cutoff.parentElement.hidden=f.kind.value!=='Half-day';
      };
      const list=el('eventSections');
      list.replaceChildren(node('legend','Choose sections'));
      for(const section of refs.sections){
        const check=node('input'),row=node('label',section.name,'tick');
        check.type='checkbox';check.value=section.id;
        row.prepend(check);list.append(row);
      }
      el('eventScope').onchange=()=>{list.hidden=el('eventScope').value==='all';};
      setupCopy();
      el('cancelEvent').onclick=()=>editEvent(null);
      editEvent(null);
      f.from.onchange=()=>{if(f.to.value<f.from.value) f.to.value=f.from.value;};
    } else if (builder) {
      const open=el('campusOpen'),close=el('campusClose');
      open.value=plan.campusHours?.start||'';
      close.value=plan.campusHours?.end||'';
      open.onchange=close.onchange=()=>{
        if(open.value||close.value)plan.campusHours={start:open.value,end:close.value};
        else delete plan.campusHours;
        changed();
      };
      renderGenerator();
      const f=el('slots').elements;
      f.kind.replaceChildren(...['Lesson','Break','Assembly'].map(t=>new Option(t,t)));
      fill(f.day,[1,2,3,4,5,6,0].map(d=>({id:d,name:names[d]})),1);
      fill(f.section,refs.sections);
      f.section.onchange=f.kind.onchange=f.subject.onchange=lessonOptions;
      f.start.value='09:00';f.end.value='09:45';
      lessonOptions();
    } else {
      const f=el('cover').elements;
      f.date.onchange=f.slot.onchange=coverOptions;
      fill(el('unavailable').elements.teacher,refs.teachers);
      renderCover();
      coverOptions();
    }
    el('conflicts').textContent=data.issues.join(' ');
    const history=el('versions');
    history.replaceChildren();
    for (const h of data.history) history.append(node('p','Revision '+h.version+' | '+new Date(h.date).toLocaleString()+' | '+h.author+' | '+h.slots+' periods, '+h.substitutions+' substitutions'));
    if (!data.history.length) history.textContent='Not published yet.';
    renderEntries();
  }
  let snapshot, expiryTimer, offlineStartup=false;
  function calendarStatus() {
    if (!snapshot) return;
    const remaining=snapshot.syncedAt+window.GGSync.ttl-Date.now();
    if (remaining<=0) {
      el('ttContent').hidden=true;
      el('ttAgenda').replaceChildren();
      snapshot=data=null;
      message('Saved calendar expired. Connect and refresh to continue.',true);
      return;
    }
    message('');
    clearTimeout(expiryTimer);
    expiryTimer=setTimeout(()=>{
      if (!offlineStartup && navigator.onLine && !document.hidden) run(read);
      else calendarStatus();
    },remaining+10);
  }
  function showCalendar() {
    if (!snapshot) return;
    const start=first();
    el('previous').disabled=start<=term.start;
    el('next').disabled=start.slice(0,7)>=term.end.slice(0,7);
    el('today').disabled=today<term.start||today>term.end;
    renderMonth();
    calendarStatus();
  }
  async function restoreCalendar() {
    const saved=await window.GGSync.lastCalendar();
    if (!saved?.data?.publishedVersion) return;
    offlineStartup=true;
    snapshot={...saved,offline:true};
    data=saved.data;
    term=saved.labels.term;
    anchor=today<term.start||today>term.end?term.start:today;
    el('ttScope').textContent=saved.labels.scope;
    el('revision').textContent='Published v'+data.publishedVersion;
    el('ttRefresh').onclick=()=>window.location.reload();
    el('ttContent').hidden=false;
    el('pageAccessStatus').hidden=true;
    el('pageAccessStatus').nextElementSibling.style.display='';
    showCalendar();
  }
  async function read() {
    el('ttContent').hidden=true;
    clearTimeout(expiryTimer);
    snapshot=null;
    term=years.find(y=>y.id===year.value);
    if(manage)for(const link of el('scheduleLinks').querySelectorAll('a'))
      link.search=new URLSearchParams({institutionId:school.value,campusId:campus.value,academicYearId:year.value});
    if (!term || !campus.value) throw new Error('No active academic year or accessible campus.');
    const start=first();
    if (calendar) {
      const scope=context();
      const labels={term,scope:[school,campus,year].map(s=>s.selectedOptions[0].text).join(' | ')};
      snapshot=await window.GGSync.calendar(scope,labels,(since,selection)=>api('calendar',{...scope,since,selection}));
      data=snapshot.data;
    } else data=await api('read',{...context(),start});
    if (wardPending || (saved && !saved.valid())) return;
    el('ttScope').textContent=[school,campus,year].map(s=>s.selectedOptions[0].text).join(' | ');
    el('revision').textContent=data.publishedVersion?'Published v'+data.publishedVersion:'Not published';
    message('');
    if (!manage && !data.publishedVersion) return message('No schedule published for this academic year.');
    el('ttContent').hidden=false;
    if (manage) renderEditor();
    else {
      el('previous').disabled=start<=term.start;
      el('next').disabled=calendar?start.slice(0,7)>=term.end.slice(0,7):shift(start,6)>=term.end;
      el('today').disabled=today<term.start||today>term.end;
      if (calendar) showCalendar();
      else {
        el('ttFilters').hidden=!data.filters;
        for (const [id,items,name] of [['ttSection',data.filters?.sections,'All sections'],['ttTeacher',data.filters?.teachers,'All teachers']]) {
          const field=el(id);
          fill(field,[{id:'',name},...(items||[])],field.value);
          field.onchange=renderWeek;
        }
        renderWeek();
      }
    }
  }
  function resetAnchor() {
    const y=years.find(y=>y.id===year.value);
    anchor=y&&(today<y.start||today>y.end)?y.start:today;
  }
  async function getOptions() {
    el('ttContent').hidden=true;
    const out=await api('options',{...context()});
    years=out.years;
    options(campus,out.campuses,targetCampus||shell.getActiveProfile()?.campusId);
    if(targetCampus&&campus.value!==targetCampus){
      campus.value='';
      throw Error('The selected campus is unavailable.');
    }
    const requested=target.get('academicYearId');
    options(year,years,years.find(y=>y.id===requested)?.id||years.find(y=>y.current)?.id);
    resetAnchor();
    await read();
  }
  if (manage) {
    for (const id of ['events','slots','cover','unavailable']) {
      const form=el(id);
      if (!form) continue;
      form.onsubmit=event=>{
        event.preventDefault();
        const item=Object.fromEntries(new FormData(form));
        if (id!=='cover') item.id=form.dataset.edit||crypto.randomUUID();
        if(id==='events'){
          if(item.from>item.to)return message('End date must be on or after the start date.',true);
          if(el('eventScope').value==='selected'){
            item.sections=Array.from(el('eventSections').querySelectorAll('input:checked'),x=>x.value);
            if(!item.sections.length)return message('Choose at least one section.',true);
          }
          if(item.kind==='Half-day')item.kind='Working';
          else if(['Emergency','Exam','PTM','Sports','School event'].includes(item.kind)){
            item.category=item.kind;item.kind=item.category==='Emergency'?'Holiday':'Event';
          }
          if(item.from<term.start||item.to>term.end)return message('Choose dates within the academic year.',true);
          if(plan.events.some(e=>e.id!==item.id&&clashes(item,e)))
            return message('A closure or working override already covers these dates for this group.',true);
          if(item.pattern) item.pattern=Number(item.pattern);else delete item.pattern;
          plan.events=plan.events.filter(e=>e.id!==item.id);
          editEvent(null);
        }
        if (id==='slots') {
          item.day=Number(item.day);
          if (item.kind==='Lesson') item.period=Number(item.period);
        }
        if(id==='cover'&&plan.cover.some(x=>x.date===item.date&&x.slot===item.slot))
          return message('Remove the existing substitute for this lesson first.',true);
        plan[id].push(item);
        changed();
      };
    }
    async function commit(publish) {
      const out=await api(publish?'publish':'save',{...context(),plan,settings:appliedSettings,version:data.version,calendar:dates,notify:publish&&el('notifyPlan').checked});
      dirty=false;
      await read();
      message((publish?'Published revision '+out.version+'. ':'Draft saved. ')+(out.notification||''));
    }
    el('savePlan').onclick=()=>run(()=>commit(false));
    const discard=el('discardDialog');
    el('discardPlan').onclick=()=>{discard.returnValue='';discard.showModal();};
    discard.onclose=()=>{
      if (discard.returnValue==='discard') {dirty=false;run(read);}
    };
    const dialog=el('publishDialog');
    el('reviewPlan').onclick=()=>{
      el('publishSummary').textContent=el('ttScope').textContent+' | '+[countLabel(plan.slots.length,'period'),
        countLabel(plan.events.length,'event'),countLabel(plan.cover.length,'substitution')].join(', ')+'. '+impact()+'. This updates attendance expectations.';
      el('notifyPlan').checked=dates;
      dialog.returnValue='';
      dialog.showModal();
    };
    dialog.onclose=()=>{if(dialog.returnValue==='publish') run(()=>commit(true));};
    window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
  } else {
    function move(n) {
      if (calendar) {
        const d=dateOf(first());
        d.setUTCMonth(d.getUTCMonth()+n);
        anchor=d.toISOString().slice(0,10);
      } else anchor=shift(first(),7*n);
      if (calendar) showCalendar();
      else run(read);
    }
    el('previous').onclick=()=>move(-1);
    el('next').onclick=()=>move(1);
    el('today').onclick=()=>{anchor=today;if(calendar)showCalendar();else run(read);};
  }
  el('ttRefresh').onclick=()=>run(campus.value&&year.value?read:getOptions);
  school.onchange=()=>run(getOptions);
  campus.onchange=()=>run(read);
  year.onchange=()=>{resetAnchor();run(read);};
  await shell.boot();
  const saved=shell.savedScreen?.();
  const source=shell.collection?.();
  const rows=()=>source?source.rows():saved?.valid()?saved.record.rows:[];
  async function loadSchedule(){
    const {schools}=await api('schools',{manage});
    if(saved&&!saved.valid())return;
    options(school,schools,targetSchool||shell.getActiveProfile()?.tenantId);
    if(targetSchool&&school.value!==targetSchool){
      school.value='';
      throw Error('The selected institution is unavailable.');
    }
    if (!schools.length) throw new Error('No accessible institution.');
    await getOptions();
  }
  let fullYear=false;
  if(saved&&!saved.transport&&!manage){
    const buttons=['previous','today','next','ttRefresh'].map(el);
    const actions=buttons.map(button=>button.onclick);
    const more=node('button','View full year','pill');
    more.hidden=true;
    el('ttRefresh').after(more);
    shell.onVerified?.(()=>{more.hidden=!saved.valid();});
    more.onclick=()=>run(async()=>{
      if(!saved.valid()||!saved.verified||!navigator.onLine)throw Error('Connect to load the full year.');
      try{
        await loadSchedule();
        if(!saved.valid()||!data?.publishedVersion)return;
        fullYear=true;
        buttons.forEach((button,i)=>{button.hidden=false;button.onclick=actions[i];});
        more.remove();
      }finally{
        if(!fullYear&&saved.valid()){
          for(const field of [school,campus,year])field.parentElement.hidden=true;
          el('ttContent').hidden=false;
        }
      }
    });
  }
  if(saved && calendar){
    el('ttRefresh').onclick=()=>source?source.refresh():location.reload();
    for(const id of ['previous','today','next'])el(id).hidden=true;
    function draw(){
      const events=rows().filter(r=>!r.until||Date.parse(r.until)>Date.now());
      el('ttRange').textContent=events.length?'Holidays and events':'No events saved.';
      el('ttScope').textContent='';
      const area=el('ttAgenda');
      const grid=node('div');
      area.replaceChildren(grid);
      window.GGDates.monthView(grid,window.GGDates.eventDates(events),{
        min:[today,...events.map(r=>r.date)].sort()[0].slice(0,7),max:[shift(today,90),...events.map(r=>r.through||r.date)].sort().at(-1).slice(0,7),startMonth:today.slice(0,7),empty:'No saved event'
      });
      for(const event of events){
        const card=node('section',undefined,'day');
        card.append(node('h3',event.title),node('p',event.body,'period'));
        area.append(card);
      }
    }
    source?.subscribe(()=>{if(!fullYear)draw();});
    draw();
    el('ttContent').hidden=false;
    return;
  }
  if(saved && key==='timetable'){
    el('ttRefresh').onclick=()=>source?source.refresh():location.reload();
    const area=el('ttAgenda');
    area.className='agenda';
    let selected=today;
    source?.subscribe(()=>{if(!fullYear)week(selected);});
    function week(date){
      selected=date;
      const records=rows();
      const dates=records.filter(r=>r.id!=='subjects');
      el('ttScope').textContent=records.find(r=>r.id==='subjects')?.body.split('\n').join(' · ')||'';
      const start=shift(date,-((weekday(date)+6)%7)),end=shift(start,6);
      el('ttRange').textContent=dates.length?pretty(start)+' to '+pretty(end):'No saved lessons';
      el('previous').disabled=!dates.length||dates[0].id>=start;
      el('next').disabled=!dates.length||dates.at(-1).id<=end;
      el('previous').onclick=()=>week(shift(start,-7));
      el('today').onclick=()=>week(today);
      el('next').onclick=()=>week(shift(start,7));
      area.replaceChildren();
      for(const day of dates.filter(d=>d.id>=start&&d.id<=end)){
        const card=node('section',undefined,'day'+(day.id===today?' today':''));
        card.append(node('h3',names[weekday(day.id)]+' | '+pretty(day.id)));
        for(const line of day.body.split('\n'))card.append(node('p',line,'period'));
        area.append(card);
      }
      dayPicker(area);
    }
    week(today);
    el('ttContent').hidden=false;
    return;
  }
  if (calendar) {
    window.addEventListener('pagehide',()=>{
      clearTimeout(expiryTimer);
      el('ttContent').hidden=true;
      el('ttScope').textContent='';
      el('ttAgenda').replaceChildren();
    });
    window.addEventListener('pageshow',event=>{if(event.persisted) window.location.reload();});
    window.addEventListener('storage',event=>{
      const tenant=shell.getActiveProfile()?.tenantId;
      if (event.key==='gg_active_ward_'+tenant+'_'+shell.getActiveProfile()?.profileId || (offlineStartup && event.key?.startsWith('gg_active_ward_'))) {
        el('ttContent').hidden=true;
        window.location.reload();
      }
    });
    window.addEventListener('offline',calendarStatus);
    window.addEventListener('online',()=>{
      if (offlineStartup || !shell.getActiveProfile() || !campus.value) window.location.reload();
      else run(read);
    });
    document.addEventListener('visibilitychange',()=>{
      if (!document.hidden) calendarStatus();
    });
    if (shell.networkUnavailable()) {
      offlineStartup=true;
      await restoreCalendar();
      return;
    }
    if (!shell.getActiveProfile() || !el('pageAccessStatus').hidden) return;
  }
  window.addEventListener('gg:ward-changed',()=>{
    if (manage) return;
    el('ttContent').hidden=true;
    el('ttScope').textContent='';
    el('revision').textContent='';
    if (busy) wardPending=true;
    else run(getOptions);
  });
  if(calendar||key==='timetable')window.addEventListener('gg:feed-change',event=>{
    if(event.detail!=='timetable' || dirty || offlineStartup)return;
    if(busy)refreshPending=true;
    else if(school.value)void run(read);
  });
  await run(loadSchedule);
})();

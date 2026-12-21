(async function () {
  'use strict';
  const shell=window.GGShell;
  const {schedule:key,title}=document.body.dataset;
  const calendar=key==='academic_calendar', dates=key==='manage_academic_calendar';
  const builder=key==='manage_timetable',cover=key==='teacher_substitutions',manage=dates||builder||cover;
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
    '<h3>Weekly working days</h3><div class="line" id="workdays"></div>'+
    form('events','Calendar exception',select('Type','kind')+input('Title','title','text','maxlength="80"')+range,'Add dates'):
    builder?form('slots','Weekly periods',select('Type','kind')+select('Day','day')+timeFields+
      input('Period','period','number','min="1" max="20" value="1"')+select('Section','section')+
      select('Subject','subject')+select('Teacher','teacher')+input('Room or lab','room','text','maxlength="80"')+
      input('Label','title','text','maxlength="80"'),'Add period'):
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
        ${manage?'<div class="line"><a href="./manage_academic_calendar.html">Working days</a><a href="./manage_timetable.html">Weekly periods</a><a href="./teacher_substitutions.html">Substitutions</a></div>':''}
        <div class="status" id="ttStatus" role="status"></div>
      </article>
      <div id="ttContent" hidden>
        ${manage?`<article class="dash-card">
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
          <div id="draftEntries"></div>
        </article>
        <article class="dash-card"><details><summary>Publication history</summary><div id="versions"></div></details></article>
        <dialog id="publishDialog" aria-labelledby="publishTitle">
          <h3 id="publishTitle">Publish campus schedule?</h3><p id="publishSummary"></p>
          <p>This replaces the published calendar, weekly periods and substitutions for this academic year.</p>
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
    if (calendar && !navigator.onLine) throw Object.assign(new Error('No connection. Open this calendar online first.'),{offline:true});
    const response=await fetch(shell.api('/timetable/'+action),{
      method:'POST',headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify(body)
    }).catch(()=>{throw Object.assign(new Error('Cannot reach the school server.'),{offline:true});});
    const result=await response.json();
    if (!response.ok || !result.ok) {
      if (calendar) await window.GGSync.clear();
      throw new Error(result.error||'Unable to load the schedule.');
    }
    return result;
  }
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
      if (wardPending) {
        wardPending=false;
        await run(getOptions);
      }
    }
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
    for (let date=start;date<end;date=shift(date,1)) {
      const cell=node('div',undefined,'cell');
      cell.append(node('strong',String(Number(date.slice(-2)))));
      if (date===today) cell.classList.add('today');
      if (date>=term.start&&date<=term.end) {
        const entries=events.filter(e=>e.from<=date&&e.to>=date);
        const exception=entries.find(e=>e.kind!=='Event');
        const work=exception?exception.kind==='Working':data.workingDays.includes(weekday(date));
        if (!work) cell.classList.add('closed');
        if (entries.length) cell.classList.add('event');
        entries.forEach(e=>cell.append(node('small',e.title)));
        cell.setAttribute('aria-label',date+(work?' working':' closed')+' '+entries.map(e=>e.title).join(', '));
      }
      grid.append(cell);
    }
    const area=el('ttAgenda');
    area.replaceChildren(grid,node('p','Striped dates are non-working days. Events for this month:'));
    for (const event of events) area.append(node('p',pretty(event.from)+(event.to!==event.from?' to '+pretty(event.to):'')+' | '+event.kind+': '+event.title,'entry'));
    if (!events.length) area.append(node('p','No calendar exceptions this month.'));
  }
  function renderWeek() {
    const area=el('ttAgenda');
    area.className='agenda';
    area.replaceChildren();
    el('ttRange').textContent=pretty(first())+' to '+pretty(shift(first(),6))+' '+shift(first(),6).slice(0,4);
    for (const day of data.days) {
      const card=node('section',undefined,'day'+(day.date===today?' today':''));
      card.append(node('h3',names[weekday(day.date)]+' | '+pretty(day.date)));
      data.events.filter(e=>e.from<=day.date&&e.to>=day.date).forEach(e=>card.append(node('p',e.title,'badge')));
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
        card.append(link('Homework due: '+task.title,'./homework_detail.html?id='+encodeURIComponent(task.id)+'&from=parent'));
      }
      area.append(card);
    }
  }
  const describe=s=>names[s.day]+' '+s.start+' - '+s.end+' | '+(s.kind==='Lesson'?
    'P'+s.period+' | '+label('sections',s.section)+' | '+label('subjects',s.subject)+' | '+label('teachers',s.teacher)+' | '+s.room:s.title);
  function coverOptions() {
    const f=el('cover').elements;
    const date=f.date.value;
    const lessons=plan.slots.filter(s=>date&&s.kind==='Lesson'&&s.day===weekday(date)).sort((a,b)=>a.start.localeCompare(b.start));
    fill(f.slot,lessons.map(s=>({id:s.id,name:describe(s)})),f.slot.value);
    fill(f.teacher,refs.teachers.filter(t=>t.id!==lessons.find(s=>s.id===f.slot.value)?.teacher),f.teacher.value);
    if (!lessons.length) f.slot.add(new Option('No lessons on this day',''));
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
  function changed() {
    dirty=true;
    message('');
    for (const field of [school,campus,year,el('ttRefresh')]) field.disabled=true;
    el('conflicts').textContent='';
    renderEntries();
  }
  function renderEntries() {
    el('draftState').textContent=dirty?'Unsaved changes':data.version===data.publishedVersion?'Published':'Draft';
    el('savePlan').disabled=!dirty;
    el('discardPlan').hidden=!dirty;
    const box=el('draftEntries');
    box.replaceChildren();
    function entry(text,group,item) {
      const row=node('div',undefined,'line entry');
      const remove=node('button','Remove','pill');
      remove.onclick=()=>{
        if (group==='slots' && plan.cover.some(c=>c.slot===item.id)) return message('Remove the dated substitution first.',true);
        plan[group]=plan[group].filter(v=>v!==item);
        changed();
      };
      row.append(node('span',text),remove);
      box.append(row);
    }
    if (dates) {
      for (const e of [...plan.events].sort((a,b)=>a.from.localeCompare(b.from))) entry(e.from+' to '+e.to+' | '+e.kind+' | '+e.title,'events',e);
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
      f.kind.replaceChildren(...['Holiday','Vacation','Working','Event'].map(t=>new Option(t,t)));
      f.from.onchange=()=>{if(f.to.value<f.from.value) f.to.value=f.from.value;};
    } else if (builder) {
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
    const stamp=new Date(snapshot.syncedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
    message((snapshot.offline || !navigator.onLine?'Offline copy. ':'')+'Last synced at '+stamp+'.');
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
    if (!term || !campus.value) throw new Error('No active academic year or accessible campus.');
    const start=first();
    if (calendar) {
      const scope=context();
      const labels={term,scope:[school,campus,year].map(s=>s.selectedOptions[0].text).join(' | ')};
      snapshot=await window.GGSync.calendar(scope,labels,since=>api('calendar',{...scope,since}));
      data=snapshot.data;
    } else data=await api('read',{...context(),start});
    if (wardPending) return;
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
    options(campus,out.campuses,shell.getActiveProfile()?.campusId);
    options(year,years,years.find(y=>y.current)?.id);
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
        if (id!=='cover') item.id=crypto.randomUUID();
        if (id==='slots') {
          item.day=Number(item.day);
          if (item.kind==='Lesson') item.period=Number(item.period);
        }
        plan[id].push(item);
        changed();
      };
    }
    async function commit(publish) {
      const out=await api(publish?'publish':'save',{...context(),plan,version:data.version,notify:publish&&el('notifyPlan').checked});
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
      el('publishSummary').textContent=el('ttScope').textContent+' | '+plan.slots.length+' periods, '+plan.events.length+' events, '+plan.cover.length+' substitutions.';
      el('notifyPlan').checked=false;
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
  await run(async()=>{
    const {schools}=await api('schools',{manage});
    options(school,schools,shell.getActiveProfile()?.tenantId);
    if (!schools.length) throw new Error('No accessible institution.');
    await getOptions();
  });
})();

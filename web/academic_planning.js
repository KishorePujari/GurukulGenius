(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const btn=(action,label,primary=false)=>'<button type="button" class="pill'+(primary?' primary':'')+'" data-op="'+action+'">'+esc(label)+'</button>';
  const options=(rows,value)=>rows.map(r=>'<option value="'+esc(r.id)+'" '+(r.id===value?'selected':'')+'>'+esc(r.name)+'</option>').join('');
  const labels={school:'Institution',campus:'Campus',year:'Academic year',section:'Class / section',subject:'Subject'};
  const controls=Object.keys(labels);
  shell.mountPage({activeNav:'planning',title:'Academic Planning',contentHtml:`
    <section id="books" class="schedule registry">
      <article class="dash-card">
        <div class="line"><h2>Academic Planning</h2>${btn('refresh','Refresh')}</div>
        <div class="fields">${controls.map(k=>'<label hidden>'+labels[k]+'<select id="plan_'+k+'"></select></label>').join('')}</div>
        <p id="context"></p><div id="bookStats"></div>
        <div id="bookTabs" class="line"></div><p id="bookStatus" role="status"></p>
      </article>
      <article id="bookContent" class="dash-card" hidden></article>
      <dialog id="enrollDialog" aria-labelledby="heading"><form id="planForm">
        <h3 id="heading"></h3><p id="scope"></p><div id="bookFields"></div><p id="problem" role="alert"></p>
        <div class="line">${btn('dismiss','Back')}<button id="save" class="pill primary">Save</button></div>
      </form></dialog>
    </section>`});
  const field=k=>$('plan_'+k),dialog=$('enrollDialog'),form=$('planForm'),content=$('bookContent');
  const input=(key,label,value='',attrs='maxlength="120"')=>'<label>'+label+'<input name="'+key+'" required value="'+esc(value)+'" '+attrs+'></label>';
  const note=(key,label,value='',limit=1500)=>'<label>'+label+'<textarea rows="4" required maxlength="'+limit+'" name="'+key+'">'+esc(value)+'</textarea></label>';
  const select=(key,label,rows,value)=>'<label>'+label+'<select name="'+key+'" required>'+options(rows,value)+'</select></label>';
  const lessonFields=(teachers,date,periods=[])=>select('teacher','Teacher',teachers)+
        '<p>'+esc(periods.length?'Weekly timetable: '+periods.join(', '):'Check the class timetable before saving.')+'</p>'+
        input('day','Teaching date','',date)+input('period','Period',1,'type="number" min="1" max="20"')+
        input('topic','Topic')+note('activity','Teaching activities and assessment');
  if(window.GGFlows)window.GGFlows.editLesson=(form,r)=>{
    form.innerHTML=lessonFields(r.teachers,'type="date" min="'+esc(r.start)+'" max="'+esc(r.end)+'"');
    return ()=>({...Object.fromEntries(new FormData(form)),period:form.elements.period.valueAsNumber,
      op:r.op,section:r.section,subject:r.subject,unit:r.unit,yearId:r.yearId});
  };
  await shell.boot();
  let data,student,family=false,busy=false,epoch=0,submit,tab='Syllabus',page=0,filter='Active';
  const ward=()=>shell.getActiveWard()?.studentId;
  let continuity='Missed lessons';
  let support,selectedStudent,roster=[],monitoring=[];
  let early,onlyFlagged=true;
  let board,caseFilter='Open',casePage=1;
  const campusLabel=()=>controls.slice(0,3).map(k=>field(k).selectedOptions[0]?.text).filter(Boolean).join(' / ');
  function fill(key,rows,value){
    const el=field(key);el.innerHTML=options(rows,value);
    el.parentElement.hidden=rows.length<2;
  }
  async function api(action,extra={}){
    const current=epoch;
    const response=await fetch(shell.api('/planning/'+action),{method:'POST',cache:'no-store',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:field('school').value||undefined,campusId:field('campus').value||undefined,
        yearId:field('year').value||undefined,section:field('section').value||undefined,
        subject:field('subject').value||undefined,studentId:student,...extra})});
    const out=await response.json();
    if(current!==epoch)throw Error('Context changed.');
    if(!out.ok)throw Error(out.error||'Planning unavailable.');
    return out;
  }
  async function run(fn){
    if(busy)return;
    const current=epoch;busy=true;
    const nodes=[...controls.map(field),$('save')];
    nodes.forEach(n=>n.disabled=true);
    $('problem').textContent=$('bookStatus').textContent='';
    try{await fn();}catch(e){if(current===epoch)$(dialog.open?'problem':'bookStatus').textContent=e.message;}
    finally{if(current===epoch){busy=false;nodes.forEach(n=>n.disabled=false);}}
  }
  function clear(){
    dialog.close();content.hidden=true;data=null;
    for(const id of ['bookContent','bookStats','bookTabs','context','bookFields','scope'])$(id).replaceChildren();
  }
  async function load(reset=''){
    clear();
    if(reset){selectedStudent=undefined;roster=[];support=null;}
    if(reset&&reset!=='subject')fill('subject',[]);
    if(['school','campus','year'].includes(reset))fill('section',[]);
    if(reset==='school'){
      fill('campus',[]);fill('year',[]);student=family?ward():undefined;
      if(family&&!student)throw Error('Select a linked student first.');
      const out=await api('options');
      fill('campus',out.campuses,shell.getActiveProfile()?.campusId);
      fill('year',out.years,out.years.find(y=>y.current)?.id);
    }
    if(!field('year').value||!field('campus').value)throw Error('No active campus or academic year available.');
    data=await api('list');
    fill('section',data.sections,data.section);fill('subject',data.subjects,data.subject);
    $('context').textContent=controls.map(k=>field(k).selectedOptions[0]?.text).filter(Boolean).join(' / ');
    if(!data.subject){
      if(data.access.canCoordinate)return loadBoard('Open',1);
      throw Error('No assigned section and subject for this academic year.');
    }
    const live=data.units.filter(u=>u.published),c=data.coverage;
    if(!family)window.GGFlows?.capture('planning',field('school').value,field('campus').value,$('context').textContent,
      (data.access.teach||data.access.manage)&&data.teachers.length?live.map(u=>({label:u.title,op:'lesson',
        unit:u.id,section:data.section,subject:data.subject,yearId:field('year').value,
        teachers:data.teachers.map(({id,name})=>({id,name})),start:data.today,end:data.end})):[]);
    $('bookStats').innerHTML=[['Coverage',c.target?c.percent+'%':'Not set'],['Periods covered',c.covered+' / '+c.target],
      ['Units completed',live.filter(u=>u.done>=u.target).length+' / '+live.length],
      ['Past target date',live.filter(u=>u.done<u.target&&u.due<data.today).length]]
      .map(([label,n])=>'<div>'+label+'<strong>'+n+'</strong></div>').join('');
    if(tab==='Interventions'&&data.access.canSupport)await loadSupport();
    if(tab==='Early support'&&data.access.canSupport&&!family)early=await api('risk');
    if(tab==='Student Support'&&data.access.canCoordinate)return loadBoard(reset?'Open':caseFilter,reset?1:casePage);
    render();
  }
  async function loadSupport(){
    support=null;
    if(!family){
      const overview=await api('interventions');
      roster=overview.roster;monitoring=overview.monitoring||[];
      if(!roster.some(r=>r.id===selectedStudent))selectedStudent=roster[0]?.id;
      if(!selectedStudent)return;
    }
    support=await api('interventions',{student:family?undefined:selectedStudent});
  }
  const line=html=>'<div class="line">'+html+'</div>';
  const card=(title,tag,body)=>'<section>'+line('<strong>'+esc(title)+'</strong><span class="badge">'+esc(tag)+'</span>')+body+'</section>';
  const meter=(n,total)=>'<progress aria-label="Completion" style="width:100%;accent-color:var(--brand)" max="'+total+'" value="'+Math.min(n,total)+'"></progress>';
  async function loadBoard(filter,number){
    const result=await api('supportBoard',{filter,page:number});
    if(!result.board.items.length&&number>1)return loadBoard(filter,1);
    board=result.board;board.workload=result.workload||[];caseFilter=filter;casePage=number;tab='Student Support';
    render();
  }
  function showBoard(){
    const filters=['Open','Unassigned','Overdue','Escalated','Reviewed','Achieved','All'];
    const items=board.items.map(r=>{
      const score=r.latest===null?'Not reviewed':r.latest+'% ('+(r.latest>=r.details.baseline?'+':'')+
        (r.latest-r.details.baseline)+' points)';
      const status=r.achieved?'Achieved':[r.escalated?'Escalated':'',r.overdue?'Overdue':''].filter(Boolean).join(' / ')||'Open';
      return card(r.name,status,'<p>'+esc(r.section)+' / '+esc(r.subject)+'</p><strong>'+esc(r.details.topic)+'</strong>'+
        '<p>Counsellor: '+esc(r.owner||'Unassigned')+'</p><p>Review by '+esc(r.due)+' / Follow-up: '+esc(r.next||'None')+'</p>'+
        '<p>Baseline '+r.details.baseline+'% / Target '+r.details.target+'%</p><p>Latest: '+esc(score)+'</p>'+
        btn('case:'+r.id,'Open case',true));
    });
    content.hidden=false;
    content.innerHTML='<h3>'+(data.access.manage?'Campus student support':'My assigned cases')+'</h3>'+
      '<p>Follow-up reminders go out the day before and on the due date. Overdue follow-ups escalate to management the next day.</p>'+
      (data.access.manage?'<details><summary>Counsellor workload ('+board.workload.length+')</summary>'+
        (board.workload.map(w=>'<p>'+esc(w.name)+' / '+w.total+' open / '+w.overdue+' overdue</p>').join('')||
        '<p>No eligible campus counsellors.</p>')+'</details>'+
        (board.unassigned&&board.workload.length?line(btn('balance','Balance unassigned cases',true)):''):'')+
      '<p>Current enrolments across all subjects. Overdue includes missed review or follow-up dates.</p>'+
      '<p>'+(board.reviewed?board.reviewed+' reviewed plans: '+board.improved+' improved from baseline, '+board.reached+
        ' met their target.':'No progress reviews yet.')+'</p>'+
      line(filters.map(k=>btn('queue:'+k,k+' ('+board[k==='All'?'total':k.toLowerCase()]+')',caseFilter===k)).join(''))+
      (board.matches>18?line((casePage>1?btn('queuePrev','Previous'):'')+' Page '+casePage+' of '+Math.ceil(board.matches/18)+
        (casePage*18<board.matches?btn('queueNext','Next'):'')):'')+
      '<div class="bookGrid">'+(items.join('')||'<p>No matching cases.</p>')+'</div>';
  }
  async function openCase(id){
    const current=await api('supportCase',{id}),p=current.plan;
    const actions=[];
    if(!p.closed){
      if(data.access.manage&&current.counsellors.length)actions.push({id:'assign',name:current.owner?'Reassign counsellor':'Assign counsellor'});
      if(current.next)actions.push({id:'followup',name:'Record completed follow-up'});
      if(current.owner)actions.push({id:'schedule',name:current.next?'Reschedule follow-up':'Schedule follow-up'});
      if(!current.escalated)actions.push({id:'escalate',name:'Escalate to management'});
      else if(data.access.manage)actions.push({id:'clear',name:'Clear escalation'});
    }
    const history=current.history.map(h=>'<p class="entry">'+esc(new Date(h.at).toLocaleDateString())+' / '+esc(h.actor||'Manager')+
      ' / '+esc(h.operation)+' / '+esc(h.owner||'Unassigned')+(h.due?' / Next: '+esc(h.due):'')+'<br>'+esc(h.note)+'</p>').join('');
    const needsOwner=data.access.manage&&!current.counsellors.length&&!p.closed;
    modal(current.name+' / '+p.details.topic,'<p>'+esc(p.details.goal)+'</p><p>Baseline '+p.details.baseline+'% / Target '+p.details.target+
      '% / Review by '+esc(p.due)+'</p><p>Next follow-up: '+esc(current.next||'None')+(current.escalated?' / Escalated':'')+'</p>'+
      '<details><summary>Progress and lessons</summary>'+p.reviews.map(r=>'<p>'+esc(new Date(r.recorded).toLocaleDateString())+
      ' / '+r.score+'% / '+esc(r.feedback)+'</p>').join('')+p.lessons.map(l=>'<p>'+esc(l.day)+' / '+esc(l.state)+' / '+esc(l.activity)+'</p>').join('')+'</details>'+
      '<details open><summary>Staff-only history</summary>'+(history||'<p>No coordination notes yet.</p>')+'</details>'+
      (needsOwner?'<p>No active campus counsellor with a linked staff profile. Check the Counselor designation in Staff.</p>':'')+
      (actions.length?select('operation','Action',actions)+select('owner','Counsellor',current.counsellors,current.owner)+
        input('due','Next follow-up (optional after completion)','','type="date" min="'+(data.start>data.today?data.start:data.today)+'" max="'+data.end+'"')+
        note('note','Coordination note (staff only)'):''),'Save update',v=>save('coordinate',{...v,due:v.due||undefined,id,version:p.version}));
    $('save').hidden=!actions.length;
    if(!actions.length){submit=null;return;}
    const f=form.elements;
    f.operation.onchange=()=>{
      const op=f.operation.value;
      f.owner.disabled=f.owner.parentElement.hidden=op!=='assign';
      f.due.disabled=f.due.parentElement.hidden=['escalate','clear'].includes(op);
      f.due.required=['schedule','assign'].includes(op);
      f.due.value='';
    };
    f.operation.onchange();
  }
  function render(){
    const {access:x,units,lessons,teachers,progress,today}=data;
    const tabs=!data.subject?[]:x.manage||x.teach?['Syllabus','Lessons','Continuity','Teacher progress']:['Syllabus'];
    if(x.canCoordinate)tabs.push('Student Support');
    if(data.subject&&x.canSupport)tabs.push('Interventions');
    if(data.subject&&x.canSupport&&!family)tabs.push('Early support');
    if(!tabs.includes(tab))tab='Syllabus';
    $('bookTabs').innerHTML=tabs.map(t=>btn('tab:'+t,t).replace('<button','<button aria-pressed="'+(tab===t)+'"')).join('');
    const dashboard=tab==='Student Support';
    $('bookStats').hidden=dashboard;
    for(const k of ['section','subject'])field(k).parentElement.hidden=dashboard||field(k).options.length<2;
    $('context').textContent=dashboard?campusLabel():controls.map(k=>field(k).selectedOptions[0]?.text).filter(Boolean).join(' / ');
    if(dashboard)return showBoard();
    let tools='',cards=[],empty='';
    if(tab==='Early support'){
      const count=early.reviews.filter(r=>r.count).length;
      tools=btn('flagged','Review ('+count+')',onlyFlagged)+btn('everyone','All students ('+early.reviews.length+')',!onlyFlagged)+
        '<p>Current: '+esc(early.split<early.from?early.from:early.split)+' to '+esc(early.end)+
        '. Compared with the preceding 28 days where available. Only permitted sources are included.</p>'+
        '<details><summary>How to read these signals</summary><p>Review a drop of 15 percentage points or more, or a result below the stated threshold. These are prompts to check context, not predictions.</p>'+
        '<p>Attendance: marked days excluding leave, half-day weighted 50% (85% threshold). Exams: published numeric papers. Assessments: latest graded LMS attempts (both 60%). Homework: due tasks with a submission (75%). Behaviour: independent days among observed days (70%), requiring at least two support days.</p>'+
        '<p>Numbers in parentheses are sample sizes. Missing records are not zero. Only sharing a plan sends a parent update.</p></details>';
      empty=onlyFlagged?'No review prompts. Select All students to check evidence or record observations.':'No current enrolments.';
      const metric=(score,total)=>total?score+'% ('+total+')':'No evidence';
      cards=early.reviews.filter(r=>!onlyFlagged||r.count).map(r=>card(r.name,r.count?r.count+' to review':'No prompt',
        '<p>Open plans: '+r.open+'</p>'+r.signals.map((s,i)=>'<div class="entry"><strong>'+esc(s.source)+'</strong>'+
          '<p>'+metric(s.score,s.total)+' / Previous: '+metric(s.previous,s.previousTotal)+'</p>'+
          (s.reason?'<p>'+esc(s.reason)+'. '+esc(s.goal)+'</p>'+btn('suggest:'+r.id+':'+i,'Review suggestion'):
            s.total<s.minimum?'<small>Needs '+s.minimum+' records for a signal.</small>':'')+'</div>').join('')+
        line(btn('observe:'+r.id,'Record check-in')+btn('studentPlans:'+r.id,'View plans'))));
    }else if(tab==='Interventions'){
      empty=family?'No shared plans for this subject.':support?'No improvement plans yet.':'No students enrolled.';
      if(!family&&support){
        tools='<label>Student<select id="supportStudent">'+options(roster,selectedStudent)+'</select></label>'+
          btn('intervene','New improvement plan',true)+engagementOverview();
        if(support.gaps.length)tools+='<details><summary>Assessment topics to review</summary>'+
          support.gaps.map((g,i)=>line('<span>'+esc(g.topic)+' / '+g.percent+'% across '+g.total+' questions / '+esc(g.level)+'</span>'+
            btn('intervene:'+i,'Plan support'))).join('')+'</details>';
      }
      cards=(support?.plans||[]).map(p=>{
        const {topic,baseline,target,goal}=p.details;
        const latest=p.reviews[0]?.score??baseline;
        const tag=p.closed?'Achieved':latest>=target?'Target met':p.due<today?'Review overdue':'In progress';
        const pending=p.lessons.some(l=>l.state==='Planned')||p.practice?.some(t=>!t.finished);
        return card(topic,tag,'<p>'+esc(goal)+'</p><p>Review by '+esc(p.due)+'</p>'+meter(latest,100)+
          '<p>Baseline '+baseline+'% / Latest '+latest+'% / Target '+target+'%</p>'+
          homePanel(p)+
          (p.lessons.length?'<h4>Remedial lessons</h4>':'')+
          p.lessons.map(l=>'<div class="entry"><strong>'+esc(l.day)+' / P'+l.period+' / '+esc(l.state)+'</strong><p>'+
            esc(l.name)+' / '+esc(l.activity)+'</p>'+(!family&&!p.closed&&l.state==='Planned'?line(
              (l.day<=today?btn('review:'+p.id+':'+l.id,'Complete and assess',true):'')+
              btn('cancelRemedial:'+p.id+':'+l.id,'Cancel session')):'')+'</div>').join('')+
          (p.reviews.length?'<h4>Progress history</h4>':'')+
          p.reviews.map(r=>'<p>'+esc(new Date(r.recorded).toLocaleDateString())+' / '+r.score+'% / '+esc(r.feedback)+'</p>').join('')+
          (!family&&!p.closed?line((teachers.length?btn('remedial:'+p.id,'Schedule lesson'):'')+
            btn('review:'+p.id,'Record progress')+(latest>=target&&!pending?btn('resolve:'+p.id,'Close as achieved',true):'')):''));
      });
    }else if(tab==='Syllabus'){
      if(x.manage)tools=btn('unit','Add unit',true);
      empty=x.manage?'Add a unit with a learning objective and target date.':'No syllabus published yet.';
      cards=units.map(u=>{
        const tag=!u.published?'Draft':u.done>=u.target?'Covered':u.due<today?'Overdue':u.done?'In progress':'Not started';
        const actions=!u.published&&x.manage?btn('unit:'+u.id,'Edit')+btn('publish:'+u.id,'Publish',true)+btn('remove:'+u.id,'Delete'):
          u.published&&(x.teach||x.manage)&&teachers.length?btn('lesson:'+u.id,'Plan lesson'):'';
        return card(u.title,tag,'<p>'+esc(u.objective)+'</p>'+meter(u.done,u.target)+
          '<small>'+u.done+' taught / '+u.target+' target periods / '+u.planned+' planned</small><p>Target: '+esc(u.due)+'</p>'+line(actions));
      });
    }else if(tab==='Continuity'){
      const missed=lessons.filter(l=>l.day<=today&&(l.state==='Planned'&&l.day<today||l.state==='Cancelled'&&!l.original));
      const gaps=units.filter(u=>u.published&&u.done<u.target);
      const taught=lessons.filter(l=>l.state==='Completed');
      tools=['Missed lessons','Syllabus gaps','Learning checks'].map(k=>btn('continuity:'+k,k,k===continuity)).join('');
      if(continuity==='Missed lessons'){
        tools+='<p>Overdue lessons need confirmation. A substitute may have taught the class.</p>';
        empty='No overdue lessons or past cancellations.';
        cards=missed.map(l=>{
          const pending=l.state==='Planned',done=l.recovery==='Completed';
          const tag=pending?'Verify delivery':done?'Recovered':l.recovery?'Recovery planned':l.reason?'Missed':'Cancelled';
          return card(l.topic,tag,'<p>'+esc(l.day)+' / P'+l.period+' / '+esc(l.name)+'</p>'+
            (l.reason?'<p>'+esc(l.reason)+'</p>':'')+
            (l.recovery?'<p>Compensatory class: '+esc(l.recoveryDay)+'</p>':line(pending?
              btn('complete:'+l.id,'Record completion')+btn('miss:'+l.id,'Mark missed',true):
              data.today>data.end?'Academic year ended':btn('recover:'+l.id,'Plan compensatory class',true))));
        });
      }else if(continuity==='Syllabus gaps'){
        empty='No remaining periods in published units.';
        cards=gaps.map(u=>{
          const remaining=u.target-u.done;
          const scheduled=lessons.filter(l=>l.unit===u.id&&l.state==='Planned'&&l.day>=today).length;
          return card(u.title,u.due<today?'Overdue':'Due '+u.due,meter(u.done,u.target)+
            '<p>'+remaining+' periods remaining / '+u.planned+' planned (including overdue)</p>'+
            (x.manage?'<p>'+Math.max(0,remaining-scheduled)+' still to schedule</p>':'')+
            line(btn('continuity:Missed lessons','Review misses')+(teachers.length?btn('lesson:'+u.id,'Plan lesson',true):'')));
        });
      }else{
        empty='Record a completed lesson before checking learning.';
        tools+='<p>Latest check per lesson. '+taught.filter(l=>l.checks?.[0]?.support>0).length+' need follow-up; '+
          taught.filter(l=>!l.checks?.length).length+' not yet checked.</p>';
        cards=taught.map(l=>{
          const latest=l.checks?.[0];
          return card(l.topic,!latest?'Not checked':latest.support?'Follow-up needed':'No gaps reported',
            '<p>'+esc(l.day)+' / '+esc(l.name)+'</p>'+
            (latest?'<p>'+latest.support+' of '+latest.assessed+' need support</p><p>'+esc(latest.note)+'</p>'+
              '<details><summary>Check history</summary>'+l.checks.map(v=>'<p>'+esc(new Date(v.at).toLocaleDateString())+
              ': '+v.support+' / '+v.assessed+' need support. '+esc(v.note)+'</p>').join('')+'</details>':'')+
            line(btn('checkpoint:'+l.id,latest?'Record follow-up':'Check learning',true)));
        });
      }
    }else if(tab==='Lessons'){
      tools=['Active','Overdue','Completed','Cancelled'].map(k=>btn('filter:'+k,k,k===filter)).join('');
      empty='No matching lessons. Start from a published syllabus unit.';
      if(!teachers.length)tools+='<p>Assign a subject teacher to this section to plan lessons.</p>';
      cards=lessons.filter(l=>filter==='Active'?l.state==='Planned':filter==='Overdue'?l.state==='Planned'&&l.day<today:l.state===filter)
        .map(l=>card(l.topic,l.day+' / Period '+l.period,'<p>'+esc(units.find(u=>u.id===l.unit)?.title)+' / '+esc(l.name)+'</p><p>'+
          esc(l.activity)+'</p>'+(l.original?'<p>Compensatory class</p>':'')+(l.reflection?'<p>Reflection: '+esc(l.reflection)+'</p>':'')+
          (l.reason?'<p>Missed: '+esc(l.reason)+'</p>':'')+
          (l.state==='Planned'?line((l.day<=today?btn('complete:'+l.id,'Record completion',true)+btn('miss:'+l.id,'Mark missed'):'')+btn('cancel:'+l.id,'Cancel lesson')):'')));
    }else{
      tools='<p>All subjects and sections for this campus and academic year. Cancelled lessons are excluded.</p>';
      empty='No teacher plans recorded yet.';
      cards=progress.map(p=>p.total?card(p.name,Math.floor(p.completed*100/p.total)+'% delivered',
        meter(p.completed,p.total)+'<p>'+p.completed+' of '+p.total+' lessons completed</p><p>'+p.overdue+' overdue</p><small>Last taught: '+esc(p.latest||'None')+'</small>'):
        card(p.name,'No plans','<p>No active or completed lessons this year.</p>'));
    }
    page=Math.min(page,Math.max(0,Math.ceil(cards.length/18)-1));
    content.hidden=false;
    content.innerHTML='<h3>'+tab+'</h3>'+line(tools)+(cards.length>18?line((page?btn('prev','Previous'):'')+' Page '+(page+1)+
      (cards.length>(page+1)*18?btn('next','Next'):'')):'')+'<div class="bookGrid">'+(cards.slice(page*18,page*18+18).join('')||'<p>'+empty+'</p>')+'</div>';
  }
  function engagementOverview(){
    if(!monitoring.length)return '';
    const sum=k=>monitoring.reduce((n,r)=>n+r[k],0);
    const attention=new Set(monitoring.filter(r=>r.pending||r.unlinked||r.overdue||r.received<r.expected).map(r=>r.student));
    const due=sum('due'),timely=sum('timely');
    return '<details class="entry"><summary>Parent engagement / '+attention.size+' students to review</summary>'+
      '<p>Open plans: '+sum('received')+' of '+sum('expected')+' parent acknowledgements. '+
      monitoring.filter(r=>r.unlinked).length+' plans without an eligible parent.</p>'+
      '<p>Practice due before today: '+(due?timely+' of '+due+' on time ('+Math.round(100*timely/due)+'%)':'None')+
      ' / '+sum('late')+' late / '+sum('overdue')+' overdue</p>'+
      roster.filter(r=>attention.has(r.id)).map(r=>{
        const rows=monitoring.filter(m=>m.student===r.id);
        return line(btn('engagement:'+r.id,r.name)+'<span>'+[rows.some(m=>m.pending)&&'Follow-up due',
          rows.some(m=>m.unlinked)&&'Check parent link',rows.some(m=>m.received<m.expected)&&'Awaiting acknowledgement',
          rows.some(m=>m.overdue)&&'Practice overdue'].filter(Boolean).join(' / ')+'</span>');
      }).join('')+'</details>';
  }
  function homePanel(p){
    const {ack=[],practice=[],feedback=[]}=p,parent=support.parent;
    const active=practice.filter(t=>!t.withdrawn),done=active.filter(t=>t.finished).length;
    const date=v=>esc(new Date(v).toLocaleDateString());
    if(family&&!parent&&!practice.length)return '';
    const m=!family&&monitoring.find(r=>r.plan===p.id);
    return '<h4>Home practice</h4>'+
      (m?'<p>'+(m.unlinked?'Check parent link':m.received+' of '+m.expected+' parent acknowledgements')+
        (m.contacted?' / Last contact: '+date(m.contacted):'')+'</p>'+
        (m.pending?line('<strong>Follow-up due</strong>'+btn('contacted:'+p.id,'Log follow-up')):''):'')+
      (parent?(ack.length?'<p>Acknowledged on '+date(ack[0].at)+'</p>':p.closed?'<p>Not acknowledged</p>':btn('acknowledge:'+p.id,'Acknowledge plan',true)):
        family||m?'':'<p>Parent acknowledgements: '+ack.length+'</p>')+
      (active.length?'<p>'+done+' of '+active.length+' completed</p>'+meter(done,active.length):'<p>No active practice assigned.</p>')+
      practice.map(t=>'<div class="entry"><strong>'+esc(t.due)+' / '+
        (t.withdrawn?'Withdrawn':t.finished?'Completed '+date(t.finished):t.due<data.today?'Overdue':'Pending')+
        '</strong><p>'+esc(t.note)+'</p>'+(!p.closed&&!t.finished&&(parent||!family)?
          btn((parent?'practiceDone':'withdrawPractice')+':'+p.id+':'+t.id,parent?'Mark complete':'Withdraw'):'')+'</div>').join('')+
      (feedback.length?'<h4>Parent feedback</h4>'+feedback.map(f=>'<p>'+date(f.at)+' / '+esc(f.note)+'</p>').join(''):'')+
      (!p.closed&&(parent||!family)?line(btn((parent?'parentFeedback':'homePractice')+':'+p.id,parent?'Send feedback':'Assign practice')):'');
  }
  function modal(title,html,button,fn){
    $('save').hidden=false;
    $('heading').textContent=title;$('scope').textContent=$('context').textContent;
    if(tab==='Interventions'&&!family)$('scope').textContent+=' / '+$('supportStudent').selectedOptions[0].text;
    $('bookFields').innerHTML=html;$('save').textContent=button;submit=fn;dialog.showModal();
  }
  async function save(action,p){
    await api(action,p);
    if(action==='lesson'||action==='recover'){tab='Lessons';filter='Active';page=0;}
    if(action==='miss'){tab='Continuity';continuity='Missed lessons';page=0;}
    await load();$('bookStatus').textContent='Saved.';
  }
  function intervention(op,id,lesson,suggestion){
    const p=support.plans.find(r=>r.id===id);
    const numeric='type="number" min="0" max="100"';
    const dates='type="date" min="'+(data.start>data.today?data.start:data.today)+'" max="'+data.end+'"';
    const shared='<p>Shared with the student and linked parents. Do not include private notes.</p>';
    const commit=async values=>{
      const result=await api(op,{...values,student:selectedStudent,id:p?.id,version:p?.version,lesson});
      await load();
      $('bookStatus').textContent=family||op==='contacted'?'Saved.':result.notified?'Saved. Parent updates queued: '+result.notified+'.':'Saved. No eligible parent alerts queued.';
    };
    if(op==='contacted')return modal('Log follow-up',esc(p.details.topic)+'<p>Confirm you followed up on the flagged items. Parent responses and practice status will not change.</p>','Confirm',()=>commit({}));
    if(op==='acknowledge')return modal('Acknowledge plan',esc(p.details.topic)+'<p>I have read this improvement plan.</p>','Confirm',()=>commit({}));
    if(op==='parentFeedback')return modal('Parent feedback','<p>Only you and authorized planning staff can read this.</p>'+
      note('feedback','What helped or was difficult?','',1000),'Send feedback',commit);
    if(op==='homePractice')return modal('Assign home practice',shared+note('instructions','Instructions','',1000)+
      input('due','Due date','',dates),'Assign',commit);
    if(op==='practiceDone'||op==='withdrawPractice')return modal(op==='practiceDone'?'Mark complete':'Withdraw practice',
      esc(p.practice.find(t=>t.id===lesson).note),'Confirm',()=>commit({task:lesson}));
    if(op==='intervene'){
      const gap=suggestion||support.gaps[id];
      return modal('New improvement plan',shared+input('topic','Learning gap',gap?.topic)+note('goal','Improvement goal and practice plan',gap?.goal)+
        input('baseline','Baseline (%)',gap?.percent,numeric)+input('target','Target (%)',gap?.target??Math.max(80,(gap?.percent||0)+1),numeric)+
        input('due','Review by','',dates),'Share plan',v=>commit({...v,baseline:Number(v.baseline),target:Number(v.target)}));
    }
    if(op==='remedial'){
      const periods=data.periods.map(s=>['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][s.day]+' P'+s.period+' '+s.start);
      return modal('Remedial lesson / '+p.details.topic,shared+'<p>'+esc(periods.join(', ')||'Check class availability.')+'</p>'+
        select('teacher','Teacher',data.teachers)+input('day','Date','',dates)+
        input('period','Period','','type="number" min="1" max="20"')+note('activity','Guided activity'),
        'Schedule lesson',v=>commit({...v,period:Number(v.period)}));
    }
    if(op==='review')return modal('Progress / '+p.details.topic,shared+input('score','Score (%)','',numeric)+
      note('feedback','Feedback and next steps'),lesson?'Complete and assess':'Share progress',v=>commit({...v,score:Number(v.score)}));
    const title=op==='resolve'?'Close as achieved':'Cancel remedial lesson';
    modal(title,esc(p.details.topic)+shared,title,()=>commit({}));
  }
  function act(op,id,lesson){
    if(op==='contacted')return intervention(op,id);
    if(op==='engagement'){
      selectedStudent=id;page=0;
      return loadSupport().then(render);
    }
    if(op==='balance'){
      const min=data.today>data.start?data.today:data.start;
      return modal('Balance unassigned cases','<p>Assign up to 50 cases, starting with escalations and earlier review dates. Existing assignments will not change.</p>'+
        input('due','First follow-up date','','type="date" min="'+min+'" max="'+data.end+'"'),'Preview assignments',async ({due})=>{
          const {assignments,fingerprint}=await api('balance',{due});
          modal('Confirm '+assignments.length+' assignments','<p>First follow-up: '+esc(due)+'</p>'+
            assignments.map(r=>'<p class="entry">'+esc(r.name)+' to '+esc(r.counsellor)+'</p>').join(''),
            'Confirm assignments',async()=>{
              const result=await api('balance',{due,confirm:fingerprint});
              dialog.close();
              await loadBoard('Open',1);
              $('bookStatus').textContent=result.assigned+' cases assigned.';
            });
        });
    }
    if(op==='tab'&&id==='Student Support')return loadBoard('Open',1);
    if(op==='queue')return loadBoard(id,1);
    if(op==='queuePrev'||op==='queueNext')return loadBoard(caseFilter,casePage+(op==='queueNext'?1:-1));
    if(op==='case')return openCase(id);
    if(op==='tab'&&id==='Early support')return api('risk').then(result=>{
      early=result;tab=id;page=0;onlyFlagged=early.reviews.some(r=>r.count);render();
    });
    if(op==='flagged'||op==='everyone'){onlyFlagged=op==='flagged';page=0;return render();}
    if(op==='observe'){
      const choices=items=>items.map(name=>({id:name,name}));
      return modal('Check-in / '+early.reviews.find(r=>r.id===id).name,
        '<p>Record an observed classroom activity. One check per area per day. Staff only.</p>'+
        input('day','Observation date',early.end,'type="date" min="'+early.from+'" max="'+early.end+'"')+
        select('area','Area',choices(['Participation','Collaboration','Self-regulation']))+
        select('outcome','Observed participation',choices(['Independent','Needs support'])),'Record check-in',
        v=>save('observe',{...v,student:id}));
    }
    if(op==='suggest'||op==='studentPlans'){
      const signal=early.reviews.find(r=>r.id===id).signals[lesson];
      selectedStudent=id;
      return loadSupport().then(()=>{
        if(id!==selectedStudent)throw Error('Enrolment changed. Refresh and try again.');
        tab='Interventions';page=0;render();
        if(op==='suggest'){
          const topic=signal.source+' support';
          if(support.plans.some(p=>!p.closed&&p.details.topic.toLowerCase()===topic.toLowerCase())){
            $('bookStatus').textContent='An active plan already exists. Review its progress below.';
            return;
          }
          intervention('intervene',null,null,{topic,goal:signal.goal,percent:signal.score,target:signal.target});
        }
      });
    }
    if(['intervene','review','remedial','cancelRemedial','resolve','acknowledge','parentFeedback','homePractice','practiceDone','withdrawPractice'].includes(op))return intervention(op,id,lesson);
    if(op==='tab'&&id==='Interventions')return loadSupport().then(()=>{tab=id;page=0;render();});
    if(op==='refresh')return load(data?'':'school');
    if(op==='dismiss')return dialog.close();
    if(op==='continuity'){continuity=id;page=0;return render();}
    if(op==='tab'||op==='filter'){
      if(op==='tab')tab=id;else filter=id;
      page=0;return render();
    }
    if(op==='prev'||op==='next'){page+=op==='prev'?-1:1;return render();}
    const u=data.units.find(r=>r.id===id),l=data.lessons.find(r=>r.id===id);
    const date='type="date" min="'+data.start+'" max="'+data.end+'"';
    const change={id,version:(u||l)?.version};
    if(op==='miss')return modal('Missed / '+l.topic,note('reason','Why was the lesson missed? Do not include personal details.'),
      'Mark missed',v=>save(op,{...change,...v}));
    if(op==='checkpoint')return modal('Learning check / '+l.topic,
      input('assessed','Students assessed',l.checks?.[0]?.assessed,'type="number" min="1" max="5000"')+
      input('support','Students needing support','','type="number" min="0" max="5000"')+
      note('note','Evidence and next steps (no student names)'),'Record check',
      v=>save(op,{...change,note:v.note,assessed:Number(v.assessed),support:Number(v.support)}));
    if(op==='recover'){
      const periods=data.periods.map(s=>['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][s.day]+' P'+s.period+' '+s.start);
      return modal('Compensatory class / '+l.topic,'<p>Original: '+esc(l.day)+' / P'+l.period+'</p>'+
        '<p>'+esc(periods.length?'Use an available subject period: '+periods.join(', '):'Check class availability before scheduling.')+'</p>'+
        select('teacher','Teacher',data.teachers,l.teacher)+input('day','Recovery date','','type="date" min="'+data.today+'" max="'+data.end+'"')+
        input('period','Period','','type="number" min="1" max="20"')+note('activity','Recovery activities and assessment',l.activity),
        'Schedule class',v=>save(op,{...change,...v,period:Number(v.period)}));
    }
    if(op==='unit')return modal(u?'Edit unit':'Add syllabus unit',input('title','Unit title',u?.title)+
      note('objective','Learning objective',u?.objective)+input('target','Target periods',u?.target||1,'type="number" min="1" max="500"')+
      input('due','Target completion',u?.due,date),'Save draft',v=>save(op,{...v,...change,target:Number(v.target)}));
    if(op==='lesson'){
      const periods=(data.periods||[]).map(s=>['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][s.day]+' P'+s.period+' '+s.start);
      return modal('Plan lesson / '+u.title,lessonFields(data.teachers,date,periods),'Plan lesson',
        v=>save(op,{...v,unit:id,period:Number(v.period)}));
    }
    if(op==='complete')return modal('Complete / '+l.topic,note('reflection','Learning outcome and follow-up (staff only)'),
      'Record completion',v=>save(op,{...change,...v}));
    const title={publish:'Publish unit',remove:'Delete draft',cancel:'Cancel lesson'}[op];
    modal(title,esc(u?.title||l.topic)+(op==='publish'?'<p>Publishing fixes the target and makes the unit visible to linked families.</p>':''),title,()=>save(op,change));
  }
  form.onsubmit=e=>{e.preventDefault();if(submit)run(()=>submit(Object.fromEntries(new FormData(form))));};
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{if(!dialog.open){submit=null;$('bookFields').replaceChildren();}};
  $('books').onclick=e=>{const op=e.target.closest('[data-op]')?.dataset.op;if(op)run(()=>act(...op.split(':')));};
  content.onchange=e=>{
    if(e.target.id!=='supportStudent')return;
    const next=e.target.value;
    e.target.value=selectedStudent;
    run(async()=>{
      const result=await api('interventions',{student:next});
      selectedStudent=next;support=result;page=0;render();
    });
  };
  controls.forEach(k=>field(k).onchange=()=>{page=0;run(()=>load(k));});
  window.addEventListener('gg:ward-changed',()=>{
    if(!family||student===ward())return;
    epoch++;busy=false;page=0;run(()=>load('school'));
  });
  await run(async()=>{
    const out=await api('schools');family=out.family;
    fill('school',out.schools,shell.getActiveProfile()?.tenantId);
    await load('school');
  });
})();

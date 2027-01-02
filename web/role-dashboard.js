window.GGDashboard=function(root,attendance,loadAttendance,projection,syncedAt){
  'use strict';
  const shell=window.GGShell;
  const names={lessons:"Today's lessons",homework:'Homework due',students:'Active students',library:'Books on loan',
    fees:'Outstanding invoices',routes:'Assigned routes',attendance:'Attendance insights',inbox:'Unread notifications',shortcuts:'Pinned pages'};
  const targets={lessons:'planning',homework:'homework_parent',students:'students',library:'manage_library',fees:'fees_collections',
    routes:'transport',attendance:'attendance_compliance',inbox:'notifications_communication'};
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const button=(id,label)=>'<button class="pill" type="button" id="'+id+'">'+label+'</button>';
  const option=(id,label)=>'<option value="'+esc(id)+'">'+esc(label)+'</option>';
  const $=id=>document.getElementById(id);
  let generation=0,links,model,campus,dialog,unread;
  let offset=0,loadedDay,timer,expiryTimer,lastCheck=0,savedView=false;
  const zone='Asia/Kolkata';
  const dateKey=new Intl.DateTimeFormat('sv-SE',{timeZone:zone});
  const calendar=new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric',timeZone:zone});
  const dueDate=new Intl.DateTimeFormat(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:zone});
  const hour=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:zone});
  const now=()=>new Date(Date.now()+offset);
  const canAct=key=>model.current.actions.includes(key)&&links.has(key);
  const visible=key=>model.current.widgets.includes(key)&&links.has(targets[key]);
  const lessonName=p=>[p.subject,p.course,p.section,p.topic,p.room,p.substitute?'Cover':''].filter(Boolean).join(' · ');
  const periodKey=p=>encodeURIComponent([p.day,p.sectionId,p.subjectId,p.period].join(':'));
  const periodTime=(p,time)=>Date.parse(p.day+'T'+time+':00+05:30');
  function phase(p,time){
    if(!p.start||!p.end||p.phase==='Completed')return p.phase;
    return time<periodTime(p,p.start)?'Upcoming':time<periodTime(p,p.end)?'Now':'Earlier';
  }
  function sessionLinks(p){
    const query=new URLSearchParams({institutionId:shell.getActiveProfile().tenantId,
      section:p.sectionId,date:p.day,period:String(p.period)});
    const take=canAct('attendance_take')?'<a class="pill" href="./attendance_take.html?'+esc(query)+'">Take attendance</a>':'';
    const add=canAct('manage_homework')?'<a class="pill" href="./manage_homework.html?new=1&amp;period='+periodKey(p)+'">Add homework</a>':'';
    return take+add;
  }
  function updateContext(){
    if(projection&&!root.isConnected)return;
    if(!model||!$('rhGreeting')||document.hidden)return;
    const time=now();
    if(dateKey.format(time)!==loadedDay){
      if(dialog?.open)dialog.addEventListener('close',()=>{if(model)updateContext();},{once:true});
      else if(projection)location.reload();
      else load();
      return;
    }
    const h=Number(hour.format(time));
    const name=String(shell.getActiveProfile()?.name||'').trim().split(/\s+/)[0];
    $('rhGreeting').textContent=(h<12?'Good morning':h<17?'Good afternoon':'Good evening')+
      (name&&/\p{L}/u.test(name)?', '+name:'');
    const periods=(model.periods||[]).filter(p=>p.day===loadedDay);
    const rows=periods.map(p=>({...p,state:phase(p,time)}));
    rows.forEach((p,i)=>{const status=$('rhPhase'+i);if(status)status.textContent=p.state;});
    const next=rows.filter(p=>p.start&&p.end&&['Now','Upcoming'].includes(p.state))
      .sort((a,b)=>a.start.localeCompare(b.start))[0];
    const focus=$('rhFocus');
    let title='',detail='',actions='';
    let art='register';
    if(next&&(visible('lessons')||['timetable','planning','attendance_take','manage_homework'].some(canAct))){
      art=/\b(math|maths|mathematics|algebra|geometry|fractions)\b/i.test([next.subject,next.topic].join(' '))?'maths':'study';
      const current=next.state==='Now';
      const mins=Math.ceil((periodTime(next,current?next.end:next.start)-time.getTime())/60000);
      title=(current?'In class · '+mins+' min left':'Next class in '+mins+' min');
      detail=[next.start+' – '+next.end,'Period '+next.period,lessonName(next)].filter(Boolean).join(' · ');
      actions=sessionLinks(next);
    }else{
      const {fees,library,homework,routes,lessons,approvals}=model.data;
      if(visible('homework')||visible('lessons')||visible('library'))art='study';
      const insights=[];
      function suggest(key,text){
        if(!visible(key))return;
        const item=links.get(targets[key]);
        insights.push('<a class="rh-insight" href="'+esc(item.href)+'">'+esc(text)+'</a>');
      }
      if(approvals?.count>0&&canAct('workflow_approvals')){
        insights.push('<a class="rh-insight" href="./workflow_approvals.html?source=tasks&amp;status=PENDING">'+
          esc(approvals.count)+(approvals.count===1?' staff change awaiting review':' staff changes awaiting review')+'</a>');
      }
      if(routes?.count>0)suggest('routes',routes.active?routes.active+(routes.active===1?' trip':' trips')+' in progress':'View assigned routes ('+routes.count+')');
      if(homework?.count>0&&Date.parse(homework.next)>time)suggest('homework','Homework due '+dueDate.format(new Date(homework.next)));
      if(fees?.overdue>0)suggest('fees',fees.overdue+' overdue '+(fees.overdue===1?'invoice':'invoices'));
      if(library?.overdue>0)suggest('library',library.overdue+' overdue '+(library.overdue===1?'loan':'loans'));
      if(lessons?.count>0)suggest('lessons',lessons.completed+' of '+lessons.count+' lessons completed');
      const count=$('metric-inbox')?.textContent;
      if(parseInt(count,10)>0)suggest('inbox',count+' unread '+(projection?'message':'notification')+(count==='1'?'':'s'));
      if(insights.length){title='For your attention';actions=insights.slice(0,3).join('');}
      else if(['PARENT','STUDENT'].includes(shell.getActiveProfile().roleCode)&&!model.studentId&&
        model.current.widgets.some(k=>['homework','fees'].includes(k))){
        title='Choose a student';detail='Select a student to see their updates.';
      }else if(model.current.actions.some(canAct)){
        title='Today’s work';
        if(rows.some(p=>p.start&&p.end)&&canAct('timetable'))detail='No more timed classes on today’s schedule.';
        else if(visible('homework')&&homework?.count===0)detail='No homework due in the next seven days.';
        else if(visible('routes')&&routes?.count===0)detail='No active routes assigned.';
        else if(visible('fees')&&fees?.count===0)detail='No outstanding invoices for the current academic year.';
        else if(visible('library')&&library?.overdue===0)detail='No overdue loans.';
        else if(canAct('workflow_approvals')&&approvals?.count===0)detail='No pending qualification or experience changes.';
        else title='';
      }
    }
    if(title&&!projection)actions+='<a class="rh-today" href="#tasks">Open tasks</a>';
    focus.hidden=!title;
    focus.dataset.art=art;
    $('rhFocusTitle').textContent=title;
    $('rhFocusDetail').textContent=detail;
    // Do not replace focused buttons when only the countdown changes.
    if(focus.dataset.actions!==actions){
      $('rhFocusActions').innerHTML=actions;
      focus.dataset.actions=actions;
    }
    clearTimeout(timer);
    timer=setTimeout(updateContext,60050-time.getTime()%60000);
  }
  const label=key=>names[key]||links.get(key)?.label||key.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
  const link=key=>{
    const item=links.get(key);
    return item?'<a class="rh-link" href="'+esc(item.href)+'"><svg aria-hidden="true" viewBox="0 0 24 24">'+
      (item.icon||'<path d="M4 11h12l-4-4 2-2 7 7-7 7-2-2 4-4H4z"/>')+'</svg>'+esc(item.label)+'</a>':'';
  };
  async function api(action,fields={},header){
    const p=shell.getActiveProfile();
    const response=await fetch(shell.api('/dashboard/'+action),{method:'POST',cache:'no-store',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json',...(header?{'X-GG-Rows':header}:{})},
      body:JSON.stringify({institutionId:p.tenantId,profileId:p.profileId,...fields})});
    const out=await response.json().catch(()=>null);
    if(!response.ok||!out?.ok)throw Object.assign(Error(out?.error||'Unable to load the dashboard. Please retry.'),
      {denied:response.status>=400&&response.status<500&&![408,429].includes(response.status)});
    return out;
  }
  function metric(key,prefix='metric'){
    const item=links.get(targets[key]);
    if(!item&&!projection)return '';
    const data=model.data[key];
    let value=data?.count,detail=item?'Open '+item.label:'';
    if(key==='inbox'){
      if(projection&&projection.messageCount==null)return '';
      value=projection?projection.messageCount:unread??($('inboxBell')?.hidden?undefined:$('inboxBell')?.querySelector('b')?.textContent);
      detail=projection?'Open messages':'Open inbox';
    }else if(!data)return '';
    else if(key==='routes')detail=data.active+' in progress';
    else if(key==='lessons')detail=data.completed+' completed';
    else if(key==='fees'||key==='library')detail=data.overdue+' overdue';
    else if(key==='homework')detail=data.next?'Next due '+dueDate.format(new Date(data.next)):'Next seven days';
    const tag=item?'a':'article';
    return `<${tag} class="dash-card rh-metric" ${item?'href="'+esc(item.href)+'"':''}><span>${esc(names[key])}</span>
      <strong id="${prefix}-${key}">${esc(value??'–')}</strong><span>${esc(detail)}</span></${tag}>`;
  }
  function render(){
    const actions=model.current.actions.map(link).join('');
    const periods=(model.periods||[]).filter(p=>p.day===loadedDay).map((p,i)=>{
      const title=[p.start,'Period '+p.period,lessonName(p)].filter(Boolean).join(' · ');
      return '<div class="work-line"><strong>'+esc(title)+'</strong><span id="rhPhase'+i+'">'+esc(p.phase)+'</span>'+sessionLinks(p)+'</div>';
    }).join('');
    const daily=$('dailyActions')||document.createElement('section');
    daily.innerHTML=(actions?'<div class="rh-actions">'+actions+'</div>':'')+
      (periods?'<h3>Today’s lessons</h3>'+periods:'')+
      '<div class="rh-grid">'+model.current.widgets.filter(k=>['fees','homework','routes','library'].includes(k))
        .map(k=>metric(k,'daily')).join('')+'</div>';
    const quickLinks=new Set(model.current.actions.map(key=>links.get(key)?.href));
    const pinned=[...document.querySelectorAll('[data-nav-parent="group::Pinned"] a')]
      .filter(a=>!quickLinks.has(a.getAttribute('href'))).map(a=>
      '<a class="pill" href="'+esc(a.getAttribute('href'))+'">'+esc(a.querySelector('.nav-label')?.textContent||a.textContent.trim())+'</a>').join('');
    const cards=model.current.widgets.map(key=>{
      if(key==='shortcuts')return pinned?'<article class="dash-card rh-wide"><h3>Pinned pages</h3><div class="rh-row">'+pinned+'</div></article>':'';
      if(key==='attendance'&&projection&&model.data.attendance){
        const a=model.data.attendance;
        return '<details class="dash-card rh-wide"><summary>Attendance insights · '+esc(a.month)+'</summary>'+
          '<p>'+esc(a.marked)+' of '+esc(a.expected)+' expected entries recorded · '+esc(a.sessions)+' sessions</p></details>';
      }
      if(key==='attendance')return links.has('attendance_compliance')?
        '<article class="dash-card rh-wide rh-row"><h3>Attendance insights</h3>'+button('rhAttendance','Show analytics')+'</article>':'';
      return metric(key);
    }).join('');
    root.innerHTML=`<article class="dash-card rh-head">
      <div class="rh-row"><div><small>${esc(calendar.format(now()))}</small>
        <h2 id="rhGreeting"></h2>
        ${model.student?'<strong>'+esc(model.student)+'</strong>':''}</div>
        <button id="rhOptions" type="button" aria-haspopup="dialog" aria-label="Dashboard options" class="pill">&hellip;</button>
        <div class="rh-row rh-tools">${model.campuses.length>1?'<select aria-label="Dashboard campus" id="rhCampus">'+model.campuses.map(x=>option(x.id,x.name)).join('')+'</select>':''}
        ${button('rhEdit','Personalize')}${model.canManage?button('rhAssign','Assign dashboards'):''}${button('rhRefresh','Refresh')}</div>
      </div>
      <section id="rhFocus" aria-labelledby="rhFocusTitle" hidden>
        <div><h3 id="rhFocusTitle"></h3><p id="rhFocusDetail"></p></div>
        <div id="rhFocusActions"></div>
      </section>
      ${actions?'<h3>Quick actions</h3><div class="rh-actions">'+actions+'</div>':''}
      ${!actions&&!cards&&!savedView?'<p>Choose shortcuts with Personalize.</p>':''}
      <p id="rhError" role="status"></p></article>
      <div class="rh-grid">${cards}</div>`;
    updateContext();
    if(projection&&periods){
      const work=document.createElement('article');
      work.className='dash-card';
      work.innerHTML='<h3>Today’s lessons</h3>'+periods;
      root.append(work);
    }
    if(savedView){
      for(const id of ['rhCampus','rhAssign','rhAttendance'])$(id)?.remove();
      $('rhOptions').onclick=e=>shell.mobileActions(e.currentTarget,'Dashboard options',[
        ...(projection?.personalize?[['rhEdit','Personalize']]:[]),['rhRefresh','Refresh']]);
      if(projection?.personalize)$('rhEdit').onclick=()=>editor();
      else $('rhEdit')?.remove();
      $('rhRefresh').onclick=()=>shell.networkUnavailable()?location.reload():load();
      return;
    }
    if($('rhCampus')){
      $('rhCampus').value=model.campusId;
      $('rhCampus').onchange=e=>{campus=e.target.value;load();};
    }
    $('rhRefresh').onclick=()=>load();
    $('rhOptions').onclick=e=>window.GGShell.mobileActions(e.currentTarget,'Dashboard options',[
      ['rhEdit','Personalize'],['rhAssign','Assign dashboards'],['rhRefresh','Refresh']
    ]);
    $('rhEdit').onclick=()=>editor();
    if($('rhAssign'))$('rhAssign').onclick=async e=>{
      const v=generation;e.target.disabled=true;
      try{const config=await api('assignments');if(v===generation)editor(config);}
      catch(error){if(v===generation)$('rhError').textContent=error.message;}
      finally{e.target.disabled=false;}
    };
    if($('rhAttendance'))$('rhAttendance').onclick=async e=>{
      const btn=e.target;
      const hide=attendance.classList.toggle('hidden');
      btn.textContent=hide?'Show analytics':'Hide analytics';
      btn.setAttribute('aria-expanded',String(!hide));
      if(!hide){
        btn.disabled=true;
        try{await loadAttendance(model.campusId);}
        catch{$('rhError').textContent='Unable to load attendance.';}
        finally{btn.disabled=false;}
      }
    };
  }
  function editor(config){
    const manage=!!config;
    const d=dialog=document.createElement('dialog');
    d.id='rhEditor';d.className='dash-card';d.setAttribute('aria-labelledby','rhTitle');
    d.innerHTML=`<div class="rh-row"><h2 id="rhTitle">${manage?'Assign dashboards':'Personalize dashboard'}</h2>${button('rhClose','Close')}</div>
      ${manage?`<div class="rh-fields">
        <label>Role<select id="rhRole">${config.roles.map(r=>option(r.code,r.name)).join('')}</select></label>
        <label>Scope<select id="rhScope">${config.school?option('','Entire institution'):''}${config.campuses.map(c=>option(c.id,c.name)).join('')}</select></label>
        <label>Start from<select id="rhPreset"><option value="">Current layout</option>${Object.keys(config.templates).map(t=>option(t,t)).join('')}</select></label>
        </div><p>Users see only permitted features. Saving replaces this role’s layout and resets personal edits for this scope.</p>`:
        '<p>Choose widgets and up to eight quick actions. Use the arrows to change their order.</p>'}
      <div id="rhChoices"></div>
      <footer><p role="status" id="rhFeedback"></p><div class="rh-row">${button('rhReset',manage?'Remove override':'Restore defaults')}${button('rhSave',manage?'Save assignment':'Save dashboard')}</div></footer>`;
    (projection?root:document.body).append(d);
    d.onclose=()=>d.remove();
    $('rhClose').onclick=()=>d.close();
    let pool,layout;
    function draw(){
      $('rhChoices').innerHTML=['widgets','actions'].map(type=>{
        const chosen=layout[type],items=[...chosen,...pool[type].filter(k=>!chosen.includes(k))];
        return '<fieldset><legend>'+(type==='widgets'?'Widgets':'Quick actions')+'</legend>'+items.map((key,i)=>{
          const active=chosen.includes(key);
          return `<div data-type="${type}" data-item="${key}"><label><input type="checkbox" ${active?'checked':''}> ${esc(label(key))}</label>
            ${active?[-1,1].map(dir=>`<button class="pill" data-move="${dir}" aria-label="Move ${esc(label(key))} ${dir<0?'up':'down'}" ${i+dir<0||i+dir>=chosen.length?'disabled':''}>${dir<0?'↑':'↓'}</button>`).join(''):''}</div>`;
        }).join('')+'</fieldset>';
      }).join('');
    }
    function select(){
      let initial=model.current;
      pool={...model.available,actions:model.available.actions.filter(k=>links.has(k)||projection&&model.current.actions.includes(k))};
      if(manage){
        const role=config.roles.find(r=>r.code===$('rhRole').value);
        pool=role.pool;
        const own=config.assignments.find(r=>r.roleCode===role.code&&r.campusId===($('rhScope').value||null));
        const inherited=config.assignments.find(r=>r.roleCode===role.code&&!r.campusId);
        initial=config.templates[$('rhPreset').value]||own?.layout||inherited?.layout||config.templates[role.template];
        $('rhReset').disabled=!own;
        $('rhFeedback').textContent=own?'Override assigned':inherited?'Using institution layout':'Default: '+role.template;
      }
      layout={widgets:initial.widgets.filter(k=>pool.widgets.includes(k)),actions:initial.actions.filter(k=>pool.actions.includes(k))};
      draw();
    }
    if(manage){
      $('rhRole').onchange=$('rhScope').onchange=()=>{$('rhPreset').value='';select();};
      $('rhPreset').onchange=select;
    }
    $('rhChoices').onclick=e=>{
      const row=e.target.closest('[data-item]');
      if(!row||!e.target.matches('input,button'))return;
      const {type,item}=row.dataset,chosen=layout[type],i=chosen.indexOf(item);
      if(e.target.matches('input')){
        if(i>=0)chosen.splice(i,1);
        else if(type==='actions'&&chosen.length>=8){e.target.checked=false;$('rhFeedback').textContent='Choose up to eight actions.';return;}
        else chosen.push(item);
      }else{
        const j=i+Number(e.target.dataset.move);[chosen[i],chosen[j]]=[chosen[j],chosen[i]];
      }
      draw();d.querySelector('[data-type="'+type+'"][data-item="'+item+'"] input').focus();
    };
    async function save(reset){
      const value=reset?null:layout;
      const fields=manage?{roleCode:$('rhRole').value,campusId:$('rhScope').value||null}:
        {revision:model.revision,campusId:model.campusId,studentId:model.studentId};
      const controls=[...d.querySelectorAll('input,button,select')].filter(el=>!el.disabled);
      controls.forEach(el=>el.disabled=true);
      try{
        if(projection){
          if(value&&!value.widgets.length&&!value.actions.length)throw Error('Choose a widget or quick action.');
          await projection.personalize(value);
          if(!d.isConnected)return;
          d.close();
          model.current=value||model.defaults;
          render();
          $('rhError').textContent='Dashboard saved. Waiting to sync.';
          return;
        }
        await api(manage?'assign':'personal',{...fields,layout:value});
        if(!d.isConnected)return;
        d.close();await load();
        if($('rhError'))$('rhError').textContent=reset?'Defaults restored.':'Dashboard saved.';
      }catch(error){if(d.isConnected)$('rhFeedback').textContent=error.message;}
      finally{controls.forEach(el=>el.disabled=false);}
    }
    $('rhSave').onclick=()=>save(false);$('rhReset').onclick=()=>save(true);
    select();d.showModal();
  }
  function display(result,savedAt){
    savedView=!!savedAt;
    offset=projection?0:Date.parse(result.serverTime)-(savedAt||Date.now())||0;
    loadedDay=dateKey.format(now());
    model=result;
    if(savedView&&dateKey.format(new Date(result.serverTime))!==loadedDay){
      model={...result,data:{},periods:[]};
    }
    render();
    root.toggleAttribute('data-saved-view',savedView);
  }
  async function load(background=false){
    const quiet=background===true&&model&&!savedView&&shell.canOpen('dashboard');
    clearTimeout(expiryTimer);
    const v=++generation;
    if(!quiet){
      clearTimeout(timer);
      model=null;
      $('dailyActions').replaceChildren();
      dialog?.remove();attendance.classList.add('hidden');
      root.innerHTML='<p role="status">Loading dashboard...</p>';
    }
    if(!shell.canOpen('dashboard')){root.replaceChildren();return;}
    links=new Map(shell.dashboardLinks().map(x=>[x.key,x]));
    let sync;
    const active=()=>v===generation;
    const restore=()=>{
      if(!active()||!sync?.saved)return false;
      display(sync.saved,sync.savedAt);
      clearTimeout(expiryTimer);
      const expire=()=>{
        if(!active())return;
        const remaining=sync.savedAt+sync.lifetime-Date.now();
        if(remaining<=0)return load();
        expiryTimer=setTimeout(expire,Math.min(2147483647,remaining+10));
      };
      expire();
      return true;
    };
    try{
      lastCheck=Date.now();
      sync=await window.GGDashboardSync?.(campus,active);
      if(!active())return;
      const restored=!quiet&&restore();
      if(shell.networkUnavailable()){
        if(restored)return;
        throw Error('Connect to your school to refresh your dashboard.');
      }
      const role=shell.getActiveProfile()?.roleCode;
      const studentId=['PARENT','STUDENT'].includes(role)?shell.getActiveWard()?.studentId||undefined:undefined;
      const result=await api('landing',{campusId:campus,studentId},sync?.header());
      if(!active()||(sync&&!sync.valid()))return;
      if(quiet&&dialog?.open)return;
      if(sync){
        await sync.accept(result,value=>display(value));
      }else display(result);
      if(!active())return;
      clearTimeout(expiryTimer);
    }catch(error){
      if(!active()||(sync&&!sync.valid()))return;
      if(error.denied){
        dialog?.remove();
        attendance.classList.add('hidden');
        await sync?.deny();
      }
      else if(restore())return;
      if(!active())return;
      clearTimeout(timer);
      clearTimeout(expiryTimer);
      model=null;
      $('dailyActions').replaceChildren();
      root.innerHTML='<article class="dash-card"><p role="status">'+esc(error.message)+'</p>'+button('rhRetry','Retry')+'</article>';
      $('rhRetry').onclick=()=>{campus=undefined;shell.networkUnavailable()?location.reload():load();};
    }
  }
  if(projection){
    names.inbox='Unread messages';
    links=new Map(shell.dashboardLinks().map(x=>[x.key,x]));
    display(projection,syncedAt);
    return;
  }
  if(!shell.networkUnavailable())$('tasksLoadBtn').addEventListener('click',load);
  if(window.GGSync?.nativeRecords){
    let retry,checking=false,attempt=0;
    const delays=[5000,15000,30000,60000,120000];
    const schedule=()=>{
      clearTimeout(retry);
      if(shell.networkUnavailable()&&!document.hidden&&navigator.onLine&&attempt<delays.length)
        retry=setTimeout(()=>{attempt++;void recover();},delays[attempt]);
    };
    async function recover(){
      if(checking||document.hidden||!navigator.onLine||!shell.networkUnavailable())return;
      checking=true;
      clearTimeout(retry);
      try{
        if(await shell.recoverDashboard())return;
      }finally{checking=false;}
      schedule();
    }
    const resume=()=>{
      clearTimeout(retry);
      if(document.hidden||dialog?.open||!navigator.onLine)return;
      attempt=0;
      if(shell.networkUnavailable()){schedule();return;}
      if(Date.now()-lastCheck>60000||savedView)load(true);
    };
    schedule();
    window.addEventListener('gg:access-verified',recover);
    window.addEventListener('online',resume);
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('gg:reads-revoked',()=>{
      clearTimeout(retry);
      ++generation;
      clearTimeout(timer);
      clearTimeout(expiryTimer);
      model=null;
      dialog?.remove();
      root.replaceChildren();
      $('dailyActions')?.replaceChildren();
    });
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)clearTimeout(timer);else updateContext();
  });
  window.addEventListener('gg:ward-changed',()=>{campus=undefined;unread=undefined;load();});
  window.addEventListener('gg:inbox-count',e=>{
    if(e.detail.profileId!==shell.getActiveProfile()?.profileId)return;
    unread=e.detail.count;
    if($('metric-inbox'))$('metric-inbox').textContent=String(unread);
    updateContext();
  });
  load();
};

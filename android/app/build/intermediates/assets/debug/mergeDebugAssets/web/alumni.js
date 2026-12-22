(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const button=(op,name,primary=false)=>'<button type="button" class="pill'+(primary?' primary':'')+'" data-op="'+op+'">'+esc(name)+'</button>';
  const input=(name,label,type='text',attributes='maxlength="120"')=>'<label>'+label+'<input required type="'+type+'" name="'+name+'" '+attributes+'></label>';
  const note=(name,label)=>'<label>'+label+'<textarea required name="'+name+'" maxlength="1200"></textarea></label>';
  const select=(name,label,values)=>'<label>'+label+'<select name="'+name+'">'+values.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label>';
  const check=(name,label,on)=>'<label class="check"><input type="checkbox" name="'+name+'" '+(on?'checked':'')+'>'+label+'</label>';
  shell.mountPage({activeNav:'alumni',title:'Alumni & Careers',contentHtml:`
    <section class="schedule registry" id="careers">
      <article class="dash-card">
        <div class="tools"><h2>Alumni &amp; Careers</h2>${button('refresh','Refresh')}</div>
        <div class="tools"><label hidden>Institution<select id="school"></select></label>
          <label hidden>Campus<select id="campus"></select></label></div>
        <div id="profileSummary"></div><div class="tools" id="tabs"></div>
        <div class="tools" id="filters" hidden><span id="addRecord"></span>
          <label id="searchLabel">Search<input id="find" type="search" maxlength="100"></label>
          ${button('search','Search')}<small id="count" role="status"></small>${button('prev','Previous')}${button('next','Next')}</div>
        <p id="careerError" role="alert"></p>
      </article>
      <div class="board" id="board"></div>
      <dialog id="enrollDialog" aria-labelledby="heading"><form id="careerForm">
        <h3 id="heading"></h3><div id="fields"></div><p role="alert" id="issue"></p>
        <div class="tools">${button('dismiss','Back')}<button class="pill primary" id="save">Save</button></div>
      </form></dialog>
    </section>`});
  await shell.boot();
  const dialog=$('enrollDialog'),form=$('careerForm');
  let data,view='Opportunities',page=0,query='',submit,busy=false;
  async function api(op,extra={}){
    const response=await fetch(shell.api('/alumni/'+op),{method:'POST',cache:'no-store',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:$('school').value||undefined,campusId:$('campus').value||undefined,...extra})});
    const result=await response.json();
    if(!result.ok)throw Error(result.error||'Careers unavailable.');
    return result;
  }
  async function run(task){
    if(busy)return;
    busy=true;
    const fields=[$('school'),$('campus'),$('save')];
    fields.forEach(f=>f.disabled=true);
    $('issue').textContent=$('careerError').textContent='';
    try{await task();}
    catch(e){$(dialog.open?'issue':'careerError').textContent=e.message;}
    finally{busy=false;fields.forEach(f=>f.disabled=false);}
  }
  function fill(id,rows,chosen){
    $(id).replaceChildren(...rows.map(r=>new Option(r.name,r.id,false,r.id===chosen)));
    $(id).parentElement.hidden=rows.length<2;
    if(!rows.length)throw Error('No linked '+(id==='school'?'institution':'campus')+' available.');
  }
  function modal(title,html,caption,fn){
    $('heading').textContent=title;$('fields').innerHTML=html;
    $('save').textContent=caption;submit=fn;dialog.showModal();dialog.scrollTop=0;
  }
  async function save(op,payload,next=view){
    await api(op,payload);
    dialog.close();
    await load(next);
    $('count').textContent+=' / Saved';
  }
  function card(r){
    const {manage,learner,member,approved,demo}=data;
    let title,tag,detail,actions='';
    const add=(op,label,state='')=>{actions+=button(op+':'+r.id+':'+state,label);};
    if(view==='Opportunities'){
      title=r.title;tag=r.kind;
      detail=[r.organization,(r.expired?'Closed':'Until '+r.deadline),r.description,r.state];
      if(!r.expired&&manage)add('close','Close posting');
      if(learner&&!r.expired&&!r.state&&r.kind!=='Guidance')add('apply','Apply');
    }else if(view==='Applications'){
      title=r.title;tag=r.state;detail=[r.kind+' / '+r.organization,r.name,r.statement];
      const states=manage?{Applied:['Shortlisted','Rejected'],Shortlisted:['Offered','Rejected']}:
        {Applied:['Withdrawn'],Shortlisted:['Withdrawn'],Offered:['Accepted','Declined']};
      const verbs={Shortlisted:'Shortlist',Offered:'Make offer',Rejected:'Reject',Withdrawn:'Withdraw',Accepted:'Accept offer',Declined:'Decline'};
      for(const state of states[r.state]||[])add('advance',verbs[state],state);
    }else if(view==='Timeline'){
      title=r.details.title;tag=r.day;detail=[r.details.kind,r.details.organization,r.details.notes];
    }else if(view==='Network'){
      title=r.name;tag=r.state;detail=[r.kind,r.question,r.answer];
      if(manage){
        add('respond',r.state==='Review'?'Send to mentor':'Release answer',r.state==='Review'?'Invited':'Answered');
        add('respond','Decline','Declined');
      }else if(!r.mine&&r.state==='Invited'){
        if(r.kind==='Connection')add('respond','Accept connection','Connected');
        else add('respond','Send guidance for review','Moderation');
        add('respond','Decline','Declined');
      }else if(r.state==='Connected')add('respond','End connection','Ended');
    }else{
      title=r.name;tag='Class of '+r.batch;detail=[r.profession,r.mentor?'Available to mentor':''];
      if(view==='Reviews'&&!r.mine){
        add('verify','Approve','Approved');add('verify','Reject','Rejected');
      }else if(learner&&!r.mine){
        if(approved&&member.listed)add('request','Connect','Connection');
        if(r.mentor)add('request','Ask a mentor','Mentorship');
      }
    }
    return '<article class="dash-card"><small>'+esc(tag)+'</small><h3>'+esc(title)+'</h3>'+
      detail.filter(Boolean).map(v=>'<p>'+esc(v)+'</p>').join('')+(demo?'':'<div class="tools">'+actions+'</div>')+'</article>';
  }
  function render(){
    const {rows,manage,learner,graduate,member,demo}=data;
    const tabs=['Opportunities','Directory',...(manage||learner?['Network','Applications']:[]),
      ...(manage?['Reviews']:[]),...(learner?['Timeline']:[])];
    $('tabs').innerHTML=tabs.map(t=>button('tab:'+t,t).replace('<button','<button aria-pressed="'+(t===view)+'"')).join('');
    let profile=demo?'Read-only demo. ':'';
    if(graduate){
      profile+=member?esc(member.profession)+' / '+member.state+(member.state==='Approved'?(member.listed?' / Listed':' / Private'):''):'Graduation verified. ';
      if(!demo&&member?.state!=='Pending')profile+=' '+(member?.state==='Approved'?button('visibility','Directory preferences'):button('register','Register as alumni',true));
      if(data.giving)profile+=' <a class="pill" href="./giving.html">Giving &amp; Impact</a>';
    }
    $('profileSummary').innerHTML=profile?'<div class="profile">'+profile+'</div>':'';
    $('filters').hidden=false;
    $('addRecord').innerHTML=demo?'':manage&&view==='Opportunities'?button('publish','New posting',true):
      view==='Timeline'?button('milestone','Add milestone',true):'';
    $('find').value=query;
    const hide=['Timeline','Network'].includes(view);
    $('searchLabel').hidden=hide;
    $('find').placeholder=view==='Directory'?'Name, batch or profession':'Search '+view.toLowerCase();
    document.querySelector('[data-op="search"]').hidden=hide;
    $('count').textContent='Page '+(page+1);
    document.querySelector('[data-op="prev"]').disabled=!page;
    document.querySelector('[data-op="next"]').disabled=!data.more;
    $('board').innerHTML=rows.map(card).join('')||'<article class="dash-card">No records in this view.</article>';
  }
  async function load(next=view,offset=0,search=''){
    const result=await api('list',{view:next,page:offset,search});
    data=result;view=next;page=offset;query=search;render();
  }
  async function scope(school){
    $('filters').hidden=true;
    for(const k of ['tabs','profileSummary','board'])$(k).replaceChildren();
    if(school){
      $('campus').replaceChildren();
      fill('campus',(await api('options')).campuses,shell.getActiveProfile()?.campusId);
    }
    await load('Opportunities');
  }
  function act(op,id,state){
    if(op==='dismiss')return dialog.close();
    if(op==='refresh')return data?load(view,page,query):scope(true);
    if(op==='tab')return load(id);
    if(op==='search')return load(view,0,$('find').value);
    if(op==='prev'||op==='next')return load(view,page+(op==='prev'?-1:1),query);
    if(op==='register'||op==='visibility'){
      const first=op==='register';
      return modal(first?'Alumni registration':'Directory preferences',
        (first?input('batch','Graduation year','number','min="1900" max="'+data.today.slice(0,4)+'"')+
        input('profession','Profession or field of study','text','maxlength="100"'):'')+
        '<p>Only share professional information. Do not include contact details.</p>'+
        check('listed','Show my name, batch and profession in the campus directory',data.member?.listed)+
        check('mentor','Offer reviewed career guidance',data.member?.mentor),'Save',v=>save(op,{
          listed:!!v.listed,mentor:!!v.mentor,...(first?{batch:Number(v.batch),profession:v.profession}:{})}));
    }
    if(op==='publish')return modal('New posting',select('kind','Type',['Guidance','Internship','Placement'])+
      input('title','Title')+input('organization','Organization')+input('deadline','Visible through','date','min="'+data.today+'"')+
      note('description','Guidance or opportunity details'),'Publish',v=>save(op,v));
    if(op==='milestone')return modal('Private career milestone',select('kind','Type',['Education','Training','Internship','Employment','Promotion','Other'])+
      input('title','Title')+input('organization','Organization')+input('day','Date','date','max="'+data.today+'"')+note('notes','What changed?'),'Save',v=>save(op,v));
    const r=data.rows.find(row=>row.id===id);
    const header='<p>'+esc(r.title||r.name)+'</p>';
    if(op==='apply')return modal('Apply',header+note('statement','Why are you interested?'),'Submit application',v=>save(op,{id,...v},'Applications'));
    if(op==='request')return modal(state,header+(state==='Mentorship'?note('question','Career question (reviewed by a coordinator)'):'Send a connection request?'),
      'Send request',v=>save(op,{id,kind:state,...v},'Network'));
    const answer=state==='Moderation'?note('answer','Guidance (reviewed before delivery)'):'';
    return modal(op==='close'?'Close posting?':'Confirm update',header+answer,state||'Close posting',v=>
      save(op,op==='advance'?{id,from:r.state,to:state}:{id,state,...v}));
  }
  $('careers').onclick=e=>{
    const op=e.target.closest('[data-op]')?.dataset.op;
    if(op)run(()=>act(...op.split(':')));
  };
  $('find').onkeydown=e=>{if(e.key==='Enter')run(()=>act('search'));};
  $('school').onchange=()=>run(()=>scope(true));
  $('campus').onchange=()=>run(()=>scope(false));
  form.onsubmit=e=>{e.preventDefault();if(submit)run(()=>submit(Object.fromEntries(new FormData(form))));};
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{if(!dialog.open){submit=null;$('fields').replaceChildren();}};
  await run(async()=>{
    fill('school',(await api('schools')).schools,shell.getActiveProfile()?.tenantId);
    await scope(true);
  });
})();

(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const btn=(action,label,primary=false)=>'<button type="button" class="pill'+(primary?' primary':'')+'" data-op="'+action+'">'+esc(label)+'</button>';
  const options=(rows,value)=>rows.map(r=>'<option value="'+esc(r.id)+'" '+(r.id===value?'selected':'')+'>'+esc(r.name)+'</option>').join('');
  const labels={school:'Institution',campus:'Campus',year:'Academic year',section:'Class / section',subject:'Subject'};
  const controls=Object.keys(labels);
  shell.mountPage({activeNav:'lms',title:'Learning',contentHtml:`
    <section id="books" class="schedule registry">
      <article class="dash-card">
        <div class="line"><h2>Learning</h2>${btn('refresh','Refresh')}</div>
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
  await shell.boot();
  const field=k=>$('plan_'+k),dialog=$('enrollDialog'),form=$('planForm'),content=$('bookContent');
  const input=(key,label,value='',attrs='maxlength="120"',required=true)=>'<label>'+label+'<input name="'+key+'" '+(required?'required ':'')+'value="'+esc(value)+'" '+attrs+'></label>';
  const note=(key,label,value='')=>'<label>'+label+'<textarea rows="4" required maxlength="20000" name="'+key+'">'+esc(value)+'</textarea></label>';
  const select=(key,label,rows,value)=>'<label>'+label+'<select name="'+key+'" required>'+options(rows,value)+'</select></label>';
  let data,student,family=false,busy=false,epoch=0,submit,tab='Library',page=0,query='';
  const ward=()=>shell.getActiveWard()?.studentId;
  function fill(key,rows,value){
    const el=field(key);el.innerHTML=options(rows,value);
    el.parentElement.hidden=rows.length<2;
  }
  async function api(action,extra={}){
    const current=epoch;
    const response=await fetch(shell.api('/lms/'+action),{method:'POST',cache:'no-store',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:field('school').value||undefined,campusId:field('campus').value||undefined,
        yearId:field('year').value||undefined,section:field('section').value||undefined,
        subject:field('subject').value||undefined,studentId:student,...extra})});
    const out=await response.json();
    if(current!==epoch)throw Error('Context changed.');
    if(!out.ok)throw Error(out.error||'Learning unavailable.');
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
    if(reset){page=0;query='';}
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
    if(tab===groupsTab&&data.groupAccess&&data.subject)await refreshGroups();
    if(tab==='Events'&&data.eventAccess&&data.subject)await refreshEvents();
    if(tab===meetingsTab&&data.ptm)await refreshMeetings();
    if(!data.subject)throw Error('No assigned section and subject for this academic year.');
    const live=data.items.filter(r=>r.state==='Published');
    const stats=[['Materials',live.filter(r=>!quiz(r)&&r.kind!=='LifeSkill').length],['Assessments',live.filter(r=>['Assessment','Diagnostic'].includes(r.kind)).length],
      ['Practice tests',live.filter(r=>['Practice','Adaptive'].includes(r.kind)).length]];
    if(family)stats.push(['Completed',live.filter(r=>r.attempts).length+' / '+live.length]);
    else if(data.access.report)stats.push(['Students',data.progress.length]);
    $('bookStats').innerHTML=stats.map(([label,n])=>'<div>'+label+'<strong>'+n+'</strong></div>').join('');
    render();
  }
  const quiz=r=>['Assessment','Practice','Diagnostic','Adaptive'].includes(r.kind);
  const line=html=>'<div class="line">'+html+'</div>';
  const card=(title,tag,body)=>'<section>'+line('<strong>'+esc(title)+'</strong><span class="badge">'+esc(tag)+'</span>')+body+'</section>';
  const when=t=>new Date(t).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
  const choices=values=>values.map(name=>({id:name,name}));
  const score=r=>r.kind==='LifeSkill'&&r.attempts?(r.ratings?'Reviewed: '+(r.ratings[0]+r.ratings[1])+' / 4':'Awaiting review'):r.total?r.score+' / '+r.total:r.attempts?'Completed':'Not started';
  const limit=r=>['Adaptive','Practice'].includes(r.kind)?10:1;
  const eligible=r=>data.access.attempt&&!r.expired&&r.attempts<limit(r);
  function itemCard(r){
    const test=quiz(r),manage=test?data.access.quiz:data.access.content;
    let actions='';
    if(!test||manage||eligible(r))actions+=btn('open:'+r.id,test?(manage?'Preview':r.attempts?'Try again':'Start test'):'Open',true);
    if(family&&r.kind==='Reading')actions+=btn('read:'+r.id,'Reading practice');
    if(!test&&data.tutor)actions+=btn('tutor:'+r.id,'Ask tutor');
    if(manage)actions+=(r.state==='Draft'?btn('publish:'+r.id,'Publish'):'')+btn('archive:'+r.id,'Archive');
    return card(r.title,r.state==='Draft'?'Draft / '+r.kind:r.kind,
      '<p>'+esc(r.topic)+(r.kind==='Adaptive'?' / '+Math.min(5,r.count)+' per round from '+r.count:test?' / '+r.count+' questions':'')+'</p>'+
      (r.due?'<small>'+(r.expired?'Closed ':'Due ')+when(r.due)+'</small>':'')+
      (family?'<p>'+score(r)+(test?' / Attempts: '+r.attempts+' of '+limit(r):'')+'</p>':'')+line(actions));
  }
  function insight(t,items,interactive=false){
    const resource=items.find(i=>i.id===t.resource),practice=items.find(i=>i.id===t.practice);
    const action=(r,label)=>!r?'':interactive&&(!quiz(r)||eligible(r))?
      btn('open:'+r.id,label+r.title,true):'<p>'+esc(label+r.title)+'</p>';
    const advice=t.level==='Review'?'Review the basics before trying another round.':
      t.level==='Building evidence'?'Try more distinct questions to confirm your understanding.':
      t.level==='Mastered'?'Try a harder challenge.':'Keep practising to reach 80%.';
    return card(t.topic,t.level,'<p>'+t.correct+' of '+t.total+' correct ('+t.percent+'%)'+
      (t.baseline==null?'':' / Diagnostic: '+t.baseline+'%')+'</p>'+
      '<progress aria-label="Recent accuracy" value="'+t.percent+'" max="100"></progress>'+
      '<p>'+advice+'</p><small>Suggested level: '+esc(t.difficulty)+'</small>'+
      line(action(resource,'Review: ')+action(practice,'Practise: ')));
  }
  function render(){
    const {access:x,items,bank,progress}=data;
    const tabs=['Library','Tests','Life skills',...(data.groupAccess?[groupsTab]:[]),...(data.eventAccess?['Events']:[]),...(data.ptm?[meetingsTab]:[]),...(data.portfolio?['Portfolio']:[]),...(family?['Reading','My path']:[]),...(x.quiz?['Question bank']:[]),...(x.report||family?['Progress']:[])];
    if(!tabs.includes(tab))tab='Library';
    $('bookTabs').innerHTML=tabs.map(t=>btn('tab:'+t,t).replace('<button','<button aria-pressed="'+(tab===t)+'"')).join('');
    let tools='',cards=[];
    const match=(...values)=>values.join(' ').toLowerCase().includes(query.toLowerCase());
    if(tab===groupsTab){
      ({tools,cards}=groupPanel(match));
    }else if(tab==='Events'){
      tools=calendar();
      cards=data.events.filter(e=>(!eventDay||e.day===eventDay)&&match(e.title,e.kind,e.venue,e.state,e.status,subjectName(e.subject))).map(eventCard);
    }else if(tab===meetingsTab){
      tools=(host()?btn('scheduleMeeting','Offer appointment',true):'')+
        '<small>Times shown in '+esc(Intl.DateTimeFormat().resolvedOptions().timeZone)+'.</small>';
      const rank=m=>m.state==='Booked'||m.replacement&&m.state==='Open'&&!m.started?0:m.state==='Open'&&!m.started?1:m.summary?2:3;
      cards=(data.meetings||[]).filter(m=>match(m.teacher,m.learner,m.venue,m.state,when(m.starts)))
        .sort((a,b)=>rank(a)-rank(b)||(rank(a)>=2?b.starts.localeCompare(a.starts):a.starts.localeCompare(b.starts))).map(meetingCard);
      if(host())cards=[...(data.requests||[]).filter(r=>match(r.name,r.topic,r.reason)).map(r=>
        card(r.name,r.reason,'<p>'+esc(r.topic)+'</p>'+line(btn('scheduleMeeting:'+r.id,'Offer private appointment',true)))),...cards];
    }else if(tab==='Portfolio'){
      tools='<p>Development reports cover all accessible subjects for the selected class and academic year.</p>';
      cards=family?[card('Student portfolio','Academic year',line(btn('portfolio:'+student,'Open report',true)))]:
        (data.roster||progress).filter(p=>match(p.name,p.code)).map(p=>card(p.name,p.code||'Student',line(btn('portfolio:'+p.id,'Open portfolio'))));
    }else if(tab==='Life skills'){
      const activities=items.filter(r=>r.kind==='LifeSkill');
      if(data.skills)tools=btn('skill','New activity',true);
      if(family)tools='<p>'+activities.filter(r=>r.attempts).length+' of '+activities.length+' submitted</p>';
      tools+=line(scenarios.map(([name],i)=>btn('category:'+i,name)).join('')+btn('category:all','All'));
      cards=activities.filter(r=>match(r.title,r.topic)).map(skillCard);
    }else if(tab==='Reading'){
      tools='<p>Resume a passage, practise pronunciation or check your spelling.</p>';
      cards=items.filter(r=>r.kind==='Reading'&&match(r.title,r.topic)).map(r=>card(r.title,r.topic,
        readingStats(r)+line(btn('read:'+r.id,r.reading?.percent&&!r.attempts?'Resume':'Read',true)+btn('words:'+r.id,'Vocabulary'))));
    }else if(tab==='My path'){
      const path=data.path||[];
      tools=path.length?'<p>Latest answers to up to 10 distinct questions per topic since the last diagnostic. Mastery requires 80% on at least 3 questions.</p>':
        '<p>Start with a diagnostic or practice test to see topic recommendations.</p>'+btn('tab:Tests','View tests',true);
      cards=path.filter(t=>match(t.topic,t.level)).map(t=>insight(t,items,true));
    }else if(tab==='Question bank'){
      tools=btn('question','Add question',true)+btn('test','Build test');
      cards=bank.filter(({question:q})=>match(q.prompt,q.topic,q.kind)).map(({question:q})=>
        card(q.prompt,q.kind,'<p>'+esc(q.topic+' / '+q.difficulty)+'</p><small>Correct: '+esc(q.choices[q.correct])+'</small>'));
    }else if(tab==='Progress'){
      const live=items.filter(r=>r.state==='Published');
      tools='<p>Latest attempt per published activity. Reading and video completion is self-reported.</p>';
      cards=family?live.filter(r=>match(r.title,r.topic)).map(r=>card(r.title,score(r),'<p>'+esc(r.topic)+' / '+esc(r.kind)+
        '</p>'+readingStats(r)+'<small>'+esc(r.recorded?when(r.recorded):'Not started')+'</small>')):
        progress.filter(r=>match(r.name,r.code)).map(r=>card(r.name,r.code||'Student',
          '<p>'+r.completed+' of '+live.length+' activities completed</p><progress aria-label="Activities completed" max="'+
          Math.max(live.length,1)+'" value="'+r.completed+'"></progress><p>'+
          (r.percent==null?'No test results':r.percent+'% across latest test attempts')+'</p><small>Last activity: '+(r.latest?when(r.latest):'None')+'</small>'+
          line(btn('progress:'+r.id,'View activities'))));
    }else{
      const tests=tab==='Tests';
      if(tests&&x.quiz)tools=btn('test','Build test',true)+btn('question','Add question');
      if(!tests&&x.content)tools=btn('material','Add material',true);
      cards=items.filter(r=>r.kind!=='LifeSkill'&&quiz(r)===tests&&match(r.title,r.topic,r.kind)).map(itemCard);
    }
    page=Math.min(page,Math.max(0,Math.ceil(cards.length/18)-1));
    content.hidden=false;
    content.innerHTML='<h3>'+tab+'</h3>'+line(tools)+
      line('<label>Search<input id="find" type="search" maxlength="100" value="'+esc(query)+'"></label>'+btn('search','Search')+
      (page?btn('prev','Previous'):'')+'<small>'+cards.length+' results / Page '+(page+1)+'</small>'+
      (cards.length>(page+1)*18?btn('next','Next'):''))+
      '<div class="bookGrid">'+(cards.slice(page*18,page*18+18).join('')||'<p>No matching activities or records.</p>')+'</div>';
    if(tab==='Events')$('eventMonth').onchange=e=>run(async()=>{
      await refreshEvents(e.target.value);page=0;render();
    });
    $('find').onkeydown=e=>{if(e.key==='Enter')act('search');};
  }
  function modal(title,html,button,fn){
    $('heading').textContent=title;$('scope').textContent=$('context').textContent;
    $('bookFields').innerHTML=html;$('save').hidden=!fn;$('save').textContent=button||'';submit=fn;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  async function save(action,p){
    await api(action,p);
    if(action==='skill'){query='';page=0;}
    if(action==='test'||action==='question'){tab=action==='test'?'Tests':'Question bank';query='';page=0;}
    await load();
    $('bookStatus').textContent=action==='test'||action==='material'||action==='skill'?'Draft saved. Preview and publish when ready.':'Saved.';
  }
  const types=choices(['Assessment','Practice','Diagnostic']);
  const topic=input('topic','Topic','','maxlength="80"');
  const title=input('title','Title');
  function build(){
    if(!data.bank.length)return modal('Build test','Add a question to the bank first.');
    modal('Build test',title+topic+select('kind','Type',[...types,...choices(['Adaptive'])])+input('due','Deadline (optional, local time)','','type="datetime-local"',false)+
      '<p>Assessment and Diagnostic allow one attempt. Diagnostic resets the baseline for each question topic. Practice and Adaptive allow ten attempts. For Adaptive, choose up to 50 practice questions at varied levels. Each round selects up to five.</p>'+
      '<div class="bank-list" id="pick"></div>','Save draft',v=>{
        const ids=new FormData(form).getAll('question');
        if(!ids.length||ids.length>50)throw Error('Select 1 to 50 questions.');
        return save('test',{title:v.title,topic:v.topic,kind:v.kind,due:v.due?new Date(v.due).toISOString():undefined,ids});
      });
    const kind=form.elements.kind;
    kind.onchange=()=>{
      $('pick').innerHTML=data.bank.filter(b=>b.question.kind===(kind.value==='Adaptive'?'Practice':kind.value)).map(({id,question:q})=>
        '<label class="learning-option"><input name="question" type="checkbox" value="'+id+'">'+
        esc(q.topic+' / '+q.difficulty+' / '+q.prompt)+'</label>').join('')||'No questions of this type yet.';
    };
    kind.onchange();
  }
  function tutor(r){
    let followUp='';
    modal('Learning assistant',line('<strong>'+esc(r.title)+'</strong><span class="badge">'+esc(r.topic)+'</span>')+
      '<div id="tutorReply" aria-live="polite"></div>'+
      select('mode','How can I help?',choices(['Explain','Hint','Example','Practice']))+
      '<label>Your question (optional)<textarea name="doubt" maxlength="500" rows="3" placeholder="What part is confusing?"></textarea></label>'+
      '<small>Use lesson questions only. Do not include personal information. Practice here is ungraded.</small>'+
      '<p id="thinking" role="status"></p>','Ask tutor',async v=>{
        const status=$('thinking'),reply=$('tutorReply');
        status.textContent='Preparing your lesson...';
        form.elements.doubt.disabled=form.elements.mode.disabled=true;
        try{
          const answer=await api('tutor',{id:r.id,mode:v.mode,doubt:v.doubt,followUp});
          followUp=[v.doubt,...answer.steps,answer.question].join(' ').slice(0,800);
          const details=(title,text)=>'<details><summary>'+title+'</summary><p>'+esc(text)+'</p></details>';
          reply.innerHTML='<small>'+esc(answer.difficulty)+(answer.total?' / '+answer.correct+' of '+answer.total+' recent questions correct':' / Starting level')+'</small>'+
            '<h4>'+esc(v.doubt||v.mode)+'</h4>'+
            '<p>'+(answer.ai?'AI guidance can be wrong. Check against your lesson.':'AI unavailable. Showing lesson excerpts and a recall exercise.')+'</p>'+
            '<ol>'+answer.steps.map(step=>'<li>'+esc(step)+'</li>').join('')+'</ol>'+
            '<section><strong>Try it yourself</strong><p>'+esc(answer.question)+'</p>'+
            details('Show hint',answer.hint)+details('Check solution',answer.solution)+'</section>'+
            details('Lesson excerpt',answer.source);
          form.elements.doubt.value='';
          form.elements.doubt.placeholder='Ask a follow-up or try another exercise';
          $('save').textContent='Ask again';
          reply.scrollIntoView({block:'start'});
        }finally{
          status.textContent='';
          if($('thinking')===status)form.elements.doubt.disabled=form.elements.mode.disabled=false;
        }
      });
  }
  async function open(r){
    const out=await api('open',{id:r.id});
    if(!quiz(r)){
      let media='';
      if(out.url){
        const url=new URL(out.url);
        if(url.protocol!=='https:')throw Error('Invalid resource link.');
        if(r.kind==='Video')media='<video controls playsinline preload="metadata" src="'+esc(url.href)+'"></video>';
        media+='<p><a target="_blank" rel="noopener noreferrer" href="'+esc(url.href)+'">Open resource in a new tab</a></p>';
      }
      return modal(r.title,media+'<p class="reading">'+esc(out.text)+'</p>','Mark complete',
        eligible(r)?()=>save('complete',{id:r.id}):null);
    }
    const questions=out.questions;
    modal(r.title,'<p>'+esc(r.kind)+(eligible(r)?' / Attempt '+(r.attempts+1)+' of '+limit(r):' / Preview')+'</p>'+
      questions.map((q,i)=>'<fieldset><legend>'+esc((i+1)+'. '+q.prompt)+'</legend>'+
        q.choices.map((choice,j)=>'<label class="learning-option"><input required type="radio" name="q'+i+'" value="'+j+'">'+
          esc(choice)+'</label>').join('')+'</fieldset>').join(''),'Submit answers',eligible(r)?async v=>{
        const result=await api('submit',{id:r.id,round:out.round,previous:r.attempts,answers:questions.map((_,i)=>Number(v['q'+i]))});
        submit=null;
        if(result.path)data.path=result.path;
        const review=(result.feedback||[]).map(f=>'<p><strong>'+esc(f.prompt)+'</strong><br>'+
          (f.correct?'Correct':'Review: '+esc(f.answer))+'<br>'+esc(f.explanation)+'</p>').join('');
        const item=data.items.find(i=>i.id===r.id);
        Object.assign(item,{attempts:r.attempts+1,score:result.score,total:result.total,recorded:new Date().toISOString()});
        render();
        modal('Result: '+result.score+' / '+result.total,(review||'<p>Your assessment has been recorded.</p>')+
          (r.kind!=='Assessment'&&result.path?.length?'<p>See My path for updated topic scores and next steps.</p>':''));
        $('bookStats').lastElementChild.querySelector('strong').textContent=data.items.filter(i=>i.attempts).length+' / '+data.items.length;
      }:null);
  }
  function readingStats(r){
    if(r.kind!=='Reading')return '';
    const s=r.reading,percent=r.attempts?100:s?.percent||0;
    return '<p>'+percent+'% read'+(s?' / '+s.mastered+' of '+s.words+' words mastered':'')+'</p>'+
      '<progress aria-label="Passage read" max="100" value="'+percent+'"></progress>'+
      (s?'<p>Comprehension: '+esc(s.comprehension||'Not tried')+' · Spelling: '+esc(s.spelling||'Not tried')+'</p>':'');
  }
  function addMaterial(){
    const bank=data.bank.filter(b=>b.question.kind==='Practice');
    modal('Add material',title+topic+select('kind','Format',choices(['Reading','Worksheet','Document','Video']))+
      note('text','Lesson text or instructions')+input('url','HTTPS link (required for documents and videos)','','type="url" maxlength="2048"',false)+
      '<section id="readingSetup">'+select('language','Pronunciation language',choices(['en-IN','en-US','en-GB','hi-IN','te-IN','ta-IN','kn-IN','ml-IN','bn-IN','mr-IN','gu-IN','pa-IN','ur-IN']))+
      '<label>Vocabulary (optional)<textarea name="glossary" maxlength="9500" placeholder="river = a flowing body of water"></textarea></label>'+
      '<small>One word = meaning per line, up to 30 words from the passage. Leave blank to extract words automatically.</small>'+
      (data.access.quiz?'<h4>Comprehension</h4><p>Select up to 10 Practice questions from the question bank.</p><div class="bank-list">'+
        bank.map(b=>'<label class="learning-option"><input type="checkbox" name="checks" value="'+b.id+'">'+esc(b.question.prompt)+'</label>').join('')+'</div>':'')+
      '</section>','Save draft',v=>{
        const glossary=v.glossary.split(/\n/).filter(l=>l.trim()).map(l=>{
          const [word,...meaning]=l.split('=');
          return {word,meaning:meaning.join('=')};
        });
        return save('material',{...v,url:v.url||undefined,glossary,checks:new FormData(form).getAll('checks')});
      });
    form.elements.kind.onchange=()=>$('readingSetup').hidden=form.elements.kind.value!=='Reading';
  }
  function pronounce(text,language,slow){
    const speech=window.speechSynthesis;
    const voices=speech?.getVoices().filter(v=>v.localService&&v.lang.split(/[-_]/)[0]===language.split('-')[0])||[];
    const status=$('voiceStatus');
    if(!voices.length){
      status.textContent='No local voice available yet. Try again or install a voice for '+language+' on this device.';
      return;
    }
    speech.cancel();
    const utterance=new SpeechSynthesisUtterance(text);
    utterance.voice=voices.find(v=>v.lang===language)||voices[0];
    utterance.lang=utterance.voice.lang;
    utterance.rate=slow?0.65:0.95;
    utterance.onerror=()=>status.textContent='Playback stopped. Try again.';
    status.textContent='Listen, then repeat aloud.';
    speech.speak(utterance);
  }
  async function journey(r,mode){
    const {state,revision,words,language,text,order,checks}=await api('journey',{id:r.id});
    const write=data.access.attempt;
    const nav=line(btn('read:'+r.id,'Read',mode==='read')+
      (words.length?btn('words:'+r.id,'Vocabulary',mode==='words'):'')+
      (write&&words.length?btn('spell:'+r.id,'Spelling',mode==='spell'):'')+
      (write&&checks.length?btn('check:'+r.id,'Comprehension',mode==='check'):''));
    const play=(i,label)=>'<button type="button" class="pill" data-voice="'+i+'">'+label+'</button>';
    const practice=async payload=>{
      const result=await api('practise',{...payload,id:r.id,revision});
      r.reading=result.state;
      if(result.state.percent===100){
        r.attempts=1;
        $('bookStats').lastElementChild.querySelector('strong').textContent=data.items.filter(i=>i.attempts).length+' / '+data.items.length;
      }
      render();
      return result;
    };
    let html='',button,fn;
    if(mode==='read'){
      const pages=text.trim().match(/[\s\S]{1,750}(?:\s|$)|[\s\S]{1,750}/gu)||[text];
      let index=state.percent===100?0:Math.round(state.percent*pages.length/100);
      const show=()=>{
        const percent=Math.floor(100*(index+1)/pages.length);
        modal(r.title,nav+'<p>Part '+(index+1)+' of '+pages.length+' / '+state.percent+'% read</p>'+
          '<p class="reading" lang="'+esc(language)+'">'+esc(pages[index])+'</p>'+
          (index?btn('earlier','Previous part'):''),
          index+1<pages.length?'Next part':'Finish reading',async()=>{
            if(write&&percent>state.percent){
              await practice({exercise:'bookmark',percent});
              if(index+1<pages.length)return journey(r,'read');
            }
            if(++index<pages.length)return show();
            modal(r.title,nav+'<p>End of passage.</p>'+readingStats(r));
          });
        const earlier=$('bookFields').querySelector('[data-op="earlier"]');
        if(earlier)earlier.onclick=e=>{e.stopPropagation();index--;show();};
      };
      return show();
    }
    if(mode==='words'&&!words.length)return modal(r.title,nav+'<p>No vocabulary words in this passage.</p>');
    if(mode==='words'){
      html='<p>Review missed words first. Spell a word correctly three times in a row to master it.</p>'+
        order.map(i=>{
          const w=words[i],c=state.cards[i];
          return card(w.word,c.streak>=3?'Mastered':c.tries?c.streak+' / 3':'New',
            line(play(i,'Listen')+play(i,'Slow'))+'<details><summary>Meaning and usage</summary><p>'+
            esc(w.meaning||'Use the passage for context.')+'</p><p>'+esc(w.example)+'</p></details>');
        }).join('');
    }else if(mode==='spell'){
      const indices=order.slice(0,5);
      html='<p>Listen or use the clue. Type the missing word.</p>'+indices.map((i,n)=>{
        const w=words[i];
        return '<fieldset><legend>Word '+(n+1)+'</legend>'+line(play(i,'Listen')+play(i,'Slow'))+
          '<p>'+esc(w.meaning||w.example.replace(new RegExp(w.word,'giu'),'____'))+'</p>'+
          input('s'+i,'Spelling','','maxlength="80" autocomplete="off" autocorrect="off" spellcheck="false"')+'</fieldset>';
      }).join('');
      button='Check spelling';
      fn=v=>review({exercise:'spell',spellings:indices.map(i=>v['s'+i])});
    }else{
      html='<details><summary>Read passage</summary><p class="reading">'+esc(text)+'</p></details>'+
        checks.map((q,i)=>'<fieldset><legend>'+esc(q.prompt)+'</legend>'+
          q.choices.map((choice,j)=>'<label class="learning-option"><input required type="radio" name="q'+i+'" value="'+j+'">'+
          esc(choice)+'</label>').join('')+'</fieldset>').join('');
      button='Check comprehension';
      fn=v=>review({exercise:'check',answers:checks.map((_,i)=>Number(v['q'+i]))});
    }
    async function review(payload){
      const {results}=await practice(payload);
      modal(r.title,nav+readingStats(r)+results.map(f=>'<p>'+esc(f.prompt||'')+'<br><strong>'+
        (f.correct?'Correct: ':'Review: ')+esc(f.answer)+'</strong> '+esc(f.explanation)+'</p>').join(''));
    }
    modal(r.title,nav+'<p id="voiceStatus" role="status"></p>'+html,button,fn);
    window.speechSynthesis?.getVoices();
    for(const b of $('bookFields').querySelectorAll('[data-voice]'))
      b.onclick=()=>pronounce(words[b.dataset.voice].word,language,b.textContent==='Slow');
  }
  const scenarios=[
    ['Communication','Make space for a teammate','Two classmates keep talking over a quieter teammate. How could you help?',
      ['Choose for everyone','Invite the teammate to share','Start another conversation'],1,
      'An invitation creates space without pressuring anyone.','Write the invitation, then show how you would summarise their idea.',
      ['Uses respectful language','Shows active listening']],
    ['Critical thinking','Check a claim','A poster claims that every student prefers a longer lunch. Only five friends were asked. What would you do first?',
      ['Ask a wider mix of students','Accept the headline','Ignore all surveys'],0,
      'A small group of friends may not represent the whole school.','Design a fair survey. Write one neutral question and explain who you would ask.',
      ['Asks a neutral question','Includes different perspectives']],
    ['Financial literacy','Plan a class stall','You have 300 tokens. Supplies cost 180 and you need 60 in reserve. What is the most you can spend on signs?',
      ['120 tokens','80 tokens','60 tokens'],2,
      'Subtract the supplies and reserve from the total: 300 - 180 - 60 = 60.',
      'Write a budget for the stall. What would you change if supplies cost 20 more?',
      ['Balances the budget','Protects the reserve']],
    ['Emotional intelligence','After a difficult match','A teammate looks upset after a missed goal. How could you respond?',
      ['Tell them to stop being upset','Ask privately if they want to talk','Explain their mistake to everyone'],1,
      'A private invitation respects their feelings and gives them a choice.',
      'Write a supportive response. Describe what you would do if they wanted time alone.',
      ['Acknowledges feelings without judgment','Respects boundaries']],
    ['Digital safety','An unexpected prize','A game message asks for your login code to claim a prize. What should you do?',
      ['Stop and tell a trusted adult','Send the code','Forward the message to classmates'],0,
      'Keep codes private and ask for help through a trusted channel.',
      'Write a fictional warning for classmates. Include a warning sign and a safe next step.',
      ['Identifies the risky request','Describes a safe response']]
  ];
  function skillBuilder(){
    modal('New life skills activity',select('template','Start with a scenario',scenarios.map(([name],i)=>({id:i,name})))+
      '<p>Choose a starting point, then adapt it for this class. Changing the scenario replaces your edits.</p>'+
      '<section id="skillEditor"></section>','Save draft',v=>save('skill',{
        topic:scenarios[v.template][0],title:v.title,scenario:v.scenario,task:v.task,choices:[v.A,v.B,v.C],
        correct:Number(v.correct),explanation:v.explanation,criteria:[v.first,v.second]}));
    const template=form.elements.template;
    template.onchange=()=>{
      const [,name,scenario,answers,correct,why,task,criteria]=scenarios[template.value];
      $('skillEditor').innerHTML=input('title','Activity title',name,'maxlength="140"')+
        note('scenario','Situation',scenario)+answers.map((a,i)=>input('ABC'[i],'Option '+'ABC'[i],a,'maxlength="240"')).join('')+
        select('correct','Best response',['A','B','C'].map((name,id)=>({id,name})),correct)+
        note('explanation','Explanation after submission',why)+note('task','Activity and reflection',task)+
        input('first','First criterion',criteria[0],'maxlength="240"')+input('second','Second criterion',criteria[1],'maxlength="240"');
    };
    template.onchange();
  }
  function skillCard(r){
    const draft=r.state==='Draft';
    let actions=btn('scenario:'+r.id,data.skills?'Preview':r.attempts?'View response':data.access.attempt?'Start activity':'View activity',true);
    if(data.skills){
      if(draft)actions+=btn('publish:'+r.id,'Publish');
      else if(r.pending)actions+=btn('pending:'+r.id,'Review ('+r.pending+')');
      actions+=btn('archive:'+r.id,'Archive');
    }
    return card(r.title,r.topic,'<p>'+esc(family?score(r):r.state)+'</p>'+line(actions));
  }
  async function scenario(r,target){
    const a=await api(target?'review':'open',{id:r.id,student:target});
    const response=a.response,write=data.access.attempt&&!response;
    const levels=['Not yet','Developing','Demonstrated'];
    let html='<span class="badge">'+esc(r.topic)+'</span><p class="reading">'+esc(a.scenario)+'</p>'+
      '<fieldset><legend>Choose a response</legend>'+a.choices.map((choice,i)=>
      '<label class="learning-option"><input type="radio" name="choice" value="'+i+'" '+(write?'required':'disabled')+
      (response?.choice===i?' checked':'')+'>'+esc(choice)+'</label>').join('')+'</fieldset>'+
      (a.explanation?'<p><strong>Best response: '+esc(a.choices[a.correct])+'</strong><br>'+esc(a.explanation)+'</p>':'')+
      '<h4>Put it into practice</h4><p>'+esc(a.task)+'</p>'+
      (response?.reflection?'<p class="reading">'+esc(response.reflection)+'</p>':'')+
      '<h4>Assessment criteria</h4>'+a.criteria.map((criterion,i)=>target&&!response?.ratings?
        select('rating'+i,esc(criterion),[{id:'',name:'Select level'},...levels.map((name,id)=>({id,name}))]):
        '<p>'+esc(criterion)+(response?.ratings?' / '+levels[response.ratings[i]]:'')+'</p>').join('');
    if(write)return modal(r.title,html+'<small>Your teacher will see this response. Use fictional examples, not private details.</small>'+
      '<label>Your reflection<textarea name="reflection" required minlength="5" maxlength="1500"></textarea></label>',
      'Submit activity',async v=>{
        const result=await api('reflect',{id:r.id,choice:Number(v.choice),reflection:v.reflection});
        await load();
        modal('Activity submitted','<p>Best response: '+esc(a.choices[result.correct])+'</p><p>'+esc(result.explanation)+
          '</p><p>Your reflection is awaiting teacher review.</p>');
      });
    if(target&&response&&!response.ratings)return modal(r.title,html+
      '<label>Feedback for student and family<textarea name="feedback" required maxlength="800"></textarea></label>',
      'Save assessment',v=>save('assess',{id:r.id,student:target,ratings:[Number(v.rating0),Number(v.rating1)],feedback:v.feedback}));
    modal(r.title,html+(response?'<h4>Teacher feedback</h4><p class="reading">'+esc(response.feedback||'Awaiting review')+'</p>':''));
  }
  const categories=['Achievement','Extracurricular','Certificate','Skill','Behaviour'];
  const subjectName=id=>data.subjects.find(s=>s.id===id)?.name||'Subject';
  function portfolioEntry(e){
    const d=e.details;
    return card(d.title,e.category,
      '<small>'+esc([e.occurred,subjectName(e.subject),d.level,d.issuer,d.reference].filter(Boolean).join(' / '))+'</small>'+
      '<p class="reading">'+esc(d.description)+'</p>'+
      (d.next?'<p><strong>Next step:</strong> '+esc(d.next)+'</p>':'')+
      (d.url?'<a rel="noopener noreferrer" target="_blank" href="'+esc(d.url)+'">View evidence</a>':''));
  }
  function reportHtml(report){
    const scope=['school','campus','year','section'].map(k=>field(k).selectedOptions[0]?.text).filter(Boolean);
    const live=report.entries.filter(e=>e.state==='Published');
    return '<article class="development"><header><small>'+esc(scope.join(' / '))+'</small>'+
      '<h2>'+esc(report.person.name)+'</h2><p>Holistic development report / '+esc(report.person.code)+'</p></header>'+
      '<p>Subjects in this report: '+esc(data.subjects.map(s=>s.name).join(', '))+'</p>'+
      '<h3>Learning and life skills</h3><small>Published Learning activities only. Assessment scores are not official exam grades.</small>'+
      (report.development.map(row=>card(subjectName(row.subject),row.completed+' / '+row.assigned+' completed',
        '<p>Assessments: '+(row.total?row.score+' / '+row.total:'Not assessed')+
        ' · Readings completed: '+row.readings+' · Words mastered across passages: '+row.mastered+'</p>'+
        row.skills.map(s=>'<p>'+esc(s.topic+' / '+s.title)+': <strong>'+(s.ratings[0]+s.ratings[1])+' / 4</strong></p>').join(''))).join('')||
        '<p>No published learning activities.</p>')+
      '<h3>Student portfolio</h3>'+(live.map(portfolioEntry).join('')||'<p>No published entries.</p>')+'</article>';
  }
  function printDevelopment(){
    const frame=document.createElement('iframe');
    frame.title='Print development report';
    frame.style.cssText='position:fixed;width:0;height:0;border:0';
    document.body.append(frame);
    const doc=frame.contentDocument;
    doc.title='Holistic development report';
    const style=doc.createElement('style');
    style.textContent='body{font:11pt/1.5 sans-serif;color:#162c44;overflow-wrap:anywhere}section,header{border-bottom:1px solid #bccbd8;padding:12px 0;break-inside:avoid}h3{break-after:avoid}.badge{display:block;font-size:10pt}.reading{white-space:pre-wrap}';
    doc.head.append(style);
    doc.body.append($('bookFields').querySelector('.development').cloneNode(true));
    frame.contentWindow.onafterprint=()=>frame.remove();
    frame.contentWindow.print();
  }
  function entryEditor(studentId,report){
    const selected=field('subject').value;
    modal('New entry for '+report.person.name,
      '<p>Subject: '+esc(subjectName(selected))+'. Save privately, then publish to share with the student and linked family.</p>'+
      select('category','Category',choices(categories))+input('title','Title','','maxlength="140"')+
      input('occurred','Date','','type="date" min="'+report.start+'" max="'+report.end+'"')+
      '<div id="entryExtras"></div><label>Evidence or observation<textarea name="description" maxlength="1200" required></textarea></label>'+
      '<small>Describe observable actions. Avoid diagnoses and other students’ personal information.</small>'+
      input('next','Next step (optional)','','maxlength="400"',false)+
      input('url','Evidence link (optional, HTTPS)','','type="url" maxlength="2048"',false),'Save draft',async v=>{
        await api('entry',{...v,url:v.url||undefined,reference:v.reference||undefined,student:studentId});
        await portfolio(studentId);
      });
    form.elements.category.onchange=()=>{
      const category=form.elements.category.value;
      $('entryExtras').innerHTML=category==='Certificate'?input('issuer','Issuer','','maxlength="140"')+
        input('reference','Certificate number (optional)','','maxlength="100"',false):
        category==='Skill'?select('level','Skill level',choices(['Emerging','Developing','Proficient','Advanced'])):'';
    };
  }
  async function portfolio(studentId){
    const report=await api('portfolio',{student:studentId});
    const own=report.entries.filter(e=>e.own);
    const manage=data.managePortfolio?'<details open><summary>Manage my entries</summary>'+
      line(btn('newEntry','Add entry',true))+
      own.map(e=>'<section>'+(e.state==='Draft'?portfolioEntry(e):'<strong>'+esc(e.details.title)+'</strong>')+
        line('<span class="badge">'+esc(e.state)+'</span>'+
          (e.state==='Draft'?btn('shareEntry:'+e.id,'Publish'):'')+btn('archiveEntry:'+e.id,'Archive'))+'</section>').join('')+'</details>':'';
    modal('Student portfolio',line(btn('printReport','Print / Save PDF'))+manage+reportHtml(report));
    $('scope').textContent='All accessible subjects in this class';
    for(const button of $('bookFields').querySelectorAll('[data-op]')){
      button.onclick=e=>{
        e.stopPropagation();
        const [op,id]=button.dataset.op.split(':');
        if(op==='printReport')return printDevelopment();
        if(op==='newEntry')return entryEditor(studentId,report);
        const entry=own.find(row=>row.id===id);
        modal(op==='shareEntry'?'Publish to student and family?':'Remove from the current portfolio?',
          portfolioEntry(entry),'Confirm',async()=>{
            await api(op,{student:studentId,id,subject:entry.subject});
            await portfolio(studentId);
          });
      };
    }
  }
  const meetingsTab='Parent meetings';
  async function refreshMeetings(){
    const result=await api('meetings');
    data.meetings=result.meetings;
    data.requests=result.requests||[];
  }
  const achieved=history=>history.some(update=>update.achieved);
  const host=()=>data.ptm==='Teacher';
  const meetingTime=m=>when(m.starts)+' to '+new Date(m.ends).toLocaleTimeString('en-IN',{timeStyle:'short'});
  function meetingCard(m){
    let buttons='',status=m.state,info='';
    if(!m.started&&['Open','Booked'].includes(m.state)){
      if(host()||m.state==='Booked')buttons+=btn('cancelMeeting:'+m.id,host()?'Cancel slot':'Cancel booking');
      else buttons+=btn('bookMeeting:'+m.id,m.replacement?'Confirm new time':'Book appointment',true);
    }else if(m.state==='Open')status='Expired';
    if(m.started&&m.state==='Booked'&&host())buttons+=btn('finishMeeting:'+m.id,'Record meeting',true);
    if(m.ended&&m.state==='Booked'&&host()){
      status='Outcome needed';
      buttons+=btn('missMeeting:'+m.id,'Mark missed');
    }
    if(m.missed){
      status='Missed';
      info='<p>'+esc(m.replacement_state?'Replacement: '+m.replacement_state:m.checking?'Looking for a replacement time':'No replacement pending')+'</p>';
    }
    if(m.replacement&&m.state==='Open'&&!m.started)status='Replacement offered';
    if(m.summary){
      const done=m.summary.history.filter(achieved).length;
      const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
      const overdue=m.summary.goals.filter((g,i)=>g.due<today&&!achieved(m.summary.history[i])).length;
      if(m.summary.goals.length)info='<p>'+done+' of '+m.summary.goals.length+' goals achieved'+(overdue?' / '+overdue+' overdue':'')+'</p>'+
        '<progress aria-label="Goals achieved" value="'+done+'" max="'+m.summary.goals.length+'"></progress>';
      buttons+=btn('follow:'+m.id,'Notes and next steps',true);
    }
    if(m.private){
      info='<p>Private intervention: '+esc(m.topic)+'</p>'+info;
      if(m.summary)info+='<p>'+(m.agreed?'Commitments agreed: '+esc(when(m.agreed)):'Awaiting parent agreement')+'</p>';
    }
    return card(meetingTime(m),status,'<p>'+esc([m.teacher,m.learner,m.venue].filter(Boolean).join(' / '))+'</p>'+info+line(buttons));
  }
  async function meetingSave(action,body){
    await api(action,body);
    dialog.close();
    page=0;query='';
    await refreshMeetings();
    render();
    $('bookStatus').textContent='Meeting updated.';
  }
  function meetingAction(op,id,target){
    if(op==='scheduleMeeting')return modal(id?'Offer private appointment':'Offer appointment',input('starts','Start (device time)','','type="datetime-local"')+
      input('minutes','Duration in minutes','15','type="number" min="5" max="120"')+
      input('venue','Meeting location','','maxlength="160"')+
      (id?'<small>Only linked parents of '+esc(data.requests.find(r=>r.id===id).name)+' can book this appointment.</small>':
      '<small>Available to parents in the selected class and subject. Do not include student details.</small>'),
      id?'Send invitation':'Publish slot',v=>meetingSave(op,{plan:id||undefined,starts:new Date(v.starts).toISOString(),minutes:Number(v.minutes),venue:v.venue}));
    const m=data.meetings.find(meeting=>meeting.id===id);
    const payload={id,revision:m.revision};
    if(op==='missMeeting')return modal('Mark appointment missed?',
      '<p>Only confirm if the meeting did not take place. The next suitable published slot will be offered to this family for confirmation.</p>',
      'Mark missed',()=>meetingSave(op,payload));
    if(op==='agreeMeeting')return modal('Agree to commitments','<p>Confirm that you agree to the listed activities, owners and deadlines.</p>',
      'I agree',()=>meetingSave(op,payload));
    const context='<p>'+esc(meetingTime(m))+'<br>'+esc([m.teacher,m.learner,m.venue].filter(Boolean).join(' / '))+'</p>';
    if(op==='bookMeeting'||op==='cancelMeeting'){
      const prompt=op==='bookMeeting'?'Book for the selected child?':host()?'Cancel this slot?':'Cancel and release this appointment?';
      return modal(prompt,context,'Confirm',()=>meetingSave(op,payload));
    }
    if(op==='finishMeeting'){
      modal('Record meeting',context+'<p>Shared with the booking parent. Check before saving.</p>'+
        note('feedback','Teacher feedback')+note('notes','Meeting notes')+
        select('count','Action items',(m.private?[1,2,3,4,5]:[0,1,2,3,4,5]).map(n=>({id:n,name:String(n)})),1)+
        '<section id="goals"></section>','Share meeting summary',v=>{
          const goals=Array.from({length:Number(v.count)},(_,i)=>({task:v['task'+i],owner:v['owner'+i],
            due:v['due'+i],baseline:v['baseline'+i],target:v['target'+i]}));
          return meetingSave(op,{...payload,feedback:v.feedback,notes:v.notes,goals});
        });
      const count=form.elements.count;
      count.onchange=()=>{
        const goals=$('goals');
        while(goals.children.length>Number(count.value))goals.lastElementChild.remove();
        while(goals.children.length<Number(count.value)){
          const i=goals.children.length;
          goals.insertAdjacentHTML('beforeend','<fieldset><legend>Action '+(i+1)+'</legend>'+
            input('task'+i,'Activity','','maxlength="300"')+select('owner'+i,'Responsible',choices(['Student','Parent','Teacher']))+
            input('baseline'+i,'Starting point','','maxlength="150"')+input('target'+i,'Target','','maxlength="150"')+
            input('due'+i,'Due date','','type="date"')+'</fieldset>');
        }
      };
      count.onchange();
      return;
    }
    const plan=m.summary;
    if(op==='updateGoal'){
      const index=Number(target),goal=plan.goals[index];
      return modal('Update progress','<strong>'+esc(goal.task)+'</strong><p>Target: '+esc(goal.target)+'</p>'+
        note('note','Progress observed')+(host()?select('status','Outcome',choices(m.private&&!m.agreed?['In progress']:['In progress','Achieved'])):''),
        'Share update',v=>meetingSave(op,{...payload,index,note:v.note,achieved:v.status==='Achieved'}));
    }
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
    modal('Meeting summary',context+'<h4>Teacher feedback</h4><p class="reading">'+esc(plan.feedback)+
      '</p><h4>Meeting notes</h4><p class="reading">'+esc(plan.notes)+'</p>'+
      plan.goals.map((g,i)=>{
        const history=plan.history[i],done=achieved(history);
        return card(g.task,done?'Achieved':g.due<today?'Overdue':history.length?'In progress':'Planned',
          '<p>'+esc(g.owner)+' / Due '+esc(g.due)+'</p><p>Starting point: '+esc(g.baseline)+'<br>Target: '+esc(g.target)+'</p>'+
          history.map(h=>'<p><small>'+esc(h.by)+' / '+when(h.at)+'</small><br>'+esc(h.note)+'</p>').join('')+
          (done?'':line(btn('updateGoal:'+id+':'+i,'Update progress'))));
      }).join('')+(m.private&&!host()&&!m.agreed?line(btn('agreeMeeting:'+id,'Agree to commitments',true)):''));
  }
  let eventMonth='',eventDay='';
  async function refreshEvents(month=eventMonth){
    const {start,end,today}=data.eventYear;
    if(!month||month<start.slice(0,7)||month>end.slice(0,7))
      month=(today<start?start:today>end?end:today).slice(0,7);
    const result=await api('events',{month});
    if(month!==eventMonth)eventDay='';
    eventMonth=month;
    data.events=result.events;
    data.eventYear.today=result.today;
  }
  function calendar(){
    const {start,end,today}=data.eventYear;
    const counts=new Map();
    for(const e of data.events)if(e.state!=='Cancelled')counts.set(e.day,(counts.get(e.day)||0)+1);
    const first=new Date(eventMonth+'-01T00:00:00Z');
    const days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
    let html='<div class="event-calendar">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>'<small>'+d+'</small>').join('');
    for(let n=1;n<=days;n++){
      const date=eventMonth+'-'+String(n).padStart(2,'0'),count=counts.get(date)||0;
      html+='<button type="button" data-op="eventDay:'+date+'" aria-pressed="'+(date===eventDay)+'" aria-label="'+date+
        ', '+count+' events" '+(date===today?'aria-current="date" ':'')+(n===1?'style="grid-column:'+(first.getUTCDay()+1)+'"':'')+'>'+
        n+(count?'<strong>'+count+'</strong>':'')+'</button>';
    }
    return '<div class="event-panel"><label>Month<input type="month" id="eventMonth" min="'+start.slice(0,7)+'" max="'+end.slice(0,7)+
      '" value="'+eventMonth+'"></label>'+btn('eventDay','All dates')+
      (data.eventAccess.manage?btn('eventDraft','New event',true):'')+
      '<small>All accessible subjects / India time</small></div>'+html+'</div>';
  }
  function eventCard(e){
    const x=data.eventAccess,live=e.state==='Published';
    let actions='';
    if(x.manage){
      if(e.state==='Draft')actions+=btn('eventPublish:'+e.id,'Publish',true);
      if(live)actions+=btn('eventRoster:'+e.id,'Participants',true);
      if(live&&!e.started)actions+=btn('eventCancel:'+e.id,'Cancel event');
    }
    if(x.register&&live&&!e.started){
      const consent=e.consent&&x.parent;
      if(e.status==='Registered'||e.status==='Pending'){
        if(x.parent||!e.consent||e.status==='Pending')actions+=btn('eventWithdraw:'+e.id,'Withdraw');
      }
      if(e.status!=='Registered'&&e.deadline>=data.eventYear.today){
        if(e.booked<e.capacity&&(!e.consent||x.parent||!e.status))
          actions+=btn('eventRegister:'+e.id,consent?'Give consent and register':e.consent?'Request consent':'Register',true);
        if(consent&&e.status!=='Declined')actions+=btn('eventDecline:'+e.id,'Decline');
      }
    }
    return card(e.title,live?(e.status||e.kind):e.state,
      '<p><strong>'+esc(e.day)+' / '+esc(e.time.slice(0,5))+'</strong><br>'+esc(e.venue)+' / '+esc(subjectName(e.subject))+'</p>'+
      '<p class="reading">'+esc(e.description)+'</p><small>'+esc(e.kind)+' / '+e.booked+' of '+e.capacity+' places filled'+
      (e.consent?' / Parent consent required':'')+'<br>Register by '+esc(e.deadline)+' or before the start, whichever comes first.</small>'+
      (e.attended==null?'':'<p>'+(e.attended?'Participated':'Absent')+(e.award?' / Award: '+esc(e.award):'')+'</p>')+line(actions));
  }
  async function saveEvent(op,body){
    await api(op,body);
    dialog.close();
    await refreshEvents(body.day?.slice(0,7));
    query='';page=0;eventDay='';
    render();
    $('bookStatus').textContent=op==='eventResult'?'Result and portfolio updated.':'Event updated.';
  }
  async function eventAction(op,id){
    if(op==='eventDay'){eventDay=id||'';page=0;return render();}
    if(op==='eventDraft'){
      const {today,start,end}=data.eventYear;
      const dates='type="date" min="'+(today>start?today:start)+'" max="'+end+'"';
      return modal('New event',title+select('kind','Type',choices(['Activity','Competition','Sports','Cultural']))+
        input('venue','Venue','','maxlength="160"')+input('day','Date','',dates)+input('time','Start (India time)','','type="time"')+
        input('deadline','Registration deadline','',dates)+input('capacity','Places','30','type="number" min="1" max="100000"')+
        select('consent','Parent consent',choices(['Required','Not required']))+
        '<label>Details and participation requirements<textarea required maxlength="1200" name="description"></textarea></label>',
        'Save draft',v=>saveEvent(op,{...v,capacity:Number(v.capacity),consent:v.consent==='Required'}));
    }
    const e=data.events.find(r=>r.id===id);
    const payload={id,subject:e.subject,revision:e.revision};
    const details='<p>'+esc(e.day)+' / '+esc(e.time.slice(0,5))+' IST / '+esc(e.venue)+'</p><p>'+esc(e.description)+'</p>';
    if(op==='eventRoster'){
      const {roster}=await api(op,payload);
      modal(e.title,details+(roster.map((r,i)=>card(r.name,r.status,'<p>'+esc(r.code)+
        (r.consent_at?' / Consent: '+when(r.consent_at):'')+(r.attended==null?'':r.attended?' / Participated':' / Absent')+
        (r.award?' / '+esc(r.award):'')+'</p>'+
        (r.status==='Registered'&&e.started?btn('result:'+i,r.attended==null?'Record result':'Correct result'):''))).join('')||'<p>No responses yet.</p>'));
      for(const b of $('bookFields').querySelectorAll('[data-op]'))b.onclick=ev=>{
        ev.stopPropagation();
        const r=roster[Number(b.dataset.op.split(':')[1])];
        modal(r.name,details+select('attendance','Participation',choices(['Participated','Absent']),r.attended===false?'Absent':'Participated')+
          input('award','Award or placing (optional)',r.award||'','maxlength="140"',false)+
          '<p>This publishes participation and awards to the student portfolio. Corrections replace previous entries.</p>',
          'Save result',v=>saveEvent('eventResult',{...payload,student:r.student,revision:r.revision,
            attended:v.attendance==='Participated',award:v.attendance==='Participated'?v.award:''}));
      };
      return;
    }
    const consent=op==='eventRegister'&&e.consent&&data.eventAccess.parent;
    const caption={eventPublish:'Publish',eventCancel:'Cancel event',eventRegister:e.consent&&!consent?'Request consent':'Register',
      eventWithdraw:'Withdraw',eventDecline:'Decline'}[op];
    modal(e.title,details+(consent?'<label class="learning-option"><input type="checkbox" name="agree" required>I consent to participation for '+
      esc(shell.getActiveWard()?.fullName||'the selected student')+'.</label>':''),caption,
      v=>saveEvent(op,{...payload,consent:v.agree==='on'}));
  }
  const groupsTab='Clubs & Houses';
  let groupView='Houses';
  async function refreshGroups(){
    data.community=await api('groups');
  }
  function ranked(rows){
    let rank=0;
    return [...rows].sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name)).map((row,i,all)=>{
      if(!i||row.points!==all[i-1].points)rank=i+1;
      return {...row,rank};
    });
  }
  function groupPanel(match){
    const {groups,members,students,contests,today,ledger}=data.community;
    const manage=data.groupAccess.manage;
    const names=new Map(groups.map(g=>[g.id,g.name]));
    const houses=ranked(groups.filter(g=>g.kind==='House'));
    const views=['Houses','Clubs','Councils','Competitions',...(manage?['Memberships','Points history']:[])];
    if(!views.includes(groupView))groupView='Houses';
    let tools=views.map(v=>btn('groupView:'+v,v,v===groupView)).join('');
    let cards=[];
    if(groupView==='Memberships'){
      tools+='<small>Selected section only. Choose a student to manage memberships and leadership.</small>';
      cards=students.map(s=>({...s,roles:members.filter(m=>m.student===s.id).map(m=>
        names.get(m.id)+(m.leadership?' / '+m.leadership:''))}))
        .filter(s=>match(s.name,s.code,...s.roles)).map(s=>card(s.name,s.code||'Student',
          '<p>'+esc(s.roles.join(' · ')||'No memberships')+'</p>'+line(btn('groupStudent:'+s.id,'Manage memberships'))));
    }else if(groupView==='Competitions'){
      if(manage)tools+=houses.length>=2?btn('contestCreate','New competition',true):'<small>Create at least two houses first.</small>';
      cards=contests.filter(c=>match(c.title,c.day,...c.houses.map(id=>names.get(id)))).map(c=>{
        const scores=c.houses.map((id,i)=>({name:names.get(id),points:c.scores?.[i]}));
        return card(c.title,c.scores?'Results':c.day,
          (c.scores?'<small>'+esc(c.day)+'</small>'+ranked(scores).map(h=>'<p>#'+h.rank+' '+esc(h.name)+' · '+h.points+' points</p>').join(''):
            '<p>'+esc(scores.map(h=>h.name).join(' · '))+'</p>')+
          (manage&&c.day<=today?line(btn('contestScore:'+c.id,c.scores?'Correct results':'Record results')):''));
      });
    }else if(groupView==='Points history'){
      tools+='<small>Latest 50 changes. Correct manual points with an opposite adjustment.</small>';
      cards=ledger.filter(r=>match(names.get(r.house),r.reason)).map(r=>card(names.get(r.house),
        (r.delta>0?'+':'')+r.delta,'<p>'+esc(r.reason)+'</p><small>'+when(r.recorded)+'</small>'));
    }else{
      const kind=groupView.slice(0,-1);
      if(manage)tools+=btn('groupCreate:'+kind,'New '+kind.toLowerCase(),true);
      tools+='<small>Campus-wide for this academic year.</small>';
      cards=(kind==='House'?houses:groups.filter(g=>g.kind===kind)).filter(g=>match(g.name,g.description)).map(g=>{
        const own=family&&members.find(m=>m.id===g.id);
        return card(g.name,g.rank?'Rank '+g.rank:kind,
          (g.rank?'<p class="house-score"><strong>'+g.points+'</strong> points</p>':'')+
          (own?'<p class="group-role">'+esc(own.leadership||'Member')+' · Your '+kind.toLowerCase()+'</p>':'')+
          '<p>'+esc(g.description)+'</p>'+(manage&&g.rank?line(btn('groupPoints:'+g.id,'Adjust points')):''));
      });
    }
    if(!cards.length&&!query)cards=[card(groupView,'No records','<p>Nothing to show yet for this academic year.</p>')];
    return {cards,tools};
  }
  async function saveGroup(op,body){
    await api(op,body);
    dialog.close();
    await refreshGroups();
    query='';page=0;render();
    $('bookStatus').textContent='Saved.';
  }
  function groupAction(op,id){
    const {groups,students,members,contests}=data.community;
    if(op==='groupView'){groupView=id;page=0;query='';return render();}
    if(op==='groupCreate')return modal('New '+id.toLowerCase(),input('name','Name','','maxlength="100"')+
      '<label>Description<textarea name="description" maxlength="400"></textarea></label>',
      'Create',v=>saveGroup(op,{...v,kind:id}));
    if(op==='groupStudent'){
      if(!groups.length)return modal('Memberships','Create a group first.');
      const student=students.find(s=>s.id===id);
      const own=members.filter(m=>m.student===id);
      const current=own.find(m=>m.kind==='House');
      const groupName=g=>g.kind+' / '+g.name;
      modal(student.name,select('group','Group',groups.map(g=>({id:g.id,name:groupName(g)})))+
        '<div id="memberEditor"></div>','Save membership',v=>{
          const g=groups.find(r=>r.id===v.group);
          const previous=g.kind==='House'?current:own.find(m=>m.id===g.id);
          return saveGroup('groupMember',{student:id,id:g.id,version:previous?.version||null,
            leadership:v.leadership,remove:v.operation==='Remove'});
        });
      const field=form.elements.group;
      field.onchange=()=>{
        const g=groups.find(r=>r.id===field.value);
        const existing=own.find(m=>m.id===g.id);
        const transfer=g.kind==='House'&&current&&!existing;
        $('memberEditor').innerHTML=(transfer?'<p>This transfers the student from '+esc(groups.find(r=>r.id===current.id).name)+
          ' and ends their previous house role.</p>':'')+
          (existing?select('operation','Action',choices(['Update','Remove'])):'')+
          input('leadership','Leadership position (optional)',existing?.leadership||'','maxlength="80" placeholder="Captain, president, representative..."',false);
        $('save').textContent=transfer?'Confirm transfer':'Save membership';
      };
      field.onchange();
      return;
    }
    if(op==='groupPoints'){
      const request=crypto.randomUUID();
      return modal(groups.find(g=>g.id===id).name,input('delta','Points to add or subtract','','type="number" min="-10000" max="10000"')+
        input('reason','Reason','','maxlength="100"'),'Apply adjustment',v=>saveGroup(op,{id,request,delta:Number(v.delta),reason:v.reason}));
    }
    if(op==='contestCreate'){
      const {start,end}=data.eventYear;
      return modal('Inter-house competition',input('title','Competition name','','maxlength="100"')+
        input('day','Competition date','','type="date" min="'+start+'" max="'+end+'"')+
        '<fieldset><legend>Choose at least two houses</legend>'+groups.filter(g=>g.kind==='House').map(g=>
          '<label class="learning-option"><input type="checkbox" name="houses" value="'+g.id+'">'+esc(g.name)+'</label>').join('')+'</fieldset>',
        'Schedule',v=>saveGroup(op,{title:v.title,day:v.day,houses:new FormData(form).getAll('houses')}));
    }
    const contest=contests.find(c=>c.id===id);
    modal(contest.title,'<p>Enter the full points for each house. Corrections replace the earlier result.</p>'+
      contest.houses.map((h,i)=>input('score'+i,esc(groups.find(g=>g.id===h).name),contest.scores?.[i]??'',
        'type="number" min="0" max="10000"')).join(''),'Publish results',v=>saveGroup(op,{
          id,revision:contest.revision,scores:contest.houses.map((_,i)=>Number(v['score'+i]))}));
  }
  async function act(op,id,target){
    if(op.startsWith('group')||op.startsWith('contest'))return groupAction(op,id);
    if(op.startsWith('event'))return eventAction(op,id);
    if(['scheduleMeeting','bookMeeting','cancelMeeting','finishMeeting','follow','updateGoal','agreeMeeting','missMeeting'].includes(op))
      return meetingAction(op,id,target);
    if(op==='portfolio')return portfolio(id);
    if(op==='skill')return skillBuilder();
    if(op==='category'){query=id==='all'?'':scenarios[id][0];page=0;return render();}
    if(op==='refresh')return load(data?'':'school');
    if(op==='dismiss')return dialog.close();
    if(op==='tab'){if(id===groupsTab)await refreshGroups();if(id==='Events')await refreshEvents();if(id===meetingsTab)await refreshMeetings();tab=id;query='';page=0;return render();}
    if(op==='search'){query=$('find').value.trim();page=0;return render();}
    if(op==='prev'||op==='next'){page+=op==='prev'?-1:1;return render();}
    if(op==='material')return addMaterial();
    if(op==='question')return modal('Add question',topic+select('kind','Question bank',types)+
      select('difficulty','Difficulty',choices(['Foundation','Standard','Advanced']))+input('prompt','Question','','maxlength="1000"')+
      ['A','B','C','D'].map(k=>input(k,'Choice '+k,'','maxlength="300"')).join('')+
      select('correct','Correct answer',[{id:'',name:'Select'},...choices(['A','B','C','D'])])+
      input('explanation','Practice explanation (optional)','','maxlength="800"',false),'Save question',
      v=>save(op,{...v,choices:[v.A,v.B,v.C,v.D],correct:'ABCD'.indexOf(v.correct)}));
    if(op==='test')return build();
    if(op==='progress'){
      const person=data.progress.find(p=>p.id===id);
      const {items,path=[]}=await api('progress',{student:id});
      return modal(person.name,path.map(t=>insight(t,items)).join('')+items.map(r=>'<p><strong>'+esc(r.title)+'</strong> / '+esc(r.topic)+
        '<br>'+score(r)+readingStats(r)+(r.attempts?' / '+when(r.recorded):'')+'</p>'+
        (data.skills&&r.kind==='LifeSkill'&&r.attempts?btn('scenario:'+r.id+':'+id,r.ratings?'View assessment':'Assess response'):'')).join('')||'No published activities.');
    }
    const r=data.items.find(i=>i.id===id);
    if(op==='scenario')return scenario(r,target);
    if(op==='pending'){
      const {students}=await api('pending',{id});
      return modal(r.title,'<p>Choose a submission to assess.</p>'+line(students.map(s=>
        btn('scenario:'+id+':'+s.id,s.name+' / '+(s.code||'Student'))).join('')||'No pending submissions.'));
    }
    if(['read','words','spell','check'].includes(op))return journey(r,op);
    if(op==='tutor'&&data.tutor)return tutor(r);
    if(op==='open')return open(r);
    modal(op==='publish'?'Publish to this section?':'Archive activity?',esc(r.title)+
      (op==='archive'?'<p>Removes it from current assignments and progress totals.</p>':''),'Confirm',()=>save(op,{id}));
  }
  form.onsubmit=e=>{e.preventDefault();if(submit)run(()=>submit(Object.fromEntries(new FormData(form))));};
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{if(!dialog.open){window.speechSynthesis?.cancel();submit=null;$('bookFields').replaceChildren();}};
  $('books').onclick=e=>{const op=e.target.closest('[data-op]')?.dataset.op;if(op)run(()=>act(...op.split(':')));};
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

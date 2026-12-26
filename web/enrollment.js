(async function(){
  'use strict';
  const shell=window.GGShell;
  const {page,title}=document.body.dataset;
  const life=page==='student_lifecycle',mode=life?'lifecycle':'admissions';
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const btn=(id,text,main=false)=>`<button type="button" class="pill${main?' primary':''}" data-op="${id}">${text}</button>`;
  const input=(name,label,attr='required')=>`<label>${label}<input name="${name}" ${attr}></label>`;
  const opts=items=>items.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  const select=(name,label,items)=>`<label>${label}<select name="${name}" required>${opts(items)}</select></label>`;
  const choices=arr=>arr.map(name=>({id:name,name}));
  shell.mountPage({title,activeNav:page,contentHtml:`
    <section class="schedule registry">
      <article class="dash-card">
        <div class="line"><h2>${title}</h2><div class="line" id="regTools"></div></div>
        <form id="regSearch">
          <div class="fields">
            <label hidden>Institution<select id="regSchool"></select></label>
            <label hidden>Campus<select id="regCampus"></select></label>
            ${life?'':'<label>Stage<select id="regStage"><option value="">All stages</option>'+opts(choices(['Enquiry','Applied','Scheduled','Qualified','Unsuccessful','Waiting','Reserved','Verified','Admitted','Rejected','Cancelled']))+'</select></label>'}
            <label>Search<input id="regQuery" type="search" maxlength="80" placeholder="${life?'Student or admission number':'Applicant name'}"></label>
          </div>
          <div class="line"><button class="pill">Load</button><span class="summary" id="regCount"></span>
            ${btn('prev','Prev')}${btn('next','Next')}</div>
        </form>
        <div class="status" role="status" id="regStatus"></div>
      </article>
      <article class="dash-card records" id="regRows"></article>
      <dialog id="parentInvite" aria-labelledby="parentInviteTitle">
        <h3 id="parentInviteTitle">Parent activation</h3>
        <p id="parentRecipient"></p>
        <p>Share privately. This link expires in 48 hours and cannot be retrieved after closing.</p>
        <p id="localLink" hidden>Local preview only. Use the hosted HTTPS site to share a link.</p>
        <form method="dialog" class="line">
          <button type="button" class="pill primary" id="copyParentInvite">Copy link</button>
          <input readonly hidden id="parentLink" aria-label="Private activation link">
          <button class="pill">Close</button>
        </form>
      </dialog>
      <dialog id="enrollDialog" aria-labelledby="regTitle">
        <form id="regForm">
          <h3 id="regTitle"></h3><div id="regFields"></div>
          <div class="status error" id="regError" role="alert"></div>
          <div class="line">${btn('close','Close')}<button class="pill primary" id="regCommit"></button></div>
        </form>
      </dialog>
    </section>`});
  const school=$('regSchool'),campus=$('regCampus'),dialog=$('enrollDialog'),form=$('regForm');
  const search=$('regSearch'),records=$('regRows'),tools=$('regTools'),status=$('regStatus');
  let number=1,query='',data,campuses=[],commit,busy=false;
  async function api(action,extra={}) {
    const response=await fetch(shell.api('/enrollment/'+action),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'
    },body:JSON.stringify({mode,institutionId:school.value||undefined,campusId:campus.value||undefined,...extra})});
    const out=await response.json();
    if (!out.ok) throw new Error(out.error||'Unable to complete this action.');
    return out;
  }
  async function run(fn) {
    if (busy) return;
    busy=true;
    status.textContent=$('regError').textContent='';
    for (const node of [form,search,records,tools]) node.inert=true;
    try {await fn();}
    catch(e) {
      const target=dialog.open?$('regError'):status;
      target.textContent=e.message;
      target.scrollIntoView({block:'nearest'});
    } finally {
      busy=false;
      for (const node of [form,search,records,tools]) node.inert=false;
    }
  }
  function fill(el,items,preferred) {
    el.innerHTML=opts(items);
    if (items.some(x=>x.id===preferred)) el.value=preferred;
    el.parentElement.hidden=items.length<2;
  }
  const sectionName=t=>[t.term,t.course,t.label].filter(Boolean).join(' / ');
  const sections=rows=>rows.map(t=>({id:t.id,name:sectionName(t)+(t.seats?' ('+Math.max(0,t.seats-t.used)+' free)':'')}));
  const clearance='<label class="tick"><input name="cleared" type="checkbox" required> I verified dues and other obligations manually.</label>';
  const roll=input('roll','Roll number','required maxlength="40"');
  const reason=input('reason','Reason','required minlength="3" maxlength="200"');
  function modal(label,html,action,fn) {
    $('regTitle').textContent=label;
    $('regFields').innerHTML=html;
    $('regError').textContent='';
    $('regCommit').textContent=action||'';
    $('regCommit').hidden=!action;
    commit=fn;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
  }
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{$('regFields').replaceChildren();commit=null;};
  form.onsubmit=e=>{
    e.preventDefault();
    if (commit) run(()=>commit(Object.fromEntries(new FormData(form))));
  };
  function showInvite(link) {
    const box=$('parentInvite'),copy=$('copyParentInvite'),field=$('parentLink');
    const url=new URL('./activate_user.html',location.href);
    url.hash=link.token;
    $('parentRecipient').textContent=link.name+' / '+link.masked;
    $('localLink').hidden=location.protocol==='https:';
    copy.textContent='Copy link';
    copy.onclick=async()=>{
      try { await navigator.clipboard.writeText(url.href); copy.textContent='Copied'; }
      catch {
        if (!box.open) return;
        field.value=url.href;
        field.hidden=false;
        field.select();
      }
    };
    box.onclose=()=>{
      copy.onclick=null;
      field.value=$('parentRecipient').textContent='';
      field.hidden=true;
    };
    box.showModal();
  }
  async function send(action,values) {
    const out=await api(action,values);
    dialog.close();
    if (out.invitation?.link) showInvite(out.invitation.link);
    const outcome={
      Manual:'Private parent link created.',Queued:'Parent invitation queued for SMS.',
      Linked:'Parent account already linked.',Activated:'Parent access already activated.',
      Pending:'Parent invitation already pending. The original link is still valid.',
      Unavailable:'No invitation issued. Ask the school administrator to check User Invitations.',
      Expired:'Previous link expired. Resend from User Invitations.',
      Revoked:'Previous link revoked. Review access in User Invitations.'
    };
    try { await load(); }
    catch (error) {
      if (!out.admission) throw error;
      status.textContent='Admitted as '+out.admission+'. Refresh to update the list.';
      return;
    }
    status.textContent=out.admission?'Admitted as '+out.admission+'. '+(outcome[out.invitation?.status]||'For new parent accounts, use User Invitations.'):
      out.status||'Saved.';
    status.scrollIntoView({block:'nearest'});
  }
  const dateTime=v=>new Date(v).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST';
  function examInfo(e){
    if(!e)return '';
    if(e.kind==='Exempt')return 'Exempt: '+e.reason;
    return [e.kind,dateTime(e.at),e.venue,e.marks==null?'Pass: '+e.pass+'/'+e.maximum:'Score: '+e.marks+'/'+e.maximum].join(' / ');
  }
  const when=value=>value?new Date(value).toLocaleString():'Not scheduled';
  const localTime=value=>{
    const date=new Date(value);
    return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
  };
  async function crm(filter='Open',page=1){
    const d=await api('crm',{filter,page}),m=d.metrics;
    const queues=['Open','Mine','Due','Unassigned','Escalated','Incomplete','Payment','Documents','Offer','Accepted','Waiting'];
    const metrics={'Enquiries':m.total,'Enrolled':m.admitted,'Conversion':(m.total>0?100*m.admitted/m.total:0).toFixed(1)+'%',
      'Callbacks due':m.due,'Incomplete':m.incomplete,'Unpaid':m.unpaid,'Offers pending':m.offers,'Waitlisted':m.waiting};
    if(m.collected!=null)metrics['Fees received']='INR '+(m.collected/100).toLocaleString('en-IN');
    const action=(id,text)=>'<button class="pill" type="button" id="'+id+'">'+text+'</button>';
    modal('Admissions CRM','<div id="crmBoard"><div class="metrics">'+Object.entries(metrics).map(([k,v])=>
      '<div>'+k+'<strong>'+esc(v)+'</strong></div>').join('')+'</div>'+
      '<details><summary>Sources, seats and counsellor workload</summary>'+
      d.sources.map(x=>'<p>'+esc(x.source)+': '+esc(x.admitted)+' enrolled of '+esc(x.total)+'</p>').join('')+
      data.sections.map(t=>'<p>'+esc(sectionName(t))+': '+t.used+' occupied or reserved / '+(t.seats??'unlimited')+'</p>').join('')+
      d.team.map(t=>'<p>'+esc(t.name)+': '+t.workload+' open, '+t.admitted+' enrolled</p>').join('')+'</details>'+
      (!d.team.length?'<p>No counsellors on rotation. School admissions managers can join to receive assignments and reminders.</p>':'')+
      '<div class="line">'+(d.local?action('joinTeam',d.joined?'Leave rotation':'Join rotation'):'')+
      (data.access.approve?action('seatAuto','Seat automation: '+(d.automate?'On':'Off')):'')+'</div>'+
      '<div class="line">'+select('queue','Queue',choices(queues))+action('crmPrev','Prev')+' Page '+page+' '+action('crmNext','Next')+'</div>'+
      (d.items.map((x,i)=>'<section class="record"><div class="identity"><strong>'+esc(x.applicant)+'</strong><small>'+
        esc([x.masked,x.source,x.status,x.task,d.team.find(t=>t.id===x.advisor)?.name||'Unassigned'].filter(Boolean).join(' | '))+
        '</small><small>'+esc((x.escalated?'Escalated | ':'')+'Callback: '+when(x.callback)+(x.task==='Offer'?' | Expires: '+when(x.expires):''))+
        '</small></div>'+action('follow'+i,'Follow up')+action('viewCase'+i,'Open case')+'</section>').join('')||'<p>No matching applications.</p>')+'</div>');
    const back=()=>crm(filter,page);
    form.elements.queue.value=filter;
    form.elements.queue.onchange=e=>run(()=>crm(e.target.value));
    $('crmPrev').disabled=page===1;$('crmNext').disabled=!d.more;
    $('crmPrev').onclick=()=>run(()=>crm(filter,page-1));$('crmNext').onclick=()=>run(()=>crm(filter,page+1));
    if(d.local)$('joinTeam').onclick=()=>run(async()=>{await api('crmSettings',{join:!d.joined});await back();});
    if(data.access.approve)$('seatAuto').onclick=()=>modal('Seat automation',
      '<p>When enabled, expired, unaccepted offers in this campus are cancelled, including existing offers. Vacancies go to waiting applicants in queue order. No automatic refunds or approvals.</p>',
      d.automate?'Disable automation':'Enable automation',async()=>{await api('crmSettings',{automate:!d.automate});await back();});
    d.items.forEach((x,i)=>{
      $('viewCase'+i).onclick=()=>run(async()=>{
        dialog.close();query=$('regQuery').value=x.applicant.slice(0,80);$('regStage').value=x.status;number=1;await load();
      });
      $('follow'+i).onclick=()=>run(async()=>{
        const ref={id:x.id,version:x.version};
        const {history}=await api('crmHistory',ref);
        modal('Follow up: '+x.applicant,'<div id="crmBoard"><div class="line">'+esc(x.masked)+action('crmCall','Call guardian')+action('crmBack','Back to queue')+'</div>'+
          '<div class="fields"><label>Counsellor<select name="advisor"><option value="">Automatic</option>'+opts(d.team)+'</select></label>'+
          select('outcome','Outcome',choices(['Assigned','Called','No answer','Visit planned','Interested','Documents requested','Payment reminder','Completed']))+
          input('callback','Next callback (local time)','type="datetime-local" value="'+localTime(x.callback&&Date.parse(x.callback)>Date.now()?x.callback:Date.now()+86400000)+'"')+
          '</div><label>Internal note<textarea name="note" maxlength="500" rows="3"></textarea></label>'+
          '<small>Completed closes the callback, not the application.</small>'+
          history.map(h=>'<div class="record">'+esc([when(h.created),h.actor||'System',h.outcome,h.advisor,h.note,h.callback&&when(h.callback)].filter(Boolean).join(' | '))+'</div>').join('')+'</div>',
          'Save follow-up',async v=>{
            await api('followUp',{...ref,...v,advisor:v.advisor||null,callback:v.callback?new Date(v.callback).toISOString():null});
            await load();await back();
          });
        form.elements.advisor.value=x.advisor||'';
        form.elements.outcome.onchange=()=>{form.elements.callback.disabled=form.elements.outcome.value==='Completed';};
        $('crmBack').onclick=()=>run(back);
        $('crmCall').onclick=()=>run(async()=>{
          const {mobile}=await api('crmCall',ref);
          if(/^\d{10}$/.test(mobile))location.href='tel:'+mobile;
        });
      });
    });
  }
  async function admission(op,r) {
    if(op==='crm')return crm();
    const available=sections(data.sections);
    const section=select('section','Class or section',available);
    const submit=v=>send(op,{...v,id:r.id,version:r.version});
    if(op==='merit'||op==='portal'){
      return modal(op==='merit'?'Merit list':'Public applications',section,'Continue',async({section})=>{
        const title=available.find(t=>t.id===section).name;
        if(op==='merit'){
          async function show(page){
            const out=await api('merit',{section,page});
            modal('Merit list: '+title,'<p>Passing results by percentage. Ties share a rank. Exempt applicants are not ranked.</p>'+
              (out.rows.map(x=>'<p><strong>'+esc(x.position)+'. '+esc(x.applicant)+'</strong> | '+esc(x.percent)+'% | '+esc(x.status)+'</p>').join('')||'No passing results yet.')+
              '<div class="line"><button type="button" class="pill" id="rankBack">Prev</button><span>Page '+page+'</span><button type="button" class="pill" id="rankNext">Next</button></div>');
            $('rankBack').disabled=page===1;$('rankNext').disabled=!out.more;
            $('rankBack').onclick=()=>run(()=>show(page-1));$('rankNext').onclick=()=>run(()=>show(page+1));
          }
          return show(1);
        }
        const {current,finance,plans,boards=[]}=await api('portal',{section});
        const link=id=>{
          const url=new URL('/apply.html',new URL(shell.api('/enrollment/list'),location.href));
          url.search=new URLSearchParams({institutionId:school.value,campusId:campus.value,portal:id});
          return '<label>Share this application link<input readonly value="'+esc(url.href)+'"></label>';
        };
        modal(title,(current?.enabled?link(current.id):'')+
          (boards.length>1?select('boardId','Education board',[{id:'',name:'Choose board'},...boards]):'')+
          '<p>Changes apply to new applications only. Existing applicants retain access to their tracking page.</p>'+
          '<label class="tick"><input type="checkbox" name="open" '+(current?.enabled?'checked':'')+'> Accept public applications</label>'+
          (finance?'<div class="fields">'+input('amount','Application fee (INR)','type="number" step="0.01" min="0" max="100000" required value="'+(current?.amount||0)/100+'"')+
            '<label>Invoice on enrollment<select name="plan"><option value="">No automatic invoice</option>'+
            opts(plans.map(p=>({id:p.id,name:p.name+' | INR '+p.total/100})))+'</select></label></div>':
            '<p>Application fee: INR '+(current?.amount||0)/100+'. Fee settings require fee plan access.</p>'),
          'Save intake',async v=>{
            const result=await api('publish',{section,boardId:v.boardId||(boards.length===1?boards[0].id:undefined),open:!!v.open,amount:finance?Math.round(Number(v.amount)*100):current?.amount||0,
              plan:finance?v.plan||null:current?.plan||null});
            modal(v.open?'Applications open':'Applications closed',v.open?link(result.id):'<p>New applications are closed.</p>');
          });
        if(finance)form.elements.plan.value=current?.plan||'';
        if(boards.length>1)form.elements.boardId.value=current?.board_id||'';
      });
    }
    if(op==='proofs'){
      const {files}=await api(op,{id:r.id,version:r.version});
      return modal('Document copies: '+r.name,files.map(f=>'<h3>'+esc(f.kind)+'</h3><img style="width:100%" alt="'+esc(f.kind)+' proof" src="data:image/jpeg;base64,'+esc(f.image)+'">').join('')||'No copies uploaded. Verify originals in person.');
    }
    if(op==='offer')return modal('Offer admission: '+r.name,
      '<p>The letter will appear on the applicant’s private tracking page. The seat remains reserved until approval, rejection or cancellation.</p>'+
      input('days','Valid for (days)','type="number" required min="1" max="90" value="7"'),'Issue offer',v=>submit({days:Number(v.days)}));
    if(op==='apply'||op==='details'){
      const info=await api('details',{id:r.id,version:r.version});
      const f=info.form||{};
      const summary='<p>'+esc([r.name,info.relation+': '+info.parent,r.masked,sectionName(data.sections.find(t=>t.id===r.section)||{})].join(' / '))+'</p>';
      if(op==='details')return modal('Application',summary+'<p>'+esc([f.dob,f.gender,f.previous].filter(Boolean).join(' / ')||'No application form on file.')+'</p>'+
        Object.entries(f.registration?.answers||{}).map(([key,v])=>'<p>'+esc(f.registration.labels[key])+': '+
          esc(key.endsWith('.mobileNumber')?'******'+String(v).slice(-4):v)+'</p>').join('')+
        '<p>'+esc(examInfo(r.assessment))+'</p><p>'+esc(r.documents||r.reason)+'</p>');
      let extra;
      modal('Application form',summary+'<div class="fields">'+input('dob','Date of birth','type="date" required value="'+esc(f.dob)+'"')+
        select('gender','Gender',choices(['PREFER_NOT_TO_SAY','MALE','FEMALE','OTHER']))+
        input('previous','Previous school (if transferring)','maxlength="120" value="'+esc(f.previous)+'"')+'</div>'+
        '<label class="tick"><input type="checkbox" name="declared" required> I confirm the information is accurate.</label>',
        'Submit application',v=>submit({gender:'PREFER_NOT_TO_SAY',previous:'',...v,registration:extra?.collect(),declared:v.declared==='on'}));
      if(f.gender)form.elements.gender.value=f.gender;
      if(info.revision){
        const host=document.createElement('div');host.className='fields';$('regFields').append(host);
        extra=GGRegistration(form,host,info.revision,info.fields,{},f.registration?.answers);
        dialog.addEventListener('close',()=>extra.destroy(),{once:true});
      }
      return;
    }
    if(op==='schedule')return modal('Entrance assessment / '+r.name,'<div class="fields">'+
      select('kind','Type',choices(['Written','Interview','Practical']))+input('at','Start (device time)','type="datetime-local" required')+
      input('venue','Venue','required maxlength="80"')+input('maximum','Maximum marks','type="number" min="1" max="1000" required')+
      input('pass','Pass mark','type="number" min="1" required')+'</div>','Schedule',
      v=>submit({...v,at:new Date(v.at).toISOString(),maximum:Number(v.maximum),pass:Number(v.pass)}));
    if(op==='score')return modal('Record result / '+r.name,'<p>'+esc(examInfo(r.assessment))+'</p>'+
      input('marks','Marks earned','type="number" min="0" max="'+r.assessment.maximum+'" required'),'Save result',v=>submit({marks:Number(v.marks)}));
    if(op==='reject'||op==='exempt')return modal((op==='reject'?'Reject application':'Exempt from assessment')+' / '+r.name,
      select('reason','Reason',[{id:'',name:'Choose reason'},...choices(op==='reject'?['Eligibility','Assessment','Incomplete documents','No vacancy','Duplicate']:
      ['Direct admission','Age-based intake','Transfer policy'])]),'Confirm',submit);
    if(op==='verify'){
      const info=await api('details',{id:r.id,version:r.version});
      const evidence=choices(['Missing','Resubmit','Verified']);
      modal('Inspect originals / '+r.name,'<p>'+esc(r.parent)+' / '+esc(r.masked)+'</p><div class="fields">'+
        select('birth','Birth proof',evidence)+select('guardian','Guardian proof',evidence)+
        select('school','Previous school records',[...evidence,{id:'Not required',name:'Not required'}])+'</div>'+
        '<p>Missing documents keep the seat reserved. Verify mobile ownership before final clearance.</p>'+
        input('mobile','Re-enter verified parent mobile','type="tel" pattern="[0-9]{10}" maxlength="10"')+
        '<label class="tick"><input name="confirmed" type="checkbox"> I verified the relationship and mobile ownership.</label>',
        'Save checks',v=>submit({...v,confirmed:v.confirmed==='on'}));
      if(info.form?.documents)for(const kind of ['birth','guardian','school']){
        const field=form.elements[kind];
        if(!info.form.documents.includes(kind)){
          field.add(new Option('Not required','Not required'));field.value='Not required';
          field.closest('label').style.display='none';
        }else if(info.form.requiredDocuments?.includes(kind))field.querySelector('option[value="Not required"]')?.remove();
        else if(info.form.requiredDocuments&&!field.querySelector('option[value="Not required"]'))field.add(new Option('Not required','Not required'));
      }
      for(const [key,value] of Object.entries(r.checks||{}))form.elements[key].value=value;
      return;
    }
    if (op==='enquire') {
      modal('New enquiry',`<div class="fields">${section}
        ${data.access.manage?select('source','Source',choices(['Walk-in','Telephone','Referral','Website'])):''}
        ${input('first','First name','required maxlength="80"')}${input('last','Last name','maxlength="80"')}
        ${select('relation','Relationship',choices(['Father','Mother']))}
        ${input('parent','Parent name','required maxlength="80"')}
        ${input('mobile','Parent mobile','required type="tel" pattern="[0-9]{10}" maxlength="10" inputmode="numeric"')}</div>`,
        'Submit enquiry',v=>send(op,v));
    } else if (op==='capacity') {
      modal('Seat limits','<p>Reserved and verified applications hold a seat. Without a limit, reservations are unrestricted.</p><div class="fields">'+section+
        input('seats','Total seats','type="number" min="1" max="10000" required')+'</div><p id="seatInfo"></p>',
        'Set capacity',v=>send(op,{...v,seats:Number(v.seats)}));
      const f=form.elements;
      f.section.onchange=()=>{
        const t=data.sections.find(x=>x.id===f.section.value);
        f.seats.value=t.seats||'';
        $('seatInfo').textContent=t.used+' seats in use';
      };
      f.section.onchange();
    } else {
      const labels={reserve:'Check and reserve seat',cancel:'Cancel application',verify:'Verify documents',approve:'Approve admission'};
      const extra={reserve:'If no seats remain, the applicant joins the waiting list.',cancel:'This releases any reserved seat.',
        approve:'<p>Verified: '+esc(r.documents)+'</p><div class="fields">'+roll+
          (r.intake?.plan?'<input type="hidden" name="plan" value="Configured"></div><p>Enrolls and issues the configured fee plan invoices.</p>':
          input('plan','Fee plan reference','required maxlength="80"')+'</div><p>No invoice will be generated.</p>')+
          (data.inviteChannels?.length?select('delivery','New parent access',[
            ...data.inviteChannels.map(id=>({id,name:id==='SMS'?'Send SMS':'Create private link'})),
            {id:'NONE',name:'Invite later'}
          ])+'<p>Existing accounts and pending links will be kept.</p>':'')};
      const info=op==='approve'?await api('details',{id:r.id,version:r.version}):null;
      let entry;
      modal(labels[op],'<p>'+esc([r.name,r.parent,r.masked].filter(Boolean).join(' / '))+'</p>'+extra[op],'Confirm',
        v=>send(op,{...v,registration:entry?.collect(),confirmed:v.confirmed==='on',id:r.id,version:r.version}));
      if(info?.revision){
        const host=document.createElement('div');host.className='fields';$('regFields').append(host);
        entry=GGRegistration(form,host,info.revision,info.admission,{},{},info.form?.registration?.answers);
        dialog.addEventListener('close',()=>entry.destroy(),{once:true});
      }
    }
  }
  const docNumber=x=>'GG-'+String(x.serial).padStart(7,'0');
  window.addEventListener('beforeprint',()=>{
    const sheets=dialog.open&&form.querySelector('.docSheets');
    if(sheets)document.body.append(sheets);
  });
  window.addEventListener('afterprint',()=>{
    const sheets=document.querySelector('body>.docSheets');
    if(sheets)$('regFields').append(sheets);
  });
  const docDate=v=>new Date(v).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'});
  function documentMarkup(x){
    const d=x.details;
    const qr='<img class="docQr" alt="Verification reference" src="'+esc(x.qr)+'">';
    if(x.kind==='ID Card')return `<article class="studentCard">
      <header><strong>${esc(d.school)}</strong><small>${esc(d.campus)} | Student ID</small></header>
      <div class="cardDetails"><div class="portrait">Photo</div><div><strong>${esc(d.name)}</strong>
        <div>${esc(d.admission)}</div><div>${esc([d.course,d.label,d.roll&&'Roll '+d.roll].filter(Boolean).join(' / '))}</div></div>${qr}</div>
      <footer>${docNumber(x)} &middot; ${esc(d.term)} &middot; Until ${docDate(d.expiry)}</footer></article>`;
    const line=x.kind==='Transfer'?'has left this institution':x.kind==='Study'?'studied at this institution':'is enrolled at this institution';
    return `<article class="studentCert"><header><h2>${esc(d.school)}</h2>${esc(d.campus)}</header>
      <p>${docNumber(x)} &middot; Issued ${docDate(x.date)}</p><h3>${esc(x.kind)} Certificate</h3>
      <p>This is to certify that <strong>${esc(d.name)}</strong>, admission number ${esc(d.admission)}, ${line}.</p>
      <p>${esc(sectionName(d))}</p><footer>${qr}<strong>${esc(d.signer||'Authorised signatory')}</strong></footer>
      <small>Reference: ${esc(x.id)}</small></article>`;
  }
  async function previewDocuments(docs){
    modal('Document preview','<p id="docHint"></p><div class="docSheets">'+docs.map(documentMarkup).join('')+'</div>',
      'Print / Save PDF',()=>window.print());
    const cards=Array.from(document.querySelectorAll('.studentCard'));
    const hint=$('docHint');
    if(!cards.length)return;
    hint.textContent='Loading photos...';
    let missing=0,next=0;
    async function photos(){
      while(next<cards.length&&dialog.open){
        const i=next++,path=docs[i].photo;
        if(!path){missing++;continue;}
        try{
          const res=await fetch(shell.api('/files/read'),{method:'POST',cache:'no-store',redirect:'error',
            headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
            body:JSON.stringify({institutionId:school.value,path})});
          if(!res.ok)throw Error();
          const blob=await res.blob();
          if(!/^image\/(jpeg|png|webp)$/.test(blob.type))throw Error();
          const img=new Image();img.alt='Student photo';
          img.src=URL.createObjectURL(blob);
          try{await img.decode();cards[i].querySelector('.portrait').replaceChildren(img);}
          finally{URL.revokeObjectURL(img.src);}
        }catch{missing++;}
      }
    }
    await Promise.all(Array.from({length:4},photos));
    const outside=docs.filter(x=>x.state!=='Valid').length;
    hint.textContent=[missing&&missing+' photo(s) unavailable. Check student records and photo access.',
      outside&&outside+' card(s) outside their valid placement or year.','Print at 100% scale.'].filter(Boolean).join(' ');
  }
  async function openDocument(reference){
    const out=await api('documentRead',{reference});
    await previewDocuments([out.document]);
  }
  async function documentTools(){
    const {config}=await api('documentSettings');
    const toggle=(key,text)=>'<label class="tick"><input type="checkbox" name="'+key+'" '+(config[key]?'checked':'')+'>'+text+'</label>';
    modal('Student documents','<div class="line"><button type="button" class="pill" id="docBatch">Section batch</button>'+
      '<button type="button" class="pill" id="docVerify">Verify reference</button></div>'+
      '<h4>Automatic issuance for this campus</h4><p>Applies to future events. Issued documents appear in student history.</p>'+
      toggle('cards','ID card on admission or placement change')+toggle('bonafide','Bonafide certificate on admission')+
      toggle('transfer','Transfer certificate after cleared exit or graduation')+
      input('signer','Certificate signature title','required maxlength="65" value="'+esc(config.signer)+'"'),
      'Save settings',v=>send('documentSettings',{config:{signer:v.signer,cards:!!v.cards,transfer:!!v.transfer,bonafide:!!v.bonafide}}));
    $('docVerify').onclick=()=>modal('Verify document',input('reference','Scan or paste the QR reference','required maxlength="36"'),
      'Verify',async v=>{
        const {document:x}=await api('documentVerify',v);
        modal('Verification: '+x.state,'<p>'+esc([docNumber(x),x.kind,x.name,x.admission,x.term,docDate(x.date)].filter(Boolean).join(' | '))+'</p>');
      });
    $('docBatch').disabled=!data.sections.length;
    $('docBatch').onclick=()=>modal('Section batch','<div class="fields">'+select('section','Section',sections(data.sections))+
      select('kind','Document',choices(['ID Card','Bonafide','Study']))+'</div>','Choose students',v=>documentRoster(v,1));
  }
  async function documentRoster(v,page){
    const {rows,more}=await api('documentRoster',{section:v.section,page});
    modal(v.kind+' / Page '+page,'<p>Generate up to 50 at a time. Matching documents are reused. Changing pages resets selection.</p>'+
      '<div class="line"><button type="button" id="docPrev" class="pill">Prev</button><button type="button" id="docNext" class="pill">Next</button></div>'+
      '<label class="tick"><input type="checkbox" id="docAll">Select this page</label>'+
      (rows.map(x=>'<label class="tick"><input type="checkbox" name="pupil" value="'+esc(x.id)+'">'+
        esc([x.roll,x.name,x.admission].filter(Boolean).join(' | '))+'</label>').join('')||'No active placements.'),
      rows.length?'Generate selected':'',async()=>{
        const ids=new FormData(form).getAll('pupil');
        if(!ids.length)throw Error('Select at least one student.');
        const out=await api('documentBatch',{...v,ids});
        await previewDocuments(out.documents);
      });
    $('docPrev').disabled=page===1;$('docNext').disabled=!more;
    $('docPrev').onclick=()=>run(()=>documentRoster(v,page-1));
    $('docNext').onclick=()=>run(()=>documentRoster(v,page+1));
    $('docAll').onchange=e=>form.querySelectorAll('[name=pupil]').forEach(x=>x.checked=e.target.checked);
  }
  async function batchHistory(page=1){
    const {batches,more}=await api('yearHistory',{page});
    modal('Transition history',batches.map(b=>'<section class="history"><strong>'+esc(b.source)+' to '+
      esc(b.target||'Graduation')+'</strong><p>'+b.total+' students / '+new Date(b.date).toLocaleString()+
      '</p><small>'+esc(b.reason)+' / '+esc(b.id)+'</small></section>').join('')||'No completed transitions.');
    for(const n of [page-1,page+1]){
      if(!n||n>page&&!more)continue;
      const button=document.createElement('button');
      button.type='button';button.className='pill';button.textContent=n<page?'Previous':'Next';
      button.onclick=()=>run(()=>batchHistory(n));$('regFields').append(button);
    }
  }
  function transitionStart(){
    modal('Academic year transition','<p>Move up to 200 students at a time within this campus. Set up the next year and its sections in Academics first. This does not change the school-wide current year.</p>'+
      select('source','From class and section',data.sections.map(t=>({id:t.id,name:sectionName(t)})))+
      select('year','Destination year',[]),'Load roster',v=>transitionRoster(v,1));
    const f=form.elements;
    f.source.onchange=()=>{
      const source=data.sections.find(t=>t.id===f.source.value);
      const years=new Map(data.sections.filter(t=>source.start&&t.start>source.start).map(t=>[t.year,t.term]));
      f.year.innerHTML=opts([...years].map(([id,name])=>({id,name})))+'<option value="graduate">Graduation only</option>';
    };
    f.source.onchange();
  }
  async function transitionRoster(scope,page){
    const {students,more}=await api('roster',{source:scope.source,page});
    if(!students.length)throw Error('No active students in this section.');
    const source=data.sections.find(t=>t.id===scope.source);
    const grad=scope.year==='graduate';
    const targets=data.sections.filter(t=>t.year===scope.year);
    const kinds=[{id:'skip',name:'Leave unchanged'},...(!grad?choices(['Promoted','Detained']):[]),{id:'Alumni',name:'Graduate'}];
    modal(sectionName(source)+' / '+students.length+' students',
      '<p>Choose a group decision or edit individual rows. Existing invoices and credits stay on the student account.</p>'+
      '<div class="line"><button class="pill" type="button" id="earlier">Prev</button> Page '+page+
      ' <button class="pill" type="button" id="later">Next</button></div>'+
      '<div class="fields">'+select('allKind','Group decision',kinds)+
      '<label>Allocate to<select name="allSection"></select></label>'+
      '<label>First roll (blank keeps existing)<input type="number" name="first" min="1" max="9999999"></label></div>'+
      '<button class="pill" id="applyGroup" type="button">Apply to this page</button>'+
      '<div id="yearRoster">'+students.map((st,i)=>'<section class="record"><div class="identity"><strong>'+esc(st.name)+
        '</strong><small>'+esc(st.admission)+' / Roll '+esc(st.roll)+'</small></div>'+
        select('k'+i,'Decision',kinds)+'<label>Section<select name="s'+i+'"></select></label>'+
        input('r'+i,'Roll','maxlength="40" value="'+esc(st.roll)+'"')+'</section>').join('')+'</div>'+
      reason+'<div id="yearClearance" hidden>'+clearance+'</div>',
      'Preview changes',async v=>{
        const decisions=students.flatMap((st,i)=>{
          const kind=v['k'+i];
          if(kind==='skip')return [];
          return [{id:st.id,revision:st.revision,kind,...(kind==='Alumni'?{cleared:v.cleared==='on'}:
            {section:v['s'+i],roll:v['r'+i]})}];
        });
        if(!decisions.length)throw Error('Choose at least one student to move or graduate.');
        const onlyGraduates=decisions.every(d=>d.kind==='Alumni');
        const out=await api('previewYear',{source:scope.source,year:onlyGraduates?null:scope.year,reason:v.reason,decisions});
        const draft=document.createDocumentFragment(),restore=commit,label=$('regTitle').textContent;
        draft.append(...$('regFields').childNodes);
        modal('Review '+decisions.length+' changes','<p>'+esc(sectionName(source))+' / '+esc(onlyGraduates?'Graduation':targets[0].term)+
          ' / '+(students.length-decisions.length)+' unchanged on this page.</p><p>'+esc(v.reason)+'</p>'+
          '<button type="button" class="pill" id="yearBack">Edit allocation</button>'+
          out.review.map(x=>'<section class="history"><strong>'+esc(x.name)+' / '+esc(x.admission)+'</strong><p>'+
            esc(x.kind==='Alumni'?'Graduate':x.kind+' / '+x.destination)+'</p></section>').join('')+
          '<label class="tick"><input name="approveTransition" type="checkbox" required> I approve these immediate changes.</label>',
          'Confirm transition',async()=>{
            const result=await api('commitYear',{batch:out.batch,confirmed:true});
            dialog.close();number=1;await load();
            status.textContent=result.completed+' students processed. Batch '+result.batch;
          });
        $('yearBack').onclick=()=>{
          modal(label,'','Preview changes',restore);
          $('regFields').append(draft);
        };
      });
    const f=form.elements;
    function setSection(kind,section,roll){
      const placement=['Promoted','Detained'].includes(kind);
      section.disabled=!placement;section.required=placement;
      if(roll){roll.disabled=!placement;roll.required=placement;}
      const eligible=targets.filter(t=>(t.courseId===source.courseId)===(kind==='Detained'));
      section.innerHTML=placement?opts(sections(eligible)):'';
      if(placement&&!eligible.length)section.add(new Option('No matching section',''));
    }
    function clearanceRequired(){
      const needed=students.some((_,i)=>f['k'+i].value==='Alumni');
      $('yearClearance').hidden=!needed;f.cleared.disabled=!needed;f.cleared.checked=false;
    }
    f.allKind.onchange=()=>{
      setSection(f.allKind.value,f.allSection,f.first);
      f.allSection.required=f.first.required=false;
    };
    f.allKind.onchange();
    students.forEach((_,i)=>{
      const kind=f['k'+i];
      kind.onchange=()=>{setSection(kind.value,f['s'+i],f['r'+i]);clearanceRequired();};
      setSection(kind.value,f['s'+i],f['r'+i]);
    });
    clearanceRequired();
    $('applyGroup').onclick=()=>{
      f.allSection.required=!f.allSection.disabled;
      const valid=f.allSection.reportValidity()&&f.first.reportValidity();
      f.allSection.required=false;
      if(!valid)return;
      students.forEach((st,i)=>{
        f['k'+i].value=f.allKind.value;
        setSection(f.allKind.value,f['s'+i],f['r'+i]);
        f['s'+i].value=f.allSection.value;
        f['r'+i].value=f.first.value?Number(f.first.value)+i:st.roll||'';
      });
      clearanceRequired();
      f.allKind.value='skip';
      f.allKind.onchange();
    };
    $('earlier').disabled=page===1;$('later').disabled=!more;
    for(const [id,n] of [['earlier',page-1],['later',page+1]]){
      $(id).onclick=()=>{
        if(students.some((_,i)=>f['k'+i].value!=='skip'))return $('regError').textContent='Finish this page or reset the group to Leave unchanged first.';
        run(()=>transitionRoster(scope,n));
      };
    }
  }
  const rupees=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(value)/100);
  let transferPage=1,requests=[];
  async function transferSubmit(values,message){
    await api('transfer',values);
    dialog.close();
    await load();
    status.textContent=message;
  }
  async function transfers(op,r){
    if(op==='transferNew'){
      const {destinations}=await api('transfer',{operation:'list'});
      if(!destinations.length)throw Error('There is no other active campus in this institution.');
      return modal('Transfer request: '+r.name,
        '<p>The student stays here until a different account approves the request.</p>'+
        select('destination','Receiving campus',[{id:'',name:'Choose campus'},...destinations])+reason,
        'Submit request',v=>transferSubmit({...v,operation:'request',id:r.id,revision:r.revision},'Transfer sent for approval.'));
    }
    if(['transfers','transferNext','transferPrev'].includes(op)){
      const page=op==='transfers'?1:transferPage+(op==='transferNext'?1:-1);
      const out=await api('transfer',{operation:'list',page});
      transferPage=page;
      requests=out.requests;
      const html=requests.map((x,i)=>{
        const pending=x.state==='Pending';
        const actions=!pending?'':x.mine?btn('transferCancel:'+i,'Withdraw'):
          data.access.reviewTransfer?btn('transferReject:'+i,'Reject')+btn('transferReview:'+i,'Review',true):'';
        return '<section class="history"><strong>'+esc(x.snapshot.name)+' / '+esc(x.snapshot.admission)+'</strong>'+
          '<p>'+esc(x.snapshot.campus)+' to '+esc(x.destination)+' &middot; '+esc(x.state)+'</p>'+
          '<small>'+esc(sectionName(x.snapshot))+' &middot; '+new Date(x.requested).toLocaleDateString('en-IN')+'</small>'+
          '<p>'+esc(x.reason)+'</p>'+(x.note?'<p>'+esc(x.note)+'</p>':'')+
          (x.placement?'<p>'+esc(sectionName(x.placement))+' / Roll '+esc(x.placement.roll)+
            '<br>Due '+rupees(x.dues)+' / Credit '+rupees(x.credit)+'</p>':'')+
          '<div class="line">'+actions+'</div></section>';
      }).join('');
      return modal('Transfers from '+campus.selectedOptions[0].textContent,(html||'<p>No transfer requests.</p>')+
        (page>1?btn('transferPrev','Previous'):'')+(out.more?btn('transferNext','Next'):''));
    }
    const [command,index]=op.split(':'),x=requests[Number(index)];
    const description=x.snapshot.name+' to '+x.destination;
    if(command==='transferCancel')return modal('Withdraw transfer?',esc(description),'Withdraw request',
      ()=>transferSubmit({operation:'cancel',id:x.id},'Request withdrawn.'));
    if(command==='transferReject')return modal('Reject transfer: '+description,reason,'Reject request',
      v=>transferSubmit({...v,operation:'reject',id:x.id},'Request rejected.'));
    const {sections:targets,dues,available}=await api('transfer',{operation:'preview',id:x.id});
    modal('Approve transfer: '+description,'<p>'+esc(x.reason)+'</p>'+
      select('section','Receiving class and section',sections(targets))+roll+
      '<p>Outstanding fees: <strong>'+rupees(dues)+'</strong><br>Unused credit: <strong>'+rupees(available)+'</strong></p>'+
      '<p>Approval moves the student and both balances immediately. Previous receipts stay at the original campus.</p>'+
      '<p>Linked parents and students keep their login. They may need to sign in again or switch campuses. Disabled access stays disabled.</p>',
      'Approve and transfer',v=>transferSubmit({...v,id:x.id,operation:'approve',dues,available},'Student and balances transferred.'));
  }
  async function lifecycle(op,r) {
    if(op.startsWith('transfer'))return transfers(op,r);
    if(op==='documents')return documentTools();
    if(op==='transition')return transitionStart();
    if(op==='batches')return batchHistory();
    const key={id:r.id,revision:r.revision};
    if (op==='history') {
      const {history}=await api('history',key);
      modal(r.name+' / History',history.map((x,i)=>`<section class="history">
        <strong>${esc(x.kind)}</strong> &middot; ${new Date(x.date).toLocaleDateString('en-IN')}
        <small>${esc(sectionName(x.details.snapshot||x.details))} ${x.details.next?' to '+esc(sectionName(x.details.next)):''}</small>
        <p>${esc(x.details.reason||x.details.plan||'')}</p>
        ${x.details.batch?'<small>Roll '+esc(x.details.snapshot.roll)+' / '+esc(x.details.next?.roll||'Graduated')+' / Batch '+esc(x.details.batch)+'</small>':''}
        ${data.access.issue&&x.serial?docNumber(x)+' '+(x.revoked?'Revoked':btn('print'+i,'Open document')+btn('printRevoke'+i,'Revoke')):''}</section>`).join('')||'No recorded events.');
      form.querySelectorAll('[data-op^=print]').forEach(b=>b.onclick=()=>{
        const revoke=b.dataset.op.startsWith('printRevoke');
        const x=history[Number(b.dataset.op.slice(revoke?11:5))];
        if(!revoke)return run(()=>openDocument(x.id));
        modal('Revoke '+docNumber(x)+'?','<p>This permanently invalidates the reference.</p>'+
          select('reason','Reason',choices(['Lost','Incorrect details','Damaged','Issued in error'])),
          'Revoke document',v=>send('documentRevoke',{...v,reference:x.id}));
      });
    } else if (op==='issue') {
      modal('Issue document: '+r.name,select('kind','Document',choices(r.status==='Active'?['ID Card','Bonafide','Study']:['Transfer','Study'])),
        'Issue',async v=>{
          const out=await api('issue',{...key,...v});
          await openDocument(out.reference);
        });
    } else if (op==='exit') {
      modal('Close enrolment: '+r.name,select('kind','Exit type',choices(['Withdrawn','Alumni']))+reason+clearance,
        'Close enrolment',v=>send(op,{...key,...v,cleared:v.cleared==='on'}));
    } else {
      modal('Move student: '+r.name,`<p>This changes the current enrolment immediately.</p><div class="fields">
        ${select('kind','Movement',choices(['Promoted','Detained','Transferred']))}
        ${select('section','New class and section',sections(data.sections))}${roll}${reason}</div>`,
        'Confirm move',v=>send(op,{...key,...v,destination:campus.value}));
    }
  }
  function actions(r) {
    const a=data.access,stage=r.status;
    if (life) return btn('history','History')+
      (a.requestTransfer&&stage==='Active'?btn('transferNew','Request transfer'):'')+
      (a.promote&&stage==='Active'?btn('move','Move')+btn('exit','Exit'):'')+
      (a.issue&&stage!=='Inactive'?btn('issue','Issue document'):'');
    const details=a.manage||a.approve||a.parent?btn('details','View form'):'';
    if (['Cancelled','Admitted','Rejected'].includes(stage)) return details;
    if(r.intake?.amount&&!r.intake.paid)return details+(a.manage?btn('cancel','Cancel'):'');
    if(r.intake&&stage==='Verified'&&!r.intake.accepted)return details+(a.approve?btn('offer',r.intake.expires?'Reissue offer':'Issue offer',true)+btn('reject','Reject'):'')+(a.manage?btn('cancel','Cancel'):'');
    return details+((a.manage||a.parent)&&['Enquiry','Applied'].includes(stage)?btn('apply',stage==='Enquiry'?'Apply':'Edit form',true):'')+
      (a.manage&&['Applied','Scheduled','Unsuccessful'].includes(stage)?btn('schedule',stage==='Applied'?'Schedule assessment':'Reschedule'):'')+
      (a.manage&&stage==='Scheduled'?btn('score','Record result',true):'')+
      (a.approve&&stage==='Applied'?btn('exempt','Exempt'):'')+
      (a.approve?btn('reject','Reject'):'')+
      (a.manage&&['Qualified','Waiting'].includes(stage)?btn('reserve',stage==='Waiting'?'Retry seat':'Reserve',true):'')+
      (a.manage&&stage==='Reserved'?(r.intake?btn('proofs','Review copies'):'')+btn('verify','Verify',true):'')+
      (a.approve&&stage==='Verified'?btn('approve','Approve',true):'')+(a.manage?btn('cancel','Cancel'):'');
  }
  async function load() {
    tools.replaceChildren();records.replaceChildren();$('regCount').textContent='';
    if (!campus.value) throw new Error('No accessible campus.');
    data=await api('list',{page:number,search:query,stage:$('regStage')?.value||undefined});
    const a=data.access;
    if(life&&a.promote)tools.innerHTML=btn('batches','Transition history')+
      (data.sections.length?btn('transition','Academic year transition',true):'');
    if(life&&a.issue)tools.insertAdjacentHTML('beforeend',btn('documents','Documents'));
    if(life&&(a.requestTransfer||a.reviewTransfer))tools.insertAdjacentHTML('beforeend',btn('transfers','Campus transfers'));
    if (!life&&data.sections.length) tools.innerHTML=(a.manage?btn('crm','Admissions CRM')+btn('portal','Public applications')+btn('capacity','Seat limits'):'')+
      (a.manage||a.approve?btn('merit','Merit list'):'')+
      (a.manage||a.parent?btn('enquire','New enquiry',true):'');
    $('regCount').textContent='Page '+number+' | '+data.items.length+' shown';
    search.querySelector('[data-op=prev]').disabled=number===1;
    search.querySelector('[data-op=next]').disabled=!data.more;
    records.innerHTML=data.items.map((r,i)=>{
      const t=data.sections.find(x=>x.id===r.section);
      return `<section class="record" data-index="${i}"><div class="identity"><strong>${esc(r.name)}</strong>
        ${r.intake?'<small>Public application | '+(r.intake.amount?'INR '+r.intake.amount/100+(r.intake.paid?' paid':' pending'):'No application fee')+
          (r.intake.accepted?' | Offer accepted':r.intake.expires?' | Offer expires '+new Date(r.intake.expires).toLocaleString():'')+(r.intake.invoice?' | Invoiced':'')+'</small>':''}
        <small>${esc([r.admission,r.source,r.masked,t&&sectionName(t),r.plan].filter(Boolean).join(' | '))}</small>
        ${life?'':'<small>'+esc([examInfo(r.assessment),r.reason,...Object.entries(r.checks||{}).map(([k,v])=>k+': '+v)].filter(Boolean).join(' | '))+'</small>'}</div>
        <span class="badge">${esc(r.status)}</span><div class="line">${actions(r)}</div></section>`;
    }).join('')||(!life&&!data.sections.length?'Set up classes for the current academic year first.':'No matching records.');
  }
  document.querySelector('.registry').onclick=event=>{
    const b=event.target.closest('[data-op]');
    if (!b||busy) return;
    const op=b.dataset.op;
    if (op==='close') return dialog.close();
    if (op.startsWith('print')) return;
    if (op==='prev'||op==='next') {number+=op==='next'?1:-1;return run(load);}
    const r=data.items[b.closest('[data-index]')?.dataset.index];
    run(()=>life?lifecycle(op,r):admission(op,r));
  };
  async function options() {
    tools.replaceChildren();records.replaceChildren();fill(campus,[]);
    campuses=(await api('options')).campuses;
    fill(campus,campuses,shell.getActiveProfile()?.campusId);
    number=1;
    await load();
  }
  school.onchange=()=>run(options);
  if(!life)$('regStage').onchange=()=>{number=1;run(load);};
  campus.onchange=()=>{number=1;run(load);};
  search.onsubmit=e=>{e.preventDefault();query=$('regQuery').value;number=1;run(load);};
  await shell.boot();
  await run(async()=>{
    fill(school,(await api('schools')).schools,shell.getActiveProfile()?.tenantId);
    if (!school.value) throw new Error('No accessible institution.');
    await options();
  });
})();

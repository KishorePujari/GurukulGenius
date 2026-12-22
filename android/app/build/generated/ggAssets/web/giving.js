(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const currency=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0});
  const money=v=>currency.format(Number(v)/100);
  const date=v=>new Date(v).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'});
  const button=(op,name,id='')=>`<button type="button" class="pill" data-op="${op}" data-id="${esc(id)}">${esc(name)}</button>`;
  const options=items=>items.map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');
  const totals=items=>'<div class="give-totals">'+items.map(([label,n])=>`<span>${label}<b>${money(n)}</b></span>`).join('')+'</div>';
  shell.mountPage({activeNav:'giving',title:'Giving & Impact',contentHtml:`
    <section class="schedule" id="giving">
      <article class="dash-card">
        <div class="line"><h2>Giving &amp; Impact</h2><div id="giveActions"></div></div>
        <div class="give-tools">
          <label hidden>Institution<select id="giveSchool"></select></label>
          <label hidden>Campus<select id="giveCampus"></select></label>
          <label hidden id="giveSearch">Donor label<input type="search" maxlength="80" id="giveQuery"></label>
          <button class="pill" id="giveLoad">Load</button>
        </div><p id="giveContext"></p>
        <div class="line"><span role="status" id="giveStatus"></span>
          <button class="pill" id="givePrev">Prev</button><button class="pill" id="giveNext">Next</button></div>
      </article>
      <div id="giveBoard"></div>
      <dialog id="giveDialog" aria-labelledby="giveHeading"><form id="givingForm"></form></dialog>
    </section>`});
  await shell.boot();
  const school=$('giveSchool'),campus=$('giveCampus'),board=$('giveBoard'),status=$('giveStatus');
  const dialog=$('giveDialog'),form=$('givingForm'),field=k=>form.elements.namedItem(k);
  let busy=false,view='list',page=1,access={},detail,selected='',op,pledgeId,lookupPage=1;
  async function api(action,extra={}){
    const response=await fetch(shell.api('/giving/'+action),{method:'POST',cache:'no-store',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:school.value||undefined,campusId:campus.value||undefined,...extra})});
    if(['pdf','certificate'].includes(action)&&response.ok)return response.blob();
    const result=await response.json();
    if(!response.ok||!result.ok)throw Error(result.error||'Giving unavailable.');
    return result;
  }
  function choose(el,items,id){
    el.innerHTML=options(items);
    el.parentElement.hidden=items.length<2;
    if(items.some(r=>r.id===id))el.value=id;
    if(!items.length)throw Error('No eligible campus. Alumni need an approved profile.');
  }
  function summary(r){
    return `<small>${esc(r.kind)} · ${r.closed?'Closed':'Open until '+esc(r.deadline)}</small>
      <h3>${esc(r.title)}</h3><p>${esc(r.purpose)}</p>
      <progress aria-label="Received toward goal" max="${r.goal}" value="${r.received}"></progress>
      ${totals([['Received',r.received],['Goal',r.goal],['Still pledged',r.pledged]])}`;
  }
  function actions(x,d,act){
    const active=d.controls?.find(c=>c.pledge===x.id&&!['Rejected','Failed','Rechecked'].includes(c.state));
    if(['Received','Refunded'].includes(x.state)){
      const refund=d.canRefund&&!active&&x.state==='Received'&&(x.method!=='Razorpay'||d.liveRefunds);
      return (access.collect||!access.manage?button('receipt','View receipt',x.id):'')+
        (refund?act('refund','Request refund',x.id):'');
    }
    if(x.state!=='Pledged')return '';
    if(x.paymentStatus==='Review')return '<p>Payment needs finance review. Do not pay again.</p>'+
      (d.reconcile&&!active?act('recheck','Request verification',x.id):'');
    const pending=x.paymentStatus==='Pending';
    const pay=d.onlineMode&&Number(x.amount)>=100?act('checkout',d.onlineMode==='test'?'Test checkout':access.manage?'Payment link':'Pay online',x.id):'';
    return '<div class="line">'+(x.paymentStatus?esc(x.paymentStatus)+' ':'')+pay+
      (pending?(access.collect||!access.manage?act('check','Check payment',x.id):''):
      (access.collect?act('receive','Confirm receipt',x.id):'')+act('cancel','Cancel pledge',x.id))+'</div>';
  }
  async function payment(action,id){
    busy=true;
    const heading=action==='receipt'?'Contribution receipt':'Online payment';
    form.innerHTML='<div class="line"><h3 id="giveHeading">'+heading+'</h3>'+button('dismiss','Back')+'</div><div id="giveResult" role="status">Loading...</div>';
    if(!dialog.open)dialog.showModal();
    const el=$('giveResult');
    try{
      const data={id:selected||undefined,pledgeId:id};
      const result=await api(action,data);
      if(result.receipt){
        const r=result.receipt;
        const lines=[r.school+' / '+r.campus,'Contribution receipt '+r.number,r.day,r.kind+': '+r.campaign,
          'Received from: '+r.donor,'Amount: '+money(r.amount),r.method+' / '+r.reference,'Acknowledgement only. Not a tax certificate.'];
        if(r.refunded)lines.unshift('Refunded on '+r.refunded);
        el.innerHTML=lines.map(line=>'<p>'+esc(line)+'</p>').join('');
        const download=document.createElement('button');
        download.type='button';download.className='pill';download.textContent='Download PDF';
        download.onclick=async()=>{
          download.disabled=true;
          try{
            const file=await api('pdf',data);
            const a=document.createElement('a');
            a.href=URL.createObjectURL(file);a.download=r.number+'.pdf';a.click();
            setTimeout(()=>URL.revokeObjectURL(a.href),60000);
          }catch(err){el.append(err.message);}
          finally{download.disabled=false;}
        };
        el.append(download);
        return;
      }
      el.textContent=result.status==='Test paid'?'Test payment only. No funds recorded.':result.status==='Review'?
        'Payment needs finance review. Do not pay again.':result.status;
      if(result.url){
        const a=document.createElement('a');
        a.href=result.url;a.target='_blank';a.rel='noopener noreferrer';
        a.textContent=(result.mode==='test'?'Test checkout: ':'Pay via Razorpay: ')+result.url;
        el.append(document.createElement('p'),a);
      }
      if(result.status==='Pending')el.insertAdjacentHTML('beforeend','<p>After checkout, return here to verify.</p>'+button('check','Check payment',id));
      if(result.status==='Paid')el.insertAdjacentHTML('beforeend',button('receipt','View receipt',id));
    }catch(err){el.textContent=err.message;}
    finally{busy=false;}
    if(action!=='receipt')await load('detail',selected);
  }
  function renderDetail(d){
    const {item:r,pledges,updates,awards,funds,utilization:u,books}=d;
    const {manage,collect,demo}=access;
    const act=(action,title,id)=>demo?'':button(action,title,id);
    board.innerHTML=`<article class="dash-card">${summary(r)}
      <div class="line">${!r.closed?act('pledge',manage?'Record pledge':'Make a pledge'):''}
        ${manage?act('impact','Post outcome')+(!r.closed?act('close','Close intake'):''):''}</div>
      <small>Pledges do not transfer money. Only confirmed receipts count toward the goal.</small>
    </article>
    ${d.sharing&&!demo?`<article class="dash-card"><h3>Public fundraising</h3>
      ${d.sharing.published?`<p>${r.closed?'Intake closed':d.sharing.monthly?'One-time and monthly gifts':'One-time gifts'} / ${esc(d.onlineMode||'No account available')}</p>
      ${d.sharing.url&&!r.closed?`<div class="give-share"><img src="${esc(d.sharing.qr)}" alt="Campaign QR code">
        <div><a target="_blank" rel="noopener noreferrer" href="${esc(d.sharing.url)}">${esc(d.sharing.url)}</a>
        <div class="line">${button('copy','Copy link')}<a href="${esc(d.sharing.qr)}" download="campaign.png">Download QR</a></div></div></div>`:''}
      ${button('unpublish','Unpublish')}`:r.closed?'Intake closed':button('publish','Publish campaign')}
    </article>`:''}
    ${u?`<article class="dash-card"><h3>Fund utilization</h3>
      <p>${esc(u.restriction?'Restricted to '+u.restriction:'Unrestricted within this campaign')}</p>
      ${totals([['Utilized',u.used],['Reserved',u.reserved],['Available',u.available]])}
      <small>Utilized includes recorded payouts and approved fee concessions. Reserved includes unpaid bills, pending concessions and refunds.</small>
      ${u.categories.map(x=>`<p>${esc(x.category)} · ${money(x.paid)}</p>`).join('')}
      ${Number(u.concessions)?'<p>Fee concessions · '+money(u.concessions)+'</p>':''}
      <div class="line">${books?.manage&&Number(u.available)>0?(r.kind==='Scholarship'?(funds?act('grant','Request student payout'):''):act('expense','Submit expense')):''}
      ${books?.approve&&Number(u.used)>0?act('certify','Issue certificate'):''}</div>
      ${u.certificates.map(x=>button('certificate',x.number+' / '+date(x.issued)+' / PDF',x.id)).join('')}
      ${(d.spending||[]).map(b=>`<div class="entry"><b>${esc(b.student||b.vendor)} · ${esc(b.bill)} · ${esc(b.state)}</b>
        <p>${esc(b.day)} · ${esc(b.category)} · ${esc(b.purpose)}</p>
        <p>${money(b.paid)} paid of ${money(b.amount)} · ${esc(b.reason)}</p>
        ${b.state==='Pending'&&books.approve&&!b.mine?act('reviewSpend','Review',b.id):''}
        ${b.state==='Approved'&&books.manage&&BigInt(b.paid)<BigInt(b.amount)?act('paySpend','Record payment',b.id):''}</div>`).join('')}
    </article>`:''}
    ${funds?`<article class="dash-card"><h3>Scholarship allocations</h3>
      ${totals([['Available',funds.available],['Pending',funds.pending],['Approved',funds.approved]])}
      ${Number(funds.available)>0?act('award','Request fee concession'):''}
      ${awards.map(x=>`<p class="entry">${esc(x.student)} / ${esc(x.plan)} · ${money(x.amount)} · ${esc(x.status)}</p>`).join('')}
      <small>A different account must approve the concession in Fees.</small></article>`:''}
    <article class="dash-card"><h3>${manage?'Contribution register':'My contributions'}</h3>
      ${pledges.map(x=>`<div class="entry"><b>${manage?esc(x.label)+' · ':''}${money(x.amount)} · ${esc(x.state)}</b>
        <p>${date(x.received_at||x.created_at)} ${esc(x.method)} ${esc(x.reference)}</p>
        ${x.terms?'<p>'+esc(x.terms)+'</p>':''}
        ${actions(x,d,act)}</div>`).join('')||'No contributions yet.'}
    </article>
    ${d.controls?.length?`<article class="dash-card"><h3>Finance review</h3>
      <p>Reserved for refunds: ${money(r.reserved)}</p>
      ${d.controls.map(c=>`<div class="entry"><b>${esc(c.kind)} · ${money(c.amount)} · ${esc(c.state)}</b>
      <p>${date(c.created_at)} · ${esc(c.original||c.provider)} ${esc(c.merchant)} ${esc(c.reference)}</p>
      <p>${esc(c.reason)}</p><div class="line">
      ${c.state==='Requested'?(c.mine?'Awaiting another approver':d.canCheck?act('approve','Approve',c.id)+act('reject','Reject',c.id):''):''}
      ${c.state==='Queued'&&c.method!=='Razorpay'&&d.canRefund?act('payout','Record payout',c.id):''}
      ${c.state==='Review'&&d.canCheck&&!c.mine?act('retry','Retry verification',c.id):''}
      </div></div>`).join('')}</article>`:''}
    <article class="dash-card"><h3>Community outcomes</h3>
      <p>${updates.reduce((n,x)=>n+x.beneficiaries,0)} beneficiaries reported across ${updates.length} updates</p>
      ${updates.map(x=>`<p class="entry">${esc(x.day)} · ${x.beneficiaries} beneficiaries<br>${esc(x.outcome)}</p>`).join('')}</article>`;
  }
  async function load(next='list',id='',number=1,reset=false){
    if(busy)return;
    busy=true;
    view=next;page=number;selected=id;
    const controls=[school,campus,$('giveLoad')];
    controls.forEach(el=>el.disabled=true);
    $('givePrev').disabled=$('giveNext').disabled=true;
    $('giveActions').replaceChildren();
    board.replaceChildren();
    $('giveContext').textContent='';
    status.textContent='Loading...';
    $('giveSearch').hidden=view!=='donors';
    try{
      const profile=shell.getActiveProfile();
      if(!school.value)choose(school,(await api('schools')).schools,profile?.tenantId);
      if(reset||!campus.value){
        campus.replaceChildren();
        choose(campus,(await api('options')).campuses,profile?.campusId);
      }
      const d=await api(view,{id:id||undefined,page,q:view==='donors'?$('giveQuery').value:''});
      if(view==='list')access=d;
      $('giveContext').textContent=school.selectedOptions[0].text+' / '+campus.selectedOptions[0].text+(access.demo?' / Read-only demo':'');
      $('giveActions').innerHTML=(view!=='list'?button('list','Campaigns'):'')+
        (access.manage?(view!=='donors'?button('donors','Donors'):'')+
          (access.demo?'':view==='list'?button('create','New campaign'):view==='donors'?button('donor','Add donor'):''):'');
      $('givePrev').hidden=$('giveNext').hidden=view==='detail';
      $('givePrev').disabled=page===1;
      $('giveNext').disabled=!d.more;
      status.textContent=view==='detail'?'Campaign details':(view==='donors'?'Donors':view==='contributions'?'Donor history':'Campaigns')+' / Page '+page;
      if(view==='detail'){detail=d;renderDetail(d);return;}
      board.innerHTML=`<div class="give-grid">${d.rows.map(r=>`<article class="dash-card">${view==='list'?summary(r)+button('detail','View campaign',r.id):
        view==='donors'?`<small>${esc(r.kind)}</small><h3>${esc(r.label)}</h3>${totals([['Received',r.received],['Pledged',r.pledged]])}${button('contributions','History',r.id)}`:
        `<h3>${esc(r.title)}</h3><p>${money(r.amount)} · ${esc(r.state)} · ${date(r.created_at)}</p>${esc(r.terms)}`}</article>`).join('')||
          '<article class="dash-card">No matching records.</article>'}</div>`;
    }catch(err){status.textContent=err.message;}
    finally{busy=false;controls.forEach(el=>el.disabled=false);}
  }
  const input=(k,label,attr='minlength="2" maxlength="100"')=>`<label>${label}<input name="${k}" required ${attr}></label>`;
  const select=(k,label,items)=>`<label>${label}<select required name="${k}">${options(items.map(x=>typeof x==='string'?{id:x,name:x}:x))}</select></label>`;
  const amount=(k='amount',label='Amount')=>input(k,label+' (INR)','type="number" min="0.01" step="0.01" max="1000000000"');
  const note=(k,label)=>`<label>${label}<textarea name="${k}" required minlength="3" maxlength="500"></textarea></label>`;
  const search=k=>`<div class="entry"><label>Search by name<input name="q" maxlength="80"></label>
    <div class="line">${button('search','Search')}${button('back','Prev')}${button('more','Next')}</div>
    <label>${k==='invoice'?'Invoice':k==='student'?'Student':'Donor'}<select name="${k}" required></select></label></div>`;
  async function lookup(number){
    const invoice=op==='award',student=op==='grant',el=field(invoice?'invoice':student?'student':'donor');
    el.replaceChildren();
    const q=field('q').value;
    const d=await api(invoice?'invoices':student?'students':'donors',{q,page:number,id:selected,yearId:field('yearId')?.value});
    if(!el.isConnected)return;
    lookupPage=number;
    const available=d.rows.filter(x=>invoice||x.kind!=='Alumnus');
    el.innerHTML='<option value="">Select a record</option>'+options(available.map(x=>({id:x.id,name:invoice?
      x.name+' / '+x.plan+' / '+x.due+' / '+money(x.balance):student?x.name+' / '+x.admission:x.label+' / '+x.kind})));
    form.querySelector('[data-op=back]').disabled=number===1;
    form.querySelector('[data-op=more]').disabled=!d.more;
    $('giveError').textContent=available.length?'':'No eligible records on this page.';
  }
  function open(action,id){
    op=action;pledgeId=id;
    let title,fields;
    if(op==='expense'||op==='grant'){
      const restriction=detail.item.restriction;
      title=op==='grant'?'Student scholarship payout':'Campaign expense';
      fields=(op==='grant'?search('student'):select('category','Category',restriction?[restriction]:access.categories)+input('vendor','Vendor'))+
        input('bill','Bill or award reference','minlength="2" maxlength="60"')+
        input('purpose','Purpose','minlength="3" maxlength="240"')+amount()+
        '<small>A second account must approve this request. No payment is sent.</small>';
    }else if(op==='reviewSpend'||op==='paySpend'){
      const b=detail.spending.find(x=>x.id===id);
      title=(op==='reviewSpend'?'Review request':'Record completed payment')+' / '+money(Number(b.amount)-Number(b.paid));
      fields='<p>'+esc(b.student||b.vendor)+' · '+esc(b.bill)+' · '+esc(b.purpose)+'</p>'+
        (op==='reviewSpend'?select('decision','Decision',['Approved','Rejected'])+input('reason','Reason','minlength="3" maxlength="240"'):
        amount()+select('method','Payment method',['Bank','UPI','Cash'])+input('reference','Transaction reference','minlength="2" maxlength="60"'));
    }else if(op==='certify'){
      title='Issue utilization certificate';
      fields='Publish a dated PDF of these campaign totals to donors? It will not contain student or vendor details.';
    }else if(op==='publish'){
      title='Publish campaign';
      fields='<p>Anyone with the link can see the school, campus, campaign title, purpose, goal, progress and deadline. Check these for private information.</p>'+
        select('monthly','Payment options',[{id:'no',name:'One-time only'},{id:'yes',name:'One-time and monthly'}])+
        '<small>Monthly gifts require Razorpay Subscriptions. Existing mandates continue after intake closes.</small>';
    }else if(op==='unpublish'){
      title='Revoke link and QR code';
      fields='Stop new checkouts? Existing payments, subscriptions and private receipt links will continue.';
    }else if(['refund','recheck'].includes(op)){
      const p=detail.pledges.find(x=>x.id===id);
      title=(op==='refund'?'Request full refund':'Request gateway verification')+' / '+money(p.amount);
      fields=note('reason','Reason for review');
    }else if(['approve','reject','retry','payout'].includes(op)){
      const c=detail.controls.find(x=>x.id===id);
      title=({approve:'Approve',reject:'Reject',retry:'Retry gateway refund',payout:'Confirm offline payout'})[op]+' / '+money(c.amount);
      fields='<p>'+esc(c.kind)+' · '+esc(c.method||c.provider)+' · '+esc(c.original)+'</p><p>'+esc(c.reason)+'</p>';
      if(op==='payout')fields+=input('reference','Completed payout reference','minlength="3" maxlength="64"');
      if(c.method==='Razorpay'&&op!=='reject')fields+='<strong>This authorizes a real refund through Razorpay.</strong>';
    }else if(op==='create'){
      title='New campaign';
      fields=select('kind','Purpose',['Alumni fund','Donation','Sponsorship','Scholarship','Community project'])+
        input('title','Campaign title')+note('purpose','Public description')+amount('goal','Goal')+input('deadline','Accept pledges through','type="date"')+
        select('restriction','Allowed spending',['Unrestricted',...access.categories])+'<small>Scholarship campaigns are always restricted to student support. Restrictions cannot be changed later.</small>';
    }else if(op==='donor'){
      title='Add donor';
      fields=select('kind','Type',['Individual','Organization'])+input('label','Internal donor label');
    }else if(op==='pledge'){
      title='Pledge to '+detail.item.title;
      fields=(access.manage?search('donor'):'')+amount()+(detail.item.kind==='Sponsorship'?note('terms','Sponsorship terms and commitments'):'')+
        '<small>This records a commitment, not a payment.</small>';
    }else if(op==='award'){
      title='Request scholarship';
      fields=select('yearId','Academic year',detail.years)+search('invoice')+amount()+'<small>Available: '+money(detail.funds.available)+'</small>';
    }else if(op==='impact'){
      title='Post public outcome';
      fields=input('day','Activity date','type="date"')+input('beneficiaries','Additional beneficiaries','type="number" min="0" max="10000000"')+note('outcome','Outcome');
    }else if(op==='close'){
      title='Close intake';fields='Stop new pledges? Outstanding commitments can still be settled.';
    }else{
      const p=detail.pledges.find(x=>x.id===id);
      title=(op==='receive'?'Confirm full receipt':'Cancel pledge')+' / '+money(p.amount);
      fields=op==='receive'?select('method','Verified offline method',['Bank','UPI','Cash'])+
        input('reference','Unique receipt reference','minlength="3" maxlength="64"')+
        '<small>Verify the full amount before recording. This issues a receipt and posts to the general ledger.</small>':'Cancel this unpaid commitment?';
    }
    form.innerHTML=`<div class="line"><h3 id="giveHeading">${esc(title)}</h3>${button('dismiss','Back')}</div>
      ${fields}<small>Do not enter personal identifiers or bank details.</small>
      <div id="giveError" role="alert"></div><button class="pill" type="submit">Confirm</button>`;
    dialog.showModal();
    if(op==='create')field('kind').onchange=()=>{field('restriction').parentElement.hidden=field('kind').value==='Scholarship';};
    if(field('q')){
      const find=()=>lookup(1).catch(err=>{$('giveError').textContent=err.message;});
      if(field('yearId'))field('yearId').onchange=find;
      find();
    }
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    if(busy)return;
    busy=true;
    const v=Object.fromEntries(new FormData(form));
    delete v.q;
    if(v.restriction==='Unrestricted')delete v.restriction;
    if(op==='publish')v.monthly=v.monthly==='yes';
    if(selected)v.id=selected;
    if(pledgeId){
      const key=['reviewSpend','paySpend'].includes(op)?'billId':['approve','reject','payout','retry'].includes(op)?'control':'pledgeId';
      v[key]=pledgeId;
    }
    for(const k of ['goal','amount'])if(v[k])v[k]=Math.round(Number(v[k])*100);
    if(op==='receive')v.amount=Number(detail.pledges.find(p=>p.id===pledgeId).amount);
    if(op==='impact')v.beneficiaries=Number(v.beneficiaries);
    try{await api(op,v);dialog.close();}
    catch(err){$('giveError').textContent=err.message;return;}
    finally{busy=false;}
    if(op==='donor')$('giveQuery').value='';
    await load(view,selected,op==='donor'||op==='create'?1:page);
  };
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  $('giving').onclick=async e=>{
    const {op:action,id}=e.target.dataset;
    if(!action||busy)return;
    if(action==='certificate'){
      try{
        const file=await api('certificate',{id:selected,certificate:id});
        const a=document.createElement('a');
        a.href=URL.createObjectURL(file);a.download=detail.utilization.certificates.find(x=>x.id===id).number+'.pdf';a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      }catch(err){status.textContent=err.message;}
      return;
    }
    if(action==='copy'){
      try{await navigator.clipboard.writeText(detail.sharing.url);status.textContent='Campaign link copied.';}
      catch{status.textContent='Select and copy the campaign address.';}
      return;
    }
    if(['checkout','check','receipt'].includes(action))return payment(action,id);
    if(action==='dismiss')return dialog.close();
    if(['list','donors','detail','contributions'].includes(action))return load(action,id);
    if(['search','back','more'].includes(action)){
      try{await lookup(action==='search'?1:lookupPage+(action==='back'?-1:1));}
      catch(err){$('giveError').textContent=err.message;}
      return;
    }
    open(action,id);
  };
  school.onchange=()=>load('list','',1,true);
  campus.onchange=()=>load();
  $('giveLoad').onclick=()=>load(view,selected);
  $('giveNext').onclick=()=>load(view,selected,page+1);
  $('givePrev').onclick=()=>load(view,selected,page-1);
  const params=new URLSearchParams(location.search);
  const target=params.get('receipt');
  if(target){
    try{
      choose(school,(await api('schools')).schools,params.get('school'));
      if(school.value!==params.get('school'))throw Error('Switch to your donor profile to open this receipt.');
      choose(campus,(await api('options')).campuses,params.get('campus'));
      if(campus.value!==params.get('campus'))throw Error('Receipt campus unavailable.');
      await load();
      await payment('receipt',target);
    }catch(err){status.textContent=err.message;}
  }else await load('list','',1,true);
})();

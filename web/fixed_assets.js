(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(n)/100);
  const btn=(key,text)=>'<button type="button" class="pill" data-act="'+key+'">'+text+'</button>';
  shell.mountPage({activeNav:'fixed_assets',title:'Fixed Assets',contentHtml:`
    <section id="books" class="schedule registry">
      <article class="dash-card">
        <div class="line"><h2>Fixed Assets</h2><div class="line" id="assetActions"></div></div>
        <div class="fields">
          <label>Institution<select id="assetSchool"></select></label>
          <label>Campus<select id="assetCampus"></select></label>
          <label>Show<select id="assetFilter"><option value="all">All assets</option><option value="assigned">In custody</option>
            <option value="due">Service overdue or due in 30 days</option><option value="expiring">Warranty ends in 30 days</option>
            <option value="expired">Warranty expired</option></select></label>
          <label>Search<input type="search" id="assetQuery" maxlength="100"></label>
          ${btn('load','Search')}${btn('scan','Scan tag')}
        </div>
        <div class="line" id="bookTabs">${btn('registerTab','Asset register')}${btn('rounds','Physical verification')}</div>
        <div id="bookStats"></div><p id="assetStatus" role="status"></p>
      </article>
      <article class="dash-card"><div class="line" id="assetReport"></div>
        <div id="assetRows" class="bookGrid"></div><div id="assetPages" class="line"></div></article>
      <dialog id="enrollDialog" aria-labelledby="assetTitle"><form id="assetForm">
        <h3 id="assetTitle"></h3><p id="assetScope"></p><div id="bookFields"></div>
        <p role="alert" id="assetError"></p><div class="line">${btn('cancel','Cancel')}<button class="pill primary" id="assetSave">Save</button></div>
      </form></dialog>
    </section>`});
  const field=(name,label,attrs='required')=>'<label>'+esc(label)+'<input name="'+name+'" maxlength="100" '+attrs+'></label>';
  const observationFields=r=>(r.kind==='Asset'?'<label>Condition<select name="condition" required><option value="">Choose</option><option>Found</option>'+
        '<option>Missing</option><option>Moved</option><option>Damaged</option></select></label>':
        field('actual','Physical quantity','type="number" min="0" required'))+
      field('note','Note (required for exceptions on assets)','')+
      '<p>Counts are final for this round. Recording a difference does not change inventory.</p>';
  function observation(r,v,id){
    if(r.kind==='Asset'&&v.condition!=='Found'&&v.note.trim().length<3)throw Error('Explain the exception in at least three characters.');
    return {id,kind:r.kind,code:r.code,condition:v.condition||'Counted',note:v.note,
      actual:r.kind==='Stock'?Number(v.actual):v.condition==='Missing'?0:1};
  }
  if(window.GGFlows)window.GGFlows.editObservation=(form,r)=>{
    form.innerHTML=observationFields(r);
    return ()=>({op:r.op,entry:observation(r,Object.fromEntries(new FormData(form)),r.id)});
  };
  await shell.boot();
  const school=$('assetSchool'),campus=$('assetCampus'),filter=$('assetFilter'),query=$('assetQuery'),
    form=$('assetForm'),dialog=$('enrollDialog');
  let access,day,rows=[],page=0,round,tab='read',exceptions=false,busy=false,submit,q='';
  const selected=el=>el.selectedOptions[0]?.text||'';
  function fill(el,list){
    el.replaceChildren(...list.map(r=>new Option(r.name,r.id)));
    el.parentElement.hidden=list.length<=1;
  }
  async function api(op,extra={}){
    const res=await fetch(shell.api('/store/assets/'+op),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:school.value||undefined,campusId:campus.value||undefined,...extra})});
    const data=await res.json();
    if(!data.ok)throw Error(data.error||'Unable to complete request.');
    return data;
  }
  async function run(fn){
    if(busy)return;
    busy=true;
    const controls=[school,campus,filter,query,$('assetSave')];
    controls.forEach(el=>el.disabled=true);
    $('assetError').textContent='';
    try{await fn();}catch(e){$(dialog.open?'assetError':'assetStatus').textContent=e.message;}
    finally{busy=false;controls.forEach(el=>el.disabled=false);}
  }
  function clear(){
    for(const id of ['assetRows','assetActions','assetStatus','assetPages','bookStats','assetReport'])$(id).replaceChildren();
  }
  const card=(title,badge,body,actions)=>'<section><div class="line"><strong>'+esc(title)+'</strong><span class="badge">'+
    esc(badge)+'</span></div>'+body+'<div class="line">'+actions+'</div></section>';
  function asset(r,i){
    const service=r.due?(r.due<day?'Overdue: ':'Next service: ')+r.due:'No service scheduled';
    return card(r.name,r.tag,'<p>'+esc([r.category,r.location,r.serial,r.sku].filter(Boolean).join(' / '))+'</p>'+
      '<p>Custody: '+esc(r.holder||'Unassigned')+'</p><p>'+esc(service)+'<br>Warranty: '+
      esc(r.warranty?(r.warranty<day?'Expired ':'Until ')+r.warranty:'Not recorded')+'</p>'+
      '<p>Estimated value <strong>'+money(r.value)+'</strong></p><details><summary>Depreciation</summary>'+
      '<p>In service '+esc(r.started)+' / '+money(r.cost)+'<br>Residual '+money(r.salvage)+
      '<br>Straight line: '+r.months+' of '+r.life+' months<br>Accumulated '+money(r.depreciation)+'</p></details>',
      btn('print:'+i,'Print tag')+btn('history:'+i,'History')+(access.manage?btn('custody:'+i,'Custody')+btn('service:'+i,'Service'):''));
  }
  async function load(message=''){
    clear();
    if(!campus.value)throw Error('No accessible campus.');
    const out=await api(tab,{page,q,filter:filter.value,id:round?.id,exceptions});
    rows=out.rows;
    for(const b of $('bookTabs').children)b.setAttribute('aria-pressed',(b.dataset.act==='registerTab')===(tab==='read'));
    filter.parentElement.hidden=tab!=='read';
    query.parentElement.hidden=tab==='rounds';
    for(const op of ['scan','load'])$('books').querySelector('[data-act="'+op+'"]').hidden=tab==='rounds';
    query.placeholder=tab==='read'?'Tag, serial, staff or location':'Tag or SKU';
    let render;
    if(tab==='read'){
      access=out.access;day=out.day;
      $('assetActions').innerHTML=access.manage?btn('new','Register asset'):'';
      const stats=out.summary;
      $('bookStats').innerHTML=[['Assets',stats.assets],['In custody',stats.assigned],['Service due / 30 days',stats.due],
        ['Warranty ends / 30 days',stats.expiring]].map(([k,v])=>'<div>'+k+'<strong>'+esc(v)+'</strong></div>').join('');
      message||='Values as of '+day+' (IST). Depreciation estimates do not post to the ledger.';
      render=asset;
    }else if(tab==='rounds'){
      $('assetActions').innerHTML=access.verify?btn('start','Start verification'):'';
      render=(r,i)=>card(r.label,r.closed?'Closed':'Open','<p>'+esc(new Date(r.opened).toLocaleDateString('en-IN'))+
        ' / '+(r.inventory?'Assets and available stock':'Assets only')+'</p>',btn('report:'+i,'Open report'));
    }else{
      round=out.round;
      if(window.GGSync?.nativeRecords)window.GGFlows?.capture('fixed_assets',school.value,campus.value,
        selected(campus)+' / '+round.label,!round.closed&&access.verify?rows.slice(0,25).filter(r=>!r.checked_at)
          .map(r=>({op:'observe',id:round.id,kind:r.kind,code:r.code,label:[r.code,r.name,r.location].join(' / ')})):[]);
      const n=out.counts;
      $('assetReport').innerHTML='<h3>'+esc(round.label)+'</h3>'+btn('exceptions',exceptions?'Show all':'Exceptions only')+
        (access.verify&&!round.closed&&!Number(n.pending)?btn('finish','Close round'):'');
      message||=n.total+' records / '+n.pending+' unchecked / '+n.exceptions+' exceptions including unchecked';
      render=(r,i)=>card(r.name,r.condition||'Unchecked','<p>'+esc(r.kind+' / '+r.code+' / '+r.location)+'</p><p>Expected: '+
        esc(r.expected)+' / Counted: '+esc(r.actual??'Not yet')+'</p><p>'+esc(r.note)+'</p>',
        !round.closed&&access.verify&&!r.checked_at?btn('observe:'+i,'Verify'):'');
    }
    $('assetRows').innerHTML=rows.slice(0,25).map(render).join('')||'<p>No matching records.</p>';
    $('assetPages').innerHTML=(page?btn('prev','Previous'):'')+' Page '+(page+1)+' '+(rows.length>25?btn('next','Next'):'');
    $('assetStatus').textContent=message;
  }
  function reset(next='read'){
    tab=next;page=0;exceptions=false;query.value=q='';filter.value='all';
    if(next!=='report')round=null;
  }
  async function change(){
    clear();reset();access=null;campus.replaceChildren();
    if(!school.value)throw Error('No accessible institutions.');
    fill(campus,(await api('campuses')).campuses);await load();
  }
  const check=(name,label)=>'<label><input name="'+name+'" type="checkbox"> '+esc(label)+'</label>';
  const note=field('note','Note or reason','required minlength="2"');
  function modal(title,html,label,handler){
    $('assetTitle').textContent=title;$('assetScope').textContent=selected(school)+' / '+selected(campus);
    $('bookFields').innerHTML=html;submit=handler;$('assetSave').textContent=label;
    if(!dialog.open)dialog.showModal();
  }
  async function history(r,offset=0){
    const data=await api('history',{tag:r.tag,page:offset});
    modal('History: '+r.tag,data.rows.slice(0,25).map(x=>'<p><strong>'+esc(x.kind)+'</strong> / '+
      esc(new Date(x.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}))+'<br>'+
      Object.entries(x.details).filter(([,v])=>v!=null).map(([k,v])=>esc(k+': '+v)).join('<br>')+'</p>').join(''),
      data.rows.length>25?'Older entries':'Close',async()=>{
        if(data.rows.length>25)await history(r,offset+1);else dialog.close();
        return false;
      });
  }
  function open(op,r){
    if(op==='new')modal('Register asset',
      field('tag','Tag (blank to generate)','placeholder="FA-100"')+field('name','Asset name')+field('category','Category')+
      field('serial','Serial number (optional)','')+field('location','Location')+
      (access.convert?field('sku','Convert one stock unit (optional SKU)','')+'<p>Leave blank for existing equipment. A SKU removes one available unit.</p>':'')+
      field('started','In-service date','type="date" required max="'+day+'"')+
      field('cost','Original cost (INR)','type="number" min=".01" step=".01" required')+
      field('salvage','Residual value (INR)','type="number" min="0" step=".01" value="0" required')+
      field('life','Useful life (months)','type="number" min="1" max="1200" required')+
      field('warranty','Warranty ends (optional)','type="date"')+field('due','First service (optional)','type="date"')+
      field('frequency','Service interval in months (optional)','type="number" min="1" max="120"'),
      'Register',async v=>{
        const result=await api('register',{...v,tag:v.tag||undefined,serial:v.serial||undefined,sku:v.sku||undefined,
          cost:Math.round(Number(v.cost)*100),salvage:Math.round(Number(v.salvage)*100),life:Number(v.life),
          warranty:v.warranty||undefined,due:v.due||undefined,frequency:Number(v.frequency)||undefined});
        reset();query.value=q=result.tag;return 'Registered '+result.tag;
      });
    if(op==='custody')modal('Custody: '+r.tag,'<p>Current: '+esc(r.holder||'Unassigned')+'</p>'+
      '<label>Action<select name="action" required><option value="">Choose</option><option value="assign">Assign or transfer</option>'+
      '<option value="release">Return to campus</option></select></label>'+field('employee','Staff ID for assignment','')+
      field('location','New location','required value="'+esc(r.location)+'"')+note,'Confirm custody',async v=>{
        if(v.action==='assign'&&!v.employee.trim())throw Error('Enter the campus staff ID.');
        await api('custody',{tag:r.tag,version:r.version,employee:v.action==='release'?null:v.employee,location:v.location,note:v.note});
      });
    if(op==='service')modal('Maintenance: '+r.tag,'<p>Current due date: '+esc(r.due||'Not set')+'</p>'+
      check('completed','Record service completed today')+field('due','Next service date','type="date" min="'+day+'"')+
      field('frequency','Repeat every (months)','type="number" min="1" max="120" value="'+esc(r.frequency||'')+'"')+
      '<p>When completing service, leave the date blank to use the interval. Leave both blank to end the schedule.</p>'+note,
      'Save service',async v=>{await api('service',{tag:r.tag,version:r.version,completed:!!v.completed,
        due:v.due||undefined,frequency:Number(v.frequency)||undefined,note:v.note});});
    if(op==='start')modal('Start physical verification',field('label','Round name')+
      (access.inventory?check('inventory','Include available inventory, excluding quarantine'):'')+
      '<p>Expected quantities are captured now. Pause movements during counting or reconcile changes separately.</p>',
      'Start count',async v=>{round=await api('start',{label:v.label,inventory:!!v.inventory});reset('report');});
    if(op==='observe')modal('Verify '+r.code,'<p>'+esc(r.name+' / '+r.location)+'</p>'+
      observationFields(r),
      'Record observation',async v=>{
        await api('observe',observation(r,v,round.id));
        page=0;q=query.value='';
      });
    if(op==='finish')modal('Close verification','<p>'+esc(round.label)+' will be kept as a read-only report. No stock changes will be posted.</p>',
      'Confirm close',async()=>{await api('finish',{id:round.id});});
  }
  // Code 39: nine alternating bars/spaces per character, plus a narrow gap.
  function printTag(r){
    const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-./*';
    const patterns=[52,289,97,352,49,304,112,37,292,100,265,73,328,25,280,88,13,268,76,28,
      259,67,322,19,274,82,7,262,70,22,385,193,448,145,400,208,133,388,162,148];
    let x=12,bars='';
    for(const char of '*'+r.tag+'*'){
      const pattern=patterns[alphabet.indexOf(char)];
      for(let j=8;j>=0;j--){
        const width=pattern&(1<<j)?3:1;
        if(j%2===0)bars+='<rect x="'+x+'" width="'+width+'" height="48"/>';
        x+=width;
      }
      x++;
    }
    const label=document.createElement('div');
    label.id='printOrder';
    label.innerHTML='<strong>'+esc(selected(school))+'</strong><br><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(x+12)+
      ' 48" style="width:'+((x+12)*0.3)+'mm;max-width:100%;fill:black">'+bars+'</svg><br>'+esc(r.tag+' / '+r.name);
    $('books').append(label);
    window.addEventListener('afterprint',()=>label.remove(),{once:true});
    window.print();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const message=await submit(Object.fromEntries(new FormData(form)));
      if(message===false)return;
      dialog.close();
      try{await load(message||'Saved.');}catch{throw Error('Saved. Refresh the page for the latest data.');}
    });
  };
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  $('books').onclick=e=>{
    if(busy||!e.target.dataset.act)return;
    const [op,i]=e.target.dataset.act.split(':'),r=rows[i];
    if(op==='cancel')return dialog.close();
    if(op==='print')return printTag(r);
    if(op==='scan')return window.storeScan('Scan tag or SKU',code=>{
      query.value=q=code;page=0;filter.value='all';exceptions=false;run(()=>load());
    });
    run(async()=>{
      if(op==='history')return history(r);
      if(['new','custody','service','start','observe','finish'].includes(op))return open(op,r);
      if(op==='registerTab')reset();
      if(op==='rounds'&&access)reset('rounds');
      if(op==='report'){reset('report');round=r;}
      if(op==='load'){page=0;q=query.value;}
      if(op==='next')page++;
      if(op==='prev')page--;
      if(op==='exceptions'){exceptions=!exceptions;page=0;q=query.value='';}
      await load();
    });
  };
  school.onchange=()=>run(change);
  campus.onchange=()=>{reset();access=null;run(()=>load());};
  filter.onchange=()=>{page=0;run(()=>load());};
  query.onkeydown=e=>{if(e.key==='Enter'){page=0;q=query.value;run(()=>load());}};
  await run(async()=>{
    const data=await api('schools');
    fill(school,data.schools);
    if(data.schools.some(x=>x.id===shell.getActiveProfile()?.tenantId))school.value=shell.getActiveProfile().tenantId;
    await change();
  });
})();

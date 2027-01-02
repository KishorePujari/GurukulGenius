(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(n)/100);
  const btn=(key,label)=>'<button type="button" class="pill" data-key="'+key+'">'+label+'</button>';
  const select=(key,label)=>'<label>'+label+'<select id="'+key+'"></select></label>';
  shell.mountPage({activeNav:'school_store',title:'School Store',contentHtml:`
    <section class="schedule registry" id="books">
      <article class="dash-card">
        <div class="line"><h2>School Store</h2><div id="kitActions" class="line"></div></div>
        <div class="fields">${select('school','Institution')}${select('campus','Campus')}${select('year','Academic year')}
          ${select('kit','Class kit')}<label>Student<input id="search" type="search" maxlength="80" placeholder="Name or admission number"></label>
          ${btn('refresh','Refresh')}</div>
        <p role="status" id="message"></p>
      </article>
      <article class="dash-card"><div id="cards" class="bookGrid"></div><div id="pager" class="line"></div></article>
      <dialog id="enrollDialog" aria-labelledby="titleKit"><form id="kitForm">
        <h3 id="titleKit"></h3><p id="subtitleKit"></p><div id="bookFields"></div>
        <p role="alert" id="kitError"></p><div class="line">${btn('cancel','Cancel')}<button class="pill primary" id="kitSave">Save</button></div>
      </form></dialog>
    </section>`});
  const handoverFields=(pending,stock,vendor)=>'<p>Enter only the units handed out now. Leave other quantities at zero.</p>'+
      pending.map((l,i)=>{
        const options=l.skus.map(code=>stock?stock.find(x=>x.sku===code):{sku:code,name:l.label}).filter(Boolean);
        return '<fieldset><legend>'+esc(l.label)+' / '+(l.quantity-l.given)+' remaining</legend>'+
          '<label>Stock item<select name="sku'+i+'">'+options.map(x=>'<option value="'+esc(x.sku)+'" '+(!stock||Number(x.stock)?'':'disabled')+'>'+
            esc(x.sku+' / '+x.name+' / '+(!stock?'Confirm stock on site':vendor?(Number(x.stock)?'Available':'Unavailable'):x.stock+' '+x.unit))+'</option>').join('')+'</select></label>'+
          '<label>Give now<input name="qty'+i+'" type="number" value="0" required min="0" max="'+(l.quantity-l.given)+'"></label></fieldset>';
      }).join('');
  function handoverLines(pending,v){
    const lines=pending.map((l,i)=>({sku:v['sku'+i],quantity:Number(v['qty'+i])})).filter(x=>x.quantity);
    if(!lines.length||lines.some(x=>!x.sku))throw Error('Enter a quantity and select an in-stock item.');
    return lines;
  }
  if(window.GGFlows)window.GGFlows.editHandover=(form,r)=>{
    const pending=r.items.filter(i=>i.skus.length).map(i=>({...i,given:0,quantity:i.remaining}));
    form.innerHTML=handoverFields(pending);
    return ()=>({op:r.op,id:r.id,yearId:r.yearId,version:r.version,lines:handoverLines(pending,Object.fromEntries(new FormData(form)))});
  };
  await shell.boot();
  const school=$('school'),campus=$('campus'),year=$('year'),kit=$('kit'),search=$('search'),
    dialog=$('enrollDialog'),form=$('kitForm'),fields=$('bookFields');
  let family=false,busy=false,page=0,data,submit,student,changed=false;
  const ward=()=>shell.getActiveWard()?.studentId;
  const text=el=>el.selectedOptions[0]?.text||'';
  const fill=(el,list,preferred)=>{
    el.replaceChildren(...list.map(r=>new Option(r.name,r.id)));
    if(list.some(r=>r.id===preferred))el.value=preferred;
    el.parentElement.hidden=list.length<=1;
  };
  async function api(op,values={}){
    const res=await fetch(shell.api('/store/distribution/'+op),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},body:JSON.stringify({
      institutionId:school.value||undefined,campusId:campus.value||undefined,yearId:year.value||undefined,
      studentId:family?student:undefined,...values})});
    const out=await res.json();
    if(!out.ok)throw Error(out.error||'Unable to complete request.');
    return out;
  }
  const controls=[school,campus,year,kit,search,$('kitSave')];
  function clear(){
    for(const id of ['cards','kitActions','pager','message'])$(id).replaceChildren();
  }
  async function run(fn){
    if(busy)return;
    busy=true;
    controls.forEach(x=>x.disabled=true);
    $('kitError').textContent='';
    try{await fn();}catch(e){$(dialog.open?'kitError':'message').textContent=e.message;}
    finally{
      busy=false;
      controls.forEach(x=>x.disabled=false);
      if(changed){changed=false;run(options);}
    }
  }
  const section=id=>data.sections?.find(r=>r.id===id)?.name||'';
  async function load(message=''){
    clear();
    if(!campus.value||!year.value)throw Error('No active campus or academic year.');
    const out=await api('read',{kit:kit.value||undefined,q:search.value,page});
    if(family&&student!==ward())return;
    data=out;
    const a=data.access;
    if(!family)window.GGFlows?.capture('school_store',school.value,campus.value,'Pending kit handovers',
      a.distribute?data.rows.slice(0,25).map(r=>({op:'handover',yearId:year.value,id:r.id,version:r.version,
        label:r.name+' / '+r.kit,items:r.items.filter(i=>i.given<i.quantity).map(i=>({label:i.label,
          remaining:i.quantity-i.given,skus:i.skus.filter(code=>data.stock.some(s=>s.sku===code&&Number(s.stock)>0))}))}))
        .filter(r=>r.items.length):[]);
    if(!family){
      fill(kit,[{id:'',name:'All kits'},...data.kits.map(k=>({id:k.id,name:section(k.section)+' / '+k.name}))],kit.value);
      $('kitActions').innerHTML=(a.manage?btn('create','New kit')+btn('allocate','Allocate kit'):'')+
        (a.vendors?btn('vendor','Vendors'):'')+btn('scanStudent','Scan admission');
    }
    $('message').textContent=message||(family?'Collection status for '+(shell.getActiveWard()?.fullName||data.rows[0]?.name||'selected student'):
      'Assign kits first. Stock changes only when items are handed out.');
    $('cards').innerHTML=data.rows.slice(0,25).map((r,i)=>{
      const assigned=r.items.reduce((n,l)=>n+l.quantity,0),given=r.items.reduce((n,l)=>n+l.given,0);
      const status=assigned===given?'Collected':given?'Part collected':'Pending';
      return '<section><div class="line"><strong>'+esc(family?r.kit:r.name)+'</strong><span class="badge">'+status+'</span></div>'+
        (family?'':'<p>'+esc([r.admission,section(r.section),r.kit].filter(Boolean).join(' / '))+'</p>')+
        '<label>'+given+' of '+assigned+' collected <progress value="'+given+'" max="'+assigned+'"></progress></label>'+
        r.items.map(l=>'<p>'+esc(l.category+' / '+l.label)+'<br><b>'+l.given+' collected · '+(l.quantity-l.given)+' remaining</b></p>').join('')+
        (r.history.length?'<details><summary>Collection history</summary>'+r.history.map(h=>'<p>'+
          esc(new Date(h.date).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' / '+(h.operation||'Collected')+' / '+h.sku+' × '+h.quantity)+'</p>').join('')+'</details>':'')+
        '<div class="line">'+(r.charged&&a.fees?'<a href="./fees_collections.html">View fees</a>':'')+
        (a.distribute&&given<assigned?btn('give:'+i,'Hand out items'):'')+
        (a.returns&&given?btn('return:'+i,'Return or exchange'):'')+'</div></section>';
    }).join('')||'<p>No kits assigned for this selection.</p>';
    $('pager').innerHTML=(page?btn('prev','Previous'):'')+' Page '+(page+1)+' '+(data.rows.length>25?btn('next','Next'):'');
  }
  async function options(){
    clear();page=0;fill(kit,[]);fill(campus,[]);fill(year,[]);search.value='';
    student=ward();
    if(family&&!student)throw Error('Choose a linked student in the top bar.');
    const out=await api('options');
    fill(campus,out.campuses);fill(year,out.years,out.years.find(x=>x.current)?.id);
    await load();
  }
  function modal(title,subtitle,html,save,fn){
    $('titleKit').textContent=title;$('subtitleKit').textContent=subtitle;
    fields.innerHTML=html;$('kitSave').textContent=save;submit=fn;
    if(!dialog.open)dialog.showModal();
  }
  function choices(name,label,rows){
    return '<label>'+label+'<select required name="'+name+'"><option value="">Choose</option>'+
      rows.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('')+'</select></label>';
  }
  function addLine(){
    if($('items').childElementCount>=30)return;
    $('items').insertAdjacentHTML('beforeend','<fieldset><legend>Kit item</legend>'+
      choices('category','Category',['Books','Uniforms','Shoes','Accessories','Other'].map(name=>({id:name,name})))+
      '<label>Item name<input name="label" required minlength="2" maxlength="60"></label>'+
      '<label>Campus SKU or comma-separated size SKUs<input name="codes" required placeholder="SHIRT-S, SHIRT-M, SHIRT-L"></label>'+
      '<label>Required quantity<input name="qty" type="number" value="1" min="1" max="1000" required></label>'+btn('remove','Remove')+'</fieldset>');
  }
  function create(){
    modal('Create class kit',text(campus)+' / '+text(year),choices('section','Class / section',data.sections)+
      '<label>Kit name<input required name="name" minlength="2" maxlength="55"></label>'+
      '<p>Use SKUs from Procurement &amp; Inventory. Choose sizes at handover.</p><div id="items"></div>'+btn('add','Add item')+
      (data.access.charge?'<label><input type="checkbox" id="billKit"> Charge each assigned student</label>'+
        '<div id="chargeKit" hidden><label>Kit fee (INR)<input name="amount" type="number" step=".01" min="1" disabled></label>'+
        '<label>Due date<input name="due" type="date" disabled></label></div>':''),'Create kit',async v=>{
      const items=[...$('items').children].map(el=>{
        const val=k=>el.querySelector('[name='+k+']').value;
        return {label:val('label'),quantity:Number(val('qty')),skus:val('codes').split(','),category:val('category')};
      });
      const fee=$('billKit')?.checked?{amount:Math.round(Number(v.amount)*100),due:v.due}:undefined;
      await api('create',{name:v.name,section:v.section,items,fee});
      return 'Kit created. Choose Allocate kit to assign students.';
    });
    addLine();
    if($('billKit'))$('billKit').onchange=e=>{
      $('chargeKit').hidden=!e.target.checked;
      for(const input of $('chargeKit').querySelectorAll('input')){input.disabled=!e.target.checked;input.required=e.target.checked;}
    };
  }
  function allocate(){
    const kits=data.kits.filter(k=>!k.plan||data.access.charge);
    if(!kits.length)throw Error('No eligible kits. Create one first or request fee permissions for paid kits.');
    modal('Allocate kit','Preview before assigning',choices('id','Class kit',kits.map(k=>({id:k.id,
      name:section(k.section)+' / '+k.name+' / '+k.assigned+' assigned'}))),'Preview',async v=>{
      const k=kits.find(x=>x.id===v.id);
      const preview=await api('preview',{kit:k.id});
      if(!preview.roster.length)throw Error('No unassigned students in this section.');
      const unit=Number(k.total||0);
      modal('Review allocation',section(k.section)+' / '+k.name,
        k.items.map(l=>'<p>'+esc(l.label)+' × '+l.quantity+'</p>').join('')+
        '<label>Assign to<select name="student"><option value="">All '+preview.roster.length+' unassigned students</option>'+
        preview.roster.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name+' / '+(x.admission||''))+'</option>').join('')+
        '</select></label><p id="cost"></p>','Confirm allocation',async choice=>{
          const student=choice.student||undefined;
          const check=student?await api('preview',{kit:k.id,student}):preview;
          if(!check.roster.length)throw Error('Student already assigned or no longer enrolled.');
          const r=await api('allocate',{kit:k.id,student,version:check.version});
          return r.count+' students assigned.'+(unit?' Invoices available in Fees.':'');
        });
      const update=()=>{const n=form.elements.student.value?1:preview.roster.length;
        $('cost').textContent=unit?n+' invoices × '+money(unit)+' = '+money(n*unit)+' due '+k.due:'No fee. '+n+' students.';};
      form.elements.student.onchange=update;update();
      return null;
    });
    if(kits.some(k=>k.id===kit.value))form.elements.id.value=kit.value;
  }
  function vendor(){
    const names=new Map(data.vendors.map(v=>[v.id,v.name]));
    modal('Vendor assignments',text(campus)+' / '+text(year),
      '<p>Only dedicated campus vendor logins are listed. Assigning replaces current access for the selected kit.</p>'+
      choices('kit','Kit and current vendor',data.kits.map(k=>({id:k.id,name:section(k.section)+' / '+k.name+' / '+
        (k.vendor?names.get(k.vendor)||'Inactive vendor':'Unassigned')})))+
      choices('vendor','New access',[{id:'remove',name:'Revoke access'},...data.vendors]),
      'Update access',async v=>{
        await api('vendor',{kit:v.kit,vendor:v.vendor==='remove'?null:v.vendor});
        return 'Vendor access updated.';
      });
  }
  function returns(r){
    const held=new Map();
    for(const h of r.history)held.set(h.sku,(held.get(h.sku)||0)+h.quantity);
    const items=[...held].filter(([,n])=>n>0).map(([id,n])=>({id,name:id+' / '+n+' held'}));
    modal('Return or exchange',r.name+' / '+r.kit,choices('sku','Returned SKU',items)+
      '<label>Units<input type="number" required name="quantity" min="1" value="1"></label>'+
      '<label>Replacement<select name="replacement"></select></label>'+
      '<label><input type="checkbox" name="damaged"> Quarantine damaged return</label>'+
      '<label>Reason (no personal data)<input name="reason" minlength="3" maxlength="100" required></label>'+
      '<p>A return reopens the item for pickup. Fees and refunds are handled separately.</p>',
      'Confirm',async v=>{
        await api('return',{id:r.id,version:r.version,sku:v.sku,quantity:Number(v.quantity),damaged:!!v.damaged,
          replacement:v.replacement||undefined});
        return v.replacement?'Exchange recorded.':'Return recorded.';
      });
    const e=form.elements;
    e.sku.onchange=()=>{
      const code=e.sku.value;
      e.quantity.max=String(held.get(code)||0);
      const sizes=r.items.find(l=>l.skus.includes(code))?.skus||[];
      e.replacement.replaceChildren(new Option('Return only',''),...sizes.filter(x=>x!==code).map(x=>{
        const n=data.stock.find(t=>t.sku===x)?.stock||0;
        const opt=new Option(x+' / '+n+' available',x);opt.disabled=!Number(n);return opt;
      }));
    };
    e.sku.onchange();
  }
  function handover(r){
    const pending=r.items.filter(l=>l.given<l.quantity);
    modal('Hand out items',[r.name,r.admission,r.kit].filter(Boolean).join(' / '),
      btn('scanItem','Scan SKU')+handoverFields(pending,data.stock,data.access.vendor),'Confirm handover',async v=>{
        const lines=handoverLines(pending,v);
        const result=await api('handover',{id:r.id,version:r.version,lines});
        return result.done?'Collection complete.':'Partial collection recorded.';
      });
  }
  form.onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const message=await submit(Object.fromEntries(new FormData(form)));
      if(!message)return;
      dialog.close();
      try{await load(message);}catch{throw Error('Saved. Refresh to see changes.');}
    });
  };
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  $('books').onclick=e=>{
    if(busy||!e.target.dataset.key)return;
    const [op,i]=e.target.dataset.key.split(':');
    if(op==='cancel')return dialog.close();
    if(op==='vendor')return vendor();
    if(op==='return')return returns(data.rows[i]);
    if(op==='scanStudent')return window.storeScan('Admission number',code=>{
      page=0;search.value=code;run(()=>load());
    });
    if(op==='scanItem')return window.storeScan('Scan kit SKU',code=>{
      const fields=[...form.querySelectorAll('select[name^=sku]')];
      const i=fields.findIndex(el=>[...el.options].some(o=>o.value===code.toUpperCase()&&!o.disabled));
      if(i<0){$('kitError').textContent='Not an available item in this kit.';return;}
      const units=form.elements['qty'+i];
      if(Number(units.value)>=Number(units.max)||Number(units.value)&&fields[i].value!==code.toUpperCase()){
        $('kitError').textContent='Check remaining units. Submit one size per item at a time.';return;
      }
      fields[i].value=code.toUpperCase();units.stepUp();$('kitError').textContent='';
    });
    if(op==='add')return addLine();
    if(op==='remove'){if($('items').childElementCount>1)e.target.closest('fieldset').remove();return;}
    run(async()=>{
      if(op==='create')return create();
      if(op==='allocate')return allocate();
      if(op==='give')return handover(data.rows[i]);
      page=op==='prev'?page-1:op==='next'?page+1:0;
      await load();
    });
  };
  school.onchange=()=>run(options);
  campus.onchange=year.onchange=()=>{page=0;fill(kit,[]);run(()=>load());};
  kit.onchange=()=>{page=0;run(()=>load());};
  search.onkeydown=e=>{if(e.key==='Enter'){page=0;run(()=>load());}};
  await run(async()=>{
    const out=await api('schools');
    family=out.family;
    fill(school,out.schools,shell.getActiveProfile()?.tenantId);
    search.parentElement.hidden=family;
    if(!school.value)throw Error('No accessible institutions.');
    await options();
  });
  window.addEventListener('gg:ward-changed',()=>{
    if(!family)return;
    clear();
    if(busy)changed=true;else run(options);
  });
})();

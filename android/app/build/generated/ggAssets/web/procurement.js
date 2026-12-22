(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n/100);
  const total=r=>r.lines.reduce((n,x)=>n+x.quantity*x.price,0);
  const btn=(action,label)=>'<button type="button" class="pill" data-act="'+action+'">'+label+'</button>';
  const tabs={orders:'Purchase orders',stock:'Inventory',history:'Receipts & issues',transfers:'Transfers'};
  const operations={damage:'Damaged stock',dispatch:'Dispatch transfer',accept:'Confirm receipt',cancelTransfer:'Cancel dispatch'};
  const titles={order:'Create purchase order',review:'Review order',receive:'Receive goods',product:'Add product',issue:'Issue stock',invoice:'Record supplier invoice'};
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  Object.assign(titles,operations);
  shell.mountPage({activeNav:'procurement',title:'Procurement & Inventory',contentHtml:`
    <section class="schedule registry" id="books">
      <article class="dash-card"><div class="line"><h2>Procurement &amp; Inventory</h2><div id="storeActions" class="line"></div></div>
      <div class="fields"><label>Institution<select id="storeSchool"></select></label>
      <label>Campus<select id="storeCampus"></select></label>
      <label>Search<input type="search" maxlength="80" id="storeQuery"></label>${btn('load','Load')}${btn('scan','Scan SKU')}</div>
      <div id="bookTabs" class="line">${Object.entries(tabs).map(([k,v])=>btn(k,v)).join('')}</div>
      <p id="storeMessage" role="status"></p></article>
      <article class="dash-card"><div class="bookGrid" id="storeRows"></div><div class="line" id="storePages"></div></article>
      <dialog id="enrollDialog" aria-labelledby="storeTitle"><form id="storeForm">
        <h3 id="storeTitle"></h3><p id="storeScope"></p><div id="bookFields"></div>
        <p id="storeError" role="alert"></p><div class="line">${btn('cancel','Cancel')}<button class="pill primary" id="storeSave">Save</button></div>
      </form></dialog>
    </section>`});
  await shell.boot();
  const school=$('storeSchool'),campus=$('storeCampus'),query=$('storeQuery'),dialog=$('enrollDialog'),form=$('storeForm');
  let data,action,current,page=0,tab='orders',busy=false,q='';
  const scope=()=>({institutionId:school.value,campusId:campus.value});
  async function api(op,values={}){
    const response=await fetch(shell.api('/store/'+op),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},body:JSON.stringify({...scope(),...values})});
    const r=await response.json();
    if(!r.ok)throw Error(r.error||'Unable to complete request.');
    return r;
  }
  function select(control,list){
    control.replaceChildren(...list.map(c=>new Option(c.name,c.id)));
    control.parentElement.hidden=list.length<=1;
  }
  async function run(fn){
    if(busy)return;
    busy=true;
    for(const el of [school,campus,query,$('storeSave')])el.disabled=true;
    $('storeMessage').textContent=$('storeError').textContent='';
    try{await fn();}catch(e){$(dialog.open?'storeError':'storeMessage').textContent=e.message;}
    finally{
      busy=false;
      for(const el of [school,campus,query,$('storeSave')])el.disabled=false;
    }
  }
  function clear(){
    $('storeActions').replaceChildren();$('storeRows').replaceChildren();$('storePages').replaceChildren();
  }
  async function refresh(message=''){
    clear();
    if(!campus.value)throw Error('No accessible campus.');
    data=await api('read',{tab,page,q});
    const a=data.access;
    $('storeActions').innerHTML=a.manage?btn('product','Add product')+btn('order','New order'):'';
    for(const b of $('bookTabs').children)b.setAttribute('aria-pressed',b.dataset.act===tab);
    query.placeholder={stock:'SKU or product name',orders:'PO or supplier',history:'Reference, PO, supplier or invoice',transfers:'Transfer reference or SKU'}[tab];
    $('storeRows').innerHTML=data.rows.slice(0,25).map((r,i)=>{
      let title,status,body,actions='';
      if(tab==='stock'){
        title=r.name;status=Number(r.stock)<=r.minimum?'Low stock':'In stock';
        body='<p>'+esc(r.sku)+' / Reorder at '+r.minimum+'</p><strong>'+esc(r.stock+' '+r.unit)+'</strong>';
        if(a.stock&&Number(r.stock)>0)actions=btn('issue:'+i,'Issue stock');
        if(Number(r.damaged))body+='<p>Quarantined: '+esc(r.damaged)+'</p>';
        if(a.damage)actions+=btn('damage:'+i,'Damaged stock');
        if(a.transfer&&Number(r.stock)>0&&data.destinations?.length)actions+=btn('dispatch:'+i,'Transfer');
      }else if(tab==='transfers'){
        title=r.ref;status=r.state;
        body='<p>'+esc(r.source+' to '+r.destination)+'</p><strong>'+esc(r.sku+' × '+r.quantity)+'</strong>';
        if(r.state==='Transit'&&a.transfer)actions=btn((r.incoming?'accept':'cancelTransfer')+':'+i,r.incoming?'Confirm receipt':'Cancel dispatch');
      }else{
        const order=tab==='orders',outstanding=order&&r.lines.some(l=>l.quantity>l.received);
        title=order?r.po:r.ref;
        status=order?r.state!=='Approved'?r.state:!outstanding?'Received':r.lines.some(l=>l.received)?'Part received':'Approved':
          !r.po?r.operation||'Issued':r.state?'Invoice '+r.state:'Received';
        body='<p>'+esc([r.vendor,!order&&r.po,r.category,r.bill].filter(Boolean).join(' / '))+'</p>'+
          '<p>'+esc(r.purpose)+'</p><p>'+esc(new Date(r.created_at).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'}))+'</p>'+
          r.lines.map(l=>'<p>'+esc(l.sku)+' : '+(order?l.received+' / '+l.quantity+' received':l.quantity)+
            (l.damaged?' / Quarantine change: '+l.damaged:'')+(r.po?' @ '+money(l.price):'')+'</p>').join('')+(r.po?'<strong>'+money(total(r))+'</strong>':'')+
          (r.reason?'<p>Review: '+esc(r.reason)+'</p>':'');
        if(order&&a.approve&&r.state==='Pending'&&!r.mine)actions=btn('review:'+i,'Review');
        if(order&&a.stock&&r.state==='Approved'&&outstanding)actions=btn('receive:'+i,'Receive goods');
        if(order&&r.state==='Approved')actions+=btn('print:'+i,'Print PO');
        if(!order&&a.invoice&&r.po&&(!r.state||r.state==='Rejected'))actions=btn('invoice:'+i,'Match invoice');
      }
      return '<section><div class="line"><strong>'+esc(title)+'</strong><span class="badge">'+esc(status)+'</span></div>'+
        body+'<div class="line">'+actions+'</div></section>';
    }).join('')||'<p>No matching records.</p>';
    $('storePages').innerHTML=(page?btn('prev','Previous'):'')+' Page '+(page+1)+' '+(data.rows.length>25?btn('next','Next'):'');
    $('storeMessage').textContent=message;
  }
  async function changeSchool(){
    clear();campus.replaceChildren();page=0;q=query.value='';
    if(!school.value)throw Error('No accessible institutions.');
    select(campus,(await api('campuses')).campuses);
    await refresh();
  }
  const field=(name,label,attrs='')=>'<label>'+esc(label)+'<input name="'+name+'" required maxlength="100" '+attrs+'></label>';
  const ref=(name,label)=>field(name,label,'pattern="[A-Za-z0-9][A-Za-z0-9._/\\-]{0,39}"');
  const qty=(name,label,min,max=1000000)=>field(name,label,'type="number" min="'+min+'" max="'+max+'" step="1"');
  const amount=(name,label)=>field(name,label,'type="number" min=".01" step=".01" max="9999999999.99"');
  const choices=(name,label,list)=>'<label>'+label+'<select required name="'+name+'"><option value="">Choose</option>'+
    list.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label>';
  function addLine(){
    if($('orderLines').childElementCount>=30)return;
    $('orderLines').insertAdjacentHTML('beforeend','<fieldset><legend>Item</legend>'+field('sku','Product SKU','list="skuList"')+
      qty('quantity','Quantity',1)+amount('price','Unit cost incl. tax (INR)')+btn('remove','Remove')+'</fieldset>');
  }
  async function open(op,r){
    action=op;current=r;
    let html='';
    if(op==='damage'||op==='dispatch'){
      html=(op==='dispatch'?'<label>Destination<select required name="destination"><option value="">Choose</option>'+
        data.destinations.map(d=>'<option value="'+esc(d.id)+'">'+esc(d.name)+'</option>').join('')+'</select></label>':
        '<p>Available: '+esc(r.stock)+' / Quarantined: '+esc(r.damaged)+'. Write off removes quarantined units permanently.</p>'+
        choices('operation','Action',['Quarantine','Restore','Write off']))+
        ref('ref','Unique reference')+qty('quantity','Units',1)+field('reason','Reason or dispatch note');
    }
    if(op==='accept'||op==='cancelTransfer')html='<p>'+esc(r.source+' to '+r.destination+' / '+r.quantity+' × '+r.sku)+'</p>'+
      (op==='accept'?'Confirm all units arrived.':'Confirm all units are back at source.');
    if(op==='product')html=ref('sku','Unique SKU')+field('name','Product name')+
      field('unit','Stock unit (box, piece, pack)')+qty('minimum','Low stock threshold',0);
    if(op==='order'){
      const stock=await api('read',{tab:'stock',q:'',page:0});
      if(!stock.rows.length)throw Error('Add a product before ordering.');
      html=ref('po','Order number')+field('vendor','Supplier')+choices('category','Expense category',data.categories)+
        field('purpose','Purpose')+'<p>Enter campus SKUs. Suggestions show the first 25 products.</p><datalist id="skuList">'+
        stock.rows.slice(0,25).map(x=>'<option value="'+esc(x.sku)+'">'+esc(x.name)+' / '+esc(x.unit)+'</option>').join('')+
        '</datalist><div id="orderLines"></div>'+btn('add','Add item')+'<p id="orderTotal"></p>';
    }
    if(op==='review')html='<p>'+esc(r.vendor)+' / '+money(total(r))+'</p>'+choices('decision','Decision',['Approved','Rejected'])+field('reason','Reason');
    if(op==='receive')html=ref('ref','Goods receipt number')+field('purpose','Delivery note')+
      '<p>Enter accepted units only. Use 0 for items not delivered.</p>'+
      r.lines.filter(l=>l.quantity>l.received).map(l=>qty(l.sku,l.sku+' / '+(l.quantity-l.received)+' outstanding',0,l.quantity-l.received)).join('');
    if(op==='issue')html=ref('ref','Issue reference')+field('purpose','Department or purpose')+
      qty('quantity','Quantity ('+r.stock+' '+r.unit+' available)',1,Math.min(1000000,Number(r.stock)));
    if(op==='invoice')html='<p>'+esc(r.vendor)+' / PO '+esc(r.po)+' / Expected '+money(total(r))+
      '</p><p>One invoice per receipt. Matching creates a pending bill in Expenses &amp; Ledgers, not a payment.</p>'+
      ref('bill','Supplier invoice number')+field('day','Invoice date','type="date" max="'+today+'" value="'+today+'"')+
      amount('amount','Invoice total incl. tax (INR)');
    $('storeTitle').textContent=$('storeSave').textContent=titles[op];
    $('storeScope').textContent=[school.selectedOptions[0].text,campus.selectedOptions[0].text,r?.ref||r?.po||r?.sku].filter(Boolean).join(' / ');
    $('bookFields').innerHTML=html;
    if(op==='order')addLine();
    if(op==='receive')for(const input of form.querySelectorAll('input[type=number]'))input.value='0';
    dialog.showModal();
  }
  const cents=v=>Math.round(Number(v)*100);
  function lines(){
    return [...$('orderLines').children].map(row=>({sku:row.querySelector('[name=sku]').value,
      quantity:Number(row.querySelector('[name=quantity]').value),price:cents(row.querySelector('[name=price]').value)}));
  }
  form.oninput=()=>{if(action==='order')$('orderTotal').textContent='Order total: '+money(total({lines:lines()}));};
  form.onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const fd=new FormData(form),v=Object.fromEntries(fd);
      let p=v;
      if(action==='product')p.minimum=Number(v.minimum);
      if(action==='order')p={po:v.po,vendor:v.vendor,purpose:v.purpose,category:v.category,lines:lines()};
      if(action==='review')p.po=current.po;
      if(action==='receive'){
        p={po:current.po,ref:v.ref,purpose:v.purpose,lines:current.lines.filter(l=>l.quantity>l.received)
          .map(l=>({sku:l.sku,quantity:Number(v[l.sku])})).filter(l=>l.quantity>0)};
        if(!p.lines.length)throw Error('Enter at least one received unit.');
      }
      if(action==='issue')p.lines=[{sku:current.sku,quantity:Number(v.quantity)}];
      if(action==='invoice'){p.ref=current.ref;p.amount=cents(v.amount);}
      if(action==='damage'||action==='dispatch')p={...v,sku:current.sku,quantity:Number(v.quantity)};
      if(action==='accept'||action==='cancelTransfer')p.ref=current.ref;
      await api(action==='cancelTransfer'?'cancel':action,p);
      dialog.close();page=0;q=query.value='';
      tab=action==='product'||action==='issue'?'stock':['invoice','receive'].includes(action)?'history':'orders';
      if(action in operations)tab=action==='damage'?'stock':'transfers';
      try{await refresh(action==='invoice'?'Invoice matched. Pending expense approval.':'Saved.');}
      catch{throw Error('Saved. Reload to see the latest records.');}
    });
  };
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  $('books').onclick=e=>{
    if(busy||!e.target.dataset.act)return;
    const [op,i]=e.target.dataset.act.split(':');
    if(op==='cancel')return dialog.close();
    if(op==='scan')return window.storeScan('Find inventory',code=>{
      tab='stock';page=0;query.value=q=code;run(()=>refresh());
    });
    if(op==='print'){
      const r=data.rows[i],page=document.createElement('article');
      page.id='printOrder';
      page.innerHTML='<h2>'+esc(school.selectedOptions[0].text)+' / '+esc(campus.selectedOptions[0].text)+'</h2>'+
        '<h3>Purchase order '+esc(r.po)+'</h3><p>Supplier: '+esc(r.vendor)+'</p><p>'+
        esc(new Date(r.created_at).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'}))+'</p>'+
        '<table><thead><tr><th>Product</th><th>Quantity</th><th>Unit price</th><th>Total</th></tr></thead><tbody>'+
        r.lines.map(l=>'<tr><td>'+esc(l.sku+' / '+l.name)+'</td><td>'+esc(l.quantity+' '+l.unit)+'</td><td>'+
          money(l.price)+'</td><td>'+money(l.price*l.quantity)+'</td></tr>').join('')+
        '</tbody></table><p>Total including tax: <strong>'+money(total(r))+'</strong></p>';
      $('books').append(page);
      window.addEventListener('afterprint',()=>page.remove(),{once:true});
      window.print();return;
    }
    if(op==='add')return addLine();
    if(op==='remove'){
      if($('orderLines').childElementCount>1)e.target.closest('fieldset').remove();
      form.oninput();return;
    }
    if(Object.hasOwn(titles,op))return run(()=>open(op,data.rows[i]));
    if(Object.hasOwn(tabs,op)){tab=op;page=0;query.value=q='';}
    if(op==='prev')page--;
    if(op==='next')page++;
    if(op==='load'){page=0;q=query.value;}
    run(()=>refresh());
  };
  school.onchange=()=>run(changeSchool);
  campus.onchange=()=>{page=0;q=query.value='';run(()=>refresh());};
  query.onkeydown=e=>{if(e.key==='Enter')$('books').querySelector('[data-act=load]').click();};
  await run(async()=>{
    const {schools}=await api('schools');
    select(school,schools);
    if(schools.some(x=>x.id===shell.getActiveProfile()?.tenantId))school.value=shell.getActiveProfile().tenantId;
    await changeSchool();
  });
})();

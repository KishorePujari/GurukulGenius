(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const money=v=>v==null?'Not reported':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(v)/100);
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  const yesterday=new Date(Date.now()+19800000-86400000).toISOString().slice(0,10);
  shell.mountPage({title:'Financial reconciliation',activeNav:'finance_dashboard',contentHtml:`
    <section class="schedule registry" id="fin">
      <article class="dash-card">
        <div class="line"><h2>Daily reconciliation</h2><strong class="badge" id="finState"></strong></div>
        <div class="fields">
          <label hidden>Institution<select id="finSchool"></select></label>
          <label>Business day (IST)<input type="date" id="finDay" value="${yesterday}" max="${today}"></label>
          <label hidden>Live merchant<select id="finMerchant"></select></label>
        </div>
        <div class="line"><button class="pill" id="finLoad">Refresh</button>
          <button class="pill" id="finSync" hidden>Sync Razorpay</button>
          <button class="pill" id="finImport" hidden>Import bank CSV</button>
          <button class="pill primary" id="finClose" hidden>Close day</button></div>
        <p id="finStatus" role="status"></p>
      </article>
      <div id="finContent" hidden>
        <article class="dash-card"><h3>Institution totals</h3><div class="fields" id="finTotals"></div>
          <p>All merchants. Collections include advances, not credit applications. Bank deposits may settle earlier transactions.</p>
          <div id="finPrevious"></div></article>
        <article class="dash-card">
          <div class="line" id="finTabs"></div>
          <div id="finRows" class="records"></div>
          <div class="line"><button id="finPrev" class="pill">Prev</button><span id="finPage"></span><button id="finNext" class="pill">Next</button></div>
        </article>
      </div>
      <dialog id="enrollDialog" aria-labelledby="finTitle"><form id="finForm"><h3 id="finTitle"></h3>
        <div id="finFields"></div><p role="alert" id="finError"></p>
        <div class="line"><button type="button" class="pill" id="finCancel">Cancel</button><button class="pill primary" id="finSave">Save</button></div>
      </form></dialog>
    </section>`});
  await shell.boot();
  const school=$('finSchool'),day=$('finDay'),merchant=$('finMerchant'),status=$('finStatus'),
    dialog=$('enrollDialog'),fields=$('finFields'),form=$('finForm');
  let data,busy=false,tab='items',page=0,submit;
  const labels={gross:'Gross collections',refunds:'Refunds',net:'Net collections',online:'Razorpay receipts',
    charges:'Gateway fee excluding tax',tax:'Gateway tax',gatewayNet:'Gateway net',settlements:'Processed settlements',bank:'Bank credits'};
  const tabs={items:'Discrepancies',deposits:'Bank matching',lines:'Gateway activity',campuses:'Campuses'};
  const cents=v=>{
    if(!/^\d{1,12}(\.\d{1,2})?$/.test(v)) throw Error('Use positive INR amounts with up to two decimals.');
    return Math.round(Number(v)*100);
  };
  async function api(action,values={}){
    const res=await fetch(shell.api('/fees/finance/'+action),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'
    },body:JSON.stringify({institutionId:school.value||undefined,day:day.value,merchant:merchant.value||undefined,...values})});
    const out=await res.json();
    if(!out.ok) throw Error(out.error||'Could not complete reconciliation.');
    return out;
  }
  async function run(fn){
    if(busy) return;
    busy=true;
    $('finError').textContent='';
    status.textContent='Working...';
    const controls=[...document.querySelectorAll('#fin > article,#finContent,#finForm')];
    controls.forEach(el=>el.inert=true);
    try{await fn();}
    catch(e){status.textContent='';(dialog.open?$('finError'):status).textContent=e.message;}
    finally{controls.forEach(el=>el.inert=false);busy=false;}
  }
  const card=(title,detail,body)=>`<div class="record"><div class="identity"><strong>${esc(title)}</strong><small>${esc(detail)}</small></div>${body}</div>`;
  function render(){
    $('finTabs').innerHTML=Object.entries(tabs).map(([key,text])=>
      `<button class="pill ${key===tab?'primary':''}" data-tab="${key}" aria-pressed="${key===tab}">${text} (${data[key].length})</button>`).join('');
    const rows=data[tab],start=page*20;
    $('finRows').innerHTML=rows.slice(start,start+20).map((r,i)=>{
      if(tab==='campuses') return card(r.name,'Gross '+money(r.gross)+' / Refunds '+money(r.refunds),
        '<strong>'+money(r.net)+' net</strong><small>Cash received '+money(r.cash)+' / Online '+money(r.online)+'</small>');
      const detail=[r.merchant,r.reference||r.settlement,r.utr?'UTR '+r.utr:'',
        r.bookDay?'Book '+r.bookDay:'',r.gatewayDay?'Gateway '+r.gatewayDay:'',
        r.settlementDay?'Settlement '+r.settlementDay:'',r.bankDay?'Bank '+r.bankDay:''].filter(Boolean).join(' / ');
      const amounts=r.kind?'Ledger '+money(r.book)+' / Gateway '+money(r.amount)+' / Fee incl. tax '+money(r.fee)+' / Tax '+money(r.tax)+' / Net '+money(r.net):
        'Breakdown '+money(r.expected)+' / Settlement '+money(r.amount)+' / Bank '+money(r.bank);
      const edit=tab==='items'&&(data.access.manage||data.access.close)?
        `<button class="pill" data-review="${start+i}">Review</button>`:'';
      return card(r.issue||(r.kind?r.kind+' matched':'Bank matched'),detail,
        '<div class="identity">'+esc(amounts)+'<small>'+esc([r.state,r.note].filter(Boolean).join(' / '))+'</small></div>'+edit);
    }).join('')||'<p>No entries for this day.</p>';
    $('finPrev').disabled=!page;
    $('finNext').disabled=rows.length<=start+20;
    $('finPage').textContent='Page '+(page+1)+' of '+Math.max(1,Math.ceil(rows.length/20));
  }
  async function load(action='dashboard',values={}){
    if(!day.value||!school.value) throw Error('Select an institution and date.');
    const out=await api(action,values);
    data=out;page=0;
    const last=merchant.value;
    merchant.replaceChildren(...data.merchants.map(m=>new Option(m,m)));
    if(data.merchants.includes(last)) merchant.value=last;
    const imports=data.access.manage&&!!merchant.value;
    merchant.parentElement.hidden=$('finSync').hidden=$('finImport').hidden=!imports;
    $('finClose').hidden=!data.access.close;
    $('finClose').disabled=day.value>=today||data.open>0||data.status==='Closed';
    $('finState').textContent=data.status;
    status.textContent=(out.imported!=null?out.imported+' rows processed. ':'')+data.open+' unresolved differences.'+
      (data.access.manage&&!imports?' No live Razorpay merchant configured.':'');
    $('finTotals').innerHTML=Object.entries(labels).map(([k,label])=>'<div class="day"><small>'+label+'</small><strong>'+money(data.totals[k])+'</strong></div>').join('');
    $('finPrevious').textContent=data.last?'Last close: '+new Date(data.last.date).toLocaleString('en-IN')+
      ' / Net '+money(data.last.totals.net)+' / Bank '+money(data.last.totals.bank):'';
    $('finContent').hidden=false;
    render();
  }
  function modal(title,html,label,fn){
    $('finTitle').textContent=title;
    fields.innerHTML=html;
    $('finSave').textContent=label;
    $('finError').textContent='';
    submit=fn;
    dialog.showModal();
  }
  form.onsubmit=e=>{e.preventDefault();run(async()=>{
    await submit(Object.fromEntries(new FormData(form)));
    dialog.close();
  });};
  $('finCancel').onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{fields.replaceChildren();submit=null;};
  $('finTabs').onclick=e=>{if(e.target.dataset.tab){tab=e.target.dataset.tab;page=0;render();}};
  $('finPrev').onclick=()=>{page--;render();};
  $('finNext').onclick=()=>{page++;render();};
  $('finRows').onclick=e=>{
    const item=data.items[e.target.dataset.review];
    if(!item) return;
    modal(item.issue,'<p>'+esc(item.merchant+' / '+(item.reference||item.utr||item.settlement))+'</p>'+
      '<label>Action<select name="state"><option>Investigating</option><option>Reopened</option>'+
      (data.access.close?'<option value="Accepted">Accept exception for closing</option>':'')+'</select></label>'+
      '<label>Reason or evidence (no personal data)<textarea required name="note" minlength="5" maxlength="240"></textarea></label>',
      'Record review',async v=>{await api('note',{issue:item.key,...v});await load();});
  };
  $('finClose').onclick=()=>{
    const cash=data.campuses.reduce((sum,r)=>sum+Number(r.cash),0);
    modal('Close '+day.value,'<p>'+esc(school.selectedOptions[0].text)+' / All campuses</p><p>Gross cash receipts: '+money(cash)+
      '. Accepted exceptions: '+data.items.length+'. This saves a snapshot, not a ledger freeze.</p>'+
      '<label>Counted gross cash (INR)<input required name="cash" type="number" min="0" step=".01"></label>'+
      '<label>Closing note<textarea name="note" maxlength="240"></textarea></label>'+
      '<label class="tick"><input type="checkbox" required> I checked every merchant and bank statement.</label>',
      'Confirm close',async v=>{await api('close',{version:data.version,note:v.note,cash:cents(v.cash)});await load();});
  };
  $('finImport').onclick=()=>{
    let rows=[];
    modal('Bank credits / '+merchant.value,'<p>Settlement credits only, up to 500 rows for '+esc(day.value)+
      '. Use exactly these CSV columns, with INR amounts and no commas in values.</p>'+
      '<code>date,utr,amount</code><label>Statement CSV<input id="finFile" type="file" accept=".csv" required></label><div id="finPreview"></div>',
      'Import credits',async()=>{if(!rows.length)throw Error('Choose a valid statement.');await load('bank',{rows});});
    $('finFile').onchange=async e=>{
      const file=e.target.files[0];
      rows=[];$('finPreview').textContent='';$('finError').textContent='';
      try{
        if(!file||file.size>64000) throw Error('Select a CSV under 64 KB.');
        const lines=(await file.text()).trim().split(/\r?\n/);
        if(lines.shift().trim().toLowerCase()!=='date,utr,amount'||!lines.length||lines.length>500) throw Error('Check headers and row count.');
        const parsed=lines.map((line,i)=>{
          const [date,utr,value,...rest]=line.split(',').map(s=>s.trim());
          if(date!==day.value||!/^[-a-zA-Z0-9_]{4,64}$/.test(utr)||rest.length||!cents(value)) throw Error('Check CSV row '+(i+2));
          return {day:date,utr,amount:cents(value)};
        });
        if(!dialog.open||e.target.files[0]!==file||!e.target.isConnected) return;
        rows=parsed;
        $('finPreview').textContent=rows.length+' credits / '+money(rows.reduce((n,r)=>n+r.amount,0))+' / First UTR: '+rows[0].utr;
      }catch(err){$('finError').textContent=err.message;}
    };
  };
  $('finSync').onclick=()=>run(()=>load('sync'));
  function refresh(){
    $('finContent').hidden=$('finClose').hidden=$('finSync').hidden=$('finImport').hidden=merchant.parentElement.hidden=true;
    $('finState').textContent='';
    run(()=>load());
  }
  day.onchange=school.onchange=$('finLoad').onclick=refresh;
  await run(async()=>{
    const {schools}=await api('schools');
    school.replaceChildren(...schools.map(x=>new Option(x.name,x.id)));
    if(schools.some(x=>x.id===shell.getActiveProfile()?.tenantId)) school.value=shell.getActiveProfile().tenantId;
    school.parentElement.hidden=schools.length<2;
    await load();
  });
})();

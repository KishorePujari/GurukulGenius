(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const format=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
  function money(n){
    const value=BigInt(n);
    return format.formatToParts(value/100n).map(p=>p.type==='fraction'?String((value<0n?-value:value)%100n).padStart(2,'0'):p.value).join('').replace(/^/,value<0n&&value>-100n?'-':'');
  }
  const today=new Date(Date.now()+19800000).toISOString().slice(0,10);
  const tabs={bills:'Bills',vendors:'Vendors',budgets:'Budgets',journal:'Ledger',summary:'Profit & loss',schedules:'Recurring',annual:'Financial year'};
  const btn=(action,text)=>'<button type="button" class="pill" data-act="'+action+'">'+text+'</button>';
  shell.mountPage({activeNav:'expense_books',title:'Expenses & Ledgers',contentHtml:`
    <section id="books" class="schedule registry">
      <article class="dash-card">
        <div class="line"><h2>Expenses &amp; Ledgers</h2><div id="bookActions" class="line"></div></div>
        <div class="fields">
          <label>Institution<select id="bookSchool"></select></label>
          <label>Campus<select id="bookCampus"><option value="">All campuses</option></select></label>
          <label>Month (IST)<input type="month" id="bookMonth" value="${today.slice(0,7)}" required></label>
          ${btn('refresh','Refresh')}
        </div>
        <p role="status" id="bookStatus"></p><div id="bookStats"></div>
      </article>
      <article class="dash-card" id="bookPanel" hidden>
        <div class="line" id="bookTabs">${Object.entries(tabs).map(([k,v])=>btn(k,v)).join('')}</div>
        <div id="bookContent"></div><div class="line" id="bookPager"></div>
      </article>
      <dialog id="enrollDialog" aria-labelledby="bookTitle"><form id="bookForm">
        <h3 id="bookTitle"></h3><p id="bookScope"></p><div id="bookFields"></div>
        <p id="bookError" role="alert"></p><div class="line">${btn('cancel','Cancel')}
        <button class="pill primary" id="bookSave">Save</button></div>
      </form></dialog>
    </section>`});
  await shell.boot();
  const school=$('bookSchool'),campus=$('bookCampus'),month=$('bookMonth'),dialog=$('enrollDialog'),form=$('bookForm');
  let data,tab='bills',page=0,busy=false,filter='',context;
  const name=id=>id?data.campuses.find(c=>c.id===id)?.name||'Campus':'Institution only';
  async function api(action,payload){
    const response=await fetch(shell.api('/fees/books/'+action),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const r=await response.json();
    if(!r.ok) throw Error(r.error||'Unable to load books.');
    return r;
  }
  const options=list=>list.map(v=>'<option>'+esc(v)+'</option>').join('');
  const table=(head,rows)=>rows.length?'<div class="bookScroll"><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':
    '<p>No entries for this selection.</p>';
  function render(){
    const {access,summary,budgets}=data;
    $('bookStats').hidden=$('bookActions').hidden=tab==='annual';
    const total=k=>summary.reduce((n,r)=>n+BigInt(r[k]),0n);
    const income=total('income'),expense=total('expense'),profit=income-expense;
    $('bookStats').innerHTML=[['Fee income',income],['Expenses',expense],[profit<0n?'Net loss':'Net profit',profit],['Petty cash now',data.cash]]
      .map(([k,v])=>'<div><span>'+k+'</span><strong>'+money(v)+'</strong></div>').join('');
    $('bookActions').innerHTML=(access.manage?btn('create','Add bill')+btn('fund','Fund petty cash'):'')+
      (access.approve?btn('budget','Set budget'):'');
    $('bookPanel').hidden=false;
    for(const b of $('bookTabs').children) b.setAttribute('aria-pressed',b.dataset.act===tab);
    const rows=(data[tab]||[]).slice(0,40);
    let html='';
    if(tab==='bills'){
      html='<label>Category <select id="bookFilter"><option value="">All categories</option>'+options(data.categories)+'</select></label>'+
        '<div class="bookGrid">'+rows.map((r,i)=>{
          const due=BigInt(r.amount)-BigInt(r.paid),approved=r.state==='Approved';
          return '<section><div class="line"><strong>'+esc(r.vendor)+'</strong><span class="badge">'+
            (approved&&!due?'Paid':approved&&BigInt(r.paid)?'Part paid':esc(r.state))+'</span></div><p>'+
            esc([r.day,name(r.campus),r.category,r.bill].join(' / '))+'</p><p>'+esc(r.purpose)+'</p>'+
            (r.reason?'<p>Review: '+esc(r.reason)+'</p>':'')+'<b>'+money(r.amount)+'</b>'+
            (approved?' / Due '+money(due):'')+'<div class="line">'+
            (r.state==='Pending'?(r.mine?'Awaiting another reviewer':access.approve?btn('review:'+i,'Review'):''):
              approved&&due&&access.manage?btn('pay:'+i,'Record payment'):'')+
            (approved&&access.manage&&!r.supplier&&!r.recurring&&!String(r.bill).startsWith('AUTO-')?btn('schedule:'+i,'Repeat monthly'):'')+
            (access.documents&&r.attached?btn('document:'+i,'Download bill'):
              access.documents&&access.manage&&r.state==='Pending'?btn('attach:'+i,'Attach bill'):'')+'</div></section>';
        }).join('')+(rows.length?'':'<p>No bills for this selection.</p>')+'</div>';
    }else if(tab==='schedules'){
      html='<p>Monthly bills enter the approval queue on their due date. No payments are sent.</p>'+
        table(['Campus','Vendor','Original','Next bill','Amount',''],data.schedules.map((r,i)=>
          [esc(name(r.campus)),esc(r.vendor),esc(r.bill),esc(r.due),money(r.amount),access.manage?btn('stop:'+i,'Stop'):'']));
    }else if(tab==='annual'){
      html=yearView();
    }else if(tab==='vendors'){
      html='<p>Approved bills through month end. Open the bill month to record a payment.</p>'+
        table(['Vendor','Billed','Paid','Outstanding'],rows.map(r=>[esc(r.vendor),money(r.billed),money(r.paid),money(r.due)]));
    }else if(tab==='budgets'){
      html='<p>Approved bills by campus. Select a category to see its bills.</p>'+
        table(['Campus','Category','Budget','Actual','Available'],budgets.map((r,i)=>{
          const left=BigInt(r.plan)-BigInt(r.actual);
          return [esc(name(r.campus)),btn('drill:'+i,esc(r.category)),BigInt(r.plan)?money(r.plan):'Not set',money(r.actual),
            BigInt(r.plan)?left<0n?'<strong>Over by '+money(-left)+'</strong>':money(left):'-'];
        }));
    }else if(tab==='journal'){
      html=table(['Date','Campus','Entry','Debit','Credit','Amount'],rows.map(r=>[esc(r.day),esc(name(r.campus)),
        esc(r.label)+'<small>'+esc(r.source)+'</small>',esc(r.debit),esc(r.credit),money(r.amount)]));
    }else{
      const groups=new Map(),accounts=new Map();
      for(const r of summary){
        const g=groups.get(r.campus)||[0n,0n];
        groups.set(r.campus,[g[0]+BigInt(r.income),g[1]+BigInt(r.expense)]);
        for(const [key,side] of [[r.debit,0],[r.credit,1]]){
          const pair=accounts.get(key)||[0n,0n];pair[side]+=BigInt(r.amount);accounts.set(key,pair);
        }
      }
      html='<div class="line"><h3>Operating result / '+esc(month.value)+'</h3>'+btn('print','Print / PDF')+'</div>'+
        '<p>Fee receipts less refunds and cancellation credits. Advances count when applied. Expenses include approved bills by bill date.'+
        ' Gateway fees including tax appear only in All campuses. Published payroll posts automatically. Do not enter it again as a bill.</p>'+
        table(['Campus','Income','Expenses','Net'],[...groups].map(([id,[inc,cost]])=>[esc(name(id)),money(inc),money(cost),money(inc-cost)]))+
        '<h3>Account movements</h3>'+table(['Account','Debit','Credit'],[...accounts].map(([key,[d,c]])=>[esc(key),money(d),money(c)]));
    }
    $('bookContent').innerHTML=html;
    if($('bookFilter')) $('bookFilter').value=filter;
    $('bookPager').innerHTML=['summary','budgets','annual','schedules'].includes(tab)?'':(page?btn('prev','Previous'):'')+
      ' Page '+(page+1)+' '+(data[tab].length>40?btn('next','Next'):'');
  }
  const scope=()=>({institutionId:school.value,campusId:campus.value||null,month:month.value,page,filter});
  function yearView(){
    const {report:r,access:a}=data;
    const latest=r.last===r.end;
    const totals=key=>r.trial.reduce((n,t)=>n+BigInt(t[key]),0n);
    return '<h3>'+esc(school.selectedOptions[0].text)+' / '+esc(r.start)+' to '+esc(r.end)+' / '+(r.locked?'Closed':'Draft')+'</h3>'+
      '<p>All campuses. Opening balances include previous years in this system. Verify external opening balances and unpaid liabilities separately.</p>'+
      '<div class="line">'+(a.export?btn('export','Excel workbook'):'')+btn('print','Print / PDF')+
      (a.close&&r.missing?btn('backfill','Import earlier payroll'):'')+
      (a.close&&!r.locked&&r.end<today?btn('close','Close year'):'')+(a.reopen&&latest?btn('reopen','Reopen year'):'')+'</div>'+
      (!r.locked?'<p>Pending through year end: '+Object.entries(r.holds).map(([k,v])=>esc(k)+': '+esc(v)).join(' / ')+
        ' / Unposted payroll: '+r.missing+(r.missing>50?' or more':'')+'</p>':'')+
      '<h3>Balance sheet</h3>'+table(['Group','Account','Balance'],r.trial.filter(t=>t.group!=='Operating').map(t=>
        [esc(t.group),esc(t.name),money(t.group==='Asset'?t.balance:-BigInt(t.balance))]).concat([
        ['Equity','Current result',money(r.result)],['','Total assets',money(r.assets)],
        ['','Liabilities and equity',money(BigInt(r.liabilities)+BigInt(r.equity)+BigInt(r.result))]]))+
      '<h3>Trial balance</h3><p>Opening and closing: positive = debit, negative = credit.</p>'+
      table(['Account','Opening','Debit','Credit','Closing'],r.trial.map(t=>[esc(t.name),money(t.opening),money(t.debit),money(t.credit),money(t.balance)])
        .concat([['Total',money(totals('opening')),money(totals('debit')),money(totals('credit')),money(totals('balance'))]]));
  }
  function download(file,extension){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([Uint8Array.from(atob(file.content),c=>c.charCodeAt(0))],{type:'application/octet-stream'}));
    link.download='books-'+month.value+'.'+extension;
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  async function load(message=''){
    $('bookPanel').hidden=true;
    $('bookActions').replaceChildren();$('bookStats').replaceChildren();
    if(tab==='annual')campus.value='';
    campus.disabled=tab==='annual';
    const s=scope();
    data=await api('read',s);
    if(tab==='annual')Object.assign(data,await api('annual',s));
    campus.replaceChildren(new Option('All campuses',''),...data.campuses.map(c=>new Option(c.name,c.id)));
    campus.value=s.campusId||'';
    render();
    $('bookStatus').textContent=message;
  }
  async function run(fn){
    if(busy)return;
    busy=true;
    const error=$(dialog.open?'bookError':'bookStatus');
    error.textContent='';
    for(const x of [school,campus,month,$('bookSave')]) x.disabled=true;
    try{await fn();}
    catch(e){$(dialog.open?'bookError':'bookStatus').textContent=e.message;}
    finally{busy=false;for(const x of [school,campus,month,$('bookSave')]) x.disabled=false;campus.disabled=tab==='annual';}
  }
  function open(action,r){
    const special={schedule:'Repeat monthly',stop:'Stop schedule',attach:'Attach evidence',close:'Close financial year',
      reopen:'Reopen financial year',backfill:'Import earlier payroll'};
    if(special[action]){
      context={action,id:r?.id,campusId:r?.campus||null,special:true};
      $('bookTitle').textContent=$('bookSave').textContent=special[action];
      $('bookError').textContent='';
      $('bookScope').textContent=school.selectedOptions[0].text+' / '+(r?name(r.campus)+' / '+r.vendor+' / '+r.bill:data.report.end);
      $('bookFields').innerHTML=action==='attach'?'<label>One PDF, JPEG or PNG, up to 3 MiB<input type="file" required name="proof" accept="application/pdf,image/jpeg,image/png"></label>':
        action==='backfill'?'<label><input type="checkbox" required> I checked earlier payroll is not also recorded as bills. Import up to 50 runs.</label>':
        action==='schedule'?'<p>Create monthly pending bills from the following month until stopped. Review each before payment.</p>':
        action==='stop'?'<p>Stop future bills. Existing bills will remain.</p>':
        '<p>This affects all campuses. Closing locks ledger sources through this date, including earlier periods.</p>'+
        '<label>Reason<textarea required minlength="5" maxlength="240" name="reason"></textarea></label>';
      dialog.showModal();return;
    }
    const titles={create:'Submit bill',review:'Review bill',pay:'Record vendor payment',fund:'Fund petty cash',budget:'Set monthly budget'};
    const key=r?.campus||campus.value;
    const date=action==='pay'?today:today.startsWith(month.value)?today:month.value+'-01';
    const amount=r?Number(BigInt(r.amount)-BigInt(r.paid))/100:'';
    context={action,id:r?.id};
    $('bookError').textContent='';
    $('bookTitle').textContent=$('bookSave').textContent=titles[action];
    $('bookScope').textContent=school.selectedOptions[0].text+' / '+month.value+(r?' / '+r.vendor+' / '+r.bill+' / '+money(r.amount):'');
    $('bookFields').innerHTML='<label>Campus<select required name="campusId" '+(r?'disabled':'')+'>'+
      '<option value="">Choose campus</option>'+data.campuses.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></label>'+
      (['create','budget'].includes(action)?'<label>Category<select name="category">'+options(data.categories)+'</select></label>':'')+
      (action==='budget'?'<p>This replaces the selected category budget for this month.</p>':'')+
      (action==='review'?'<label>Decision<select name="decision" required><option value="">Choose decision</option>'+
        options(['Approved','Rejected'])+'</select></label><label>Review reason<textarea name="reason" required minlength="3" maxlength="240"></textarea></label>':
        '<label>Amount (INR)<input name="amount" type="number" step=".01" min=".01" max="'+(amount||9999999999.99)+'" required value="'+amount+'"></label>')+
      (['create','pay','fund'].includes(action)?'<label>Date<input type="date" name="day" required max="'+today+'" value="'+date+'"></label>':'')+
      (action==='create'?'<label>Vendor<input name="vendor" required minlength="2" maxlength="100"></label>'+
        '<label>Bill number<input name="bill" required minlength="2" maxlength="60"></label>'+
        '<label>Purpose<textarea name="purpose" required minlength="3" maxlength="240"></textarea></label>':'')+
      (['pay','fund'].includes(action)?'<p>Record an existing transfer only. No funds will be sent.</p><label>From<select name="method">'+
        options(action==='pay'?['Bank','Cash','UPI','Petty cash']:['Bank','Cash'])+'</select></label>'+
        '<label>Unique transfer or voucher reference<input name="reference" required minlength="2" maxlength="60"></label>':'');
    form.elements.campusId.value=key||(data.campuses.length===1?data.campuses[0].id:'');
    dialog.showModal();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const {action,id}=context;
      if(context.special){
        const payload={...scope(),id,campusId:context.campusId,version:data.version,reason:form.elements.reason?.value,confirmed:true};
        if(action==='attach'){
          const file=form.elements.proof.files[0];
          if(file.size>3145728)throw Error('File exceeds 3 MiB.');
          payload.mime=file.type;
          payload.content=await new Promise((resolve,reject)=>{
            const reader=new FileReader();
            reader.onload=()=>resolve(reader.result.split(',')[1]);
            reader.onerror=()=>reject(Error('Could not read file.'));
            reader.readAsDataURL(file);
          });
        }
        await api(action,payload);
        dialog.close();
        await load('Saved.');return;
      }
      const values=Object.fromEntries(new FormData(form));
      if(values.amount) values.amount=Math.round(Number(values.amount)*100);
      const posting=action==='pay'?values.day.slice(0,7):month.value;
      await api(action,{...scope(),...values,campusId:form.elements.campusId.value,id,month:posting});
      dialog.close();
      page=0;filter='';
      tab=action==='fund'?'journal':action==='budget'?'budgets':'bills';
      try{await load(posting===month.value?'Saved.':'Payment recorded in '+posting+'.');}
      catch{throw Error('Saved. Refresh to see updated totals.');}
    });
  };
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  $('books').onclick=e=>{
    if(busy||!e.target.dataset.act)return;
    const [action,i]=e.target.dataset.act.split(':');
    if(action==='cancel')return dialog.close();
    if(action==='print')return window.print();
    if(action==='export')return run(async()=>download(await api(action,scope()),'xlsx'));
    if(action==='document')return run(async()=>{
      const r=data.bills[i],file=await api(action,{...scope(),id:r.id,campusId:r.campus});
      download(file,{'image/png':'png','image/jpeg':'jpg','application/pdf':'pdf'}[file.mime]);
    });
    if(['attach','schedule','stop','close','reopen','backfill'].includes(action))
      return open(action,action==='stop'?data.schedules[i]:data.bills[i]);
    if(['create','budget','fund','pay','review'].includes(action))return open(action,data.bills[i]);
    if(action==='drill'){
      const r=data.budgets[i];campus.value=r.campus;filter=r.category;tab='bills';page=0;
    }else if(action in tabs){tab=action;page=0;filter='';}
    else if(action==='next')page++;
    else if(action==='prev')page--;
    run(()=>load());
  };
  $('books').onchange=e=>{
    if(![school,campus,month,$('bookFilter')].includes(e.target))return;
    if(e.target===school)campus.value='';
    filter=e.target.id==='bookFilter'?e.target.value:'';
    page=0;run(()=>load());
  };
  await run(async()=>{
    const {schools}=await api('schools',{});
    school.replaceChildren(...schools.map(x=>new Option(x.name,x.id)));
    if(!schools.length)throw Error('No accessible institutions.');
    school.parentElement.hidden=schools.length<2;
    if(schools.some(x=>x.id===shell.getActiveProfile()?.tenantId))school.value=shell.getActiveProfile().tenantId;
    await load();
  });
})();

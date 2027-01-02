(async function(){
  'use strict';
  const shell=window.GGShell;
  const page=document.body.dataset.page,manage=page==='manage_library';
  const title=manage?'Manage Library':'Library';
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(v)/100);
  const btn=(action,label,primary=false)=>`<button type="button" class="pill${primary?' primary':''}" data-lib="${action}">${label}</button>`;
  const input=(key,label,v='',attrs='required maxlength="120"')=>`<label>${label}<input name="${key}" value="${esc(v)}" ${attrs}></label>`;
  const opts=items=>items.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  const values=names=>opts(names.map(name=>({id:name,name})));
  shell.mountPage({title,activeNav:page,contentHtml:`
    <section class="schedule registry" id="libRoot">
      <article class="dash-card">
        <div class="line"><h2>${title}</h2><div class="line" id="libTools"></div></div>
        <form id="libFilters">
          <div class="fields">
            <label hidden>Institution<select id="libSchool"></select></label>
            <label hidden>Campus<select id="libCampus"></select></label>
            <label>View<select id="libTab"><option>Catalog</option></select></label>
            <label hidden>Resource format<select id="libFormat"><option>All</option><option>PDF</option><option>Link</option></select></label>
            <label>Search<input id="libSearch" type="search" maxlength="100" placeholder="Title, author or ISBN"></label>
          </div>
          <div class="line"><button class="pill">Load</button><span id="libCount"></span>
            ${btn('prev','Prev')}${btn('next','Next')}</div>
        </form>
        <small id="libRules"></small><div class="status" id="libStatus" role="status"></div>
      </article>
      <article class="dash-card records" id="libItems"></article>
      <dialog id="enrollDialog" aria-labelledby="libTitle"><form id="libForm">
        <h3 id="libTitle"></h3><div id="libFields"></div>
        <div id="libError" role="alert" class="status error"></div>
        <div class="line">${btn('close','Close')}<button class="pill primary" id="libSubmit"></button></div>
      </form></dialog>
    </section>`});
  const school=$('libSchool'),campus=$('libCampus'),tab=$('libTab'),search=$('libSearch');
  const list=$('libItems'),dialog=$('enrollDialog'),form=$('libForm'),tools=$('libTools'),status=$('libStatus');
  let data,number=1,q='',busy=false,pending=false,commit,people=[],studentsOnly=false;
  async function api(action,extra={}) {
    const res=await fetch(shell.api('/library/'+action),{method:'POST',headers:{
      Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'
    },body:JSON.stringify({manage,institutionId:school.value||undefined,campusId:campus.value||undefined,
      studentId:manage?undefined:shell.getActiveWard()?.studentId||undefined,...extra})});
    if(res.status===403||res.status===401)shell.denySavedView?.();
    const out=await res.json();
    if (!out.ok) throw new Error(out.error||'Library request failed.');
    return out;
  }
  async function run(fn) {
    if (busy) return;
    busy=true;
    const controls=[$('libFilters'),list,form,tools];
    controls.forEach(n=>n.inert=true);
    status.textContent=$('libError').textContent='';
    try {await fn();}
    catch(e){(dialog.open?$('libError'):status).textContent=e.message;}
    finally {
      busy=false;
      controls.forEach(n=>n.inert=false);
      if (pending) {pending=false;await run(options);}
    }
  }
  function modal(label,html,fn) {
    $('libTitle').textContent=label;
    $('libFields').innerHTML=html;
    $('libSubmit').textContent=label;
    commit=fn;
    $('libSubmit').hidden=!fn;
    if(!dialog.open)dialog.showModal();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    if(commit)run(()=>commit(Object.fromEntries(new FormData(form))));
  };
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  dialog.onclose=()=>{$('libFields').replaceChildren();people=[];studentsOnly=false;commit=null;};
  async function save(action,values) {
    await api(action,values);
    dialog.close();
    await load();
    status.textContent=({issue:'Book issued.',return:'Book returned. Check Fines for any late charge.',reserve:'Reservation added.',
      cancel:'Reservation cancelled.',renew:'Loan renewed.'})[action]||'Saved.';
    status.scrollIntoView({block:'nearest'});
  }
  const loanActions=renew=>(renew?btn('renew','Renew'):'')+(manage?btn('return','Return',true):'');
  if(manage&&window.GGFlows)window.GGFlows.editLoan=(form,r)=>{
    form.innerHTML=r.op==='issue'?btn('issue','Issue',true):loanActions(r.canRenew);
    return button=>r.op==='issue'?{op:r.op,book:r.book,barcode:r.barcode,kind:r.kind,borrower:r.borrower}:
      {op:button.dataset.lib,id:r.id,due:r.due};
  };
  function controls(x) {
    const progress=data.access.progress?btn('progress','Log reading'):'';
    if (tab.value==='Catalog') return (manage?btn('title','Edit')+btn('copy','Add copy')+btn('resource','Digital edition')+btn('recommend','Recommend'):'')+
      (data.access.reserve?btn('reserve','Reserve'):'')+progress;
    if (['Digital','Reading','Recommended'].includes(tab.value)) return (x.format?btn('open',x.format==='PDF'?'Download PDF':'Open link',true):'')+
      progress+(manage&&tab.value==='Digital'?btn('resource','Replace')+btn('hide','Withdraw')+btn('recommend','Recommend'):'');
    if (tab.value==='Copies') return x.status==='Issued'?'':btn('status','Condition')+
      (x.status==='Active'?btn('issue','Issue',true):'');
    if (tab.value==='Waiting') return (data.access.reserve?btn('cancel','Cancel'):'')+(manage&&Number(x.position)===1?btn('fulfill','Issue',true):'');
    if (x.state==='Issued') return loanActions(data.access.reserve&&x.canRenew);
    if (!manage) return '';
    return Number(x.fine)>0&&!x.settlement?btn('settle','Settle fine'):'';
  }
  function render(x,i) {
    let info,badge;
    if (tab.value==='Reports') return `<section class="record"><div class="identity"><strong>${esc(x.title)}</strong>
      <small>${esc(x.author)} / ${x.copies} copies / ${x.issued} issues / ${x.outstanding} out / ${x.overdue} overdue / ${x.waiting} waiting</small>
      <small>${x.opens} digital opens / ${x.readers} readers / ${x.completed} completed</small></div>
      <strong>Unpaid fines: ${money(x.fines)}</strong></section>`;
    if (['Digital','Reading','Recommended'].includes(tab.value)) {
      info=[x.author,x.reader,x.admission,x.format,manage&&x.audience,x.recommendation];
      badge=x.percentage==null?'Not started':x.percentage===100?'Completed':x.percentage+'% read';
    } else if (tab.value==='Catalog') {
      info=[x.author,x.isbn,x.waiting+' waiting'];
      badge=x.available+' of '+x.total+' on shelf';
    } else if (tab.value==='Copies') {
      info=[x.barcode,x.shelf];badge=x.status;
    } else {
      info=[x.name,x.code,x.barcode,x.due?'Due '+x.due:x.body,x.returned&&'Returned '+x.returned];
      if(x.state==='Issued')info.push('Renewed '+x.renewals+' time(s)');
      badge=x.position?'Queue #'+x.position:x.overdue?'Overdue | Estimate '+money(x.estimate):Number(x.fine)>0?money(x.fine)+' / '+(x.settlement||'Unpaid'):x.state;
    }
    return `<section class="record" data-index="${i}"><div class="identity"><strong>${esc(x.title)}</strong>
      <small>${info.filter(Boolean).map(esc).join(' / ')}</small></div><strong class="badge">${esc(badge)}</strong>
      <div class="line">${x.loanSummary?'':controls(x)}</div></section>`;
  }
  async function load() {
    list.replaceChildren();tools.replaceChildren();$('libCount').textContent=$('libRules').textContent='';
    if (!campus.value) throw new Error('No accessible campus.');
    const view=tab.value;
    $('libFormat').parentElement.hidden=view!=='Digital';
    data=await api('list',{q,page:number,tab:view,format:$('libFormat').value});
    if (pending) return;
    tab.innerHTML=values(['Catalog','Digital',...(data.access.reading?['Reading','Recommended']:[]),
      ...(manage?['Copies','Reports']:[]),...(data.access.loans?['Issued','Waiting','Overdue','Returned','Fines']:[])]);
    tab.value=view;
    if(manage&&['Issued','Overdue'].includes(view))window.GGFlows?.capture('manage_library',school.value,campus.value,
      view+' loans',data.items.filter(x=>x.state==='Issued').map(x=>({op:'return',id:x.id,due:x.due,
        canRenew:!!x.canRenew,label:x.title+' / '+x.barcode+' / Due '+x.due})));
    const p=data.rules;
    $('libRules').textContent=[p.days+' days per loan',p.limit+' books maximum',p.renewals+' renewals',
      money(p.rate)+' per late day after '+p.grace+' grace days'].join(' | ');
    if (manage) tools.innerHTML=view==='Reports'?btn('csv','Export this page',true):btn('policy','Loan policy')+btn('title','Add title',true);
    if(manage)tools.insertAdjacentHTML('afterbegin',btn('scan','Scan copy',true)+btn('counts','Stock verification'));
    if (view==='Reports') $('libRules').textContent='Campus totals by title. Export includes the current page only.';
    if (view==='Digital') $('libRules').textContent=manage?'Use Digital edition on a catalogue title to publish a link or PDF.':'Resources available to you.';
    $('libCount').textContent='Page '+number+' | '+data.items.length+' shown';
    document.querySelector('[data-lib=prev]').disabled=number===1;
    document.querySelector('[data-lib=next]').disabled=!data.more;
    list.innerHTML=data.items.map(render).join('')||'No matching records.';
  }
  function fill(el,items,id) {
    el.innerHTML=opts(items);
    if (items.some(x=>x.id===id)) el.value=id;
    el.parentElement.hidden=items.length<2;
  }
  function reset() {number=1;search.value=q='';}
  async function options() {
    list.replaceChildren();tools.replaceChildren();fill(campus,[]);
    const out=await api('options');
    fill(campus,out.campuses,shell.getActiveProfile()?.campusId);
    reset();tab.value='Catalog';search.placeholder='Title, author or ISBN';
    await load();
  }
  const borrowerFields='<div class="fields"><label>Borrower search<input name="lookup" maxlength="100" placeholder="Name or code"></label>'+
    btn('find','Find')+'</div><label>Borrower<select required name="person"><option value="">Search first</option></select></label>';
  function download(blob,name) {
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  function exportRows(rows) {
    const headings=['Title','Author','Copies','Issues','On loan','Overdue','Waiting','Unpaid fines (paise)','Digital opens','Readers','Completed'];
    const lines=rows.map(r=>[r.title,r.author,r.copies,r.issued,r.outstanding,r.overdue,r.waiting,r.fines,r.opens,r.readers,r.completed]);
    const quote=value=>{
      const text=String(value);
      return '"'+(/^\s*[=+@-]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
    };
    const csv=[headings,...lines].map(row=>row.map(quote).join(',')).join('\r\n');
    download(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}),'library-page-'+number+'.csv');
  }
  async function edition(x) {
    const {sections}=await api('sections');
    modal('Publish edition','<p>'+esc(x.title)+' / Publishing replaces any existing digital edition.</p>'+
      '<label>Access<select name="audience">'+values(['Campus','Staff','Section'])+'</select></label>'+
      '<label hidden>Current section<select name="section" required><option value="">Choose section</option>'+
      opts(sections.map(t=>({id:t.id,name:t.course+' / '+t.label})))+'</select></label>'+
      '<label>Source<select name="source">'+values(['Link','PDF'])+'</select></label>'+
      input('url','HTTPS link','','required type="url" maxlength="2048"')+
      '<p id="linkNotice">Access rules control who can see this link, not who can visit the external site.</p>'+
      '<label hidden>PDF (up to 5 MiB)<input name="pdf" required type="file" accept="application/pdf"></label>',
      async v=>{
        const out={book:x.id,audience:v.audience,section:v.section};
        if (v.source==='Link') out.url=v.url;
        else {
          if (v.pdf.size>5242880) throw new Error('PDF must be at most 5 MiB.');
          out.pdf=await new Promise((resolve,reject)=>{
            const reader=new FileReader();
            reader.onerror=()=>reject(new Error('Could not read file.'));
            reader.onload=()=>resolve(reader.result.split(',')[1]);
            reader.readAsDataURL(v.pdf);
          });
        }
        return save('resource',out);
      });
    const f=form.elements;
    f.audience.value=x.audience||'Campus';
    if (x.section) f.section.value=x.section;
    function toggle(field,hide){field.disabled=field.parentElement.hidden=hide;}
    const sync=()=>{
      toggle(f.section,f.audience.value!=='Section');
      toggle(f.pdf,f.source.value!=='PDF');
      toggle(f.url,f.source.value!=='Link');
      $('linkNotice').hidden=f.url.disabled;
    };
    f.audience.onchange=f.source.onchange=sync;
    sync();
  }
  const scanCode=fn=>window.storeScan('Scan library copy',code=>run(()=>fn(code)),$('libRoot'));
  async function scanCopy(code){
    const {item}=await api('scan',{barcode:code});
    const issued=!!item.loan;
    const line=[item.title,item.barcode,item.shelf,item.status,item.due&&'Due '+item.due,
      item.overdue&&'Estimated fine: '+money(item.estimate),item.waiting&&'Reservation queue active'].filter(Boolean);
    modal('Copy lookup','<p>'+line.map(esc).join(' / ')+'</p><div class="line" id="scanActions"></div>');
    const actions=issued?(item.canRenew&&!item.waiting?['renew','return']:['return']):
      item.status==='Active'?['issue','status']:['status'];
    for(const action of actions){
      const b=document.createElement('button');
      b.type='button';b.className='pill';b.textContent=({issue:'Issue',status:'Condition',renew:'Renew',return:'Return'})[action];
      b.onclick=()=>run(()=>act(action,{...item,id:item.loan||item.id}));
      $('scanActions').append(b);
    }
  }
  const countButton=(id,label)=>'<button type="button" class="pill" id="'+id+'">'+label+'</button>';
  function paginate(page,more,show){
    $('countPrev').disabled=page===1;$('countNext').disabled=!more;
    $('countPrev').onclick=()=>run(()=>show(page-1));$('countNext').onclick=()=>run(()=>show(page+1));
  }
  const countPages=page=>'<div class="line">'+countButton('countPrev','Prev')+' Page '+page+' '+countButton('countNext','Next')+'</div>';
  async function counts(page=1){
    const out=await api('stockList',{page});
    modal('Stock verification','<p>Count copies against a campus snapshot. Books on loan are not expected on the shelf.</p>'+
      (page===1&&!out.items.some(x=>!x.closed)?countButton('beginCount','Start stock count'):'')+
      countPages(page)+out.items.map((x,i)=>'<div class="line">'+esc(new Date(x.started).toLocaleString())+
        countButton('count'+i,x.closed?'View report':'Continue count')+'</div>').join(''));
    if($('beginCount'))$('beginCount').onclick=()=>run(async()=>review((await api('stockStart')).id));
    out.items.forEach((x,i)=>$('count'+i).onclick=()=>run(()=>review(x.id)));
    paginate(page,out.more,counts);
  }
  async function review(id,page=1,filter='All',msg=''){
    const d=await api('stockReview',{id,page,filter}),t=d.totals;
    const summary=t.scanned+' / '+t.total+' scanned | '+t.issued+' on loan | '+t.missing+' unaccounted for | '+t.discrepancies+' to review';
    modal(d.session.closed?'Stock report':'Stock count','<p>'+esc(summary)+'</p>'+
      (d.session.closed?'':'<div class="fields">'+input('barcode','Scan or type barcode','','maxlength="64" required autocomplete="off"')+
        '<label>Observed condition<select name="observed">'+values(['Found','Damaged'])+'</select></label></div>'+
        '<div class="line"><button class="pill primary">Record</button>'+countButton('cameraCode','Camera')+countButton('finishCount','Finish count')+'</div>')+
      '<p role="status">'+esc(msg)+'</p><label>Show<select id="countFilter">'+values(['All','Missing','Review'])+'</select></label>'+
      countPages(page)+d.items.map(x=>'<div class="history"><strong>'+esc(x.title)+'</strong><p>'+
        esc([x.barcode,x.shelf,'Expected: '+x.expected,x.observed||'Not scanned'].join(' / '))+'</p></div>').join('')+
      countButton('backCounts','All counts'),d.session.closed?null:async v=>{
        const out=await api('stockScan',{id,...v});
        await review(id,page,filter,out.item.title+' recorded as '+v.observed+'. Expected: '+out.item.expected);
      });
    $('libSubmit').hidden=true;
    $('backCounts').onclick=()=>run(()=>counts());
    $('countFilter').value=filter;
    $('countFilter').onchange=e=>run(()=>review(id,1,e.target.value));
    paginate(page,d.more,n=>review(id,n,filter));
    if(!d.session.closed){
      setTimeout(()=>form.elements.barcode?.focus(),0);
      $('cameraCode').onclick=()=>scanCode(code=>commit({barcode:code,observed:form.elements.observed.value}));
      $('finishCount').onclick=()=>modal('Close stock count','<p>'+esc(summary)+'</p><p>This freezes the report. Copy conditions and loans are not changed.</p>',
        async()=>{await api('stockClose',{id,confirmed:true});await review(id,1,'Review');});
    }
  }
  let selectedCopy;
  async function act(op,x) {
    if(op==='scan')return scanCode(scanCopy);
    if(op==='counts')return counts();
    if(op==='fillCode')return scanCode(code=>{form.elements.barcode.value=code;});
    if (op==='close') return dialog.close();
    if (op==='prev'||op==='next') {number+=op==='prev'?-1:1;return load();}
    if (op==='csv') return exportRows((await api('report',{q,page:number})).items);
    if (op==='resource') return edition(x);
    if (op==='hide') return modal('Withdraw edition','<p>Stop access to '+esc(x.title)+'? Reading records will remain.</p>',()=>save(op,{book:x.id}));
    if (op==='open') {
      const out=await api('open',{book:x.id});
      if (pending) return;
      if (out.pdf) {
        const bytes=Uint8Array.from(atob(out.pdf),c=>c.charCodeAt(0));
        return download(new Blob([bytes],{type:'application/pdf'}),'library.pdf');
      }
      const url=new URL(out.url);
      if (url.protocol!=='https:') throw new Error('Invalid resource link.');
      return modal('Continue to site','<p>'+esc(x.title)+'</p><p>External site: '+esc(url.hostname)+'</p>',()=>{
        window.open(url.href,'_blank','noopener,noreferrer');
        dialog.close();
      });
    }
    if (op==='progress') {
      const {current}=await api('current',{book:x.id});
      if (pending) return;
      return modal('Save progress','<p>'+esc(x.title)+'</p>'+input('percentage','Percentage read',current.percentage??0,
        'required type="number" min="0" max="100" step="1"'),v=>save(op,{book:x.id,revision:current.revision,percentage:Number(v.percentage)}));
    }
    if (op==='recommend') {
      studentsOnly=true;
      modal('Recommend title','<p>'+esc(x.title)+'</p>'+borrowerFields.replaceAll('Borrower','Student')+
        input('reason','Note for student and parent','','required maxlength="240"'),
        v=>save(op,{book:x.id,student:people[v.person].id,reason:v.reason}));
      form.elements.lookup.oninput=()=>form.elements.person.replaceChildren();
      return;
    }
    if (op==='find') {
      people=(await api('borrowers',{q:form.elements.lookup.value,studentsOnly})).items;
      if(!studentsOnly && selectedCopy?.barcode && selectedCopy?.book)window.GGFlows?.capture('library_issue',school.value,campus.value,
        selectedCopy.title+' / '+selectedCopy.barcode,people.map(p=>({op:'issue',book:selectedCopy.book,barcode:selectedCopy.barcode,kind:p.kind,
          borrower:p.id,label:p.name+' / '+p.kind+' / '+p.code})));
      form.elements.person.innerHTML='<option value="">'+(people.length?'Choose borrower':'No matches')+'</option>'+
        opts(people.map((p,i)=>({id:i,name:[p.kind,p.name,p.code].join(' / ')})));
      return;
    }
    if (op==='policy') {
      const labels={days:'Days per loan',limit:'Maximum loans',renewals:'Renewals',grace:'Grace days',rate:'Fine per day (paise)'};
      return modal('Save loan policy','<p>Applies to new loans only.</p><div class="fields">'+Object.keys(labels).map(k=>
        input(k,labels[k],data.rules[k],'type="number" required min="0"')).join('')+'</div>',
        v=>save(op,Object.fromEntries(Object.entries(v).map(([k,n])=>[k,Number(n)]))));
    }
    if (op==='title') return modal(x?'Save title':'Add title',input('title','Title',x?.title)+input('author','Author',x?.author)+
      input('isbn','ISBN (optional)',x?.isbn,'maxlength="30"'),v=>save(op,{...v,id:x?.id}));
    const heading='<p>'+[x.title,x.barcode,x.name,x.code,x.due].filter(Boolean).map(esc).join(' / ')+'</p>';
    const barcode=input('barcode','Copy barcode','','required maxlength="64"')+btn('fillCode','Scan barcode');
    if (op==='copy') return modal('Add copy',heading+barcode+input('shelf','Shelf'),v=>save(op,{...v,book:x.id}));
    if (op==='status') return modal('Update condition',heading+'<label>Condition<select required name="status"><option value="">Choose</option>'+
      values(['Active','Damaged','Lost'])+'</select></label>',v=>save(op,{...v,id:x.id}));
    if (op==='settle') return modal('Settle fine',heading+'<p>'+money(x.fine)+'</p><label>Decision<select required name="settlement">'+
      '<option value="">Choose</option>'+values(['Paid','Waived'])+'</select></label>'+input('note','Payment reference or waiver reason','','required minlength="3" maxlength="120"')+
      '<p>Record a completed payment or authorised waiver. No money is transferred.</p>',v=>save(op,{...v,id:x.id}));
    if (op==='fulfill') return modal('Issue reserved book',heading+barcode,v=>save('issue',{...v,book:x.book,borrower:x.borrower,kind:x.kind}));
    if (op==='issue'||op==='reserve') {
      selectedCopy=op==='issue'?x:null;
      modal(op==='issue'?'Issue book':'Reserve book',heading+(manage?borrowerFields:''),v=>{
        const person=people[v.person];
        return save(op,{book:x.book||x.id,barcode:x.barcode,borrower:person?.id,kind:person?.kind});
      });
      if (manage) form.elements.lookup.oninput=()=>form.elements.person.replaceChildren();
      return;
    }
    modal({cancel:'Cancel reservation',renew:'Renew loan',return:'Return book'}[op],heading+
      (op==='return'?'<p>Estimated fine: '+money(x.estimate)+'</p>':''),()=>save(op,{id:x.id,due:x.due}));
  }
  $('libRoot').onclick=e=>{
    const b=e.target.closest('[data-lib]');
    if (b) run(()=>act(b.dataset.lib,data?.items[b.closest('[data-index]')?.dataset.index]));
  };
  school.onchange=()=>run(options);
  $('libFormat').onchange=()=>{number=1;run(load);};
  campus.onchange=()=>{reset();run(load);};
  tab.onchange=()=>{
    reset();
    search.placeholder=tab.value==='Catalog'?'Title, author or ISBN':tab.value==='Copies'?'Title or barcode':
      ['Digital','Reports','Reading','Recommended'].includes(tab.value)?'Title or author':'Title, borrower or barcode';
    run(load);
  };
  $('libFilters').onsubmit=e=>{e.preventDefault();q=search.value;number=1;run(load);};
  await shell.boot();
  if(shell.savedScreen?.()){
    const submit=$('libFilters').onsubmit;
    shell.bindFamily($('libTools'),'Catalogue and renewals',saved=>{
    status.textContent=saved.title+' · '+new Date(saved.syncedAt).toLocaleString();
    tab.replaceChildren(new Option('Issued','Issued'));
    tab.disabled=true;
    for(const b of $('libFilters').querySelectorAll('button'))b.hidden=true;
    $('libFilters').onsubmit=e=>e.preventDefault();
    search.placeholder='Book title';
    search.oninput=()=>{
      if(!shell.savedScreen().valid())return list.replaceChildren();
      const rows=saved.rows.filter(x=>String(x.title).toLowerCase().includes(search.value.trim().toLowerCase()));
      list.innerHTML=rows.map((x,i)=>render({...x,loanSummary:true,state:''},i)).join('')||'No matching records.';
      $('libCount').textContent=rows.length+' shown';
    };
    search.oninput();
    },()=>{
      search.oninput=null;tab.disabled=false;
      for(const b of $('libFilters').querySelectorAll('button'))b.hidden=false;
      $('libFilters').onsubmit=submit;
      tab.replaceChildren(new Option('Catalog','Catalog'));
      return start();
    });
    return;
  }
  async function start(){
  window.addEventListener('gg:ward-changed',()=>{
    if (manage) return;
    dialog.close();list.replaceChildren();
    if (busy) pending=true;else run(options);
  });
  await run(async()=>{
    fill(school,(await api('schools')).schools,shell.getActiveProfile()?.tenantId);
    if (!school.value) throw new Error('No accessible institution.');
    await options();
  });
  }
  await start();
})();

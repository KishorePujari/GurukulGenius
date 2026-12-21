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
    dialog.showModal();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    run(()=>commit(Object.fromEntries(new FormData(form))));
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
  function controls(x) {
    const progress=data.access.progress?btn('progress','Log reading'):'';
    if (tab.value==='Catalog') return (manage?btn('title','Edit')+btn('copy','Add copy')+btn('resource','Digital edition')+btn('recommend','Recommend'):'')+
      (data.access.reserve?btn('reserve','Reserve'):'')+progress;
    if (['Digital','Reading','Recommended'].includes(tab.value)) return (x.format?btn('open',x.format==='PDF'?'Download PDF':'Open link',true):'')+
      progress+(manage&&tab.value==='Digital'?btn('resource','Replace')+btn('hide','Withdraw')+btn('recommend','Recommend'):'');
    if (tab.value==='Copies') return x.status==='Issued'?'':btn('status','Condition')+
      (x.status==='Active'?btn('issue','Issue',true):'');
    if (tab.value==='Waiting') return (data.access.reserve?btn('cancel','Cancel'):'')+(manage?btn('fulfill','Issue',true):'');
    if (!manage) return '';
    if (x.state==='Issued') return (!x.overdue?btn('renew','Renew'):'')+btn('return','Return',true);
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
      info=[x.name,x.code,x.barcode,x.due&&'Due '+x.due,x.returned&&'Returned '+x.returned];
      badge=x.overdue?'Overdue':Number(x.fine)>0?money(x.fine)+' / '+(x.settlement||'Unpaid'):x.state;
    }
    return `<section class="record" data-index="${i}"><div class="identity"><strong>${esc(x.title)}</strong>
      <small>${info.filter(Boolean).map(esc).join(' / ')}</small></div><strong class="badge">${esc(badge)}</strong>
      <div class="line">${controls(x)}</div></section>`;
  }
  async function load() {
    list.replaceChildren();tools.replaceChildren();$('libCount').textContent=$('libRules').textContent='';
    if (!campus.value) throw new Error('No accessible campus.');
    const view=tab.value;
    data=await api('list',{q,page:number,tab:view});
    if (pending) return;
    tab.innerHTML=values(['Catalog','Digital',...(data.access.reading?['Reading','Recommended']:[]),
      ...(manage?['Copies','Reports']:[]),...(data.access.loans?['Issued','Waiting','Overdue','Returned','Fines']:[])]);
    tab.value=view;
    const p=data.rules;
    $('libRules').textContent=[p.days+' days per loan',p.limit+' books maximum',p.renewals+' renewals',
      money(p.rate)+' per late day after '+p.grace+' grace days'].join(' | ');
    if (manage) tools.innerHTML=view==='Reports'?btn('csv','Export this page',true):btn('policy','Loan policy')+btn('title','Add title',true);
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
  async function act(op,x) {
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
    const barcode=input('barcode','Copy barcode','','required maxlength="64"');
    if (op==='copy') return modal('Add copy',heading+barcode+input('shelf','Shelf'),v=>save(op,{...v,book:x.id}));
    if (op==='status') return modal('Update condition',heading+'<label>Condition<select required name="status"><option value="">Choose</option>'+
      values(['Active','Damaged','Lost'])+'</select></label>',v=>save(op,{...v,id:x.id}));
    if (op==='settle') return modal('Settle fine',heading+'<p>'+money(x.fine)+'</p><label>Decision<select required name="settlement">'+
      '<option value="">Choose</option>'+values(['Paid','Waived'])+'</select></label>'+input('note','Payment reference or waiver reason','','required minlength="3" maxlength="120"')+
      '<p>Record a completed payment or authorised waiver. No money is transferred.</p>',v=>save(op,{...v,id:x.id}));
    if (op==='fulfill') return modal('Issue reserved book',heading+barcode,v=>save('issue',{...v,book:x.book,borrower:x.borrower,kind:x.kind}));
    if (op==='issue'||op==='reserve') {
      modal(op==='issue'?'Issue book':'Reserve book',heading+(manage?borrowerFields:''),v=>{
        const person=people[v.person];
        return save(op,{book:x.book||x.id,barcode:x.barcode,borrower:person?.id,kind:person?.kind});
      });
      if (manage) form.elements.lookup.oninput=()=>form.elements.person.replaceChildren();
      return;
    }
    modal({cancel:'Cancel reservation',renew:'Renew loan',return:'Return book'}[op],heading,()=>save(op,{id:x.id,due:x.due}));
  }
  $('libRoot').onclick=e=>{
    const b=e.target.closest('[data-lib]');
    if (b) run(()=>act(b.dataset.lib,data?.items[b.closest('[data-index]')?.dataset.index]));
  };
  school.onchange=()=>run(options);
  campus.onchange=()=>{reset();run(load);};
  tab.onchange=()=>{
    reset();
    search.placeholder=tab.value==='Catalog'?'Title, author or ISBN':tab.value==='Copies'?'Title or barcode':
      ['Digital','Reports','Reading','Recommended'].includes(tab.value)?'Title or author':'Title, borrower or barcode';
    run(load);
  };
  $('libFilters').onsubmit=e=>{e.preventDefault();q=search.value;number=1;run(load);};
  await shell.boot();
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
})();

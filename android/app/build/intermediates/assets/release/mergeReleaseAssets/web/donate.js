(async function(){
  'use strict';
  const $=id=>document.getElementById(id),form=document.querySelector('form');
  const query=new URLSearchParams(location.search);
  const institutionId=query.get('school'),code=query.get('code');
  let key=location.hash.slice(1),busy=false,info;
  const money=n=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR'});
  const message=value=>$('message').textContent=value;
  const amount=()=>Math.round(Number($('amount').value)*100);
  async function api(action,extra={}){
    const res=await fetch('/v1/public-giving/'+action,{method:'POST',credentials:'omit',redirect:'error',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({institutionId,...extra})});
    if(['pdf','certificate'].includes(action)&&res.ok)return res.blob();
    const result=await res.json();
    if(!res.ok||!result.ok)throw Error(result.error||'Unavailable');
    return result;
  }
  async function run(work){
    if(busy)return;
    busy=true;message('Please wait...');
    document.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{await work();}
    catch(err){message(err.message);}
    finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false);}
  }
  const mode=m=>{
    $('mode').hidden=false;
    $('mode').textContent=m==='live'?'Live payment':'Test mode / No funds collected';
  };
  function summary(){
    $('agree').checked=false;
    const n=Number($('cycles').value),amt=amount();
    $('summary').textContent=n===1?'I agree to give '+money(amt)+' once.':
      'I authorize '+money(amt)+' each month for '+n+' months ('+money(amt*n)+' total), even after campaign intake closes. I can stop future payments using my private link.';
  }
  function privateView(){
    form.hidden=true;$('manage').hidden=false;
    $('story').hidden=true;
  }
  function display(r){
    privateView();mode(r.mode);message('');
    $('details').textContent=money(r.amount)+(r.cycles===1?' once':' monthly for '+r.cycles+' months')+' / '+r.state;
    $('pay').hidden=!r.url;
    if(r.url)$('pay').href=r.url;
    $('cancel').hidden=r.cycles===1||!['created','active','authenticated','pending','halted','paused'].includes(r.state);
    $('confirm').hidden=true;
    $('receipts').replaceChildren();
    $('impact').hidden=!r.receipts.length;
    $('report').replaceChildren();
    for(const row of r.receipts){
      const b=document.createElement('button');
      b.textContent='PDF receipt '+row.number+' / '+row.day;
      b.onclick=()=>run(async()=>{
        const blob=await api('pdf',{key,pledge:row.pledge});
        const a=document.createElement('a');
        a.href=URL.createObjectURL(blob);a.download=row.number+'.pdf';a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),60000);message('');
      });
      $('receipts').append(b);
    }
  }
  $('refresh').onclick=()=>run(async()=>display(await api('status',{key})));
  $('impact').onclick=()=>run(async()=>{
    const {report:r}=await api('impact',{key});
    const section=$('report');
    section.replaceChildren();
    function line(text){
      const p=document.createElement('p');p.textContent=text;section.append(p);
    }
    line(r.title+' / '+(r.restriction||'All campaign purposes'));
    line('Received: '+money(r.received)+' · Utilized: '+money(r.used));
    line('Reserved: '+money(r.reserved)+' · Available: '+money(r.available));
    for(const x of r.categories)line(x.category+': '+money(x.paid));
    if(Number(r.concessions))line('Fee concessions: '+money(r.concessions));
    for(const x of r.updates)line(x.day+' / '+x.outcome+' · '+x.beneficiaries+' beneficiaries');
    for(const cert of r.certificates){
      const b=document.createElement('button');
      b.textContent='Utilization certificate '+cert.number+' / PDF';
      b.onclick=()=>run(async()=>{
        const blob=await api('certificate',{key,certificate:cert.id});
        const a=document.createElement('a');
        a.href=URL.createObjectURL(blob);a.download=cert.number+'.pdf';a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),60000);message('');
      });
      section.append(b);
    }
    message('');
  });
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(location.href);message('Private link copied.');}
    catch{message('Copy the link from your address bar.');}
  };
  $('cancel').onclick=()=>$('confirm').hidden=false;
  $('keep').onclick=()=>$('confirm').hidden=true;
  $('stop').onclick=()=>run(async()=>display(await api('cancel',{key})));
  $('amount').oninput=$('cycles').onchange=summary;
  form.onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const data={code,amount:amount(),mode:info.mode,cycles:Number($('cycles').value),consent:$('agree').checked};
      if(info.kind==='Sponsorship')Object.assign(data,{organization:$('company').value.trim(),terms:$('terms').value.trim()});
      key=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
      history.replaceState(null,'',location.pathname+'?school='+encodeURIComponent(institutionId)+'#'+key);
      privateView();
      display(await api('start',{...data,key}));
    });
  };
  await run(async()=>{
    if(key){privateView();return display(await api('status',{key}));}
    info=await api('campaign',{code});
    for(const id of ['kind','title','purpose'])$(id).textContent=info[id];
    $('school').textContent=info.school+' / '+info.campus;
    if(info.restriction)$('kind').textContent+=' / Restricted to '+info.restriction;
    $('progress').max=Number(info.goal);$('progress').value=Number(info.received);
    $('totals').textContent=money(info.received)+' raised toward '+money(info.goal);
    $('until').textContent='Open through '+info.deadline;
    $('frequency').hidden=!info.monthly;
    if(info.kind==='Sponsorship'){
      $('heading').textContent='Corporate sponsorship';
      $('business').hidden=false;$('company').required=$('terms').required=true;
    }
    mode(info.mode);summary();message('');$('story').hidden=form.hidden=false;
  });
})();

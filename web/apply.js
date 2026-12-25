(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const scope=Object.fromEntries(['institutionId','campusId','portal'].map(k=>[k,params.get(k)]));
  const date=v=>new Date(v).toLocaleString();
  const money=v=>'INR '+(v/100).toFixed(2);
  const documents={birth:'Birth proof',guardian:'Guardian proof',school:'Previous school records'};
  let key=location.hash.slice(1),amount,busy=false;
  let registration;
  async function api(action,fields={}){
    const response=await fetch('/v1/public-admissions/'+action,{method:'POST',credentials:'omit',redirect:'error',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({...scope,key,...fields})});
    const result=await response.json();
    if(!result.ok)throw Error(result.error||'Unable to load application.');
    return result;
  }
  async function run(task){
    if(busy)return;
    busy=true;
    $('message').textContent='';
    document.querySelector('main').inert=true;
    try{await task();}
    catch(e){
      $('message').textContent=e.message;
      $('message').scrollIntoView({block:'center'});
    }finally{busy=false;document.querySelector('main').inert=false;}
  }
  function line(node,text,tag='p'){
    const el=document.createElement(tag);el.textContent=text;node.append(el);
  }
  async function load(){
    const d=await api(location.hash?'status':'info');
    $('school').textContent=d.school;
    $('context').textContent=d.campus+' | '+d.section;
    registration?.destroy();registration=null;
    if(d.revision&&(!location.hash||d.status==='Enquiry')){
      registration=GGRegistration($(location.hash?'resume':'apply'),$(location.hash?'resumeFields':'applicationFields'),d.revision,d.fields);
    }
    if(!location.hash){
      amount=d.amount;
      scope.boardId=d.boardId;
      $('fee').textContent=amount?'Application fee: '+money(amount)+'. Pay online after submitting.':'No application fee.';
      $('apply').hidden=false;
      return;
    }
    $('apply').hidden=true;
    $('tracking').hidden=false;
    $('link').value=location.href;
    const summary=$('summary'),letter=$('letter');
    summary.replaceChildren();letter.replaceChildren();
    line(summary,d.status,'h2');
    $('resume').hidden=d.status!=='Enquiry';
    line(summary,'Reference: '+d.id);
    if(d.amount)line(summary,'Application fee: '+money(d.amount)+(d.paid?' received '+date(d.paid):' not received'));
    $('pay').hidden=!d.amount||!!d.paid||d.status!=='Applied';
    if(d.assessment){
      const a=d.assessment;
      line(summary,a.kind==='Exempt'?'Entrance assessment waived':a.kind+' | '+date(a.at)+' | '+a.venue+
        (a.marks==null?'':' | Score: '+a.marks+'/'+a.maximum));
    }
    if(d.invoiced)line(summary,'Your enrollment invoice is available through school fees.');
    const select=$('upload').elements.kind;
    select.replaceChildren();
    for(const [kind,title] of Object.entries(documents)){
      if(d.documents&&!d.documents.includes(kind))continue;
      const check=d.checks?.[kind];
      const note=d.requiredDocuments?(d.requiredDocuments.includes(kind)?' (required)':' (optional)'):'';
      line(summary,title+note+': '+(check||(d.files.includes(kind)?'Uploaded':'Not uploaded')));
      if(check!=='Verified'&&check!=='Not required')select.add(new Option(title,kind));
    }
    $('upload').hidden=!select.options.length||!['Applied','Scheduled','Qualified','Waiting','Reserved'].includes(d.status);
    letter.hidden=$('print').hidden=!d.offer;
    $('accept').hidden=true;
    if(d.offer){
      const o=d.offer;
      line(letter,'Offer of admission','h2');
      line(letter,'Issued '+date(o.issued)+' | '+d.id);
      line(letter,d.school+' offers '+o.name+' a place at '+d.campus+' for '+d.section+'.');
      line(letter,'Accept by '+date(o.expires)+'. Enrollment is subject to final school approval.');
      if(o.accepted)line(letter,'Accepted '+date(o.accepted));
      else if(Date.parse(o.expires)<=Date.now())line(letter,'Expired. Contact the school.');
      else $('accept').hidden=false;
    }
  }
  $('apply').onsubmit=e=>{e.preventDefault();submit('apply');};
  $('resume').onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      await api('resume',{gender:'PREFER_NOT_TO_SAY',previous:'',...Object.fromEntries(new FormData($('resume'))),registration:registration?.collect(),declared:true});
      $('resume').reset();await load();
    });
  };
  $('save').onclick=()=>{
    for(const el of $('apply').elements){
      if((['first','last','parent','mobile','relation'].includes(el.name)||el.type==='checkbox')&&!el.reportValidity())return;
    }
    submit('save');
  };
  function submit(op){
    run(async()=>{
      if(!key)key=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
      const fields=new FormData($('apply'));
      if(op==='save')for(const name of ['dob','gender','previous'])fields.delete(name);
      try{await api(op,{last:'',gender:'PREFER_NOT_TO_SAY',previous:'',...Object.fromEntries(fields),
        registration:op==='apply'?registration?.collect():undefined,declared:true,amount});}
      catch(e){
        // Recover a submitted application if its response was lost.
        try{await api('status');}catch{throw e;}
      }
      history.replaceState(null,'','#'+key);
      $('apply').reset();$('apply').hidden=true;
      $('tracking').hidden=false;$('link').value=location.href;
      await load();window.scrollTo(0,0);
    });
  };
  $('copy').onclick=()=>{
    $('link').select();
    run(async()=>{
      if(!navigator.clipboard)throw Error('Copy the selected link to keep it safe.');
      await navigator.clipboard.writeText(location.href);
      $('copy').textContent='Link copied';
    });
  };
  $('refresh').onclick=()=>run(load);
  $('print').onclick=()=>window.print();
  $('accept').onclick=()=>run(async()=>{await api('accept');await load();});
  $('pay').onclick=()=>run(async()=>{
    const result=await api('pay');
    if(result.url){
      const anchor=document.createElement('a');
      anchor.href=result.url;anchor.target='_blank';anchor.rel='noopener noreferrer';
      anchor.textContent='Open secure checkout, then return here and refresh status';
      $('summary').append(anchor);anchor.focus();
    }else{await load();$('message').textContent=result.message;}
  });
  $('upload').onsubmit=e=>{
    e.preventDefault();
    run(async()=>{
      const fields=$('upload').elements,file=fields.photo.files[0];
      if(!['image/jpeg','image/png'].includes(file.type)||file.size>10000000)throw Error('Choose a JPEG or PNG under 10 MB.');
      const bitmap=await createImageBitmap(file);
      const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement('canvas');
      canvas.width=bitmap.width*scale;canvas.height=bitmap.height*scale;
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      bitmap.close();
      const image=canvas.toDataURL('image/jpeg',.75).split(',')[1];
      if(image.length>500000)throw Error('Choose a smaller photo.');
      await api('upload',{kind:fields.kind.value,image});
      fields.photo.value='';await load();
    });
  };
  window.addEventListener('hashchange',()=>location.reload());
  run(load);
})();

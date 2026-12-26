window.GGYearSetup={
  modal:()=>window.GGShell.templates.adminModal({
        id:'setupModal',titleId:'setupTitle',title:'Set up academic year',
        bodyHtml:
          '<p>Copy classes, sections and capacities. Subjects stay linked to their courses.</p>'+
          '<div class="admin-form-grid" id="setupFields">'+
          '<label id="setupLocation">Campus<select id="setupCampus"></select></label>'+
          '<label>Copy from<select id="setupSource"></select></label>'+
          '<label>Set up<select id="setupTarget"></select></label>'+
          '<label>Copy teachers<select id="setupTeachers"><option value="yes">Yes, for the full year</option><option value="no">No</option></select></label>'+
          '<label id="setupBilling">Copy fee plans<select id="setupFees"><option value="no">No</option><option value="yes">Yes, including instalments</option></select></label></div>'+
          '<p id="setupMessage" role="status" class="msg"></p><div id="setupReview"></div>',
        saveBtnId:'setupNext',closeBtnId:'setupClose'
      }),
  bind(selectedInstitutionId,setStatus){
  const el=id=>document.getElementById('setup'+id);
  let generation=0,setupSchool,setupOptions,reviewId;
  async function requestSetup(action,body){
    const response=await fetch(window.GGShell.api('/academics/year-setup/'+action),{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+window.GGShell.getSessionToken()},
      body:JSON.stringify(body)
    });
    const out=await response.json();
    if(!response.ok||!out.ok)throw Error(out.error||'Year setup unavailable.');
    return out;
  }
  function resetReview(){
    reviewId=null;
    el('Review').replaceChildren();
    el('Next').textContent='Preview setup';
    el('Next').disabled=!el('Target').value;
    el('Message').textContent=el('Target').value?
      'Setup runs once per campus and year. It does not switch years, promote students or issue invoices.':
      'Add or activate a later academic year first.';
  }
  function fillSetup(key,items){
    el(key).replaceChildren(...items.map(x=>new Option(x.name,x.id)));
  }
  function chooseTarget(){
    const from=setupOptions.years.find(y=>y.id===el('Source').value);
    fillSetup('Target',setupOptions.years.filter(y=>from&&y.start>from.end).sort((a,b)=>a.start.localeCompare(b.start)));
    resetReview();
  }
  el('Open').onclick=()=>{
    setupSchool=selectedInstitutionId();
    fillSetup('Campus',setupOptions.campuses);
    el('Location').classList.toggle('hidden',setupOptions.campuses.length===1);
    fillSetup('Source',setupOptions.years);
    el('Teachers').value='yes';
    el('Fees').value='no';
    el('Billing').classList.toggle('hidden',!setupOptions.fees);
    chooseTarget();
    el('Modal').classList.remove('hidden');
    el('Source').focus();
  };
  el('Fields').onchange=e=>e.target===el('Source')?chooseTarget():resetReview();
  el('Close').onclick=()=>{el('Modal').classList.add('hidden');el('Open').focus();};
  el('Next').onclick=async()=>{
    if(setupSchool!==selectedInstitutionId())return el('Close').click();
    const body={institutionId:setupSchool,campusId:el('Campus').value,source:el('Source').value,
      target:el('Target').value,teachers:el('Teachers').value==='yes',fees:el('Fees').value==='yes'};
    const controls=[...el('Fields').querySelectorAll('select'),el('Next'),el('Close')];
    controls.forEach(x=>x.disabled=true);
    el('Message').textContent=reviewId?'Setting up year...':'Preparing preview...';
    try{
      if(reviewId){
        await requestSetup('confirm',{...body,id:reviewId,confirmed:true});
        el('Modal').classList.add('hidden');
        setStatus('Setup complete for '+el('Campus').selectedOptions[0].text+' / '+el('Target').selectedOptions[0].text+'. Current year unchanged.');
        el('Open').focus();
        return;
      }
      const {id,summary:r}=await requestSetup('preview',body);
      reviewId=id;
      el('Next').textContent='Confirm setup';
      el('Message').textContent=r.from+' to '+r.to+': '+r.classes.length+' classes, '+r.sections+' sections, '+r.staff+' staff. Review before confirming.';
      const add=text=>{
        const p=document.createElement('p');
        p.textContent=text;
        el('Review').append(p);
      };
      r.classes.forEach(x=>add(x.name+' / '+(x.sections.join(', ')||'No sections')+' / '+(x.subjects.join(', ')||'No mapped subjects')));
      if(body.fees)add('Fee plans and instalments: '+r.plans.length+'. Store kits and special collections excluded.');
      r.plans.forEach(x=>add(x.name+' / Due '+x.due));
      el('Message').scrollIntoView({block:'nearest'});
    }catch(e){
      resetReview();
      el('Message').textContent=e.message;
    }finally{controls.forEach(x=>x.disabled=false);}
  };
  return ()=>{
    const institutionId=selectedInstitutionId(),version=++generation;
    el('Open').classList.add('hidden');
    if(!institutionId)return;
    requestSetup('options',{institutionId}).then(options=>{
      const campus=new URLSearchParams(location.search).get('campusId');
      if(campus)options.campuses=options.campuses.filter(c=>c.id===campus);
      if(version!==generation||selectedInstitutionId()!==institutionId||!options.campuses.length)return;
      setupOptions=options;
      el('Open').classList.remove('hidden');
    }).catch(()=>{});
  };
  }
};

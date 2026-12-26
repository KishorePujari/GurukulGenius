// Recurring employee hours and retained year restrictions have separate scopes.
window.GGTeacherHours=async function(institutionId,campusId,teacher,onSave){
  const shell=window.GGShell;
  const host=document.createElement('div');
  host.className='schedule';
  host.innerHTML=`<dialog class="hours-editor" aria-labelledby="hoursTitle">
    <form><div class="line"><h2 id="hoursTitle">Teaching hours</h2><button type="button" class="pill">Close</button></div>
    <label>Campus<select required></select></label>
    <p role="status"></p><div hidden>
    <p>Recurring hours apply across academic years. Leave and year-specific restrictions still apply.</p>
    <div class="windows"></div>
    <div class="line"><button class="pill" type="button" data-add>Add hours</button>
    <button class="pill" type="button" data-add="08:00">Morning</button>
    <button class="pill" type="button" data-add="13:00">Afternoon</button></div>
    <div class="year-limits"></div>
    <details><summary>Workload, travel and preferences</summary><div class="fields">
    <label>Daily maximum<input name="daily" type="number" min="1" max="20"></label>
    <label>Weekly maximum<input name="weekly" type="number" min="1" max="140"></label>
    <label>Back-to-back maximum<input name="consecutive" type="number" min="1" max="20"></label>
    <label>Travel minutes<input name="travel" type="number" min="0" max="240"></label>
    <label>Preferred start<input type="time" name="first"></label><label>Preferred end<input type="time" name="last"></label>
    </div></details><p>Changes affect future scheduling. Review existing lessons before publishing.</p>
    <button class="pill primary">Save teacher hours</button></div></form></dialog>`;
  document.body.append(host);
  const dialog=host.firstChild,form=dialog.querySelector('form'),site=form.querySelector('select');
  const status=form.querySelector('p'),body=status.nextElementSibling,list=form.querySelector('.windows');
  const fields=form.elements;
  let current,years=[];
  dialog.onclose=()=>host.remove();
  form.querySelector('button').onclick=()=>dialog.close();
  dialog.showModal();
  const request=async(action,params)=>{
    const r=await fetch(shell.api('/timetable/'+action),{method:'POST',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+shell.getSessionToken()},
      body:JSON.stringify({institutionId,manage:true,...params})});
    const out=await r.json();
    if(!r.ok||!out.ok)throw Error(out.error||'Unable to load teacher hours.');
    return out;
  };
  const add=(window={},container=list,year)=>{
    const row=document.createElement('fieldset');
    row.innerHTML='<legend>Teaching window</legend><div class="line"></div><div class="fields">'+
      '<label>Start<input type="time" required></label><label>End<input type="time" required></label>'+
      '<label>From (optional)<input type="date"></label><label>Through (optional)<input type="date"></label>'+
      '<button type="button" class="pill">Remove</button></div>';
    row.querySelectorAll('.fields input').forEach((field,i)=>field.value=window[['start','end','from','to'][i]]||'');
    if(year)for(const field of row.querySelectorAll('[type=date]')){
      field.min=year.start;field.max=year.end;field.required=true;
      field.parentNode.firstChild.textContent=field.parentNode.firstChild.textContent.replace(' (optional)','');
    }
    ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].forEach((day,i)=>{
      const label=document.createElement('label');
      label.className='tick';
      label.innerHTML='<input type="checkbox">'+day;
      label.firstChild.checked=!!window.days?.includes(i);
      row.querySelector('.line').append(label);
    });
    row.querySelector('button').onclick=()=>{row.remove();site.disabled=true;};
    container.append(row);
  };
  const readWindows=container=>[...container.children].map(row=>{
    const days=[...row.querySelectorAll('[type=checkbox]')].flatMap((c,i)=>c.checked?[i]:[]);
    const [start,end,from,to]=[...row.querySelectorAll('.fields input')].map(f=>f.value||undefined);
    return {days,start,end,from,to};
  });
  form.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{
    site.disabled=true;
    const start=b.dataset.add;
    add(start?{start,end:start==='08:00'?'12:00':'17:00'}:{});
  });
  form.oninput=e=>{if(e.target!==site)site.disabled=true;};
  async function load(){
    site.disabled=body.hidden=true;
    status.textContent='Loading hours...';
    try{
      const result=await request('teacherHours',{teacher,campusId:site.value});
      current=result.teacher;
      const p=current.policy||{windows:[]};
      form.querySelector('h2').textContent=current.name+' | Teaching hours';
      status.textContent=current.visiting?'Visiting teacher: add explicit hours.':'No windows means all campus working hours.';
      list.replaceChildren();
      p.windows.forEach(w=>add(w));
      const limits=form.querySelector('.year-limits');
      limits.replaceChildren();
      years=(result.restrictions||[]).map(year=>{
        const group=document.createElement('details');
        group.innerHTML='<summary></summary><p>These hours further restrict this year’s draft. Remove all to use employee hours alone. Publish the timetable separately.</p><div></div><button type="button" class="pill">Add time range</button>';
        group.firstChild.textContent=year.name+' | Additional restrictions';
        const container=group.querySelector('div');
        year.windows.forEach(w=>add(w,container,year));
        group.querySelector('button').onclick=()=>{
          site.disabled=true;
          add({from:year.start,to:year.end},container,year);
        };
        limits.append(group);
        return {year,container,initial:JSON.stringify(readWindows(container))};
      });
      for(const k of ['daily','weekly','consecutive','travel'])fields[k].value=p[k]??'';
      fields.first.value=p.preferred?.start||'';
      fields.last.value=p.preferred?.end||'';
      body.hidden=false;
    }catch(e){status.textContent=e.message;}
    finally{site.disabled=false;}
  }
  site.onchange=load;
  form.onsubmit=async e=>{
    e.preventDefault();
    if(body.hidden||!current)return;
    const policy={windows:readWindows(list)};
    const restrictions=years.flatMap(({year,container,initial})=>{
      const windows=readWindows(container);
      return JSON.stringify(windows)===initial?[]:[{yearId:year.yearId,version:year.version,windows}];
    });
    for(const k of ['daily','weekly','consecutive','travel'])if(fields[k].value)policy[k]=Number(fields[k].value);
    if(fields.first.value||fields.last.value)policy.preferred={start:fields.first.value,end:fields.last.value};
    form.inert=true;
    try{
      if([...policy.windows,...restrictions.flatMap(r=>r.windows)].some(w=>!w.days.length||w.start>=w.end||w.from>w.to))throw Error('Select teaching days and check the dates and times.');
      if(policy.preferred&&(!fields.first.value||fields.first.value>=fields.last.value))throw Error('Check both preferred times.');
      await request('teacherHours',{teacher,campusId:site.value,change:{version:current.version,policy,restrictions}});
      dialog.close();
      onSave?.();
    }catch(e){status.textContent=e.message;status.scrollIntoView({block:'nearest'});}
    finally{form.inert=false;}
  };
  try{
    const {campuses}=await request('options',{});
    site.replaceChildren(...campuses.map(c=>new Option(c.name,c.id)));
    if(campusId)site.value=campusId;
    if(!site.value){status.textContent='Select an assigned campus.';return;}
    await load();
  }catch(e){status.textContent=e.message;}
};

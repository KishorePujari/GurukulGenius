(async function(){
  'use strict';
  const shell=window.GGShell,$=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  const amount=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0});
  const money=v=>amount.format(Number(v)/100);
  const pct=v=>v==null?'No results':v.toFixed(1)+'%';
  shell.mountPage({activeNav:'executive',title:'Executive Dashboard',contentHtml:`
    <section id="bi">
      <article class="dash-card">
        <h2>Executive Dashboard</h2>
        <div class="bi-tools">
          <label hidden>Institution<select id="biSchool"></select></label>
          <label hidden>Academic year<select id="biYear"></select></label>
          <label hidden>Campus<select id="biCampus"></select></label>
          <button class="pill" id="biReload">Refresh</button>
        </div>
        <p id="biState" role="status"></p>
        <details id="biSchedule" hidden>
          <summary>My scheduled reports and alerts</summary>
          <p>For all campuses you can access in this institution's current academic year, regardless of the filters above. Delivered to your inbox and registered devices, subject to notification preferences.</p>
          <form class="bi-tools" id="biPlan">
            <label>Executive digest<select id="biCadence"><option value="off">Off</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
            <label>Weekday<select id="biWeekday"></select></label>
            <label>Delivery hour (IST)<select id="biHour"></select></label>
            <label>Hourly KPI checks<select id="biAlerts"><option value="off">Off</option><option value="on">Breaches and early warnings</option></select></label>
            <button class="pill" type="submit">Save schedule</button>
          </form>
          <p><small>Alerts cover new breaches and risks within 10% of nonzero targets. Admissions warn when behind a straight-line annual pace. Unchanged risks do not repeat between digests.</small></p>
          <p id="biScheduleState" role="status"></p>
        </details>
      </article>
      <div id="biReport"></div>
    </section>`});
  await shell.boot();
  const school=$('biSchool'),year=$('biYear'),campus=$('biCampus'),out=$('biReport'),status=$('biState');
  function choices(el,items,id,all=false){
    el.innerHTML=(all?'<option value="">All accessible campuses</option>':'')+
      items.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');
    if(items.some(x=>x.id===id))el.value=id;
    el.parentElement.hidden=items.length<=1;
  }
  async function api(op,body={}){
    const response=await fetch(shell.api('/executive/'+op),{method:'POST',cache:'no-store',
      headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data=await response.json();
    if(!response.ok||!data.ok)throw Error('Report unavailable');
    return data;
  }
  const card=(label,value,detail)=>`<article class="dash-card"><h3>${label}</h3><strong>${value}</strong>${detail}</article>`;
  const focus=r=>`<button class="pill" data-campus="${esc(r.id)}">${esc(r.name)}</button>`;
  const metrics=[
    ['students','Enrollments',r=>r.enrollment?.students],
    ['admissions','Admissions',r=>r.enrollment?.admissions],
    ['passRate','Pass rate',r=>r.exams?.passRate],
    ['paid','Fees paid',r=>r.fees?.invoices?Number(r.fees.paid):null],
    ['overdue','Overdue fees',r=>r.fees?.invoices?Number(r.fees.overdue):null],
    ['net','Operating result',r=>r.books?.posted?Number(r.books.net):null]
  ];
  const monetary=k=>['net','overdue','paid'].includes(k);
  const format=(k,v)=>v==null?'Unavailable':monetary(k)?money(v):k==='passRate'?pct(v):String(v);
  const table=(headers,rows)=>`<div class="bi-scroll" tabindex="0"><table>
    <thead><tr>${headers.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead>
    <tbody>${rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
  function download(rows,prefix='management'){
    const cell=v=>{
      const s=String(v??'');
      return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
    };
    const url=URL.createObjectURL(new Blob(['\uFEFF',rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;
    link.download=prefix+'-'+year.value+'.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function advanced(d){
    const byCampus=new Map(d.rows.map(r=>[r.id,r]));
    const signals=d.analysis?.insights||[];
    const exportInsights=d.analysis?[[],['Campus','Priority','Insight','Evidence','Action'],
      ...signals.map(i=>[byCampus.get(i.campus)?.name,i.priority,i.title,i.reason,i.action]),
      ...d.analysis.gaps.map(g=>[g])]:[];
    const signal=i=>{
      const campusRow=byCampus.get(i.campus);
      return `<section class="bi-signal" data-level="${esc(i.priority)}">
        <header><b>${esc(i.priority)}</b>${d.rows.length>1&&campusRow?focus(campusRow):esc(campusRow?.name)}</header>
        <h4>${esc(i.title)}</h4><p>${esc(i.reason)}</p><p><b>Next step:</b> ${esc(i.action)}</p>
      </section>`;
    };
    const intelligence=d.analysis?`<article class="dash-card"><h3>Executive intelligence</h3>
      ${signals.length?'<div class="bi-grid">'+signals.slice(0,4).map(signal).join('')+'</div>':'<p>No supported signals for this selection.</p>'}
      ${signals.length>4?`<details class="bi-more"><summary>Show ${signals.length-4} more insights</summary>
        <div class="bi-grid">${signals.slice(4).map(signal).join('')}</div></details>`:''}
      ${d.analysis.gaps.map(g=>'<p><small>'+esc(g)+'</small></p>').join('')}
      <details class="bi-more"><summary>How these estimates work</summary>
        <p>Campus forecasts use the median slope of historical observations. Error measures past misses, not a guaranteed range.
        The enrollment model uses up to seven completed years. The operating model skips the current partial month.
        Unusual activity compares the latest complete month with the preceding median and typical variation.
        Seasonality, transfers and delayed postings can affect these estimates. Verify them before acting.</p>
      </details></article>`:'';
    const goals=new Map((d.targets||[]).map(t=>[t.campusId+t.metric,t.goal]));
    const lines=[],history=[],progress=[],campuses=[];
    const headers=['Metric',year.selectedOptions[0].text,d.previous?.year.name||'No prior year','Change'];
    for(const [key,label,read] of metrics){
      const now=read(d.total),before=d.previous?read(d.previous.total):null;
      if(now!=null||before!=null){
        const delta=now==null||before==null?null:now-before;
        const diff=delta==null?'Unavailable':(delta>0?'+':'')+(key==='passRate'?delta.toFixed(1)+' pp':format(key,delta));
        history.push([label,format(key,now),format(key,before),diff]);
        if(now!=null)lines.push(label+': '+format(key,now)+(delta==null?'':' ('+diff+' vs '+d.previous.year.name+')'));
      }
      for(const r of d.rows){
        const goal=goals.get(r.id+key),actual=read(r);
        if(actual!=null)campuses.push([r.name,label,format(key,actual)]);
        if(goal==null)continue;
        const met=key==='overdue'?actual<=goal:actual>=goal;
        progress.push([r.name,label,format(key,actual),(key==='overdue'?'Max ':'Min ')+format(key,goal),
          actual==null?'Awaiting data':met?'Met':'Off target']);
      }
    }
    if(progress.length)lines.unshift(progress.filter(r=>r[4]==='Off target').length+' off target, '+
      progress.filter(r=>r[4]==='Met').length+' met, '+progress.filter(r=>r[4]==='Awaiting data').length+' awaiting data');
    const f=d.forecast;
    const prediction=f?'Estimate for '+f.month+': '+[f.admissions!=null?'admissions '+f.admissions:'',
      f.net!=null?'operating result '+money(f.net):''].filter(Boolean).join(', ')+
      '. Average of '+f.from+' to '+f.to+' including zero months. Does not adjust for seasonality.':
      'No forecast. Requires three complete months with activity and a full next month within this academic year.';
    const note='Year totals as recorded, not matched periods. An open year may be incomplete. Pass-rate change is in percentage points (pp).';
    const goalHeaders=['Campus','KPI','Actual','Target','Status'];
    const r=d.rows[0];
    const editable=metrics.filter(([k])=>({admissions:r.enrollment,passRate:r.exams,overdue:r.fees,net:r.books})[k]);
    const html=`<article class="dash-card"><h3>Executive summary</h3>
      <p>${esc(lines.join(' / ')||'No aggregate figures available.')}</p>
      <p>Three-month baseline: ${esc(prediction)}</p>
      <div class="bi-tools"><button class="pill" id="biCsv">Download CSV</button>
        <button class="pill" id="biPrint">Print / Save PDF</button></div></article>`;
    const detail=`<article class="dash-card"><h3>Academic year comparison</h3>
      ${history.length?table(headers,history):'No comparable metrics.'}<small>${note}</small></article>
      <article class="dash-card"><h3>Campus targets</h3>
      ${progress.length?table(goalHeaders,progress):'<p>No targets set for visible metrics.</p>'}
      ${!d.canManage?'':d.rows.length>1?'<small>Select a campus to configure its targets.</small>':editable.length?`
      <form class="bi-tools" id="biEdit"><label>KPI<select id="biMetric">${editable.map(([k,label])=>'<option value="'+k+'">'+label+'</option>').join('')}</select></label>
      <label><span id="biUnit"></span><input id="biGoal" type="number" required></label>
      <button class="pill" type="submit">Save target</button><button type="button" class="pill" id="biClear">Clear target</button></form>
      <p role="status" id="biFeedback"></p>`:''}</article>`;
    function bind(){
      $('biCsv').onclick=()=>download([[status.textContent],...lines.map(l=>[l]),[prediction],[note],headers,...history,
        ...exportInsights,[],goalHeaders,...progress,[],['Campus','Metric','Actual'],...campuses,[],['Month','Admissions','Income','Expense'],
        ...d.trend.map(t=>[t.month,t.admissions,t.income==null?'':money(t.income),t.expense==null?'':money(t.expense)]),
        ...Array.from(out.querySelectorAll('li'),li=>[li.textContent])]);
      $('biPrint').onclick=()=>window.print();
      if(!$('biEdit'))return;
      const metric=$('biMetric'),input=$('biGoal');
      metric.onchange=()=>{
        const k=metric.value,v=goals.get(r.id+k);
        input.value=v==null?'':v/(monetary(k)?100:1);
        input.min=k==='net'?'':'0';
        input.max=k==='passRate'?'100':'';
        input.step=monetary(k)?'0.01':'1';
        $('biUnit').textContent=(k==='overdue'?'Maximum':'Minimum')+(monetary(k)?' (INR)':k==='passRate'?' (%)':'');
        $('biClear').disabled=v==null;
      };
      metric.onchange();
      const save=async goal=>{
        const k=metric.value;
        const next=await load(false,{institutionId:school.value,yearId:d.yearId,campusId:r.id,metric:k,goal});
        if(next&&$('biEdit')){
          $('biMetric').value=k;
          $('biMetric').onchange();
          $('biFeedback').textContent=goal===null?'Target cleared.':'Target saved.';
          $('biMetric').focus();
        }
      };
      $('biEdit').onsubmit=e=>{e.preventDefault();save(Math.round(input.valueAsNumber*(monetary(metric.value)?100:1)));};
      $('biClear').onclick=()=>save(null);
    }
    return {html,detail,bind,goals,intelligence};
  }
  function render(d){
    const analysis=advanced(d);
    const {enrollment:n,exams:x,fees:f,books:b}=d.total;
    const cards=[];
    if(n)cards.push(card('Campus enrollments',n.students,n.admissions+' new admissions'));
    if(x)cards.push(card('Exam pass rate',pct(x.passRate),x.assessed?x.passed+' of '+x.assessed+' published results passed. Mean score: '+pct(x.average):'Awaiting published results'));
    if(f)cards.push(card('Outstanding fees',f.invoices?money(f.balance):'No invoices',money(f.overdue)+' overdue / '+money(f.paid)+' paid'));
    if(b)cards.push(card('Operating result',b.posted?money(b.net):'No entries','Income '+money(b.income)+' / expenses '+money(b.expense)+
      (Number(b.central)?' (includes '+money(b.central)+' central costs)':'')));
    const alerts=[];
    for(const r of d.rows){
      const actions=[];
      if(Number(r.fees?.overdue)>0)actions.push('Follow up on '+money(r.fees.overdue)+' in overdue fees.');
      const threshold=analysis.goals.get(r.id+'passRate')??80;
      if(r.exams?.passRate!=null&&r.exams.passRate<threshold)actions.push('Review subject results with teachers. Pass rate '+pct(r.exams.passRate)+' is below '+threshold+'%.');
      if(Number(r.books?.net)<0)actions.push('Review costs against income. Operating deficit: '+money(-Number(r.books.net))+'.');
      if(actions.length)alerts.push('<li>'+(d.rows.length>1?focus(r):esc(r.name))+': '+actions.join(' ')+'</li>');
    }
    if(Number(b?.net)<0&&Number(b.central)>0)alerts.push('<li>Review central costs alongside the institution deficit.</li>');
    const peak=Math.max(1,...d.trend.map(t=>t.admissions||0));
    const bars=n&&d.trend.length?`<article class="dash-card"><h3>New admissions by month</h3>
      <div class="bi-bars">${d.trend.map(t=>`<div><b>${t.admissions}</b>
        <meter min="0" max="${peak}" value="${t.admissions}" aria-label="${esc(t.month)} admissions"></meter>
        <span>${new Date(t.month+'-01T00:00Z').toLocaleDateString('en-IN',{month:'short',year:'2-digit',timeZone:'UTC'})}</span></div>`).join('')}</div>
      </article>`:'';
    const columns=[
      ['Enrollments',r=>r.enrollment?.students],['Admissions',r=>r.enrollment?.admissions],
      ['Pass rate',r=>r.exams&&pct(r.exams.passRate)],['Mean score',r=>r.exams&&pct(r.exams.average)],
      ['Outstanding',r=>r.fees&&(r.fees.invoices?money(r.fees.balance):'No invoices')],
      ['Overdue',r=>r.fees&&money(r.fees.overdue)],['Operating result',r=>r.books&&(r.books.posted?money(r.books.net):'No entries')]
    ].filter(([,read])=>d.rows.some(r=>read(r)!=null));
    out.innerHTML=`<div class="bi-grid">${cards.join('')}</div>
      ${cards.length<4?'<small>Unavailable totals are omitted. Each total requires source access across the entire selection.</small>':''}
      ${alerts.length?'<article class="dash-card"><h3>Recommended follow-up</h3><ul>'+alerts.join('')+'</ul></article>':''}
      ${d.planning?.length?'<div id="biPlanner"></div>':''}
      ${analysis.intelligence}${analysis.html}${analysis.detail}${bars}
      ${d.rows.length>1&&columns.length?`<article class="dash-card"><h3>Compare campuses</h3>
        <div class="bi-scroll" tabindex="0"><table><thead><tr><th>Campus</th>${columns.map(([label])=>'<th>'+label+'</th>').join('')}</tr></thead>
        <tbody>${d.rows.map(r=>`<tr><th scope="row">${focus(r)}</th>${columns.map(([,read])=>'<td>'+(read(r)??'Unavailable')+'</td>').join('')}</tr>`).join('')}</tbody></table></div></article>`:''}
      <small>Enrollments count each student once per active campus in the academic year. Admissions use admission dates through the current month. Financial figures use the academic year, not the fiscal year.</small>`;
    analysis.bind();
    if(d.planning?.length)window.mountStrategicPlanning($('biPlanner'),d,
      {id:school.value,school:school.selectedOptions[0].text,year:year.selectedOptions[0].text},{api,esc,download,table});
  }
  const cadence=$('biCadence'),hour=$('biHour'),weekday=$('biWeekday'),alerts=$('biAlerts');
  ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].forEach((name,i)=>weekday.add(new Option(name,String(i))));
  for(let i=0;i<24;i++)hour.add(new Option(String(i).padStart(2,'0')+':00',String(i)));
  cadence.onchange=()=>{
    weekday.parentElement.hidden=cadence.value!=='weekly';
    hour.parentElement.hidden=cadence.value==='off';
  };
  $('biPlan').onsubmit=e=>{
    e.preventDefault();
    load(false,null,{cadence:cadence.value,hour:Number(hour.value),weekday:Number(weekday.value),alerts:alerts.value==='on'});
  };
  async function load(reset=false,target=null,plan=null){
    $('biSchedule').hidden=true;
    out.replaceChildren();
    status.textContent='Loading dashboard...';
    const controls=[school,year,campus,$('biReload')];
    controls.forEach(el=>el.disabled=true);
    try{
      if(!school.value){
        const {schools}=await api('schools');
        choices(school,schools,shell.getActiveProfile()?.tenantId);
      }
      if(reset){choices(campus,[]);choices(year,[]);}
      const campusId=campus.value||undefined;
      const d=target?await api('target',target):await api(plan?'schedule':'report',
        {institutionId:school.value,yearId:year.value||undefined,campusId,...plan});
      if(d.canSchedule){
        const s=d.schedule||{cadence:'off',hour:8,weekday:1,alerts:false};
        cadence.value=s.cadence;
        hour.value=s.hour;
        weekday.value=s.weekday;
        alerts.value=s.alerts?'on':'off';
        cadence.onchange();
        $('biSchedule').hidden=false;
        $('biScheduleState').textContent=[plan?'Schedule saved.':'',s.status,
          s.checked?'Last checked: '+new Date(s.checked).toLocaleString():'',
          s.lastDigest?'Last digest queued: '+s.lastDigest:''].filter(Boolean).join(' / ');
      }
      choices(year,d.years,d.yearId);
      choices(campus,d.campuses,campusId,true);
      render(d);
      const scope=campusId||d.rows.length===1?d.rows[0].name:d.whole?'Institution-wide':'Accessible campuses';
      status.textContent=[school.selectedOptions[0].text,scope,year.selectedOptions[0].text,
        'Snapshot '+new Date(d.at).toLocaleTimeString()+' (cached for 60s)'].join(' / ');
      return d;
    }catch{
      status.textContent=target||plan?'Could not confirm update. Refresh to verify.':'Dashboard unavailable. Check institution access and academic year setup, then refresh.';
    }finally{controls.forEach(el=>el.disabled=false);}
  }
  school.onchange=()=>load(true);
  year.onchange=campus.onchange=$('biReload').onclick=()=>load();
  out.onclick=e=>{
    const button=e.target.closest('[data-campus]');
    if(button){campus.value=button.dataset.campus;load().then(()=>campus.focus());}
  };
  await load();
})();

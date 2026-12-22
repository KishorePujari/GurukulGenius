window.mountStrategicPlanning=function(root,report,context,{api,esc,download,table}){
  const scopes=report.planning||[];
  if(!scopes.length)return;
  const rows=new Map(report.rows.map(r=>[r.id,r]));
  const campuses=scopes.map(s=>rows.get(s.id));
  const fields=[
    ['retention','Returning students (%)',90,0,100,'0.1'],
    ['intake','Year 1 intake demand',50],
    ['growth','Annual intake growth (%)',5,-100,100,'0.1'],
    ['teacherRatio','Students per teacher',25,1,10000],
    ['supportRatio','Students per support staff',75,1,10000],
    ['extraSeats','Additional seats',0],
    ['opening','Opening year',1,1,5]
  ];
  const costs=[
    ['receipts','Receipts per student'],['perStudent','Other cost per student'],
    ['teacherCost','Cost per teacher'],['supportCost','Cost per support employee'],
    ['fixed','Fixed costs excluding payroll',0,0,1e11],['construction','One-time expansion cost',0,0,1e11],
    ['additional','Annual cost of extra space',0,0,1e11]
  ];
  const format=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
  const input=([key,label,value='',min=0,max=1000000,step=1],prefix='')=>
    `<input type="number" required aria-label="${prefix} ${label}" name="${prefix+key}" min="${min}" max="${max}" step="${step}" value="${value}">`;
  const pair=(list)=>list.map(f=>`<span>${f[1]}</span>${input(f,'A')}${input(f,'B')}`).join('');
  const shared=[['horizon','Years ahead',3,1,5],['seats','Existing seats'],['teachers','Current teachers'],['support','Current support staff']];
  root.innerHTML=`<details class="dash-card bi-more"><summary><b>Strategic planning</b> / Compare two scenarios</summary>
    <form class="sp-form">
      <p>Starts after ${esc(context.year)}. Only enrollment comes from school records. Edit the example assumptions before deciding. Changes here do not update live records.</p>
      <div class="bi-tools"><label ${campuses.length===1?'hidden':''}>Planning campus<select name="site">
        ${campuses.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('')}</select></label>
        <strong class="sp-start"></strong></div>
      <div class="sp-shared">${shared.map(f=>'<label>'+f[1]+input(f)+'</label>').join('')}</div>
      <p>Each year, returning students and intake demand compete for seats. Hires stay on staff. Extra seats open at the start of the specified year.</p>
      <div class="sp-pair"><b>Assumptions</b><b>A / Base</b><b>B / Alternative</b>${pair(fields)}</div>
      <label class="sp-mode">Budget projection<select name="finance"><option value="off">Not included</option><option value="on">Include annual budget (INR)</option></select></label>
      <fieldset class="sp-costs" hidden disabled><legend>Annual amounts in whole rupees unless marked one-time</legend>
        <div class="sp-pair"><b>Budget</b><b>A</b><b>B</b>${pair(costs)}</div>
      </fieldset>
      <div class="bi-tools"><button type="submit" class="pill">Compare scenarios</button>
        <button type="button" class="pill sp-copy">Copy A to B</button></div>
    </form>
    <p role="status"></p><div class="sp-result"></div>
  </details>`;
  const form=root.querySelector('form'),controls=form.elements;
  const result=root.querySelector('.sp-result'),status=root.querySelector('[role=status]');
  const finance=root.querySelector('.sp-costs');
  const field=name=>controls.namedItem(name);
  const site=field('site'),mode=field('finance');
  const number=name=>field(name).valueAsNumber;
  let revision=0;
  function clear(){
    revision++;
    result.replaceChildren();
    status.textContent='';
  }
  function setup(){
    const selected=site.value;
    form.reset();
    site.value=selected;
    const r=campuses[site.selectedIndex];
    root.querySelector('.sp-start').textContent=r.name+' / '+r.enrollment.students+' enrolled';
    mode.parentElement.hidden=!scopes[site.selectedIndex].finance;
    finance.hidden=finance.disabled=true;
    field('seats').value=r.enrollment.students;
    field('BextraSeats').value=100;
    field('Bgrowth').value=10;
    clear();
  }
  site.onchange=setup;
  mode.onchange=()=>{finance.hidden=finance.disabled=mode.value!=='on';clear();};
  form.oninput=clear;
  root.querySelector('.sp-copy').onclick=()=>{
    for(const [k] of [...fields,...costs])field('B'+k).value=field('A'+k).value;
    clear();
  };
  const read=(list,prefix='')=>Object.fromEntries(list.map(([k])=>[k,number(prefix+k)]));
  form.onsubmit=async e=>{
    e.preventDefault();
    clear();
    const version=revision;
    const scenarios=['A','B'].map(prefix=>({...read(fields,prefix),...(!finance.disabled?{budget:read(costs,prefix)}:{})}));
    const args={institutionId:context.id,campusId:site.value,yearId:report.yearId,...read(shared),scenarios};
    if(scenarios.some(s=>s.opening>args.horizon||(!s.extraSeats&&(s.budget?.construction||s.budget?.additional)))){
      status.textContent='Choose an opening year within the horizon and add seats for any expansion costs.';
      return;
    }
    status.textContent='Comparing scenarios...';
    try{
      const {paths,baseline}=await api('simulate',args);
      if(version!==revision||!root.isConnected)return;
      const [a,b]=paths.map(p=>p.at(-1));
      const summary=['Year '+args.horizon+' / B compared with A',
        (b.students-a.students)+' change in enrollment', (b.unplaced-a.unplaced)+' change in unplaced demand',
        (b.teachers-a.teachers)+' change in teachers', (b.support-a.support)+' change in support staff'];
      if(a.budget)summary.push(format.format(b.budget.cash-a.budget.cash)+' change in cumulative cash');
      const headers=['Year','Plan','Demand','Seats','Enrolled','Unplaced','Teachers needed','Support needed','Teacher hires','Support hires','Teachers on staff','Support on staff'];
      if(a.budget)headers.push('Receipts','Payroll','Total operating costs','Operating result','Investment','Cumulative cash');
      const data=paths[0].flatMap((_,i)=>paths.map((path,index)=>{
        const r=path[i],m=r.budget;
        return [r.year,index?'B':'A',r.demand,r.capacity,r.students,r.unplaced,r.requiredTeachers,r.requiredSupport,
          r.teacherHires,r.supportHires,r.teachers,r.support,...(m?[m.receipts,m.payroll,m.costs,m.operating,m.investment,m.cash]:[])];
      }));
      const assumptions=[...fields,...(a.budget?costs:[])].map(([k,label])=>[label,...scenarios.map(s=>s[k]??s.budget[k])]);
      const scope=[context.school,rows.get(site.value).name,context.year,'Baseline enrollment',baseline];
      status.textContent='Comparison ready. '+baseline+' starting students.';
      result.innerHTML=`<h4>${esc(summary[0])}</h4><div class="sp-summary">${summary.slice(1).map(t=>'<span>'+esc(t)+'</span>').join('')}</div>
        ${table(headers,data.map(row=>row.map((v,i)=>i>=12?format.format(v):v)))}
        <p>Unplaced demand does not carry forward. ${a.budget?'Cash starts at zero and includes expansion investment. No debt, tax or inflation adjustments.':''}</p>
        <button class="pill" type="button">Export comparison CSV</button>`;
      result.querySelector('button').onclick=()=>download([scope,...shared.map(([k,label])=>[label,args[k]]),
        ['Assumptions (amounts in INR)','A','B'],...assumptions,[],headers,...data], 'planning');
    }catch{
      if(version===revision)status.textContent='Unable to compare. Check the assumptions and refresh to verify access.';
    }
  };
  setup();
};

(async function(){
  'use strict';
  const shell=window.GGShell;
  shell.mountPage({title:'Student Registration Settings',activeNav:'registration_templates',contentHtml:`
    <article class="dash-card registration-library">
      <h3>Recommended fields by state</h3>
      <p>Read-only guidance. These suggestions are not government mandates.</p>
      <a href="./registration_designer.html">Manage registration settings</a>
      <div id="templateControls" hidden>
        <div class="template-filters">
          <label>State or national guidance<select id="region"></select></label>
          <label>Collection stage<select id="stage"><option value="">All stages</option>
            <option>Application</option><option>Admission</option><option>Post-admission</option><option>Reporting</option></select></label>
          <label>Show<select id="subset"><option value="">All fields</option>
            <option value="stateSpecific">State additions and changes</option><option value="sensitive">Sensitive fields</option>
            <option>Required</option><option>Optional</option><option>Conditional</option><option>Hidden</option></select></label>
          <label>Search<input id="fieldSearch" type="search" placeholder="Field or group"></label>
        </div>
        <p><strong id="version"></strong> <span id="guidance"></span> <a id="reference" target="_blank" rel="noopener noreferrer">Official reference</a></p>
        <p>Conditional fields apply only in relevant cases. Reporting fields are not admission prerequisites.</p>
      </div>
      <p id="templateStatus" role="status">Loading templates...</p>
      <div id="catalogue"></div>
    </article>`});
  const el=id=>document.getElementById(id);
  const groups={identity:'Student identity',governmentIds:'Government identifiers',contact:'Address and contact',
    academic:'Academic details',social:'Social information',parents:'Parents and guardians',consent:'Consent',
    health:'Health',transport:'Transport',hostel:'Hostel'};
  function node(tag,text){
    const item=document.createElement(tag);
    item.textContent=text;
    return item;
  }
  await shell.boot();
  try{
    const response=await shell.platformFetch(shell.api('/students/field-policy/software'),{
      headers:{Authorization:'Bearer '+shell.getSessionToken()}
    });
    if(!response.ok){
      el('templateStatus').textContent=({
        401:'Your session expired. Sign in again to view templates.',
        403:'The current profile does not have access to registration templates.',
        404:'The registration catalogue is not installed on this server. Contact your administrator.'
      })[response.status]||'The school server could not load templates. Please retry.';
      return;
    }
    const {templates}=await response.json();
    if(!Array.isArray(templates)||!templates.length){
      el('templateStatus').textContent='The server needs an update before it can provide registration templates.';
      return;
    }
    for(const t of templates)el('region').add(new Option(t.title,t.code));
    function render(){
      const t=templates.find(item=>item.code===el('region').value);
      const subset=el('subset').value,stage=el('stage').value,search=el('fieldSearch').value.trim().toLowerCase();
      el('version').textContent=t.title+' · Version '+t.version;
      el('guidance').textContent=t.guidance;
      el('reference').href=t.sourceUrl;
      const rows=new Map();
      let count=0;
      for(const field of t.fields){
        const category=field.fieldKey.split('.')[0],group=groups[category]||category;
        if(stage&&field.stage!==stage)continue;
        if(subset&&field.recommendation!==subset&&field[subset]!==true)continue;
        if(!(group+' '+field.label+' '+field.fieldKey).toLowerCase().includes(search))continue;
        if(!rows.has(group))rows.set(group,[]);
        const row=node('li','');
        const name=node('strong',field.label);
        if(field.sensitive)name.append(node('small','Sensitive'));
        if(field.stateSpecific)name.append(node('small',t.title));
        row.append(name,node('span',field.inputType),node('span',field.stage),node('span',field.recommendation));
        rows.get(group).push(row);
        count++;
      }
      el('catalogue').replaceChildren();
      for(const [group,items] of rows){
        const list=node('ul','');
        list.append(...items);
        el('catalogue').append(node('h4',group+' ('+items.length+')'),list);
      }
      el('templateStatus').textContent=count?count+' of '+t.fields.length+' fields':'No fields match these filters.';
    }
    el('templateControls').hidden=false;
    el('templateControls').oninput=render;
    el('region').onchange=()=>{
      if(el('region').value==='IN'&&el('subset').value==='stateSpecific')el('subset').value='';
      render();
    };
    render();
  }catch{
    el('templateStatus').textContent='Unable to load registration templates. Check your connection and refresh.';
  }
})();

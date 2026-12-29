(async function(){"use strict";const c=window.GGShell;c.mountPage({title:"Server Routing",activeNav:"server_routing",contentHtml:`
    <article class="dash-card routing">
      <div class="dash-card-head"><h3>Institution Routing</h3><button class="pill" id="reloadRoutes">Refresh</button></div>
      <p id="routeStatus" role="status" class="msg">Loading assignments...</p>
      <form id="assignment" hidden>
        <label>Institution<select id="school" required></select></label>
        <label>Destination<select id="destination" required></select></label>
        <button class="pill">Review change</button>
      </form>
      <section id="reviewRoute" hidden>
        <p id="summary"></p>
        <button class="pill" id="confirmRoute">Confirm assignment</button>
        <button class="pill" id="cancelRoute">Cancel</button>
      </section>
    </article>
    <article class="dash-card routing">
      <h3>Server Registry</h3>
      <p>LOCAL runs on the central server. Approve remote destinations in deployment settings first.</p>
      <form id="editServer" hidden>
        <label>Server<select id="serverCode" required></select></label>
        <label>Region<input id="serverRegion" required maxlength="80"></label>
        <label>Availability<select id="enabled"><option>Enabled</option><option>Disabled</option></select></label>
        <button class="pill">Save server</button>
      </form>
      <p id="serverList"></p>
    </article>`});const e=n=>document.getElementById(n),r=e("school"),l=e("destination"),s=e("serverCode"),u=e("reviewRoute"),v=e("routeStatus");let o,g;const h=()=>o.schools.find(n=>n.id===r.value);function p(){u.hidden=!0,l.value=h()?.code||"",v.textContent=h()?"Current server: "+h().code:"No active institutions."}function f(){const n=o.servers.find(i=>i.code===s.value);e("serverRegion").value=n?.region||"",e("enabled").selectedIndex=n?.enabled===!1?1:0}async function b(n,i){const a=await window.GGShell.platformFetch(c.api("/routing/"+n),{method:i?"PUT":"GET",body:JSON.stringify(i),headers:{Authorization:"Bearer "+c.getSessionToken(),"Content-Type":"application/json"}}),d=await a.json();if(!a.ok||!d.ok)throw new Error(d.error||"Routing request failed");return d}async function m(n,i){u.hidden=e("reloadRoutes").disabled=!0,e("assignment").hidden=e("editServer").hidden=!0;try{i&&await b(n,i);const a=r.value||new URLSearchParams(location.search).get("institutionId"),d=s.value;o=await b("registry"),r.replaceChildren(...o.schools.map(t=>new Option(t.name+" ("+t.school+")",t.id))),a&&(r.value=a),l.replaceChildren(...o.servers.filter(t=>t.enabled&&o.approved.includes(t.code)).map(t=>new Option(t.code+" / "+t.region,t.code))),s.replaceChildren(...o.approved.filter(t=>t!=="LOCAL").map(t=>new Option(t,t))),o.approved.includes(d)&&(s.value=d),e("serverList").textContent=o.servers.map(t=>t.code+" / "+t.region+(o.approved.includes(t.code)?t.enabled?"":" (disabled)":" (not configured)")).join(" | "),f(),p(),e("assignment").hidden=!r.value,e("editServer").hidden=!s.value,i&&(v.textContent="Saved. "+v.textContent)}catch(a){v.textContent=a.message}finally{e("reloadRoutes").disabled=!1}}r.onchange=p,l.onchange=()=>{u.hidden=!0},s.onchange=f,e("reloadRoutes").onclick=()=>m(),e("editServer").onsubmit=n=>{n.preventDefault(),m("servers",{code:s.value,region:e("serverRegion").value.trim(),enabled:!e("enabled").selectedIndex})},e("assignment").onsubmit=n=>{n.preventDefault();const i=h();if(i.code===l.value)return p();g={institutionId:i.id,code:l.value,version:i.version},e("summary").textContent=r.selectedOptions[0].text+": "+i.code+" to "+l.value+". New requests will use this server immediately. No data will be moved.",u.hidden=!1,e("confirmRoute").focus()},e("confirmRoute").onclick=()=>m("assignments",g),e("cancelRoute").onclick=p,await c.boot(),await m()})();

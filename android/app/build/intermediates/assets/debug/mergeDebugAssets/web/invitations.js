(async function(){"use strict";const u=window.GGShell;u.mountPage({title:"User Invitations",activeNav:"invitations",contentHtml:`
    <article class="dash-card setup invites">
      <h3>User Invitations</h3>
      <p>Invite staff and families from active school records. Links expire after 48 hours.</p>
      <fieldset id="controls">
        <div class="fields">
          <label hidden>Institution<select id="school"></select></label>
          <label hidden>Campus<select id="campus"></select></label>
          <label>Find a contact<input id="search" type="search" placeholder="Name or role" maxlength="100"></label>
          <label>Invitation status<select id="inviteStatus">
            <option value="">All statuses</option><option>Not invited</option><option>Pending</option>
            <option>Activated</option><option>Linked</option><option>Expired</option><option>Revoked</option>
          </select></label>
        </div>
        <div class="row">
          <button class="pill" id="load">Load</button><button class="pill" id="refresh">Refresh</button>
          <button class="pill" id="prev">Prev</button><span id="page"></span><button class="pill" id="next">Next</button>
        </div>
        <p id="scope"></p>
        <aside hidden id="manage">
          <div class="fields">
            <label class="check"><input type="checkbox" id="all">Select eligible on page</label>
            <label>Delivery<select id="channel"></select></label>
          </div>
          <div class="row">
            <span id="count"></span>
            <button class="pill" id="issue">Invite or replace</button>
            <button class="pill" id="revoke">Revoke pending</button>
          </div>
        </aside>
        <div id="contacts"></div>
      </fieldset>
      <p role="status" id="inviteMessage"></p>
      <dialog id="confirmInvite" aria-labelledby="reviewTitle">
        <h3 id="reviewTitle"></h3><p id="warning"></p>
        <form method="dialog" class="row"><button class="pill" value="cancel" autofocus>Cancel</button><button class="pill" value="yes">Confirm</button></form>
      </dialog>
      <dialog id="manual" aria-labelledby="manualTitle">
        <h3 id="manualTitle">Activation links</h3>
        <p>Share each link privately with its intended recipient. These links cannot be retrieved after closing.</p>
        <p id="local" hidden>Local preview only. Open the hosted HTTPS site to share with other devices.</p>
        <div id="links"></div>
        <form method="dialog"><button class="pill">Close</button></form>
      </dialog>
    </article>`});const e=n=>document.getElementById(n),v=e("school"),p=e("campus"),m=e("inviteMessage");let r=1,b="",h=[],f=!1;const s=new Map;async function g(n,i){const t=await(await fetch(u.api("/invitations/"+n),{method:"POST",headers:{Authorization:"Bearer "+u.getSessionToken(),"Content-Type":"application/json"},body:JSON.stringify(i)})).json();if(!t.ok)throw new Error(t.error||"Request failed.");return t}const w=()=>({institutionId:v.value,campusId:p.value});function y(n,i,l){n.replaceChildren(...i.map(t=>new Option(t.name,t.id))),i.some(t=>t.id===l)&&(n.value=l),n.parentElement.hidden=i.length<=1}function k(){const n=[...s.values()].filter(i=>i.checked);e("count").textContent=n.length+" selected",e("all").checked=n.length>0&&n.length===s.size,e("all").indeterminate=n.length>0&&n.length<s.size,e("issue").disabled=!n.length,e("issue").textContent=n.length&&h.filter(i=>s.get(i.id)?.checked).every(i=>["Pending","Expired"].includes(i.status))?"Resend with new link":"Invite or replace",e("revoke").disabled=!n.length||h.some(i=>s.get(i.id)?.checked&&i.status!=="Pending")}e("all").onchange=()=>{s.forEach(n=>n.checked=e("all").checked),k()};async function c(n){if(!f){f=e("controls").disabled=!0,m.textContent="Working...";try{await n()}catch(i){e("manage").hidden=!0,e("contacts").replaceChildren(),m.textContent=i.message}finally{f=e("controls").disabled=!1}}}async function d(n){if(!p.value)throw new Error("No eligible campuses.");const i=await g("list",{...w(),page:n,search:b,status:e("inviteStatus").value});h=i.rows,s.clear(),r=n,e("page").textContent="Page "+r,e("prev").disabled=r===1,e("next").disabled=!i.more,e("scope").textContent=v.selectedOptions[0].text+" | "+p.selectedOptions[0].text,e("manage").hidden=!i.canManage;const l=e("channel").value;e("channel").replaceChildren(...i.channels.map(t=>new Option(t==="MANUAL"?"Copy private links":t,t))),i.channels.includes(l)&&(e("channel").value=l),e("contacts").replaceChildren();for(const t of h){const o=document.createElement("label");o.className="contact";const a=document.createElement("input");a.type="checkbox",a.disabled=!i.canManage||["Linked","Activated"].includes(t.status),a.onchange=k,a.disabled||s.set(t.id,a),o.append(a);for(const I of[t.name,t.role.replaceAll("_"," "),t.masked,t.status+(t.status==="Pending"&&t.dispatch?" / "+t.dispatch:"")]){const E=document.createElement(I===t.name?"strong":"small");E.textContent=I,o.append(E)}e("contacts").append(o)}k(),m.textContent=h.length?"":"No matching contacts. Check mobile numbers and staff role assignments."}async function C(){p.replaceChildren();const n=await g("options",{institutionId:v.value});y(p,n.campuses,u.getActiveProfile()?.campusId),await d(1)}function A(n){e("links").replaceChildren(),e("local").hidden=location.protocol==="https:";for(const i of n){const l=document.createElement("div");l.className="row",l.textContent=[i.name,i.role,i.masked].join(" | ");const t=document.createElement("button");t.className="pill",t.textContent="Copy link",t.onclick=async()=>{const o=new URL("./activate_user.html",location.href);o.hash=i.token;try{await navigator.clipboard.writeText(o.href),t.textContent="Copied"}catch{const a=document.createElement("input");a.readOnly=!0,a.value=o.href,a.setAttribute("aria-label","Activation link"),t.replaceWith(a),a.select()}},l.append(t),e("links").append(l)}e("manual").onclose=()=>e("links").replaceChildren(),e("manual").showModal()}function x(n){const i=h.filter(t=>s.get(t.id)?.checked).map(({id:t,version:o})=>({id:t,version:o}));if(!i.length)return;const l=e("confirmInvite");e("reviewTitle").textContent=(n==="issue"?"Invite or replace: ":"Revoke: ")+i.length+" | "+e("scope").textContent,e("warning").textContent=n==="issue"?"Any previous links for these contacts will stop working. Delivery: "+e("channel").value:"These links will stop working immediately.",l.returnValue="",l.onclose=()=>{l.returnValue==="yes"&&c(async()=>{const t=await g(n,{...w(),items:i,channel:e("channel").value});t.links.length&&A(t.links),await d(r),m.textContent=i.length+(n==="revoke"?" revoked.":t.links.length?" private links created.":" queued for delivery.")})},l.showModal()}e("issue").onclick=()=>x("issue"),e("revoke").onclick=()=>x("revoke"),v.onchange=()=>c(C),p.onchange=()=>c(()=>d(1)),e("load").onclick=()=>{b=e("search").value.trim(),c(()=>d(1))},e("inviteStatus").onchange=()=>e("load").click(),e("search").onkeydown=n=>{n.key==="Enter"&&e("load").click()},e("refresh").onclick=()=>c(()=>d(r)),e("prev").onclick=()=>c(()=>d(r-1)),e("next").onclick=()=>c(()=>d(r+1)),await c(async()=>{await u.boot();const n=await g("schools",{});if(!n.schools.length)throw new Error("No eligible schools. Public demo schools cannot issue invitations.");y(v,n.schools,u.getActiveProfile()?.tenantId),await C()})})();

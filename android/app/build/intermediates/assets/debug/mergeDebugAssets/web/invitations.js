(async function(){"use strict";const v=window.GGShell;v.mountPage({title:"User Invitations",activeNav:"invitations",contentHtml:`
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
    </article>`});const e=n=>document.getElementById(n),u=e("school"),c=e("campus"),f=e("inviteMessage");let h=1,y="",m=[],k=!1;const s=new Map,g=new URLSearchParams(location.search),d=g.get("studentId");d&&(e("search").closest("label").hidden=!0,e("controls").before(Object.assign(document.createElement("p"),{textContent:"Parent access for the selected student. Siblings sharing a mobile number use the same account."})));async function b(n,i){const t=await(await fetch(v.api("/invitations/"+n),{method:"POST",headers:{Authorization:"Bearer "+v.getSessionToken(),"Content-Type":"application/json"},body:JSON.stringify(i)})).json();if(!t.ok)throw new Error(t.error||"Request failed.");return t}const C=()=>({institutionId:u.value,campusId:c.value});function x(n,i,a){n.replaceChildren(...i.map(t=>new Option(t.name,t.id))),i.some(t=>t.id===a)&&(n.value=a),n.parentElement.hidden=i.length<=1}function w(){const n=[...s.values()].filter(i=>i.checked);e("count").textContent=n.length+" selected",e("all").checked=n.length>0&&n.length===s.size,e("all").indeterminate=n.length>0&&n.length<s.size,e("issue").disabled=!n.length,e("issue").textContent=n.length&&m.filter(i=>s.get(i.id)?.checked).every(i=>["Pending","Expired"].includes(i.status))?"Resend with new link":"Invite or replace",e("revoke").disabled=!n.length||m.some(i=>s.get(i.id)?.checked&&i.status!=="Pending")}e("all").onchange=()=>{s.forEach(n=>n.checked=e("all").checked),w()};async function r(n){if(!k){k=e("controls").disabled=!0,f.textContent="Working...";try{await n()}catch(i){e("manage").hidden=!0,e("contacts").replaceChildren(),f.textContent=i.message}finally{k=e("controls").disabled=!1}}}async function p(n){if(!c.value)throw new Error("No eligible campuses.");const i=await b("list",{...C(),page:n,search:y,status:e("inviteStatus").value,studentId:d||void 0});m=i.rows,s.clear(),h=n,e("page").textContent="Page "+h,e("prev").disabled=h===1,e("next").disabled=!i.more,e("scope").textContent=u.selectedOptions[0].text+" | "+c.selectedOptions[0].text,e("manage").hidden=!i.canManage;const a=e("channel").value;e("channel").replaceChildren(...i.channels.map(t=>new Option(t==="MANUAL"?"Copy private links":t,t))),i.channels.includes(a)&&(e("channel").value=a),e("contacts").replaceChildren();for(const t of m){const o=document.createElement("label");o.className="contact";const l=document.createElement("input");l.type="checkbox",l.disabled=!i.canManage||["Linked","Activated"].includes(t.status),l.onchange=w,l.disabled||s.set(t.id,l),o.append(l);for(const P of[t.name,t.role.replaceAll("_"," "),t.masked,t.status+(t.status==="Pending"&&t.dispatch?" / "+t.dispatch:"")]){const S=document.createElement(P===t.name?"strong":"small");S.textContent=P,o.append(S)}e("contacts").append(o)}w(),f.textContent=m.length?"":d?"No matching parents. Check the selected status and the parent name and mobile in Students.":"No matching contacts. Check mobile numbers and staff role assignments."}async function I(){c.replaceChildren();const n=await b("options",{institutionId:u.value});if(x(c,n.campuses,d?g.get("campusId"):v.getActiveProfile()?.campusId),d&&(c.disabled=!0,c.value!==g.get("campusId")))throw Error("Campus unavailable.");await p(1)}function A(n){e("links").replaceChildren(),e("local").hidden=location.protocol==="https:";for(const i of n){const a=document.createElement("div");a.className="row",a.textContent=[i.name,i.role,i.masked].join(" | ");const t=document.createElement("button");t.className="pill",t.textContent="Copy link",t.onclick=async()=>{const o=new URL("./activate_user.html",location.href);o.hash=i.token;try{await navigator.clipboard.writeText(o.href),t.textContent="Copied"}catch{const l=document.createElement("input");l.readOnly=!0,l.value=o.href,l.setAttribute("aria-label","Activation link"),t.replaceWith(l),l.select()}},a.append(t),e("links").append(a)}e("manual").onclose=()=>e("links").replaceChildren(),e("manual").showModal()}function E(n){const i=m.filter(t=>s.get(t.id)?.checked).map(({id:t,version:o})=>({id:t,version:o}));if(!i.length)return;const a=e("confirmInvite");e("reviewTitle").textContent=(n==="issue"?"Invite or replace: ":"Revoke: ")+i.length+" | "+e("scope").textContent,e("warning").textContent=n==="issue"?"Any previous links for these contacts will stop working. Delivery: "+e("channel").value:"These links will stop working immediately.",a.returnValue="",a.onclose=()=>{a.returnValue==="yes"&&r(async()=>{const t=await b(n,{...C(),items:i,channel:e("channel").value,studentId:d||void 0});t.links.length&&A(t.links),await p(h),f.textContent=i.length+(n==="revoke"?" revoked.":t.links.length?" private links created.":" queued for delivery.")})},a.showModal()}e("issue").onclick=()=>E("issue"),e("revoke").onclick=()=>E("revoke"),u.onchange=()=>r(I),c.onchange=()=>r(()=>p(1)),e("load").onclick=()=>{y=e("search").value.trim(),r(()=>p(1))},e("inviteStatus").onchange=()=>e("load").click(),e("search").onkeydown=n=>{n.key==="Enter"&&e("load").click()},e("refresh").onclick=()=>r(()=>p(h)),e("prev").onclick=()=>r(()=>p(h-1)),e("next").onclick=()=>r(()=>p(h+1)),await r(async()=>{await v.boot();const n=await b("schools",{});if(!n.schools.length)throw new Error("No eligible schools. Public demo schools cannot issue invitations.");if(x(u,n.schools,d?g.get("institutionId"):v.getActiveProfile()?.tenantId),d&&(u.disabled=!0,u.value!==g.get("institutionId")))throw Error("School unavailable.");await I()})})();

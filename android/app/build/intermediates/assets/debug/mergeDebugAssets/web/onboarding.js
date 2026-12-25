(async function(){"use strict";const h=window.GGShell;h.mountPage({title:"Onboard Institution",activeNav:"onboarding",contentHtml:`
    <article class="dash-card setup">
      <h3>Onboard Institution</h3>
      <p id="setupStatus" role="status">Loading setup options...</p>
      <section id="invitePanel" hidden>
        <h3 id="schoolCreated" tabindex="-1"></h3>
        <p>Share privately with the administrator. The single-use link expires in 48 hours and cannot be retrieved later.</p>
        <p id="localWarning" hidden>Local preview only. For remote invitations use the hosted HTTPS site.</p>
        <div class="row">
          <button class="pill" id="copyInvite">Copy activation link</button>
          <button class="pill" id="dismissInvite">Close</button>
        </div>
        <input id="manualLink" aria-label="Activation link" readonly hidden>
      </section>
      <form id="newSchool" hidden>
        <fieldset class="split">
          <div>
            <div class="fields">
              <label>Institution name<input name="name" minlength="2" maxlength="120" required></label>
              <label>Short name<input name="shortName" minlength="2" maxlength="40" required></label>
              <label>Starter template<select name="template" required></select></label>
              <label>Board (optional)<select name="boardId"><option value="">Set up later</option></select></label>
              <label class="wide">Logo (optional, PNG or JPEG up to 3 MB)<input id="schoolLogo" type="file" accept="image/jpeg,image/png"></label>
            </div>
            <h4>Campus address</h4>
            <div class="fields">
              <label>Street address<input name="address" minlength="2" maxlength="200" required></label>
              <label>City<input name="city" minlength="2" maxlength="80" required></label>
              <label>State<input name="state" minlength="2" maxlength="80" required></label>
              <label>PIN code<input name="pin" inputmode="numeric" pattern="[1-9][0-9]{5}" required></label>
            </div>
            <h4>First Super Admin</h4>
            <div class="fields">
              <label>Full name<input name="adminName" minlength="2" maxlength="120" required></label>
              <label>Mobile number<input name="mobile" inputmode="tel" pattern="[0-9]{10,15}" maxlength="15" placeholder="10 to 15 digits" required></label>
            </div>
            <details>
              <summary>Campus and academic year</summary>
              <div class="fields">
                <label class="wide">Campus name<input name="campusName" value="Main Campus" minlength="2" maxlength="120" required></label>
                <label>Starts<input type="date" name="startDate" required></label>
                <label>Ends<input type="date" name="endDate" required></label>
              </div>
            </details>
          </div>
          <aside>
            <img id="schoolMark" width="64" height="64" alt="Institution logo" hidden>
            <h3 id="previewName"></h3>
            <p id="previewCampus"></p>
            <h4>Included in setup</h4>
            <p id="previewClasses"></p>
            <p id="previewSubjects"></p>
            <label class="check"><input name="daily" type="checkbox" checked>Daily attendance</label>
            <h4>Administrator invitation</h4>
            <p>After creation, copy the activation link and send it privately. No SMS will be sent.</p>
            <button class="pill create">Onboard institution</button>
            <div role="status" id="formStatus"></div>
          </aside>
        </fieldset>
      </form>
    </article>
    <article class="dash-card setup">
      <div class="row"><h3>Onboarding history</h3><a class="pill" href="./readiness.html">Institution readiness</a></div>
      <a href="./onboarding.html">Show all invitations</a><div id="schoolHistory"></div>
      <div class="row"><button class="pill" id="previousJobs">Prev</button>
        <span id="jobsPage"></span><button class="pill" id="nextJobs">Next</button></div>
      <div role="status" id="historyStatus"></div>
    </article>`});const e=t=>document.getElementById(t),l=e("newSchool"),o=l.elements,d=e("setupStatus");let c,m,p,r=1;async function b(t,a){const n=await fetch(h.api("/onboarding/"+t),{method:a?"POST":"GET",headers:{Authorization:"Bearer "+h.getSessionToken(),"Content-Type":"application/json"},body:a?JSON.stringify(a):void 0}),i=await n.json();if(!n.ok||!i.ok)throw new Error(i.error||"Unable to finish setup.");return i}function f(){const t=c.templates.find(n=>n.code===o.template.value);e("previewName").textContent=o.namedItem("name").value||t.name,e("previewCampus").textContent=o.campusName.value+" | "+o.startDate.value+" to "+o.endDate.value;const a=t.classes;e("previewClasses").textContent=a.length?a[0]+" to "+a.at(-1)+" with section A in each class.":"Campus and academic year only.",e("previewSubjects").textContent=t.subjects.join(", "),o.daily.parentElement.hidden=o.daily.disabled=!c.daily||!a.length}function w(){l.reset();const t=new Date,a=t.getFullYear()-(t.getMonth()<3?1:0);o.startDate.value=a+"-04-01",o.endDate.value=a+1+"-03-31",m=null,e("schoolMark").hidden=!0,f()}async function C(t){if(!t)return;if(!["image/png","image/jpeg"].includes(t.type)||t.size>3*1024*1024)throw new Error("Select a JPEG or PNG up to 3 MB.");const a=await createImageBitmap(t),n=document.createElement("canvas"),i=Math.min(1,160/Math.max(a.width,a.height));return n.width=Math.max(1,Math.round(a.width*i)),n.height=Math.max(1,Math.round(a.height*i)),n.getContext("2d").drawImage(a,0,0,n.width,n.height),a.close(),n.toDataURL()}function x(t,a){const n=new URL("./activate_admin.html",location.href);n.hash=a,p=n.href,e("manualLink").hidden=!0,e("manualLink").value="",e("invitePanel").hidden=!1,e("localWarning").hidden=location.protocol==="https:",e("schoolCreated").textContent=t+" | Invitation ready",e("schoolCreated").focus()}e("copyInvite").onclick=async()=>{try{await navigator.clipboard.writeText(p),d.textContent="Activation link copied."}catch{e("manualLink").hidden=!1,e("manualLink").value=p,e("manualLink").select(),d.textContent="Copy the selected link."}},e("dismissInvite").onclick=()=>{p=e("manualLink").value=d.textContent="",e("invitePanel").hidden=!0};let v=new URLSearchParams(location.search).get("job");async function u(t){try{const a=await b("jobs?page="+t+(v?"&job="+encodeURIComponent(v):""));r=t,e("previousJobs").disabled=r===1,e("nextJobs").disabled=!a.more,e("jobsPage").textContent="Page "+r,e("schoolHistory").textContent=a.rows.length?"":"No institutions onboarded yet.",e("historyStatus").textContent="";for(const n of a.rows){const i=document.createElement("div");i.className="row entry";const k=document.createElement("span");k.textContent=[n.name,n.code,new Date(n.created).toLocaleDateString(),n.invitation].join(" | ");const g=document.createElement("a");if(g.className="pill",g.href="./readiness.html?institutionId="+encodeURIComponent(n.institutionId),g.textContent="Check readiness",i.append(k,g),n.invitation!=="Activated"){const s=document.createElement("button");s.className="pill",s.textContent="Replace link",s.onclick=async()=>{if(!s.dataset.confirm){s.dataset.confirm="yes",s.textContent="Invalidate old link and replace";return}s.disabled=!0;try{const y=await b("jobs/"+n.id+"/invitation",{});d.textContent="",x(n.name,y.invitation),await u(r)}catch(y){e("historyStatus").textContent=y.message}finally{s.disabled=!1}},i.append(s)}e("schoolHistory").append(i)}}catch(a){e("historyStatus").textContent=a.message}}e("previousJobs").onclick=()=>u(r-1),e("nextJobs").onclick=()=>u(r+1),l.oninput=()=>{m=null,f()},l.addEventListener("invalid",t=>{t.target.closest("details")&&(t.target.closest("details").open=!0)},!0),e("schoolLogo").onchange=async()=>{e("schoolMark").hidden=!0,e("formStatus").textContent="";try{const t=await C(e("schoolLogo").files[0]);t&&(e("schoolMark").src=t,e("schoolMark").hidden=!1)}catch(t){e("formStatus").textContent=t.message}},l.onsubmit=async t=>{t.preventDefault();const a=Object.fromEntries(new FormData(l));a.boardId||delete a.boardId,a.daily=!o.daily.disabled&&o.daily.checked;const n=l.querySelector("fieldset");n.disabled=!0,e("formStatus").textContent="Creating institution...";try{m||=crypto.randomUUID(),a.requestId=m,a.logo=await C(e("schoolLogo").files[0]);const i=await b("jobs/create",a);w(),e("formStatus").textContent="",e("dismissInvite").click(),d.textContent=i.replayed?"Already created. Check history to replace the invitation if needed.":"Institution created.",i.invitation?x(i.job.name,i.invitation):d.scrollIntoView(),v=null,await u(1)}catch(i){e("formStatus").textContent=i.message}finally{n.disabled=!1}};try{await h.boot(),c=await b("templates"),c.templates.forEach(t=>o.template.add(new Option(t.name,t.code))),c.boards.forEach(t=>o.boardId.add(new Option(t.name,t.id))),w(),d.textContent="",l.hidden=!1,await u(1),v&&e("schoolHistory").scrollIntoView()}catch(t){d.textContent=t.message}})();

(async function(){"use strict";const S=window.GGShell;S.mountPage({title:"Subscriptions",activeNav:"licenses",contentHtml:`
    <article class="dash-card setup contracts">
      <h3>Subscriptions</h3>
      <p>Earliest expiry first. Schools without a plan retain unrestricted capacity.</p>
      <form id="planSearch" class="fields">
        <label>Institution name or code<input id="planQuery" type="search" maxlength="120"></label>
        <div class="row"><button class="pill">Search</button><button type="button" class="pill" id="planPrev">Prev</button><span id="planPage"></span><button type="button" class="pill" id="planNext">Next</button></div>
      </form>
      <p role="status" id="planStatus"></p>
      <div id="contracts"></div>
      <dialog id="billingPanel" aria-labelledby="billingSchool">
        <div class="row"><h3 id="billingSchool"></h3><button class="pill" id="closeBilling">Close</button></div>
        <p id="paymentMode"></p>
        <form id="rateForm">
          <fieldset id="billingFields">
            <div class="fields">
              <label>Setup, once (INR)<input name="setup" type="number" min="0" step=".01" max="10000000" required></label>
              <label>Per student / month (INR)<input name="student" type="number" min="0" step=".01" max="10000000" required></label>
              <label>Annual maintenance (INR)<input name="annual" type="number" min="0" step=".01" max="10000000" required></label>
              <label class="check"><input type="checkbox" name="enabled">Enable monthly billing</label>
            </div>
            <p id="estimate"></p>
            <p>Full monthly rates apply without proration. Saving affects future bills only. No automatic debit.</p>
            <div class="row"><button class="pill">Save rates</button><button class="pill" type="button" id="generateBill">Bill this month</button></div>
          </fieldset>
        </form>
        <p role="status" id="billingStatus"></p>
        <section id="bills"></section>
      </dialog>
      <dialog id="storageDialog" aria-labelledby="storageSchool">
        <h3 id="storageSchool"></h3>
        <p id="storageSummary" role="status"></p>
        <progress id="storageMeter" aria-label="Storage used" hidden></progress>
        <ul id="storageGroups"></ul>
        <form id="storageForm" hidden>
          <div class="fields">
            <label>School limit (MiB)<input name="quota" type="number" min="1" max="10000000" placeholder="No limit"></label>
            <label>Warn at (%)<input name="warning" type="number" required min="1" max="100"></label>
            <label>Single upload (MiB)<input name="upload" type="number" required min="1" max="12"></label>
            <label>Keep unused copies (days)<input name="retention" type="number" required min="1" max="3650"></label>
            <label>Video uploads<select name="video"><option value="yes">Allowed</option><option value="no">Disabled</option></select></label>
          </div>
          <p>Only managed files are counted. Earlier uploads and database documents are excluded. School records are never deleted by this setting.</p>
          <button class="pill">Save storage settings</button>
        </form>
        <button type="button" class="pill" id="storageClose">Close</button>
      </dialog>
      <dialog id="editContract" aria-labelledby="schoolName">
        <h3 id="schoolName"></h3>
        <form id="contractForm">
          <div class="fields">
            <label>Plan name<input name="plan" required minlength="2" maxlength="64"></label>
            <label>Type<select name="type"><option>Subscription</option><option>Trial</option></select></label>
            <label>Active students<input name="students" type="number" required max="10000000"></label>
            <label>Active campuses<input name="campuses" type="number" required max="100000"></label>
            <label>Valid through (India)<input name="expiry" type="date" required></label>
          </div>
          <h4>Capacity policy</h4>
          <p>Limits apply immediately. Expiry stops additions and reactivations, not existing access. Saving pauses automatic billing until you review and enable rates again.</p>
          <p role="status" id="planError"></p>
          <div class="row"><button class="pill" type="button" id="cancelPlan">Cancel</button><button class="pill" id="savePlan">Save subscription</button></div>
        </form>
      </dialog>
    </article>`});const t=e=>document.getElementById(e),A=t("contractForm"),N=t("editContract"),h=t("planStatus");let I,y=1,T="",w=0;async function E(e,n){const a=await(await window.GGShell.platformFetch(S.api("/licenses/"+e),{method:"POST",headers:{Authorization:"Bearer "+S.getSessionToken(),"Content-Type":"application/json"},body:JSON.stringify(n)})).json();if(!a.ok)throw new Error(a.error||"Unable to load subscriptions.");return a}const M=t("billingPanel"),k=t("rateForm"),P=k.elements,v=e=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(Number(e)/100);let g,f,q=!1;const B=e=>Math.round(P[e].valueAsNumber*100);function R(){const e=B("student")*g.students;t("estimate").textContent=Number.isFinite(e)?g.students+" active students: "+v(e)+" per month before setup and maintenance.":"",t("generateBill").disabled=!0}k.oninput=R;function U(){const{rates:e,bills:n,mode:l}=f;t("paymentMode").textContent="Payments: "+l.toUpperCase()+(g.trial?" | Trial: billing unavailable.":"");for(const a of["setup","student","annual"])P[a].value=(e?.[a]||0)/100;P.enabled.checked=!!e?.enabled,R(),t("generateBill").disabled=!e?.enabled,t("bills").replaceChildren();for(const a of n){const s=document.createElement("div");s.className="entry";const o=document.createElement("strong");o.textContent=a.period.slice(0,7)+" | "+a.plan+" | "+v(a.total)+" | "+(a.paid?"Paid":Number(a.total)===0?"No charge":a.status?l+" / "+a.status:"Unpaid");const u=document.createElement("p");if(u.textContent=a.students+" students at "+v(a.student)+" + setup "+v(a.setup)+" + maintenance "+v(a.annual),s.append(o,u),!a.paid&&Number(a.total)>=100&&l!=="disabled"&&a.status!=="paid"){const r=document.createElement("div");r.className="row";const i=document.createElement("button");if(i.className="pill",i.textContent=a.url?"Check payment":"Create "+l+" link",i.onclick=()=>F("checkout",{bill:a.id,expectedMode:l}),r.append(i),a.url&&a.status==="created"){const c=document.createElement("a");c.href=a.url,c.target="_blank",c.rel="noopener noreferrer",c.textContent="Open "+l+" checkout";const p=document.createElement("button");p.className="pill",p.textContent="Copy link",p.onclick=async()=>{try{await navigator.clipboard.writeText(a.url),p.textContent="Copied"}catch{t("billingStatus").textContent="Open checkout and copy the address."}},r.append(c,p)}s.append(r)}t("bills").append(s)}}async function F(e,n={}){if(!q){q=!0,t("billingFields").disabled=t("closeBilling").disabled=!0,t("billingStatus").textContent="Working...";try{f=await E(e,{institutionId:g.id,...n}),U(),t("billingStatus").textContent=e==="rates"?"Rates saved.":f.bills.length?"Latest bills":"No bills yet."}catch(l){t("billingStatus").textContent=l.message}finally{q=!1,t("billingFields").disabled=!f||g.trial,t("closeBilling").disabled=!1}}}function V(e){g=e,f=null,t("billingSchool").textContent=e.name+" | "+e.code,t("bills").replaceChildren(),t("paymentMode").textContent=t("estimate").textContent="",k.reset(),M.showModal(),F("billing")}M.oncancel=e=>{q&&e.preventDefault()},t("closeBilling").onclick=()=>M.close(),t("generateBill").onclick=()=>F("generate"),k.onsubmit=e=>{e.preventDefault(),F("rates",{version:f.rates?.version||0,contractVersion:g.version,enabled:P.enabled.checked,student:B("student"),setup:B("setup"),annual:B("annual")})};const D=t("storageDialog"),b=t("storageForm");let x,G;t("storageClose").onclick=()=>D.close();const L=e=>(e/1048576).toLocaleString("en-IN",{maximumFractionDigits:2})+" MiB";async function O(e,n){const l=t("storageSummary"),a=t("storageGroups"),s=t("storageMeter");n||(x=e,b.hidden=s.hidden=!0,a.replaceChildren(),t("storageSchool").textContent="Storage: "+e.name,D.showModal()),b.inert=!0,l.textContent=n?"Saving...":"Loading...";try{const o=await E("storage",{institutionId:e.id,settings:n});if(x!==e||!D.open)return;const{used:u,estimate:r,settings:i}=o;G=i.version;const c=i.quota?100*u/(1048576*i.quota):0;s.hidden=!i.quota,s.max=100,s.value=c;const p=o.groups.reduce((d,m)=>d+m.original,0);l.textContent=(n?"Saved. ":"")+(c>=i.warning?"Storage warning. ":"")+L(u)+" stored"+(i.quota?" ("+c.toFixed(1)+"%)":"")+" from "+L(p)+" uploaded."+(r==null?"":" Estimated monthly storage: INR "+r.toFixed(2)+" before free allowances."),a.replaceChildren();for(const d of o.groups){const m=document.createElement("li");m.textContent=d.kind.replaceAll("-"," ")+": "+d.files+" files, "+L(d.original)+" before optimization",a.append(m)}for(const d of["quota","warning","retention","upload"])b.elements.namedItem(d).value=i[d]??"";b.elements.video.value=i.video?"yes":"no",b.hidden=!1}catch(o){x===e&&(l.textContent=o.message)}finally{x===e&&(b.inert=!1)}}b.onsubmit=e=>{e.preventDefault();const n=b.elements;O(x,{version:G,quota:n.quota.value?n.quota.valueAsNumber:null,warning:n.warning.valueAsNumber,retention:n.retention.valueAsNumber,upload:n.upload.valueAsNumber,video:n.video.value==="yes"})};function j(e){I=e,t("schoolName").textContent=e.name+" | "+e.code,t("planError").textContent="";const n=A.elements;n.plan.value=e.plan||"",n.type.value=e.trial?"Trial":"Subscription",n.expiry.value=e.expiry||"";for(const[l,a]of[["students","studentLimit"],["campuses","campusLimit"]])n[l].min=Math.max(1,e[l]),n[l].value=e[a]||"";N.showModal()}function z(e){const n=document.createElement("div");n.className="contract";const l=document.createElement("strong");l.textContent=e.name;const a=document.createElement("small");a.textContent=e.code+" | "+(e.plan?(e.trial?"Trial: ":"")+e.plan:"No plan"),l.append(a),n.append(l);for(const[i,c,p]of[["Students",e.students,e.studentLimit],["Campuses",e.campuses,e.campusLimit]]){const d=document.createElement("span");if(d.textContent=i+" "+c+" / "+(p||"Unlimited"),p){const m=document.createElement("progress");m.max=p,m.value=c,m.setAttribute("aria-label",i),d.append(m)}n.append(d)}const s=document.createElement("span");if(s.textContent=e.expiry||"No expiry",e.days!==null&&e.days<=30){s.className="due";const i=document.createElement("small");i.textContent=e.days<0?"Expired":e.days===0?"Expires today":e.days+" days left",s.append(i)}const o=document.createElement("button");o.className="pill",o.textContent=e.plan?"Edit or renew":"Assign plan",o.onclick=()=>j(e);const u=document.createElement("div");u.className="row",u.append(o);const r=document.createElement("button");if(r.className="pill",r.textContent="Storage",r.onclick=()=>O(e),u.append(r),e.plan){const i=document.createElement("button");i.className="pill",i.textContent="Billing",i.onclick=()=>V(e),u.append(i)}return n.append(s,u),n}async function C(e){const n=++w;h.textContent="Loading...";try{const l=await E("list",{page:e,search:T});if(n!==w)return;y=e,t("contracts").replaceChildren(...l.rows.map(z)),t("planPrev").disabled=y===1,t("planNext").disabled=!l.more,t("planPage").textContent="Page "+y,h.textContent=l.rows.length?"":"No institutions found."}catch(l){h.textContent=l.message}}t("cancelPlan").onclick=()=>N.close(),N.oncancel=e=>{t("savePlan").disabled&&e.preventDefault()},A.onsubmit=async e=>{e.preventDefault();const n=A.elements;t("cancelPlan").disabled=t("savePlan").disabled=!0;try{await E("save",{institutionId:I.id,version:I.version,plan:n.plan.value,trial:n.type.value==="Trial",expiry:n.expiry.value,studentLimit:n.students.valueAsNumber,campusLimit:n.campuses.valueAsNumber}),N.close(),await C(y),h.textContent||(h.textContent="Subscription saved.")}catch(l){t("planError").textContent=l.message}finally{t("cancelPlan").disabled=t("savePlan").disabled=!1}},t("planPrev").onclick=()=>C(y-1),t("planNext").onclick=()=>C(y+1),t("planSearch").onsubmit=e=>{e.preventDefault(),T=t("planQuery").value.trim(),C(1)},await S.boot(),await C(1)})();

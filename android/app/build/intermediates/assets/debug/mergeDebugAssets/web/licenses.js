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
    </article>`});const t=e=>document.getElementById(e),I=t("contractForm"),N=t("editContract"),h=t("planStatus");let M,y=1,w="",T=0;async function E(e,n){const a=await(await window.GGShell.platformFetch(S.api("/licenses/"+e),{method:"POST",headers:{Authorization:"Bearer "+S.getSessionToken(),"Content-Type":"application/json"},body:JSON.stringify(n)})).json();if(!a.ok)throw new Error(a.error||"Unable to load subscriptions.");return a}const D=t("billingPanel"),k=t("rateForm"),P=k.elements,v=e=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(Number(e)/100);let g,f,q=!1;const B=e=>Math.round(P[e].valueAsNumber*100);function R(){const e=B("student")*g.students;t("estimate").textContent=Number.isFinite(e)?g.students+" active students: "+v(e)+" per month before setup and maintenance.":"",t("generateBill").disabled=!0}k.oninput=R;function U(){const{rates:e,bills:n,mode:l}=f;t("paymentMode").textContent="Payments: "+l.toUpperCase()+(g.trial?" | Trial: billing unavailable.":"");for(const a of["setup","student","annual"])P[a].value=(e?.[a]||0)/100;P.enabled.checked=!!e?.enabled,R(),t("generateBill").disabled=!e?.enabled,t("bills").replaceChildren();for(const a of n){const o=document.createElement("div");o.className="entry";const r=document.createElement("strong");r.textContent=a.period.slice(0,7)+" | "+a.plan+" | "+v(a.total)+" | "+(a.paid?"Paid":Number(a.total)===0?"No charge":a.status?l+" / "+a.status:"Unpaid");const u=document.createElement("p");if(u.textContent=a.students+" students at "+v(a.student)+" + setup "+v(a.setup)+" + maintenance "+v(a.annual),o.append(r,u),!a.paid&&Number(a.total)>=100&&l!=="disabled"&&a.status!=="paid"){const c=document.createElement("div");c.className="row";const i=document.createElement("button");if(i.className="pill",i.textContent=a.url?"Check payment":"Create "+l+" link",i.onclick=()=>F("checkout",{bill:a.id,expectedMode:l}),c.append(i),a.url&&a.status==="created"){const d=document.createElement("a");d.href=a.url,d.target="_blank",d.rel="noopener noreferrer",d.textContent="Open "+l+" checkout";const p=document.createElement("button");p.className="pill",p.textContent="Copy link",p.onclick=async()=>{try{await navigator.clipboard.writeText(a.url),p.textContent="Copied"}catch{t("billingStatus").textContent="Open checkout and copy the address."}},c.append(d,p)}o.append(c)}t("bills").append(o)}}async function F(e,n={}){if(!q){q=!0,t("billingFields").disabled=t("closeBilling").disabled=!0,t("billingStatus").textContent="Working...";try{f=await E(e,{institutionId:g.id,...n}),U(),t("billingStatus").textContent=e==="rates"?"Rates saved.":f.bills.length?"Latest bills":"No bills yet."}catch(l){t("billingStatus").textContent=l.message}finally{q=!1,t("billingFields").disabled=!f||g.trial,t("closeBilling").disabled=!1}}}function z(e){g=e,f=null,t("billingSchool").textContent=e.name+" | "+e.code,t("bills").replaceChildren(),t("paymentMode").textContent=t("estimate").textContent="",k.reset(),D.showModal(),F("billing")}D.oncancel=e=>{q&&e.preventDefault()},t("closeBilling").onclick=()=>D.close(),t("generateBill").onclick=()=>F("generate"),k.onsubmit=e=>{e.preventDefault(),F("rates",{version:f.rates?.version||0,contractVersion:g.version,enabled:P.enabled.checked,student:B("student"),setup:B("setup"),annual:B("annual")})};const L=t("storageDialog"),b=t("storageForm");let x,G;t("storageClose").onclick=()=>L.close();const A=e=>(e/1048576).toLocaleString("en-IN",{maximumFractionDigits:2})+" MiB";async function O(e,n){const l=t("storageSummary"),a=t("storageGroups"),o=t("storageMeter");n||(x=e,b.hidden=o.hidden=!0,a.replaceChildren(),t("storageSchool").textContent="Storage: "+e.name,L.showModal()),b.inert=!0,l.textContent=n?"Saving...":"Loading...";try{const r=await E("storage",{institutionId:e.id,settings:n});if(x!==e||!L.open)return;const{used:u,estimate:c,settings:i}=r;G=i.version;const d=i.quota?100*u/(1048576*i.quota):0;o.hidden=!i.quota,o.max=100,o.value=d;const p=r.groups.reduce((s,m)=>s+m.original,0);l.textContent=(n?"Saved. ":"")+(d>=i.warning?"Storage warning. ":"")+A(u)+" stored"+(i.quota?" ("+d.toFixed(1)+"%)":"")+" from "+A(p)+" uploaded."+(c==null?"":" Estimated monthly storage: INR "+c.toFixed(2)+" before free allowances."),a.replaceChildren();for(const s of r.groups){const m=document.createElement("li");m.textContent=s.kind.replaceAll("-"," ")+": "+s.files+" files, "+A(s.original)+" before optimization"+(s.copies==null?"":" / "+s.copies+" unique, "+A(s.size)+" including previews"),a.append(m)}for(const s of["quota","warning","retention","upload"])b.elements.namedItem(s).value=i[s]??"";b.elements.video.value=i.video?"yes":"no",b.hidden=!1}catch(r){x===e&&(l.textContent=r.message)}finally{x===e&&(b.inert=!1)}}b.onsubmit=e=>{e.preventDefault();const n=b.elements;O(x,{version:G,quota:n.quota.value?n.quota.valueAsNumber:null,warning:n.warning.valueAsNumber,retention:n.retention.valueAsNumber,upload:n.upload.valueAsNumber,video:n.video.value==="yes"})};function V(e){M=e,t("schoolName").textContent=e.name+" | "+e.code,t("planError").textContent="";const n=I.elements;n.plan.value=e.plan||"",n.type.value=e.trial?"Trial":"Subscription",n.expiry.value=e.expiry||"";for(const[l,a]of[["students","studentLimit"],["campuses","campusLimit"]])n[l].min=Math.max(1,e[l]),n[l].value=e[a]||"";N.showModal()}function j(e){const n=document.createElement("div");n.className="contract";const l=document.createElement("strong");l.textContent=e.name;const a=document.createElement("small");a.textContent=e.code+" | "+(e.plan?(e.trial?"Trial: ":"")+e.plan:"No plan"),l.append(a),n.append(l);for(const[i,d,p]of[["Students",e.students,e.studentLimit],["Campuses",e.campuses,e.campusLimit]]){const s=document.createElement("span");if(s.textContent=i+" "+d+" / "+(p||"Unlimited"),p){const m=document.createElement("progress");m.max=p,m.value=d,m.setAttribute("aria-label",i),s.append(m)}n.append(s)}const o=document.createElement("span");if(o.textContent=e.expiry||"No expiry",e.days!==null&&e.days<=30){o.className="due";const i=document.createElement("small");i.textContent=e.days<0?"Expired":e.days===0?"Expires today":e.days+" days left",o.append(i)}const r=document.createElement("button");r.className="pill",r.textContent=e.plan?"Edit or renew":"Assign plan",r.onclick=()=>V(e);const u=document.createElement("div");u.className="row",u.append(r);const c=document.createElement("button");if(c.className="pill",c.textContent="Storage",c.onclick=()=>O(e),u.append(c),e.plan){const i=document.createElement("button");i.className="pill",i.textContent="Billing",i.onclick=()=>z(e),u.append(i)}return n.append(o,u),n}async function C(e){const n=++T;h.textContent="Loading...";try{const l=await E("list",{page:e,search:w});if(n!==T)return;y=e,t("contracts").replaceChildren(...l.rows.map(j)),t("planPrev").disabled=y===1,t("planNext").disabled=!l.more,t("planPage").textContent="Page "+y,h.textContent=l.rows.length?"":"No institutions found."}catch(l){h.textContent=l.message}}t("cancelPlan").onclick=()=>N.close(),N.oncancel=e=>{t("savePlan").disabled&&e.preventDefault()},I.onsubmit=async e=>{e.preventDefault();const n=I.elements;t("cancelPlan").disabled=t("savePlan").disabled=!0;try{await E("save",{institutionId:M.id,version:M.version,plan:n.plan.value,trial:n.type.value==="Trial",expiry:n.expiry.value,studentLimit:n.students.valueAsNumber,campusLimit:n.campuses.valueAsNumber}),N.close(),await C(y),h.textContent||(h.textContent="Subscription saved.")}catch(l){t("planError").textContent=l.message}finally{t("cancelPlan").disabled=t("savePlan").disabled=!1}},t("planPrev").onclick=()=>C(y-1),t("planNext").onclick=()=>C(y+1),t("planSearch").onsubmit=e=>{e.preventDefault(),w=t("planQuery").value.trim(),C(1)},await S.boot(),await C(1)})();

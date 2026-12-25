(async function(){"use strict";const f=window.GGShell;f.mountPage({title:"Subscriptions",activeNav:"licenses",contentHtml:`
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
    </article>`});const t=e=>document.getElementById(e),P=t("contractForm"),v=t("editContract"),y=t("planStatus");let B,m=1,T="",q=0;async function F(e,a){const n=await(await fetch(f.api("/licenses/"+e),{method:"POST",headers:{Authorization:"Bearer "+f.getSessionToken(),"Content-Type":"application/json"},body:JSON.stringify(a)})).json();if(!n.ok)throw new Error(n.error||"Unable to load subscriptions.");return n}const I=t("billingPanel"),x=t("rateForm"),C=x.elements,h=e=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(Number(e)/100);let r,b,N=!1;const S=e=>Math.round(C[e].valueAsNumber*100);function A(){const e=S("student")*r.students;t("estimate").textContent=Number.isFinite(e)?r.students+" active students: "+h(e)+" per month before setup and maintenance.":"",t("generateBill").disabled=!0}x.oninput=A;function L(){const{rates:e,bills:a,mode:l}=b;t("paymentMode").textContent="Payments: "+l.toUpperCase()+(r.trial?" | Trial: billing unavailable.":"");for(const n of["setup","student","annual"])C[n].value=(e?.[n]||0)/100;C.enabled.checked=!!e?.enabled,A(),t("generateBill").disabled=!e?.enabled,t("bills").replaceChildren();for(const n of a){const s=document.createElement("div");s.className="entry";const d=document.createElement("strong");d.textContent=n.period.slice(0,7)+" | "+n.plan+" | "+h(n.total)+" | "+(n.paid?"Paid":Number(n.total)===0?"No charge":n.status?l+" / "+n.status:"Unpaid");const u=document.createElement("p");if(u.textContent=n.students+" students at "+h(n.student)+" + setup "+h(n.setup)+" + maintenance "+h(n.annual),s.append(d,u),!n.paid&&Number(n.total)>=100&&l!=="disabled"&&n.status!=="paid"){const i=document.createElement("div");i.className="row";const p=document.createElement("button");if(p.className="pill",p.textContent=n.url?"Check payment":"Create "+l+" link",p.onclick=()=>E("checkout",{bill:n.id,expectedMode:l}),i.append(p),n.url&&n.status==="created"){const o=document.createElement("a");o.href=n.url,o.target="_blank",o.rel="noopener noreferrer",o.textContent="Open "+l+" checkout";const c=document.createElement("button");c.className="pill",c.textContent="Copy link",c.onclick=async()=>{try{await navigator.clipboard.writeText(n.url),c.textContent="Copied"}catch{t("billingStatus").textContent="Open checkout and copy the address."}},i.append(o,c)}s.append(i)}t("bills").append(s)}}async function E(e,a={}){if(!N){N=!0,t("billingFields").disabled=t("closeBilling").disabled=!0,t("billingStatus").textContent="Working...";try{b=await F(e,{institutionId:r.id,...a}),L(),t("billingStatus").textContent=e==="rates"?"Rates saved.":b.bills.length?"Latest bills":"No bills yet."}catch(l){t("billingStatus").textContent=l.message}finally{N=!1,t("billingFields").disabled=!b||r.trial,t("closeBilling").disabled=!1}}}function M(e){r=e,b=null,t("billingSchool").textContent=e.name+" | "+e.code,t("bills").replaceChildren(),t("paymentMode").textContent=t("estimate").textContent="",x.reset(),I.showModal(),E("billing")}I.oncancel=e=>{N&&e.preventDefault()},t("closeBilling").onclick=()=>I.close(),t("generateBill").onclick=()=>E("generate"),x.onsubmit=e=>{e.preventDefault(),E("rates",{version:b.rates?.version||0,contractVersion:r.version,enabled:C.enabled.checked,student:S("student"),setup:S("setup"),annual:S("annual")})};function D(e){B=e,t("schoolName").textContent=e.name+" | "+e.code,t("planError").textContent="";const a=P.elements;a.plan.value=e.plan||"",a.type.value=e.trial?"Trial":"Subscription",a.expiry.value=e.expiry||"";for(const[l,n]of[["students","studentLimit"],["campuses","campusLimit"]])a[l].min=Math.max(1,e[l]),a[l].value=e[n]||"";v.showModal()}function R(e){const a=document.createElement("div");a.className="contract";const l=document.createElement("strong");l.textContent=e.name;const n=document.createElement("small");n.textContent=e.code+" | "+(e.plan?(e.trial?"Trial: ":"")+e.plan:"No plan"),l.append(n),a.append(l);for(const[i,p,o]of[["Students",e.students,e.studentLimit],["Campuses",e.campuses,e.campusLimit]]){const c=document.createElement("span");if(c.textContent=i+" "+p+" / "+(o||"Unlimited"),o){const k=document.createElement("progress");k.max=o,k.value=p,k.setAttribute("aria-label",i),c.append(k)}a.append(c)}const s=document.createElement("span");if(s.textContent=e.expiry||"No expiry",e.days!==null&&e.days<=30){s.className="due";const i=document.createElement("small");i.textContent=e.days<0?"Expired":e.days===0?"Expires today":e.days+" days left",s.append(i)}const d=document.createElement("button");d.className="pill",d.textContent=e.plan?"Edit or renew":"Assign plan",d.onclick=()=>D(e);const u=document.createElement("div");if(u.className="row",u.append(d),e.plan){const i=document.createElement("button");i.className="pill",i.textContent="Billing",i.onclick=()=>M(e),u.append(i)}return a.append(s,u),a}async function g(e){const a=++q;y.textContent="Loading...";try{const l=await F("list",{page:e,search:T});if(a!==q)return;m=e,t("contracts").replaceChildren(...l.rows.map(R)),t("planPrev").disabled=m===1,t("planNext").disabled=!l.more,t("planPage").textContent="Page "+m,y.textContent=l.rows.length?"":"No institutions found."}catch(l){y.textContent=l.message}}t("cancelPlan").onclick=()=>v.close(),v.oncancel=e=>{t("savePlan").disabled&&e.preventDefault()},P.onsubmit=async e=>{e.preventDefault();const a=P.elements;t("cancelPlan").disabled=t("savePlan").disabled=!0;try{await F("save",{institutionId:B.id,version:B.version,plan:a.plan.value,trial:a.type.value==="Trial",expiry:a.expiry.value,studentLimit:a.students.valueAsNumber,campusLimit:a.campuses.valueAsNumber}),v.close(),await g(m),y.textContent||(y.textContent="Subscription saved.")}catch(l){t("planError").textContent=l.message}finally{t("cancelPlan").disabled=t("savePlan").disabled=!1}},t("planPrev").onclick=()=>g(m-1),t("planNext").onclick=()=>g(m+1),t("planSearch").onsubmit=e=>{e.preventDefault(),T=t("planQuery").value.trim(),g(1)},await f.boot(),await g(1)})();

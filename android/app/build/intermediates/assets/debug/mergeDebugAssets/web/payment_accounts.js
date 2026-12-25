(async function(){"use strict";const p=window.GGShell,t=a=>document.getElementById(a),i=a=>String(a??"").replace(/[&<>"']/g,e=>"&#"+e.charCodeAt(0)+";");p.mountPage({title:"Payment Accounts",activeNav:"payment_accounts",contentHtml:`
    <section class="schedule registry" id="routeRoot">
      <article class="dash-card">
        <div class="line"><h2>Payment Accounts</h2><button class="pill" id="routeReload">Refresh</button></div>
        <div class="fields">
          <label hidden>Institution<select id="routeSchool"></select></label>
          <label hidden>Campus<select id="routeCampus"></select></label>
        </div>
        <p id="routeStatus" role="status" class="status"></p>
        <div class="records" id="routeAccounts"></div>
        <div id="merchantSetup" hidden>
          <p id="merchantHint"></p>
          <details id="merchantAdd">
            <summary class="pill">Add Razorpay account</summary>
            <form id="merchantForm" autocomplete="off">
              <p>Verify the API key without charging anyone. A different administrator must approve this account before routing fees.</p>
              <div class="fields">
                <label>Account alias<input name="name" autocapitalize="none" data-no-autocase data-no-normalize required placeholder="transport" maxlength="40" pattern="[a-z]([a-z0-9_]|-){0,39}" title="Lowercase letters, digits, underscores or hyphens. Start with a letter."></label>
                <label>Razorpay Key ID<input name="key" required placeholder="rzp_test_..." spellcheck="false" autocapitalize="none"></label>
                <label>Key secret<input name="secret" required type="password" minlength="8" maxlength="256" autocomplete="new-password"></label>
                <label>Separate webhook secret<input name="webhook" required type="password" minlength="16" maxlength="256" autocomplete="new-password"></label>
              </div>
              <div class="line"><output id="merchantMode"></output>
                <button class="pill" type="reset">Cancel</button>
                <button class="pill primary">Verify and submit</button></div>
            </form>
          </details>
        </div>
      </article>
      <article class="dash-card" id="routeEditor" hidden>
        <h3>Propose a routing change</h3>
        <p>Use the exact fee component name, or leave it blank for a default. A second administrator must approve each change.</p>
        <form id="routeForm">
          <div class="fields">
            <label>Applies to<select id="routeScope"></select></label>
            <label>Fee category<input maxlength="80" id="routeCategory" list="routeNames" placeholder="All categories"></label>
            <datalist id="routeNames"></datalist>
            <label>Destination<select id="routeDestination" required></select></label>
          </div>
          <div class="line"><output id="routePreview"></output><button class="pill primary">Send for approval</button></div>
        </form>
      </article>
      <article class="dash-card" id="routeBoard" hidden>
        <h3>Routing rules</h3>
        <p>Campus category takes priority, followed by campus default, institution category and institution default.
          An invoice requiring different accounts cannot be paid online.</p>
        <div class="records" id="routeRules"></div>
      </article>
    </section>`}),await p.boot();const r=t("routeSchool"),c=t("routeCampus"),f=t("routeScope"),h=t("routeCategory"),C=t("routeDestination"),g=t("routeStatus"),k=t("routeRules"),b=t("routeRoot");let o;const m=t("merchantForm"),y=m.elements.namedItem("key");y.oninput=()=>{t("merchantMode").textContent=y.value.startsWith("rzp_live_")?"Live payments":y.value.startsWith("rzp_test_")?"Test only":""},m.onreset=()=>{t("merchantAdd").open=!1,t("merchantMode").textContent=""},m.onsubmit=a=>{a.preventDefault();const e=Object.fromEntries(new FormData(m)),n=e.key.startsWith("rzp_live_");n&&!confirm("Submit a LIVE Razorpay account for "+l(r)+"? Verify the settlement account before approval.")||(m.reset(),d(2,()=>u("register",{...e,allowLive:n})))},t("routeAccounts").onclick=a=>{const{action:e,id:n}=a.target.dataset;if(!e)return;const s=e==="retire"?"Permanently remove these credentials? The alias cannot be reused.":e==="activate"?"Have you verified this merchant and settlement account for "+l(r)+"?":"Reject and delete these credentials?";confirm(s)&&d(2,()=>u(e,{id:n}))};const l=a=>a.selectedOptions[0]?.text||"",w={blocked:"Block online payment",inherit:"Remove override"};function R(a,e,n){if(a.replaceChildren(...e.map(s=>new Option(s.name,s.id))),a.parentElement.hidden=e.length<2,!e.length)throw Error("No accessible institution or campus.");e.some(s=>s.id===n)&&(a.value=n)}async function u(a,e={}){const s=await(await fetch(p.api("/fees/accounts/"+a),{method:"POST",headers:{Authorization:"Bearer "+p.getSessionToken(),"Content-Type":"application/json"},body:JSON.stringify({institutionId:r.value||void 0,campusId:c.value||void 0,...e})})).json();if(!s.ok)throw Error(s.error||"Unable to update payment accounts.");return s}function S(){const a=h.value.trim().replace(/\s+/g," ").toLowerCase(),e=(A,x)=>o.rules.find(v=>v.state==="Active"&&v.merchant!=="inherit"&&!!v.campus===A&&v.category===x),n=e(!0,a)||e(!0,"")||e(!1,a)||e(!1,""),s=n?n.available&&n.merchant!=="blocked"?n.merchant:"Blocked":o.accounts.some(A=>A.name==="legacy")?"legacy":"Not configured";t("routePreview").textContent="Current destination at "+l(c)+": "+s}function $(){t("merchantSetup").hidden=!o.global,t("merchantAdd").hidden=!o.vaultReady,t("merchantHint").textContent=o.vaultReady?"Use the public gateway URL with this webhook path: /v1/fees/payment-callback/"+r.value:"The deployment administrator must configure FEE_CREDENTIAL_KEY once to enable credential storage.",t("routeAccounts").innerHTML=o.accounts.map(e=>`<div class="record">
      <div class="identity"><strong>${i(e.name)}</strong><small>Razorpay / ${e.suffix?"Key ending "+i(e.suffix):"Server configuration"}</small></div>
      <strong>${e.mode==="live"?"Live":"Test only"}</strong>
      ${e.id?'<button class="pill" data-action="retire" data-id="'+i(e.id)+'">Retire</button>':""}</div>`).join("")||"<p>No active accounts for this institution.</p>";for(const e of o.pending||[])t("routeAccounts").insertAdjacentHTML("beforeend",`<div class="record">
      <div class="identity"><strong>${i(e.name)} / ${i(e.mode)}</strong><small>Key ending ${i(e.suffix)} / Pending approval</small></div>
      ${e.reviewable?`<button class="pill" data-action="decline" data-id="${i(e.id)}">Reject</button>
        <button class="pill primary" data-action="activate" data-id="${i(e.id)}">Activate</button>`:"Awaiting another administrator"}</div>`);f.replaceChildren(new Option(l(c)+" (campus)","campus")),o.global&&f.add(new Option(l(r)+" (institution)","institution")),h.value="";const a=new Set(["Giving",...o.categories.map(e=>e.name)]);t("routeNames").replaceChildren(...Array.from(a,e=>new Option(e,e))),C.replaceChildren(new Option("Choose an account",""),...o.accounts.map(e=>new Option(e.name+" / "+e.mode,e.name)),...Object.entries(w).map(([e,n])=>new Option(n,e))),k.innerHTML=o.rules.map(e=>`<div class="record">
      <div class="identity"><strong>${i(e.category||"All categories")}</strong>
        <small>${i(e.campus?l(c):l(r)+" (institution)")}</small></div>
      <div class="identity"><strong>${i(Object.hasOwn(w,e.merchant)?w[e.merchant]:e.merchant)}</strong>
        <small>${i(e.state)}${e.available?"":" / Account unavailable or changed"}</small></div>
      ${e.state==="Pending"?e.reviewable?`<div class="line">
        <button class="pill" data-action="reject" data-id="${i(e.id)}">Reject</button>
        <button class="pill primary" data-action="approve" data-id="${i(e.id)}" ${e.available?"":"disabled"}>Approve</button></div>`:"<small>Awaiting another administrator</small>":""}</div>`).join("")||"<p>No custom rules yet.</p>",S(),t("routeEditor").hidden=t("routeBoard").hidden=!1}async function d(a,e){if(!b.inert){b.inert=!0,g.textContent="Loading payment accounts...";try{e&&await e(),m.reset(),t("merchantSetup").hidden=!0,t("routeEditor").hidden=t("routeBoard").hidden=!0,t("routeAccounts").replaceChildren(),a===0&&R(r,(await u("schools")).schools,r.value||p.getActiveProfile()?.tenantId),a<=1&&R(c,(await u("campuses")).campuses,c.value||p.getActiveProfile()?.campusId),o=await u("list"),$(),g.textContent=e?"Change recorded.":l(r)+" / "+l(c)}catch(n){g.textContent=n.message}finally{b.inert=!1}}}r.onchange=()=>d(1),c.onchange=()=>d(2),t("routeReload").onclick=()=>d(0),h.oninput=S,t("routeForm").onsubmit=a=>{a.preventDefault(),d(2,()=>u("propose",{category:h.value,institution:f.value==="institution",merchant:C.value}))},k.onclick=a=>{const{action:e,id:n}=a.target.dataset;e&&confirm(a.target.textContent+" this routing change? Existing checkouts will keep their original account.")&&d(2,()=>u(e,{id:n}))},await d(0)})();

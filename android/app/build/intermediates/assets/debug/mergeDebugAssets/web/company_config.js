(function(){"use strict";window.GGShell.mountPage({title:"Software Capabilities",activeNav:"company_config",contentHtml:`
      <article class="dash-card">
        <div class="dash-card-head">
          <h3>Software-Level Feature Flags</h3>
          <div class="table-actions-right">
            <a href="./capability_registry.html" class="pill">Capability Registry</a>
            <a href="./capability_features.html" class="pill">Capability Features</a>
            <a href="./capability_dependencies.html" class="pill">Capability Dependencies</a>
            <button id="softwareCapabilitiesRefreshBtn" type="button" class="pill">Refresh</button>
          </div>
        </div>
        <p class="msg">Define platform capabilities like in-app notifications, push, SMS, email and Bot. This is managed only by company roles.</p>

        <section class="capability-filters">
          <details id="moduleFilterBox" class="capability-module-picker">
            <summary id="moduleFilterSummary">Modules: All</summary>
            <div id="moduleFilterOptions" class="capability-module-options"></div>
          </details>
          <input id="capabilitySearchInput" type="text" placeholder="Search capability (name/code/description)..." />
          <label class="capability-changed-only">
            <input id="capabilityChangedOnlyInput" type="checkbox" />
            <span>Show changed only</span>
          </label>
        </section>

        <p id="softwareCapabilitiesStatus" class="msg"></p>
        <section id="softwareCapabilitiesPane" class="capability-module-grid"></section>
      </article>
    `});const h=document.getElementById("softwareCapabilitiesPane"),E=document.getElementById("softwareCapabilitiesStatus"),H=document.getElementById("softwareCapabilitiesRefreshBtn"),G=document.getElementById("capabilitySearchInput"),k=document.getElementById("capabilityChangedOnlyInput"),S=document.getElementById("moduleFilterSummary"),v=document.getElementById("moduleFilterOptions");let p=[],f=!1;const w=new Map,L="Read-only access. You can view capabilities but cannot update software flags.",l=new Set;let s="all";const m=new Map,N="gg_capability_recent_changes",$="./dashboard.html";function d(e,t){E.textContent=String(e||""),E.style.color=t?"var(--message-error,#b42318)":""}function y(e){return Array.isArray(e)?e.map(t=>String(t||"").trim()).filter(Boolean):[]}function T(e){const t=String(e.featureCode||e.feature_code||"").trim(),a=String(e.featureName||e.feature_name||t).trim(),i=String(e.moduleCode||e.module_code||"GENERAL").trim().toUpperCase()||"GENERAL",n=String(e.description||"").trim(),o=y(e.relatedPermissionCodes||e.related_permission_codes);return{featureCode:t,featureName:a,moduleCode:i,description:n,allowInstitutionOverride:e.allowInstitutionOverride==null?!0:!!e.allowInstitutionOverride,isCoreCapability:e.isCoreCapability==null?!1:!!e.isCoreCapability,productEnabled:!!e.productEnabled,institutionEnabled:e.institutionEnabled==null?null:!!e.institutionEnabled,effectiveEnabled:!!e.effectiveEnabled,source:String(e.source||"PRODUCT"),productConfig:e.productConfig||e.product_config||{},institutionConfig:e.institutionConfig||e.institution_config||{},relatedPermissionCodes:o}}async function M(){w.clear();const e=await window.GGShell.getJson(window.GGShell.api("/software-capabilities/me/effective-capabilities?token="+encodeURIComponent(window.GGShell.getSessionToken())));!e||!e.ok||!Array.isArray(e.capabilities)||e.capabilities.forEach(t=>{const a=String(t.featureCode||"").trim().toUpperCase();a&&w.set(a,{hardDependencies:y(t.hardDependencies),unmetHardDependencies:y(t.unmetHardDependencies)})})}function J(){return window.GGShell.toRoleDisplayName(window.GGShell.getRoleCode())}function c(e){return String(e||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function g(){return Array.from(new Set(p.map(e=>String(e.moduleCode||"GENERAL").trim().toUpperCase()).filter(Boolean))).sort((e,t)=>e.localeCompare(t))}function F(){m.clear();try{const e=JSON.parse(localStorage.getItem(N)||"{}");if(!e||typeof e!="object")return;Object.keys(e).forEach(t=>{const a=Number(e[t]);Number.isFinite(a)&&a>0&&m.set(String(t),a)})}catch{}}function x(){try{const e={};m.forEach((t,a)=>{e[String(a)]=Number(t)}),localStorage.setItem(N,JSON.stringify(e))}catch{}}function B(){if(!g().length||s==="all"){S.textContent="Modules: All";return}if(s==="none"){S.textContent="Modules: None";return}const t=Array.from(l).sort((a,i)=>a.localeCompare(i));S.textContent=`Modules: ${t.join(", ")}`}function R(){const e=g();v.innerHTML="";const t=document.createElement("div");t.className="capability-module-quick-actions",t.innerHTML=`
      <button type="button" data-action="all">All</button>
      <button type="button" data-action="none">None</button>
    `,t.querySelectorAll("button").forEach(a=>{a.addEventListener("click",()=>{const i=a.getAttribute("data-action");l.clear(),i==="all"?(s="all",e.forEach(n=>l.add(n))):s="none",R(),b()})}),v.appendChild(t),e.forEach(a=>{const i=`moduleFilter_${a}`,n=document.createElement("label");n.className="capability-module-option",n.innerHTML=`
        <input id="${i}" type="checkbox" value="${c(a)}" />
        <span>${c(a)}</span>
      `;const o=n.querySelector("input");o.checked=s==="all"||l.has(a),o.addEventListener("change",()=>{s="custom",o.checked?l.add(a):l.delete(a),l.size===0&&(s="none"),l.size===e.length&&(s="all"),B(),b()}),v.appendChild(n)}),B()}function D(){const e=g(),t=s==="all"||l.size===e.length,a=s==="none",i=String(G.value||"").trim().toLowerCase(),n=!!k.checked;return p.filter(o=>{const r=String(o.moduleCode||"GENERAL").trim().toUpperCase();return a||!t&&!l.has(r)||n&&!m.has(String(o.featureCode||""))?!1:i?`${o.featureName||""} ${o.featureCode||""} ${o.description||""} ${r}`.toLowerCase().includes(i):!0})}function P(e){const t=new Map;return e.forEach(a=>{const i=String(a.moduleCode||"GENERAL").trim().toUpperCase();t.has(i)||t.set(i,[]),t.get(i).push(a)}),Array.from(t.entries()).sort((a,i)=>a[0].localeCompare(i[0])).map(([a,i])=>({moduleCode:a,features:i.sort((n,o)=>String(n.featureName||n.featureCode||"").localeCompare(String(o.featureName||o.featureCode||"")))}))}async function U(e,t,a){const i=await window.GGShell.putJson(window.GGShell.api("/software-capabilities/software"),{token:window.GGShell.getSessionToken(),featureCode:e,isEnabled:t});if(!i.ok)return i;const n=p.findIndex(o=>String(o.featureCode)===String(e));return n>=0&&(p[n].productEnabled=!!t,p[n].effectiveEnabled=!!t,p[n].source="PRODUCT"),m.set(String(e),Date.now()),x(),a&&(a.checked=!!t,a.setAttribute("aria-label",t?"Capability enabled":"Capability disabled")),i}function q(e){const t=y(e.relatedPermissionCodes),a=w.get(String(e.featureCode||"").trim().toUpperCase())||null,i=a?y(a.hardDependencies):[],n=a?y(a.unmetHardDependencies):[],o=n.length?`<div class="capability-dependency-note capability-dependency-warn">Hard deps unmet: ${c(n.join(", "))}</div>`:i.length?`<div class="capability-dependency-note capability-dependency-ok">Hard deps: ${c(i.join(", "))}</div>`:'<div class="capability-dependency-note">No hard dependencies</div>',r=document.createElement("div");r.className="capability-feature-row";const I=t.length?`Mapped Permissions (${t.length}): ${c(t.join(", "))}`:'Mapped Permissions (0): None mapped yet. <a href="./rbac_matrix.html">Open RBAC Matrix</a>',j=e.isCoreCapability?'<span class="capability-core-badge">Core</span>':"";r.innerHTML=`
      <div class="capability-feature-meta">
        <div class="capability-feature-name">${c(e.featureName||e.featureCode)} ${j}</div>
        <div class="capability-feature-code">${c(e.featureCode)}</div>
        <div class="capability-feature-desc">${c(e.description||"")}</div>
        <div class="capability-feature-links ${t.length?"":"capability-feature-links-warning"}">${I}</div>
        ${o}
      </div>
      <div class="capability-feature-actions">
        <span class="capability-saving hidden">Saving...</span>
        <label class="capability-toggle-wrap" title="${f?"Toggle to save instantly":"Read only"}">
          <input type="checkbox" class="notif-toggle capability-toggle" ${e.productEnabled?"checked":""} ${f?"":"disabled"} />
        </label>
        ${e.isCoreCapability?'<span class="context-meta">Core capability: disable blocked.</span>':""}
      </div>
    `;const u=r.querySelector(".capability-toggle"),_=r.querySelector(".capability-saving");return window.GGShell.applyReadOnlyState(u,!f,L),u.addEventListener("change",async()=>{if(window.GGShell.denyIfReadOnly(!f,z=>d(z,!0),L))return;const C=u.checked;if(!C&&e.isCoreCapability){u.checked=!0,d(`${e.featureCode} is a core capability and cannot be disabled.`,!0);return}u.disabled=!0,r.classList.add("is-saving"),_.classList.remove("hidden"),d(`Saving ${e.featureCode}...`);const O=await U(e.featureCode,C,u);if(u.disabled=!1,r.classList.remove("is-saving"),_.classList.add("hidden"),!O.ok)return u.checked=!C,d(O.error||`Failed to update ${e.featureCode}`,!0);d(`${e.featureCode} ${C?"enabled":"disabled"}.`),await M(),b()}),r}function b(){const e=D(),t=P(e);if(h.innerHTML="",!t.length){h.innerHTML='<section class="policy-row"><div class="policy-head">No capabilities found for selected filters.</div></section>';return}t.forEach(a=>{const i=document.createElement("article");i.className="dash-card capability-module-card",i.innerHTML=`
        <div class="dash-card-head">
          <h3>${c(a.moduleCode)}</h3>
          <span class="pill">${a.features.length}</span>
        </div>
        <div class="capability-feature-list"></div>
      `;const n=i.querySelector(".capability-feature-list");a.features.forEach(o=>n.appendChild(q(o))),h.appendChild(i)})}async function A(){d("Loading software capabilities...");const e=window.GGShell.getSessionToken(),t=await window.GGShell.getJson(window.GGShell.api("/software-capabilities?token="+encodeURIComponent(e)));if(!t.ok){if(h.innerHTML="",String(t.error||"").toLowerCase().includes("not allowed")||String(t.error||"").toLowerCase().includes("not authorized")){window.location.href=$;return}return d(t.error||"Failed to load software capabilities",!0)}if(p=Array.isArray(t.capabilities)?t.capabilities.map(T).filter(a=>a.featureCode):[],await M(),f=!!t.canManageSoftware,!f){window.location.href=$;return}s="all",l.clear(),g().forEach(a=>l.add(a)),R(),b(),d("Loaded.")}H.addEventListener("click",A),G.addEventListener("input",b),k.addEventListener("change",b),(async()=>(await window.GGShell.boot(),F(),await A()))()})();

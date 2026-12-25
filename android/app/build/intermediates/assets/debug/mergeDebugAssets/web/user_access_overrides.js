(function(){"use strict";window.GGShell.mountPage({title:"User Access Overrides",activeNav:"user_access_overrides",contentHtml:`
      <article class="dash-card">
        <div class="dash-card-head">
          <h3>User-Level Allow / Revoke Exceptions</h3>
          <button id="userOverrideRefreshBtn" type="button" class="pill">Refresh</button>
        </div>
        <div class="admin-filters">
          <input id="userOverrideSearchInput" type="text" placeholder="Search by name or mobile..." />
          <button id="userOverrideSearchBtn" type="button" class="pill">Search</button>
        </div>
        <p id="userOverrideStatus" class="msg"></p>
        <div id="userOverrideAccountsPane" class="notification-list"></div>
      </article>

      <article class="dash-card">
        <div class="dash-card-head"><h3>Selected User Overrides</h3></div>
        <div class="admin-filters">
          <input id="selectedAccountIdInput" type="text" placeholder="Selected account id" readonly />
          <input id="overridePermissionCodeInput" type="text" list="overridePermissionList" placeholder="Permission code (example: users.manage)" />
          <datalist id="overridePermissionList"></datalist>
          <select id="overrideEffectInput" aria-label="Permission effect">
            <option value="ALLOW">ALLOW</option>
            <option value="REVOKE">REVOKE</option>
          </select>
          <select id="overrideReasonPresetInput" aria-label="Reason for override">
            <option value="">Reason preset</option>
            <option value="Temporary support access">Temporary support access</option>
            <option value="Audit and compliance control">Audit and compliance control</option>
            <option value="Emergency access update">Emergency access update</option>
            <option value="Institution policy exception">Institution policy exception</option>
          </select>
          <input id="overrideReasonInput" type="text" placeholder="Reason (required)" />
          <select id="overrideValidityPresetInput" aria-label="Override duration">
            <option value="none">No expiry</option>
            <option value="1d">1 day</option>
            <option value="7d">7 days</option>
            <option value="30d">30 days</option>
            <option value="custom">Custom date/time</option>
          </select>
          <input id="overrideValidUntilInput" type="datetime-local" style="display:none;" />
          <button id="applyUserOverrideBtn" type="button" class="pill">Apply</button>
        </div>
        <div class="table-wrap">
          <table class="entity-table">
            <thead>
              <tr>
                <th>Permission</th>
                <th>Effect</th>
                <th>Reason</th>
                <th>Valid From</th>
                <th>Valid Until</th>
              </tr>
            </thead>
            <tbody id="userOverrideTableBody"></tbody>
          </table>
        </div>
      </article>

      <article class="dash-card">
        <div class="dash-card-head"><h3>Effective Access Preview</h3></div>
        <div class="admin-filters">
          <input id="accessPreviewSearchInput" type="text" placeholder="Filter preview by permission/module/source..." />
        </div>
        <p id="accessPreviewMeta" class="msg"></p>
        <div class="table-wrap">
          <table class="entity-table">
            <thead>
              <tr>
                <th>Permission</th>
                <th>Role Baseline</th>
                <th>Institution RBAC</th>
                <th>User Override</th>
                <th>Final</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody id="accessPreviewTableBody"></tbody>
          </table>
        </div>
      </article>
    `});const A=document.getElementById("userOverrideStatus"),L=document.getElementById("userOverrideRefreshBtn"),E=document.getElementById("userOverrideSearchInput"),G=document.getElementById("userOverrideSearchBtn"),c=document.getElementById("userOverrideAccountsPane"),h=document.getElementById("selectedAccountIdInput"),C=document.getElementById("overridePermissionCodeInput"),M=document.getElementById("overridePermissionList"),T=document.getElementById("overrideEffectInput"),f=document.getElementById("overrideReasonPresetInput"),p=document.getElementById("overrideReasonInput"),v=document.getElementById("overrideValidityPresetInput"),m=document.getElementById("overrideValidUntilInput"),N=document.getElementById("applyUserOverrideBtn"),O=document.getElementById("userOverrideTableBody"),P=document.getElementById("accessPreviewSearchInput"),b=document.getElementById("accessPreviewMeta"),R=document.getElementById("accessPreviewTableBody");let l=[],g=[];const U={COMPANY_CEO:1e3,COMPANY_ASSOCIATE:900,CHAIRMAN_FOUNDER:800,SUPER_ADMIN:700,CAMPUS_ADMIN:600,PRINCIPAL:500,VICE_PRINCIPAL:450,HR_ADMIN:420,TEACHER:400,PARENT:300,STUDENT:200,USER:100};function o(t,n){A.textContent=String(t||""),A.style.color=n?"var(--message-error,#b42318)":""}function i(t){return String(t||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function S(t){return Number(U[String(t||"").trim().toUpperCase()]||10)}function $(){const t=window.GGShell.getActiveProfile?window.GGShell.getActiveProfile():null,n=Array.isArray(t&&t.roleCodes)?t.roleCodes:[],e=String(window.GGShell.getRoleCode?window.GGShell.getRoleCode():"").trim();return Array.from(new Set(n.concat(e?[e]:[]).map(r=>String(r||"").trim().toUpperCase()).filter(Boolean)))}function x(t){const n=$(),r=(Array.isArray(t)?t.map(a=>String(a||"").trim().toUpperCase()).filter(Boolean):[]).reduce((a,u)=>Math.max(a,S(u)),0);if(n.includes("COMPANY_CEO"))return!0;if(n.includes("COMPANY_ASSOCIATE"))return r<S("COMPANY_ASSOCIATE");const s=n.reduce((a,u)=>Math.max(a,S(u)),0);return r<s}function I(t){const n=Array.isArray(t)?t:[];if(!n.length){O.innerHTML='<tr><td colspan="5">No overrides for selected account.</td></tr>';return}O.innerHTML=n.map(e=>`
      <tr>
        <td>${i(e.permissionCode)}</td>
        <td>${i(e.effect)}</td>
        <td>${i(e.reason||"-")}</td>
        <td>${i(e.validFrom||"-")}</td>
        <td>${i(e.validUntil||"-")}</td>
      </tr>
    `).join("")}function k(t){const n=Array.from(new Set((Array.isArray(t)?t:[]).map(e=>String(e.permissionCode||"").trim()).filter(Boolean))).sort((e,r)=>e.localeCompare(r));M.innerHTML=n.map(e=>`<option value="${i(e)}"></option>`).join("")}function y(){const t=String(P.value||"").trim().toLowerCase(),n=l.filter(e=>t?`${e.permissionCode} ${e.permissionName} ${e.moduleCode} ${e.source} ${e.userOverride||""}`.toLowerCase().includes(t):!0);if(!n.length){R.innerHTML='<tr><td colspan="6">No preview rows found.</td></tr>';return}R.innerHTML=n.map(e=>`
      <tr>
        <td>
          <strong>${i(e.permissionName||e.permissionCode)}</strong>
          <div class="context-meta">${i(e.permissionCode)} • ${i(e.moduleCode)}</div>
        </td>
        <td>${e.roleAllowed?"ALLOWED":"BLOCKED"}</td>
        <td>${i(e.institutionOverride||"-")}</td>
        <td>${i(e.userOverride||"-")}</td>
        <td><strong>${e.finalAllowed?"ALLOWED":"BLOCKED"}</strong></td>
        <td>${i(e.source)}</td>
      </tr>
    `).join("")}function D(t){const n=Array.isArray(t)?t:[];if(!n.length){c.innerHTML='<section class="policy-row"><div class="policy-head">No users found.</div></section>';return}c.innerHTML="",n.forEach(e=>{const r=x(e.roles||[]),s=document.createElement("section");s.className="policy-row",s.innerHTML=`
        <div class="policy-head">${i(e.displayName)} <span class="context-meta">(${i(e.mobile)})</span></div>
        <div class="context-meta">Account: ${i(e.accountId)} • Roles: ${i((e.roles||[]).join(", ")||"-")}</div>
        <div class="policy-form">
          <button type="button" class="choose-btn ${r?"":"readonly-dither"}" ${r?"":'disabled aria-disabled="true" title="You cannot modify peer or higher roles."'}>Select</button>
          <span></span>
          <span></span>
        </div>
      `,r&&s.querySelector(".choose-btn").addEventListener("click",async()=>{h.value=String(e.accountId||""),await w()}),c.appendChild(s)})}async function w(){const t=String(h.value||"").trim();if(!t){I([]),l=[],g=[],b.textContent="",y();return}o("Loading selected account overrides and preview...");const n=window.GGShell.getSessionToken(),e=await window.GGShell.getJson(window.GGShell.api("/security/users/overrides?token="+encodeURIComponent(n)+"&accountId="+encodeURIComponent(t)));if(!e.ok)return o(e.error||"Failed to load overrides",!0);I(e.overrides||[]);const r=await window.GGShell.getJson(window.GGShell.api("/security/users/access-preview?token="+encodeURIComponent(n)+"&accountId="+encodeURIComponent(t)));if(!r.ok)return o(r.error||"Failed to load access preview",!0);l=Array.isArray(r.preview)?r.preview:[],g=Array.isArray(r.roles)?r.roles:[],k(l),y(),b.textContent=`Roles: ${g.join(", ")||"-"} • Rows: ${l.length}`,o("Loaded selected account overrides and preview.")}async function B(){const t=String(E.value||"").trim();if(!t){c.innerHTML='<section class="policy-row"><div class="policy-head">Enter search text to find users.</div></section>';return}o("Searching users...");const n=window.GGShell.getSessionToken(),e=await window.GGShell.getJson(window.GGShell.api("/security/users/search?token="+encodeURIComponent(n)+"&q="+encodeURIComponent(t)));if(!e.ok)return o(e.error||"Failed to search users",!0);D(e.accounts||[]),o("Search complete.")}async function H(){const t=String(h.value||"").trim(),n=String(C.value||"").trim(),e=String(p.value||"").trim();if(!t||!n)return o("Select user and enter permission code.",!0);if(!e)return o("Reason is required for user-level exception.",!0);const r=String(v.value||"none");let s="";if(r==="custom"){if(s=String(m.value||"").trim(),!s)return o("Select custom valid-until date/time.",!0)}else if(r!=="none"){const u=new Date,d=new Date(u.getTime());r==="1d"&&d.setDate(d.getDate()+1),r==="7d"&&d.setDate(d.getDate()+7),r==="30d"&&d.setDate(d.getDate()+30),s=d.toISOString()}o("Saving override...");const a=await window.GGShell.putJson(window.GGShell.api("/security/users/overrides"),{token:window.GGShell.getSessionToken(),accountId:t,permissionCode:n,effect:T.value,reason:e,validUntil:s||void 0});if(!a.ok)return o(a.error||"Failed to save override",!0);C.value="",p.value="",f.value="",v.value="none",m.value="",m.style.display="none",o("Override saved."),await w()}L.addEventListener("click",w),G.addEventListener("click",B),E.addEventListener("keydown",t=>{t.key==="Enter"&&B()}),f.addEventListener("change",()=>{const t=String(f.value||"").trim();t&&!String(p.value||"").trim()&&(p.value=t)}),v.addEventListener("change",()=>{m.style.display=v.value==="custom"?"":"none"}),P.addEventListener("input",y),N.addEventListener("click",H),(async()=>(await window.GGShell.boot(),c.innerHTML='<section class="policy-row"><div class="policy-head">Search users to apply access exceptions.</div></section>',I([]),y()))()})();

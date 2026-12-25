(function(){"use strict";const l=String(document.body.getAttribute("data-page-title")||"Module"),c=String(document.body.getAttribute("data-active-nav")||""),p=String(document.body.getAttribute("data-page-desc")||"Dedicated page created. Module-specific UI/API implementation is next."),u={students:{endpoint:"/students",moduleCode:"students",manageLabel:"Add / Edit Students"},attendance:{endpoint:"/attendance",moduleCode:"attendance",manageLabel:"Run Attendance Operations"},timetable_exams:{endpoint:"/academics",moduleCode:"academics",manageLabel:"Update Timetable / Exams"},fees_collections:{endpoint:"/fees",moduleCode:"fees",manageLabel:"Manage Fee Records"},transport:{endpoint:"/transport",moduleCode:"transport",manageLabel:"Manage Transport"},staff_settings:{endpoint:"/hr-staff",moduleCode:"hr-staff",manageLabel:"Manage Staff Settings"},salary_settings:{endpoint:"/hr-staff",moduleCode:"hr-staff",manageLabel:"Manage Salary Settings"},payroll_processing:{endpoint:"/hr-staff",moduleCode:"hr-staff",manageLabel:"Run Payroll Processing"},notifications_communication:{endpoint:"/notifications/status",moduleCode:"notifications",manageLabel:"Manage Notification Policies"}};function t(e){return String(e||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function f(){const e=u[c]||null,i=e?e.endpoint:"",n=e?e.moduleCode:c||"module",o=e?e.manageLabel:"Manage",b=`View-only access for ${l}.`;return`
      <article class="dash-card">
        <div class="dash-card-head">
          <h3>${t(l)}</h3>
          <span id="moduleAccessBadge" class="pill">Loading...</span>
        </div>
        <p class="msg">${t(p)}</p>
        <div class="admin-filters">
          <input id="moduleApiEndpointInput" aria-label="API endpoint" type="text" value="${t(i||"No API mapped")}" readonly />
          <input id="moduleApiCodeInput" aria-label="Module code" type="text" value="${t(n)}" readonly />
          <button id="moduleStatusRefreshBtn" type="button" class="pill">Refresh Access</button>
          <button id="moduleManageActionBtn" type="button" class="pill">${t(o)}</button>
        </div>
        <p id="moduleAccessStatus" class="msg"></p>
      </article>
      <article class="dash-card">
        <div class="dash-card-head"><h3>Access Guidance</h3></div>
        <div class="context-meta">This page now validates backend access for ${t(n)} before enabling management actions.</div>
        <div class="context-meta">If user has only view permission, modify action remains visible but disabled (dithered).</div>
        <div class="context-meta">Read-only message: ${t(b)}</div>
      </article>
    `}window.GGShell.mountPage({title:l,activeNav:c,contentHtml:f()});const s=document.getElementById("moduleAccessBadge"),m=document.getElementById("moduleAccessStatus"),y=document.getElementById("moduleStatusRefreshBtn"),d=document.getElementById("moduleManageActionBtn"),r=`View-only access for ${l}.`;function a(e,i){m.textContent=String(e||""),m.style.color=i?"var(--message-error,#b42318)":""}async function g(){const e=u[c]||null;if(!e||!e.endpoint)return s.textContent="No API",window.GGShell.applyReadOnlyState(d,!0,"No backend API mapping configured for this page."),a("No module API mapping configured yet for this page.",!0);a("Loading module access...");const i=window.GGShell.getSessionToken(),n=await window.GGShell.getJson(window.GGShell.api(`${e.endpoint}?token=`+encodeURIComponent(i)));if(!n.ok)return s.textContent="Denied",s.style.color="var(--message-error,#7d2e2e)",window.GGShell.applyReadOnlyState(d,!0,r),a(n.error||"Unable to load module access",!0);const o=!!n.canManage;s.textContent=o?"Manage":"View Only",s.style.color=o?"var(--message-success,#1d5f35)":"var(--message-error,#7d2e2e)",window.GGShell.applyReadOnlyState(d,!o,r),a(o?"Manage access available.":"View-only access: modify actions are disabled.")}d.addEventListener("click",()=>{window.GGShell.denyIfReadOnly(d.disabled,e=>a(e,!0),r)||a("Manage action scaffold ready. Module-specific CRUD flow is next.")}),y.addEventListener("click",g),(async()=>(await window.GGShell.boot(),await g()))()})();

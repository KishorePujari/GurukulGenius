(function(){"use strict";window.GGShell.mountPage({title:"Dashboard",activeNav:"dashboard",contentHtml:`


      <section id="dashboardTabPane">
        <section id="roleHome" aria-label="My dashboard"></section>
        <section id="dashSubAttendancePane" class="dashboard-subpane hidden">
          <article class="dash-card ad-shell">
            <div class="dash-card-head">
              <h3>Attendance Insights</h3>
              <div class="ad-head-actions">
                <span id="adProgressChip" class="pill">Syncing...</span>
                <button id="adRefreshBtn" type="button" class="pill">Refresh</button>
              </div>
            </div>

            <div class="ad-filters admin-filters">
              <label><span>Institution</span><select id="adInstitutionInput"></select></label>
              <label><span>Campus</span><select id="adCampusInput"></select></label>
              <label><span>Month</span><input id="adMonthInput" type="month" /></label>
              <label><span>&nbsp;</span><button id="adLoadBtn" type="button" class="pill">Load Analytics</button></label>
            </div>

            <div class="ad-kpis" id="adKpis">
              <article class="ad-kpi-card"><span>Avg Compliance</span><strong id="adAvgCompliance">0%</strong><small>Across teachers</small></article>
              <article class="ad-kpi-card"><span>Expected Entries</span><strong id="adExpectedPeriods">0</strong><small>Monthly expected</small></article>
              <article class="ad-kpi-card"><span>Marked Entries</span><strong id="adActualPeriods">0</strong><small>Monthly recorded</small></article>
              <article class="ad-kpi-card"><span>Teachers Covered</span><strong id="adTeachersCovered">0</strong><small>With section assignment</small></article>
            </div>
            <p id="adMissingStaff" class="msg" hidden></p>

            <div class="ad-charts-grid">
              <article class="ad-chart-card ad-chart-donut">
                <h4>Overall Completion</h4>
                <div class="ad-donut-wrap">
                  <svg id="adDonutSvg" viewBox="0 0 180 180" aria-hidden="true">
                    <circle class="ad-donut-track" cx="90" cy="90" r="68"></circle>
                    <circle id="adDonutProgress" class="ad-donut-progress" cx="90" cy="90" r="68"></circle>
                  </svg>
                  <div class="ad-donut-center">
                    <strong id="adDonutPercent">0%</strong>
                    <span id="adDonutMeta">0 / 0</span>
                  </div>
                </div>
              </article>

              <article class="ad-chart-card ad-chart-trend">
                <h4>Teacher Compliance Trend</h4>
                <svg id="adTrendSvg" viewBox="0 0 520 220" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="adTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stop-color="rgba(46,112,221,0.36)"></stop>
                      <stop offset="100%" stop-color="rgba(46,112,221,0.02)"></stop>
                    </linearGradient>
                  </defs>
                  <path id="adTrendArea" class="ad-trend-area" d=""></path>
                  <path id="adTrendPath" class="ad-trend-path" d=""></path>
                  <g id="adTrendDots" class="ad-trend-dots"></g>
                </svg>
                <div id="adTrendLabels" class="ad-trend-labels"></div>
              </article>

              <article class="ad-chart-card ad-chart-bars">
                <h4>Top Compliance Ranking</h4>
                <div id="adBarChart" class="ad-bar-chart"></div>
              </article>
            </div>

            <div class="table-wrap">
              <table class="entity-table" id="adRowsTable">
                <thead><tr><th>Staff</th><th>Code</th><th>Expected</th><th>Marked</th><th>Marked Days</th><th>Compliance</th></tr></thead>
                <tbody><tr><td colspan="6">Loading...</td></tr></tbody>
              </table>
            </div>
            <p id="adStatus" class="msg">Loading attendance insights...</p>
          </article>
        </section>

      </section>

      <section id="tasksTabPane" class="dash-card hidden">
        <div class="dash-card-head"><h2>Today's Work</h2><button id="tasksLoadBtn" type="button" class="pill">Refresh</button></div>
        <div id="dailyActions"></div>
        <div id="tasksListWrap"></div>
        <p id="tasksStatus" class="msg" role="status"></p>
      </section>
    `}),(async()=>{if(await window.GGShell.boot(),!window.GGShell.canOpen("dashboard"))return;const K=document.getElementById("dashboardTabBtn"),X=document.getElementById("tasksTabBtn"),Z=document.getElementById("dashboardTabPane"),tt=document.getElementById("tasksTabPane"),R=document.getElementById("tasksLoadBtn"),S=document.getElementById("tasksListWrap"),F=document.getElementById("tasksStatus"),et=document.getElementById("dashSubAttendancePane"),w=document.getElementById("adInstitutionInput"),E=document.getElementById("adCampusInput"),L=document.getElementById("adMonthInput"),M=document.getElementById("adLoadBtn"),D=document.getElementById("adRefreshBtn"),at=document.getElementById("adProgressChip"),U=document.getElementById("adStatus"),nt=document.getElementById("adRowsTable"),st=document.getElementById("adAvgCompliance"),ot=document.getElementById("adExpectedPeriods"),it=document.getElementById("adActualPeriods"),dt=document.getElementById("adTeachersCovered"),$=document.getElementById("adDonutProgress"),rt=document.getElementById("adDonutPercent"),ct=document.getElementById("adDonutMeta"),O=document.getElementById("adMissingStaff"),At=document.getElementById("adTrendSvg"),y=document.getElementById("adTrendPath"),H=document.getElementById("adTrendArea"),q=document.getElementById("adTrendDots"),z=document.getElementById("adTrendLabels"),_=document.getElementById("adBarChart"),o={institutionId:"",campusId:"",month:C(new Date),institutions:[],campuses:[],rows:[]};function u(e,t){F.textContent=String(e||""),F.style.color=t?"var(--message-error,#b42318)":""}function P(e,t){U.textContent=String(e||""),U.style.color=t?"var(--message-error,#b42318)":""}function lt(e){const t=e==="tasks";window.GGShell.selectTopTab(e),Z.classList.toggle("hidden",t),tt.classList.toggle("hidden",!t)}function c(e){return String(e||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function ut(e){if(e==="STUDENT_LEAVE_APPROVALS")return"./attendance_leaves.html?status=PENDING";if(e==="MY_PROFILE_COMPLETION")return"./personal_settings.html?source=tasks&focus=profile";const t=String(e||"").trim().toUpperCase();return t==="QUALIFICATION_APPROVALS"||t==="EXPERIENCE_APPROVALS"?"./workflow_approvals.html?source=tasks&status=PENDING":t==="LEAVE_APPROVALS"?"./leave_policy.html?source=tasks&requestStatus=PENDING":t==="MY_QUALIFICATION_REQUESTS"||t==="MY_EXPERIENCE_REQUESTS"||t==="MY_LEAVE_REQUESTS"?t==="MY_LEAVE_REQUESTS"?"./personal_settings.html?source=tasks&focus=leave":"./personal_settings.html?source=tasks&focus=workflow":"./dashboard.html"}function pt(e){const t=String(e||"").trim();if(!t)return"-";const a=new Date(t);return Number.isFinite(a.getTime())?a.toLocaleDateString():"-"}function ht(e){const t=String(e||"LOW").toUpperCase();return`<span class="task-priority-chip ${t==="HIGH"?"high":t==="MEDIUM"?"medium":"low"}">${c(t)}</span>`}function C(e){const t=e instanceof Date?e:new Date,a=t.getFullYear(),s=String(t.getMonth()+1).padStart(2,"0");return`${a}-${s}`}function I(e,t,a){if(!e)return;const s=Number(t)||0,d=Number(String(e.dataset.val||"0"))||0,i=s-d,r=680,h=performance.now();function f(l){const m=Math.min(1,(l-h)/r),b=1-Math.pow(1-m,3),k=d+i*b;e.textContent=a?a(k):String(Math.round(k)),m<1?requestAnimationFrame(f):e.dataset.val=String(s)}requestAnimationFrame(f)}function G(e){const t=Number(e)||0;return Math.abs(t)>=1e6?`${(t/1e6).toFixed(1)}M`:Math.abs(t)>=1e3?`${(t/1e3).toFixed(1)}k`:String(Math.round(t))}function B(e){at.textContent=String(e||"Ready")}function V(e,t,a,s){if(!e)return;const d=Array.isArray(t)?t:[],i=[`<option value="">${c(s)}</option>`].concat(d.map(r=>`<option value="${c(r.id)}">${c(r.name)}</option>`));e.innerHTML=i.join(""),a&&d.some(r=>r.id===a)&&(e.value=a)}function p(e,t){const a=Number(e&&e[t]);return Number.isFinite(a)?a:0}function mt(e){const t=nt.querySelector("tbody");if(!e.length){t.innerHTML='<tr><td colspan="6">No attendance compliance rows found for selected month.</td></tr>';return}t.innerHTML=e.map(a=>{const s=p(a,"compliance_percent");return`<tr>
          <td>${c(a.full_name||"-")}</td>
          <td>${c(a.employee_code||"-")}</td>
          <td>${c(a.expected_periods||0)}</td>
          <td>${c(a.actual_periods||0)}</td>
          <td>${c(a.marked_days||0)}</td>
          <td><span class="pill">${s.toFixed(1)}%</span></td>
        </tr>`}).join("")}function gt(e){if(!e.length){_.innerHTML='<div class="ad-empty">No ranking data</div>';return}const t=[...e].sort((a,s)=>p(s,"compliance_percent")-p(a,"compliance_percent")).slice(0,6);_.innerHTML=t.map(a=>{const s=Math.max(0,Math.min(100,p(a,"compliance_percent")));return`<div class="ad-bar-item">
          <div class="ad-bar-label">${c(a.full_name||"Teacher")}</div>
          <div class="ad-bar-track"><div class="ad-bar-fill" style="--w:${s}%"></div></div>
          <div class="ad-bar-value">${s.toFixed(1)}%</div>
        </div>`}).join(""),requestAnimationFrame(()=>{_.querySelectorAll(".ad-bar-fill").forEach(a=>a.classList.add("animate"))})}function ft(e){const t=[...e].sort((n,g)=>p(n,"compliance_percent")-p(g,"compliance_percent")).slice(0,8).map(n=>({shortName:String(n.full_name||"N/A").split(" ")[0].slice(0,8),value:Math.max(0,Math.min(100,p(n,"compliance_percent")))}));if(!t.length){y.setAttribute("d",""),H.setAttribute("d",""),q.innerHTML="",z.innerHTML='<span class="ad-empty">No trend data</span>';return}const a=520,s=220,d=20,i=500,r=20,h=190,f=t.length>1?(i-d)/(t.length-1):0,l=t.map((n,g)=>{const v=d+g*f,A=h-n.value/100*(h-r);return{...n,x:v,y:A}}),m=l.map((n,g)=>`${g===0?"M":"L"}${n.x.toFixed(2)} ${n.y.toFixed(2)}`).join(" "),b=`${m} L ${l[l.length-1].x.toFixed(2)} ${s} L ${l[0].x.toFixed(2)} ${s} Z`;y.setAttribute("d",m),H.setAttribute("d",b);const k=y.getTotalLength();y.style.strokeDasharray=String(k),y.style.strokeDashoffset=String(k),requestAnimationFrame(()=>{y.classList.add("animate"),y.style.strokeDashoffset="0"}),q.innerHTML=l.map(n=>`<circle cx="${n.x.toFixed(2)}" cy="${n.y.toFixed(2)}" r="4.2"></circle>`).join(""),z.innerHTML=l.map(n=>`<span title="${c(n.shortName)}: ${n.value.toFixed(1)}%">${c(n.shortName)}</span>`).join("")}function kt(e,t){const a=t>0?e/t*100:0,s=Math.max(0,Math.min(100,a)),i=2*Math.PI*68;$.style.strokeDasharray=`${i} ${i}`,$.style.strokeDashoffset=String(i),requestAnimationFrame(()=>{$.style.strokeDashoffset=String(i*(1-s/100))}),I(rt,s,r=>`${r.toFixed(1)}%`),ct.textContent=`${G(e)} / ${G(t)}`}function j(e){const t=e.reduce((i,r)=>i+p(r,"expected_periods"),0),a=e.reduce((i,r)=>i+p(r,"actual_periods"),0),s=e.length,d=t>0?a/t*100:0;I(st,d,i=>`${i.toFixed(1)}%`),I(ot,t,i=>G(i)),I(it,a,i=>G(i)),I(dt,s,i=>String(Math.round(i))),kt(a,t),ft(e),gt(e),mt(e)}async function yt(e){const t=window.GGShell.getActiveProfile()||{},a=String(e||o.institutionId||t.tenantId||""),s=new URLSearchParams({token:window.GGShell.getSessionToken()});a&&s.set("institutionId",a);const d=await window.GGShell.getJson(window.GGShell.api("/attendance/lookups?"+s.toString()));if(!d.ok)return d;o.institutions=Array.isArray(d.institutions)?d.institutions:[],o.campuses=Array.isArray(d.campuses)?d.campuses:[],o.institutionId=String(d.institutionId||a||""),V(w,o.institutions,o.institutionId,"All Institutions"),o.institutionId=window.GGShell.selectContext(w);const i=o.campusId;return V(E,o.campuses,i,"All Campuses"),o.campusId=window.GGShell.selectContext(E),{ok:!0}}async function Q(e=!1){P("Loading attendance analytics..."),B("Syncing...");const t=new URLSearchParams({token:window.GGShell.getSessionToken()});o.institutionId&&t.set("institutionId",o.institutionId),o.campusId&&t.set("campusId",o.campusId),o.month&&t.set("month",o.month),e&&t.set("refresh","1");const a=await window.GGShell.getJson(window.GGShell.api("/attendance/compliance?"+t.toString()));if(!a.ok){B("Failed"),P(a.error||"Unable to load attendance compliance",!0),j([]);return}o.rows=Array.isArray(a.rows)?a.rows:[],j(o.rows);const s=Number(a.diagnostics?.unmappedActors||0);O.hidden=!s,O.textContent=s?s+" attendance "+(s===1?"session has":"sessions have")+" no staff member recorded.":"";const d=o.rows.length?`Updated ${o.rows.length} teacher row(s)`:"No compliance rows";B(d),P(`Attendance analytics ready for ${c(a.month||o.month)}.`)}async function x(e=!1){M.disabled=!0,D.disabled=!0;try{const t=await yt(o.institutionId);if(!t.ok){P(t.error||"Unable to load attendance lookups",!0),B("Failed");return}await Q(e)}finally{M.disabled=!1,D.disabled=!1}}async function N(e,t,a){const s=window.GGShell.getActiveProfile()||{},d={token:window.GGShell.getSessionToken(),institutionId:String(s.tenantId||""),taskType:String(e||""),action:String(t||"")};return a&&(d.snoozeUntil=a),await window.GGShell.postJson(window.GGShell.api("/hr-staff/tasks/state"),d)}function bt(){S.querySelectorAll('button[data-task-action="done"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;u("Marking task done...");const a=await N(t,"DONE");if(!a.ok)return u(a.error||"Unable to mark task done",!0);await T()})}),S.querySelectorAll('button[data-task-action="snooze"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;const a=new Date;a.setDate(a.getDate()+2),u("Snoozing task for 2 days...");const s=await N(t,"SNOOZE",a.toISOString());if(!s.ok)return u(s.error||"Unable to snooze task",!0);await T()})}),S.querySelectorAll('button[data-task-action="reset"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;u("Restoring task...");const a=await N(t,"RESET");if(!a.ok)return u(a.error||"Unable to restore task",!0);await T()})})}let W=0;async function T(){const e=++W,t=window.GGShell,a=t.getActiveProfile(),s=["PARENT","STUDENT","VENDOR","ALUMNI_USER"].includes(a.roleCode);if(S.replaceChildren(),u("Loading tasks..."),s){u("");return}const d=async(n,g={})=>{const v=new URLSearchParams({institutionId:a.tenantId,...g});return fetch(t.api(n+"?"+v),{cache:"no-store",headers:{Authorization:"Bearer "+t.getSessionToken()}}).then(A=>A.json()).catch(()=>({ok:!1}))},[i,r]=await Promise.all([d("/hr-staff/tasks"),t.canOpen("attendance_leaves")?d("/attendance/leaves",{status:"PENDING",pageSize:"5"}):null]);if(e!==W||a.profileId!==t.getActiveProfile()?.profileId)return;const h=(i.ok&&Array.isArray(i.rows)?i.rows:[]).filter(n=>!n.isApprovalTask||t.canOpen(n.taskType==="LEAVE_APPROVALS"?"leave_policy":"workflow_approvals"));r?.ok&&r.canReview&&r.total>0&&h.unshift({taskType:"STUDENT_LEAVE_APPROVALS",label:r.total+" student leave requests",priority:"HIGH",isApprovalTask:!0});const f=n=>{const g=ut(n.taskType),v=String(n.taskType||""),A=!!n.done,J=Date.parse(n.snoozedUntil)>Date.now(),St=A||J?`<button type="button" class="pill" data-task-action="reset" data-task-type="${c(v)}">Reset</button>`:n.canMarkDone||n.canSnooze?`<button type="button" class="pill" data-task-action="done" data-task-type="${c(v)}">Done</button>${n.canSnooze?`<button type="button" class="pill" data-task-action="snooze" data-task-type="${c(v)}">Snooze 2d</button>`:""}`:'<span class="task-muted">Auto</span>';return`<article class="work-line"><strong>${`${c(n.label||n.taskType||"-")}${A?' <span class="task-muted">(Done)</span>':""}${J?` <span class="task-muted">(Snoozed until ${c(pt(n.snoozedUntil))})</span>`:""}`}</strong>${ht(n.priority)}
            <a class="pill" href="${g}" aria-label="Open ${c(n.label)}">${n.isApprovalTask?"Review":"Open"}</a>
            ${n.isApprovalTask?"":St}</article>`},l=h.filter(n=>n.isApprovalTask),m=h.filter(n=>!n.isApprovalTask&&n.visible!==!1),b=h.filter(n=>!n.isApprovalTask&&n.visible===!1);S.innerHTML=(l.length?"<h3>Approvals</h3>"+l.map(f).join(""):"")+(m.length?"<h3>My tasks</h3>"+m.map(f).join(""):"")+(b.length?"<details><summary>Done or snoozed ("+b.length+")</summary>"+b.map(f).join("")+"</details>":""),bt();const k=!i.ok||r&&!r.ok;u(k?"Some tasks could not be loaded. Refresh to retry.":m.length||l.length?"":"No pending tasks.",!!k)}function vt(){L.value=o.month,w.addEventListener("change",async()=>{o.institutionId=String(w.value||""),o.campusId="",await x()}),E.addEventListener("change",()=>{o.campusId=String(E.value||"")}),L.addEventListener("change",()=>{o.month=String(L.value||C(new Date))}),M.addEventListener("click",async()=>{o.campusId=String(E.value||""),o.month=String(L.value||C(new Date)),await Q()}),D.addEventListener("click",()=>x(!0))}function Y(){const e=location.hash==="#tasks";lt(e?"tasks":"dashboard"),e&&!window.GGShell.networkUnavailable()&&T()}K.addEventListener("click",()=>{location.hash="dashboard"}),X.addEventListener("click",()=>{location.hash="tasks"}),window.addEventListener("hashchange",Y),Y(),window.GGShell.networkUnavailable()?(R.onclick=()=>location.reload(),window.GGData?.open({activeProfile:window.GGShell.getActiveProfile(),token:window.GGShell.getSessionToken()},()=>{},S).catch(()=>{})):R.addEventListener("click",T),vt(),window.GGDashboard(document.getElementById("roleHome"),et,e=>(o.institutionId=window.GGShell.getActiveProfile().tenantId,o.campusId=e||"",x()))})()})();

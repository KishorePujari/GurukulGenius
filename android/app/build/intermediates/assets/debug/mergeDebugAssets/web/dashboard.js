(function(){"use strict";window.GGShell.mountPage({title:"Dashboard",activeNav:"dashboard",contentHtml:`


      <section id="dashboardTabPane">
        <div id="setupNext"></div>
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
        <div id="setupWork"></div>
        <div id="tasksListWrap"></div>
        <p id="tasksStatus" class="msg" role="status"></p>
      </section>
    `}),(async()=>{if(await window.GGShell.boot(),!window.GGShell.canOpen("dashboard"))return;const tt=document.getElementById("dashboardTabBtn"),et=document.getElementById("tasksTabBtn"),at=document.getElementById("dashboardTabPane"),nt=document.getElementById("tasksTabPane"),_=document.getElementById("tasksLoadBtn");if(["SUPER_ADMIN","CAMPUS_ADMIN"].includes(window.GGShell.getRoleCode())&&navigator.onLine){const e=()=>window.mountCampusSetup?.(document.getElementById("setupNext"),window.GGShell.getActiveProfile()?.tenantId,document.getElementById("setupWork"));e(),_.addEventListener("click",e)}const b=document.getElementById("tasksListWrap"),O=document.getElementById("tasksStatus"),st=document.getElementById("dashSubAttendancePane"),w=document.getElementById("adInstitutionInput"),I=document.getElementById("adCampusInput"),L=document.getElementById("adMonthInput"),D=document.getElementById("adLoadBtn"),B=document.getElementById("adRefreshBtn"),ot=document.getElementById("adProgressChip"),F=document.getElementById("adStatus"),it=document.getElementById("adRowsTable"),dt=document.getElementById("adAvgCompliance"),rt=document.getElementById("adExpectedPeriods"),ct=document.getElementById("adActualPeriods"),lt=document.getElementById("adTeachersCovered"),$=document.getElementById("adDonutProgress"),ut=document.getElementById("adDonutPercent"),pt=document.getElementById("adDonutMeta"),H=document.getElementById("adMissingStaff"),wt=document.getElementById("adTrendSvg"),y=document.getElementById("adTrendPath"),V=document.getElementById("adTrendArea"),q=document.getElementById("adTrendDots"),z=document.getElementById("adTrendLabels"),N=document.getElementById("adBarChart"),s={institutionId:"",campusId:"",month:R(new Date),institutions:[],campuses:[],rows:[]};function m(e,t){O.textContent=String(e||""),O.style.color=t?"var(--message-error,#b42318)":""}function P(e,t){F.textContent=String(e||""),F.style.color=t?"var(--message-error,#b42318)":""}function ht(e){const t=e==="tasks";window.GGShell.selectTopTab(e),at.classList.toggle("hidden",t),nt.classList.toggle("hidden",!t)}function c(e){return String(e||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function mt(e){if(e==="CIRCULAR_APPROVALS")return"./manage_circulars.html?tab=approval";if(e==="STUDENT_LEAVE_APPROVALS")return"./attendance_leaves.html?status=PENDING";if(e==="MY_PROFILE_COMPLETION")return"./personal_settings.html?source=tasks&focus=profile";const t=String(e||"").trim().toUpperCase();return t==="QUALIFICATION_APPROVALS"||t==="EXPERIENCE_APPROVALS"?"./workflow_approvals.html?source=tasks&status=PENDING":t==="LEAVE_APPROVALS"?"./leave_policy.html?source=tasks&requestStatus=PENDING":t==="MY_QUALIFICATION_REQUESTS"||t==="MY_EXPERIENCE_REQUESTS"||t==="MY_LEAVE_REQUESTS"?t==="MY_LEAVE_REQUESTS"?"./personal_settings.html?source=tasks&focus=leave":"./personal_settings.html?source=tasks&focus=workflow":""}function gt(e){const t=String(e||"").trim();if(!t)return"-";const a=new Date(t);return Number.isFinite(a.getTime())?a.toLocaleDateString():"-"}function ft(e){const t=String(e||"LOW").toUpperCase();return`<span class="task-priority-chip ${t==="HIGH"?"high":t==="MEDIUM"?"medium":"low"}">${c(t)}</span>`}function R(e){const t=e instanceof Date?e:new Date,a=t.getFullYear(),n=String(t.getMonth()+1).padStart(2,"0");return`${a}-${n}`}function E(e,t,a){if(!e)return;const n=Number(t)||0,d=Number(String(e.dataset.val||"0"))||0,i=n-d,l=680,p=performance.now();function h(u){const f=Math.min(1,(u-p)/l),v=1-Math.pow(1-f,3),k=d+i*v;e.textContent=a?a(k):String(Math.round(k)),f<1?requestAnimationFrame(h):e.dataset.val=String(n)}requestAnimationFrame(h)}function C(e){const t=Number(e)||0;return Math.abs(t)>=1e6?`${(t/1e6).toFixed(1)}M`:Math.abs(t)>=1e3?`${(t/1e3).toFixed(1)}k`:String(Math.round(t))}function G(e){ot.textContent=String(e||"Ready")}function j(e,t,a,n){if(!e)return;const d=Array.isArray(t)?t:[],i=[`<option value="">${c(n)}</option>`].concat(d.map(l=>`<option value="${c(l.id)}">${c(l.name)}</option>`));e.innerHTML=i.join(""),a&&d.some(l=>l.id===a)&&(e.value=a)}function g(e,t){const a=Number(e&&e[t]);return Number.isFinite(a)?a:0}function kt(e){const t=it.querySelector("tbody");if(!e.length){t.innerHTML='<tr><td colspan="6">No attendance compliance rows found for selected month.</td></tr>';return}t.innerHTML=e.map(a=>{const n=g(a,"compliance_percent");return`<tr>
          <td>${c(a.full_name||"-")}</td>
          <td>${c(a.employee_code||"-")}</td>
          <td>${c(a.expected_periods||0)}</td>
          <td>${c(a.actual_periods||0)}</td>
          <td>${c(a.marked_days||0)}</td>
          <td><span class="pill">${n.toFixed(1)}%</span></td>
        </tr>`}).join("")}function yt(e){if(!e.length){N.innerHTML='<div class="ad-empty">No ranking data</div>';return}const t=[...e].sort((a,n)=>g(n,"compliance_percent")-g(a,"compliance_percent")).slice(0,6);N.innerHTML=t.map(a=>{const n=Math.max(0,Math.min(100,g(a,"compliance_percent")));return`<div class="ad-bar-item">
          <div class="ad-bar-label">${c(a.full_name||"Teacher")}</div>
          <div class="ad-bar-track"><div class="ad-bar-fill" style="--w:${n}%"></div></div>
          <div class="ad-bar-value">${n.toFixed(1)}%</div>
        </div>`}).join(""),requestAnimationFrame(()=>{N.querySelectorAll(".ad-bar-fill").forEach(a=>a.classList.add("animate"))})}function vt(e){const t=[...e].sort((r,o)=>g(r,"compliance_percent")-g(o,"compliance_percent")).slice(0,8).map(r=>({shortName:String(r.full_name||"N/A").split(" ")[0].slice(0,8),value:Math.max(0,Math.min(100,g(r,"compliance_percent")))}));if(!t.length){y.setAttribute("d",""),V.setAttribute("d",""),q.innerHTML="",z.innerHTML='<span class="ad-empty">No trend data</span>';return}const a=520,n=220,d=20,i=500,l=20,p=190,h=t.length>1?(i-d)/(t.length-1):0,u=t.map((r,o)=>{const A=d+o*h,S=p-r.value/100*(p-l);return{...r,x:A,y:S}}),f=u.map((r,o)=>`${o===0?"M":"L"}${r.x.toFixed(2)} ${r.y.toFixed(2)}`).join(" "),v=`${f} L ${u[u.length-1].x.toFixed(2)} ${n} L ${u[0].x.toFixed(2)} ${n} Z`;y.setAttribute("d",f),V.setAttribute("d",v);const k=y.getTotalLength();y.style.strokeDasharray=String(k),y.style.strokeDashoffset=String(k),requestAnimationFrame(()=>{y.classList.add("animate"),y.style.strokeDashoffset="0"}),q.innerHTML=u.map(r=>`<circle cx="${r.x.toFixed(2)}" cy="${r.y.toFixed(2)}" r="4.2"></circle>`).join(""),z.innerHTML=u.map(r=>`<span title="${c(r.shortName)}: ${r.value.toFixed(1)}%">${c(r.shortName)}</span>`).join("")}function St(e,t){const a=t>0?e/t*100:0,n=Math.max(0,Math.min(100,a)),i=2*Math.PI*68;$.style.strokeDasharray=`${i} ${i}`,$.style.strokeDashoffset=String(i),requestAnimationFrame(()=>{$.style.strokeDashoffset=String(i*(1-n/100))}),E(ut,n,l=>`${l.toFixed(1)}%`),pt.textContent=`${C(e)} / ${C(t)}`}function W(e){const t=e.reduce((i,l)=>i+g(l,"expected_periods"),0),a=e.reduce((i,l)=>i+g(l,"actual_periods"),0),n=e.length,d=t>0?a/t*100:0;E(dt,d,i=>`${i.toFixed(1)}%`),E(rt,t,i=>C(i)),E(ct,a,i=>C(i)),E(lt,n,i=>String(Math.round(i))),St(a,t),vt(e),yt(e),kt(e)}async function bt(e){const t=window.GGShell.getActiveProfile()||{},a=String(e||s.institutionId||t.tenantId||""),n=new URLSearchParams({token:window.GGShell.getSessionToken()});a&&n.set("institutionId",a);const d=await window.GGShell.getJson(window.GGShell.api("/attendance/lookups?"+n.toString()));if(!d.ok)return d;s.institutions=Array.isArray(d.institutions)?d.institutions:[],s.campuses=Array.isArray(d.campuses)?d.campuses:[],s.institutionId=String(d.institutionId||a||""),j(w,s.institutions,s.institutionId,"All Institutions"),s.institutionId=window.GGShell.selectContext(w);const i=s.campusId;return j(I,s.campuses,i,"All Campuses"),s.campusId=window.GGShell.selectContext(I),{ok:!0}}async function Y(e=!1){P("Loading attendance analytics..."),G("Syncing...");const t=new URLSearchParams({token:window.GGShell.getSessionToken()});s.institutionId&&t.set("institutionId",s.institutionId),s.campusId&&t.set("campusId",s.campusId),s.month&&t.set("month",s.month),e&&t.set("refresh","1");const a=await window.GGShell.getJson(window.GGShell.api("/attendance/compliance?"+t.toString()));if(!a.ok){G("Failed"),P(a.error||"Unable to load attendance compliance",!0),W([]);return}s.rows=Array.isArray(a.rows)?a.rows:[],W(s.rows);const n=Number(a.diagnostics?.unmappedActors||0);H.hidden=!n,H.textContent=n?n+" attendance "+(n===1?"session has":"sessions have")+" no staff member recorded.":"";const d=s.rows.length?`Updated ${s.rows.length} teacher row(s)`:"No compliance rows";G(d),P(`Attendance analytics ready for ${c(a.month||s.month)}.`)}async function x(e=!1){D.disabled=!0,B.disabled=!0;try{const t=await bt(s.institutionId);if(!t.ok){P(t.error||"Unable to load attendance lookups",!0),G("Failed");return}await Y(e)}finally{D.disabled=!1,B.disabled=!1}}async function U(e,t,a){const n=window.GGShell.getActiveProfile()||{},d={token:window.GGShell.getSessionToken(),institutionId:String(n.tenantId||""),taskType:String(e||""),action:String(t||"")};return a&&(d.snoozeUntil=a),await window.GGShell.postJson(window.GGShell.api("/hr-staff/tasks/state"),d)}function At(){b.querySelectorAll('button[data-task-action="done"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;m("Marking task done...");const a=await U(t,"DONE");if(!a.ok)return m(a.error||"Unable to mark task done",!0);await T()})}),b.querySelectorAll('button[data-task-action="snooze"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;const a=new Date;a.setDate(a.getDate()+2),m("Snoozing task for 2 days...");const n=await U(t,"SNOOZE",a.toISOString());if(!n.ok)return m(n.error||"Unable to snooze task",!0);await T()})}),b.querySelectorAll('button[data-task-action="reset"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;m("Restoring task...");const a=await U(t,"RESET");if(!a.ok)return m(a.error||"Unable to restore task",!0);await T()})})}let Q=0;async function T(){const e=++Q,t=window.GGShell,a=t.getActiveProfile(),n=["PARENT","STUDENT","VENDOR","ALUMNI_USER"].includes(a.roleCode);if(b.replaceChildren(),m("Loading tasks..."),n){m("");return}const d=async(o,A={})=>{const S=new URLSearchParams({institutionId:a.tenantId,...A});return fetch(t.api(o+"?"+S),{cache:"no-store",headers:{Authorization:"Bearer "+t.getSessionToken()}}).then(M=>M.json()).catch(()=>({ok:!1}))},[i,l,p]=await Promise.all([d("/hr-staff/tasks"),t.canOpen("manage_circulars")&&["COMPANY_CEO","COMPANY_ASSOCIATE","CHAIRMAN_FOUNDER","SUPER_ADMIN","CAMPUS_ADMIN","PRINCIPAL","VICE_PRINCIPAL"].includes(a.roleCode)?d("/circulars",{bucket:"approval",pageSize:"5"}):null,t.canOpen("attendance_leaves")?d("/attendance/leaves",{status:"PENDING",pageSize:"5"}):null]);if(e!==Q||a.profileId!==t.getActiveProfile()?.profileId)return;const h=(i.ok&&Array.isArray(i.rows)?i.rows:[]).filter(o=>!o.isApprovalTask||t.canOpen(o.taskType==="LEAVE_APPROVALS"?"leave_policy":"workflow_approvals"));l?.ok&&l.total&&h.unshift({taskType:"CIRCULAR_APPROVALS",label:l.total+" circulars awaiting approval",priority:"HIGH",isApprovalTask:!0}),p?.ok&&p.canReview&&p.total>0&&h.unshift({taskType:"STUDENT_LEAVE_APPROVALS",label:p.total+" student leave requests",priority:"HIGH",isApprovalTask:!0});const u=o=>{const A=mt(o.taskType),S=String(o.taskType||""),M=!!o.done,K=Date.parse(o.snoozedUntil)>Date.now(),Et=M||K?`<button type="button" class="pill" data-task-action="reset" data-task-type="${c(S)}">Reset</button>`:(o.canMarkDone?`<button type="button" class="pill" data-task-action="done" data-task-type="${c(S)}">Done</button>`:"")+(o.canSnooze?`<button type="button" class="pill" data-task-action="snooze" data-task-type="${c(S)}">Snooze 2 days</button>`:""),X=c(o.label||(o.isApprovalTask?"Pending approval":"Task")),Tt=`${X}${M?' <span class="task-muted">(Done)</span>':""}${K?` <span class="task-muted">(Snoozed until ${c(gt(o.snoozedUntil))})</span>`:""}`,Z=o.isApprovalTask?"Review":"Open";return`<article class="work-line"><strong>${Tt}</strong>${ft(o.priority)}
            ${A?`<a class="pill" href="${A}" aria-label="${Z} ${X}">${Z}</a>`:""}
            ${o.isApprovalTask?"":Et}</article>`},f=h.filter(o=>o.isApprovalTask),v=h.filter(o=>!o.isApprovalTask&&o.visible!==!1),k=h.filter(o=>!o.isApprovalTask&&o.visible===!1);b.innerHTML=(f.length?"<h3>Approvals</h3>"+f.map(u).join(""):"")+(v.length?"<h3>My tasks</h3>"+v.map(u).join(""):"")+(k.length?"<details><summary>Done or snoozed ("+k.length+")</summary>"+k.map(u).join("")+"</details>":""),At();const r=!i.ok||p&&!p.ok;m(r?"Some tasks could not be loaded. Refresh to retry.":v.length||f.length?"":"No pending tasks.",!!r)}function It(){L.value=s.month,w.addEventListener("change",async()=>{s.institutionId=String(w.value||""),s.campusId="",await x()}),I.addEventListener("change",()=>{s.campusId=String(I.value||"")}),L.addEventListener("change",()=>{s.month=String(L.value||R(new Date))}),D.addEventListener("click",async()=>{s.campusId=String(I.value||""),s.month=String(L.value||R(new Date)),await Y()}),B.addEventListener("click",()=>x(!0))}function J(){const e=location.hash==="#tasks";ht(e?"tasks":"dashboard"),e&&!window.GGShell.networkUnavailable()&&T()}tt.addEventListener("click",()=>{location.hash="dashboard"}),et.addEventListener("click",()=>{location.hash="tasks"}),window.addEventListener("hashchange",J),J(),window.GGShell.networkUnavailable()?(_.onclick=()=>location.reload(),window.GGData?.open({activeProfile:window.GGShell.getActiveProfile(),token:window.GGShell.getSessionToken()},()=>{},b).catch(()=>{})):_.addEventListener("click",T),It(),window.GGDashboard(document.getElementById("roleHome"),st,e=>(s.institutionId=window.GGShell.getActiveProfile().tenantId,s.campusId=e||"",x()))})()})();

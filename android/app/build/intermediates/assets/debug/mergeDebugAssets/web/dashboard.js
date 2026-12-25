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
    `}),(async()=>{if(await window.GGShell.boot(),!window.GGShell.canOpen("dashboard"))return;const Z=document.getElementById("dashboardTabBtn"),tt=document.getElementById("tasksTabBtn"),et=document.getElementById("dashboardTabPane"),at=document.getElementById("tasksTabPane"),R=document.getElementById("tasksLoadBtn"),S=document.getElementById("tasksListWrap"),F=document.getElementById("tasksStatus"),nt=document.getElementById("dashSubAttendancePane"),w=document.getElementById("adInstitutionInput"),E=document.getElementById("adCampusInput"),L=document.getElementById("adMonthInput"),$=document.getElementById("adLoadBtn"),D=document.getElementById("adRefreshBtn"),st=document.getElementById("adProgressChip"),U=document.getElementById("adStatus"),ot=document.getElementById("adRowsTable"),it=document.getElementById("adAvgCompliance"),dt=document.getElementById("adExpectedPeriods"),rt=document.getElementById("adActualPeriods"),ct=document.getElementById("adTeachersCovered"),B=document.getElementById("adDonutProgress"),lt=document.getElementById("adDonutPercent"),ut=document.getElementById("adDonutMeta"),O=document.getElementById("adMissingStaff"),Tt=document.getElementById("adTrendSvg"),y=document.getElementById("adTrendPath"),H=document.getElementById("adTrendArea"),q=document.getElementById("adTrendDots"),V=document.getElementById("adTrendLabels"),_=document.getElementById("adBarChart"),o={institutionId:"",campusId:"",month:C(new Date),institutions:[],campuses:[],rows:[]};function p(e,t){F.textContent=String(e||""),F.style.color=t?"var(--message-error,#b42318)":""}function P(e,t){U.textContent=String(e||""),U.style.color=t?"var(--message-error,#b42318)":""}function pt(e){const t=e==="tasks";window.GGShell.selectTopTab(e),et.classList.toggle("hidden",t),at.classList.toggle("hidden",!t)}function c(e){return String(e||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function ht(e){if(e==="STUDENT_LEAVE_APPROVALS")return"./attendance_leaves.html?status=PENDING";if(e==="MY_PROFILE_COMPLETION")return"./personal_settings.html?source=tasks&focus=profile";const t=String(e||"").trim().toUpperCase();return t==="QUALIFICATION_APPROVALS"||t==="EXPERIENCE_APPROVALS"?"./workflow_approvals.html?source=tasks&status=PENDING":t==="LEAVE_APPROVALS"?"./leave_policy.html?source=tasks&requestStatus=PENDING":t==="MY_QUALIFICATION_REQUESTS"||t==="MY_EXPERIENCE_REQUESTS"||t==="MY_LEAVE_REQUESTS"?t==="MY_LEAVE_REQUESTS"?"./personal_settings.html?source=tasks&focus=leave":"./personal_settings.html?source=tasks&focus=workflow":""}function mt(e){const t=String(e||"").trim();if(!t)return"-";const a=new Date(t);return Number.isFinite(a.getTime())?a.toLocaleDateString():"-"}function gt(e){const t=String(e||"LOW").toUpperCase();return`<span class="task-priority-chip ${t==="HIGH"?"high":t==="MEDIUM"?"medium":"low"}">${c(t)}</span>`}function C(e){const t=e instanceof Date?e:new Date,a=t.getFullYear(),s=String(t.getMonth()+1).padStart(2,"0");return`${a}-${s}`}function I(e,t,a){if(!e)return;const s=Number(t)||0,d=Number(String(e.dataset.val||"0"))||0,i=s-d,r=680,m=performance.now();function f(l){const g=Math.min(1,(l-m)/r),v=1-Math.pow(1-g,3),k=d+i*v;e.textContent=a?a(k):String(Math.round(k)),g<1?requestAnimationFrame(f):e.dataset.val=String(s)}requestAnimationFrame(f)}function G(e){const t=Number(e)||0;return Math.abs(t)>=1e6?`${(t/1e6).toFixed(1)}M`:Math.abs(t)>=1e3?`${(t/1e3).toFixed(1)}k`:String(Math.round(t))}function M(e){st.textContent=String(e||"Ready")}function z(e,t,a,s){if(!e)return;const d=Array.isArray(t)?t:[],i=[`<option value="">${c(s)}</option>`].concat(d.map(r=>`<option value="${c(r.id)}">${c(r.name)}</option>`));e.innerHTML=i.join(""),a&&d.some(r=>r.id===a)&&(e.value=a)}function h(e,t){const a=Number(e&&e[t]);return Number.isFinite(a)?a:0}function ft(e){const t=ot.querySelector("tbody");if(!e.length){t.innerHTML='<tr><td colspan="6">No attendance compliance rows found for selected month.</td></tr>';return}t.innerHTML=e.map(a=>{const s=h(a,"compliance_percent");return`<tr>
          <td>${c(a.full_name||"-")}</td>
          <td>${c(a.employee_code||"-")}</td>
          <td>${c(a.expected_periods||0)}</td>
          <td>${c(a.actual_periods||0)}</td>
          <td>${c(a.marked_days||0)}</td>
          <td><span class="pill">${s.toFixed(1)}%</span></td>
        </tr>`}).join("")}function kt(e){if(!e.length){_.innerHTML='<div class="ad-empty">No ranking data</div>';return}const t=[...e].sort((a,s)=>h(s,"compliance_percent")-h(a,"compliance_percent")).slice(0,6);_.innerHTML=t.map(a=>{const s=Math.max(0,Math.min(100,h(a,"compliance_percent")));return`<div class="ad-bar-item">
          <div class="ad-bar-label">${c(a.full_name||"Teacher")}</div>
          <div class="ad-bar-track"><div class="ad-bar-fill" style="--w:${s}%"></div></div>
          <div class="ad-bar-value">${s.toFixed(1)}%</div>
        </div>`}).join(""),requestAnimationFrame(()=>{_.querySelectorAll(".ad-bar-fill").forEach(a=>a.classList.add("animate"))})}function yt(e){const t=[...e].sort((n,u)=>h(n,"compliance_percent")-h(u,"compliance_percent")).slice(0,8).map(n=>({shortName:String(n.full_name||"N/A").split(" ")[0].slice(0,8),value:Math.max(0,Math.min(100,h(n,"compliance_percent")))}));if(!t.length){y.setAttribute("d",""),H.setAttribute("d",""),q.innerHTML="",V.innerHTML='<span class="ad-empty">No trend data</span>';return}const a=520,s=220,d=20,i=500,r=20,m=190,f=t.length>1?(i-d)/(t.length-1):0,l=t.map((n,u)=>{const b=d+u*f,A=m-n.value/100*(m-r);return{...n,x:b,y:A}}),g=l.map((n,u)=>`${u===0?"M":"L"}${n.x.toFixed(2)} ${n.y.toFixed(2)}`).join(" "),v=`${g} L ${l[l.length-1].x.toFixed(2)} ${s} L ${l[0].x.toFixed(2)} ${s} Z`;y.setAttribute("d",g),H.setAttribute("d",v);const k=y.getTotalLength();y.style.strokeDasharray=String(k),y.style.strokeDashoffset=String(k),requestAnimationFrame(()=>{y.classList.add("animate"),y.style.strokeDashoffset="0"}),q.innerHTML=l.map(n=>`<circle cx="${n.x.toFixed(2)}" cy="${n.y.toFixed(2)}" r="4.2"></circle>`).join(""),V.innerHTML=l.map(n=>`<span title="${c(n.shortName)}: ${n.value.toFixed(1)}%">${c(n.shortName)}</span>`).join("")}function vt(e,t){const a=t>0?e/t*100:0,s=Math.max(0,Math.min(100,a)),i=2*Math.PI*68;B.style.strokeDasharray=`${i} ${i}`,B.style.strokeDashoffset=String(i),requestAnimationFrame(()=>{B.style.strokeDashoffset=String(i*(1-s/100))}),I(lt,s,r=>`${r.toFixed(1)}%`),ut.textContent=`${G(e)} / ${G(t)}`}function j(e){const t=e.reduce((i,r)=>i+h(r,"expected_periods"),0),a=e.reduce((i,r)=>i+h(r,"actual_periods"),0),s=e.length,d=t>0?a/t*100:0;I(it,d,i=>`${i.toFixed(1)}%`),I(dt,t,i=>G(i)),I(rt,a,i=>G(i)),I(ct,s,i=>String(Math.round(i))),vt(a,t),yt(e),kt(e),ft(e)}async function bt(e){const t=window.GGShell.getActiveProfile()||{},a=String(e||o.institutionId||t.tenantId||""),s=new URLSearchParams({token:window.GGShell.getSessionToken()});a&&s.set("institutionId",a);const d=await window.GGShell.getJson(window.GGShell.api("/attendance/lookups?"+s.toString()));if(!d.ok)return d;o.institutions=Array.isArray(d.institutions)?d.institutions:[],o.campuses=Array.isArray(d.campuses)?d.campuses:[],o.institutionId=String(d.institutionId||a||""),z(w,o.institutions,o.institutionId,"All Institutions"),o.institutionId=window.GGShell.selectContext(w);const i=o.campusId;return z(E,o.campuses,i,"All Campuses"),o.campusId=window.GGShell.selectContext(E),{ok:!0}}async function Q(e=!1){P("Loading attendance analytics..."),M("Syncing...");const t=new URLSearchParams({token:window.GGShell.getSessionToken()});o.institutionId&&t.set("institutionId",o.institutionId),o.campusId&&t.set("campusId",o.campusId),o.month&&t.set("month",o.month),e&&t.set("refresh","1");const a=await window.GGShell.getJson(window.GGShell.api("/attendance/compliance?"+t.toString()));if(!a.ok){M("Failed"),P(a.error||"Unable to load attendance compliance",!0),j([]);return}o.rows=Array.isArray(a.rows)?a.rows:[],j(o.rows);const s=Number(a.diagnostics?.unmappedActors||0);O.hidden=!s,O.textContent=s?s+" attendance "+(s===1?"session has":"sessions have")+" no staff member recorded.":"";const d=o.rows.length?`Updated ${o.rows.length} teacher row(s)`:"No compliance rows";M(d),P(`Attendance analytics ready for ${c(a.month||o.month)}.`)}async function x(e=!1){$.disabled=!0,D.disabled=!0;try{const t=await bt(o.institutionId);if(!t.ok){P(t.error||"Unable to load attendance lookups",!0),M("Failed");return}await Q(e)}finally{$.disabled=!1,D.disabled=!1}}async function N(e,t,a){const s=window.GGShell.getActiveProfile()||{},d={token:window.GGShell.getSessionToken(),institutionId:String(s.tenantId||""),taskType:String(e||""),action:String(t||"")};return a&&(d.snoozeUntil=a),await window.GGShell.postJson(window.GGShell.api("/hr-staff/tasks/state"),d)}function St(){S.querySelectorAll('button[data-task-action="done"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;p("Marking task done...");const a=await N(t,"DONE");if(!a.ok)return p(a.error||"Unable to mark task done",!0);await T()})}),S.querySelectorAll('button[data-task-action="snooze"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;const a=new Date;a.setDate(a.getDate()+2),p("Snoozing task for 2 days...");const s=await N(t,"SNOOZE",a.toISOString());if(!s.ok)return p(s.error||"Unable to snooze task",!0);await T()})}),S.querySelectorAll('button[data-task-action="reset"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;p("Restoring task...");const a=await N(t,"RESET");if(!a.ok)return p(a.error||"Unable to restore task",!0);await T()})})}let W=0;async function T(){const e=++W,t=window.GGShell,a=t.getActiveProfile(),s=["PARENT","STUDENT","VENDOR","ALUMNI_USER"].includes(a.roleCode);if(S.replaceChildren(),p("Loading tasks..."),s){p("");return}const d=async(n,u={})=>{const b=new URLSearchParams({institutionId:a.tenantId,...u});return fetch(t.api(n+"?"+b),{cache:"no-store",headers:{Authorization:"Bearer "+t.getSessionToken()}}).then(A=>A.json()).catch(()=>({ok:!1}))},[i,r]=await Promise.all([d("/hr-staff/tasks"),t.canOpen("attendance_leaves")?d("/attendance/leaves",{status:"PENDING",pageSize:"5"}):null]);if(e!==W||a.profileId!==t.getActiveProfile()?.profileId)return;const m=(i.ok&&Array.isArray(i.rows)?i.rows:[]).filter(n=>!n.isApprovalTask||t.canOpen(n.taskType==="LEAVE_APPROVALS"?"leave_policy":"workflow_approvals"));r?.ok&&r.canReview&&r.total>0&&m.unshift({taskType:"STUDENT_LEAVE_APPROVALS",label:r.total+" student leave requests",priority:"HIGH",isApprovalTask:!0});const f=n=>{const u=ht(n.taskType),b=String(n.taskType||""),A=!!n.done,J=Date.parse(n.snoozedUntil)>Date.now(),Et=A||J?`<button type="button" class="pill" data-task-action="reset" data-task-type="${c(b)}">Reset</button>`:(n.canMarkDone?`<button type="button" class="pill" data-task-action="done" data-task-type="${c(b)}">Done</button>`:"")+(n.canSnooze?`<button type="button" class="pill" data-task-action="snooze" data-task-type="${c(b)}">Snooze 2 days</button>`:""),K=c(n.label||(n.isApprovalTask?"Pending approval":"Task")),It=`${K}${A?' <span class="task-muted">(Done)</span>':""}${J?` <span class="task-muted">(Snoozed until ${c(mt(n.snoozedUntil))})</span>`:""}`,X=n.isApprovalTask?"Review":"Open";return`<article class="work-line"><strong>${It}</strong>${gt(n.priority)}
            ${u?`<a class="pill" href="${u}" aria-label="${X} ${K}">${X}</a>`:""}
            ${n.isApprovalTask?"":Et}</article>`},l=m.filter(n=>n.isApprovalTask),g=m.filter(n=>!n.isApprovalTask&&n.visible!==!1),v=m.filter(n=>!n.isApprovalTask&&n.visible===!1);S.innerHTML=(l.length?"<h3>Approvals</h3>"+l.map(f).join(""):"")+(g.length?"<h3>My tasks</h3>"+g.map(f).join(""):"")+(v.length?"<details><summary>Done or snoozed ("+v.length+")</summary>"+v.map(f).join("")+"</details>":""),St();const k=!i.ok||r&&!r.ok;p(k?"Some tasks could not be loaded. Refresh to retry.":g.length||l.length?"":"No pending tasks.",!!k)}function At(){L.value=o.month,w.addEventListener("change",async()=>{o.institutionId=String(w.value||""),o.campusId="",await x()}),E.addEventListener("change",()=>{o.campusId=String(E.value||"")}),L.addEventListener("change",()=>{o.month=String(L.value||C(new Date))}),$.addEventListener("click",async()=>{o.campusId=String(E.value||""),o.month=String(L.value||C(new Date)),await Q()}),D.addEventListener("click",()=>x(!0))}function Y(){const e=location.hash==="#tasks";pt(e?"tasks":"dashboard"),e&&!window.GGShell.networkUnavailable()&&T()}Z.addEventListener("click",()=>{location.hash="dashboard"}),tt.addEventListener("click",()=>{location.hash="tasks"}),window.addEventListener("hashchange",Y),Y(),window.GGShell.networkUnavailable()?(R.onclick=()=>location.reload(),window.GGData?.open({activeProfile:window.GGShell.getActiveProfile(),token:window.GGShell.getSessionToken()},()=>{},S).catch(()=>{})):R.addEventListener("click",T),At(),window.GGDashboard(document.getElementById("roleHome"),nt,e=>(o.institutionId=window.GGShell.getActiveProfile().tenantId,o.campusId=e||"",x()))})()})();

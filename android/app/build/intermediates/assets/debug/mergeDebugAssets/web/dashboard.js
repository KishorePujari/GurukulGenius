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
    `}),(async()=>{if(await window.GGShell.boot(),!window.GGShell.canOpen("dashboard"))return;const et=document.getElementById("dashboardTabBtn"),at=document.getElementById("tasksTabBtn"),nt=document.getElementById("dashboardTabPane"),st=document.getElementById("tasksTabPane"),D=document.getElementById("tasksLoadBtn"),b=window.GGShell.savedScreen?.();if(!b?.transport&&["SUPER_ADMIN","CAMPUS_ADMIN"].includes(window.GGShell.getRoleCode())&&navigator.onLine){const e=()=>window.mountCampusSetup?.(document.getElementById("setupNext"),window.GGShell.getActiveProfile()?.tenantId,document.getElementById("setupWork"));e(),D.addEventListener("click",e)}const A=document.getElementById("tasksListWrap"),F=document.getElementById("tasksStatus"),ot=document.getElementById("dashSubAttendancePane"),L=document.getElementById("adInstitutionInput"),E=document.getElementById("adCampusInput"),P=document.getElementById("adMonthInput"),B=document.getElementById("adLoadBtn"),$=document.getElementById("adRefreshBtn"),it=document.getElementById("adProgressChip"),H=document.getElementById("adStatus"),dt=document.getElementById("adRowsTable"),rt=document.getElementById("adAvgCompliance"),ct=document.getElementById("adExpectedPeriods"),lt=document.getElementById("adActualPeriods"),ut=document.getElementById("adTeachersCovered"),N=document.getElementById("adDonutProgress"),pt=document.getElementById("adDonutPercent"),ht=document.getElementById("adDonutMeta"),V=document.getElementById("adMissingStaff"),Lt=document.getElementById("adTrendSvg"),y=document.getElementById("adTrendPath"),q=document.getElementById("adTrendArea"),z=document.getElementById("adTrendDots"),j=document.getElementById("adTrendLabels"),R=document.getElementById("adBarChart"),s={institutionId:"",campusId:"",month:x(new Date),institutions:[],campuses:[],rows:[]};function m(e,t){F.textContent=String(e||""),F.style.color=t?"var(--message-error,#b42318)":""}function G(e,t){H.textContent=String(e||""),H.style.color=t?"var(--message-error,#b42318)":""}function mt(e){const t=e==="tasks";window.GGShell.selectTopTab(e),nt.classList.toggle("hidden",t),st.classList.toggle("hidden",!t)}function c(e){return String(e||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function gt(e){if(e==="CIRCULAR_APPROVALS")return"./manage_circulars.html?tab=approval";if(e==="STUDENT_LEAVE_APPROVALS")return"./attendance_leaves.html?status=PENDING";if(e==="MY_PROFILE_COMPLETION")return"./personal_settings.html?source=tasks&focus=profile";const t=String(e||"").trim().toUpperCase();return t==="QUALIFICATION_APPROVALS"||t==="EXPERIENCE_APPROVALS"?"./workflow_approvals.html?source=tasks&status=PENDING":t==="LEAVE_APPROVALS"?"./leave_policy.html?source=tasks&requestStatus=PENDING":t==="MY_QUALIFICATION_REQUESTS"||t==="MY_EXPERIENCE_REQUESTS"||t==="MY_LEAVE_REQUESTS"?t==="MY_LEAVE_REQUESTS"?"./personal_settings.html?source=tasks&focus=leave":"./personal_settings.html?source=tasks&focus=workflow":""}function ft(e){const t=String(e||"").trim();if(!t)return"-";const a=new Date(t);return Number.isFinite(a.getTime())?a.toLocaleDateString():"-"}function kt(e){const t=String(e||"LOW").toUpperCase();return`<span class="task-priority-chip ${t==="HIGH"?"high":t==="MEDIUM"?"medium":"low"}">${c(t)}</span>`}function x(e){const t=e instanceof Date?e:new Date,a=t.getFullYear(),n=String(t.getMonth()+1).padStart(2,"0");return`${a}-${n}`}function w(e,t,a){if(!e)return;const n=Number(t)||0,d=Number(String(e.dataset.val||"0"))||0,i=n-d,l=680,p=performance.now();function h(u){const f=Math.min(1,(u-p)/l),v=1-Math.pow(1-f,3),k=d+i*v;e.textContent=a?a(k):String(Math.round(k)),f<1?requestAnimationFrame(h):e.dataset.val=String(n)}requestAnimationFrame(h)}function C(e){const t=Number(e)||0;return Math.abs(t)>=1e6?`${(t/1e6).toFixed(1)}M`:Math.abs(t)>=1e3?`${(t/1e3).toFixed(1)}k`:String(Math.round(t))}function M(e){it.textContent=String(e||"Ready")}function W(e,t,a,n){if(!e)return;const d=Array.isArray(t)?t:[],i=[`<option value="">${c(n)}</option>`].concat(d.map(l=>`<option value="${c(l.id)}">${c(l.name)}</option>`));e.innerHTML=i.join(""),a&&d.some(l=>l.id===a)&&(e.value=a)}function g(e,t){const a=Number(e&&e[t]);return Number.isFinite(a)?a:0}function yt(e){const t=dt.querySelector("tbody");if(!e.length){t.innerHTML='<tr><td colspan="6">No attendance compliance rows found for selected month.</td></tr>';return}t.innerHTML=e.map(a=>{const n=g(a,"compliance_percent");return`<tr>
          <td>${c(a.full_name||"-")}</td>
          <td>${c(a.employee_code||"-")}</td>
          <td>${c(a.expected_periods||0)}</td>
          <td>${c(a.actual_periods||0)}</td>
          <td>${c(a.marked_days||0)}</td>
          <td><span class="pill">${n.toFixed(1)}%</span></td>
        </tr>`}).join("")}function vt(e){if(!e.length){R.innerHTML='<div class="ad-empty">No ranking data</div>';return}const t=[...e].sort((a,n)=>g(n,"compliance_percent")-g(a,"compliance_percent")).slice(0,6);R.innerHTML=t.map(a=>{const n=Math.max(0,Math.min(100,g(a,"compliance_percent")));return`<div class="ad-bar-item">
          <div class="ad-bar-label">${c(a.full_name||"Teacher")}</div>
          <div class="ad-bar-track"><div class="ad-bar-fill" style="--w:${n}%"></div></div>
          <div class="ad-bar-value">${n.toFixed(1)}%</div>
        </div>`}).join(""),requestAnimationFrame(()=>{R.querySelectorAll(".ad-bar-fill").forEach(a=>a.classList.add("animate"))})}function St(e){const t=[...e].sort((r,o)=>g(r,"compliance_percent")-g(o,"compliance_percent")).slice(0,8).map(r=>({shortName:String(r.full_name||"N/A").split(" ")[0].slice(0,8),value:Math.max(0,Math.min(100,g(r,"compliance_percent")))}));if(!t.length){y.setAttribute("d",""),q.setAttribute("d",""),z.innerHTML="",j.innerHTML='<span class="ad-empty">No trend data</span>';return}const a=520,n=220,d=20,i=500,l=20,p=190,h=t.length>1?(i-d)/(t.length-1):0,u=t.map((r,o)=>{const I=d+o*h,S=p-r.value/100*(p-l);return{...r,x:I,y:S}}),f=u.map((r,o)=>`${o===0?"M":"L"}${r.x.toFixed(2)} ${r.y.toFixed(2)}`).join(" "),v=`${f} L ${u[u.length-1].x.toFixed(2)} ${n} L ${u[0].x.toFixed(2)} ${n} Z`;y.setAttribute("d",f),q.setAttribute("d",v);const k=y.getTotalLength();y.style.strokeDasharray=String(k),y.style.strokeDashoffset=String(k),requestAnimationFrame(()=>{y.classList.add("animate"),y.style.strokeDashoffset="0"}),z.innerHTML=u.map(r=>`<circle cx="${r.x.toFixed(2)}" cy="${r.y.toFixed(2)}" r="4.2"></circle>`).join(""),j.innerHTML=u.map(r=>`<span title="${c(r.shortName)}: ${r.value.toFixed(1)}%">${c(r.shortName)}</span>`).join("")}function bt(e,t){const a=t>0?e/t*100:0,n=Math.max(0,Math.min(100,a)),i=2*Math.PI*68;N.style.strokeDasharray=`${i} ${i}`,N.style.strokeDashoffset=String(i),requestAnimationFrame(()=>{N.style.strokeDashoffset=String(i*(1-n/100))}),w(pt,n,l=>`${l.toFixed(1)}%`),ht.textContent=`${C(e)} / ${C(t)}`}function Y(e){const t=e.reduce((i,l)=>i+g(l,"expected_periods"),0),a=e.reduce((i,l)=>i+g(l,"actual_periods"),0),n=e.length,d=t>0?a/t*100:0;w(rt,d,i=>`${i.toFixed(1)}%`),w(ct,t,i=>C(i)),w(lt,a,i=>C(i)),w(ut,n,i=>String(Math.round(i))),bt(a,t),St(e),vt(e),yt(e)}async function At(e){const t=window.GGShell.getActiveProfile()||{},a=String(e||s.institutionId||t.tenantId||""),n=new URLSearchParams({token:window.GGShell.getSessionToken()});a&&n.set("institutionId",a);const d=await window.GGShell.getJson(window.GGShell.api("/attendance/lookups?"+n.toString()));if(!d.ok)return d;s.institutions=Array.isArray(d.institutions)?d.institutions:[],s.campuses=Array.isArray(d.campuses)?d.campuses:[],s.institutionId=String(d.institutionId||a||""),W(L,s.institutions,s.institutionId,"All Institutions"),s.institutionId=window.GGShell.selectContext(L);const i=s.campusId;return W(E,s.campuses,i,"All Campuses"),s.campusId=window.GGShell.selectContext(E),{ok:!0}}async function Q(e=!1){G("Loading attendance analytics..."),M("Syncing...");const t=new URLSearchParams({token:window.GGShell.getSessionToken()});s.institutionId&&t.set("institutionId",s.institutionId),s.campusId&&t.set("campusId",s.campusId),s.month&&t.set("month",s.month),e&&t.set("refresh","1");const a=await window.GGShell.getJson(window.GGShell.api("/attendance/compliance?"+t.toString()));if(!a.ok){M("Failed"),G(a.error||"Unable to load attendance compliance",!0),Y([]);return}s.rows=Array.isArray(a.rows)?a.rows:[],Y(s.rows);const n=Number(a.diagnostics?.unmappedActors||0);V.hidden=!n,V.textContent=n?n+" attendance "+(n===1?"session has":"sessions have")+" no staff member recorded.":"";const d=s.rows.length?`Updated ${s.rows.length} teacher row(s)`:"No compliance rows";M(d),G(`Attendance analytics ready for ${c(a.month||s.month)}.`)}async function U(e=!1){B.disabled=!0,$.disabled=!0;try{const t=await At(s.institutionId);if(!t.ok){G(t.error||"Unable to load attendance lookups",!0),M("Failed");return}await Q(e)}finally{B.disabled=!1,$.disabled=!1}}async function O(e,t,a){const n=window.GGShell.getActiveProfile()||{},d={token:window.GGShell.getSessionToken(),institutionId:String(n.tenantId||""),taskType:String(e||""),action:String(t||"")};return a&&(d.snoozeUntil=a),await window.GGShell.postJson(window.GGShell.api("/hr-staff/tasks/state"),d)}function It(){A.querySelectorAll('button[data-task-action="done"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;m("Marking task done...");const a=await O(t,"DONE");if(!a.ok)return m(a.error||"Unable to mark task done",!0);await T()})}),A.querySelectorAll('button[data-task-action="snooze"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;const a=new Date;a.setDate(a.getDate()+2),m("Snoozing task for 2 days...");const n=await O(t,"SNOOZE",a.toISOString());if(!n.ok)return m(n.error||"Unable to snooze task",!0);await T()})}),A.querySelectorAll('button[data-task-action="reset"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;m("Restoring task...");const a=await O(t,"RESET");if(!a.ok)return m(a.error||"Unable to restore task",!0);await T()})})}let J=0;async function T(){const e=++J,t=window.GGShell,a=t.getActiveProfile(),n=["PARENT","STUDENT","VENDOR","ALUMNI_USER"].includes(a.roleCode);if(A.replaceChildren(),m("Loading tasks..."),n){m("");return}const d=async(o,I={})=>{const S=new URLSearchParams({institutionId:a.tenantId,...I});return fetch(t.api(o+"?"+S),{cache:"no-store",headers:{Authorization:"Bearer "+t.getSessionToken()}}).then(_=>_.json()).catch(()=>({ok:!1}))},[i,l,p]=await Promise.all([d("/hr-staff/tasks"),t.canOpen("manage_circulars")&&["COMPANY_CEO","COMPANY_ASSOCIATE","CHAIRMAN_FOUNDER","SUPER_ADMIN","CAMPUS_ADMIN","PRINCIPAL","VICE_PRINCIPAL"].includes(a.roleCode)?d("/circulars",{bucket:"approval",pageSize:"5"}):null,t.canOpen("attendance_leaves")?d("/attendance/leaves",{status:"PENDING",pageSize:"5"}):null]);if(e!==J||a.profileId!==t.getActiveProfile()?.profileId)return;const h=(i.ok&&Array.isArray(i.rows)?i.rows:[]).filter(o=>!o.isApprovalTask||t.canOpen(o.taskType==="LEAVE_APPROVALS"?"leave_policy":"workflow_approvals"));l?.ok&&l.total&&h.unshift({taskType:"CIRCULAR_APPROVALS",label:l.total+" circulars awaiting approval",priority:"HIGH",isApprovalTask:!0}),p?.ok&&p.canReview&&p.total>0&&h.unshift({taskType:"STUDENT_LEAVE_APPROVALS",label:p.total+" student leave requests",priority:"HIGH",isApprovalTask:!0});const u=o=>{const I=gt(o.taskType),S=String(o.taskType||""),_=!!o.done,X=Date.parse(o.snoozedUntil)>Date.now(),wt=_||X?`<button type="button" class="pill" data-task-action="reset" data-task-type="${c(S)}">Reset</button>`:(o.canMarkDone?`<button type="button" class="pill" data-task-action="done" data-task-type="${c(S)}">Done</button>`:"")+(o.canSnooze?`<button type="button" class="pill" data-task-action="snooze" data-task-type="${c(S)}">Snooze 2 days</button>`:""),Z=c(o.label||(o.isApprovalTask?"Pending approval":"Task")),Tt=`${Z}${_?' <span class="task-muted">(Done)</span>':""}${X?` <span class="task-muted">(Snoozed until ${c(ft(o.snoozedUntil))})</span>`:""}`,tt=o.isApprovalTask?"Review":"Open";return`<article class="work-line"><strong>${Tt}</strong>${kt(o.priority)}
            ${I?`<a class="pill" href="${I}" aria-label="${tt} ${Z}">${tt}</a>`:""}
            ${o.isApprovalTask?"":wt}</article>`},f=h.filter(o=>o.isApprovalTask),v=h.filter(o=>!o.isApprovalTask&&o.visible!==!1),k=h.filter(o=>!o.isApprovalTask&&o.visible===!1);A.innerHTML=(f.length?"<h3>Approvals</h3>"+f.map(u).join(""):"")+(v.length?"<h3>My tasks</h3>"+v.map(u).join(""):"")+(k.length?"<details><summary>Done or snoozed ("+k.length+")</summary>"+k.map(u).join("")+"</details>":""),It();const r=!i.ok||p&&!p.ok;m(r?"Some tasks could not be loaded. Refresh to retry.":v.length||f.length?"":"No pending tasks.",!!r)}function Et(){P.value=s.month,L.addEventListener("change",async()=>{s.institutionId=String(L.value||""),s.campusId="",await U()}),E.addEventListener("change",()=>{s.campusId=String(E.value||"")}),P.addEventListener("change",()=>{s.month=String(P.value||x(new Date))}),B.addEventListener("click",async()=>{s.campusId=String(E.value||""),s.month=String(P.value||x(new Date)),await Q()}),$.addEventListener("click",()=>U(!0))}function K(){const e=location.hash==="#tasks";mt(e?"tasks":"dashboard"),e&&!window.GGShell.networkUnavailable()&&T()}if(et.addEventListener("click",()=>{location.hash="dashboard"}),at.addEventListener("click",()=>{location.hash="tasks"}),window.addEventListener("hashchange",K),K(),window.GGShell.networkUnavailable()?(D.onclick=()=>location.reload(),b?.transport||window.GGData?.open({activeProfile:window.GGShell.getActiveProfile(),token:window.GGShell.getSessionToken()},()=>{},A).catch(()=>{})):D.addEventListener("click",T),b?.transport){b.valid()&&window.GGDashboard(document.getElementById("roleHome"),null,null,b.projection,b.record.syncedAt);return}Et(),window.GGDashboard(document.getElementById("roleHome"),ot,e=>(s.institutionId=window.GGShell.getActiveProfile().tenantId,s.campusId=e||"",U()))})()})();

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
    `}),(async()=>{if(await window.GGShell.boot(),!window.GGShell.canOpen("dashboard"))return;const nt=document.getElementById("dashboardTabBtn"),st=document.getElementById("tasksTabBtn"),ot=document.getElementById("dashboardTabPane"),it=document.getElementById("tasksTabPane"),N=document.getElementById("tasksLoadBtn"),b=window.GGShell.savedScreen?.();if(!b?.transport&&["SUPER_ADMIN","CAMPUS_ADMIN"].includes(window.GGShell.getRoleCode())&&navigator.onLine){const e=()=>window.mountCampusSetup?.(document.getElementById("setupNext"),window.GGShell.getActiveProfile()?.tenantId,document.getElementById("setupWork"));e(),N.addEventListener("click",e)}const A=document.getElementById("tasksListWrap"),q=document.getElementById("tasksStatus"),rt=document.getElementById("dashSubAttendancePane"),L=document.getElementById("adInstitutionInput"),w=document.getElementById("adCampusInput"),P=document.getElementById("adMonthInput"),R=document.getElementById("adLoadBtn"),x=document.getElementById("adRefreshBtn"),dt=document.getElementById("adProgressChip"),z=document.getElementById("adStatus"),ct=document.getElementById("adRowsTable"),lt=document.getElementById("adAvgCompliance"),ut=document.getElementById("adExpectedPeriods"),pt=document.getElementById("adActualPeriods"),mt=document.getElementById("adTeachersCovered"),U=document.getElementById("adDonutProgress"),ht=document.getElementById("adDonutPercent"),gt=document.getElementById("adDonutMeta"),j=document.getElementById("adMissingStaff"),Pt=document.getElementById("adTrendSvg"),S=document.getElementById("adTrendPath"),W=document.getElementById("adTrendArea"),Y=document.getElementById("adTrendDots"),Q=document.getElementById("adTrendLabels"),O=document.getElementById("adBarChart"),r={institutionId:"",campusId:"",month:F(new Date),institutions:[],campuses:[],rows:[]};function f(e,t){q.textContent=String(e||""),q.style.color=t?"var(--message-error,#b42318)":""}function _(e,t){z.textContent=String(e||""),z.style.color=t?"var(--message-error,#b42318)":""}function ft(e){const t=e==="tasks";window.GGShell.selectTopTab(e),ot.classList.toggle("hidden",t),it.classList.toggle("hidden",!t)}function l(e){return String(e||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function kt(e){if(e==="CIRCULAR_APPROVALS")return"./manage_circulars.html?tab=approval";if(e==="STUDENT_LEAVE_APPROVALS")return"./attendance_leaves.html?status=PENDING";if(e==="MY_PROFILE_COMPLETION")return"./personal_settings.html?source=tasks&focus=profile";const t=String(e||"").trim().toUpperCase();return t==="QUALIFICATION_APPROVALS"||t==="EXPERIENCE_APPROVALS"?"./workflow_approvals.html?source=tasks&status=PENDING":t==="LEAVE_APPROVALS"?"./leave_policy.html?source=tasks&requestStatus=PENDING":t==="MY_QUALIFICATION_REQUESTS"||t==="MY_EXPERIENCE_REQUESTS"||t==="MY_LEAVE_REQUESTS"?t==="MY_LEAVE_REQUESTS"?"./personal_settings.html?source=tasks&focus=leave":"./personal_settings.html?source=tasks&focus=workflow":""}function yt(e){const t=String(e||"").trim();if(!t)return"-";const a=new Date(t);return Number.isFinite(a.getTime())?a.toLocaleDateString():"-"}function vt(e){const t=String(e||"LOW").toUpperCase();return`<span class="task-priority-chip ${t==="HIGH"?"high":t==="MEDIUM"?"medium":"low"}">${l(t)}</span>`}function F(e){const t=e instanceof Date?e:new Date,a=t.getFullYear(),s=String(t.getMonth()+1).padStart(2,"0");return`${a}-${s}`}function E(e,t,a){if(!e)return;const s=Number(t)||0,i=Number(String(e.dataset.val||"0"))||0,o=s-i,n=680,p=performance.now();function g(c){const m=Math.min(1,(c-p)/n),y=1-Math.pow(1-m,3),u=i+o*y;e.textContent=a?a(u):String(Math.round(u)),m<1?requestAnimationFrame(g):e.dataset.val=String(s)}requestAnimationFrame(g)}function C(e){const t=Number(e)||0;return Math.abs(t)>=1e6?`${(t/1e6).toFixed(1)}M`:Math.abs(t)>=1e3?`${(t/1e3).toFixed(1)}k`:String(Math.round(t))}function M(e){dt.textContent=String(e||"Ready")}function J(e,t,a,s){if(!e)return;const i=Array.isArray(t)?t:[],o=[`<option value="">${l(s)}</option>`].concat(i.map(n=>`<option value="${l(n.id)}">${l(n.name)}</option>`));e.innerHTML=o.join(""),a&&i.some(n=>n.id===a)&&(e.value=a)}function k(e,t){const a=Number(e&&e[t]);return Number.isFinite(a)?a:0}function St(e){const t=ct.querySelector("tbody");if(!e.length){t.innerHTML='<tr><td colspan="6">No attendance compliance rows found for selected month.</td></tr>';return}t.innerHTML=e.map(a=>{const s=k(a,"compliance_percent");return`<tr>
          <td>${l(a.full_name||"-")}</td>
          <td>${l(a.employee_code||"-")}</td>
          <td>${l(a.expected_periods||0)}</td>
          <td>${l(a.actual_periods||0)}</td>
          <td>${l(a.marked_days||0)}</td>
          <td><span class="pill">${s.toFixed(1)}%</span></td>
        </tr>`}).join("")}function bt(e){if(!e.length){O.innerHTML='<div class="ad-empty">No ranking data</div>';return}const t=[...e].sort((a,s)=>k(s,"compliance_percent")-k(a,"compliance_percent")).slice(0,6);O.innerHTML=t.map(a=>{const s=Math.max(0,Math.min(100,k(a,"compliance_percent")));return`<div class="ad-bar-item">
          <div class="ad-bar-label">${l(a.full_name||"Teacher")}</div>
          <div class="ad-bar-track"><div class="ad-bar-fill" style="--w:${s}%"></div></div>
          <div class="ad-bar-value">${s.toFixed(1)}%</div>
        </div>`}).join(""),requestAnimationFrame(()=>{O.querySelectorAll(".ad-bar-fill").forEach(a=>a.classList.add("animate"))})}function At(e){const t=[...e].sort((d,h)=>k(d,"compliance_percent")-k(h,"compliance_percent")).slice(0,8).map(d=>({shortName:String(d.full_name||"N/A").split(" ")[0].slice(0,8),value:Math.max(0,Math.min(100,k(d,"compliance_percent")))}));if(!t.length){S.setAttribute("d",""),W.setAttribute("d",""),Y.innerHTML="",Q.innerHTML='<span class="ad-empty">No trend data</span>';return}const a=520,s=220,i=20,o=500,n=20,p=190,g=t.length>1?(o-i)/(t.length-1):0,c=t.map((d,h)=>{const D=i+h*g,B=p-d.value/100*(p-n);return{...d,x:D,y:B}}),m=c.map((d,h)=>`${h===0?"M":"L"}${d.x.toFixed(2)} ${d.y.toFixed(2)}`).join(" "),y=`${m} L ${c[c.length-1].x.toFixed(2)} ${s} L ${c[0].x.toFixed(2)} ${s} Z`;S.setAttribute("d",m),W.setAttribute("d",y);const u=S.getTotalLength();S.style.strokeDasharray=String(u),S.style.strokeDashoffset=String(u),requestAnimationFrame(()=>{S.classList.add("animate"),S.style.strokeDashoffset="0"}),Y.innerHTML=c.map(d=>`<circle cx="${d.x.toFixed(2)}" cy="${d.y.toFixed(2)}" r="4.2"></circle>`).join(""),Q.innerHTML=c.map(d=>`<span title="${l(d.shortName)}: ${d.value.toFixed(1)}%">${l(d.shortName)}</span>`).join("")}function It(e,t){const a=t>0?e/t*100:0,s=Math.max(0,Math.min(100,a)),o=2*Math.PI*68;U.style.strokeDasharray=`${o} ${o}`,U.style.strokeDashoffset=String(o),requestAnimationFrame(()=>{U.style.strokeDashoffset=String(o*(1-s/100))}),E(ht,s,n=>`${n.toFixed(1)}%`),gt.textContent=`${C(e)} / ${C(t)}`}function K(e){const t=e.reduce((o,n)=>o+k(n,"expected_periods"),0),a=e.reduce((o,n)=>o+k(n,"actual_periods"),0),s=e.length,i=t>0?a/t*100:0;E(lt,i,o=>`${o.toFixed(1)}%`),E(ut,t,o=>C(o)),E(pt,a,o=>C(o)),E(mt,s,o=>String(Math.round(o))),It(a,t),At(e),bt(e),St(e)}async function wt(e){const t=window.GGShell.getActiveProfile()||{},a=String(e||r.institutionId||t.tenantId||""),s=new URLSearchParams({token:window.GGShell.getSessionToken()});a&&s.set("institutionId",a);const i=await window.GGShell.getJson(window.GGShell.api("/attendance/lookups?"+s.toString()));if(!i.ok)return i;r.institutions=Array.isArray(i.institutions)?i.institutions:[],r.campuses=Array.isArray(i.campuses)?i.campuses:[],r.institutionId=String(i.institutionId||a||""),J(L,r.institutions,r.institutionId,"All Institutions"),r.institutionId=window.GGShell.selectContext(L);const o=r.campusId;return J(w,r.campuses,o,"All Campuses"),r.campusId=window.GGShell.selectContext(w),{ok:!0}}async function X(e=!1){_("Loading attendance analytics..."),M("Syncing...");const t=new URLSearchParams({token:window.GGShell.getSessionToken()});r.institutionId&&t.set("institutionId",r.institutionId),r.campusId&&t.set("campusId",r.campusId),r.month&&t.set("month",r.month),e&&t.set("refresh","1");const a=await window.GGShell.getJson(window.GGShell.api("/attendance/compliance?"+t.toString()));if(!a.ok){M("Failed"),_(a.error||"Unable to load attendance compliance",!0),K([]);return}r.rows=Array.isArray(a.rows)?a.rows:[],K(r.rows);const s=Number(a.diagnostics?.unmappedActors||0);j.hidden=!s,j.textContent=s?s+" attendance "+(s===1?"session has":"sessions have")+" no staff member recorded.":"";const i=r.rows.length?`Updated ${r.rows.length} teacher row(s)`:"No compliance rows";M(i),_(`Attendance analytics ready for ${l(a.month||r.month)}.`)}async function H(e=!1){R.disabled=!0,x.disabled=!0;try{const t=await wt(r.institutionId);if(!t.ok){_(t.error||"Unable to load attendance lookups",!0),M("Failed");return}await X(e)}finally{R.disabled=!1,x.disabled=!1}}async function V(e,t,a){const s=window.GGShell.getActiveProfile()||{},i={token:window.GGShell.getSessionToken(),institutionId:String(s.tenantId||""),taskType:String(e||""),action:String(t||"")};return a&&(i.snoozeUntil=a),await window.GGShell.postJson(window.GGShell.api("/hr-staff/tasks/state"),i)}function Et(){A.querySelectorAll('button[data-task-action="done"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;f("Marking task done...");const a=await V(t,"DONE");if(!a.ok)return f(a.error||"Unable to mark task done",!0);await T()})}),A.querySelectorAll('button[data-task-action="snooze"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;const a=new Date;a.setDate(a.getDate()+2),f("Snoozing task for 2 days...");const s=await V(t,"SNOOZE",a.toISOString());if(!s.ok)return f(s.error||"Unable to snooze task",!0);await T()})}),A.querySelectorAll('button[data-task-action="reset"]').forEach(e=>{e.addEventListener("click",async()=>{const t=String(e.getAttribute("data-task-type")||"");if(!t)return;f("Restoring task...");const a=await V(t,"RESET");if(!a.ok)return f(a.error||"Unable to restore task",!0);await T()})})}let G=0;async function T(){if(b?.transport)return;const e=++G,t=window.GGShell,a=t.getActiveProfile(),s=["PARENT","STUDENT","VENDOR","ALUMNI_USER"].includes(a.roleCode);if(A.replaceChildren(),f("Loading tasks..."),t.networkUnavailable()){const c=window.GGSync,m=c?.identity(),y=localStorage.getItem("gg_read_epoch"),u=()=>!!m&&m===c.identity()&&e===G&&y===localStorage.getItem("gg_read_epoch")&&a===t.getActiveProfile()&&!t.workspaceOwner?.(),d=await window.GGFlows?.selections(null,u)||[];if(!u())return;let h=1/0;const D=[],B=new Set,et=(v,I,$)=>{B.has(v)||!($>Date.now())||(B.add(v),h=Math.min(h,$),D.push({label:I,path:v}))};for(const{path:v,pack:I}of d)et(v,I.title||v.replaceAll("_"," "),I.expires);for(const[v,I,$,Lt=v]of[["timetable","feed:work:timetable","Timetable"],["timetable","feed:timetable","Timetable"],["homework_parent","feed:homework","Homework"],["manage_homework","feed:homework-editor","Manage homework"],["attendance_take","teacher-roster","Take attendance"],["students","teacher-directory","My students"],["attendance_parent","feed:attendance","Attendance"],["attendance_leaves","feed:leaves","Leaves","leaves_root"],["academic_calendar","feed:calendar","Calendar"],["circulars_feed","feed:circulars","Circulars"],["notice_board","feed:notices","Notice Board"]]){if(!u())return;if(!t.canSync(Lt))continue;const at=await c.read(I);at?.syncedAt<=Date.now()&&et(v,$,at.expires)}if(!u())return;Z(D,!1),Number.isFinite(h)&&setTimeout(()=>{e===G&&A.replaceChildren()},Math.min(2147483647,h-Date.now()+1));return}if(s){f("");return}const i=async(c,m={})=>{const y=new URLSearchParams({institutionId:a.tenantId,...m});return fetch(t.api(c+"?"+y),{cache:"no-store",headers:{Authorization:"Bearer "+t.getSessionToken()}}).then(u=>u.json()).catch(()=>({ok:!1}))},[o,n,p]=await Promise.all([i("/hr-staff/tasks"),t.canOpen("manage_circulars")&&["COMPANY_CEO","COMPANY_ASSOCIATE","CHAIRMAN_FOUNDER","SUPER_ADMIN","CAMPUS_ADMIN","PRINCIPAL","VICE_PRINCIPAL"].includes(a.roleCode)?i("/circulars",{bucket:"approval",pageSize:"5"}):null,t.canOpen("attendance_leaves")?i("/attendance/leaves",{status:"PENDING",pageSize:"5"}):null]);if(e!==G||a.profileId!==t.getActiveProfile()?.profileId)return;const g=(o.ok&&Array.isArray(o.rows)?o.rows:[]).filter(c=>!c.isApprovalTask||t.canOpen(c.taskType==="LEAVE_APPROVALS"?"leave_policy":"workflow_approvals"));n?.ok&&n.total&&g.unshift({taskType:"CIRCULAR_APPROVALS",label:n.total+" circulars awaiting approval",priority:"HIGH",isApprovalTask:!0}),p?.ok&&p.canReview&&p.total>0&&g.unshift({taskType:"STUDENT_LEAVE_APPROVALS",label:p.total+" student leave requests",priority:"HIGH",isApprovalTask:!0}),Z(g,!o.ok||!!(p&&!p.ok))}function Z(e,t){const a=n=>{const p=n.path&&/^[a-z_]+$/.test(n.path)&&window.GGShell.networkUnavailable()?"./"+n.path+".html":kt(n.taskType),g=String(n.taskType||""),c=!!n.done,m=Date.parse(n.snoozedUntil)>Date.now(),y=c||m?`<button type="button" class="pill" data-task-action="reset" data-task-type="${l(g)}">Reset</button>`:(n.canMarkDone?`<button type="button" class="pill" data-task-action="done" data-task-type="${l(g)}">Done</button>`:"")+(n.canSnooze?`<button type="button" class="pill" data-task-action="snooze" data-task-type="${l(g)}">Snooze 2 days</button>`:""),u=l(n.label||(n.isApprovalTask?"Pending approval":"Task")),d=`${u}${c?' <span class="task-muted">(Done)</span>':""}${m?` <span class="task-muted">(Snoozed until ${l(yt(n.snoozedUntil))})</span>`:""}`,h=n.isApprovalTask?"Review":"Open";return`<article class="work-line"><strong>${d}</strong>${vt(n.priority)}
            ${p?`<a class="pill" href="${p}" aria-label="${h} ${u}">${h}</a>`:""}
            ${n.isApprovalTask?"":y}</article>`},s=e.filter(n=>n.isApprovalTask),i=e.filter(n=>!n.isApprovalTask&&n.visible!==!1),o=e.filter(n=>!n.isApprovalTask&&n.visible===!1);A.innerHTML=(s.length?"<h3>Approvals</h3>"+s.map(a).join(""):"")+(i.length?"<h3>My tasks</h3>"+i.map(a).join(""):"")+(o.length?"<details><summary>Done or snoozed ("+o.length+")</summary>"+o.map(a).join("")+"</details>":""),Et(),f(t?"Some tasks could not be loaded. Refresh to retry.":i.length||s.length?"":"No pending tasks.",!!t)}function Tt(){P.value=r.month,L.addEventListener("change",async()=>{r.institutionId=String(L.value||""),r.campusId="",await H()}),w.addEventListener("change",()=>{r.campusId=String(w.value||"")}),P.addEventListener("change",()=>{r.month=String(P.value||F(new Date))}),R.addEventListener("click",async()=>{r.campusId=String(w.value||""),r.month=String(P.value||F(new Date)),await X()}),x.addEventListener("click",()=>H(!0))}function tt(){const e=location.hash==="#tasks";ft(e?"tasks":"dashboard"),e&&T()}if(nt.addEventListener("click",()=>{location.hash="dashboard"}),st.addEventListener("click",()=>{location.hash="tasks"}),window.addEventListener("hashchange",tt),tt(),window.GGShell.networkUnavailable()?N.onclick=()=>location.reload():N.addEventListener("click",T),b?.transport){b.valid()&&window.GGDashboard(document.getElementById("roleHome"),null,null,b.projection,b.record.syncedAt);return}Tt(),window.GGDashboard(document.getElementById("roleHome"),rt,e=>(r.institutionId=window.GGShell.getActiveProfile().tenantId,r.campusId=e||"",H()))})()})();

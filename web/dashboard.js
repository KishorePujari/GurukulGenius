(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Dashboard',
    activeNav: 'dashboard',
    contentHtml: `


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
    `
  });

  (async () => {
    await window.GGShell.boot();
    if (!window.GGShell.canOpen('dashboard')) return;
    const dashboardTabBtn = document.getElementById('dashboardTabBtn');
    const tasksTabBtn = document.getElementById('tasksTabBtn');
    const dashboardPane = document.getElementById('dashboardTabPane');
    const tasksPane = document.getElementById('tasksTabPane');
    const tasksLoadBtn = document.getElementById('tasksLoadBtn');
    const selected=window.GGShell.savedScreen?.();
    if(!selected?.transport&&['SUPER_ADMIN','CAMPUS_ADMIN'].includes(window.GGShell.getRoleCode())&&navigator.onLine){
      const refreshSetup=()=>window.mountCampusSetup?.(document.getElementById('setupNext'),
        window.GGShell.getActiveProfile()?.tenantId,document.getElementById('setupWork'));
      refreshSetup();
      tasksLoadBtn.addEventListener('click',refreshSetup);
    }
    const tasksListWrap = document.getElementById('tasksListWrap');
    const tasksStatus = document.getElementById('tasksStatus');

    const dashSubAttendancePane=document.getElementById('dashSubAttendancePane');

    const adInstitutionInput = document.getElementById('adInstitutionInput');
    const adCampusInput = document.getElementById('adCampusInput');
    const adMonthInput = document.getElementById('adMonthInput');
    const adLoadBtn = document.getElementById('adLoadBtn');
    const adRefreshBtn = document.getElementById('adRefreshBtn');
    const adProgressChip = document.getElementById('adProgressChip');
    const adStatus = document.getElementById('adStatus');
    const adRowsTable = document.getElementById('adRowsTable');

    const adAvgCompliance = document.getElementById('adAvgCompliance');
    const adExpectedPeriods = document.getElementById('adExpectedPeriods');
    const adActualPeriods = document.getElementById('adActualPeriods');
    const adTeachersCovered = document.getElementById('adTeachersCovered');
    const adDonutProgress = document.getElementById('adDonutProgress');
    const adDonutPercent = document.getElementById('adDonutPercent');
    const adDonutMeta = document.getElementById('adDonutMeta');
    const missingStaff = document.getElementById('adMissingStaff');
    const adTrendSvg = document.getElementById('adTrendSvg');
    const adTrendPath = document.getElementById('adTrendPath');
    const adTrendArea = document.getElementById('adTrendArea');
    const adTrendDots = document.getElementById('adTrendDots');
    const adTrendLabels = document.getElementById('adTrendLabels');
    const adBarChart = document.getElementById('adBarChart');

    const attendanceState = {
      institutionId: '',
      campusId: '',
      month: monthKey(new Date()),
      institutions: [],
      campuses: [],
      rows: []
    };

    function setTasksStatus(text, isError) {
      tasksStatus.textContent = String(text || '');
      tasksStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
    }

    function setAttendanceStatus(text, isError) {
      adStatus.textContent = String(text || '');
      adStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
    }


    function setTab(mode) {
      const isTasks = mode === 'tasks';
      window.GGShell.selectTopTab(mode);
      dashboardPane.classList.toggle('hidden', isTasks);
      tasksPane.classList.toggle('hidden', !isTasks);
    }

    function escapeHtml(value) {
      return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function taskActionHref(taskType) {
      if(taskType==='CIRCULAR_APPROVALS')return './manage_circulars.html?tab=approval';
      if(taskType==='STUDENT_LEAVE_APPROVALS')return './attendance_leaves.html?status=PENDING';
      if(taskType==='MY_PROFILE_COMPLETION')return './personal_settings.html?source=tasks&focus=profile';
      const key = String(taskType || '').trim().toUpperCase();
      if (key === 'QUALIFICATION_APPROVALS' || key === 'EXPERIENCE_APPROVALS') {
        return './workflow_approvals.html?source=tasks&status=PENDING';
      }
      if (key === 'LEAVE_APPROVALS') {
        return './leave_policy.html?source=tasks&requestStatus=PENDING';
      }
      if (key === 'MY_QUALIFICATION_REQUESTS' || key === 'MY_EXPERIENCE_REQUESTS' || key === 'MY_LEAVE_REQUESTS') {
        if (key === 'MY_LEAVE_REQUESTS') return './personal_settings.html?source=tasks&focus=leave';
        return './personal_settings.html?source=tasks&focus=workflow';
      }
      return '';
    }

    function formatDate(value) {
      const raw = String(value || '').trim();
      if (!raw) return '-';
      const d = new Date(raw);
      if (!Number.isFinite(d.getTime())) return '-';
      return d.toLocaleDateString();
    }

    function priorityChip(priority) {
      const p = String(priority || 'LOW').toUpperCase();
      return `<span class="task-priority-chip ${p === 'HIGH' ? 'high' : p === 'MEDIUM' ? 'medium' : 'low'}">${escapeHtml(p)}</span>`;
    }

    function monthKey(value) {
      const date = value instanceof Date ? value : new Date();
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      return `${y}-${m}`;
    }

    function animateNumber(el, to, formatter) {
      if (!el) return;
      const target = Number(to) || 0;
      const startValue = Number(String(el.dataset.val || '0')) || 0;
      const diff = target - startValue;
      const duration = 680;
      const started = performance.now();
      function tick(now) {
        const t = Math.min(1, (now - started) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const current = startValue + diff * eased;
        el.textContent = formatter ? formatter(current) : String(Math.round(current));
        if (t < 1) requestAnimationFrame(tick);
        else el.dataset.val = String(target);
      }
      requestAnimationFrame(tick);
    }

    function formatCompact(value) {
      const num = Number(value) || 0;
      if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
      if (Math.abs(num) >= 1_000) return `${(num / 1_000).toFixed(1)}k`;
      return String(Math.round(num));
    }

    function setProgressChip(text) {
      adProgressChip.textContent = String(text || 'Ready');
    }

    function populateSelect(selectEl, rows, value, placeholder) {
      if (!selectEl) return;
      const items = Array.isArray(rows) ? rows : [];
      const html = [`<option value="">${escapeHtml(placeholder)}</option>`]
        .concat(items.map((row) => `<option value="${escapeHtml(row.id)}">${escapeHtml(row.name)}</option>`));
      selectEl.innerHTML = html.join('');
      if (value && items.some((x) => x.id === value)) selectEl.value = value;
    }

    function rowNumber(row, key) {
      const val = Number(row && row[key]);
      return Number.isFinite(val) ? val : 0;
    }

    function renderComplianceTable(rows) {
      const body = adRowsTable.querySelector('tbody');
      if (!rows.length) {
        body.innerHTML = '<tr><td colspan="6">No attendance compliance rows found for selected month.</td></tr>';
        return;
      }
      body.innerHTML = rows.map((row) => {
        const percent = rowNumber(row, 'compliance_percent');
        return `<tr>
          <td>${escapeHtml(row.full_name || '-')}</td>
          <td>${escapeHtml(row.employee_code || '-')}</td>
          <td>${escapeHtml(row.expected_periods || 0)}</td>
          <td>${escapeHtml(row.actual_periods || 0)}</td>
          <td>${escapeHtml(row.marked_days || 0)}</td>
          <td><span class="pill">${percent.toFixed(1)}%</span></td>
        </tr>`;
      }).join('');
    }

    function renderBarChart(rows) {
      if (!rows.length) {
        adBarChart.innerHTML = '<div class="ad-empty">No ranking data</div>';
        return;
      }
      const top = [...rows]
        .sort((a, b) => rowNumber(b, 'compliance_percent') - rowNumber(a, 'compliance_percent'))
        .slice(0, 6);
      adBarChart.innerHTML = top.map((row) => {
        const pct = Math.max(0, Math.min(100, rowNumber(row, 'compliance_percent')));
        return `<div class="ad-bar-item">
          <div class="ad-bar-label">${escapeHtml(row.full_name || 'Teacher')}</div>
          <div class="ad-bar-track"><div class="ad-bar-fill" style="--w:${pct}%"></div></div>
          <div class="ad-bar-value">${pct.toFixed(1)}%</div>
        </div>`;
      }).join('');
      requestAnimationFrame(() => {
        adBarChart.querySelectorAll('.ad-bar-fill').forEach((el) => el.classList.add('animate'));
      });
    }

    function renderTrend(rows) {
      const points = [...rows]
        .sort((a, b) => rowNumber(a, 'compliance_percent') - rowNumber(b, 'compliance_percent'))
        .slice(0, 8)
        .map((row) => ({
          shortName: String(row.full_name || 'N/A').split(' ')[0].slice(0, 8),
          value: Math.max(0, Math.min(100, rowNumber(row, 'compliance_percent')))
        }));

      if (!points.length) {
        adTrendPath.setAttribute('d', '');
        adTrendArea.setAttribute('d', '');
        adTrendDots.innerHTML = '';
        adTrendLabels.innerHTML = '<span class="ad-empty">No trend data</span>';
        return;
      }

      const width = 520;
      const height = 220;
      const left = 20;
      const right = 500;
      const top = 20;
      const bottom = 190;
      const step = points.length > 1 ? (right - left) / (points.length - 1) : 0;

      const coords = points.map((point, idx) => {
        const x = left + idx * step;
        const y = bottom - ((point.value / 100) * (bottom - top));
        return { ...point, x, y };
      });

      const path = coords.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
      const area = `${path} L ${coords[coords.length - 1].x.toFixed(2)} ${height} L ${coords[0].x.toFixed(2)} ${height} Z`;

      adTrendPath.setAttribute('d', path);
      adTrendArea.setAttribute('d', area);
      const len = adTrendPath.getTotalLength();
      adTrendPath.style.strokeDasharray = String(len);
      adTrendPath.style.strokeDashoffset = String(len);
      requestAnimationFrame(() => {
        adTrendPath.classList.add('animate');
        adTrendPath.style.strokeDashoffset = '0';
      });

      adTrendDots.innerHTML = coords.map((p) => `<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="4.2"></circle>`).join('');
      adTrendLabels.innerHTML = coords.map((p) => `<span title="${escapeHtml(p.shortName)}: ${p.value.toFixed(1)}%">${escapeHtml(p.shortName)}</span>`).join('');
    }

    function renderDonut(actual, expected) {
      const pct = expected > 0 ? (actual / expected) * 100 : 0;
      const safe = Math.max(0, Math.min(100, pct));
      const radius = 68;
      const circumference = 2 * Math.PI * radius;
      adDonutProgress.style.strokeDasharray = `${circumference} ${circumference}`;
      adDonutProgress.style.strokeDashoffset = String(circumference);
      requestAnimationFrame(() => {
        adDonutProgress.style.strokeDashoffset = String(circumference * (1 - safe / 100));
      });
      animateNumber(adDonutPercent, safe, (v) => `${v.toFixed(1)}%`);
      adDonutMeta.textContent = `${formatCompact(actual)} / ${formatCompact(expected)}`;
    }

    function renderAttendanceAnalytics(rows) {
      const expected = rows.reduce((sum, row) => sum + rowNumber(row, 'expected_periods'), 0);
      const actual = rows.reduce((sum, row) => sum + rowNumber(row, 'actual_periods'), 0);
      const teachers = rows.length;
      const avg = expected > 0 ? (actual / expected) * 100 : 0;

      animateNumber(adAvgCompliance, avg, (v) => `${v.toFixed(1)}%`);
      animateNumber(adExpectedPeriods, expected, (v) => formatCompact(v));
      animateNumber(adActualPeriods, actual, (v) => formatCompact(v));
      animateNumber(adTeachersCovered, teachers, (v) => String(Math.round(v)));

      renderDonut(actual, expected);
      renderTrend(rows);
      renderBarChart(rows);
      renderComplianceTable(rows);
    }

    async function loadAttendanceLookups(forceInstitutionId) {
      const active = window.GGShell.getActiveProfile() || {};
      const institutionId = String(forceInstitutionId || attendanceState.institutionId || active.tenantId || '');
      const query = new URLSearchParams({ token: window.GGShell.getSessionToken() });
      if (institutionId) query.set('institutionId', institutionId);

      const out = await window.GGShell.getJson(window.GGShell.api('/attendance/lookups?' + query.toString()));
      if (!out.ok) return out;

      attendanceState.institutions = Array.isArray(out.institutions) ? out.institutions : [];
      attendanceState.campuses = Array.isArray(out.campuses) ? out.campuses : [];
      attendanceState.institutionId = String(out.institutionId || institutionId || '');

      populateSelect(adInstitutionInput, attendanceState.institutions, attendanceState.institutionId, 'All Institutions');
      attendanceState.institutionId=window.GGShell.selectContext(adInstitutionInput);
      const previousCampus = attendanceState.campusId;
      populateSelect(adCampusInput, attendanceState.campuses, previousCampus, 'All Campuses');
      attendanceState.campusId=window.GGShell.selectContext(adCampusInput);
      return { ok: true };
    }

    async function loadAttendanceCompliance(refresh=false) {
      setAttendanceStatus('Loading attendance analytics...');
      setProgressChip('Syncing...');

      const query = new URLSearchParams({ token: window.GGShell.getSessionToken() });
      if (attendanceState.institutionId) query.set('institutionId', attendanceState.institutionId);
      if (attendanceState.campusId) query.set('campusId', attendanceState.campusId);
      if (attendanceState.month) query.set('month', attendanceState.month);
      if (refresh) query.set('refresh','1');

      const out = await window.GGShell.getJson(window.GGShell.api('/attendance/compliance?' + query.toString()));
      if (!out.ok) {
        setProgressChip('Failed');
        setAttendanceStatus(out.error || 'Unable to load attendance compliance', true);
        renderAttendanceAnalytics([]);
        return;
      }

      attendanceState.rows = Array.isArray(out.rows) ? out.rows : [];
      renderAttendanceAnalytics(attendanceState.rows);
      const missing=Number(out.diagnostics?.unmappedActors || 0);
      missingStaff.hidden=!missing;
      missingStaff.textContent=missing?missing+' attendance '+(missing===1?'session has':'sessions have')+' no staff member recorded.':'';
      const label = attendanceState.rows.length
        ? `Updated ${attendanceState.rows.length} teacher row(s)`
        : 'No compliance rows';
      setProgressChip(label);
      setAttendanceStatus(`Attendance analytics ready for ${escapeHtml(out.month || attendanceState.month)}.`);
    }

    async function loadAttendanceDashboard(refresh=false) {
      adLoadBtn.disabled = true;
      adRefreshBtn.disabled = true;
      try {
        const lookupOut = await loadAttendanceLookups(attendanceState.institutionId);
        if (!lookupOut.ok) {
          setAttendanceStatus(lookupOut.error || 'Unable to load attendance lookups', true);
          setProgressChip('Failed');
          return;
        }
        await loadAttendanceCompliance(refresh);
      } finally {
        adLoadBtn.disabled = false;
        adRefreshBtn.disabled = false;
      }
    }

    async function updateTaskState(taskType, action, snoozeUntil) {
      const active = window.GGShell.getActiveProfile() || {};
      const payload = {
        token: window.GGShell.getSessionToken(),
        institutionId: String(active.tenantId || ''),
        taskType: String(taskType || ''),
        action: String(action || '')
      };
      if (snoozeUntil) payload.snoozeUntil = snoozeUntil;
      const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/tasks/state'), payload);
      return out;
    }

    function bindTaskActions() {
      tasksListWrap.querySelectorAll('button[data-task-action="done"]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const taskType = String(btn.getAttribute('data-task-type') || '');
          if (!taskType) return;
          setTasksStatus('Marking task done...');
          const out = await updateTaskState(taskType, 'DONE');
          if (!out.ok) return setTasksStatus(out.error || 'Unable to mark task done', true);
          await loadTasks();
        });
      });
      tasksListWrap.querySelectorAll('button[data-task-action="snooze"]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const taskType = String(btn.getAttribute('data-task-type') || '');
          if (!taskType) return;
          const until = new Date();
          until.setDate(until.getDate() + 2);
          setTasksStatus('Snoozing task for 2 days...');
          const out = await updateTaskState(taskType, 'SNOOZE', until.toISOString());
          if (!out.ok) return setTasksStatus(out.error || 'Unable to snooze task', true);
          await loadTasks();
        });
      });
      tasksListWrap.querySelectorAll('button[data-task-action="reset"]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const taskType = String(btn.getAttribute('data-task-type') || '');
          if (!taskType) return;
          setTasksStatus('Restoring task...');
          const out = await updateTaskState(taskType, 'RESET');
          if (!out.ok) return setTasksStatus(out.error || 'Unable to restore task', true);
          await loadTasks();
        });
      });
    }

    let taskGeneration=0;
    async function loadTasks() {
      // Switched workspaces own their pending list and review actions.
      if(selected?.transport)return;
      const generation=++taskGeneration;
      const shell=window.GGShell;
      const active=shell.getActiveProfile();
      const family=['PARENT','STUDENT','VENDOR','ALUMNI_USER'].includes(active.roleCode);
      tasksListWrap.replaceChildren();
      setTasksStatus('Loading tasks...');
      if(shell.networkUnavailable()){
        const sync=window.GGSync,owner=sync?.identity(),epoch=localStorage.getItem('gg_read_epoch');
        const valid=()=>!!owner&&owner===sync.identity()&&generation===taskGeneration&&
          epoch===localStorage.getItem('gg_read_epoch')&&active===shell.getActiveProfile()&&!shell.workspaceOwner?.();
        const work=await window.GGFlows?.selections(null,valid)||[];
        if(!valid())return;
        let expires=Infinity;
        const rows=[],links=new Set();
        const add=(path,label,until)=>{
          if(links.has(path)||!(until>Date.now()))return;
          links.add(path);
          expires=Math.min(expires,until);
          rows.push({label,path});
        };
        for(const {path,pack} of work)add(path,pack.title||path.replaceAll('_',' '),pack.expires);
        for(const [page,key,label,permission=page] of [
          ['timetable','feed:work:timetable','Timetable'],['timetable','feed:timetable','Timetable'],
          ['homework_parent','feed:homework','Homework'],['manage_homework','feed:homework-editor','Manage homework'],
          ['attendance_take','teacher-roster','Take attendance'],['students','teacher-directory','My students'],
          ['attendance_parent','feed:attendance','Attendance'],['attendance_leaves','feed:leaves','Leaves','leaves_root'],
          ['academic_calendar','feed:calendar','Calendar'],['circulars_feed','feed:circulars','Circulars'],
          ['notice_board','feed:notices','Notice Board']]){
          if(!valid())return;
          if(!shell.canSync(permission))continue;
          const record=await sync.read(key);
          if(record?.syncedAt<=Date.now())add(page,label,record.expires);
        }
        if(!valid())return;
        showTasks(rows,false);
        if(Number.isFinite(expires))setTimeout(()=>{
          if(generation===taskGeneration)tasksListWrap.replaceChildren();
        },Math.min(2147483647,expires-Date.now()+1));
        return;
      }
      if(family){setTasksStatus('');return;}
      const read=async(path,filters={})=>{
        const query=new URLSearchParams({institutionId:active.tenantId,...filters});
        return fetch(shell.api(path+'?'+query),{cache:'no-store',headers:{Authorization:'Bearer '+shell.getSessionToken()}})
          .then(r=>r.json()).catch(()=>({ok:false}));
      };
      const [out,circulars,leaves]=await Promise.all([read('/hr-staff/tasks'),
        shell.canOpen('manage_circulars')&&['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'].includes(active.roleCode)?
          read('/circulars',{bucket:'approval',pageSize:'5'}):null,
        shell.canOpen('attendance_leaves')?read('/attendance/leaves',{status:'PENDING',pageSize:'5'}):null]);
      if(generation!==taskGeneration||active.profileId!==shell.getActiveProfile()?.profileId)return;
      const rows=(out.ok&&Array.isArray(out.rows)?out.rows:[]).filter(row=>!row.isApprovalTask||
        shell.canOpen(row.taskType==='LEAVE_APPROVALS'?'leave_policy':'workflow_approvals'));
      if(circulars?.ok&&circulars.total)rows.unshift({taskType:'CIRCULAR_APPROVALS',label:circulars.total+' circulars awaiting approval',priority:'HIGH',isApprovalTask:true});
      if(leaves?.ok&&leaves.canReview&&leaves.total>0)rows.unshift({taskType:'STUDENT_LEAVE_APPROVALS',
        label:leaves.total+' student leave requests',priority:'HIGH',isApprovalTask:true});
      showTasks(rows,!out.ok||!!(leaves&&!leaves.ok));
    }
    function showTasks(rows,failed){
      const card=row=>{
          const href = row.path&&/^[a-z_]+$/.test(row.path)&&window.GGShell.networkUnavailable()
            ?'./'+row.path+'.html':taskActionHref(row.taskType);
          const taskType = String(row.taskType || '');
          const isDone = Boolean(row.done);
          const isSnoozed = Date.parse(row.snoozedUntil)>Date.now();
          const taskAction = isDone || isSnoozed
            ? `<button type="button" class="pill" data-task-action="reset" data-task-type="${escapeHtml(taskType)}">Reset</button>`
            : (row.canMarkDone ? `<button type="button" class="pill" data-task-action="done" data-task-type="${escapeHtml(taskType)}">Done</button>` : '') +
              (row.canSnooze ? `<button type="button" class="pill" data-task-action="snooze" data-task-type="${escapeHtml(taskType)}">Snooze 2 days</button>` : '');
          const title=escapeHtml(row.label || (row.isApprovalTask?'Pending approval':'Task'));
          const taskLabel = `${title}${isDone ? ' <span class="task-muted">(Done)</span>' : ''}${isSnoozed ? ` <span class="task-muted">(Snoozed until ${escapeHtml(formatDate(row.snoozedUntil))})</span>` : ''}`;
          const action=row.isApprovalTask?'Review':'Open';
          return `<article class="work-line"><strong>${taskLabel}</strong>${priorityChip(row.priority)}
            ${href?`<a class="pill" href="${href}" aria-label="${action} ${title}">${action}</a>`:''}
            ${row.isApprovalTask?'':taskAction}</article>`;
      };
      const approvals=rows.filter(x=>x.isApprovalTask);
      const pending=rows.filter(x=>!x.isApprovalTask&&x.visible!==false);
      const later=rows.filter(x=>!x.isApprovalTask&&x.visible===false);
      tasksListWrap.innerHTML=(approvals.length?'<h3>Approvals</h3>'+approvals.map(card).join(''):'')+
        (pending.length?'<h3>My tasks</h3>'+pending.map(card).join(''):'')+
        (later.length?'<details><summary>Done or snoozed ('+later.length+')</summary>'+later.map(card).join('')+'</details>':'');
      bindTaskActions();
      setTasksStatus(failed?'Some tasks could not be loaded. Refresh to retry.':pending.length||approvals.length?'':'No pending tasks.',!!failed);
    }

    function bindAttendanceEvents() {
      adMonthInput.value = attendanceState.month;
      adInstitutionInput.addEventListener('change', async () => {
        attendanceState.institutionId = String(adInstitutionInput.value || '');
        attendanceState.campusId = '';
        await loadAttendanceDashboard();
      });
      adCampusInput.addEventListener('change', () => {
        attendanceState.campusId = String(adCampusInput.value || '');
      });
      adMonthInput.addEventListener('change', () => {
        attendanceState.month = String(adMonthInput.value || monthKey(new Date()));
      });
      adLoadBtn.addEventListener('click', async () => {
        attendanceState.campusId = String(adCampusInput.value || '');
        attendanceState.month = String(adMonthInput.value || monthKey(new Date()));
        await loadAttendanceCompliance();
      });
      adRefreshBtn.addEventListener('click', ()=>loadAttendanceDashboard(true));
    }

    function showSelectedTab() {
      const tasks = location.hash === '#tasks';
      setTab(tasks ? 'tasks' : 'dashboard');
      if(tasks)void loadTasks();
    }
    dashboardTabBtn.addEventListener('click', () => { location.hash = 'dashboard'; });
    tasksTabBtn.addEventListener('click', () => { location.hash = 'tasks'; });
    window.addEventListener('hashchange', showSelectedTab);
    showSelectedTab();
    if(window.GGShell.networkUnavailable()){
      tasksLoadBtn.onclick=()=>location.reload();
    }else tasksLoadBtn.addEventListener('click', loadTasks);

    if(selected?.transport){
      if(selected.valid())window.GGDashboard(document.getElementById('roleHome'),null,null,selected.projection,selected.record.syncedAt);
      return;
    }
    bindAttendanceEvents();
    window.GGDashboard(document.getElementById('roleHome'),dashSubAttendancePane,campusId=>{
      attendanceState.institutionId=window.GGShell.getActiveProfile().tenantId;
      attendanceState.campusId=campusId||'';
      return loadAttendanceDashboard();
    });
  })();
})();

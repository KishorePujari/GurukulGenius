(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Analytic Overview',
    activeNav: 'dashboard',
    contentHtml: `
      <section class="dashboard-top-tabs-shell" aria-label="Dashboard navigation">
        <div class="dashboard-tabbar dashboard-tabbar-browser" role="tablist" aria-label="Dashboard tabs">
          <button id="dashboardTabBtn" class="dashboard-tab-btn active" type="button" role="tab" aria-selected="true">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.8v-5.3a2.2 2.2 0 0 0-4.4 0V21H5a1 1 0 0 1-1-1z"/></svg>
            <span>Dashboard</span>
          </button>
          <button id="tasksTabBtn" class="dashboard-tab-btn" type="button" role="tab" aria-selected="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3zm0 4H4v12h16V7h-3v2H7zm2 4h6v2H9zm0 4h6v2H9z"/></svg>
            <span>Tasks</span>
          </button>
          <button id="notificationsTabBtn" class="dashboard-tab-btn" type="button" role="tab" aria-selected="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22a2.5 2.5 0 0 0 2.4-2h-4.8A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 1 0-14 0v5L3 18v1h18v-1z"/></svg>
            <span>Notifications</span>
          </button>
          <button id="profileTabBtn" class="dashboard-tab-btn" type="button" role="tab" aria-selected="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.3 0-8 2.1-8 4.5V21h16v-2.5c0-2.4-3.7-4.5-8-4.5z"/></svg>
            <span>Profile</span>
          </button>
          <button id="guruTabBtn" class="dashboard-tab-btn" type="button" role="tab" aria-selected="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C7 3 3 6.8 3 11.4c0 2.6 1.3 4.9 3.4 6.5V22l3.6-2c.6.1 1.3.2 2 .2 5 0 9-3.8 9-8.6S17 3 12 3zm-3.2 9.1a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4zm3.2 0a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4zm3.2 0a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4z"/></svg>
            <span>GURU</span>
          </button>
        </div>
      </section>

      <section id="dashboardTabPane">
        <article class="dash-card dashboard-subtabs-card">
          <div class="dashboard-subtabs" role="tablist" aria-label="Dashboard sections">
            <button id="dashSubAttendanceBtn" class="dashboard-subtab-btn active" type="button" role="tab" aria-selected="true">Attendance</button>
            <button id="dashSubAcademicsBtn" class="dashboard-subtab-btn" type="button" role="tab" aria-selected="false">Academics</button>
            <button id="dashSubFinanceBtn" class="dashboard-subtab-btn" type="button" role="tab" aria-selected="false">Finance</button>
            <button id="dashSubOpsBtn" class="dashboard-subtab-btn" type="button" role="tab" aria-selected="false">Operations</button>
          </div>
        </article>

        <section id="dashSubAttendancePane" class="dashboard-subpane">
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
            <div class="ad-diag-row">
              <span class="pill">Sessions <strong id="adDiagSessions">0</strong></span>
              <span class="pill">Mapped <strong id="adDiagMapped">0</strong></span>
              <span class="pill">Unmapped <strong id="adDiagUnmapped">0</strong></span>
            </div>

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

        <section id="dashSubAcademicsPane" class="dashboard-subpane hidden">
          <article class="dash-card"><div class="dash-card-head"><h3>Academics</h3></div><p class="msg">Coming next.</p></article>
        </section>
        <section id="dashSubFinancePane" class="dashboard-subpane hidden">
          <article class="dash-card"><div class="dash-card-head"><h3>Finance</h3></div><p class="msg">Coming next.</p></article>
        </section>
        <section id="dashSubOpsPane" class="dashboard-subpane hidden">
          <article class="dash-card"><div class="dash-card-head"><h3>Operations</h3></div><p class="msg">Coming next.</p></article>
        </section>
      </section>

      <section id="tasksTabPane" class="dash-card hidden">
        <div class="dash-card-head"><h3>Action Tasks</h3><button id="tasksLoadBtn" type="button" class="pill">Refresh</button></div>
        <div id="tasksListWrap" class="table-wrap"></div>
        <p id="tasksStatus" class="msg"></p>
      </section>
    `
  });

  (async () => {
    await window.GGShell.boot();
    document.body.classList.add('dashboard-with-top-tabs');
    const dashboardTabBtn = document.getElementById('dashboardTabBtn');
    const tasksTabBtn = document.getElementById('tasksTabBtn');
    const notificationsTabBtn = document.getElementById('notificationsTabBtn');
    const profileTabBtn = document.getElementById('profileTabBtn');
    const guruTabBtn = document.getElementById('guruTabBtn');
    const dashboardPane = document.getElementById('dashboardTabPane');
    const tasksPane = document.getElementById('tasksTabPane');
    const tasksLoadBtn = document.getElementById('tasksLoadBtn');
    const tasksListWrap = document.getElementById('tasksListWrap');
    const tasksStatus = document.getElementById('tasksStatus');

    const dashSubAttendanceBtn = document.getElementById('dashSubAttendanceBtn');
    const dashSubAcademicsBtn = document.getElementById('dashSubAcademicsBtn');
    const dashSubFinanceBtn = document.getElementById('dashSubFinanceBtn');
    const dashSubOpsBtn = document.getElementById('dashSubOpsBtn');
    const dashSubAttendancePane = document.getElementById('dashSubAttendancePane');
    const dashSubAcademicsPane = document.getElementById('dashSubAcademicsPane');
    const dashSubFinancePane = document.getElementById('dashSubFinancePane');
    const dashSubOpsPane = document.getElementById('dashSubOpsPane');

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
    const adDiagSessions = document.getElementById('adDiagSessions');
    const adDiagMapped = document.getElementById('adDiagMapped');
    const adDiagUnmapped = document.getElementById('adDiagUnmapped');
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
      tasksStatus.style.color = isError ? '#b42318' : '';
    }

    function setAttendanceStatus(text, isError) {
      adStatus.textContent = String(text || '');
      adStatus.style.color = isError ? '#b42318' : '';
    }

    function setDashboardSubTab(tabName) {
      const isAttendance = tabName === 'attendance';
      const isAcademics = tabName === 'academics';
      const isFinance = tabName === 'finance';
      const isOps = tabName === 'ops';
      dashSubAttendanceBtn.classList.toggle('active', isAttendance);
      dashSubAcademicsBtn.classList.toggle('active', isAcademics);
      dashSubFinanceBtn.classList.toggle('active', isFinance);
      dashSubOpsBtn.classList.toggle('active', isOps);
      dashSubAttendanceBtn.setAttribute('aria-selected', isAttendance ? 'true' : 'false');
      dashSubAcademicsBtn.setAttribute('aria-selected', isAcademics ? 'true' : 'false');
      dashSubFinanceBtn.setAttribute('aria-selected', isFinance ? 'true' : 'false');
      dashSubOpsBtn.setAttribute('aria-selected', isOps ? 'true' : 'false');
      dashSubAttendancePane.classList.toggle('hidden', !isAttendance);
      dashSubAcademicsPane.classList.toggle('hidden', !isAcademics);
      dashSubFinancePane.classList.toggle('hidden', !isFinance);
      dashSubOpsPane.classList.toggle('hidden', !isOps);
    }

    function setTab(mode) {
      const isTasks = mode === 'tasks';
      const isDashboard = mode === 'dashboard';
      dashboardTabBtn.classList.toggle('active', isDashboard);
      tasksTabBtn.classList.toggle('active', isTasks);
      notificationsTabBtn.classList.toggle('active', mode === 'notifications');
      profileTabBtn.classList.toggle('active', mode === 'profile');
      guruTabBtn.classList.toggle('active', mode === 'guru');
      dashboardTabBtn.setAttribute('aria-selected', isDashboard ? 'true' : 'false');
      tasksTabBtn.setAttribute('aria-selected', isTasks ? 'true' : 'false');
      notificationsTabBtn.setAttribute('aria-selected', mode === 'notifications' ? 'true' : 'false');
      profileTabBtn.setAttribute('aria-selected', mode === 'profile' ? 'true' : 'false');
      guruTabBtn.setAttribute('aria-selected', mode === 'guru' ? 'true' : 'false');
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
      return './dashboard.html';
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
      const previousCampus = attendanceState.campusId;
      populateSelect(adCampusInput, attendanceState.campuses, previousCampus, 'All Campuses');
      if (previousCampus && !attendanceState.campuses.some((x) => x.id === previousCampus)) {
        attendanceState.campusId = '';
      }
      return { ok: true };
    }

    async function loadAttendanceCompliance() {
      setAttendanceStatus('Loading attendance analytics...');
      setProgressChip('Syncing...');

      const query = new URLSearchParams({ token: window.GGShell.getSessionToken() });
      if (attendanceState.institutionId) query.set('institutionId', attendanceState.institutionId);
      if (attendanceState.campusId) query.set('campusId', attendanceState.campusId);
      if (attendanceState.month) query.set('month', attendanceState.month);

      const out = await window.GGShell.getJson(window.GGShell.api('/attendance/compliance?' + query.toString()));
      if (!out.ok) {
        setProgressChip('Failed');
        setAttendanceStatus(out.error || 'Unable to load attendance compliance', true);
        renderAttendanceAnalytics([]);
        return;
      }

      attendanceState.rows = Array.isArray(out.rows) ? out.rows : [];
      renderAttendanceAnalytics(attendanceState.rows);
      const diagnostics = out.diagnostics || {};
      animateNumber(adDiagSessions, Number(diagnostics.sessions || 0), (v) => formatCompact(v));
      animateNumber(adDiagMapped, Number(diagnostics.mappedActors || 0), (v) => formatCompact(v));
      animateNumber(adDiagUnmapped, Number(diagnostics.unmappedActors || 0), (v) => formatCompact(v));
      const label = attendanceState.rows.length
        ? `Updated ${attendanceState.rows.length} teacher row(s)`
        : 'No compliance rows';
      setProgressChip(label);
      setAttendanceStatus(`Attendance analytics ready for ${escapeHtml(out.month || attendanceState.month)}.`);
    }

    async function loadAttendanceDashboard() {
      adLoadBtn.disabled = true;
      adRefreshBtn.disabled = true;
      try {
        const lookupOut = await loadAttendanceLookups(attendanceState.institutionId);
        if (!lookupOut.ok) {
          setAttendanceStatus(lookupOut.error || 'Unable to load attendance lookups', true);
          setProgressChip('Failed');
          return;
        }
        await loadAttendanceCompliance();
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

    async function loadTasks() {
      const active = window.GGShell.getActiveProfile() || {};
      const q = new URLSearchParams({
        token: window.GGShell.getSessionToken(),
        institutionId: String(active.tenantId || '')
      });
      setTasksStatus('Loading tasks...');
      const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/tasks?' + q.toString()));
      if (!out.ok) return setTasksStatus(out.error || 'Unable to load tasks', true);
      const rows = Array.isArray(out.rows) ? out.rows : [];
      tasksListWrap.innerHTML = '<table class="entity-table"><thead><tr><th>Task</th><th>Priority</th><th>Due</th><th>Count</th><th>Open</th><th>Task Action</th></tr></thead><tbody>' +
        (rows.map((row) => {
          const href = taskActionHref(row.taskType);
          const taskType = String(row.taskType || '');
          const isDone = Boolean(row.done);
          const isSnoozed = Boolean(row.snoozedUntil);
          const taskAction = isDone || isSnoozed
            ? `<button type="button" class="pill" data-task-action="reset" data-task-type="${escapeHtml(taskType)}">Reset</button>`
            : (Boolean(row.canMarkDone) || Boolean(row.canSnooze)
              ? `<button type="button" class="pill" data-task-action="done" data-task-type="${escapeHtml(taskType)}">Done</button>` +
                `${row.canSnooze ? `<button type="button" class="pill" data-task-action="snooze" data-task-type="${escapeHtml(taskType)}">Snooze 2d</button>` : ''}`
              : '<span class="task-muted">Auto</span>');
          const taskLabel = `${escapeHtml(row.label || row.taskType || '-')}${isDone ? ' <span class="task-muted">(Done)</span>' : ''}${isSnoozed ? ` <span class="task-muted">(Snoozed until ${escapeHtml(formatDate(row.snoozedUntil))})</span>` : ''}`;
          return `<tr><td>${taskLabel}</td><td>${priorityChip(row.priority)}</td><td>${escapeHtml(formatDate(row.dueDate))}</td><td>${escapeHtml(row.count || 0)}</td><td><a class="pill" href="${href}">Open</a></td><td>${taskAction}</td></tr>`;
        }).join('') || '<tr><td colspan="6">No pending tasks.</td></tr>') +
        '</tbody></table>';
      bindTaskActions();
      setTasksStatus('Loaded.');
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
      adRefreshBtn.addEventListener('click', loadAttendanceDashboard);
    }

    dashboardTabBtn.addEventListener('click', () => setTab('dashboard'));
    tasksTabBtn.addEventListener('click', async () => {
      setTab('tasks');
      await loadTasks();
    });
    notificationsTabBtn.addEventListener('click', () => {
      setTab('notifications');
      window.location.href = './notifications_communication.html';
    });
    profileTabBtn.addEventListener('click', () => {
      setTab('profile');
      window.location.href = './personal_settings.html';
    });
    guruTabBtn.addEventListener('click', () => {
      setTab('guru');
      const botLauncher = document.getElementById('botLauncher');
      if (botLauncher) botLauncher.click();
    });
    tasksLoadBtn.addEventListener('click', loadTasks);

    dashSubAttendanceBtn.addEventListener('click', () => setDashboardSubTab('attendance'));
    dashSubAcademicsBtn.addEventListener('click', () => setDashboardSubTab('academics'));
    dashSubFinanceBtn.addEventListener('click', () => setDashboardSubTab('finance'));
    dashSubOpsBtn.addEventListener('click', () => setDashboardSubTab('ops'));

    setDashboardSubTab('attendance');
    bindAttendanceEvents();
    await loadAttendanceDashboard();
  })();
})();

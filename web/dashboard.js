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
      <section class="kpi-grid">
        <article class="kpi-card"><span>Income</span><strong>$72,428</strong><small>+12% vs last month</small></article>
        <article class="kpi-card"><span>Orders</span><strong>24,210</strong><small>+8% vs last month</small></article>
        <article class="kpi-card"><span>Profit</span><strong>$46,787</strong><small>+10% vs last month</small></article>
        <article class="kpi-card"><span>Expenses</span><strong>$25,641</strong><small>-3% vs last month</small></article>
      </section>

      <section class="dash-grid">
        <section class="dash-left">
          <article class="dash-card">
            <div class="dash-card-head">
              <h3>Statistics</h3>
              <span class="pill">Weekly</span>
            </div>
            <div class="chart-block"></div>
          </article>

          <article class="dash-card">
            <div class="dash-card-head">
              <h3>Transactions</h3>
              <span class="pill">Latest</span>
            </div>
            <table class="tx-table">
              <thead><tr><th>Product</th><th>Customer</th><th>Status</th><th>Total</th></tr></thead>
              <tbody>
                <tr><td>School Diary</td><td>Arun</td><td><span class="pill">Processing</span></td><td>$94.00</td></tr>
                <tr><td>Fee Invoice</td><td>Jatin</td><td><span class="pill">Paid</span></td><td>$340.00</td></tr>
                <tr><td>Transport Card</td><td>Sneha</td><td><span class="pill">Pending</span></td><td>$66.00</td></tr>
              </tbody>
            </table>
          </article>
        </section>

        <aside class="dash-right">
          <article class="dash-card">
            <div class="dash-card-head"><h3>Recent Search</h3></div>
            <div class="mini-list"><div>Attendance Today</div><div>Fee Pending</div><div>Bus Route Alerts</div></div>
          </article>
        </aside>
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

    function setTasksStatus(text, isError) {
      tasksStatus.textContent = String(text || '');
      tasksStatus.style.color = isError ? '#b42318' : '';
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
  })();
})();

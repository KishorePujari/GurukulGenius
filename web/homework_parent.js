(function () {
  'use strict';

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toDate(value) {
    const raw = String(value || '').trim();
    if (!raw) return null;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return null;
    return d;
  }

  function dateKey(value) {
    const d = toDate(value);
    if (!d) return '';
    const yyyy = String(d.getFullYear());
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function niceDateHeading(key) {
    if (!key) return 'No Due Date';
    const today = new Date();
    const tKey = dateKey(today.toISOString());
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const tmKey = dateKey(tomorrow.toISOString());
    if (key === tKey) return 'Today';
    if (key === tmKey) return 'Tomorrow';
    const d = new Date(`${key}T00:00:00`);
    return d.toLocaleDateString(undefined, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  }

  function dayTone(key) {
    if (!key) return 'neutral';
    const today = new Date();
    const tKey = dateKey(today.toISOString());
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const tmKey = dateKey(tomorrow.toISOString());
    if (key === tKey) return 'today';
    if (key === tmKey) return 'tomorrow';
    if (key < tKey) return 'overdue';
    return 'upcoming';
  }

  function dueText(value) {
    const d = toDate(value);
    if (!d) return '-';
    return d.toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function deriveWardProgress(row) {
    const applicable = Number(row.applicableWards || 0);
    const submitted = Number(row.submittedWards || 0);
    const evaluated = Number(row.evaluatedWards || 0);
    const due = toDate(row.dueAt);
    const now = new Date();
    if (evaluated > 0) return { key: 'evaluated', label: 'Evaluated', detail: `${evaluated}/${applicable || submitted || 1} evaluated` };
    if (submitted > 0) return { key: 'submitted', label: 'Submitted', detail: `${submitted}/${applicable || submitted || 1} submitted` };
    if (due && due.getTime() < now.getTime()) return { key: 'late', label: 'Late Pending', detail: 'Submission pending' };
    return { key: 'pending', label: 'Pending', detail: applicable > 0 ? `For ${applicable} ward mapping` : 'Submission pending' };
  }

  window.GGShell.mountPage({
    title: 'Homework',
    activeNav: 'homework',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card hwp-root">' +
        '<div class="dash-card-head table-actions-head">' +
          '<h3>My Ward Homework</h3>' +
          '<button id="hwpRefreshBtn" type="button" class="pill hwp-refresh-btn">Refresh</button>' +
        '</div>' +
        '<div class="admin-filters table-filters hwp-filters">' +
          '<label class="masters-field"><span>Status</span><select id="hwpStatus"><option value="">All</option><option value="pending">Pending</option><option value="submitted">Submitted</option><option value="evaluated">Evaluated</option><option value="late">Late Pending</option></select></label>' +
          '<label class="masters-field"><span>Search</span><input id="hwpSearch" placeholder="Search title, subject, section" /></label>' +
          '<button id="hwpLoadBtn" type="button" class="pill hwp-load-btn">Load</button>' +
        '</div>' +
        '<div id="hwpSummaryChips" class="hwp-summary-chips"></div>' +
        '<p id="hwpMeta" class="msg hwp-meta"></p>' +
        '<section id="hwpFeed" class="card-grid-view"></section>' +
        '<p id="hwpStatusMsg" class="msg">Ready.</p>' +
      '</article>'
  });

  document.body.classList.add('masters-page');

  const el = {
    status: document.getElementById('hwpStatus'),
    search: document.getElementById('hwpSearch'),
    loadBtn: document.getElementById('hwpLoadBtn'),
    refreshBtn: document.getElementById('hwpRefreshBtn'),
    summaryChips: document.getElementById('hwpSummaryChips'),
    meta: document.getElementById('hwpMeta'),
    feed: document.getElementById('hwpFeed'),
    statusMsg: document.getElementById('hwpStatusMsg')
  };

  const state = {
    institutionId: '',
    rows: []
  };

  function setStatus(text, isError) {
    if (!(el.statusMsg instanceof HTMLElement)) return;
    el.statusMsg.textContent = String(text || '');
    el.statusMsg.style.color = isError ? '#b42318' : '';
  }

  async function loadInstitutionScope() {
    const out = await window.GGShell.getJson(window.GGShell.api(`/homework/lookups?token=${encodeURIComponent(window.GGShell.getSessionToken())}`));
    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to resolve homework context.', true);
      return false;
    }
    state.institutionId = String(out.institutionId || '').trim();
    return true;
  }

  function renderFeed() {
    if (!(el.feed instanceof HTMLElement)) return;
    const statusFilter = String((el.status && el.status.value) || '').trim().toLowerCase();
    const query = String((el.search && el.search.value) || '').trim().toLowerCase();
    const filtered = state.rows.filter((row) => {
      const p = deriveWardProgress(row);
      if (statusFilter && p.key !== statusFilter) return false;
      if (!query) return true;
      const blob = `${row.title || ''} ${row.subjectName || ''} ${row.sectionName || ''} ${row.courseName || ''}`.toLowerCase();
      return blob.includes(query);
    });

    const stats = {
      pending: 0,
      submitted: 0,
      evaluated: 0,
      late: 0
    };
    filtered.forEach((row) => {
      const progress = deriveWardProgress(row);
      if (Object.prototype.hasOwnProperty.call(stats, progress.key)) {
        stats[progress.key] += 1;
      }
    });
    if (el.summaryChips instanceof HTMLElement) {
      el.summaryChips.innerHTML =
        `<span class="cap-badge">Total ${filtered.length}</span>` +
        `<span class="cap-badge hwp-chip-pending">Pending ${stats.pending}</span>` +
        `<span class="cap-badge hwp-chip-submitted">Submitted ${stats.submitted}</span>` +
        `<span class="cap-badge hwp-chip-evaluated">Evaluated ${stats.evaluated}</span>` +
        `<span class="cap-badge hwp-chip-late">Late ${stats.late}</span>`;
    }

    if (el.meta instanceof HTMLElement) el.meta.textContent = `${filtered.length} homework item(s), latest due date first.`;

    if (!filtered.length) {
      el.feed.innerHTML = '<div class="dash-card hwp-empty"><p class="msg">No homework found for current ward context.</p></div>';
      return;
    }

    const grouped = new Map();
    filtered
      .slice()
      .sort((a, b) => {
        const ad = toDate(a.dueAt);
        const bd = toDate(b.dueAt);
        return (bd ? bd.getTime() : 0) - (ad ? ad.getTime() : 0);
      })
      .forEach((row) => {
        const key = dateKey(row.dueAt) || 'no-date';
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(row);
      });

    const sections = Array.from(grouped.entries()).map(([key, list]) => {
      const tone = dayTone(key);
      const cards = list.map((row) => {
        const progress = deriveWardProgress(row);
        const progressClass = `cap-badge hwp-status-chip hwp-status-${progress.key}`;
        return (
          '<article class="dash-card card-grid-item hwp-card">' +
            `<div class="dash-card-head hwp-card-head"><h3>${escapeHtml(row.title || '-')}</h3></div>` +
            `<p class="msg hwp-line"><strong>${escapeHtml(row.subjectName || '-')}</strong> • ${escapeHtml(row.courseName || '-')} • ${escapeHtml(row.sectionName || '-')}</p>` +
            `<p class="msg hwp-line">Due: ${escapeHtml(dueText(row.dueAt))}</p>` +
            `<p class="hwp-chip-line"><span class="${progressClass}">${escapeHtml(progress.label)}</span></p>` +
            `<p class="msg hwp-line">${escapeHtml(progress.detail)}</p>` +
            `<p class="hwp-actions"><a class="pill table-action hwp-open-btn" href="./homework_detail.html?id=${encodeURIComponent(String(row.homeworkId || ''))}">Open Details</a></p>` +
          '</article>'
        );
      }).join('');
      return (
        `<section class="dash-card hwp-day-section hwp-day-${escapeHtml(tone)}">` +
          `<div class="dash-card-head hwp-day-head"><h3>${escapeHtml(niceDateHeading(key))}</h3><span class="msg hwp-day-tag">${escapeHtml(tone === 'overdue' ? 'Needs Attention' : tone === 'today' ? 'Today Priority' : tone === 'tomorrow' ? 'Tomorrow' : 'Upcoming')}</span><span class="msg">${list.length} item(s)</span></div>` +
          `<div class="card-grid-view hwp-card-grid">${cards}</div>` +
        '</section>'
      );
    }).join('');

    el.feed.innerHTML = sections;
  }

  async function loadRows() {
    setStatus('Loading homework...');
    const out = await window.GGShell.getJson(window.GGShell.api(`/homework?${new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId: state.institutionId,
      page: '1',
      pageSize: '100',
      status: 'PUBLISHED'
    }).toString()}`));

    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to load homework.', true);
      return;
    }

    state.rows = Array.isArray(out.rows) ? out.rows : [];
    renderFeed();
    setStatus('Showing homework for active ward context.');
  }

  function bind() {
    if (el.loadBtn) el.loadBtn.addEventListener('click', renderFeed);
    if (el.refreshBtn) el.refreshBtn.addEventListener('click', loadRows);
    if (el.status) el.status.addEventListener('change', renderFeed);
    if (el.search) {
      el.search.addEventListener('input', renderFeed);
      el.search.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') renderFeed();
      });
    }
  }

  async function boot() {
    bind();
    const ok = await loadInstitutionScope();
    if (!ok) return;
    await loadRows();
  }

  window.GGShell.boot().then(boot);
})();

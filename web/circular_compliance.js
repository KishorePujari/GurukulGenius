(function () {
  'use strict';

  function esc(v) {
    return String(v || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtDate(v) {
    const raw = String(v || '').trim();
    if (!raw) return '-';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function mount() {
    window.GGShell.mountPage({
      title: 'Circular Compliance',
      activeNav: 'circular_compliance',
      includeContextPanel: false,
      contentHtml:
        window.GGShell.templates.adminTableCard({
          heading: 'Circular Compliance',
          filtersHtml:
            '<label><span>Institution</span><select id="ccInstitution"></select></label>' +
            '<label><span>Campus</span><select id="ccCampus"></select></label>' +
            '<button id="ccLoadBtn" type="button" class="pill">Load</button>' +
            '<select id="ccPageSize" class="table-page-size-select" aria-label="Page Size"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option><option value="100">100</option></select>' +
            '<button id="ccPrevBtn" type="button" class="pill">Prev</button>' +
            '<button id="ccNextBtn" type="button" class="pill">Next</button>',
          pageMetaId: 'ccPageMeta',
          tableHeadHtml:
            '<tr><th>Created</th><th>Title</th><th>Type</th><th>Status</th><th>Priority</th><th>Audience</th><th>Ack</th><th>Follow-up</th><th>Due</th><th>Actions</th></tr>',
          tableBodyId: 'ccBody',
          statusId: 'ccMsg'
        }) +
        '<article class="dash-card" style="margin-top:12px;">' +
        '  <h3 style="margin:0 0 10px;">Summary</h3>' +
        '  <div class="quick-stats" id="ccSummaryStats">' +
        '    <div class="quick-stat"><span>Total Circulars</span><strong id="ccSummaryTotal">0</strong></div>' +
        '    <div class="quick-stat"><span>Published</span><strong id="ccSummaryPublished">0</strong></div>' +
        '    <div class="quick-stat"><span>Total Acknowledged</span><strong id="ccSummaryAck">0</strong></div>' +
        '    <div class="quick-stat"><span>Recipients</span><strong id="ccSummaryAudience">0</strong></div>' +
        '  </div>' +
        '</article>'
    });

    document.body.classList.add('masters-page');
  }

  const el = {
    institution: null,
    campus: null,
    loadBtn: null,
    pageSize: null,
    prevBtn: null,
    nextBtn: null,
    pageMeta: null,
    body: null,
    msg: null,
    sumTotal: null,
    sumPublished: null,
    sumAck: null,
    sumAudience: null
  };

  function bindEls() {
    el.institution = document.getElementById('ccInstitution');
    el.campus = document.getElementById('ccCampus');
    el.loadBtn = document.getElementById('ccLoadBtn');
    el.pageSize = document.getElementById('ccPageSize');
    el.prevBtn = document.getElementById('ccPrevBtn');
    el.nextBtn = document.getElementById('ccNextBtn');
    el.pageMeta = document.getElementById('ccPageMeta');
    el.body = document.getElementById('ccBody');
    el.msg = document.getElementById('ccMsg');
    el.sumTotal = document.getElementById('ccSummaryTotal');
    el.sumPublished = document.getElementById('ccSummaryPublished');
    el.sumAck = document.getElementById('ccSummaryAck');
    el.sumAudience = document.getElementById('ccSummaryAudience');
  }

  const state = {
    institutionId: '',
    campusId: '',
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
    institutions: [],
    campuses: [],
    rows: []
  };

  function setMsg(t, err) {
    if (!(el.msg instanceof HTMLElement)) return;
    el.msg.textContent = String(t || '');
    el.msg.style.color = err ? 'var(--message-error,#b42318)' : '';
  }

  function fillSelect(selectEl, rows, allLabel, value) {
    if (!(selectEl instanceof HTMLSelectElement)) return;
    const opts = [];
    if (allLabel) opts.push(`<option value="">${esc(allLabel)}</option>`);
    for (const r of rows) opts.push(`<option value="${esc(r.id)}">${esc(r.name)}</option>`);
    selectEl.innerHTML = opts.join('');
    selectEl.value = value || '';
  }

  async function loadLookups() {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    const out = await window.GGShell.getJson(window.GGShell.api('/circulars/lookups?' + params.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load circular lookups');
    state.institutions = Array.isArray(out.institutions) ? out.institutions : [];
    state.campuses = Array.isArray(out.campuses) ? out.campuses : [];
    if (!state.institutionId) state.institutionId = String(out.institutionId || state.institutions[0]?.id || '');
    fillSelect(el.institution, state.institutions, state.institutions.length > 1 ? 'All Institutions' : '', state.institutionId);
    fillSelect(el.campus, state.campuses, 'All Campuses', state.campusId);
    state.institutionId=window.GGShell.selectContext(el.institution);
    state.campusId=window.GGShell.selectContext(el.campus);
    if (el.institution instanceof HTMLSelectElement) el.institution.disabled = state.institutions.length <= 1;
  }

  function renderSummary(summary) {
    if (el.sumTotal) el.sumTotal.textContent = String(Number(summary?.totalCirculars || 0));
    if (el.sumPublished) el.sumPublished.textContent = String(Number(summary?.publishedCirculars || 0));
    if (el.sumAck) el.sumAck.textContent = String(Number(summary?.totalAcknowledged || 0));
    if (el.sumAudience) el.sumAudience.textContent = String(Number(summary?.totalAudienceLinks || 0));
  }

  async function loadRows() {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    if (state.institutionId) params.set('institutionId', state.institutionId);
    if (state.campusId) params.set('campusId', state.campusId);
    params.set('page', String(state.page));
    params.set('pageSize', String(state.pageSize));

    const out = await window.GGShell.getJson(window.GGShell.api('/circulars/compliance/list?' + params.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load circular compliance');

    state.total = Number(out.total || 0);
    state.totalPages = Number(out.totalPages || 1);
    state.rows = Array.isArray(out.rows) ? out.rows : [];

    if (!(el.body instanceof HTMLElement)) return;
    if (!state.rows.length) {
      el.body.innerHTML = '<tr><td colspan="10">No compliance records found.</td></tr>';
    } else {
      el.body.innerHTML = state.rows.map((r) => {
        const circularId = String(r.circular_id || '');
        const openHref = `./circular_detail.html?id=${encodeURIComponent(circularId)}&institutionId=${encodeURIComponent(state.institutionId)}&showResponses=1`;
        return '<tr>' +
          `<td>${esc(fmtDate(r.created_at))}</td>` +
          `<td><strong>${esc(r.title)}</strong></td>` +
          `<td>${esc(r.circular_type)}</td>` +
          `<td>${esc(r.status)}</td>` +
          `<td>${esc(r.priority_level)}</td>` +
          `<td>${Number(r.audience_count || 0)}</td>` +
          `<td>${Number(r.ack_count || 0)}</td>` +
          `<td>${r.status!=='PUBLISHED'?'–':!r.pending_count?'Complete':Number(r.pending_count)+(Date.parse(r.due_at)<=Date.now()?' overdue':' pending')}</td>` +
          `<td>${esc(fmtDate(r.due_at))}</td>` +
          `<td><a class="pill" href="${openHref}">Open</a></td>` +
          '</tr>';
      }).join('');
    }

    renderSummary(out.summary || {});
    if (el.pageMeta instanceof HTMLElement) {
      el.pageMeta.textContent = `Page ${state.page} of ${state.totalPages} • ${state.total} record(s)`;
    }
    if (el.prevBtn instanceof HTMLButtonElement) el.prevBtn.disabled = state.page <= 1;
    if (el.nextBtn instanceof HTMLButtonElement) el.nextBtn.disabled = state.page >= state.totalPages;
    setMsg('Circular compliance loaded.');
  }

  function bind() {
    if (el.institution instanceof HTMLSelectElement) {
      el.institution.addEventListener('change', async () => {
        state.institutionId = el.institution.value;
        state.campusId = '';
        state.page = 1;
        await loadLookups();
        await loadRows();
      });
    }
    if (el.campus instanceof HTMLSelectElement) {
      el.campus.addEventListener('change', () => {
        state.campusId = el.campus.value;
      });
    }
    if (el.pageSize instanceof HTMLSelectElement) {
      el.pageSize.addEventListener('change', () => {
        state.pageSize = Number(el.pageSize.value || 10);
        state.page = 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load compliance', true));
      });
    }
    if (el.loadBtn instanceof HTMLButtonElement) {
      el.loadBtn.addEventListener('click', () => {
        state.campusId = el.campus instanceof HTMLSelectElement ? el.campus.value : '';
        state.page = 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load compliance', true));
      });
    }
    if (el.prevBtn instanceof HTMLButtonElement) {
      el.prevBtn.addEventListener('click', () => {
        if (state.page <= 1) return;
        state.page -= 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load compliance', true));
      });
    }
    if (el.nextBtn instanceof HTMLButtonElement) {
      el.nextBtn.addEventListener('click', () => {
        if (state.page >= state.totalPages) return;
        state.page += 1;
        loadRows().catch((e) => setMsg(e.message || 'Unable to load compliance', true));
      });
    }
  }

  async function boot() {
    mount();
    bindEls();
    try {
      await window.GGShell.boot();
      window.CircularTools.tabs('reports');
      state.institutionId = String((window.GGShell.getActiveProfile?.() || {}).institutionId || '');
      bind();
      window.GGShell.setBusy(true, 'Circulars', 'Loading circular compliance...');
      await loadLookups();
      await loadRows();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to load circular compliance', true);
    } finally {
      window.GGShell.setBusy(false);
    }
  }

  boot();
})();

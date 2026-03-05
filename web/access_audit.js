(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Access Audit',
    activeNav: 'access_audit',
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Sensitive Access Audit',
        filtersHtml:
          '<select id="auditInstitutionSelect"></select>' +
          '<select id="auditActionType"><option value="">All Actions</option><option value="READ">READ</option><option value="WRITE">WRITE</option><option value="MASKED_READ">MASKED_READ</option><option value="EXPORT">EXPORT</option></select>' +
          '<input id="auditFieldInput" placeholder="Field name filter" />' +
          '<input id="auditSearchInput" placeholder="Search entity/actor/reason" />' +
          '<input id="auditDateFromInput" type="date" />' +
          '<input id="auditDateToInput" type="date" />' +
          '<select id="auditPageSize"><option value="20" selected>20</option><option value="50">50</option><option value="100">100</option></select>' +
          '<button id="auditLoadBtn" type="button" class="pill">Load</button>' +
          '<button id="auditPrevBtn" type="button" class="pill">Prev</button>' +
          '<button id="auditNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'auditPageMeta',
        tableHeadHtml: '<tr><th>When</th><th>Module</th><th>Action</th><th>Field</th><th>Entity</th><th>Actor</th><th>Reason</th></tr>',
        tableBodyId: 'auditTableBody',
        statusId: 'auditStatus'
      })
  });

  const institutionSelect = document.getElementById('auditInstitutionSelect');
  const actionTypeInput = document.getElementById('auditActionType');
  const fieldInput = document.getElementById('auditFieldInput');
  const searchInput = document.getElementById('auditSearchInput');
  const dateFromInput = document.getElementById('auditDateFromInput');
  const dateToInput = document.getElementById('auditDateToInput');
  const pageSizeInput = document.getElementById('auditPageSize');
  const loadBtn = document.getElementById('auditLoadBtn');
  const prevBtn = document.getElementById('auditPrevBtn');
  const nextBtn = document.getElementById('auditNextBtn');
  const pageMetaEl = document.getElementById('auditPageMeta');
  const tableBody = document.getElementById('auditTableBody');
  const tableWrap = tableBody ? tableBody.closest('.table-wrap') : null;
  const tableCard = tableWrap ? tableWrap.closest('.dash-card') : null;
  const statusEl = document.getElementById('auditStatus');
  const viewSwitchWrap = document.createElement('div');
  viewSwitchWrap.className = 'staff-view-switch responsive-view-switch';
  viewSwitchWrap.innerHTML = '<button id="auditTableViewBtn" type="button" class="pill active">Table View</button><button id="auditCardViewBtn" type="button" class="pill">Card View</button>';
  const cardWrap = document.createElement('article');
  cardWrap.id = 'auditCardWrap';
  cardWrap.className = 'dash-card hidden';
  cardWrap.innerHTML = '<div id="auditCardList" class="responsive-card-grid"></div>';
  if (tableCard && tableCard.parentNode) {
    tableCard.parentNode.insertBefore(viewSwitchWrap, tableCard.nextSibling);
    tableCard.parentNode.insertBefore(cardWrap, viewSwitchWrap.nextSibling);
  }
  window.GGShell.setupTableControls({
    tableWrap,
    pageMeta: pageMetaEl,
    pageSize: pageSizeInput,
    prevBtn,
    nextBtn,
    viewSwitch: viewSwitchWrap
  });
  const tableViewBtn = document.getElementById('auditTableViewBtn');
  const cardViewBtn = document.getElementById('auditCardViewBtn');
  const cardList = document.getElementById('auditCardList');

  let page = 1;
  let pageSize = 20;
  let totalPages = 1;
  let rows = [];
  let auditViewMode = 'table';
  let preferredResponsiveMode = '';

  function cleanText(value) {
    return String(value || '').trim();
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildEntityLink(row) {
    const module = cleanText(row && row.module).toUpperCase();
    const entityId = cleanText(row && row.entityId);
    const entityName = escapeHtml((row && row.entityName) || '-');
    const institutionId = cleanText(institutionSelect.value);
    if (!entityId || !institutionId) return entityName;
    if (module === 'STUDENTS') {
      const editHref = `./students.html?institutionId=${encodeURIComponent(institutionId)}&focusStudentId=${encodeURIComponent(entityId)}&focusMode=edit`;
      const sensitiveHref = `./students.html?institutionId=${encodeURIComponent(institutionId)}&focusStudentId=${encodeURIComponent(entityId)}&focusMode=sensitive`;
      return (
        `<div class="table-link-stack">` +
          `<a href="${editHref}" class="table-link">${entityName}</a>` +
          `<span class="table-link-actions"><a href="${editHref}" class="table-link-action">Edit</a><a href="${sensitiveHref}" class="table-link-action">Sensitive</a></span>` +
        `</div>`
      );
    }
    if (module === 'STAFF') {
      const editHref = `./staff_settings.html?institutionId=${encodeURIComponent(institutionId)}&focusStaffId=${encodeURIComponent(entityId)}&focusMode=edit`;
      const sensitiveHref = `./staff_settings.html?institutionId=${encodeURIComponent(institutionId)}&focusStaffId=${encodeURIComponent(entityId)}&focusMode=sensitive`;
      return (
        `<div class="table-link-stack">` +
          `<a href="${editHref}" class="table-link">${entityName}</a>` +
          `<span class="table-link-actions"><a href="${editHref}" class="table-link-action">Edit</a><a href="${sensitiveHref}" class="table-link-action">Sensitive</a></span>` +
        `</div>`
      );
    }
    return entityName;
  }

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? '#b42318' : '';
  }

  function updatePager(total) {
    pageMetaEl.textContent = `Page ${page} of ${Math.max(1, totalPages)} • ${total} record(s)`;
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = page >= totalPages;
  }

  function setViewMode(nextMode) {
    auditViewMode = nextMode === 'card' ? 'card' : 'table';
    if (tableWrap) tableWrap.classList.toggle('hidden', auditViewMode !== 'table');
    if (cardWrap) cardWrap.classList.toggle('hidden', auditViewMode !== 'card');
    if (tableViewBtn) tableViewBtn.classList.toggle('active', auditViewMode === 'table');
    if (cardViewBtn) cardViewBtn.classList.toggle('active', auditViewMode === 'card');
  }

  function applyResponsiveViewMode() {
    const isDesktop = window.innerWidth > 1100;
    if (!isDesktop) {
      setViewMode('card');
      return;
    }
    const target = preferredResponsiveMode === 'card' ? 'card' : 'table';
    setViewMode(target);
  }

  function renderCards(inputRows) {
    if (!cardList) return;
    if (!Array.isArray(inputRows) || !inputRows.length) {
      cardList.innerHTML = '<div class="responsive-card-empty">No audit records found.</div>';
      return;
    }
    cardList.innerHTML = inputRows.map((row) => (
      '<article class="responsive-card-item">' +
        `<div class="responsive-card-head"><h4>${escapeHtml(row.module || '-')}</h4><span class="pill">${escapeHtml(row.actionType || '-')}</span></div>` +
        '<div class="responsive-card-meta">' +
          `<span>When: ${escapeHtml(String(row.createdAt || '').replace('T', ' ').replace('Z', ''))}</span>` +
          `<span>Field: ${escapeHtml(row.fieldName || '-')}</span>` +
          `<span>Entity: ${buildEntityLink(row)}</span>` +
          `<span>Actor: ${escapeHtml((row.actorName || '-') + (row.actorMobile ? ` (${row.actorMobile})` : ''))}</span>` +
          `<span>Reason: ${escapeHtml(row.accessReason || '-')}</span>` +
        '</div>' +
      '</article>'
    )).join('');
  }

  function renderRows(inputRows) {
    rows = Array.isArray(inputRows) ? inputRows : [];
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="7">No audit records found for selected filters. Use Sensitive action in Students/Staff to generate entries.</td></tr>';
      renderCards([]);
      return;
    }
    tableBody.innerHTML = rows.map((row) => (
      '<tr>' +
      `<td>${escapeHtml(String(row.createdAt || '').replace('T', ' ').replace('Z', ''))}</td>` +
      `<td>${escapeHtml(row.module || '-')}</td>` +
      `<td>${escapeHtml(row.actionType || '-')}</td>` +
      `<td>${escapeHtml(row.fieldName || '-')}</td>` +
      `<td>${buildEntityLink(row)}</td>` +
      `<td>${escapeHtml((row.actorName || '-') + (row.actorMobile ? ` (${row.actorMobile})` : ''))}</td>` +
      `<td>${escapeHtml(row.accessReason || '-')}</td>` +
      '</tr>'
    )).join('');
    renderCards(rows);
  }

  async function loadInstitutions() {
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api('/security/audit/institutions?token=' + encodeURIComponent(token)));
    if (!out.ok) throw new Error(out.error || 'Unable to load institutions');
    const options = Array.isArray(out.institutions) ? out.institutions : [];
    institutionSelect.innerHTML = options
      .map((x) => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}</option>`)
      .join('');
    const fallbackId = cleanText(out.defaultInstitutionId);
    if (fallbackId && options.some((x) => cleanText(x.id) === fallbackId)) {
      institutionSelect.value = fallbackId;
    }
  }

  async function loadRows() {
    const institutionId = cleanText(institutionSelect.value);
    if (!institutionId) {
      tableBody.innerHTML = '<tr><td colspan="7">Select institution.</td></tr>';
      renderCards([]);
      setStatus('Select institution to continue.', true);
      return;
    }
    const query = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId,
      page: String(page),
      pageSize: String(pageSize)
    });
    const actionType = cleanText(actionTypeInput.value);
    const fieldName = cleanText(fieldInput.value);
    const search = cleanText(searchInput.value);
    const dateFrom = cleanText(dateFromInput.value);
    const dateTo = cleanText(dateToInput.value);
    if (actionType) query.set('actionType', actionType);
    if (fieldName) query.set('fieldName', fieldName);
    if (search) query.set('search', search);
    if (dateFrom) query.set('dateFrom', dateFrom);
    if (dateTo) query.set('dateTo', dateTo);

    setStatus('Loading audit...');
    const out = await window.GGShell.getJson(window.GGShell.api('/security/audit/sensitive?' + query.toString()));
    if (!out.ok) {
      setStatus(out.error || 'Unable to load audit records', true);
      tableBody.innerHTML = '<tr><td colspan="7">Failed to load.</td></tr>';
      renderCards([]);
      return;
    }
    renderRows(out.rows || []);
    totalPages = Number(out.totalPages || 1);
    updatePager(Number(out.total || 0));
    setStatus('Loaded.');
  }

  loadBtn.addEventListener('click', async () => {
    page = 1;
    await loadRows();
  });
  if (tableViewBtn) tableViewBtn.addEventListener('click', () => {
    preferredResponsiveMode = 'table';
    applyResponsiveViewMode();
  });
  if (cardViewBtn) cardViewBtn.addEventListener('click', () => {
    preferredResponsiveMode = 'card';
    applyResponsiveViewMode();
  });
  window.addEventListener('resize', applyResponsiveViewMode);
  prevBtn.addEventListener('click', async () => {
    if (page <= 1) return;
    page -= 1;
    await loadRows();
  });
  nextBtn.addEventListener('click', async () => {
    if (page >= totalPages) return;
    page += 1;
    await loadRows();
  });
  pageSizeInput.addEventListener('change', async () => {
    pageSize = Number(pageSizeInput.value || 20);
    page = 1;
    await loadRows();
  });
  searchInput.addEventListener('keydown', async (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    page = 1;
    await loadRows();
  });
  institutionSelect.addEventListener('change', async () => {
    page = 1;
    await loadRows();
  });

  (async () => {
    await window.GGShell.boot();
    pageSize = Number(pageSizeInput.value || 20);
    try {
      await loadInstitutions();
      await loadRows();
      applyResponsiveViewMode();
    } catch (err) {
      setStatus(String(err && err.message ? err.message : err || 'Failed to load audit'), true);
    }
  })();
})();

(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Access Audit',
    activeNav: 'access_audit',
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Access Audit',
        filtersHtml:
          '<select id="auditTypeSelect" aria-label="Audit category"><option value="sensitive" selected>Sensitive Data Reads</option><option value="access_control">Capability / RBAC / Overrides</option></select>' +
          '<select id="auditInstitutionSelect" aria-label="Institution"></select>' +
          '<select id="auditActionType" aria-label="Action"><option value="">All Actions</option><option value="READ">READ</option><option value="WRITE">WRITE</option><option value="MASKED_READ">MASKED_READ</option><option value="EXPORT">EXPORT</option></select>' +
          '<input id="auditFieldInput" placeholder="Field name filter" />' +
          '<input id="auditEventCodeInput" class="hidden" placeholder="Event code filter (e.g. RBAC_)" />' +
          '<input id="auditSearchInput" placeholder="Search entity/actor/reason" />' +
          '<input id="auditDateFromInput" aria-label="Date from" type="date" />' +
          '<input id="auditDateToInput" aria-label="Date to" type="date" />' +
          '<select id="auditPageSize" aria-label="Records per page"><option value="20" selected>20</option><option value="50">50</option><option value="100">100</option></select>' +
          '<button id="auditLoadBtn" type="button" class="pill">Load</button>' +
          '<button id="auditPrevBtn" type="button" class="pill">Prev</button>' +
          '<button id="auditNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'auditPageMeta',
        tableHeadHtml: '<tr><th>When</th><th>Module</th><th>Action</th><th>Field</th><th>Entity</th><th>Actor</th><th>Reason</th></tr>',
        tableBodyId: 'auditTableBody',
        statusId: 'auditStatus'
      })
  });

  const auditTypeSelect = document.getElementById('auditTypeSelect');
  const institutionSelect = document.getElementById('auditInstitutionSelect');
  const actionTypeInput = document.getElementById('auditActionType');
  const fieldInput = document.getElementById('auditFieldInput');
  const eventCodeInput = document.getElementById('auditEventCodeInput');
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
  const tableHead = tableWrap ? tableWrap.querySelector('thead') : null;
  const tableCard = tableWrap ? tableWrap.closest('.dash-card') : null;
  const statusEl = document.getElementById('auditStatus');

  const mobilePanel=document.createElement('details');
  mobilePanel.className='dash-card';
  mobilePanel.innerHTML=`
    <summary>Mobile security &amp; offline access</summary>
    <p id="mobileSchool"></p>
    <div class="table-actions-right">
      <label>Offline access after verification <select id="offlineDays"></select></label>
      <button type="button" class="pill" id="saveOfflineDays">Save policy</button>
    </div>
    <p>Changes apply at the next verification. Revocation ends online sessions for this school.
    Offline phones keep access until they reconnect or their authorization expires.</p>
    <p role="status" class="msg" id="mobileStatus"></p>
    <div id="mobileDevices"></div>
    <div class="table-actions-right">
      <button type="button" class="pill" id="mobileBack">Previous</button>
      <button type="button" class="pill" id="mobileNext">Next</button>
    </div>`;
  const control=id=>mobilePanel.querySelector('#'+id);
  const days=control('offlineDays'),devices=control('mobileDevices'),notice=control('mobileStatus');
  for(const item of mobilePanel.querySelectorAll('button,select'))item.disabled=true;
  for(let day=1;day<=7;day++)days.add(new Option(day+(day===1?' day':' days'),day));
  let devicePage=1,sequence=0;
  async function loadMobile(change){
    const school=institutionSelect.value,version=++sequence;
    devices.replaceChildren();
    for(const item of mobilePanel.querySelectorAll('button,select'))item.disabled=true;
    control('mobileSchool').textContent=institutionSelect.selectedOptions[0]?.textContent||'Select an institution';
    notice.textContent='';
    if(!school||!mobilePanel.open)return;
    const send=payload=>window.GGShell.postJson(window.GGShell.api('/security/mobile-access'),
      {token:window.GGShell.getSessionToken(),institutionId:school,...payload});
    try {
      notice.textContent=change?'Saving…':'Loading devices…';
      if(change && !(await send({change})).ok)throw Error();
      if(version!==sequence)return;
      const out=await send({page:devicePage});
      if(version!==sequence||school!==institutionSelect.value)return;
      if(!out.ok)throw Error();
      days.value=String(out.days);
      days.disabled=control('saveOfflineDays').disabled=false;
      control('mobileBack').disabled=devicePage===1;
      control('mobileNext').disabled=!out.more;
      notice.textContent=(change?'Saved. ':'')+(out.devices.length?'Devices · Page '+devicePage:'No registered devices.');
      for(const device of out.devices){
        const row=document.createElement('article');
        row.className='dash-card';
        const name=document.createElement('strong');
        name.textContent=[device.name||'Previous user',device.campus,device.platform,device.id.slice(0,8)].filter(Boolean).join(' · ');
        const detail=document.createElement('p');
        detail.textContent=(device.blocked?'Revoked':'Allowed')+' · Last verified '+new Date(device.verifiedAt).toLocaleString();
        const action=document.createElement('button');
        action.type='button';
        action.className='pill';
        action.textContent=device.blocked?'Restore access':'Revoke access';
        action.addEventListener('click',()=>{
          if(version!==sequence||school!==institutionSelect.value)return;
          const message=action.textContent+' for '+name.textContent+' at '+control('mobileSchool').textContent+'? '+
            (device.blocked?'A new sign-in will be required.':'All users of this installation will lose access to this school.');
          if(window.confirm(message))void loadMobile({deviceId:device.id,blocked:!device.blocked});
        });
        row.append(name,detail,action);
        devices.append(row);
      }
    } catch {
      if(version===sequence)notice.textContent='Could not verify mobile settings. Reopen this panel to refresh.';
    }
  }
  mobilePanel.addEventListener('toggle',()=>{devicePage=1;void loadMobile();});
  control('saveOfflineDays').onclick=()=>loadMobile({days:Number(days.value)});
  control('mobileBack').onclick=()=>{devicePage--;void loadMobile();};
  control('mobileNext').onclick=()=>{devicePage++;void loadMobile();};

  const viewSwitchWrap = document.createElement('div');
  viewSwitchWrap.className = 'staff-view-switch responsive-view-switch';
  viewSwitchWrap.innerHTML =
    '<button id="auditTableViewBtn" type="button" class="pill active">Table View</button><button id="auditCardViewBtn" type="button" class="pill">Card View</button>';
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
  let auditMode = 'sensitive';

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
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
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
    setViewMode(preferredResponsiveMode === 'card' ? 'card' : 'table');
  }

  function renderTableHead() {
    if (!tableHead) return;
    if (auditMode === 'access_control') {
      tableHead.innerHTML =
        '<tr><th>When</th><th>Event</th><th>Status</th><th>Institution</th><th>Actor</th><th>Payload</th></tr>';
      return;
    }
    tableHead.innerHTML =
      '<tr><th>When</th><th>Module</th><th>Action</th><th>Field</th><th>Entity</th><th>Actor</th><th>Reason</th></tr>';
  }

  function renderCards(inputRows) {
    if (!cardList) return;
    if (!Array.isArray(inputRows) || !inputRows.length) {
      cardList.innerHTML = '<div class="responsive-card-empty">No audit records found.</div>';
      return;
    }

    if (auditMode === 'access_control') {
      cardList.innerHTML = inputRows
        .map((row) => {
          const payloadText = escapeHtml(JSON.stringify(row.payload || {}));
          return (
            '<article class="responsive-card-item">' +
            `<div class="responsive-card-head"><h4>${escapeHtml(row.eventCode || '-')}</h4><span class="pill">${escapeHtml(row.eventStatus || '-')}</span></div>` +
            '<div class="responsive-card-meta">' +
            `<span>When: ${escapeHtml(String(row.createdAt || '').replace('T', ' ').replace('Z', ''))}</span>` +
            `<span>Institution: ${escapeHtml(row.institutionName || '-')}</span>` +
            `<span>Actor: ${escapeHtml((row.actorName || '-') + (row.actorMobile ? ` (${row.actorMobile})` : ''))}</span>` +
            `<span>Payload: <code>${payloadText}</code></span>` +
            '</div>' +
            '</article>'
          );
        })
        .join('');
      return;
    }

    cardList.innerHTML = inputRows
      .map((row) => {
        return (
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
        );
      })
      .join('');
  }

  function renderRows(inputRows) {
    rows = Array.isArray(inputRows) ? inputRows : [];
    if (!rows.length) {
      const message =
        auditMode === 'access_control'
          ? 'No access-control mutation records found for selected filters.'
          : 'No sensitive access records found for selected filters.';
      tableBody.innerHTML = `<tr><td colspan="${auditMode === 'access_control' ? 6 : 7}">${message}</td></tr>`;
      renderCards([]);
      return;
    }

    if (auditMode === 'access_control') {
      tableBody.innerHTML = rows
        .map((row) => {
          return (
            '<tr>' +
            `<td>${escapeHtml(String(row.createdAt || '').replace('T', ' ').replace('Z', ''))}</td>` +
            `<td>${escapeHtml(row.eventCode || '-')}</td>` +
            `<td>${escapeHtml(row.eventStatus || '-')}</td>` +
            `<td>${escapeHtml(row.institutionName || '-')}</td>` +
            `<td>${escapeHtml((row.actorName || '-') + (row.actorMobile ? ` (${row.actorMobile})` : ''))}</td>` +
            `<td><code>${escapeHtml(JSON.stringify(row.payload || {}))}</code></td>` +
            '</tr>'
          );
        })
        .join('');
      renderCards(rows);
      return;
    }

    tableBody.innerHTML = rows
      .map((row) => {
        return (
          '<tr>' +
          `<td>${escapeHtml(String(row.createdAt || '').replace('T', ' ').replace('Z', ''))}</td>` +
          `<td>${escapeHtml(row.module || '-')}</td>` +
          `<td>${escapeHtml(row.actionType || '-')}</td>` +
          `<td>${escapeHtml(row.fieldName || '-')}</td>` +
          `<td>${buildEntityLink(row)}</td>` +
          `<td>${escapeHtml((row.actorName || '-') + (row.actorMobile ? ` (${row.actorMobile})` : ''))}</td>` +
          `<td>${escapeHtml(row.accessReason || '-')}</td>` +
          '</tr>'
        );
      })
      .join('');
    renderCards(rows);
  }

  function applyAuditModeUi() {
    auditMode = cleanText(auditTypeSelect && auditTypeSelect.value) || 'sensitive';
    const accessControlMode = auditMode === 'access_control';
    actionTypeInput.classList.toggle('hidden', accessControlMode);
    fieldInput.classList.toggle('hidden', accessControlMode);
    eventCodeInput.classList.toggle('hidden', !accessControlMode);
    searchInput.placeholder = accessControlMode
      ? 'Search event/actor/payload/institution'
      : 'Search entity/actor/reason';
    renderTableHead();
  }

  async function loadInstitutions() {
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(
      window.GGShell.api('/software-capabilities/audit/institutions?token=' + encodeURIComponent(token))
    );
    if (!out.ok) throw new Error(out.error || 'Unable to load institutions');
    const options = Array.isArray(out.institutions) ? out.institutions : [];
    institutionSelect.innerHTML = options.map((x) => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}</option>`).join('');
    const fallbackId = cleanText(out.defaultInstitutionId);
    if (fallbackId && options.some((x) => cleanText(x.id) === fallbackId)) {
      institutionSelect.value = fallbackId;
    }
  }

  async function loadRows() {
    const institutionId = cleanText(institutionSelect.value);
    if (!institutionId) {
      tableBody.innerHTML = `<tr><td colspan="${auditMode === 'access_control' ? 6 : 7}">Select institution.</td></tr>`;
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

    const search = cleanText(searchInput.value);
    const dateFrom = cleanText(dateFromInput.value);
    const dateTo = cleanText(dateToInput.value);
    if (search) query.set('search', search);
    if (dateFrom) query.set('dateFrom', dateFrom);
    if (dateTo) query.set('dateTo', dateTo);

    let endpoint = '/security/audit/sensitive';
    if (auditMode === 'access_control') {
      endpoint = '/software-capabilities/audit/mutations';
      const eventCode = cleanText(eventCodeInput.value);
      if (eventCode) query.set('eventCode', eventCode);
    } else {
      const actionType = cleanText(actionTypeInput.value);
      const fieldName = cleanText(fieldInput.value);
      if (actionType) query.set('actionType', actionType);
      if (fieldName) query.set('fieldName', fieldName);
    }

    setStatus('Loading audit...');
    const out = await window.GGShell.getJson(window.GGShell.api(`${endpoint}?${query.toString()}`));
    if (!out.ok) {
      setStatus(out.error || 'Unable to load audit records', true);
      tableBody.innerHTML = `<tr><td colspan="${auditMode === 'access_control' ? 6 : 7}">Failed to load.</td></tr>`;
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
  if (tableViewBtn) {
    tableViewBtn.addEventListener('click', () => {
      preferredResponsiveMode = 'table';
      applyResponsiveViewMode();
    });
  }
  if (cardViewBtn) {
    cardViewBtn.addEventListener('click', () => {
      preferredResponsiveMode = 'card';
      applyResponsiveViewMode();
    });
  }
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
    devicePage=1;
    void loadMobile();
    page = 1;
    await loadRows();
  });
  auditTypeSelect.addEventListener('change', async () => {
    applyAuditModeUi();
    page = 1;
    await loadRows();
  });

  (async () => {
    await window.GGShell.boot();
    pageSize = Number(pageSizeInput.value || 20);
    try {
      applyAuditModeUi();
      await loadInstitutions();
      if(['COMPANY_CEO','SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(window.GGShell.getRoleCode()) &&
          ['institution.manage','access_control.manage'].some(code=>window.GGShell.canUse(code)))
        tableCard?.before(mobilePanel);
      await loadRows();
      applyResponsiveViewMode();
    } catch (err) {
      setStatus(String((err && err.message) || err || 'Failed to load audit'), true);
    }
  })();
})();


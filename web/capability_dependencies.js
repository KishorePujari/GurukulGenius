(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Capability Dependencies',
    activeNav: 'capability_dependencies',
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Capability Dependencies',
        addBtnId: 'depOpenBtn',
        addBtnLabel: 'Add Dependency',
        pageMetaId: 'depMeta',
        filtersHtml:
          '<select id="depCapabilityFilter" aria-label="Capability"></select>' +
          '<select id="depTypeFilter" aria-label="Dependency type"><option value="">All Types</option><option value="HARD">HARD</option><option value="SOFT">SOFT</option></select>' +
          '<input id="depSearchInput" placeholder="Search source/dependency code" />' +
          '<button id="depLoadBtn" type="button" class="pill">Load</button>',
        tableHeadHtml:
          '<tr><th>Source Capability</th><th>Depends On</th><th>Type</th><th>Active</th><th>Actions</th></tr>',
        tableBodyId: 'depTableBody',
        statusId: 'depStatus'
      }) +
      window.GGShell.templates.adminModal({
        id: 'depModal',
        titleId: 'depHeading',
        title: 'Dependency Mapping',
        bodyHtml:
          '<input id="depIdInput" type="hidden" />' +
          '<label class="field"><span>Source Capability</span><select id="depSourceInput"></select></label>' +
          '<label class="field"><span>Depends On Capability</span><select id="depDependsOnInput"></select></label>' +
          '<label class="field"><span>Dependency Type</span><select id="depTypeInput"><option value="HARD">HARD</option><option value="SOFT">SOFT</option></select></label>' +
          '<label class="field"><span>Active</span><select id="depActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
          '<p id="depModalStatus" class="status-line"></p>',
        actionsHtml:
          '<button id="depCloseBtn" type="button" class="pill">Close</button>' +
          '<button id="depSaveBtn" type="button" class="pill primary">Save</button>'
      })
  });

  const token = () => window.GGShell.getSessionToken();
  const openBtn = document.getElementById('depOpenBtn');
  const loadBtn = document.getElementById('depLoadBtn');
  const capabilityFilter = document.getElementById('depCapabilityFilter');
  const typeFilter = document.getElementById('depTypeFilter');
  const searchInput = document.getElementById('depSearchInput');
  const tableBody = document.getElementById('depTableBody');
  const statusEl = document.getElementById('depStatus');

  const modal = document.getElementById('depModal');
  const depIdInput = document.getElementById('depIdInput');
  const depSourceInput = document.getElementById('depSourceInput');
  const depDependsOnInput = document.getElementById('depDependsOnInput');
  const depTypeInput = document.getElementById('depTypeInput');
  const depActiveInput = document.getElementById('depActiveInput');
  const modalStatus = document.getElementById('depModalStatus');
  const closeBtn = document.getElementById('depCloseBtn');
  const saveBtn = document.getElementById('depSaveBtn');

  let canManage = false;
  let capabilities = [];
  let rows = [];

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

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setModalStatus(text, isError) {
    modalStatus.textContent = String(text || '');
    modalStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function fillCapabilitySelects() {
    const options = ['<option value="">All Capabilities</option>']
      .concat(
        capabilities.map((item) => `<option value="${escapeHtml(item.capabilityCode)}">${escapeHtml(item.capabilityCode)} • ${escapeHtml(item.capabilityName)}</option>`)
      )
      .join('');
    capabilityFilter.innerHTML = options;

    const actionOptions = capabilities
      .map((item) => `<option value="${escapeHtml(item.capabilityCode)}">${escapeHtml(item.capabilityCode)} • ${escapeHtml(item.capabilityName)}</option>`)
      .join('');
    depSourceInput.innerHTML = actionOptions;
    depDependsOnInput.innerHTML = actionOptions;
  }

  function filteredRows() {
    const capabilityCode = cleanText(capabilityFilter.value).toUpperCase();
    const dependencyType = cleanText(typeFilter.value).toUpperCase();
    const q = cleanText(searchInput.value).toLowerCase();
    return rows.filter((row) => {
      if (capabilityCode) {
        const src = cleanText(row.sourceCapabilityCode).toUpperCase();
        const dep = cleanText(row.dependsOnCapabilityCode).toUpperCase();
        if (src !== capabilityCode && dep !== capabilityCode) return false;
      }
      if (dependencyType && cleanText(row.dependencyType).toUpperCase() !== dependencyType) return false;
      if (q) {
        const haystack = [
          row.sourceCapabilityCode,
          row.sourceCapabilityName,
          row.dependsOnCapabilityCode,
          row.dependsOnCapabilityName
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }

  function renderTable() {
    const out = filteredRows();
    if (!out.length) {
      tableBody.innerHTML = '<tr><td colspan="5">No dependency mappings found.</td></tr>';
      return;
    }
    tableBody.innerHTML = out
      .map((row) => {
        const id = escapeHtml(row.dependencyId || '');
        const actions = canManage
          ? `<button type="button" class="pill" data-action="edit" data-id="${id}">Modify</button> <button type="button" class="pill" data-action="remove" data-id="${id}">Deactivate</button>`
          : '<span class="context-meta">View only</span>';
        return (
          '<tr>' +
          `<td><strong>${escapeHtml(row.sourceCapabilityCode)}</strong><br/><span class="context-meta">${escapeHtml(row.sourceCapabilityName || '')}</span></td>` +
          `<td><strong>${escapeHtml(row.dependsOnCapabilityCode)}</strong><br/><span class="context-meta">${escapeHtml(row.dependsOnCapabilityName || '')}</span></td>` +
          `<td>${escapeHtml(row.dependencyType || 'HARD')}</td>` +
          `<td>${row.isActive ? 'true' : 'false'}</td>` +
          `<td>${actions}</td>` +
          '</tr>'
        );
      })
      .join('');
  }

  function openModal(item) {
    depIdInput.value = item ? String(item.dependencyId || '') : '';
    depSourceInput.value = item ? String(item.sourceCapabilityCode || '') : (capabilities[0]?.capabilityCode || '');
    depDependsOnInput.value = item ? String(item.dependsOnCapabilityCode || '') : (capabilities[1]?.capabilityCode || capabilities[0]?.capabilityCode || '');
    depTypeInput.value = item ? String(item.dependencyType || 'HARD') : 'HARD';
    depActiveInput.value = item ? (item.isActive ? 'true' : 'false') : 'true';
    setModalStatus('');
    modal.classList.remove('hidden');
  }

  function closeModal() {
    modal.classList.add('hidden');
  }

  async function saveDependency() {
    if (!canManage) return;
    const payload = {
      token: token(),
      dependencyId: cleanText(depIdInput.value) || undefined,
      sourceCapabilityCode: cleanText(depSourceInput.value).toUpperCase(),
      dependsOnCapabilityCode: cleanText(depDependsOnInput.value).toUpperCase(),
      dependencyType: cleanText(depTypeInput.value).toUpperCase() === 'SOFT' ? 'SOFT' : 'HARD',
      isActive: cleanText(depActiveInput.value) === 'true'
    };
    if (!payload.sourceCapabilityCode || !payload.dependsOnCapabilityCode) {
      setModalStatus('Both capability fields are required.', true);
      return;
    }
    if (payload.sourceCapabilityCode === payload.dependsOnCapabilityCode) {
      setModalStatus('Source and dependency capability must be different.', true);
      return;
    }
    setModalStatus('Saving...');
    saveBtn.disabled = true;
    const out = payload.dependencyId
      ? await window.GGShell.putJson(window.GGShell.api(`/software-capabilities/dependencies/${encodeURIComponent(payload.dependencyId)}`), payload)
      : await window.GGShell.postJson(window.GGShell.api('/software-capabilities/dependencies'), payload);
    saveBtn.disabled = false;
    if (!out.ok) {
      setModalStatus(out.error || 'Failed to save dependency mapping.', true);
      return;
    }
    closeModal();
    await loadDependencies();
    setStatus('Dependency mapping saved.');
  }

  async function deactivateDependency(id) {
    if (!canManage) return;
    const depId = cleanText(id);
    if (!depId) return;
    const out = await window.GGShell.platformFetch(
      window.GGShell.api(`/software-capabilities/dependencies/${encodeURIComponent(depId)}?token=${encodeURIComponent(token())}`),
      { method: 'DELETE' }
    ).then((res) => res.json()).catch(() => ({ ok: false, error: 'Unable to reach server.' }));
    if (!out.ok) {
      setStatus(out.error || 'Failed to deactivate dependency mapping.', true);
      return;
    }
    await loadDependencies();
    setStatus('Dependency mapping deactivated.');
  }

  async function loadCapabilities() {
    const out = await window.GGShell.getJson(window.GGShell.api(`/software-capabilities/registry?token=${encodeURIComponent(token())}`));
    if (!out.ok) throw new Error(out.error || 'Unable to load capability registry');
    canManage = Boolean(out.canManage);
    capabilities = Array.isArray(out.capabilities) ? out.capabilities : [];
    fillCapabilitySelects();
    window.GGShell.applyReadOnlyState(openBtn, !canManage, 'View-only access.');
  }

  async function loadDependencies() {
    const capabilityCode = cleanText(capabilityFilter.value);
    const qs = new URLSearchParams({ token: token() });
    if (capabilityCode) qs.set('capabilityCode', capabilityCode);
    setStatus('Loading capability dependencies...');
    const out = await window.GGShell.getJson(window.GGShell.api(`/software-capabilities/dependencies?${qs.toString()}`));
    if (!out.ok) {
      const rawError = String(out.error || 'Unable to load capability dependencies.');
      if (rawError.toLowerCase().includes('catalog is not available')) {
        setStatus('Dependency catalog is not available in this API database. Apply migration 064 and restart API.', true);
      } else {
        setStatus(rawError, true);
      }
      tableBody.innerHTML = '<tr><td colspan="5">Failed to load.</td></tr>';
      return;
    }
    rows = Array.isArray(out.dependencies) ? out.dependencies : [];
    renderTable();
    setStatus(`Loaded ${rows.length} dependency mappings.`);
  }

  tableBody.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-action]');
    if (!btn) return;
    const action = cleanText(btn.getAttribute('data-action'));
    const id = cleanText(btn.getAttribute('data-id'));
    if (!id) return;
    if (action === 'edit') {
      const item = rows.find((row) => cleanText(row.dependencyId) === id);
      if (item) openModal(item);
      return;
    }
    if (action === 'remove') deactivateDependency(id);
  });

  loadBtn.addEventListener('click', loadDependencies);
  capabilityFilter.addEventListener('change', loadDependencies);
  typeFilter.addEventListener('change', renderTable);
  searchInput.addEventListener('input', renderTable);
  openBtn.addEventListener('click', () => openModal(null));
  closeBtn.addEventListener('click', closeModal);
  saveBtn.addEventListener('click', saveDependency);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });

  (async () => {
    await window.GGShell.boot();
    try {
      await loadCapabilities();
      await loadDependencies();
    } catch (err) {
      setStatus(String(err && err.message ? err.message : err || 'Failed to load dependencies'), true);
    }
  })();
})();

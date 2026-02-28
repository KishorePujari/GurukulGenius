(function () {
  'use strict';
  window.GGShell.mountPage({
    title: 'Campus Management',
    activeNav: 'campus_management',
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Campuses',
        addBtnId: 'openCampusCreateBtn',
        addBtnLabel: 'Add Campus',
        filtersHtml: '<select id="campusInstitutionSelect"></select><input id="campusSearchInput" placeholder="Search code/name" /><select id="campusPageSizeInput"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select><button id="loadCampusesBtn" type="button" class="pill">Load</button><button id="campusPrevBtn" type="button" class="pill">Prev</button><button id="campusNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'campusesPageMeta',
        tableHeadHtml: '<tr><th>Code</th><th>Name</th><th>City</th><th>Contact</th><th>Active</th><th>ID</th><th>Actions</th></tr>',
        tableBodyId: 'campusesTableBody',
        statusId: 'campusesStatus'
      }) +
      window.GGShell.templates.adminModal({
        id: 'campusModal',
        titleId: 'campusModalTitle',
        title: 'Add Campus',
        bodyHtml: '<input id="campusIdInput" type="hidden" /><div class="admin-form-grid"><label>Campus Code<input id="campusCodeInput" placeholder="CAMPUS_01" /></label><label>Campus Name<input id="campusNameInput" placeholder="Main Campus" /></label><label>Campus Print Label<input id="campusPrintLabelInput" placeholder="Main Campus" /></label><label>Receipt Prefix<input id="campusReceiptPrefixInput" placeholder="RCPT_MAIN" /></label><label>Certificate Prefix<input id="campusCertificatePrefixInput" placeholder="CERT_MAIN" /></label><label>Address Line 1<input id="campusAddressLine1Input" placeholder="Street / Building" /></label><label>Address Line 2<input id="campusAddressLine2Input" placeholder="Area / Landmark" /></label><label>City<input id="campusCityInput" placeholder="Bengaluru" /></label><label>State<input id="campusStateInput" placeholder="Karnataka" /></label><label>Postal Code<input id="campusPostalCodeInput" placeholder="560001" /></label><label>Country<input id="campusCountryInput" placeholder="India" /></label><label>Contact Phone<input id="campusContactPhoneInput" placeholder="+919999999999" /></label><label>Contact Email<input id="campusContactEmailInput" placeholder="campus@example.com" /></label><label>Website URL<input id="campusWebsiteUrlInput" placeholder="https://campus.example.com" /></label><label>Latitude<input id="campusLatitudeInput" type="number" step="0.0000001" placeholder="12.9715987" /></label><label>Longitude<input id="campusLongitudeInput" type="number" step="0.0000001" placeholder="77.5945660" /></label><label>Active<select id="campusActiveInput"><option value="true">true</option><option value="false">false</option></select></label></div>',
        saveBtnId: 'saveCampusBtn',
        closeBtnId: 'closeCampusModalBtn'
      })
  });

  const institutionSelect = document.getElementById('campusInstitutionSelect');
  const tableBody = document.getElementById('campusesTableBody');
  const statusEl = document.getElementById('campusesStatus');
  const pageMetaEl = document.getElementById('campusesPageMeta');
  const searchInput = document.getElementById('campusSearchInput');
  const pageSizeSelect = document.getElementById('campusPageSizeInput');
  const prevBtn = document.getElementById('campusPrevBtn');
  const nextBtn = document.getElementById('campusNextBtn');
  const loadBtn = document.getElementById('loadCampusesBtn');
  const addBtn = document.getElementById('openCampusCreateBtn');

  const modal = document.getElementById('campusModal');
  const modalTitle = document.getElementById('campusModalTitle');
  const closeModalBtn = document.getElementById('closeCampusModalBtn');
  const saveBtn = document.getElementById('saveCampusBtn');

  const campusIdInput = document.getElementById('campusIdInput');
  const codeInput = document.getElementById('campusCodeInput');
  const nameInput = document.getElementById('campusNameInput');
  const campusPrintLabelInput = document.getElementById('campusPrintLabelInput');
  const receiptPrefixInput = document.getElementById('campusReceiptPrefixInput');
  const certificatePrefixInput = document.getElementById('campusCertificatePrefixInput');
  const addressLine1Input = document.getElementById('campusAddressLine1Input');
  const addressLine2Input = document.getElementById('campusAddressLine2Input');
  const cityInput = document.getElementById('campusCityInput');
  const stateInput = document.getElementById('campusStateInput');
  const postalCodeInput = document.getElementById('campusPostalCodeInput');
  const countryInput = document.getElementById('campusCountryInput');
  const contactPhoneInput = document.getElementById('campusContactPhoneInput');
  const contactEmailInput = document.getElementById('campusContactEmailInput');
  const websiteUrlInput = document.getElementById('campusWebsiteUrlInput');
  const latitudeInput = document.getElementById('campusLatitudeInput');
  const longitudeInput = document.getElementById('campusLongitudeInput');
  const activeInput = document.getElementById('campusActiveInput');

  let page = 1;
  let pageSize = 10;
  let totalPages = 1;
  let rows = [];
  let institutions = [];
  let canManage = false;
  const readOnlyReason = 'View-only access. You can view campuses but cannot add or modify.';

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? '#b42318' : '';
  }

  function pageText(total) {
    return `Page ${page} of ${Math.max(1, totalPages)} • ${total} record(s)`;
  }

  function updatePager(total) {
    pageMetaEl.textContent = pageText(total);
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = page >= totalPages;
  }

  function selectedInstitutionId() {
    return String(institutionSelect.value || '').trim();
  }

  function renderInstitutionOptions() {
    const opts = (institutions || [])
      .map((x) => `<option value="${x.institutionId}">${x.code} • ${x.name}</option>`)
      .join('');
    institutionSelect.innerHTML = opts || '<option value="">No institutions</option>';
  }

  function openModal(row) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    const isEdit = Boolean(row && row.campusId);
    modalTitle.textContent = isEdit ? 'Edit Campus' : 'Add Campus';
    campusIdInput.value = isEdit ? String(row.campusId) : '';
    codeInput.value = isEdit ? String(row.code || '') : '';
    nameInput.value = isEdit ? String(row.name || '') : '';
    campusPrintLabelInput.value = isEdit ? String(row.campusPrintLabel || '') : '';
    receiptPrefixInput.value = isEdit ? String(row.receiptPrefix || '') : '';
    certificatePrefixInput.value = isEdit ? String(row.certificatePrefix || '') : '';
    addressLine1Input.value = isEdit ? String(row.addressLine1 || '') : '';
    addressLine2Input.value = isEdit ? String(row.addressLine2 || '') : '';
    cityInput.value = isEdit ? String(row.city || '') : '';
    stateInput.value = isEdit ? String(row.state || '') : '';
    postalCodeInput.value = isEdit ? String(row.postalCode || '') : '';
    countryInput.value = isEdit ? String(row.country || '') : '';
    contactPhoneInput.value = isEdit ? String(row.contactPhone || '') : '';
    contactEmailInput.value = isEdit ? String(row.contactEmail || '') : '';
    websiteUrlInput.value = isEdit ? String(row.websiteUrl || '') : '';
    latitudeInput.value = isEdit && row.latitude != null ? String(row.latitude) : '';
    longitudeInput.value = isEdit && row.longitude != null ? String(row.longitude) : '';
    activeInput.value = isEdit ? String(Boolean(row.isActive)) : 'true';
    modal.classList.remove('hidden');
  }

  function closeModal() {
    modal.classList.add('hidden');
  }

  function renderTable(total) {
    tableBody.innerHTML = '';
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="7">No campuses found.</td></tr>';
      updatePager(total);
      return;
    }

    rows.forEach((row) => {
      const tr = document.createElement('tr');
      const disabledAttrs = canManage ? '' : 'disabled aria-disabled="true" title="View-only access. You cannot modify campuses." class="pill table-action readonly-dither"';
      const actionBtn = canManage
        ? `<button type="button" class="pill table-action campus-edit" data-id="${row.campusId}">Edit</button>
           <button type="button" class="pill table-action campus-toggle" data-id="${row.campusId}" data-active="${String(!row.isActive)}">${row.isActive ? 'Deactivate' : 'Activate'}</button>`
        : `<button type="button" ${disabledAttrs}>Edit</button>
           <button type="button" ${disabledAttrs}>${row.isActive ? 'Deactivate' : 'Activate'}</button>`;

      tr.innerHTML = `
        <td>${row.code}</td>
        <td>${row.name}</td>
        <td>${row.city || '-'}</td>
        <td>${row.contactPhone || row.contactEmail || '-'}</td>
        <td>${row.isActive ? 'true' : 'false'}</td>
        <td>${row.campusId}</td>
        <td>${actionBtn}</td>
      `;
      tableBody.appendChild(tr);
    });

    updatePager(total);
  }

  async function loadInstitutions() {
    const params = new URLSearchParams({ token: window.GGShell.getSessionToken(), page: '1', pageSize: '200' });
    const out = await window.GGShell.getJson(window.GGShell.api('/institution/institutions?' + params.toString()));
    if (!out.ok) {
      setStatus(out.error || 'Failed to load institutions', true);
      institutions = [];
      renderInstitutionOptions();
      return false;
    }
    institutions = Array.isArray(out.institutions) ? out.institutions : [];
    renderInstitutionOptions();
    return institutions.length > 0;
  }

  async function loadCampuses() {
    const institutionId = selectedInstitutionId();
    if (!institutionId) {
      rows = [];
      totalPages = 1;
      renderTable(0);
      setStatus('Select institution to load campuses', true);
      return;
    }

    setStatus('Loading campuses...');
    pageSize = Number(pageSizeSelect.value || 10);
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId,
      page: String(page),
      pageSize: String(pageSize)
    });
    const search = String(searchInput.value || '').trim();
    if (search) params.set('search', search);

    const out = await window.GGShell.getJson(window.GGShell.api('/institution/campuses?' + params.toString()));
    if (!out.ok) {
      setStatus(out.error || 'Failed to load campuses', true);
      rows = [];
      totalPages = 1;
      renderTable(0);
      return;
    }

    canManage = Boolean(out.canManage);
    window.GGShell.applyReadOnlyState(addBtn, !canManage, readOnlyReason);
    window.GGShell.applyReadOnlyState(saveBtn, !canManage, readOnlyReason);
    rows = Array.isArray(out.campuses) ? out.campuses : [];
    totalPages = Math.max(1, Number(out.totalPages || 1));
    renderTable(Number(out.total || rows.length || 0));
    setStatus(canManage ? 'Ready.' : 'View-only access.');
  }

  async function saveCampus() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    const payload = {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      campusId: String(campusIdInput.value || '').trim() || undefined,
      code: String(codeInput.value || '').trim(),
      name: String(nameInput.value || '').trim(),
      campusPrintLabel: String(campusPrintLabelInput.value || '').trim() || undefined,
      receiptPrefix: String(receiptPrefixInput.value || '').trim() || undefined,
      certificatePrefix: String(certificatePrefixInput.value || '').trim() || undefined,
      addressLine1: String(addressLine1Input.value || '').trim() || undefined,
      addressLine2: String(addressLine2Input.value || '').trim() || undefined,
      city: String(cityInput.value || '').trim() || undefined,
      state: String(stateInput.value || '').trim() || undefined,
      postalCode: String(postalCodeInput.value || '').trim() || undefined,
      country: String(countryInput.value || '').trim() || undefined,
      contactPhone: String(contactPhoneInput.value || '').trim() || undefined,
      contactEmail: String(contactEmailInput.value || '').trim() || undefined,
      websiteUrl: String(websiteUrlInput.value || '').trim() || undefined,
      latitude: String(latitudeInput.value || '').trim() ? Number(latitudeInput.value) : undefined,
      longitude: String(longitudeInput.value || '').trim() ? Number(longitudeInput.value) : undefined,
      isActive: activeInput.value === 'true'
    };

    if (!payload.institutionId) return setStatus('Institution is required', true);
    if (!payload.code || !payload.name) return setStatus('Campus code and name are required', true);

    setStatus('Saving campus...');
    const out = await window.GGShell.postJson(window.GGShell.api('/institution/campuses/upsert'), payload);
    if (!out.ok) return setStatus(out.error || 'Failed to save campus', true);

    closeModal();
    setStatus('Campus saved.');
    await loadCampuses();
  }

  async function toggleCampus(campusId, isActive) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    setStatus('Updating campus status...');
    const out = await window.GGShell.patchJson(window.GGShell.api('/institution/campuses/status'), {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      campusId,
      isActive
    });
    if (!out.ok) return setStatus(out.error || 'Failed to update status', true);
    setStatus('Campus status updated.');
    await loadCampuses();
  }

  tableBody.addEventListener('click', async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.classList.contains('campus-edit')) {
      const id = String(target.getAttribute('data-id') || '');
      const row = rows.find((x) => String(x.campusId) === id);
      if (row) openModal(row);
      return;
    }

    if (target.classList.contains('campus-toggle')) {
      const id = String(target.getAttribute('data-id') || '');
      const isActive = String(target.getAttribute('data-active') || 'false') === 'true';
      await toggleCampus(id, isActive);
    }
  });

  loadBtn.addEventListener('click', async () => {
    page = 1;
    await loadCampuses();
  });
  institutionSelect.addEventListener('change', async () => {
    page = 1;
    await loadCampuses();
  });
  searchInput.addEventListener('change', async () => {
    page = 1;
    await loadCampuses();
  });
  pageSizeSelect.addEventListener('change', async () => {
    page = 1;
    await loadCampuses();
  });
  prevBtn.addEventListener('click', async () => {
    if (page <= 1) return;
    page -= 1;
    await loadCampuses();
  });
  nextBtn.addEventListener('click', async () => {
    if (page >= totalPages) return;
    page += 1;
    await loadCampuses();
  });

  addBtn.addEventListener('click', () => openModal(null));
  closeModalBtn.addEventListener('click', closeModal);
  saveBtn.addEventListener('click', saveCampus);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });

  (async () => {
    await window.GGShell.boot();
    const hasInstitutions = await loadInstitutions();
    if (hasInstitutions) await loadCampuses();
  })();
})();

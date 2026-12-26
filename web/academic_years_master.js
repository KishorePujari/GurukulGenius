(function () {
  'use strict';

  const NO_ACCESS_REDIRECT = './dashboard.html';
  const READ_ONLY_REASON = 'View-only access. You can view academic years but cannot modify them.';

  window.GGShell.mountPage({
    title: 'Academic Year Settings',
    activeNav: 'academic_years_master',
    contentHtml:
      '<a id="yearBackLink" class="pill hidden" href="./institution_management.html">Back to Institution Management</a>' +
      window.GGShell.templates.adminTableCard({
        heading: 'Institution Academic Years',
        addBtnId: 'openAcademicYearCreateBtn',
        addBtnLabel: 'Add Academic Year',
        filtersHtml:
          '<label class="masters-field"><span>Institution</span><select id="academicYearInstitutionSelect"></select></label>' +
          '<label class="masters-field"><span>Status</span><select id="academicYearStatusFilter"><option value="">All</option><option value="true">Active</option><option value="false">Inactive</option></select></label>' +
          '<button id="academicYearLoadBtn" type="button" class="pill">Load</button>'+
          '<button id="setupOpen" type="button" class="pill hidden">Set up year</button>',
        pageMetaId: 'academicYearsMeta',
        tableHeadHtml: '<tr><th>Year Code</th><th>Display Name</th><th>Start Date</th><th>End Date</th><th>Current</th><th>Active</th><th>Actions</th></tr>',
        tableBodyId: 'academicYearsBody',
        statusId: 'academicYearsStatus'
      }) +
      window.GGYearSetup.modal() +
      window.GGShell.templates.adminModal({
        id: 'academicYearModal',
        titleId: 'academicYearModalTitle',
        title: 'Add Academic Year',
        bodyHtml:
          '<input id="academicYearIdInput" type="hidden" />' +
          '<div class="admin-form-grid">' +
            '<label>Year Code<input id="academicYearCodeInput" list="academicYearCodes" maxlength="20" required placeholder="2026-27" /><datalist id="academicYearCodes"></datalist></label>' +
            '<label>Display Name<input id="academicYearDisplayNameInput" maxlength="80" /></label>' +
            '<label>Start Date<input id="academicYearStartDateInput" type="date" /></label>' +
            '<label>End Date<input id="academicYearEndDateInput" type="date" /></label>' +
            '<label>Active<select id="academicYearActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
            '<label>Current Academic Year<input id="academicYearCurrentHintInput" readonly value="Use Set Current action from table" /></label>' +
          '</div>' +
          '<p id="academicYearModalStatus" class="msg"></p>',
        saveBtnId: 'saveAcademicYearBtn',
        closeBtnId: 'closeAcademicYearModalBtn'
      })
  });

  const institutionSelect = document.getElementById('academicYearInstitutionSelect');
  const statusFilter = document.getElementById('academicYearStatusFilter');
  const loadBtn = document.getElementById('academicYearLoadBtn');
  const addBtn = document.getElementById('openAcademicYearCreateBtn');
  const tableBody = document.getElementById('academicYearsBody');
  const metaEl = document.getElementById('academicYearsMeta');
  const statusEl = document.getElementById('academicYearsStatus');

  const modal = document.getElementById('academicYearModal');
  const modalTitle = document.getElementById('academicYearModalTitle');
  const modalStatusEl = document.getElementById('academicYearModalStatus');
  const closeBtn = document.getElementById('closeAcademicYearModalBtn');
  const saveBtn = document.getElementById('saveAcademicYearBtn');

  const idInput = document.getElementById('academicYearIdInput');
  const codeInput = document.getElementById('academicYearCodeInput');
  const displayNameInput = document.getElementById('academicYearDisplayNameInput');
  const startDateInput = document.getElementById('academicYearStartDateInput');
  const endDateInput = document.getElementById('academicYearEndDateInput');
  const activeInput = document.getElementById('academicYearActiveInput');
  const currentHintInput = document.getElementById('academicYearCurrentHintInput');

  let rows = [];
  let generation = 0;
  let canManage = false;

  const refreshSetup=window.GGYearSetup.bind(selectedInstitutionId,setStatus);

  function yearCodeForIndex(startYear) {
    return String(startYear) + '-' + String(startYear + 1);
  }

  function windowForYearCode(code) {
    const match = String(code || '').trim().match(/^(\d{4})-(\d{2}|\d{4})$/);
    if (!match) return null;
    const start = Number(match[1]);
    const next = match[2].length===2 && String(start+1).endsWith(match[2])?start+1:Number(match[2]);
    if (!Number.isFinite(start) || !Number.isFinite(next) || next !== start + 1) return null;
    return {
      displayName: yearCodeForIndex(start),
      startDate: String(start) + '-06-01',
      endDate: String(next) + '-05-31'
    };
  }

  function populateYearCodeOptions(selectedCode) {
    const now=new Date();
    const base=now.getFullYear()-(now.getMonth()<5?1:0);
    const options=Array.from({length:6},(_,i)=>yearCodeForIndex(base+i));
    document.getElementById('academicYearCodes').replaceChildren(...options.map(code=>new Option(code,code)));
    codeInput.value=selectedCode||'';
  }

  function hydrateDerivedFields() {
    const code = String(codeInput.value || '').trim();
    const range = windowForYearCode(code);
    displayNameInput.value = range ? range.displayName : '';
    startDateInput.value = range ? range.startDate : '';
    endDateInput.value = range ? range.endDate : '';
    if (currentHintInput) currentHintInput.value = 'Use Set Current action from table';
  }

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setModalStatus(text, isError) {
    if (!modalStatusEl) return;
    modalStatusEl.textContent = String(text || '');
    modalStatusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function selectedInstitutionId() {
    return String(institutionSelect.value || '').trim();
  }


  async function loadInstitutions() {
    const schools=await window.GGShell.loadInstitutionContext(institutionSelect,setStatus);
    if(!schools.length)addBtn.disabled=true;
    return schools.length>0;
  }

  function renderTable() {
    tableBody.innerHTML = '';
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="7">No academic years found.</td></tr>';
      return;
    }

    rows.forEach((row) => {
      const tr = document.createElement('tr');
      const disabledAttrs = canManage ? '' : 'disabled aria-disabled="true" title="' + READ_ONLY_REASON + '" class="pill table-action readonly-dither"';
      const actionHtml = canManage
        ? `<button type="button" class="pill table-action academic-year-edit" data-id="${row.academicYearId}">Edit</button>
           <button type="button" class="pill table-action academic-year-current" data-id="${row.academicYearId}" ${(row.isCurrent || !row.isActive) ? 'disabled' : ''}>Set Current</button>`
        : `<button type="button" ${disabledAttrs}>Edit</button>
           <button type="button" ${disabledAttrs}>Set Current</button>`;
      tr.innerHTML = `
        <td></td><td></td><td></td><td></td>
        <td>${row.isCurrent ? 'Yes' : 'No'}</td>
        <td>${row.isActive ? 'true' : 'false'}</td>
        <td>${actionHtml}</td>
      `;
      [row.yearCode,row.displayName,row.startDate,row.endDate].forEach((value,index)=>{
        tr.cells[index].textContent=value||'-';
      });
      tableBody.appendChild(tr);
    });
  }

  async function loadAcademicYears() {
    const request=++generation;
    canManage=false;
    addBtn.disabled=true;
    rows=[];
    tableBody.replaceChildren();
    refreshSetup();
    const institutionId = selectedInstitutionId();
    if (!institutionId) {
      rows = [];
      renderTable();
      metaEl.textContent = 'No institution selected.';
      setStatus('Select an institution', true);
      return;
    }

    setStatus('Loading academic years...');
    const params = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId,
      includeInactive: 'true'
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/institution/academic-years?' + params.toString()));
    if(request!==generation||selectedInstitutionId()!==institutionId)return;
    if (!out.ok) {
      if (String(out.error || '').toLowerCase().includes('allowed')) {
        window.location.href = NO_ACCESS_REDIRECT;
        return;
      }
      setStatus(out.error || 'Failed to load academic years', true);
      rows = [];
      renderTable();
      return;
    }

    canManage = Boolean(out.canManage);

    window.GGShell.applyReadOnlyState(addBtn, !canManage, READ_ONLY_REASON);
    rows = Array.isArray(out.academicYears) ? out.academicYears : [];
    if (statusFilter.value === 'true') rows = rows.filter((x) => x.isActive);
    if (statusFilter.value === 'false') rows = rows.filter((x) => !x.isActive);
    metaEl.textContent = `${rows.length} record(s)`;
    renderTable();
    setStatus(canManage ? 'Ready.' : 'View-only access.');
  }

  function openModal(row) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), READ_ONLY_REASON)) return;
    const isEdit = Boolean(row && row.academicYearId);
    modalTitle.textContent = isEdit ? 'Modify Academic Year' : 'Add Academic Year';
    idInput.value = isEdit ? String(row.academicYearId || '') : '';
    populateYearCodeOptions(isEdit ? String(row.yearCode || '') : '');
    displayNameInput.value=row?.displayName||'';
    startDateInput.value=row?.startDate||'';
    endDateInput.value=row?.endDate||'';
    activeInput.value = isEdit ? String(Boolean(row.isActive)) : 'true';
    if (isEdit && row.isCurrent) activeInput.value = 'true';
    setModalStatus('');
    modal.classList.remove('hidden');
  }

  function closeModal() {
    modal.classList.add('hidden');
    setModalStatus('');
  }

  function validatePayload(payload) {
    if (!payload.institutionId) return 'Institution is required';
    if (!payload.yearCode) return 'Year code is required';
    if (/\s/.test(payload.yearCode)) return 'Use a year code without spaces.';
    if (!payload.academicYearId && (!payload.startDate || !payload.endDate)) return 'Enter both start and end dates.';
    if (payload.startDate && payload.endDate && payload.startDate > payload.endDate) return 'Start date must be before end date';
    return '';
  }

  async function saveAcademicYear() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setModalStatus(msg, true), READ_ONLY_REASON)) return;
    const payload = {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      academicYearId: String(idInput.value || '').trim() || undefined,
      yearCode: String(codeInput.value || '').trim(),
      displayName: String(displayNameInput.value || '').trim() || undefined,
      startDate: String(startDateInput.value || '').trim() || undefined,
      endDate: String(endDateInput.value || '').trim() || undefined,
      isActive: activeInput.value === 'true'
    };

    const validationError = validatePayload(payload);
    if (validationError) return setModalStatus(validationError, true);

    setModalStatus('Saving academic year...');
    const out = await window.GGShell.postJson(window.GGShell.api('/institution/academic-years/upsert'), payload);
    if (!out.ok) return setModalStatus(out.error || 'Failed to save academic year', true);

    closeModal();
    setStatus('Academic year saved.');
    await loadAcademicYears();
  }

  async function setCurrentAcademicYear(academicYearId) {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), READ_ONLY_REASON)) return;
    setStatus('Updating current academic year...');
    const out = await window.GGShell.postJson(window.GGShell.api('/institution/academic-years/set-current'), {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      academicYearId
    });
    if (!out.ok) return setStatus(out.error || 'Failed to set current academic year', true);
    setStatus('Current academic year updated.');
    await loadAcademicYears();
  }

  tableBody.addEventListener('click', async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.classList.contains('academic-year-edit')) {
      const id = String(target.getAttribute('data-id') || '');
      const row = rows.find((x) => String(x.academicYearId) === id);
      if (row) openModal(row);
      return;
    }

    if (target.classList.contains('academic-year-current')) {
      const id = String(target.getAttribute('data-id') || '');
      if (!id) return;
      await setCurrentAcademicYear(id);
    }
  });

  addBtn.addEventListener('click', () => openModal(null));
  loadBtn.addEventListener('click', () => void loadAcademicYears());
  statusFilter.addEventListener('change', () => void loadAcademicYears());
  institutionSelect.addEventListener('change', () => void loadAcademicYears());
  closeBtn.addEventListener('click', closeModal);
  saveBtn.addEventListener('click', saveAcademicYear);
  codeInput.addEventListener('change',()=>{
    if(!idInput.value&&!startDateInput.value&&!endDateInput.value&&!displayNameInput.value)hydrateDerivedFields();
  });
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });

  (async () => {
    await window.GGShell.boot();
    if (!window.GGShell.canOpen('academic_years_master')) return;
    if (window.GGShell.canOpen('institution_management')) document.getElementById('yearBackLink').classList.remove('hidden');
    if (['SUPER_ADMIN','CAMPUS_ADMIN'].includes(window.GGShell.getRoleCode())) institutionSelect.closest('label').classList.add('hidden');
    if (window.GGShell.getRoleCode()==='CAMPUS_ADMIN') addBtn.classList.add('hidden');
    const ok = await loadInstitutions();
    if (ok) {
      await loadAcademicYears();
    } else {
      metaEl.textContent = 'No institution context.';
      tableBody.innerHTML = '<tr><td colspan="7">No institution context.</td></tr>';
    }
  })();
})();

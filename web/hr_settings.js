(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'HR Settings',
    activeNav: 'hr_settings',
    includeContextPanel: false,
    contentHtml:
      '<article class="dash-card">' +
        '<div class="dash-card-head"><h3>Institution HR Validation Rules</h3><div><button id="loadHrRulesBtn" type="button" class="pill">Load</button><button id="saveHrRulesBtn" type="button" class="pill">Save</button></div></div>' +
        '<p class="msg">Configure mandatory fields and compliance regex checks (PAN/Aadhaar/Email).</p>' +
        '<div class="admin-filters">' +
          '<select id="hrInstitutionSelect"></select>' +
        '</div>' +
        '<div class="admin-form-grid">' +
          '<label>Require PAN<select id="hrRequirePanInput"><option value="false">false</option><option value="true">true</option></select></label>' +
          '<label>Require Aadhaar<select id="hrRequireAadhaarInput"><option value="false">false</option><option value="true">true</option></select></label>' +
          '<label>Require Date of Birth<select id="hrRequireDobInput"><option value="false">false</option><option value="true">true</option></select></label>' +
          '<label>Require Gender<select id="hrRequireGenderInput"><option value="false">false</option><option value="true">true</option></select></label>' +
          '<label>Require Email<select id="hrRequireEmailInput"><option value="false">false</option><option value="true">true</option></select></label>' +
          '<label>Require Address<select id="hrRequireAddressInput"><option value="false">false</option><option value="true">true</option></select></label>' +
          '<label>Require Emergency Contact<select id="hrRequireEmergencyInput"><option value="false">false</option><option value="true">true</option></select></label>' +
          '<label>Require Blood Group<select id="hrRequireBloodInput"><option value="false">false</option><option value="true">true</option></select></label>' +
          '<label>Require Bank Details<select id="hrRequireBankInput"><option value="false">false</option><option value="true">true</option></select></label>' +
          '<label>Require Profile Photo<select id="hrRequirePhotoInput"><option value="false">false</option><option value="true">true</option></select></label>' +
          '<label>PAN Regex<input id="hrPanRegexInput" value="^[A-Z]{5}[0-9]{4}[A-Z]{1}$" /></label>' +
          '<label>Aadhaar Regex<input id="hrAadhaarRegexInput" value="^[0-9]{12}$" /></label>' +
          '<label>Email Regex<input id="hrEmailRegexInput" value="^[^\\\\s@]+@[^\\\\s@]+\\\\.[^\\\\s@]+$" /></label>' +
          '<label>Mask Aadhaar in UI<select id="hrMaskAadhaarInput"><option value="true">true</option><option value="false">false</option></select></label>' +
          '<label>Mandatory Docs (Teaching, comma separated)<input id="hrMandatoryTeachInput" placeholder="APPOINTMENT_LETTER,ID_PROOF" /></label>' +
          '<label>Mandatory Docs (Non-Teaching, comma separated)<input id="hrMandatoryNonTeachInput" placeholder="APPOINTMENT_LETTER,ID_PROOF" /></label>' +
        '</div>' +
        '<p id="hrSettingsStatus" class="msg"></p>' +
      '</article>'
  });

  const institutionSelect = document.getElementById('hrInstitutionSelect');
  const loadBtn = document.getElementById('loadHrRulesBtn');
  const saveBtn = document.getElementById('saveHrRulesBtn');
  const statusEl = document.getElementById('hrSettingsStatus');

  const requirePanInput = document.getElementById('hrRequirePanInput');
  const requireAadhaarInput = document.getElementById('hrRequireAadhaarInput');
  const requireDobInput = document.getElementById('hrRequireDobInput');
  const requireGenderInput = document.getElementById('hrRequireGenderInput');
  const requireEmailInput = document.getElementById('hrRequireEmailInput');
  const requireAddressInput = document.getElementById('hrRequireAddressInput');
  const requireEmergencyInput = document.getElementById('hrRequireEmergencyInput');
  const requireBloodInput = document.getElementById('hrRequireBloodInput');
  const requireBankInput = document.getElementById('hrRequireBankInput');
  const requirePhotoInput = document.getElementById('hrRequirePhotoInput');
  const panRegexInput = document.getElementById('hrPanRegexInput');
  const aadhaarRegexInput = document.getElementById('hrAadhaarRegexInput');
  const emailRegexInput = document.getElementById('hrEmailRegexInput');
  const maskAadhaarInput = document.getElementById('hrMaskAadhaarInput');
  const mandatoryTeachInput = document.getElementById('hrMandatoryTeachInput');
  const mandatoryNonTeachInput = document.getElementById('hrMandatoryNonTeachInput');

  const readOnlyReason = 'View-only access. You can view rules but cannot modify.';
  let canManage = false;
  let institutions = [];

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? '#b42318' : '';
  }

  function boolValue(value) {
    return String(value || '').toLowerCase() === 'true';
  }

  function selectedInstitutionId() {
    return String(institutionSelect.value || '').trim();
  }

  function csvToList(value) {
    return String(value || '')
      .split(',')
      .map((x) => String(x || '').trim().toUpperCase())
      .filter(Boolean);
  }

  function renderInstitutionOptions() {
    const activeProfile = window.GGShell.getActiveProfile() || {};
    const fallbackId = String(activeProfile.tenantId || '').trim();
    const fallbackName = String(activeProfile.tenantName || 'Institution').trim();
    if (!institutions.length && fallbackId) {
      institutionSelect.innerHTML = `<option value="${fallbackId}">${fallbackName}</option>`;
      return;
    }
    institutionSelect.innerHTML = institutions
      .map((item) => `<option value="${item.id}">${item.name}</option>`)
      .join('');
    if (fallbackId && institutions.some((item) => item.id === fallbackId)) institutionSelect.value = fallbackId;
  }

  function setRules(rules) {
    requirePanInput.value = String(Boolean(rules.requirePan));
    requireAadhaarInput.value = String(Boolean(rules.requireAadhaar));
    requireDobInput.value = String(Boolean(rules.requireDob));
    requireGenderInput.value = String(Boolean(rules.requireGender));
    requireEmailInput.value = String(Boolean(rules.requireEmail));
    requireAddressInput.value = String(Boolean(rules.requireAddress));
    requireEmergencyInput.value = String(Boolean(rules.requireEmergencyContact));
    requireBloodInput.value = String(Boolean(rules.requireBloodGroup));
    requireBankInput.value = String(Boolean(rules.requireBankDetails));
    requirePhotoInput.value = String(Boolean(rules.requireProfilePhoto));
    panRegexInput.value = String(rules.panRegex || '^[A-Z]{5}[0-9]{4}[A-Z]{1}$');
    aadhaarRegexInput.value = String(rules.aadhaarRegex || '^[0-9]{12}$');
    emailRegexInput.value = String(rules.emailRegex || '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$');
    maskAadhaarInput.value = String(rules.maskAadhaarInUi === undefined ? true : Boolean(rules.maskAadhaarInUi));
    const mandatory = rules.mandatoryDocs || {};
    mandatoryTeachInput.value = Array.isArray(mandatory.TEACHING) ? mandatory.TEACHING.join(', ') : '';
    mandatoryNonTeachInput.value = Array.isArray(mandatory.NON_TEACHING) ? mandatory.NON_TEACHING.join(', ') : '';
  }

  function getPayload() {
    return {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      requirePan: boolValue(requirePanInput.value),
      requireAadhaar: boolValue(requireAadhaarInput.value),
      requireDob: boolValue(requireDobInput.value),
      requireGender: boolValue(requireGenderInput.value),
      requireEmail: boolValue(requireEmailInput.value),
      requireAddress: boolValue(requireAddressInput.value),
      requireEmergencyContact: boolValue(requireEmergencyInput.value),
      requireBloodGroup: boolValue(requireBloodInput.value),
      requireBankDetails: boolValue(requireBankInput.value),
      requireProfilePhoto: boolValue(requirePhotoInput.value),
      panRegex: String(panRegexInput.value || '').trim() || undefined,
      aadhaarRegex: String(aadhaarRegexInput.value || '').trim() || undefined,
      emailRegex: String(emailRegexInput.value || '').trim() || undefined,
      maskAadhaarInUi: boolValue(maskAadhaarInput.value),
      mandatoryDocs: {
        TEACHING: csvToList(mandatoryTeachInput.value),
        NON_TEACHING: csvToList(mandatoryNonTeachInput.value)
      }
    };
  }

  async function loadRules() {
    const institutionId = selectedInstitutionId();
    if (!institutionId) return setStatus('Select institution first.', true);
    setStatus('Loading rules...');
    const q = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/validation-rules?' + q.toString()));
    if (!out.ok) return setStatus(out.error || 'Failed to load validation rules', true);
    canManage = Boolean(out.canManage);
    window.GGShell.applyReadOnlyState(saveBtn, !canManage, readOnlyReason);
    setRules(out.rules || {});
    setStatus('Rules loaded.');
  }

  async function saveRules() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    const institutionId = selectedInstitutionId();
    if (!institutionId) return setStatus('Select institution first.', true);
    setStatus('Saving rules...');
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/validation-rules/upsert'), getPayload());
    if (!out.ok) return setStatus(out.error || 'Failed to save validation rules', true);
    setStatus('Validation rules saved.');
  }

  async function loadLookups() {
    const q = new URLSearchParams({
      token: window.GGShell.getSessionToken()
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/lookups?' + q.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load lookups');
    institutions = Array.isArray(out.institutions) ? out.institutions : [];
    canManage = Boolean(out.canManage);
    renderInstitutionOptions();
    window.GGShell.applyReadOnlyState(saveBtn, !canManage, readOnlyReason);
  }

  loadBtn.addEventListener('click', loadRules);
  saveBtn.addEventListener('click', saveRules);
  institutionSelect.addEventListener('change', loadRules);

  (async function boot() {
    await window.GGShell.boot();
    try {
      await loadLookups();
      if (selectedInstitutionId()) await loadRules();
      else setStatus('Select institution to load HR settings.');
    } catch (err) {
      setStatus(String(err && err.message ? err.message : err || 'Failed to load page'), true);
    }
  })();
})();

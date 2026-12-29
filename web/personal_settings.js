(function () {
  'use strict';
  window.GGShell.mountPage({
    title: 'My Profile',
    activeNav: 'personal_settings',
    contentHtml:
      '<article class="dash-card"><p id="personalIdentity"></p></article>' +
      window.GGShell.templates.personalPreferencesCard() +
      '<p id="personalTaskContextHint" class="hint hidden"></p>' +
      '<article id="personalStaffCard" class="dash-card hidden">' +
        '<div class="dash-card-head"><h3>Staff Profile</h3><div><button id="personalStaffLoadBtn" type="button" class="pill">Load</button><button id="personalStaffSaveBtn" type="button" class="pill">Save</button></div></div>' +
        '<div class="staff-photo-panel">' +
          '<img id="personalStaffPhotoPreview" class="staff-photo-preview" src="./assets/brand/logo-mark-64.png" alt="Staff photo" />' +
          '<div class="staff-photo-controls">' +
            '<input id="personalStaffPhotoUrlInput" type="hidden" />' +
            '<input id="personalStaffPhotoInput" type="file" accept="image/png,image/jpeg,image/webp" class="hidden" />' +
            '<button id="personalStaffPhotoUploadBtn" type="button" class="pill">Capture / Upload</button>' +
          '</div>' +
        '</div>' +
        '<div class="admin-form-grid">' +
          '<label>First Name<input id="personalStaffFirstNameInput" /></label>' +
          '<label>Middle Name<input id="personalStaffMiddleNameInput" /></label>' +
          '<label>Last Name<input id="personalStaffLastNameInput" /></label>' +
          '<label>Gender<select id="personalStaffGenderInput"><option value="">Select</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option><option value="PREFER_NOT_TO_SAY">Prefer Not To Say</option></select></label>' +
          '<label>Date of Birth<input id="personalStaffDobInput" type="date" /></label>' +
          '<label>Blood Group<input id="personalStaffBloodGroupInput" placeholder="A+, O-, etc" /></label>' +
          '<label>Marital Status<input id="personalStaffMaritalStatusInput" placeholder="Single / Married" /></label>' +
          '<label>Nationality<input id="personalStaffNationalityInput" placeholder="Indian" /></label>' +
          '<label>Mobile (Primary)<input id="personalStaffPrimaryMobileInput" readonly /></label>' +
          '<label>Mobile (Alternate)<input id="personalStaffAlternateMobileInput" /></label>' +
          '<label>Email (Official)<input id="personalStaffOfficialEmailInput" readonly /></label>' +
          '<label>Email (Personal)<input id="personalStaffPersonalEmailInput" type="email" /></label>' +
          '<label>WhatsApp<input id="personalStaffWhatsappInput" /></label>' +
          '<label>Address Line 1<input id="personalStaffAddress1Input" /></label>' +
          '<label>Address Line 2<input id="personalStaffAddress2Input" /></label>' +
          '<label>City<input id="personalStaffCityInput" /></label>' +
          '<label>State<input id="personalStaffStateInput" /></label>' +
          '<label>Pincode<input id="personalStaffPincodeInput" /></label>' +
          '<label>Country<input id="personalStaffCountryInput" /></label>' +
          '<label>Emergency Name<input id="personalStaffEmergencyNameInput" /></label>' +
          '<label>Emergency Relation<input id="personalStaffEmergencyRelationInput" /></label>' +
          '<label>Emergency Phone<input id="personalStaffEmergencyPhoneInput" /></label>' +
          '<label>Latitude<input id="personalStaffLatitudeInput" type="number" step="0.0000001" min="-90" max="90" /></label>' +
          '<label>Longitude<input id="personalStaffLongitudeInput" type="number" step="0.0000001" min="-180" max="180" /></label>' +
          '<label>Auto Detect<button id="personalStaffDetectLocationBtn" type="button" class="pill">Use Current Location</button></label>' +
        '</div>' +
      '</article>' +
      '<article id="personalWorkflowCard" class="dash-card hidden">' +
        '<div class="dash-card-head"><h3>My Qualification & Experience</h3><div><button id="personalWorkflowLoadBtn" type="button" class="pill">Load</button></div></div>' +
        '<div class="staff-workflow-form-grid">' +
          '<label>Qualification<input id="personalQualificationNameInput" /></label>' +
          '<label>Degree<input id="personalDegreeNameInput" /></label>' +
          '<label>Institute<input id="personalQualificationInstituteInput" /></label>' +
          '<label>Completion Year<input id="personalQualificationYearInput" type="number" min="1950" max="2100" /></label>' +
          '<label>Score<input id="personalQualificationScoreInput" /></label>' +
          '<label>Highest<select id="personalQualificationHighestInput"><option value="false">No</option><option value="true">Yes</option></select></label>' +
          '<label>Supporting Document<input id="personalWorkflowDocInput" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" /></label>' +
          '<button id="personalQualificationSaveBtn" type="button" class="pill">Submit Qualification</button>' +
        '</div>' +
        '<div class="staff-workflow-form-grid">' +
          '<label>Employer<input id="personalExperienceEmployerInput" /></label>' +
          '<label>Role<input id="personalExperienceRoleInput" /></label>' +
          '<label>Start Date<input id="personalExperienceStartInput" type="date" /></label>' +
          '<label>End Date<input id="personalExperienceEndInput" type="date" /></label>' +
          '<label class="span-2">Notes<input id="personalExperienceNotesInput" /></label>' +
          '<button id="personalExperienceSaveBtn" type="button" class="pill">Submit Experience</button>' +
        '</div>' +
        '<div id="personalWorkflowList" class="table-wrap"></div>' +
        '<p id="personalWorkflowStatus" class="msg"></p>' +
      '</article>' +
      '<article id="personalLeaveCard" class="dash-card hidden">' +
        '<div class="dash-card-head"><h3>My Leave</h3><div><button id="personalLeaveLoadBtn" type="button" class="pill">Refresh</button></div></div>' +
        '<div class="staff-workflow-form-grid">' +
          '<label>Leave Type<select id="personalLeaveTypeInput"></select></label>' +
          '<label>From Date<input id="personalLeaveFromInput" type="date" /></label>' +
          '<label>To Date<input id="personalLeaveToInput" type="date" /></label>' +
          '<label>Calendar days<input id="personalLeaveDaysInput" type="number" readonly /></label>' +
          '<label class="span-2">Reason<input id="personalLeaveReasonInput" /></label>' +
          '<button id="personalLeaveApplyBtn" type="button" class="pill">Apply Leave</button>' +
        '</div>' +
        '<div id="personalLeaveSummaryList" class="table-wrap"></div>' +
        '<div id="personalLeaveRequestsList" class="table-wrap"></div>' +
        '<p id="personalLeaveStatus" class="msg"></p>' +
      '</article>' +
      window.GGShell.templates.changePasswordCard()
  });

  const pane = document.getElementById('personalPreferencesPane');
  const statusEl = document.getElementById('personalStatus');
  const personalTaskContextHint = document.getElementById('personalTaskContextHint');
  const personalWorkflowCard = document.getElementById('personalWorkflowCard');
  const personalLeaveCard = document.getElementById('personalLeaveCard');
  const refreshBtn = document.getElementById('personalPrefsRefreshBtn');
  const saveBtn = document.getElementById('personalPrefsSaveBtn');
  const form = document.getElementById('personalPasswordForm');
  const currentPasswordInput = document.getElementById('personalCurrentPasswordInput');
  const newPasswordInput = document.getElementById('personalNewPasswordInput');
  const confirmPasswordInput = document.getElementById('personalConfirmPasswordInput');
  const staffLoadBtn = document.getElementById('personalStaffLoadBtn');
  const staffSaveBtn = document.getElementById('personalStaffSaveBtn');
  const staffPhotoPreview = document.getElementById('personalStaffPhotoPreview');
  const staffPhotoInput = document.getElementById('personalStaffPhotoInput');
  const staffPhotoUploadBtn = document.getElementById('personalStaffPhotoUploadBtn');
  const staffPhotoUrlInput = document.getElementById('personalStaffPhotoUrlInput');
  const staffFirstNameInput = document.getElementById('personalStaffFirstNameInput');
  const staffMiddleNameInput = document.getElementById('personalStaffMiddleNameInput');
  const staffLastNameInput = document.getElementById('personalStaffLastNameInput');
  const staffGenderInput = document.getElementById('personalStaffGenderInput');
  const staffDobInput = document.getElementById('personalStaffDobInput');
  const staffBloodGroupInput = document.getElementById('personalStaffBloodGroupInput');
  const staffMaritalStatusInput = document.getElementById('personalStaffMaritalStatusInput');
  const staffNationalityInput = document.getElementById('personalStaffNationalityInput');
  const staffPrimaryMobileInput = document.getElementById('personalStaffPrimaryMobileInput');
  const staffAlternateMobileInput = document.getElementById('personalStaffAlternateMobileInput');
  const staffOfficialEmailInput = document.getElementById('personalStaffOfficialEmailInput');
  const staffPersonalEmailInput = document.getElementById('personalStaffPersonalEmailInput');
  const staffWhatsappInput = document.getElementById('personalStaffWhatsappInput');
  const staffAddress1Input = document.getElementById('personalStaffAddress1Input');
  const staffAddress2Input = document.getElementById('personalStaffAddress2Input');
  const staffCityInput = document.getElementById('personalStaffCityInput');
  const staffStateInput = document.getElementById('personalStaffStateInput');
  const staffPincodeInput = document.getElementById('personalStaffPincodeInput');
  const staffCountryInput = document.getElementById('personalStaffCountryInput');
  const staffEmergencyNameInput = document.getElementById('personalStaffEmergencyNameInput');
  const staffEmergencyRelationInput = document.getElementById('personalStaffEmergencyRelationInput');
  const staffEmergencyPhoneInput = document.getElementById('personalStaffEmergencyPhoneInput');
  const staffLatitudeInput = document.getElementById('personalStaffLatitudeInput');
  const staffLongitudeInput = document.getElementById('personalStaffLongitudeInput');
  const staffDetectLocationBtn = document.getElementById('personalStaffDetectLocationBtn');
  const workflowLoadBtn = document.getElementById('personalWorkflowLoadBtn');
  const qualificationNameInput = document.getElementById('personalQualificationNameInput');
  const degreeNameInput = document.getElementById('personalDegreeNameInput');
  const qualificationInstituteInput = document.getElementById('personalQualificationInstituteInput');
  const qualificationYearInput = document.getElementById('personalQualificationYearInput');
  const qualificationScoreInput = document.getElementById('personalQualificationScoreInput');
  const qualificationHighestInput = document.getElementById('personalQualificationHighestInput');
  const workflowDocInput = document.getElementById('personalWorkflowDocInput');
  const qualificationSaveBtn = document.getElementById('personalQualificationSaveBtn');
  const experienceEmployerInput = document.getElementById('personalExperienceEmployerInput');
  const experienceRoleInput = document.getElementById('personalExperienceRoleInput');
  const experienceStartInput = document.getElementById('personalExperienceStartInput');
  const experienceEndInput = document.getElementById('personalExperienceEndInput');
  const experienceNotesInput = document.getElementById('personalExperienceNotesInput');
  const experienceSaveBtn = document.getElementById('personalExperienceSaveBtn');
  const workflowList = document.getElementById('personalWorkflowList');
  const workflowStatus = document.getElementById('personalWorkflowStatus');
  const leaveLoadBtn = document.getElementById('personalLeaveLoadBtn');
  const leaveTypeInput = document.getElementById('personalLeaveTypeInput');
  const leaveFromInput = document.getElementById('personalLeaveFromInput');
  const leaveToInput = document.getElementById('personalLeaveToInput');
  const leaveDaysInput = document.getElementById('personalLeaveDaysInput');
  const leaveReasonInput = document.getElementById('personalLeaveReasonInput');
  const leaveApplyBtn = document.getElementById('personalLeaveApplyBtn');
  const leaveSummaryList = document.getElementById('personalLeaveSummaryList');
  const leaveRequestsList = document.getElementById('personalLeaveRequestsList');
  const leaveStatus = document.getElementById('personalLeaveStatus');
  let selfStaffId = '';

  const draft = new Map();

  function cleanText(value) {
    return String(value || '').trim();
  }

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setWorkflowStatus(text, isError) {
    workflowStatus.textContent = String(text || '');
    workflowStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setLeaveStatus(text, isError) {
    leaveStatus.textContent = String(text || '');
    leaveStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function validateSelfProfileInput() {
    const altMobile = cleanText(staffAlternateMobileInput.value);
    const whatsapp = cleanText(staffWhatsappInput.value);
    const personalEmail = cleanText(staffPersonalEmailInput.value);
    const pincode = cleanText(staffPincodeInput.value);
    const dob = cleanText(staffDobInput.value);
    if (altMobile && !/^\d{10}$/.test(altMobile)) return 'Alternate mobile must be 10 digits';
    if (whatsapp && !/^\d{10}$/.test(whatsapp)) return 'WhatsApp number must be 10 digits';
    if (personalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail)) return 'Personal email format is invalid';
    if (pincode && !/^\d{6}$/.test(pincode)) return 'Pincode must be 6 digits';
    if (dob) {
      const dt = new Date(`${dob}T00:00:00`);
      const now = new Date();
      if (!Number.isFinite(dt.getTime())) return 'Date of birth is invalid';
      if (dt.getTime() > now.getTime()) return 'Date of birth cannot be in the future';
    }
    return '';
  }

  function mediaUrl(pathValue) {
    const raw = String(pathValue || '').trim();
    if (!raw) return './assets/brand/logo-mark-64.png';
    if (/^https?:\/\//i.test(raw)) return raw;
    const base = String((window.GG_CONFIG && window.GG_CONFIG.API_ROOT) || '').replace(/\/+$/, '');
    if (!base) return raw;
    return `${base}${raw.startsWith('/') ? '' : '/'}${raw}`;
  }

  function renderPreferences(items) {
    pane.replaceChildren();
    draft.clear();
    saveBtn.disabled=true;
    saveBtn.hidden=!items.some(item=>item.isEditable);
    const add=(parent,tag,text)=>{
      const node=document.createElement(tag);
      node.textContent=text;
      parent.append(node);
      return node;
    };
    for(const optional of [false,true]){
      const rows=items.filter(item=>optional?item.isEditable:!item.isEditable&&item.enabled);
      if(!rows.length)continue;
      const group=add(pane,'section','');
      add(group,'h4',optional?'Optional':'Required');
      if(!optional)add(group,'p','Always on for your role. Device alerts also depend on your phone settings.');
      for(const item of rows){
        const line=add(group,optional?'label':'div',item.notificationName);
        line.className='gg-pref-line';
        if(!optional)continue;
        const toggle=document.createElement('input');
        toggle.type='checkbox';
        toggle.checked=item.enabled;
        toggle.addEventListener('change',()=>{
          if(toggle.checked===item.enabled)draft.delete(item.notificationCode);
          else draft.set(item.notificationCode,toggle.checked);
          saveBtn.disabled=!draft.size;
        });
        line.append(toggle);
      }
    }
    if(!pane.childElementCount)add(pane,'p','No notification choices for this role.');
    if(items.some(item=>item.notificationCode==='DIRECT_MESSAGE'&&item.enabled)&&
      ['PARENT','TEACHER'].includes(window.GGShell.getActiveProfile()?.roleCode)&&window.GGShell.canOpen('notifications_communication')&&window.GGShell.canUse('communication.family.group','COMMUNICATION_DIRECT_MESSAGE')){
      add(pane,'a','Class discussion alerts').href='./notifications_communication.html?view=messages#preferences';
    }
    if(window.GGDevice?.settings&&window.GG_CONFIG?.nativeApp){
      const hint=add(pane,'p','Your phone controls notification sounds and vibration.');
      const button=add(pane,'button','Phone notification settings');
      button.type='button';button.className='pill';
      button.onclick=async()=>{
        try{if((await window.GGDevice.settings('alerts'))?.ok)return;}catch{}
        hint.textContent='Open your phone settings and select Gurukul Genius to review notifications.';
      };
      window.GGDevice.health().then(state=>{
        if(['off','unrequested'].includes(state?.alerts))hint.textContent='Allow notifications on this phone so you won’t miss school messages when the app is closed.';
        if(['quiet','partial'].includes(state?.alerts))hint.textContent='Some alerts are quiet. Review sound and vibration in phone settings.';
      }).catch(()=>{});
    }
  }

  async function loadPage() {
    setStatus('Loading personal settings...');
    const token = window.GGShell.getSessionToken();
    const out = await fetch(window.GGShell.api('/notifications/preferences'),{
      headers:{Authorization:'Bearer '+token},cache:'no-store'
    }).then(r=>r.json()).catch(()=>({ok:false}));
    if (!out.ok) return setStatus(out.error || 'Failed to load settings', true);
    renderPreferences(out.preferences || []);
    setStatus('Loaded.');
  }

  async function savePreferences() {
    const updates = Array.from(draft.entries()).map(([notificationCode, enabled]) => ({ notificationCode, enabled: Boolean(enabled) }));
    if (!updates.length) return setStatus('Nothing to save.');

    setStatus('Saving preferences...');
    const out = await window.GGShell.patchJson(window.GGShell.api('/notifications/preferences'), {
      token: window.GGShell.getSessionToken(),
      updates
    });
    if (!out.ok) return setStatus(out.error || 'Failed to save settings', true);
    renderPreferences(out.preferences || []);
    setStatus(out.skipped?.length?'Some choices are no longer available. Review the refreshed settings.':'Preferences saved.',!!out.skipped?.length);
  }

  async function changePassword() {
    const currentPassword = String(currentPasswordInput.value || '');
    const newPassword = String(newPasswordInput.value || '');
    const confirmPassword = String(confirmPasswordInput.value || '');

    if (!currentPassword || !newPassword || !confirmPassword) return setStatus('Fill all password fields', true);
    if (newPassword !== confirmPassword) return setStatus('New password and confirmation do not match', true);

    setStatus('Changing password...');
    const out = await window.GGShell.postJson(window.GGShell.api('/auth/password/change'), {
      token: window.GGShell.getSessionToken(),
      currentPassword,
      newPassword
    });
    if (!out.ok) return setStatus(out.error || 'Password change failed', true);

    currentPasswordInput.value = '';
    newPasswordInput.value = '';
    confirmPasswordInput.value = '';
    setStatus('Password changed successfully.');
  }

  async function loadStaffProfile() {
    const active = window.GGShell.getActiveProfile() || {};
    const q = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId: String(active.tenantId || '')
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/self/profile?' + q.toString()));
    if (!out.ok) return setStatus(out.error || 'Unable to load staff profile', true);
    const profile = out.profile || null;
    if (!profile?.id) return;
    selfStaffId = String(profile.id || '');
    staffPhotoUrlInput.value = String(profile.profilePhotoUrl || '');
    window.GGShell.setPhoto(staffPhotoPreview,mediaUrl(staffPhotoUrlInput.value),undefined,profile.photoVersion);
    staffFirstNameInput.value = String(profile.firstName || '');
    staffMiddleNameInput.value = String(profile.middleName || '');
    staffLastNameInput.value = String(profile.lastName || '');
    staffGenderInput.value = String(profile.gender || '');
    staffDobInput.value = String(profile.dateOfBirth || '');
    staffBloodGroupInput.value = String(profile.bloodGroup || '');
    staffMaritalStatusInput.value = String(profile.maritalStatus || '');
    staffNationalityInput.value = String(profile.nationality || '');
    staffPrimaryMobileInput.value = String(profile.mobileNumber || '');
    staffAlternateMobileInput.value = String(profile.mobileAlternate || '');
    staffOfficialEmailInput.value = String(profile.emailOfficial || '');
    staffPersonalEmailInput.value = String(profile.emailPersonal || '');
    staffWhatsappInput.value = String(profile.whatsappNumber || '');
    staffAddress1Input.value = String(profile.currentAddressLine1 || '');
    staffAddress2Input.value = String(profile.currentAddressLine2 || '');
    staffCityInput.value = String(profile.currentCity || '');
    staffStateInput.value = String(profile.currentState || '');
    staffPincodeInput.value = String(profile.currentPincode || '');
    staffCountryInput.value = String(profile.currentCountry || '');
    staffEmergencyNameInput.value = String(profile.emergencyContactName || '');
    staffEmergencyRelationInput.value = String(profile.emergencyContactRelation || '');
    staffEmergencyPhoneInput.value = String(profile.emergencyContactPhone || '');
    staffLatitudeInput.value = profile.locationLatitude === null || profile.locationLatitude === undefined ? '' : String(profile.locationLatitude);
    staffLongitudeInput.value = profile.locationLongitude === null || profile.locationLongitude === undefined ? '' : String(profile.locationLongitude);
    setStatus('');
  }

  async function uploadWorkflowDocument(file) {
    if (!file) return '';
    const dataBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read document'));
      reader.readAsDataURL(file);
    });
    const active = window.GGShell.getActiveProfile() || {};
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/self/workflow/document/upload'), {
      token: window.GGShell.getSessionToken(),
      institutionId: String(active.tenantId || ''),
      fileName: String(file.name || 'document'),
      mimeType: String(file.type || 'application/pdf'),
      dataBase64: String(dataBase64 || '')
    });
    if (!out.ok) throw new Error(out.error || 'Unable to upload document');
    return String(out.documentUrl || out.documentPath || '');
  }

  function renderWorkflowTable(out) {
    const qualifications = Array.isArray(out.qualifications) ? out.qualifications : [];
    const experiences = Array.isArray(out.experiences) ? out.experiences : [];
    const qRows = qualifications.map((row) => `<tr><td>${row.qualificationName || '-'}</td><td>${row.degreeName || '-'}</td><td>${row.approvalStatus || '-'}</td><td>${row.lockedByAdmin ? 'Locked' : 'Open'}</td></tr>`).join('') || '<tr><td colspan="4">No qualifications.</td></tr>';
    const eRows = experiences.map((row) => `<tr><td>${row.employerName || '-'}</td><td>${row.roleName || '-'}</td><td>${row.approvalStatus || '-'}</td><td>${row.lockedByAdmin ? 'Locked' : 'Open'}</td></tr>`).join('') || '<tr><td colspan="4">No experience records.</td></tr>';
    workflowList.innerHTML =
      '<h4>Qualifications</h4><table class="entity-table"><thead><tr><th>Qualification</th><th>Degree</th><th>Status</th><th>Lock</th></tr></thead><tbody>' + qRows + '</tbody></table>' +
      '<h4 style="margin-top:10px">Experience</h4><table class="entity-table"><thead><tr><th>Employer</th><th>Role</th><th>Status</th><th>Lock</th></tr></thead><tbody>' + eRows + '</tbody></table>';
  }

  async function loadMyWorkflow() {
    const active = window.GGShell.getActiveProfile() || {};
    const q = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId: String(active.tenantId || '')
    });
    setWorkflowStatus('Loading workflow...');
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/self/workflow?' + q.toString()));
    if (!out.ok) return setWorkflowStatus(out.error || 'Unable to load workflow', true);
    renderWorkflowTable(out);
    setWorkflowStatus('Loaded.');
  }

  async function submitQualification() {
    if (!selfStaffId) return setWorkflowStatus('Load staff profile first', true);
    const qualificationName = cleanText(qualificationNameInput.value);
    if (!qualificationName) return setWorkflowStatus('Qualification is required', true);
    setWorkflowStatus('Submitting qualification...');
    let documentUrl = '';
    try {
      const file = workflowDocInput && workflowDocInput.files ? workflowDocInput.files[0] : null;
      if (file) documentUrl = await uploadWorkflowDocument(file);
    } catch (err) {
      return setWorkflowStatus(String(err && err.message ? err.message : err), true);
    }
    const active = window.GGShell.getActiveProfile() || {};
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/staff/workflow/qualification/upsert'), {
      token: window.GGShell.getSessionToken(),
      institutionId: String(active.tenantId || ''),
      staffId: selfStaffId,
      qualificationName,
      degreeName: cleanText(degreeNameInput.value) || undefined,
      institutionName: cleanText(qualificationInstituteInput.value) || undefined,
      completionYear: cleanText(qualificationYearInput.value) || undefined,
      percentageOrCgpa: cleanText(qualificationScoreInput.value) || undefined,
      isHighest: cleanText(qualificationHighestInput.value) === 'true',
      documentUrl: documentUrl || undefined
    });
    if (!out.ok) return setWorkflowStatus(out.error || 'Unable to submit qualification', true);
    qualificationNameInput.value = '';
    degreeNameInput.value = '';
    qualificationInstituteInput.value = '';
    qualificationYearInput.value = '';
    qualificationScoreInput.value = '';
    if (workflowDocInput) workflowDocInput.value = '';
    await loadMyWorkflow();
    setWorkflowStatus('Qualification submitted for admin approval.');
  }

  async function submitExperience() {
    if (!selfStaffId) return setWorkflowStatus('Load staff profile first', true);
    const employerName = cleanText(experienceEmployerInput.value);
    if (!employerName) return setWorkflowStatus('Employer is required', true);
    setWorkflowStatus('Submitting experience...');
    const active = window.GGShell.getActiveProfile() || {};
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/staff/workflow/experience/upsert'), {
      token: window.GGShell.getSessionToken(),
      institutionId: String(active.tenantId || ''),
      staffId: selfStaffId,
      employerName,
      roleName: cleanText(experienceRoleInput.value) || undefined,
      startDate: cleanText(experienceStartInput.value) || undefined,
      endDate: cleanText(experienceEndInput.value) || undefined,
      notes: cleanText(experienceNotesInput.value) || undefined
    });
    if (!out.ok) return setWorkflowStatus(out.error || 'Unable to submit experience', true);
    experienceEmployerInput.value = '';
    experienceRoleInput.value = '';
    experienceStartInput.value = '';
    experienceEndInput.value = '';
    experienceNotesInput.value = '';
    await loadMyWorkflow();
    setWorkflowStatus('Experience submitted for admin approval.');
  }

  function countDays(){
    const days=(leaveToInput.valueAsNumber-leaveFromInput.valueAsNumber)/86400000+1;
    leaveDaysInput.value=days>0?days:'';
  }
  leaveToInput.onchange=leaveFromInput.onchange=countDays;
  leaveRequestsList.onclick=async event=>{
    const requestId=event.target.dataset.cancelLeave;
    if(!requestId) return;
    const out=await window.GGShell.postJson(window.GGShell.api('/hr-staff/leave/requests/review'),{
      token:window.GGShell.getSessionToken(),institutionId:window.GGShell.getActiveProfile().tenantId,
      requestId,decision:'CANCEL'});
    if(!out.ok) return setLeaveStatus(out.error,true);
    await loadMyLeave();
  };
  function renderLeaveSummary(out) {
    const safe=v=>String(v||'-').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
    leaveTypeInput.replaceChildren(...(out.balances||[]).map(r=>new Option(r.leave_type,r.leave_type)));
    const balances = Array.isArray(out.balances) ? out.balances : [];
    const requests = Array.isArray(out.requests) ? out.requests : [];
    leaveSummaryList.innerHTML = '<table class="entity-table"><thead><tr><th>Leave Type</th><th>Balance</th><th>Carry</th><th>As Of</th></tr></thead><tbody>' +
      (balances.map((row) => `<tr><td>${safe(row.leave_type)}</td><td>${row.balance_days || 0}</td><td>${row.carry_forward_days || 0}</td><td>${row.as_of_date || '-'}</td></tr>`).join('') || '<tr><td colspan="4">No leave balance found.</td></tr>') +
      '</tbody></table>';
    leaveRequestsList.innerHTML = '<table class="entity-table"><thead><tr><th>Type</th><th>From</th><th>To</th><th>Days</th><th>Status</th><th>Reason</th></tr></thead><tbody>' +
      (requests.map((row) => `<tr><td>${safe(row.leave_type)}</td><td>${row.from_date || '-'}</td><td>${row.to_date || '-'}</td><td>${row.total_days || 0}</td><td>${safe(row.status)} ${row.status==='PENDING'?'<button type="button" class="pill" data-cancel-leave="'+safe(row.id)+'">Cancel</button>':''}</td><td>${safe(row.reason)}</td></tr>`).join('') || '<tr><td colspan="6">No leave requests.</td></tr>') +
      '</tbody></table>';
  }

  async function loadMyLeave() {
    const active = window.GGShell.getActiveProfile() || {};
    const store=active.campusId&&window.GGShell.privateView?.('personal_settings','employee-leave');
    const q = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId: String(active.tenantId || '')
    });
    setLeaveStatus('Loading leave summary...');
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/self/leave-summary?' + q.toString()));
    if(out.denied)window.GGShell.denySavedView?.();
    if (!out.ok) return setLeaveStatus(out.error || 'Unable to load leave summary', true);
    renderLeaveSummary(out);
    if(store)void store.save({
      balances:(out.balances||[]).map(({leave_type,balance_days,carry_forward_days,as_of_date})=>({leave_type,balance_days,carry_forward_days,as_of_date})),
      requests:(out.requests||[]).map(({leave_type,from_date,to_date,total_days,status})=>({leave_type,from_date,to_date,total_days,status}))
    }).catch(()=>{});
    setLeaveStatus('Loaded.');
  }

  async function applyLeave() {
    const leaveType = cleanText(leaveTypeInput.value).toUpperCase();
    const fromDate = cleanText(leaveFromInput.value);
    const toDate = cleanText(leaveToInput.value);
    const totalDays = Number(cleanText(leaveDaysInput.value) || 0);
    if (!(leaveType && fromDate && toDate && totalDays > 0)) return setLeaveStatus('Enter leave type/date/days', true);
    const active = window.GGShell.getActiveProfile() || {};
    setLeaveStatus('Applying leave...');
    if(window.GGShell.savedScreen?.()){
      try{
        setLeaveStatus(await window.GGFlows.employeeLeave(leaveType,fromDate,toDate,totalDays,cleanText(leaveReasonInput.value)));
        leaveFromInput.value=leaveToInput.value=leaveDaysInput.value=leaveReasonInput.value='';
      }catch(error){setLeaveStatus(error.message,true);}
      return;
    }
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/leave/requests/apply'), {
      token: window.GGShell.getSessionToken(),
      institutionId: String(active.tenantId || ''),
      leaveType,
      fromDate,
      toDate,
      totalDays,
      reason: cleanText(leaveReasonInput.value) || undefined
    });
    if (!out.ok) return setLeaveStatus(out.error || 'Unable to apply leave', true);
    leaveTypeInput.value = '';
    leaveFromInput.value = '';
    leaveToInput.value = '';
    leaveDaysInput.value = '';
    leaveReasonInput.value = '';
    await loadMyLeave();
    setLeaveStatus('Leave request submitted.');
  }

  async function uploadSelfPhotoData(dataBase64, fileName, mimeType) {
    const active = window.GGShell.getActiveProfile() || {};
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/self/photo/upload'), {
      token: window.GGShell.getSessionToken(),
      institutionId: String(active.tenantId || ''),
      fileName: String(fileName || 'staff-photo.jpg'),
      mimeType: String(mimeType || 'image/jpeg'),
      dataBase64
    });
    if (!out.ok) return setStatus(out.error || 'Failed to upload photo', true);
    staffPhotoUrlInput.value = String(out.photoUrl || out.photoPath || '');
    window.GGShell.setPhoto(staffPhotoPreview,mediaUrl(staffPhotoUrlInput.value));
    setStatus('Photo uploaded. Click Save to apply.');
  }

  async function uploadSelfPhoto() {
    if (window.GGPhotoCapture && typeof window.GGPhotoCapture.open === 'function') {
      return window.GGPhotoCapture.open({
        title: 'My Profile Photo',
        mode: 'camera',
        onDone: async (result) => {
          await uploadSelfPhotoData(result.dataUrl, result.fileName, result.mimeType);
        }
      });
    }
    const file = staffPhotoInput && staffPhotoInput.files && staffPhotoInput.files[0] ? staffPhotoInput.files[0] : null;
    if (!file) return setStatus('Select a photo file first.', true);
    const dataBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read photo'));
      reader.readAsDataURL(file);
    });
    return uploadSelfPhotoData(String(dataBase64 || ''), String(file.name || 'staff-photo.jpg'), String(file.type || 'image/jpeg'));
  }

  async function saveStaffProfile() {
    const validationError = validateSelfProfileInput();
    if (validationError) return setStatus(validationError, true);
    const active = window.GGShell.getActiveProfile() || {};
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/self/profile/upsert'), {
      token: window.GGShell.getSessionToken(),
      institutionId: String(active.tenantId || ''),
      profilePhotoUrl: cleanText(staffPhotoUrlInput.value) || undefined,
      dateOfBirth: cleanText(staffDobInput.value) || undefined,
      gender: cleanText(staffGenderInput.value) || undefined,
      bloodGroup: cleanText(staffBloodGroupInput.value) || undefined,
      maritalStatus: cleanText(staffMaritalStatusInput.value) || undefined,
      nationality: cleanText(staffNationalityInput.value) || undefined,
      mobileAlternate: cleanText(staffAlternateMobileInput.value) || undefined,
      emailPersonal: cleanText(staffPersonalEmailInput.value) || undefined,
      whatsappNumber: cleanText(staffWhatsappInput.value) || undefined,
      currentAddressLine1: cleanText(staffAddress1Input.value) || undefined,
      currentAddressLine2: cleanText(staffAddress2Input.value) || undefined,
      currentCity: cleanText(staffCityInput.value) || undefined,
      currentState: cleanText(staffStateInput.value) || undefined,
      currentPincode: cleanText(staffPincodeInput.value) || undefined,
      currentCountry: cleanText(staffCountryInput.value) || undefined,
      emergencyContactName: cleanText(staffEmergencyNameInput.value) || undefined,
      emergencyContactRelation: cleanText(staffEmergencyRelationInput.value) || undefined,
      emergencyContactPhone: cleanText(staffEmergencyPhoneInput.value) || undefined,
      locationLatitude: staffLatitudeInput.value === '' ? undefined : Number(staffLatitudeInput.value),
      locationLongitude: staffLongitudeInput.value === '' ? undefined : Number(staffLongitudeInput.value)
    });
    if (!out.ok) return setStatus(out.error || 'Failed to save staff profile', true);
    setStatus('Staff profile saved.');
  }

  function detectLocation() {
    if (!navigator.geolocation) return setStatus('This browser can’t share your location. Try another browser.', true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        staffLatitudeInput.value = String(position.coords.latitude.toFixed(7));
        staffLongitudeInput.value = String(position.coords.longitude.toFixed(7));
        setStatus('Current location captured.');
      },
      () => setStatus('Unable to detect current location.', true),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }

  function applyTaskFocusFromQuery() {
    const params = new URLSearchParams(window.location.search);
    const source = cleanText(params.get('source')).toLowerCase();
    const focus = cleanText(params.get('focus')).toLowerCase();
    if (source !== 'tasks') return;
    if (personalTaskContextHint) {
      personalTaskContextHint.classList.remove('hidden');
      personalTaskContextHint.textContent = 'Opened from Tasks. Focus is moved to your pending work section.';
    }
    if (focus === 'workflow' && personalWorkflowCard) {
      personalWorkflowCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setWorkflowStatus('Opened from Tasks: review your pending qualification/experience requests.');
    } else if (focus === 'leave' && personalLeaveCard) {
      personalLeaveCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setLeaveStatus('Opened from Tasks: review your leave request status.');
    }
  }

  refreshBtn.addEventListener('click', loadPage);
  saveBtn.addEventListener('click', savePreferences);
  staffLoadBtn.addEventListener('click', loadStaffProfile);
  staffSaveBtn.addEventListener('click', saveStaffProfile);
  workflowLoadBtn.addEventListener('click', loadMyWorkflow);
  qualificationSaveBtn.addEventListener('click', submitQualification);
  experienceSaveBtn.addEventListener('click', submitExperience);
  leaveLoadBtn.addEventListener('click', loadMyLeave);
  leaveApplyBtn.addEventListener('click', applyLeave);
  staffPhotoUploadBtn.addEventListener('click', uploadSelfPhoto);
  staffDetectLocationBtn.addEventListener('click', detectLocation);
  if (staffPhotoInput) {
    staffPhotoInput.addEventListener('change', () => {
      const file = staffPhotoInput.files && staffPhotoInput.files[0] ? staffPhotoInput.files[0] : null;
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => { staffPhotoPreview.src = String(reader.result || ''); };
      reader.readAsDataURL(file);
    });
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    await changePassword();
  });

  (async () => {
    await window.GGShell.boot();
    const active=window.GGShell.getActiveProfile();
    if (!active || !window.GGShell.canOpen('personal_settings')) return;
    const saved=window.GGShell.savedScreen?.();
    if(saved){
      if(!saved.valid()||!window.GGShell.canUse('staff.leave.self','LEAVE_POLICY_MANAGEMENT'))return;
      document.getElementById('pageAccessStatus').nextElementSibling.replaceChildren(personalLeaveCard);
      personalLeaveCard.classList.remove('hidden');
      document.getElementById('personalLeaveLoadBtn').hidden=true;
      renderLeaveSummary(saved.record.value);
      leaveRequestsList.querySelectorAll('button').forEach(b=>b.remove());
      return;
    }
    document.getElementById('personalIdentity').textContent=[
      active.name,window.GGShell.roleLabel(active),active.tenantName,active.campusName
    ].filter(Boolean).join(' | ');
    await loadPage();
    if (['PARENT','STUDENT','ALUMNI_USER','VENDOR'].includes(active.roleCode)||
        !window.GGShell.canUse(null,'STAFF_MANAGEMENT')) return;
    await loadStaffProfile();
    if (!selfStaffId) return;
    const focus=new URLSearchParams(location.search).get('focus');
    function reveal(card,title,key,load){
      const details=document.createElement('details');
      const summary=document.createElement('summary');
      summary.textContent=title;
      details.className='dash-card profile-group';
      card.before(details);
      details.append(summary,card);
      card.classList.remove('hidden','dash-card');
      if(load)details.addEventListener('toggle',()=>{if(details.open)void load();});
      details.open=focus===key;
    }
    reveal(document.getElementById('personalStaffCard'),'Staff profile','profile');
    if(window.GGShell.canUse(null,'WORKFLOW_APPROVALS'))
      reveal(personalWorkflowCard,'Qualifications and experience','workflow',loadMyWorkflow);
    if(window.GGShell.canUse('staff.leave.self','LEAVE_POLICY_MANAGEMENT'))
      reveal(personalLeaveCard,'My leave','leave',loadMyLeave);
    applyTaskFocusFromQuery();
  })();
})();

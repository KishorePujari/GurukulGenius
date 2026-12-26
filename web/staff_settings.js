(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Staff Management',
    activeNav: 'staff_settings',
    includeContextPanel: false,
    contentHtml:
      '<section class="dash-card staff-filter-card">' +
        '<div class="dash-card-head table-actions-head"><button id="openStaffCreateBtn" type="button" class="pill cta-create-inst"><span class="cta-create-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M11 5h2v14h-2zM5 11h14v2H5z"/></svg></span><span>Add Staff</span><span class="cta-create-sheen" aria-hidden="true"></span></button></div>' +
        '<div class="admin-filters">' +
          '<select id="staffInstitutionSelect" aria-label="Institution"></select>' +
          '<select id="staffCampusFilter" aria-label="Campus"></select>' +
          '<select id="staffTypeFilter" aria-label="Staff type"><option value="">All Types</option><option value="TEACHING">Teaching</option><option value="NON_TEACHING">Non-Teaching</option></select>' +
          '<select id="staffActiveFilter" aria-label="Active status"><option value="">All Status</option><option value="true">Active</option><option value="false">Inactive</option><option value="archived">Archived</option></select>' +
          '<input id="staffSearchInput" placeholder="Search code/name/mobile" />' +
          '<select id="staffPageSizeInput" aria-label="Records per page"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select>' +
          '<button id="loadStaffBtn" type="button" class="pill">Load</button>' +
          '<button id="staffPrevBtn" type="button" class="pill">Prev</button>' +
          '<button id="staffNextBtn" type="button" class="pill">Next</button>' +
        '</div>' +
        '<p id="staffPageMeta" class="page-meta"></p>' +
        '<p id="staffStatus" class="msg"></p>' +
      '</section>' +
      '<div class="staff-view-switch">' +
        '<button id="staffTableViewBtn" type="button" class="pill active">Table View</button>' +
        '<button id="staffGalleryViewBtn" type="button" class="pill">Gallery View</button>' +
      '</div>' +
      '<article id="staffTableWrapCard" class="dash-card">' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Code</th><th>Name</th><th>Mobile</th><th>Type</th><th>Campus</th><th>Department</th><th>Designation</th><th>Active</th><th>Actions</th></tr></thead><tbody id="staffTableBody"></tbody></table></div>' +
      '</article>' +
      '<article id="staffGalleryWrap" class="dash-card hidden">' +
        '<div class="dash-card-head"><h3>Staff Gallery</h3><span class="pill">Animated Cards</span></div>' +
        '<div id="staffGalleryGrid" class="staff-gallery-grid"></div>' +
      '</article>' +
      '<div id="staffDetailModal" class="admin-modal hidden">' +
        '<section class="admin-modal-card dash-card staff-detail-modal-card">' +
          '<div class="dash-card-head"><h3>Staff Details</h3></div>' +
          '<div id="staffDetailBody" class="staff-detail-body"></div>' +
          '<div class="admin-actions">' +
            '<button id="staffDetailSensitiveBtn" type="button" class="pill">Sensitive</button>' +
            '<button id="staffHours" type="button" class="pill" hidden>Teaching hours</button>' +
            '<a id="staffWorkload" class="pill" hidden>Review workload</a>' +
            '<button id="staffDetailEditBtn" type="button" class="pill">Edit Staff</button>' +
            '<button id="staffDetailCloseBtn" type="button" class="pill">Close</button>' +
          '</div>' +
        '</section>' +
      '</div>' +
      '<div id="staffSensitiveModal" class="admin-modal hidden">' +
        '<section class="admin-modal-card dash-card">' +
          '<div class="dash-card-head"><h3>Sensitive Staff Data</h3></div>' +
          '<div id="staffSensitiveBody" class="student-sensitive-body"></div>' +
          '<p id="staffSensitiveTimer" class="msg"></p>' +
          '<div class="admin-actions">' +
            '<button id="closeStaffSensitiveBtn" type="button" class="pill">Close</button>' +
          '</div>' +
        '</section>' +
      '</div>' +
      '<div id="staffSensitiveReasonModal" class="admin-modal hidden">' +
        '<section class="admin-modal-card dash-card">' +
          '<div class="dash-card-head"><h3>Reason For Sensitive Access</h3></div>' +
          '<div class="admin-form-grid">' +
            '<label>Reason Type<select id="staffSensitiveReasonType"><option value="HR_VERIFICATION">HR Verification</option><option value="PAYROLL_AUDIT">Payroll Audit</option><option value="COMPLIANCE_AUDIT">Compliance Audit</option><option value="DATA_CORRECTION">Data Correction</option></select></label>' +
            '<label>Reason Details<textarea id="staffSensitiveReasonText" rows="4" placeholder="Enter purpose for accessing sensitive fields"></textarea></label>' +
          '</div>' +
          '<p id="staffSensitiveReasonStatus" class="msg"></p>' +
          '<div class="admin-actions">' +
            '<button id="staffSensitiveReasonCancelBtn" type="button" class="pill">Cancel</button>' +
            '<button id="staffSensitiveReasonSubmitBtn" type="button" class="pill">Continue</button>' +
          '</div>' +
        '</section>' +
      '</div>' +
      window.GGShell.templates.adminModal({
        id: 'staffModal',
        titleId: 'staffModalTitle',
        title: 'Add Staff',
        bodyHtml:
          '<input id="staffIdInput" type="hidden" />' +
          '<div class="staff-modal-content">' +
            '<div class="wizard-steps wizard-steps-tabs">' +
              '<button id="staffStep1Btn" type="button" class="pill wizard-step-btn wizard-step-tab active" aria-selected="true"><span class="wizard-step-icon"><svg viewBox="0 0 24 24"><path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.3 0-8 2.1-8 4.5V21h16v-2.5c0-2.4-3.7-4.5-8-4.5z"/></svg></span><span class="wizard-step-label">Identity</span></button>' +
              '<button id="staffStep2Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false"><span class="wizard-step-icon"><svg viewBox="0 0 24 24"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3H4zm0 5h16v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm3 2v2h4v-2zm0 3v2h7v-2z"/></svg></span><span class="wizard-step-label">Employment</span></button>' +
              '<button id="staffStep3Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false"><span class="wizard-step-icon"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4zm3 3v2h10V7zm0 4v2h10v-2zm0 4v2h7v-2z"/></svg></span><span class="wizard-step-label">Address</span></button>' +
              '<button id="staffStep4Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false"><span class="wizard-step-icon"><svg viewBox="0 0 24 24"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5zm2.5.5v1h13V8zm0 3v5h13v-5z"/></svg></span><span class="wizard-step-label">Bank</span></button>' +
              '<button id="staffStep5Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false"><span class="wizard-step-icon"><svg viewBox="0 0 24 24"><path d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm3 1v10h12V7zm2 2h8v2H8zm0 4h5v2H8z"/></svg></span><span class="wizard-step-label">Pay</span></button>' +
              '<button id="staffStep6Btn" type="button" class="pill wizard-step-btn wizard-step-tab" aria-selected="false"><span class="wizard-step-icon"><svg viewBox="0 0 24 24"><path d="M4 5h16v4H4zm0 5h10v4H4zm0 5h16v4H4z"/></svg></span><span class="wizard-step-label">Qualification & Leave</span></button>' +
            '</div>' +
            '<section id="staffStep1Pane" class="form-section staff-wizard-step">' +
              '<div class="form-section-title">Identity</div>' +
              '<div class="staff-photo-panel">' +
                '<img id="staffPhotoPreview" class="staff-photo-preview" src="./assets/brand/logo-mark-64.png" alt="Staff photo" />' +
                '<div class="staff-photo-controls">' +
                  '<input id="staffPhotoUrlInput" type="hidden" />' +
                '<input id="staffPhotoInput" type="file" accept="image/png,image/jpeg,image/webp" class="hidden" />' +
                  '<button id="staffPhotoUploadBtn" type="button" class="pill">Capture / Upload</button>' +
                '</div>' +
              '</div>' +
              '<div class="admin-form-grid">' +
                '<label>Staff Code<input id="staffCodeInput" placeholder="Auto generated if empty" /></label>' +
                '<label>Mobile Number<input id="staffMobileInput" inputmode="numeric" maxlength="10" placeholder="10 digit mobile" /></label>' +
                '<label>First Name<input id="staffFirstNameInput" /></label>' +
                '<label>Middle Name<input id="staffMiddleNameInput" /></label>' +
                '<label>Last Name<input id="staffLastNameInput" /></label>' +
                '<label>Date of Birth<input id="staffDobInput" type="date" /></label>' +
                '<label>Gender<select id="staffGenderInput"><option value="">Select</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option><option value="PREFER_NOT_TO_SAY">Prefer Not To Say</option></select></label>' +
                '<label>Email<input id="staffEmailInput" type="email" placeholder="name@example.com" /></label>' +
                '<label>PAN<input id="staffPanInput" /></label>' +
                '<label>Aadhaar<input id="staffAadhaarInput" /></label>' +
                '<label>PF Number<input id="staffPfInput" /></label>' +
                '<label>ESI Number<input id="staffEsiInput" /></label>' +
                '<label>Active<select id="staffActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
              '</div>' +
            '</section>' +
            '<section id="staffStep2Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Employment</div>' +
              '<div class="admin-form-grid">' +
                '<label>Campus<select id="staffCampusInput"></select></label>' +
                '<label>Staff Type<select id="staffTypeInput"><option value="TEACHING">Teaching</option><option value="NON_TEACHING">Non-Teaching</option></select></label>' +
                '<label>Employment Type<select id="staffEmploymentTypeInput"><option value="">Select</option><option value="FULL_TIME">Full Time</option><option value="PART_TIME">Part Time</option><option value="VISITING">Visiting</option><option value="INTERN">Intern</option><option value="CONTRACT">Contract</option></select></label>' +
                '<label>Department<select id="staffDepartmentInput"></select></label>' +
                '<label>Designation<select id="staffDesignationInput"></select></label>' +
                '<label>Role<select id="staffRoleInput"></select></label>' +
                '<label>Joining Date<input id="staffJoiningDateInput" type="date" /></label>' +
                '<label>Experience (Years)<input id="staffExperienceInput" type="number" step="0.1" min="0" readonly /></label>' +
              '</div>' +
            '</section>' +
            '<section id="staffStep3Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Address & Emergency</div>' +
              '<div class="admin-form-grid">' +
                '<label>Address Line 1<input id="staffAddressLine1Input" /></label>' +
                '<label>Address Line 2<input id="staffAddressLine2Input" /></label>' +
                '<label>City<input id="staffCityInput" /></label>' +
                '<label>Country<select id="staffCountryInput"></select></label>' +
                '<label>State<select id="staffStateInput"></select></label>' +
                '<label>Postal Code<input id="staffPostalCodeInput" /></label>' +
                '<label>Emergency Contact Name<input id="staffEmergencyNameInput" /></label>' +
                '<label>Emergency Contact Mobile<input id="staffEmergencyMobileInput" inputmode="numeric" /></label>' +
              '</div>' +
            '</section>' +
            '<section id="staffStep4Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Bank Details</div>' +
              '<div class="admin-form-grid">' +
                '<label>Bank A/C Name<input id="staffBankAccountNameInput" /></label>' +
                '<label>Bank A/C Number<input id="staffBankAccountNumberInput" /></label>' +
                '<label>Confirm A/C Number<input id="staffBankAccountNumberConfirmInput" /></label>' +
                '<label>Bank IFSC<input id="staffBankIfscInput" /></label>' +
                '<label>Bank Name<input id="staffBankNameInput" /></label>' +
                '<label>Bank Branch<input id="staffBankBranchInput" /></label>' +
                '<label>IFSC Auto Fetch<button id="staffIfscLookupBtn" type="button" class="pill">Fetch Bank Details</button></label>' +
              '</div>' +
            '</section>' +
            '<section id="staffStep5Pane" class="form-section staff-wizard-step hidden">' +
              '<p>Use Salary Settings to configure monthly pay and deductions.</p>' +
              '<div hidden>' +
                '<label>Salary Basic<input id="staffSalaryBasicInput" type="number" min="0" step="0.01" /></label>' +
                '<label>Salary DA<input id="staffSalaryDaInput" type="number" min="0" step="0.01" /></label>' +
                '<label>Salary TA<input id="staffSalaryTaInput" type="number" min="0" step="0.01" /></label>' +
                '<label>Salary HRA<input id="staffSalaryHraInput" type="number" min="0" step="0.01" /></label>' +
                '<label>Other Allowance<input id="staffSalaryOtherInput" type="number" min="0" step="0.01" /></label>' +
                '<label>PF Deduction<input id="staffSalaryPfInput" type="number" min="0" step="0.01" /></label>' +
                '<label>Other Deduction<input id="staffSalaryOtherDeductionInput" type="number" min="0" step="0.01" /></label>' +
                '<label>Salary Gross<input id="staffSalaryGrossInput" type="number" readonly /></label>' +
                '<label>Salary Net<input id="staffSalaryNetInput" type="number" readonly /></label>' +
              '</div>' +
            '</section>' +
            '<section id="staffStep6Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Qualification, Experience, Attendance & Leave</div>' +
              '<section id="staffModalWorkflowWrap" class="staff-workflow-section hidden">' +
                '<div class="dash-card-head"><h3>Qualification, Experience, Attendance & Leave</h3></div>' +
                '<p id="staffModalWorkflowHint" class="msg">Save staff first to configure workflow details.</p>' +
                '<div id="staffModalWorkflowQualList" class="staff-workflow-list"></div>' +
                '<div class="staff-workflow-form-grid">' +
                  '<input id="staffModalWorkflowQualificationId" type="hidden" />' +
                  '<label>Qualification<input id="staffModalWorkflowQualificationName" /></label>' +
                  '<label>Degree<input id="staffModalWorkflowDegreeName" /></label>' +
                  '<label>Institute<input id="staffModalWorkflowInstituteName" /></label>' +
                  '<label>Year<input id="staffModalWorkflowCompletionYear" type="number" min="1950" max="2100" /></label>' +
                  '<label>Score<input id="staffModalWorkflowScore" /></label>' +
                  '<label>Highest<select id="staffModalWorkflowIsHighest"><option value="false">No</option><option value="true">Yes</option></select></label>' +
                  '<button id="staffModalWorkflowSaveQualificationBtn" type="button" class="pill">Save Qualification</button>' +
                '</div>' +
                '<div id="staffModalWorkflowExpList" class="staff-workflow-list"></div>' +
                '<div class="staff-workflow-form-grid">' +
                  '<input id="staffModalWorkflowExperienceId" type="hidden" />' +
                  '<label>Employer<input id="staffModalWorkflowEmployerName" /></label>' +
                  '<label>Role<input id="staffModalWorkflowRoleName" /></label>' +
                  '<label>Start Date<input id="staffModalWorkflowStartDate" type="date" /></label>' +
                  '<label>End Date<input id="staffModalWorkflowEndDate" type="date" /></label>' +
                  '<label class="span-2">Notes<input id="staffModalWorkflowNotes" /></label>' +
                  '<button id="staffModalWorkflowSaveExperienceBtn" type="button" class="pill">Save Experience</button>' +
                '</div>' +
                '<div class="staff-workflow-form-grid">' +
                  '<label>Attendance Mode<select id="staffModalWorkflowAttendanceMode"><option value="">Select</option><option value="BIOMETRIC">Biometric</option><option value="RFID">RFID</option><option value="MANUAL">Manual</option><option value="GEO">Geo</option></select></label>' +
                  '<label>Shift Start<input id="staffModalWorkflowShiftStart" type="time" /></label>' +
                  '<label>Shift End<input id="staffModalWorkflowShiftEnd" type="time" /></label>' +
                  '<label>Weekly Off<input id="staffModalWorkflowWeeklyOff" /></label>' +
                  '<label>Late Rules<input id="staffModalWorkflowLateRules" /></label>' +
                  '<label>Overtime<select id="staffModalWorkflowOvertimeAllowed"><option value="false">No</option><option value="true">Yes</option></select></label>' +
                  '<button id="staffModalWorkflowSaveAttendanceBtn" type="button" class="pill">Save Attendance</button>' +
                '</div>' +
                '<div id="staffModalWorkflowLeaveList" class="staff-workflow-list"></div>' +
                '<div class="staff-workflow-form-grid">' +
                  '<label>Leave Type<input id="staffModalWorkflowLeaveType" /></label>' +
                  '<label>Balance<input id="staffModalWorkflowBalanceDays" type="number" min="0" step="0.5" /></label>' +
                  '<label>Carry<input id="staffModalWorkflowCarryDays" type="number" min="0" step="0.5" /></label>' +
                  '<label>As Of<input id="staffModalWorkflowAsOfDate" type="date" /></label>' +
                  '<button id="staffModalWorkflowSaveLeaveBtn" type="button" class="pill">Save Leave Balance</button>' +
                '</div>' +
                '<p id="staffModalWorkflowStatus" class="msg"></p>' +
              '</div>' +
            '</section>' +
            '<p id="staffModalStatus" class="msg"></p>' +
          '</div>',
        actionsHtml: '<button id="staffWizardPrevBtn" type="button" class="pill">Back</button><button id="staffWizardNextBtn" type="button" class="pill">Next</button><button id="saveStaffBtn" type="button" class="pill">Save</button><button id="closeStaffModalBtn" type="button" class="pill">Close</button>',
        saveBtnId: 'saveStaffBtn',
        closeBtnId: 'closeStaffModalBtn'
      })
  });

  document.body.classList.add('staff-management-page');

  const institutionSelect = document.getElementById('staffInstitutionSelect');
  const campusFilter = document.getElementById('staffCampusFilter');
  const typeFilter = document.getElementById('staffTypeFilter');
  const activeFilter = document.getElementById('staffActiveFilter');
  const searchInput = document.getElementById('staffSearchInput');
  const pageSizeSelect = document.getElementById('staffPageSizeInput');
  const loadBtn = document.getElementById('loadStaffBtn');
  const prevBtn = document.getElementById('staffPrevBtn');
  const nextBtn = document.getElementById('staffNextBtn');
  const addBtn = document.getElementById('openStaffCreateBtn');
  const showImport = window.attachPeopleImport('staff',addBtn,institutionSelect,campusFilter,loadBtn);
  const tableBody = document.getElementById('staffTableBody');
  const pageMetaEl = document.getElementById('staffPageMeta');
  const statusEl = document.getElementById('staffStatus');
  const viewSwitchWrap = document.querySelector('.staff-view-switch');
  const tableViewBtn = document.getElementById('staffTableViewBtn');
  const galleryViewBtn = document.getElementById('staffGalleryViewBtn');
  const galleryWrap = document.getElementById('staffGalleryWrap');
  const galleryGrid = document.getElementById('staffGalleryGrid');
  const tableWrap = tableBody ? tableBody.closest('.table-wrap') : null;
  const tableWrapCard = document.getElementById('staffTableWrapCard');
  const detailModal = document.getElementById('staffDetailModal');
  const detailBody = document.getElementById('staffDetailBody');
  const detailSensitiveBtn = document.getElementById('staffDetailSensitiveBtn');
  const detailEditBtn = document.getElementById('staffDetailEditBtn');
  const detailCloseBtn = document.getElementById('staffDetailCloseBtn');
  const sensitiveModal = document.getElementById('staffSensitiveModal');
  const sensitiveBody = document.getElementById('staffSensitiveBody');
  const closeSensitiveBtn = document.getElementById('closeStaffSensitiveBtn');
  const sensitiveTimerEl = document.getElementById('staffSensitiveTimer');
  const sensitiveReasonModal = document.getElementById('staffSensitiveReasonModal');
  const sensitiveReasonTypeInput = document.getElementById('staffSensitiveReasonType');
  const sensitiveReasonTextInput = document.getElementById('staffSensitiveReasonText');
  const sensitiveReasonStatus = document.getElementById('staffSensitiveReasonStatus');
  const sensitiveReasonCancelBtn = document.getElementById('staffSensitiveReasonCancelBtn');
  const sensitiveReasonSubmitBtn = document.getElementById('staffSensitiveReasonSubmitBtn');

  window.GGShell.setupTableControls({
    tableWrap,
    pageMeta: pageMetaEl,
    pageSize: pageSizeSelect,
    prevBtn,
    nextBtn,
    viewSwitch: viewSwitchWrap
  });

  const modal = document.getElementById('staffModal');
  const modalTitle = document.getElementById('staffModalTitle');
  let saveBtn = document.getElementById('saveStaffBtn');
  let closeBtn = document.getElementById('closeStaffModalBtn');
  const modalStatusEl = document.getElementById('staffModalStatus');
  let modalActions = modal ? modal.querySelector('.admin-actions') : null;

  const stepBtns = [
    document.getElementById('staffStep1Btn'),
    document.getElementById('staffStep2Btn'),
    document.getElementById('staffStep3Btn'),
    document.getElementById('staffStep4Btn'),
    document.getElementById('staffStep5Btn'),
    document.getElementById('staffStep6Btn')
  ];
  const stepPanes = [
    document.getElementById('staffStep1Pane'),
    document.getElementById('staffStep2Pane'),
    document.getElementById('staffStep3Pane'),
    document.getElementById('staffStep4Pane'),
    document.getElementById('staffStep5Pane'),
    document.getElementById('staffStep6Pane')
  ];
  let wizardPrevBtn = document.getElementById('staffWizardPrevBtn');
  let wizardNextBtn = document.getElementById('staffWizardNextBtn');

  const staffIdInput = document.getElementById('staffIdInput');
  const staffCodeInput = document.getElementById('staffCodeInput');
  const staffMobileInput = document.getElementById('staffMobileInput');
  const staffFirstNameInput = document.getElementById('staffFirstNameInput');
  const staffMiddleNameInput = document.getElementById('staffMiddleNameInput');
  const staffLastNameInput = document.getElementById('staffLastNameInput');
  const staffDobInput = document.getElementById('staffDobInput');
  const staffGenderInput = document.getElementById('staffGenderInput');
  const staffEmailInput = document.getElementById('staffEmailInput');
  const staffPanInput = document.getElementById('staffPanInput');
  const staffAadhaarInput = document.getElementById('staffAadhaarInput');
  const staffPfInput = document.getElementById('staffPfInput');
  const staffEsiInput = document.getElementById('staffEsiInput');
  const staffActiveInput = document.getElementById('staffActiveInput');
  const staffPhotoInput = document.getElementById('staffPhotoInput');
  const staffPhotoUploadBtn = document.getElementById('staffPhotoUploadBtn');
  const staffPhotoPreview = document.getElementById('staffPhotoPreview');
  const staffPhotoUrlInput = document.getElementById('staffPhotoUrlInput');

  const staffCampusInput = document.getElementById('staffCampusInput');
  const staffTypeInput = document.getElementById('staffTypeInput');
  const staffEmploymentTypeInput = document.getElementById('staffEmploymentTypeInput');
  const staffDepartmentInput = document.getElementById('staffDepartmentInput');
  const staffDesignationInput = document.getElementById('staffDesignationInput');
  const staffRoleInput = document.getElementById('staffRoleInput');
  const staffJoiningDateInput = document.getElementById('staffJoiningDateInput');
  const staffExperienceInput = document.getElementById('staffExperienceInput');

  const staffAddressLine1Input = document.getElementById('staffAddressLine1Input');
  const staffAddressLine2Input = document.getElementById('staffAddressLine2Input');
  const staffCityInput = document.getElementById('staffCityInput');
  const staffStateInput = document.getElementById('staffStateInput');
  const staffPostalCodeInput = document.getElementById('staffPostalCodeInput');
  const staffCountryInput = document.getElementById('staffCountryInput');
  const staffEmergencyNameInput = document.getElementById('staffEmergencyNameInput');
  const staffEmergencyMobileInput = document.getElementById('staffEmergencyMobileInput');

  const staffBankAccountNameInput = document.getElementById('staffBankAccountNameInput');
  const staffBankAccountNumberInput = document.getElementById('staffBankAccountNumberInput');
  const staffBankAccountNumberConfirmInput = document.getElementById('staffBankAccountNumberConfirmInput');
  const staffBankIfscInput = document.getElementById('staffBankIfscInput');
  const staffBankNameInput = document.getElementById('staffBankNameInput');
  const staffBankBranchInput = document.getElementById('staffBankBranchInput');
  const staffIfscLookupBtn = document.getElementById('staffIfscLookupBtn');

  const staffSalaryBasicInput = document.getElementById('staffSalaryBasicInput');
  const staffSalaryDaInput = document.getElementById('staffSalaryDaInput');
  const staffSalaryTaInput = document.getElementById('staffSalaryTaInput');
  const staffSalaryHraInput = document.getElementById('staffSalaryHraInput');
  const staffSalaryOtherInput = document.getElementById('staffSalaryOtherInput');
  const staffSalaryPfInput = document.getElementById('staffSalaryPfInput');
  const staffSalaryOtherDeductionInput = document.getElementById('staffSalaryOtherDeductionInput');
  const staffSalaryGrossInput = document.getElementById('staffSalaryGrossInput');
  const staffSalaryNetInput = document.getElementById('staffSalaryNetInput');

  const readOnlyReason = 'View-only access. You can view staff but cannot modify.';
  let page = 1;
  let pageSize = 10;
  let totalPages = 1;
  let canManage = false;
  let rows = [];
  let viewMode = 'table';
  let preferredResponsiveMode = '';
  let lazyImageObserver = null;
  let selectedDetailStaffId = '';
  const urlParams = new URLSearchParams(window.location.search || '');
  let pendingFocusStaffId = String(urlParams.get('focusStaffId') || '').trim();
  let pendingFocusMode = String(urlParams.get('focusMode') || 'edit').trim().toLowerCase();
  let pendingFocusTriedSearch = false;
  let pendingSensitiveStaffId = '';
  let sensitiveHideTimer = null;
  let sensitiveTickTimer = null;
  let currentModalWorkflowStaffId = '';
  let modalWorkflowQualifications = [];
  let modalWorkflowExperiences = [];
  let lookups = { institutions: [], campuses: [], departments: [], designations: [], roles: [], countries: [], states: [] };
  let validationRules = {
    requirePan: false,
    requireAadhaar: false,
    requireDob: false,
    requireGender: false,
    requireEmail: false,
    requireAddress: false,
    requireEmergencyContact: false,
    requireBloodGroup: false,
    requireBankDetails: false,
    requireProfilePhoto: false,
    payCalcMode: 'MANUAL_COMPONENTS',
    daPercent: 0,
    taPercent: 0,
    hraPercent: 0,
    pfDeductionPercent: 0,
    panRegex: '^[A-Z]{5}[0-9]{4}[A-Z]{1}$',
    aadhaarRegex: '^[0-9]{12}$',
    emailRegex: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$'
  };
  let wizardStep = 1;
  let validationBound = false;

  function ensureModalFooterControls() {
    if (!modal) return;
    const card = modal.querySelector('.admin-modal-card');
    if (!card) return;
    if (!modalActions) {
      modalActions = document.createElement('div');
      modalActions.className = 'admin-actions';
      card.appendChild(modalActions);
    }
    const controlDefs = [
      { id: 'staffWizardPrevBtn', label: 'Back' },
      { id: 'staffWizardNextBtn', label: 'Next' },
      { id: 'saveStaffBtn', label: 'Save' },
      { id: 'closeStaffModalBtn', label: 'Close' }
    ];
    controlDefs.forEach((def) => {
      let node = document.getElementById(def.id);
      if (!node) {
        node = document.createElement('button');
        node.id = def.id;
        node.type = 'button';
        node.className = 'pill';
        node.textContent = def.label;
        modalActions.appendChild(node);
      } else if (node.parentElement !== modalActions) {
        modalActions.appendChild(node);
      }
    });
    wizardPrevBtn = document.getElementById('staffWizardPrevBtn');
    wizardNextBtn = document.getElementById('staffWizardNextBtn');
    saveBtn = document.getElementById('saveStaffBtn');
    closeBtn = document.getElementById('closeStaffModalBtn');
  }

  function setStatus(text, isError) {
    statusEl.textContent = String(text || '');
    statusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setModalStatus(text, isError) {
    modalStatusEl.textContent = String(text || '');
    modalStatusEl.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function clearModalErrors() {
    if (window.GGShell.clearFieldErrors && modal) window.GGShell.clearFieldErrors(modal);
  }

  function applyModalApiErrors(out) {
    if (window.GGShell.applyFieldErrors && modal && out && Array.isArray(out.errors)) {
      window.GGShell.applyFieldErrors(modal, out.errors);
    }
  }

  function setSensitiveReasonStatus(text, isError) {
    if (!sensitiveReasonStatus) return;
    sensitiveReasonStatus.textContent = String(text || '');
    sensitiveReasonStatus.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function cleanText(value) {
    return String(value || '').trim();
  }

  function clearFieldError(inputEl) {
    if (!inputEl) return;
    inputEl.classList.remove('input-invalid');
    const labelEl = inputEl.closest('label');
    if (!labelEl) return;
    const msgEl = labelEl.querySelector('.field-error-text');
    if (msgEl) msgEl.remove();
  }

  function setFieldError(inputEl, message) {
    if (!inputEl) return;
    const text = String(message || '').trim();
    if (!text) return;
    inputEl.classList.add('input-invalid');
    const labelEl = inputEl.closest('label');
    if (!labelEl) return;
    let msgEl = labelEl.querySelector('.field-error-text');
    if (!msgEl) {
      msgEl = document.createElement('span');
      msgEl.className = 'field-error-text';
      labelEl.appendChild(msgEl);
    }
    msgEl.textContent = text;
  }

  function clearAllFieldErrors() {
    [
      staffMobileInput, staffFirstNameInput, staffDobInput, staffGenderInput, staffEmailInput, staffPanInput, staffAadhaarInput,
      staffCampusInput, staffAddressLine1Input, staffCityInput, staffEmergencyMobileInput,
      staffBankAccountNameInput, staffBankAccountNumberInput, staffBankAccountNumberConfirmInput, staffBankIfscInput, staffPhotoInput
    ].forEach(clearFieldError);
  }

  function updateStepErrorBadges(counts) {
    stepBtns.forEach((btn, idx) => {
      if (!btn) return;
      const step = idx + 1;
      const count = Number((counts && counts[step]) || 0);
      let badge = btn.querySelector('.wizard-step-error-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'wizard-step-error-badge hidden';
        btn.appendChild(badge);
      }
      if (count > 0) {
        badge.textContent = String(count);
        badge.classList.remove('hidden');
        btn.classList.add('has-errors');
      } else {
        badge.textContent = '';
        badge.classList.add('hidden');
        btn.classList.remove('has-errors');
      }
    });
  }

  function bindValidationClear() {
    if (validationBound) return;
    validationBound = true;
    [
      staffMobileInput, staffFirstNameInput, staffDobInput, staffGenderInput, staffEmailInput, staffPanInput, staffAadhaarInput,
      staffCampusInput, staffAddressLine1Input, staffCityInput, staffEmergencyMobileInput,
      staffBankAccountNameInput, staffBankAccountNumberInput, staffBankAccountNumberConfirmInput, staffBankIfscInput, staffPhotoInput
    ].forEach((input) => {
      if (!input) return;
      const ev = input.tagName === 'SELECT' ? 'change' : 'input';
      input.addEventListener(ev, () => clearFieldError(input));
    });
  }

  const maskedMobile=value=>value?'**** '+String(value).replace(/\D/g,'').slice(-4):'-';
  function escapeHtml(v) {
    return String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function mediaUrl(pathValue) {
    const raw = String(pathValue || '').trim();
    if (!raw) return './assets/brand/logo-mark-64.png';
    if (/^https?:\/\//i.test(raw)) return raw;
    const base = String((window.GG_CONFIG && window.GG_CONFIG.API_ROOT) || '').replace(/\/+$/, '');
    if (!base) return raw;
    return `${base}${raw.startsWith('/') ? '' : '/'}${raw}`;
  }

  function calculateExperienceYears(joiningDate) {
    const text = String(joiningDate || '').trim();
    if (!text) return '';
    const start = new Date(`${text}T00:00:00`);
    if (!Number.isFinite(start.getTime())) return '';
    const now = new Date();
    const years = (now.getTime() - start.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
    return String(Math.max(0, Math.round(years * 10) / 10));
  }

  function updateExperienceFromJoining() {
    const years = calculateExperienceYears(staffJoiningDateInput.value);
    staffExperienceInput.value = years;
  }

  function toMoney(value) {
    const n = Number(value || 0);
    return Number.isFinite(n) ? n : 0;
  }

  function updatePayComputed() {
    const basic = toMoney(staffSalaryBasicInput.value);
    let da = toMoney(staffSalaryDaInput.value);
    let ta = toMoney(staffSalaryTaInput.value);
    let hra = toMoney(staffSalaryHraInput.value);
    if (validationRules.payCalcMode === 'AUTO_FROM_BASIC') {
      da = +(basic * (Number(validationRules.daPercent || 0) / 100)).toFixed(2);
      ta = +(basic * (Number(validationRules.taPercent || 0) / 100)).toFixed(2);
      hra = +(basic * (Number(validationRules.hraPercent || 0) / 100)).toFixed(2);
      staffSalaryDaInput.value = String(da);
      staffSalaryTaInput.value = String(ta);
      staffSalaryHraInput.value = String(hra);
    }
    const other = toMoney(staffSalaryOtherInput.value);
    let pf = toMoney(staffSalaryPfInput.value);
    if (validationRules.payCalcMode === 'AUTO_FROM_BASIC') {
      pf = +((basic + da) * (Number(validationRules.pfDeductionPercent || 0) / 100)).toFixed(2);
      staffSalaryPfInput.value = String(pf);
    }
    const otherDed = toMoney(staffSalaryOtherDeductionInput.value);
    const gross = +(basic + da + ta + hra + other).toFixed(2);
    const net = +(gross - pf - otherDed).toFixed(2);
    staffSalaryGrossInput.value = String(gross);
    staffSalaryNetInput.value = String(net);
  }

  function applyPayInputMode() {
    const auto = validationRules.payCalcMode === 'AUTO_FROM_BASIC';
    [staffSalaryDaInput, staffSalaryTaInput, staffSalaryHraInput, staffSalaryPfInput].forEach((el) => {
      if (!el) return;
      el.readOnly = auto;
      el.classList.toggle('input-readonly', auto);
    });
    updatePayComputed();
  }

  function selectedInstitutionId() {
    return String(institutionSelect.value || '').trim();
  }

  function selectedCampusId() {
    return String(campusFilter.value || '').trim();
  }

  async function ensureCapabilityEnabled(featureCode, institutionId) {
    const q = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      featureCode: String(featureCode || '').trim().toUpperCase()
    });
    const instId = String(institutionId || selectedInstitutionId() || '').trim();
    if (instId) q.set('institutionId', instId);
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/capability-status?' + q.toString()));
    if (!out.ok || !out.isEnabled) {
      const reason = encodeURIComponent(`capability_${String(featureCode || '').toLowerCase()}_disabled`);
      setStatus(out.error || `${featureCode} is disabled for current context`, true);
      setTimeout(() => {
        window.location.href = `./dashboard.html?reason=${reason}`;
      }, 900);
      return false;
    }
    return true;
  }

  function setLabelRequired(inputEl, required) {
    if (!inputEl) return;
    const labelEl = inputEl.closest('label');
    if (!labelEl) return;
    let textNode = null;
    for (const node of Array.from(labelEl.childNodes)) {
      if (node && node.nodeType === Node.TEXT_NODE && String(node.textContent || '').trim()) {
        textNode = node;
        break;
      }
    }
    if (!textNode) {
      textNode = document.createTextNode(' ');
      labelEl.insertBefore(textNode, labelEl.firstChild || null);
    }
    if (!labelEl.dataset.baseLabel) {
      labelEl.dataset.baseLabel = String(textNode.textContent || '').trim();
    }
    const base = String(labelEl.dataset.baseLabel || '').trim();
    textNode.textContent = required ? `${base} *` : `${base}`;
  }

  function applyRequiredMarkers() {
    const mobileRequired = true;
    const firstNameRequired = true;
    const campusRequired = true;
    setLabelRequired(staffMobileInput, mobileRequired);
    setLabelRequired(staffFirstNameInput, firstNameRequired);
    setLabelRequired(staffCampusInput, campusRequired);

    setLabelRequired(staffDobInput, Boolean(validationRules.requireDob));
    setLabelRequired(staffGenderInput, Boolean(validationRules.requireGender));
    setLabelRequired(staffEmailInput, Boolean(validationRules.requireEmail));
    setLabelRequired(staffPanInput, Boolean(validationRules.requirePan));
    setLabelRequired(staffAadhaarInput, Boolean(validationRules.requireAadhaar));

    const addressRequired = Boolean(validationRules.requireAddress);
    setLabelRequired(staffAddressLine1Input, addressRequired);
    setLabelRequired(staffCityInput, addressRequired);

    setLabelRequired(staffEmergencyMobileInput, Boolean(validationRules.requireEmergencyContact));

    const bankRequired = Boolean(validationRules.requireBankDetails);
    setLabelRequired(staffBankAccountNameInput, bankRequired);
    setLabelRequired(staffBankAccountNumberInput, bankRequired);
    setLabelRequired(staffBankAccountNumberConfirmInput, bankRequired);
    setLabelRequired(staffBankIfscInput, bankRequired);
  }

  function updatePager(total) {
    pageMetaEl.textContent = `Page ${page} of ${Math.max(1, totalPages)} • ${total} record(s)`;
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = page >= totalPages;
  }

  function clearSensitiveTimers() {
    if (sensitiveHideTimer) {
      clearTimeout(sensitiveHideTimer);
      sensitiveHideTimer = null;
    }
    if (sensitiveTickTimer) {
      clearInterval(sensitiveTickTimer);
      sensitiveTickTimer = null;
    }
    if (sensitiveTimerEl) sensitiveTimerEl.textContent = '';
  }

  function maskVisibleSensitiveValues() {
    if (!sensitiveBody) return;
    sensitiveBody.querySelectorAll('[data-sensitive-value]').forEach((el) => {
      el.textContent = 'Hidden (timeout)';
      el.removeAttribute('data-sensitive-value');
      el.classList.remove('sensitive-unmasked');
    });
  }

  function startSensitiveAutoHide(seconds) {
    clearSensitiveTimers();
    let left = Math.max(1, Number(seconds || 45));
    if (sensitiveTimerEl) sensitiveTimerEl.textContent = `Sensitive values auto-hide in ${left}s`;
    sensitiveTickTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) return;
      if (sensitiveTimerEl) sensitiveTimerEl.textContent = `Sensitive values auto-hide in ${left}s`;
    }, 1000);
    sensitiveHideTimer = setTimeout(() => {
      clearSensitiveTimers();
      maskVisibleSensitiveValues();
      if (sensitiveTimerEl) sensitiveTimerEl.textContent = 'Sensitive values are hidden. Re-open with reason to view again.';
    }, left * 1000);
  }

  function disconnectLazyObserver() {
    if (lazyImageObserver) {
      lazyImageObserver.disconnect();
      lazyImageObserver = null;
    }
  }

  function enableLazyImages(container) {
    disconnectLazyObserver();
    if (!container) return;
    const images = Array.from(container.querySelectorAll('img[data-src]'));
    if (!images.length) return;
    lazyImageObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const img = entry.target;
        const src = String(img.getAttribute('data-src') || '').trim();
        if (src) window.GGShell.setPhoto(img,src,selectedInstitutionId());
        img.removeAttribute('data-src');
        observer.unobserve(img);
      });
    }, { root: null, rootMargin: '220px 0px', threshold: 0.01 });
    images.forEach((img) => lazyImageObserver.observe(img));
  }

  function setViewMode(nextMode) {
    viewMode = nextMode === 'gallery' ? 'gallery' : 'table';
    if (tableWrapCard) tableWrapCard.classList.toggle('hidden', viewMode !== 'table');
    else if (tableWrap) tableWrap.classList.toggle('hidden', viewMode !== 'table');
    if (galleryWrap) galleryWrap.classList.toggle('hidden', viewMode !== 'gallery');
    if (tableViewBtn) tableViewBtn.classList.toggle('active', viewMode === 'table');
    if (galleryViewBtn) galleryViewBtn.classList.toggle('active', viewMode === 'gallery');
    if (viewMode === 'gallery') enableLazyImages(galleryGrid);
    else disconnectLazyObserver();
  }

  function applyResponsiveViewMode() {
    const isDesktop = window.innerWidth > 1100;
    if (!isDesktop) {
      setViewMode('gallery');
      return;
    }
    const target = preferredResponsiveMode === 'gallery' ? 'gallery' : 'table';
    if (viewMode === target) return;
    setViewMode(target);
  }

  function setWizardStep(nextStep) {
    wizardStep = Math.max(1, Math.min(6, Number(nextStep || 1)));
    stepPanes.forEach((pane, idx) => pane && pane.classList.toggle('hidden', wizardStep !== idx + 1));
    stepBtns.forEach((btn, idx) => {
      if (!btn) return;
      const active = wizardStep === idx + 1;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (wizardPrevBtn) window.GGShell.applyReadOnlyState(wizardPrevBtn, wizardStep === 1, 'Already at first step');
    if (wizardNextBtn) window.GGShell.applyReadOnlyState(wizardNextBtn, wizardStep === 6, 'Already at last step');
    if (saveBtn) saveBtn.classList.remove('hidden');
    if (wizardStep === 6) {
      void loadModalWorkflow(String(staffIdInput.value || '').trim());
    }
  }

  function renderInstitutionOptions() {
    const current = String(institutionSelect.value || '').trim();
    const activeProfile = window.GGShell.getActiveProfile() || {};
    const fallbackId = String(activeProfile.tenantId || '').trim();
    const fallbackName = String(activeProfile.tenantName || 'Institution').trim();
    const options = Array.isArray(lookups.institutions) ? lookups.institutions : [];
    institutionSelect.classList.toggle('hidden',options.length<=1);
    if (!options.length && fallbackId) {
      institutionSelect.innerHTML = `<option value="${escapeHtml(fallbackId)}">${escapeHtml(fallbackName)}</option>`;
      return;
    }
    institutionSelect.innerHTML = options.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
    const keep = options.find((item) => item.id === current);
    if (keep) {
      institutionSelect.value = keep.id;
      return;
    }
    const preferred = options.find((item) => item.id === fallbackId);
    if (preferred) institutionSelect.value = preferred.id;
  }

  function renderCampusOptions() {
    const items = Array.isArray(lookups.campuses) ? lookups.campuses : [];
    const options = items.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
    campusFilter.innerHTML = `<option value="">All Campuses</option>${options}`;
    staffCampusInput.innerHTML = `<option value="">Select Campus</option>${options}`;
    campusFilter.classList.toggle('hidden',items.length===1);
    staffCampusInput.closest('label').classList.toggle('hidden',items.length===1);
    if(items.length===1) campusFilter.value = staffCampusInput.value = items[0].id;
  }

  function renderMasterOptions() {
    const departments = Array.isArray(lookups.departments) ? lookups.departments : [];
    const designations = Array.isArray(lookups.designations) ? lookups.designations : [];
    const roles = Array.isArray(lookups.roles) ? lookups.roles : [];
    staffDepartmentInput.innerHTML = `<option value="">Select Department</option>${departments.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('')}`;
    staffDesignationInput.innerHTML = `<option value="">Select Designation</option>${designations.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('')}`;
    staffRoleInput.innerHTML = `<option value="">Auto by staff type</option>${roles.map((item) => `<option value="${escapeHtml(item.roleCode)}">${escapeHtml(item.roleName)}</option>`).join('')}`;
  }

  function renderCountryOptions() {
    const countries = Array.isArray(lookups.countries) ? lookups.countries : [];
    if (!countries.length) {
      staffCountryInput.innerHTML = '<option value="">No countries</option>';
      return;
    }
    staffCountryInput.innerHTML = countries
      .map((item) => `<option value="${escapeHtml(item.code)}">${escapeHtml(item.name)}</option>`)
      .join('');
    if (countries.some((item) => String(item.code || '').toUpperCase() === 'IN')) {
      staffCountryInput.value = 'IN';
    }
  }

  function renderStateOptions(countryCode, selectedState) {
    const cc = String(countryCode || staffCountryInput.value || '').trim().toUpperCase();
    const all = Array.isArray(lookups.states) ? lookups.states : [];
    const states = all.filter((item) => String(item.countryCode || '').toUpperCase() === cc);
    staffStateInput.innerHTML = `<option value="">Select State</option>${states.map((item) => `<option value="${escapeHtml(item.name)}">${escapeHtml(item.name)}</option>`).join('')}`;
    const target = String(selectedState || '').trim();
    if (!target) return;
    const byName = states.find((item) => String(item.name || '').toLowerCase() === target.toLowerCase());
    const byCode = states.find((item) => String(item.code || '').toLowerCase() === target.toLowerCase());
    if (byName) staffStateInput.value = String(byName.name || '');
    else if (byCode) staffStateInput.value = String(byCode.name || '');
  }

  async function loadLookups() {
    const q = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    const selected = selectedInstitutionId();
    if (selected) q.set('institutionId', selected);
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/lookups?' + q.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load staff lookups');
    canManage = Boolean(out.canManage);
    showImport(canManage);
    lookups = {
      institutions: Array.isArray(out.institutions) ? out.institutions : [],
      campuses: Array.isArray(out.campuses) ? out.campuses : [],
      departments: Array.isArray(out.departments) ? out.departments : [],
      designations: Array.isArray(out.designations) ? out.designations : [],
      roles: Array.isArray(out.roles) ? out.roles : [],
      countries: Array.isArray(out.countries) ? out.countries : [],
      states: Array.isArray(out.states) ? out.states : []
    };
    renderInstitutionOptions();
    renderCampusOptions();
    renderMasterOptions();
    renderCountryOptions();
    renderStateOptions(staffCountryInput.value);
    window.GGShell.applyReadOnlyState(addBtn, !canManage, readOnlyReason);
  }

  async function loadValidationRules() {
    const institutionId = selectedInstitutionId();
    if (!institutionId) return;
    const q = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId
    });
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/validation-rules?' + q.toString()));
    if (!out.ok) return;
    const rules = out.rules || {};
    validationRules = {
      requirePan: Boolean(rules.requirePan),
      requireAadhaar: Boolean(rules.requireAadhaar),
      requireDob: Boolean(rules.requireDob),
      requireGender: Boolean(rules.requireGender),
      requireEmail: Boolean(rules.requireEmail),
      requireAddress: Boolean(rules.requireAddress),
      requireEmergencyContact: Boolean(rules.requireEmergencyContact),
      requireBloodGroup: Boolean(rules.requireBloodGroup),
      requireBankDetails: Boolean(rules.requireBankDetails),
      requireProfilePhoto: Boolean(rules.requireProfilePhoto),
      payCalcMode: String(rules.payCalcMode || 'MANUAL_COMPONENTS') === 'AUTO_FROM_BASIC' ? 'AUTO_FROM_BASIC' : 'MANUAL_COMPONENTS',
      daPercent: Number(rules.daPercent || 0),
      taPercent: Number(rules.taPercent || 0),
      hraPercent: Number(rules.hraPercent || 0),
      pfDeductionPercent: Number(rules.pfDeductionPercent || 0),
      panRegex: String(rules.panRegex || '^[A-Z]{5}[0-9]{4}[A-Z]{1}$'),
      aadhaarRegex: String(rules.aadhaarRegex || '^[0-9]{12}$'),
      emailRegex: String(rules.emailRegex || '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$')
    };
    applyRequiredMarkers();
    applyPayInputMode();
  }

  async function uploadStaffPhotoData(dataBase64, fileName, mimeType) {
    const institutionId = selectedInstitutionId();
    if (!institutionId) return setModalStatus('Select institution before uploading photo.', true);
    setModalStatus('Uploading photo...');
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/staff/photo/upload'), {
      token: window.GGShell.getSessionToken(),
      institutionId,
      staffId: String(staffIdInput.value || '').trim() || undefined,
      fileName: String(fileName || 'staff-photo.jpg'),
      mimeType: String(mimeType || 'image/jpeg'),
      dataBase64
    });
    if (!out.ok) return setModalStatus(out.error || 'Failed to upload photo', true);
    staffPhotoUrlInput.value = String(out.photoUrl || out.photoPath || '');
    if (staffPhotoPreview) window.GGShell.setPhoto(staffPhotoPreview,mediaUrl(staffPhotoUrlInput.value),selectedInstitutionId());
    setModalStatus('Photo uploaded.');
  }

  async function uploadStaffPhotoNow() {
    if (window.GGPhotoCapture && typeof window.GGPhotoCapture.open === 'function') {
      return window.GGPhotoCapture.open({
        title: 'Staff Photo',
        mode: 'camera',
        onDone: async (result) => {
          await uploadStaffPhotoData(result.dataUrl, result.fileName, result.mimeType);
        }
      });
    }
    const file = staffPhotoInput && staffPhotoInput.files && staffPhotoInput.files[0] ? staffPhotoInput.files[0] : null;
    if (!file) return setModalStatus('Select a photo file first.', true);
    const dataBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read photo file.'));
      reader.readAsDataURL(file);
    });
    return uploadStaffPhotoData(String(dataBase64 || ''), String(file.name || 'staff-photo.jpg'), String(file.type || 'image/jpeg'));
  }

  async function lookupIfscNow() {
    const ifsc = String(staffBankIfscInput.value || '').trim().toUpperCase();
    if (!ifsc) return;
    setModalStatus('Looking up IFSC...');
    const q = new URLSearchParams({ token: window.GGShell.getSessionToken(), ifsc });
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/ifsc/details?' + q.toString()));
    if (!out.ok) return setModalStatus(out.error || 'IFSC lookup failed', true);
    const details = out.details || {};
    if (details.bankName) staffBankNameInput.value = String(details.bankName);
    if (details.branch) staffBankBranchInput.value = String(details.branch);
    if (!staffCityInput.value && details.city) staffCityInput.value = String(details.city);
    if (!staffStateInput.value && details.state) staffStateInput.value = String(details.state);
    setModalStatus('Bank details fetched from IFSC.');
  }

  function openDetailModal(staffId) {
    const row = rows.find((item) => String(item.id) === String(staffId));
    if (!row || !detailModal || !detailBody) return;
    selectedDetailStaffId = String(row.id || '');
    const hours=document.getElementById('staffHours');
    hours.hidden=row.staffType!=='TEACHING'||!window.GGShell.canOpen('manage_timetable');
    hours.onclick=()=>window.GGTeacherHours(selectedInstitutionId(),row.campusId,row.id);
    const workload=document.getElementById('staffWorkload');
    workload.hidden=hours.hidden||!row.isActive||!row.campusId;
    workload.href='./manage_timetable.html?'+new URLSearchParams({
      institutionId:selectedInstitutionId(),campusId:row.campusId,teacherId:row.id
    });
    detailBody.innerHTML =
      '<div class="staff-detail-head">' +
        `<img class="staff-detail-avatar" ${window.GGShell.fileAttributes(mediaUrl(row.profilePhotoUrl),selectedInstitutionId(),true)} alt="${escapeHtml(row.fullName || 'Staff')}" />` +
        '<div class="staff-detail-title">' +
          `<h4>${escapeHtml(row.fullName || '-')}</h4>` +
          `<p>${escapeHtml(row.designationName || 'Designation not set')} • ${escapeHtml(row.departmentName || 'Department not set')}</p>` +
        '</div>' +
      '</div>' +
      '<div class="staff-detail-grid">' +
        `<div><span>Staff Code</span><strong>${escapeHtml(row.staffCode || '-')}</strong></div>` +
        `<div><span>Mobile</span><strong>${maskedMobile(row.mobileNumber)}</strong></div>` +
        `<div><span>Campus</span><strong>${escapeHtml(row.campusName || '-')}</strong></div>` +
        `<div><span>Type</span><strong>${escapeHtml(row.staffType || '-')}</strong></div>` +
        `<div><span>Role</span><strong>${escapeHtml(row.roleName || row.roleCode || '-')}</strong></div>` +
      '</div>';
    detailModal.classList.remove('hidden');
    if (detailEditBtn) window.GGShell.applyReadOnlyState(detailEditBtn, !canManage, readOnlyReason);
  }

  function closeDetailModal() {
    selectedDetailStaffId = '';
    detailModal && detailModal.classList.add('hidden');
  }

  function setModalWorkflowStatus(text, isError) {
    const el = document.getElementById('staffModalWorkflowStatus');
    if (!el) return;
    el.textContent = String(text || '');
    el.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function clearModalWorkflowQualificationForm() {
    ['staffModalWorkflowQualificationId', 'staffModalWorkflowQualificationName', 'staffModalWorkflowDegreeName', 'staffModalWorkflowInstituteName', 'staffModalWorkflowCompletionYear', 'staffModalWorkflowScore']
      .forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
    const highest = document.getElementById('staffModalWorkflowIsHighest');
    if (highest) highest.value = 'false';
  }

  function clearModalWorkflowExperienceForm() {
    ['staffModalWorkflowExperienceId', 'staffModalWorkflowEmployerName', 'staffModalWorkflowRoleName', 'staffModalWorkflowStartDate', 'staffModalWorkflowEndDate', 'staffModalWorkflowNotes']
      .forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
  }

  async function loadModalWorkflow(staffId) {
    const wrap = document.getElementById('staffModalWorkflowWrap');
    const hint = document.getElementById('staffModalWorkflowHint');
    if (!wrap) return;
    if (!staffId) {
      wrap.classList.remove('hidden');
      currentModalWorkflowStaffId = '';
      if (hint) hint.textContent = 'Save basic staff details first, then this tab will allow qualification/experience/leave updates.';
      const qualList = document.getElementById('staffModalWorkflowQualList');
      const expList = document.getElementById('staffModalWorkflowExpList');
      const leaveList = document.getElementById('staffModalWorkflowLeaveList');
      if (qualList) qualList.innerHTML = '<p class="msg">No data yet. Save staff first.</p>';
      if (expList) expList.innerHTML = '<p class="msg">No data yet. Save staff first.</p>';
      if (leaveList) leaveList.innerHTML = '<p class="msg">No data yet. Save staff first.</p>';
      return;
    }
    wrap.classList.remove('hidden');
    if (hint) hint.textContent = '';
    const institutionId = selectedInstitutionId();
    const q = new URLSearchParams({ token: window.GGShell.getSessionToken(), institutionId, staffId });
    setModalWorkflowStatus('Loading workflow...');
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/staff/workflow?' + q.toString()));
    if (!out.ok) return setModalWorkflowStatus(out.error || 'Unable to load workflow', true);
    currentModalWorkflowStaffId = String(staffId || '');
    modalWorkflowQualifications = Array.isArray(out.qualifications) ? out.qualifications : [];
    modalWorkflowExperiences = Array.isArray(out.experiences) ? out.experiences : [];
    const qualList = document.getElementById('staffModalWorkflowQualList');
    const expList = document.getElementById('staffModalWorkflowExpList');
    const leaveList = document.getElementById('staffModalWorkflowLeaveList');
    if (qualList) qualList.innerHTML = renderWorkflowListHtml(modalWorkflowQualifications, 'qualification');
    if (expList) expList.innerHTML = renderWorkflowListHtml(modalWorkflowExperiences, 'experience');
    if (leaveList) leaveList.innerHTML = renderLeaveListHtml(out.leaveBalances || []);
    clearModalWorkflowQualificationForm();
    clearModalWorkflowExperienceForm();

    const att = out.attendance || {};
    const attendanceMode = document.getElementById('staffModalWorkflowAttendanceMode');
    const shiftStart = document.getElementById('staffModalWorkflowShiftStart');
    const shiftEnd = document.getElementById('staffModalWorkflowShiftEnd');
    const weeklyOff = document.getElementById('staffModalWorkflowWeeklyOff');
    const lateRules = document.getElementById('staffModalWorkflowLateRules');
    const overtime = document.getElementById('staffModalWorkflowOvertimeAllowed');
    if (attendanceMode) attendanceMode.value = String(att.attendanceMode || '');
    if (shiftStart) shiftStart.value = String(att.shiftStartTime || '');
    if (shiftEnd) shiftEnd.value = String(att.shiftEndTime || '');
    if (weeklyOff) weeklyOff.value = String(att.weeklyOffPattern || '');
    if (lateRules) lateRules.value = String(att.lateMarkRules || '');
    if (overtime) overtime.value = att.overtimeAllowed ? 'true' : 'false';

    const qSaveBtn = document.getElementById('staffModalWorkflowSaveQualificationBtn');
    const eSaveBtn = document.getElementById('staffModalWorkflowSaveExperienceBtn');
    const aSaveBtn = document.getElementById('staffModalWorkflowSaveAttendanceBtn');
    const lSaveBtn = document.getElementById('staffModalWorkflowSaveLeaveBtn');
    [qSaveBtn, eSaveBtn, aSaveBtn, lSaveBtn].forEach((btn) => window.GGShell.applyReadOnlyState(btn, !canManage, readOnlyReason));

    if (qualList) {
      qualList.querySelectorAll('button[data-action="edit-qualification"]').forEach((btn) => {
        window.GGShell.applyReadOnlyState(btn, !canManage, readOnlyReason);
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-index') || -1);
          const row = modalWorkflowQualifications[idx];
          if (!row) return;
          const idEl = document.getElementById('staffModalWorkflowQualificationId');
          if (idEl) idEl.value = String(row.id || '');
          const qEl = document.getElementById('staffModalWorkflowQualificationName');
          const dEl = document.getElementById('staffModalWorkflowDegreeName');
          const iEl = document.getElementById('staffModalWorkflowInstituteName');
          const yEl = document.getElementById('staffModalWorkflowCompletionYear');
          const sEl = document.getElementById('staffModalWorkflowScore');
          const hEl = document.getElementById('staffModalWorkflowIsHighest');
          if (qEl) qEl.value = String(row.qualificationName || '');
          if (dEl) dEl.value = String(row.degreeName || '');
          if (iEl) iEl.value = String(row.institutionName || '');
          if (yEl) yEl.value = row.completionYear === null || row.completionYear === undefined ? '' : String(row.completionYear);
          if (sEl) sEl.value = String(row.percentageOrCgpa || '');
          if (hEl) hEl.value = row.isHighest ? 'true' : 'false';
        });
      });
      qualList.querySelectorAll('button[data-action="deactivate-qualification"]').forEach((btn) => {
        window.GGShell.applyReadOnlyState(btn, !canManage, readOnlyReason);
        btn.addEventListener('click', async () => {
          const id = String(btn.getAttribute('data-id') || '').trim();
          const res = await window.GGShell.patchJson(window.GGShell.api('/hr-staff/staff/workflow/qualification/deactivate'), {
            token: window.GGShell.getSessionToken(), institutionId, staffId, id
          });
          if (!res.ok) return setModalWorkflowStatus(res.error || 'Failed to deactivate qualification', true);
          await loadModalWorkflow(staffId);
        });
      });
    }

    if (expList) {
      expList.querySelectorAll('button[data-action="edit-experience"]').forEach((btn) => {
        window.GGShell.applyReadOnlyState(btn, !canManage, readOnlyReason);
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-index') || -1);
          const row = modalWorkflowExperiences[idx];
          if (!row) return;
          const idEl = document.getElementById('staffModalWorkflowExperienceId');
          if (idEl) idEl.value = String(row.id || '');
          const eEl = document.getElementById('staffModalWorkflowEmployerName');
          const rEl = document.getElementById('staffModalWorkflowRoleName');
          const sEl = document.getElementById('staffModalWorkflowStartDate');
          const edEl = document.getElementById('staffModalWorkflowEndDate');
          const nEl = document.getElementById('staffModalWorkflowNotes');
          if (eEl) eEl.value = String(row.employerName || '');
          if (rEl) rEl.value = String(row.roleName || '');
          if (sEl) sEl.value = String(row.startDate || '');
          if (edEl) edEl.value = String(row.endDate || '');
          if (nEl) nEl.value = String(row.notes || '');
        });
      });
      expList.querySelectorAll('button[data-action="deactivate-experience"]').forEach((btn) => {
        window.GGShell.applyReadOnlyState(btn, !canManage, readOnlyReason);
        btn.addEventListener('click', async () => {
          const id = String(btn.getAttribute('data-id') || '').trim();
          const res = await window.GGShell.patchJson(window.GGShell.api('/hr-staff/staff/workflow/experience/deactivate'), {
            token: window.GGShell.getSessionToken(), institutionId, staffId, id
          });
          if (!res.ok) return setModalWorkflowStatus(res.error || 'Failed to deactivate experience', true);
          await loadModalWorkflow(staffId);
        });
      });
    }

    if (qSaveBtn && !qSaveBtn.dataset.bound) {
      qSaveBtn.dataset.bound = '1';
      qSaveBtn.addEventListener('click', async () => {
        const outQ = await window.GGShell.postJson(window.GGShell.api('/hr-staff/staff/workflow/qualification/upsert'), {
          token: window.GGShell.getSessionToken(),
          institutionId,
          staffId: currentModalWorkflowStaffId,
          id: cleanText((document.getElementById('staffModalWorkflowQualificationId') || {}).value) || undefined,
          qualificationName: cleanText((document.getElementById('staffModalWorkflowQualificationName') || {}).value),
          degreeName: cleanText((document.getElementById('staffModalWorkflowDegreeName') || {}).value),
          institutionName: cleanText((document.getElementById('staffModalWorkflowInstituteName') || {}).value),
          completionYear: cleanText((document.getElementById('staffModalWorkflowCompletionYear') || {}).value) || undefined,
          percentageOrCgpa: cleanText((document.getElementById('staffModalWorkflowScore') || {}).value),
          isHighest: cleanText((document.getElementById('staffModalWorkflowIsHighest') || {}).value) === 'true'
        });
        if (!outQ.ok) return setModalWorkflowStatus(outQ.error || 'Failed to save qualification', true);
        await loadModalWorkflow(currentModalWorkflowStaffId);
      });
    }
    if (eSaveBtn && !eSaveBtn.dataset.bound) {
      eSaveBtn.dataset.bound = '1';
      eSaveBtn.addEventListener('click', async () => {
        const employerName = cleanText((document.getElementById('staffModalWorkflowEmployerName') || {}).value);
        if (!employerName) return setModalWorkflowStatus('Employer name is required', true);
        const outE = await window.GGShell.postJson(window.GGShell.api('/hr-staff/staff/workflow/experience/upsert'), {
          token: window.GGShell.getSessionToken(),
          institutionId,
          staffId: currentModalWorkflowStaffId,
          id: cleanText((document.getElementById('staffModalWorkflowExperienceId') || {}).value) || undefined,
          employerName,
          roleName: cleanText((document.getElementById('staffModalWorkflowRoleName') || {}).value),
          startDate: cleanText((document.getElementById('staffModalWorkflowStartDate') || {}).value) || undefined,
          endDate: cleanText((document.getElementById('staffModalWorkflowEndDate') || {}).value) || undefined,
          notes: cleanText((document.getElementById('staffModalWorkflowNotes') || {}).value)
        });
        if (!outE.ok) return setModalWorkflowStatus(outE.error || 'Failed to save experience', true);
        await loadModalWorkflow(currentModalWorkflowStaffId);
      });
    }
    if (aSaveBtn && !aSaveBtn.dataset.bound) {
      aSaveBtn.dataset.bound = '1';
      aSaveBtn.addEventListener('click', async () => {
        const outA = await window.GGShell.postJson(window.GGShell.api('/hr-staff/staff/workflow/attendance/upsert'), {
          token: window.GGShell.getSessionToken(),
          institutionId,
          staffId: currentModalWorkflowStaffId,
          attendanceMode: cleanText((document.getElementById('staffModalWorkflowAttendanceMode') || {}).value) || undefined,
          shiftStartTime: cleanText((document.getElementById('staffModalWorkflowShiftStart') || {}).value) || undefined,
          shiftEndTime: cleanText((document.getElementById('staffModalWorkflowShiftEnd') || {}).value) || undefined,
          weeklyOffPattern: cleanText((document.getElementById('staffModalWorkflowWeeklyOff') || {}).value),
          lateMarkRules: cleanText((document.getElementById('staffModalWorkflowLateRules') || {}).value),
          overtimeAllowed: cleanText((document.getElementById('staffModalWorkflowOvertimeAllowed') || {}).value) === 'true'
        });
        if (!outA.ok) return setModalWorkflowStatus(outA.error || 'Failed to save attendance settings', true);
        await loadModalWorkflow(currentModalWorkflowStaffId);
      });
    }
    if (lSaveBtn && !lSaveBtn.dataset.bound) {
      lSaveBtn.dataset.bound = '1';
      lSaveBtn.addEventListener('click', async () => {
        const leaveType = cleanText((document.getElementById('staffModalWorkflowLeaveType') || {}).value).toUpperCase();
        if (!leaveType) return setModalWorkflowStatus('Leave type is required', true);
        const outL = await window.GGShell.postJson(window.GGShell.api('/hr-staff/staff/workflow/leave/upsert'), {
          token: window.GGShell.getSessionToken(),
          institutionId,
          staffId: currentModalWorkflowStaffId,
          leaveType,
          balanceDays: Number(cleanText((document.getElementById('staffModalWorkflowBalanceDays') || {}).value) || 0),
          carryForwardDays: Number(cleanText((document.getElementById('staffModalWorkflowCarryDays') || {}).value) || 0),
          asOfDate: cleanText((document.getElementById('staffModalWorkflowAsOfDate') || {}).value) || undefined
        });
        if (!outL.ok) return setModalWorkflowStatus(outL.error || 'Failed to save leave balance', true);
        await loadModalWorkflow(currentModalWorkflowStaffId);
      });
    }
    setModalWorkflowStatus('Workflow loaded.');
  }

  function renderWorkflowListHtml(items, kind) {
    if (!Array.isArray(items) || !items.length) return '<p class="msg">No records yet.</p>';
    return `<div class="table-wrap"><table class="entity-table"><thead><tr>${
      kind === 'qualification'
        ? '<th>Qualification</th><th>Degree</th><th>Institute</th><th>Year</th><th>Score</th>'
        : '<th>Employer</th><th>Role</th><th>Start</th><th>End</th><th>Notes</th>'
    }<th>Status</th><th>Lock</th><th>Action</th></tr></thead><tbody>` + items.map((row, idx) => (
      `<tr>${
        kind === 'qualification'
          ? `<td>${escapeHtml(row.qualificationName || '-')}</td><td>${escapeHtml(row.degreeName || '-')}</td><td>${escapeHtml(row.institutionName || '-')}</td><td>${escapeHtml(row.completionYear || '-')}</td><td>${escapeHtml(row.percentageOrCgpa || '-')}</td>`
          : `<td>${escapeHtml(row.employerName || '-')}</td><td>${escapeHtml(row.roleName || '-')}</td><td>${escapeHtml(row.startDate || '-')}</td><td>${escapeHtml(row.endDate || '-')}</td><td>${escapeHtml(row.notes || '-')}</td>`
      }<td>${escapeHtml(row.approvalStatus || 'APPROVED')}</td><td>${row.lockedByAdmin ? 'Locked' : 'Open'}</td><td class="staff-workflow-actions"><button type="button" class="pill" data-action="edit-${kind}" data-index="${idx}">Edit</button><button type="button" class="pill" data-action="deactivate-${kind}" data-id="${escapeHtml(row.id)}">Deactivate</button></td></tr>`
    )).join('') + '</tbody></table></div>';
  }

  function renderLeaveListHtml(items) {
    if (!Array.isArray(items) || !items.length) return '<p class="msg">No leave balances yet.</p>';
    return '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Type</th><th>Balance</th><th>Carry</th><th>As Of</th></tr></thead><tbody>' +
      items.map((row) => `<tr><td>${escapeHtml(row.leaveType || '-')}</td><td>${escapeHtml(row.balanceDays || 0)}</td><td>${escapeHtml(row.carryForwardDays || 0)}</td><td>${escapeHtml(row.asOfDate || '-')}</td></tr>`).join('') +
      '</tbody></table></div>';
  }

  function bindGalleryMotion(container) {
    if (!container) return;
    const cards = Array.from(container.querySelectorAll('.staff-card'));
    const supportsPointer = typeof window !== 'undefined' && 'PointerEvent' in window;
    cards.forEach((card) => {
      let raf = null;
      const apply = (x, y) => {
        const rect = card.getBoundingClientRect();
        const px = (x - rect.left) / Math.max(rect.width, 1);
        const py = (y - rect.top) / Math.max(rect.height, 1);
        const mx = Math.max(0, Math.min(1, px));
        const my = Math.max(0, Math.min(1, py));
        card.style.setProperty('--mx', String(mx));
        card.style.setProperty('--my', String(my));
      };
      const onMove = (event) => {
        if (raf) cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          apply(event.clientX, event.clientY);
          raf = null;
        });
      };
      const onEnter = (event) => {
        card.classList.add('is-hover');
        apply(event.clientX, event.clientY);
      };
      const onLeave = () => {
        card.classList.remove('is-hover');
        card.style.removeProperty('--mx');
        card.style.removeProperty('--my');
      };
      if (supportsPointer) {
        card.addEventListener('pointermove', onMove);
        card.addEventListener('pointerenter', onEnter);
        card.addEventListener('pointerleave', onLeave);
      } else {
        card.addEventListener('mousemove', onMove);
        card.addEventListener('mouseenter', onEnter);
        card.addEventListener('mouseleave', onLeave);
      }
    });
  }

  function renderGallery() {
    if (!galleryGrid) return;
    if (!Array.isArray(rows) || !rows.length) {
      galleryGrid.innerHTML = '<p class="msg">No staff found.</p>';
      return;
    }
    galleryGrid.innerHTML = rows.map((row, idx) => (
      `<article class="staff-card" data-staff-id="${escapeHtml(row.id)}" style="animation-delay:${Math.min(idx * 42, 420)}ms">` +
        '<div class="staff-card-head">' +
          `<img class="staff-card-avatar" src="./assets/brand/logo-mark-64.png" data-src="${escapeHtml(mediaUrl(row.profilePhotoUrl || ''))}" alt="${escapeHtml(row.fullName || 'Staff')}" loading="lazy" />` +
          '<div class="staff-card-title">' +
            `<h4>${escapeHtml(row.fullName || '-')}</h4>` +
            `<p>${escapeHtml(row.designationName || 'Designation not set')}</p>` +
          '</div>' +
          `<span class="pill ${row.isActive ? 'staff-card-active' : 'staff-card-inactive'}">${row.isActive ? 'Active' : 'Inactive'}</span>` +
        '</div>' +
        '<div class="staff-card-meta">' +
          `<span>${escapeHtml(row.campusName || 'No campus')}</span>` +
          `<span>${escapeHtml(row.departmentName || 'No department')}</span>` +
        '</div>' +
        '<div class="staff-card-foot">' +
          `<button type="button" class="pill" data-action="view" data-id="${escapeHtml(row.id)}">View Details</button>` +
          `<button type="button" class="pill" data-action="edit" data-id="${escapeHtml(row.id)}">Edit</button>` +
          `<button type="button" class="pill" data-action="sensitive" data-id="${escapeHtml(row.id)}">Sensitive</button>` +
        '</div>' +
      '</article>'
    )).join('');
    galleryGrid.querySelectorAll('button[data-action="view"]').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        openDetailModal(String(btn.getAttribute('data-id') || '').trim());
      });
    });
    galleryGrid.querySelectorAll('button[data-action="edit"]').forEach((btn) => {
      window.GGShell.applyReadOnlyState(btn, !canManage, readOnlyReason);
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
        openEdit(String(btn.getAttribute('data-id') || '').trim());
      });
    });
    galleryGrid.querySelectorAll('button[data-action="sensitive"]').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        openSensitiveReason(String(btn.getAttribute('data-id') || '').trim());
      });
    });
    galleryGrid.querySelectorAll('.staff-card').forEach((card) => {
      card.addEventListener('click', () => {
        openDetailModal(String(card.getAttribute('data-staff-id') || '').trim());
      });
    });
    enableLazyImages(galleryGrid);
    bindGalleryMotion(galleryGrid);
  }

  function renderTable() {
    if (!Array.isArray(rows) || !rows.length) {
      tableBody.innerHTML = '<tr><td colspan="10">No staff found.</td></tr>';
      return;
    }
    tableBody.innerHTML = rows.map((row) => {
      const activeLabel = row.isActive ? 'Deactivate' : 'Activate';
      const isArchived = String(activeFilter.value || '') === 'archived';
      const actionButtons = isArchived
        ? `<button type="button" class="pill" data-action="restore" data-id="${escapeHtml(row.id)}">Restore</button>`
        : `<button type="button" class="pill" data-action="edit" data-id="${escapeHtml(row.id)}">Edit</button><button type="button" class="pill" data-action="status" data-id="${escapeHtml(row.id)}">${activeLabel}</button><button type="button" class="pill" data-action="archive" data-id="${escapeHtml(row.id)}">Archive</button><button type="button" class="pill" data-action="sensitive" data-id="${escapeHtml(row.id)}">Sensitive</button>`;
      return (
        '<tr>' +
        `<td>${escapeHtml(row.staffCode)}</td>` +
        `<td>${escapeHtml(row.fullName)}</td>` +
        `<td>${maskedMobile(row.mobileNumber)}</td>` +
        `<td>${escapeHtml(row.staffType)}</td>` +
        `<td>${escapeHtml(row.campusName || '-')}</td>` +
        `<td>${escapeHtml(row.departmentName || '-')}</td>` +
        `<td>${escapeHtml(row.designationName || '-')}</td>` +
        `<td>${row.isActive ? 'Active' : 'Inactive'}</td>` +
        `<td><button type="button" class="pill" data-action="view" data-id="${escapeHtml(row.id)}">View Details</button> ${actionButtons}</td>` +
        '</tr>'
      );
    }).join('');
    tableBody.querySelectorAll('button[data-action="view"]').forEach(btn=>btn.onclick=()=>openDetailModal(btn.dataset.id));
    tableBody.querySelectorAll('button[data-action="edit"]').forEach((btn) => btn.addEventListener('click', () => openEdit(String(btn.getAttribute('data-id') || '').trim())));
    tableBody.querySelectorAll('button[data-action="status"]').forEach((btn) => {
      window.GGShell.applyReadOnlyState(btn, !canManage, readOnlyReason);
      btn.addEventListener('click', async () => {
        if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
        const id = String(btn.getAttribute('data-id') || '').trim();
        const row = rows.find((x) => x.id === id);
        if (!row) return;
        await updateStatus(id, !row.isActive);
      });
    });
    tableBody.querySelectorAll('button[data-action="archive"]').forEach((btn) => {
      window.GGShell.applyReadOnlyState(btn, !canManage, readOnlyReason);
      btn.addEventListener('click', async () => {
        if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
        const id = String(btn.getAttribute('data-id') || '').trim();
        await archiveStaff(id);
      });
    });
    tableBody.querySelectorAll('button[data-action="restore"]').forEach((btn) => {
      window.GGShell.applyReadOnlyState(btn, !canManage, readOnlyReason);
      btn.addEventListener('click', async () => {
        if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
        const id = String(btn.getAttribute('data-id') || '').trim();
        await restoreStaff(id);
      });
    });
    tableBody.querySelectorAll('button[data-action="sensitive"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        openSensitiveReason(String(btn.getAttribute('data-id') || '').trim());
      });
    });
  }

  async function loadRows() {
    const institutionId = selectedInstitutionId();
    if (!institutionId) {
      setStatus('Select institution to continue.', true);
      tableBody.innerHTML = '<tr><td colspan="10">Select institution.</td></tr>';
      if (galleryGrid) galleryGrid.innerHTML = '<p class="msg">Select institution.</p>';
      return;
    }
    const q = new URLSearchParams({ token: window.GGShell.getSessionToken(), institutionId, page: String(page), pageSize: String(pageSize) });
    const search = String(searchInput.value || '').trim();
    const campusId = selectedCampusId();
    const staffType = String(typeFilter.value || '').trim();
    const active = String(activeFilter.value || '').trim();
    if (search) q.set('search', search);
    if (campusId) q.set('campusId', campusId);
    if (staffType) q.set('staffType', staffType);
    if (active === 'archived') q.set('archived', 'true');
    else if (active) q.set('isActive', active);
    setStatus('Loading staff...');
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/staff?' + q.toString()));
    if (!out.ok) {
      setStatus(out.error || 'Unable to load staff', true);
      tableBody.innerHTML = '<tr><td colspan="10">Failed to load.</td></tr>';
      if (galleryGrid) galleryGrid.innerHTML = '<p class="msg">Failed to load.</p>';
      return;
    }
    rows = Array.isArray(out.rows) ? out.rows : [];
    totalPages = Number(out.totalPages || 1);
    renderTable();
    renderGallery();
    updatePager(Number(out.total || rows.length));
    setStatus('Loaded.');
    if (pendingFocusStaffId) {
      const found = rows.some((x) => String(x.id) === pendingFocusStaffId);
      if (found) {
        const targetId = pendingFocusStaffId;
        pendingFocusStaffId = '';
        if (pendingFocusMode === 'sensitive') {
          openSensitiveReason(targetId);
        } else {
          openEdit(targetId);
        }
      } else if (!pendingFocusTriedSearch) {
        pendingFocusTriedSearch = true;
        searchInput.value = pendingFocusStaffId;
        page = 1;
        await loadRows();
      } else {
        pendingFocusStaffId = '';
        setStatus('Linked staff was not found in current institution.', true);
      }
    }
  }

  function clearModal() {
    [
      staffIdInput, staffCodeInput, staffMobileInput, staffFirstNameInput, staffMiddleNameInput, staffLastNameInput,
      staffDobInput, staffEmailInput, staffPanInput, staffAadhaarInput, staffPfInput, staffEsiInput, staffCampusInput,
      staffEmploymentTypeInput, staffDepartmentInput, staffDesignationInput, staffRoleInput, staffJoiningDateInput,
      staffExperienceInput, staffAddressLine1Input, staffAddressLine2Input, staffCityInput, staffStateInput,
      staffPostalCodeInput, staffEmergencyNameInput, staffEmergencyMobileInput, staffBankAccountNameInput,
      staffBankAccountNumberInput, staffBankIfscInput, staffBankNameInput, staffBankBranchInput, staffSalaryBasicInput,
      staffSalaryDaInput, staffSalaryTaInput, staffSalaryHraInput, staffSalaryOtherInput, staffSalaryPfInput,
      staffSalaryOtherDeductionInput, staffSalaryGrossInput, staffSalaryNetInput, staffPhotoUrlInput, staffBankAccountNumberConfirmInput
    ].forEach((el) => { if (el) el.value = ''; });
    staffGenderInput.value = '';
    staffCampusInput.value = campusFilter.value;
    staffTypeInput.value = 'TEACHING';
    if (staffPhotoInput) staffPhotoInput.value = '';
    if (staffPhotoPreview) staffPhotoPreview.src = './assets/brand/logo-mark-64.png';
    if (staffCountryInput && staffCountryInput.options.length) {
      staffCountryInput.value = Array.from(staffCountryInput.options).some((opt) => opt.value === 'IN') ? 'IN' : String(staffCountryInput.options[0].value || '');
    }
    renderStateOptions(staffCountryInput.value);
    staffActiveInput.value = 'true';
    clearModalErrors();
    setModalStatus('', false);
    setModalWorkflowStatus('', false);
    currentModalWorkflowStaffId = '';
    const workflowWrap = document.getElementById('staffModalWorkflowWrap');
    const workflowHint = document.getElementById('staffModalWorkflowHint');
    if (workflowWrap) workflowWrap.classList.add('hidden');
    if (workflowHint) workflowHint.textContent = 'Save staff first to configure workflow details.';
    setWizardStep(1);
    updatePayComputed();
  }

  function openCreate() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
    closeDetailModal();
    ensureModalFooterControls();
    clearModal();
    modalTitle.textContent = 'Add Staff';
    modal.classList.remove('hidden');
  }

  function openEdit(id) {
    const row = rows.find((item) => String(item.id) === String(id));
    if (!row) return;
    closeDetailModal();
    ensureModalFooterControls();
    clearModal();
    modalTitle.textContent = 'Edit Staff';
    staffIdInput.value = row.id || '';
    staffCodeInput.value = row.staffCode || '';
    staffMobileInput.value = row.mobileNumber || '';
    staffFirstNameInput.value = row.firstName || '';
    staffMiddleNameInput.value = row.middleName || '';
    staffLastNameInput.value = row.lastName || '';
    staffDobInput.value = row.dateOfBirth || '';
    staffGenderInput.value = row.gender || '';
    staffEmailInput.value = row.email || '';
    staffPanInput.value = row.panNumber || '';
    staffAadhaarInput.value = row.aadhaarNumber || '';
    staffPfInput.value = row.pfNumber || '';
    staffEsiInput.value = row.esiNumber || '';
    staffTypeInput.value = row.staffType || 'TEACHING';
    staffCampusInput.value = row.campusId || '';
    staffEmploymentTypeInput.value = row.employmentType === 'PERMANENT' ? 'FULL_TIME' : row.employmentType || '';
    staffDepartmentInput.value = row.departmentId || '';
    staffDesignationInput.value = row.designationId || '';
    staffRoleInput.value = row.roleCode || '';
    staffJoiningDateInput.value = row.joiningDate || '';
    staffExperienceInput.value = row.experienceYears === null || row.experienceYears === undefined ? '' : String(row.experienceYears);
    if (staffJoiningDateInput.value) updateExperienceFromJoining();
    staffAddressLine1Input.value = row.addressLine1 || '';
    staffAddressLine2Input.value = row.addressLine2 || '';
    staffCityInput.value = row.city || '';
    const editCountryRaw = String(row.country || '').trim();
    const matchedCountry = (Array.isArray(lookups.countries) ? lookups.countries : []).find((item) => {
      const code = String(item.code || '').trim();
      const name = String(item.name || '').trim();
      return editCountryRaw && (editCountryRaw.toUpperCase() === code.toUpperCase() || editCountryRaw.toLowerCase() === name.toLowerCase());
    });
    if (matchedCountry) staffCountryInput.value = String(matchedCountry.code || '');
    renderStateOptions(staffCountryInput.value, row.state || '');
    staffPostalCodeInput.value = row.postalCode || '';
    staffEmergencyNameInput.value = row.emergencyContactName || '';
    staffEmergencyMobileInput.value = row.emergencyContactMobile || '';
    staffBankAccountNameInput.value = row.bankAccountName || '';
    staffBankAccountNumberInput.value = row.bankAccountNumber || '';
    staffBankAccountNumberConfirmInput.value = row.bankAccountNumber || '';
    staffBankIfscInput.value = row.bankIfsc || '';
    staffBankNameInput.value = row.bankName || '';
    staffBankBranchInput.value = row.bankBranch || '';
    staffSalaryBasicInput.value = String(row.salaryBasic || 0);
    staffSalaryDaInput.value = String(row.salaryDa || 0);
    staffSalaryTaInput.value = String(row.salaryTa || 0);
    staffSalaryHraInput.value = String(row.salaryHra || 0);
    staffSalaryOtherInput.value = String(row.salaryOtherAllowance || 0);
    staffSalaryPfInput.value = String(row.salaryDeductionPf || 0);
    staffSalaryOtherDeductionInput.value = String(row.salaryDeductionOther || 0);
    staffPhotoUrlInput.value = row.profilePhotoUrl || '';
    if (staffPhotoPreview) window.GGShell.setPhoto(staffPhotoPreview,mediaUrl(row.profilePhotoUrl),selectedInstitutionId());
    updatePayComputed();
    staffActiveInput.value = row.isActive ? 'true' : 'false';
    modal.classList.remove('hidden');
    loadModalWorkflow(String(row.id || ''));
  }

  function closeModal() {
    clearModalErrors();
    modal.classList.add('hidden');
  }

  function validateStep1() {
    const counts = {};
    let firstInput = null;
    let firstMessage = '';
    const add = (input, message) => {
      if (!firstInput) {
        firstInput = input;
        firstMessage = message;
      }
      counts[1] = Number(counts[1] || 0) + 1;
      setFieldError(input, message);
    };
    const mobile = String(staffMobileInput.value || '').trim();
    const firstName = String(staffFirstNameInput.value || '').trim();
    const dob = String(staffDobInput.value || '').trim();
    const gender = String(staffGenderInput.value || '').trim();
    const email = String(staffEmailInput.value || '').trim();
    const pan = String(staffPanInput.value || '').trim().toUpperCase();
    const aadhaar = String(staffAadhaarInput.value || '').trim();
    if (!/^\d{10}$/.test(mobile) && !(staffIdInput.value && /^\*{6}\d{4}$/.test(mobile))) add(staffMobileInput, 'Enter valid 10-digit mobile number.');
    if (!firstName) add(staffFirstNameInput, 'First name is required.');
    if (validationRules.requireDob && !dob) add(staffDobInput, 'Date of birth is mandatory as per HR settings.');
    if (validationRules.requireGender && !gender) add(staffGenderInput, 'Gender is mandatory as per HR settings.');
    if (validationRules.requireEmail && !email) add(staffEmailInput, 'Email is mandatory as per HR settings.');
    if (validationRules.requirePan && !pan) add(staffPanInput, 'PAN is mandatory as per HR settings.');
    if (validationRules.requireAadhaar && !aadhaar) add(staffAadhaarInput, 'Aadhaar is mandatory as per HR settings.');
    if (validationRules.requireProfilePhoto && !String(staffPhotoUrlInput.value || '').trim()) {
      add(staffPhotoInput, 'Profile photo is mandatory as per HR settings.');
    }
    if (email) {
      try {
        if (!(new RegExp(validationRules.emailRegex)).test(email)) add(staffEmailInput, 'Email format is invalid as per HR settings.');
      } catch (_err) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) add(staffEmailInput, 'Email format is invalid.');
      }
    }
    if (pan) {
      try {
        if (!(new RegExp(validationRules.panRegex)).test(pan)) add(staffPanInput, 'PAN format is invalid as per HR settings.');
      } catch (_err) {
        if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan)) add(staffPanInput, 'PAN format is invalid.');
      }
    }
    if (aadhaar) {
      try {
        if (!(new RegExp(validationRules.aadhaarRegex)).test(aadhaar)) add(staffAadhaarInput, 'Aadhaar format is invalid as per HR settings.');
      } catch (_err) {
        if (!/^[0-9]{12}$/.test(aadhaar)) add(staffAadhaarInput, 'Aadhaar format is invalid.');
      }
    }
    return { ok: !firstInput, firstInput, firstMessage, counts, step: 1 };
  }

  function validateStep2() {
    const counts = {};
    let firstInput = null;
    let firstMessage = '';
    const add = (input, message) => {
      if (!firstInput) {
        firstInput = input;
        firstMessage = message;
      }
      counts[2] = Number(counts[2] || 0) + 1;
      setFieldError(input, message);
    };
    const campusId = String(staffCampusInput.value || '').trim();
    if (!campusId) add(staffCampusInput, 'Campus is required.');
    return { ok: !firstInput, firstInput, firstMessage, counts, step: 2 };
  }

  function validateStep3() {
    const counts = {};
    let firstInput = null;
    let firstMessage = '';
    const add = (input, message) => {
      if (!firstInput) {
        firstInput = input;
        firstMessage = message;
      }
      counts[3] = Number(counts[3] || 0) + 1;
      setFieldError(input, message);
    };
    const addressLine1 = String(staffAddressLine1Input.value || '').trim();
    const city = String(staffCityInput.value || '').trim();
    const emergencyMobile = String(staffEmergencyMobileInput.value || '').trim();
    if (validationRules.requireAddress && !(addressLine1 && city)) {
      if (!addressLine1) add(staffAddressLine1Input, 'Address line 1 is mandatory as per HR settings.');
      if (!city) add(staffCityInput, 'City is mandatory as per HR settings.');
    }
    if (validationRules.requireEmergencyContact && !/^\d{10}$/.test(emergencyMobile)) {
      add(staffEmergencyMobileInput, 'Emergency contact mobile (10-digit) is mandatory as per HR settings.');
    }
    if (emergencyMobile && !/^\d{10}$/.test(emergencyMobile)) {
      add(staffEmergencyMobileInput, 'Emergency contact mobile must be 10 digits.');
    }
    return { ok: !firstInput, firstInput, firstMessage, counts, step: 3 };
  }

  function validateStep4() {
    const counts = {};
    let firstInput = null;
    let firstMessage = '';
    const add = (input, message) => {
      if (!firstInput) {
        firstInput = input;
        firstMessage = message;
      }
      counts[4] = Number(counts[4] || 0) + 1;
      setFieldError(input, message);
    };
    const name = String(staffBankAccountNameInput.value || '').trim();
    const number = String(staffBankAccountNumberInput.value || '').trim();
    const confirm = String(staffBankAccountNumberConfirmInput.value || '').trim();
    const ifsc = String(staffBankIfscInput.value || '').trim().toUpperCase();
    const bankRequired = Boolean(validationRules.requireBankDetails);
    if (bankRequired && !name) add(staffBankAccountNameInput, 'Bank account name is mandatory as per HR settings.');
    if (bankRequired && !number) add(staffBankAccountNumberInput, 'Bank account number is mandatory as per HR settings.');
    if ((bankRequired || number) && !confirm) add(staffBankAccountNumberConfirmInput, 'Please confirm account number.');
    if (number && confirm && number !== confirm) add(staffBankAccountNumberConfirmInput, 'Account number and confirmation do not match.');
    if (bankRequired && !ifsc) add(staffBankIfscInput, 'IFSC is mandatory as per HR settings.');
    if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) add(staffBankIfscInput, 'Bank IFSC format is invalid.');
    return { ok: !firstInput, firstInput, firstMessage, counts, step: 4 };
  }

  function mergeCounts(target, source) {
    Object.keys(source || {}).forEach((key) => {
      target[key] = Number(target[key] || 0) + Number(source[key] || 0);
    });
  }

  function validateStep(stepNumber) {
    const step = Number(stepNumber || wizardStep);
    if (step === 1) return validateStep1();
    if (step === 2) return validateStep2();
    if (step === 3) return validateStep3();
    if (step === 4) return validateStep4();
    return { ok: true, firstInput: null, firstMessage: '', counts: {}, step };
  }

  function validateStepWithUi(stepNumber) {
    clearAllFieldErrors();
    const result = validateStep(stepNumber);
    updateStepErrorBadges(result.counts || {});
    if (!result.ok && result.firstInput) {
      result.firstInput.focus();
      result.firstInput.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    return result;
  }

  function validateAllWithUi() {
    clearAllFieldErrors();
    const counts = {};
    let first = null;
    for (let step = 1; step <= 4; step += 1) {
      const res = validateStep(step);
      mergeCounts(counts, res.counts || {});
      if (!first && !res.ok) first = res;
    }
    updateStepErrorBadges(counts);
    if (first && first.firstInput) {
      first.firstInput.focus();
      first.firstInput.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return first;
    }
    return { ok: true, firstInput: null, firstMessage: '', counts, step: 5 };
  }

  async function saveStaff() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setModalStatus(msg, true), readOnlyReason)) return;
    clearModalErrors();
    const validation = validateAllWithUi();
    if (!validation.ok) {
      setWizardStep(validation.step || 1);
      return setModalStatus(validation.firstMessage || 'Please correct highlighted fields.', true);
    }
    const institutionId = selectedInstitutionId();
    if (!institutionId) return setModalStatus('Select institution to continue.', true);
    updateExperienceFromJoining();
    updatePayComputed();

    const payload = {
      token: window.GGShell.getSessionToken(),
      institutionId,
      staffId: String(staffIdInput.value || '').trim() || undefined,
      staffCode: String(staffCodeInput.value || '').trim() || undefined,
      mobileNumber: String(staffMobileInput.value || '').trim(),
      firstName: String(staffFirstNameInput.value || '').trim(),
      middleName: String(staffMiddleNameInput.value || '').trim() || undefined,
      lastName: String(staffLastNameInput.value || '').trim() || undefined,
      dateOfBirth: String(staffDobInput.value || '').trim() || undefined,
      gender: String(staffGenderInput.value || '').trim() || undefined,
      email: String(staffEmailInput.value || '').trim() || undefined,
      panNumber: String(staffPanInput.value || '').trim() || undefined,
      aadhaarNumber: String(staffAadhaarInput.value || '').trim() || undefined,
      pfNumber: String(staffPfInput.value || '').trim() || undefined,
      esiNumber: String(staffEsiInput.value || '').trim() || undefined,
      campusId: String(staffCampusInput.value || '').trim() || undefined,
      staffType: String(staffTypeInput.value || '').trim() || 'TEACHING',
      employmentType: String(staffEmploymentTypeInput.value || '').trim() || undefined,
      departmentId: String(staffDepartmentInput.value || '').trim() || undefined,
      designationId: String(staffDesignationInput.value || '').trim() || undefined,
      roleCode: String(staffRoleInput.value || '').trim() || undefined,
      joiningDate: String(staffJoiningDateInput.value || '').trim() || undefined,
      experienceYears: Number(staffExperienceInput.value || 0),
      addressLine1: String(staffAddressLine1Input.value || '').trim() || undefined,
      addressLine2: String(staffAddressLine2Input.value || '').trim() || undefined,
      city: String(staffCityInput.value || '').trim() || undefined,
      state: String(staffStateInput.value || '').trim() || undefined,
      postalCode: String(staffPostalCodeInput.value || '').trim() || undefined,
      country: String(staffCountryInput.value || '').trim() || undefined,
      emergencyContactName: String(staffEmergencyNameInput.value || '').trim() || undefined,
      emergencyContactMobile: String(staffEmergencyMobileInput.value || '').trim() || undefined,
      bankAccountName: String(staffBankAccountNameInput.value || '').trim() || undefined,
      bankAccountNumber: String(staffBankAccountNumberInput.value || '').trim() || undefined,
      bankIfsc: String(staffBankIfscInput.value || '').trim() || undefined,
      bankName: String(staffBankNameInput.value || '').trim() || undefined,
      bankBranch: String(staffBankBranchInput.value || '').trim() || undefined,
      profilePhotoUrl: String(staffPhotoUrlInput.value || '').trim() || undefined,
      salaryBasic: Number(staffSalaryBasicInput.value || 0),
      salaryDa: Number(staffSalaryDaInput.value || 0),
      salaryTa: Number(staffSalaryTaInput.value || 0),
      salaryHra: Number(staffSalaryHraInput.value || 0),
      salaryOtherAllowance: Number(staffSalaryOtherInput.value || 0),
      salaryDeductionPf: Number(staffSalaryPfInput.value || 0),
      salaryDeductionOther: Number(staffSalaryOtherDeductionInput.value || 0),
      isActive: String(staffActiveInput.value || 'true') === 'true'
    };
    const wasCreate = !payload.staffId;

    setModalStatus('Saving staff...');
    const out = await window.GGShell.postJson(window.GGShell.api('/hr-staff/staff/upsert'), payload);
    if (!out.ok) {
      applyModalApiErrors(out);
      return setModalStatus(out.error || 'Failed to save staff', true);
    }
    await loadRows();
    if (wasCreate && out.id) {
      staffIdInput.value = String(out.id || '');
      if(payload.staffType==='TEACHING'&&window.GGShell.canOpen('manage_timetable')){
        closeModal();
        window.GGTeacherHours(payload.institutionId,payload.campusId,out.id);
        return;
      }
    }
    if (wizardStep === 6) {
      setModalStatus('Saved. You can continue workflow updates in this tab.');
      await loadModalWorkflow(String(staffIdInput.value || '').trim());
      return;
    }
    setModalStatus('Saved successfully.');
    closeModal();
  }

  async function updateStatus(staffId, isActive) {
    const out = await window.GGShell.patchJson(window.GGShell.api('/hr-staff/staff/status'), {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      staffId,
      isActive
    });
    if (!out.ok) return setStatus(out.error || 'Failed to update status', true);
    await loadRows();
    setStatus('Status updated.');
  }

  async function archiveStaff(staffId) {
    const out = await window.GGShell.patchJson(window.GGShell.api('/hr-staff/staff/archive'), {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      staffId
    });
    if (!out.ok) return setStatus(out.error || 'Failed to archive staff', true);
    await loadRows();
    setStatus('Staff archived.');
  }

  async function restoreStaff(staffId) {
    const out = await window.GGShell.patchJson(window.GGShell.api('/hr-staff/staff/restore'), {
      token: window.GGShell.getSessionToken(),
      institutionId: selectedInstitutionId(),
      staffId
    });
    if (!out.ok) return setStatus(out.error || 'Failed to restore staff', true);
    await loadRows();
    setStatus('Staff restored.');
  }

  function openSensitiveReason(staffId) {
    pendingSensitiveStaffId = cleanText(staffId);
    setSensitiveReasonStatus('', false);
    if (sensitiveReasonTextInput) sensitiveReasonTextInput.value = '';
    if (sensitiveReasonModal) sensitiveReasonModal.classList.remove('hidden');
  }

  async function viewSensitive(staffId, reasonText) {
    const institutionId = selectedInstitutionId();
    const cleanStaffId = cleanText(staffId);
    if (!institutionId || !cleanStaffId) return;
    if (reasonText.length < 8) {
      setStatus('Reason must be at least 8 characters.', true);
      return;
    }
    const query = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId,
      staffId: cleanStaffId,
      reason: reasonText
    });
    setStatus('Loading sensitive data...');
    const out = await window.GGShell.getJson(window.GGShell.api('/hr-staff/staff/sensitive?' + query.toString()));
    if (!out.ok) return setStatus(out.error || 'Unable to load sensitive data', true);
    if (sensitiveBody) {
      const staff = out.staff || {};
      sensitiveBody.innerHTML =
        '<section class="dash-card">' +
          '<div class="dash-card-head"><h3>Staff</h3></div>' +
          '<div class="table-wrap"><table class="entity-table"><tbody>' +
            `<tr><th>Staff</th><td>${escapeHtml(staff.fullName || '-')}</td></tr>` +
            `<tr><th>Aadhaar (Masked)</th><td>${escapeHtml(staff.aadhaarMasked || '-')}</td></tr>` +
            `<tr><th>Aadhaar</th><td class="sensitive-unmasked" data-sensitive-value="1">${escapeHtml(staff.aadhaarNumber || '-')}</td></tr>` +
            `<tr><th>PAN (Masked)</th><td>${escapeHtml(staff.panMasked || '-')}</td></tr>` +
            `<tr><th>PAN</th><td class="sensitive-unmasked" data-sensitive-value="1">${escapeHtml(staff.panNumber || '-')}</td></tr>` +
            `<tr><th>Bank A/C (Masked)</th><td>${escapeHtml(staff.bankAccountMasked || '-')}</td></tr>` +
            `<tr><th>Bank A/C</th><td class="sensitive-unmasked" data-sensitive-value="1">${escapeHtml(staff.bankAccountNumber || '-')}</td></tr>` +
          '</tbody></table></div>' +
        '</section>';
    }
    if (sensitiveModal) sensitiveModal.classList.remove('hidden');
    startSensitiveAutoHide(45);
    setStatus('Sensitive data viewed and audited.');
  }

  stepBtns.forEach((btn, idx) => btn && btn.addEventListener('click', () => setWizardStep(idx + 1)));
  modal?.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const btn = target.closest('button');
    if (!btn) return;
    if (btn.id === 'staffWizardPrevBtn') {
      setWizardStep(wizardStep - 1);
      return;
    }
    if (btn.id === 'staffWizardNextBtn') {
      const validation = validateStepWithUi(wizardStep);
      if (!validation.ok) return setModalStatus(validation.firstMessage || 'Please correct highlighted fields.', true);
      setModalStatus('', false);
      setWizardStep(wizardStep + 1);
      return;
    }
    if (btn.id === 'saveStaffBtn') {
      void saveStaff();
      return;
    }
    if (btn.id === 'closeStaffModalBtn') {
      closeModal();
    }
  });

  loadBtn.addEventListener('click', async () => { page = 1; await loadRows(); });
  prevBtn.addEventListener('click', async () => { if (page > 1) { page -= 1; await loadRows(); } });
  nextBtn.addEventListener('click', async () => { if (page < totalPages) { page += 1; await loadRows(); } });
  institutionSelect.addEventListener('change', async () => {
    try {
      const ok = await ensureCapabilityEnabled('STAFF_MANAGEMENT', selectedInstitutionId());
      if (!ok) return;
      await loadLookups();
      await loadValidationRules();
      page = 1;
      await loadRows();
    } catch (err) {
      setStatus(String(err && err.message ? err.message : err), true);
    }
  });
  searchInput.addEventListener('keydown', async (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    page = 1;
    await loadRows();
  });
  pageSizeSelect.addEventListener('change', async () => {
    pageSize = Number(pageSizeSelect.value || 10);
    page = 1;
    await loadRows();
  });
  addBtn.addEventListener('click', openCreate);
  if (tableViewBtn) tableViewBtn.addEventListener('click', () => {
    preferredResponsiveMode = 'table';
    applyResponsiveViewMode();
  });
  if (galleryViewBtn) galleryViewBtn.addEventListener('click', () => {
    preferredResponsiveMode = 'gallery';
    applyResponsiveViewMode();
  });
  if (detailCloseBtn) detailCloseBtn.addEventListener('click', closeDetailModal);
  if (detailEditBtn) {
    detailEditBtn.addEventListener('click', () => {
      if (!selectedDetailStaffId) return;
      if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), readOnlyReason)) return;
      closeDetailModal();
      openEdit(selectedDetailStaffId);
    });
  }
  if (detailSensitiveBtn) {
    detailSensitiveBtn.addEventListener('click', () => {
      if (!selectedDetailStaffId) return;
      openSensitiveReason(selectedDetailStaffId);
    });
  }
  if (detailModal) {
    detailModal.addEventListener('click', (event) => {
      if (event.target === detailModal) closeDetailModal();
    });
  }
  if (closeSensitiveBtn) {
    closeSensitiveBtn.addEventListener('click', () => {
      clearSensitiveTimers();
      if (sensitiveModal) sensitiveModal.classList.add('hidden');
    });
  }
  if (sensitiveModal) {
    sensitiveModal.addEventListener('click', (event) => {
      if (event.target === sensitiveModal) {
        clearSensitiveTimers();
        sensitiveModal.classList.add('hidden');
      }
    });
  }
  if (sensitiveReasonCancelBtn) {
    sensitiveReasonCancelBtn.addEventListener('click', () => {
      pendingSensitiveStaffId = '';
      setSensitiveReasonStatus('', false);
      if (sensitiveReasonTextInput) sensitiveReasonTextInput.value = '';
      if (sensitiveReasonModal) sensitiveReasonModal.classList.add('hidden');
    });
  }
  if (sensitiveReasonSubmitBtn) {
    sensitiveReasonSubmitBtn.addEventListener('click', async () => {
      const reasonType = cleanText(sensitiveReasonTypeInput ? sensitiveReasonTypeInput.value : 'HR_VERIFICATION');
      const reasonDetails = cleanText(sensitiveReasonTextInput ? sensitiveReasonTextInput.value : '');
      if (reasonDetails.length < 8) {
        setSensitiveReasonStatus('Reason details must be at least 8 characters.', true);
        return;
      }
      const reasonText = `${reasonType}: ${reasonDetails}`;
      setSensitiveReasonStatus('', false);
      if (sensitiveReasonModal) sensitiveReasonModal.classList.add('hidden');
      const targetStaffId = pendingSensitiveStaffId;
      pendingSensitiveStaffId = '';
      await viewSensitive(targetStaffId, reasonText);
      if (sensitiveReasonTextInput) sensitiveReasonTextInput.value = '';
    });
  }
  if (sensitiveReasonModal) {
    sensitiveReasonModal.addEventListener('click', (event) => {
      if (event.target === sensitiveReasonModal) {
        pendingSensitiveStaffId = '';
        setSensitiveReasonStatus('', false);
        if (sensitiveReasonTextInput) sensitiveReasonTextInput.value = '';
        sensitiveReasonModal.classList.add('hidden');
      }
    });
  }
  staffCountryInput.addEventListener('change', () => renderStateOptions(staffCountryInput.value));
  staffJoiningDateInput.addEventListener('change', updateExperienceFromJoining);
  [staffSalaryBasicInput, staffSalaryDaInput, staffSalaryTaInput, staffSalaryHraInput, staffSalaryOtherInput, staffSalaryPfInput, staffSalaryOtherDeductionInput].forEach((el) => {
    if (!el) return;
    el.addEventListener('input', updatePayComputed);
  });
  staffPhotoUploadBtn.addEventListener('click', uploadStaffPhotoNow);
  if (staffPhotoInput) {
    staffPhotoInput.addEventListener('change', () => {
      const file = staffPhotoInput.files && staffPhotoInput.files[0] ? staffPhotoInput.files[0] : null;
      if (!file || !staffPhotoPreview) return;
      const reader = new FileReader();
      reader.onload = () => { staffPhotoPreview.src = String(reader.result || ''); };
      reader.readAsDataURL(file);
    });
  }
  staffIfscLookupBtn.addEventListener('click', lookupIfscNow);
  staffBankIfscInput.addEventListener('blur', lookupIfscNow);
  window.addEventListener('resize', applyResponsiveViewMode);

  (async function boot() {
    await window.GGShell.boot();
    ensureModalFooterControls();
    applyResponsiveViewMode();
    bindValidationClear();
    pageSize = Number(pageSizeSelect.value || 10);
    applyRequiredMarkers();
    applyPayInputMode();
    try {
      const activeProfile = window.GGShell.getActiveProfile() || {};
      const activeInstitutionId = String(activeProfile.tenantId || '').trim();
      const ok = await ensureCapabilityEnabled('STAFF_MANAGEMENT', activeInstitutionId);
      if (!ok) return;
      await loadLookups();
      const deepInstitutionId = cleanText(urlParams.get('institutionId'));
      const currentInstitutionId = cleanText(institutionSelect.value);
      if (deepInstitutionId && Array.isArray(lookups.institutions) && lookups.institutions.some((x) => String(x.id || '') === deepInstitutionId)) {
        institutionSelect.value = deepInstitutionId;
        if (deepInstitutionId !== currentInstitutionId) {
          await loadLookups();
        }
      }
      const selectedOk = await ensureCapabilityEnabled('STAFF_MANAGEMENT', selectedInstitutionId());
      if (!selectedOk) return;
      if((urlParams.has('setupSite')||urlParams.has('hoursFor'))&&[...campusFilter.options].some(o=>o.value===urlParams.get('campusId')))
        campusFilter.value=urlParams.get('campusId');
      await loadValidationRules();
      await loadRows();
      if(urlParams.get('hoursFor')&&deepInstitutionId===selectedInstitutionId()&&
          urlParams.get('campusId')&&window.GGShell.canOpen('manage_timetable')){
        await window.GGTeacherHours(deepInstitutionId,urlParams.get('campusId'),urlParams.get('hoursFor'));
      }
    } catch (err) {
      setStatus(String(err && err.message ? err.message : err || 'Failed to load page'), true);
    }
  })();
})();

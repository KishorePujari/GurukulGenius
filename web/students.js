(function () {
  'use strict';

  window.GGShell.mountPage({
    title: 'Students',
    activeNav: 'students',
    includeContextPanel: false,
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Student Directory',
        addBtnId: 'openStudentCreateBtn',
        addBtnLabel: 'Add Student',
        filtersHtml:
          '<select id="studentInstitutionSelect"></select>' +
          '<select id="studentCampusFilter" aria-label="Campus"></select>' +
          '<select id="studentAcademicYearFilter" aria-label="Academic year"></select>' +
          '<input id="studentSearchInput" placeholder="Search ID/name/mobile/admission" />' +
          '<select id="studentActiveFilter" aria-label="Active status"><option value="">All Status</option><option value="true">Active</option><option value="false">Inactive</option><option value="archived">Archived</option></select>' +
          '<select id="studentPageSizeInput" aria-label="Records per page"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select>' +
          '<button id="loadStudentsBtn" type="button" class="pill">Load</button>' +
          '<button id="studentPrevBtn" type="button" class="pill">Prev</button>' +
          '<button id="studentNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'studentsPageMeta',
        tableHeadHtml: '<tr><th>Unique ID</th><th>Admission No</th><th>Name</th><th>Campus</th><th>Academic Year</th><th>Course</th><th>Section</th><th>Mobile</th><th>Aadhaar</th><th>Status</th><th>Actions</th></tr>',
        tableBodyId: 'studentsTableBody',
        statusId: 'studentsStatus'
      }) +
      '<div class="staff-view-switch responsive-view-switch">' +
        '<button id="studentsTableViewBtn" type="button" class="pill active">Table View</button>' +
        '<button id="studentsCardViewBtn" type="button" class="pill">Card View</button>' +
      '</div>' +
      '<article id="studentsCardWrap" class="dash-card hidden">' +
        '<div id="studentsCardList" class="responsive-card-grid"></div>' +
      '</article>' +
      window.GGShell.templates.adminModal({
        id: 'studentModal',
        titleId: 'studentModalTitle',
        title: 'Add Student',
        bodyHtml:
          '<input id="studentIdInput" type="hidden" />' +
          '<div class="staff-modal-content">' +
            '<div class="wizard-steps wizard-steps-tabs">' +
              '<button id="studentStep1Btn" type="button" class="pill wizard-step-btn wizard-step-tab active">Identity</button>' +
              '<button id="studentStep2Btn" type="button" class="pill wizard-step-btn wizard-step-tab">Gov IDs</button>' +
              '<button id="studentStep3Btn" type="button" class="pill wizard-step-btn wizard-step-tab">Social</button>' +
              '<button id="studentStep4Btn" type="button" class="pill wizard-step-btn wizard-step-tab">Contact</button>' +
              '<button id="studentStep5Btn" type="button" class="pill wizard-step-btn wizard-step-tab">Parent</button>' +
              '<button id="studentStep6Btn" type="button" class="pill wizard-step-btn wizard-step-tab">Academic</button>' +
              '<button id="studentStep7Btn" type="button" class="pill wizard-step-btn wizard-step-tab">Transport & Health</button>' +
              '<button id="studentStep8Btn" type="button" class="pill wizard-step-btn wizard-step-tab">School fields & Consent</button>' +
            '</div>' +
            '<section id="studentStep1Pane" class="form-section staff-wizard-step">' +
              '<div class="form-section-title">Identity</div>' +
              '<div class="admin-form-grid">' +
                '<label>Student Unique ID<input id="stuUniqueIdInput" placeholder="Auto if empty" /></label>' +
                '<label>Admission Number<input id="stuAdmissionNoInput" /></label>' +
                '<label>First Name<input id="stuFirstNameInput" /></label>' +
                '<label>Middle Name<input id="stuMiddleNameInput" /></label>' +
                '<label>Last Name<input id="stuLastNameInput" /></label>' +
                '<label>Full Name<input id="stuFullNameInput" readonly class="input-readonly" /></label>' +
                '<label>Gender<select id="stuGenderInput"><option value="">Select</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option><option value="PREFER_NOT_TO_SAY">Prefer Not To Say</option></select></label>' +
                '<label>Date of Birth<input id="stuDobInput" type="date" /></label>' +
                '<label>Blood Group<input id="stuBloodGroupInput" /></label>' +
                '<label>Photo URL<input id="stuPhotoUrlInput" /></label>' +
                '<label>Student Mobile<input id="stuMobileInput" inputmode="numeric" maxlength="10" /></label>' +
                '<label>Student Email<input id="stuEmailInput" type="email" /></label>' +
                '<label>WhatsApp Number<input id="stuWhatsappInput" inputmode="numeric" maxlength="10" /></label>' +
                '<label>Active<select id="stuActiveInput"><option value="true">true</option><option value="false">false</option></select></label>' +
              '</div>' +
            '</section>' +
            '<section id="studentStep2Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Government IDs (Sensitive)</div>' +
              '<div class="admin-form-grid">' +
                '<label>Aadhaar Number<input id="stuAadhaarInput" inputmode="numeric" maxlength="12" /></label>' +
                '<label>Aadhaar Name<input id="stuAadhaarNameInput" /></label>' +
                '<label>Aadhaar Verified<select id="stuAadhaarVerifiedInput"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>' +
                '<label>Aadhaar Linked Mobile<input id="stuAadhaarMobileInput" inputmode="numeric" maxlength="10" /></label>' +
                '<label>PAN<input id="stuPanInput" /></label>' +
                '<label>Passport Number<input id="stuPassportInput" /></label>' +
                '<label>Voter ID<input id="stuVoterInput" /></label>' +
              '</div>' +
            '</section>' +
            '<section id="studentStep3Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Category / Social</div>' +
              '<div class="admin-form-grid">' +
                '<label>Nationality<input id="stuNationalityInput" /></label>' +
                '<label>Religion<input id="stuReligionInput" /></label>' +
                '<label>Caste<input id="stuCasteInput" /></label>' +
                '<label>Category<select id="stuCategoryInput"><option value="">Select</option><option value="GENERAL">General</option><option value="OBC">OBC</option><option value="SC">SC</option><option value="ST">ST</option><option value="EWS">EWS</option></select></label>' +
                '<label>Sub-caste<input id="stuSubCasteInput" /></label>' +
                '<label>Minority Status<select id="stuMinorityInput"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>' +
                '<label>EWS<select id="stuEwsInput"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>' +
                '<label>Disability Status<select id="stuDisabilityInput"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>' +
                '<label>Disability Type<input id="stuDisabilityTypeInput" /></label>' +
                '<label>RTE Beneficiary<select id="stuRteInput"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>' +
                '<label>Income Certificate No<input id="stuIncomeCertInput" /></label>' +
                '<label>Caste Certificate No<input id="stuCasteCertInput" /></label>' +
              '</div>' +
            '</section>' +
            '<section id="studentStep4Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Contact</div>' +
              '<div class="admin-form-grid">' +
                '<label>Current Address Line 1<input id="stuCurAddr1Input" /></label>' +
                '<label>Current Address Line 2<input id="stuCurAddr2Input" /></label>' +
                '<label>Current City<input id="stuCurCityInput" /></label>' +
                '<label>Current District<input id="stuCurDistrictInput" /></label>' +
                '<label>Current State<input id="stuCurStateInput" /></label>' +
                '<label>Current Pincode<input id="stuCurPincodeInput" /></label>' +
                '<label>Current Country<input id="stuCurCountryInput" /></label>' +
                '<label>Permanent Address Line 1<input id="stuPerAddr1Input" /></label>' +
                '<label>Permanent Address Line 2<input id="stuPerAddr2Input" /></label>' +
                '<label>Permanent City<input id="stuPerCityInput" /></label>' +
                '<label>Permanent District<input id="stuPerDistrictInput" /></label>' +
                '<label>Permanent State<input id="stuPerStateInput" /></label>' +
                '<label>Permanent Pincode<input id="stuPerPincodeInput" /></label>' +
                '<label>Permanent Country<input id="stuPerCountryInput" /></label>' +
              '</div>' +
            '</section>' +
            '<section id="studentStep5Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Parent Details</div>' +
              '<p class="context-meta">Verify the mobile number before saving. Matching parent accounts can see this child. Leave a saved mobile blank to keep it. Use Parent access after saving to invite new parents.</p>' +
              '<div class="admin-form-grid">' +
                '<label>Father First Name<input id="stuFatherFirstInput" /></label>' +
                '<label>Father Last Name<input id="stuFatherLastInput" /></label>' +
                '<label>Father Mobile<input id="stuFatherMobileInput" inputmode="numeric" maxlength="10" /></label>' +
                '<label>Father Email<input id="stuFatherEmailInput" type="email" /></label>' +
                '<label>Father Occupation<input id="stuFatherOccInput" /></label>' +
                '<label>Father Employer<input id="stuFatherEmployerInput" /></label>' +
                '<label>Father Qualification<input id="stuFatherQualInput" /></label>' +
                '<label>Father Annual Income<input id="stuFatherIncomeInput" type="number" step="0.01" min="0" /></label>' +
                '<label>Father Aadhaar<input id="stuFatherAadhaarInput" inputmode="numeric" maxlength="12" /></label>' +
                '<label>Father PAN<input id="stuFatherPanInput" /></label>' +
                '<label>Mother First Name<input id="stuMotherFirstInput" /></label>' +
                '<label>Mother Last Name<input id="stuMotherLastInput" /></label>' +
                '<label>Mother Mobile<input id="stuMotherMobileInput" inputmode="numeric" maxlength="10" /></label>' +
                '<label>Mother Email<input id="stuMotherEmailInput" type="email" /></label>' +
                '<label>Mother Occupation<input id="stuMotherOccInput" /></label>' +
                '<label>Mother Employer<input id="stuMotherEmployerInput" /></label>' +
                '<label>Mother Qualification<input id="stuMotherQualInput" /></label>' +
                '<label>Mother Annual Income<input id="stuMotherIncomeInput" type="number" step="0.01" min="0" /></label>' +
                '<label>Mother Aadhaar<input id="stuMotherAadhaarInput" inputmode="numeric" maxlength="12" /></label>' +
                '<label>Mother PAN<input id="stuMotherPanInput" /></label>' +
              '</div>' +
            '</section>' +
            '<section id="studentStep6Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Academic Details</div>' +
              '<div class="admin-form-grid">' +
                '<label>Institution<select id="stuInstitutionInput"></select></label>' +
                '<label>Campus<select id="stuCampusInput"></select></label>' +
                '<label>Academic Year<select id="stuAcademicYearInput"></select></label>' +
                '<label>Board<select id="stuBoardInput"></select></label>' +
                '<label>Course<select id="stuCourseInput"></select></label>' +
                '<label>Section<select id="stuSectionInput"></select></label>' +
                '<label>Roll Number<input id="stuRollNoInput" /></label>' +
                '<label>Admission Date<input id="stuAdmissionDateInput" type="date" /></label>' +
                '<label>Admission Type<select id="stuAdmissionTypeInput"><option value="">Select</option><option value="NEW">New</option><option value="TRANSFER">Transfer</option><option value="RE_ADMISSION">Re-admission</option></select></label>' +
                '<label>Admission Category<input id="stuAdmissionCategoryInput" placeholder="RTE / Management / Govt quota" /></label>' +
                '<label>Previous School Name<input id="stuPrevSchoolInput" /></label>' +
                '<label>Previous School Board<input id="stuPrevBoardInput" /></label>' +
                '<label>TC Number<input id="stuTcNoInput" /></label>' +
                '<label>TC Date<input id="stuTcDateInput" type="date" /></label>' +
                '<label>Previous Marks %<input id="stuPrevMarksInput" type="number" min="0" max="100" step="0.01" /></label>' +
                '<label>Stream<input id="stuStreamInput" /></label>' +
                '<label>Electives (comma separated)<input id="stuElectivesInput" /></label>' +
                '<label>Medium of Instruction<input id="stuMediumInput" /></label>' +
              '</div>' +
            '</section>' +
            '<section id="studentStep7Pane" class="form-section staff-wizard-step hidden">' +
              '<div class="form-section-title">Transport / Health / Hostel</div>' +
              '<div class="admin-form-grid">' +
                '<label>Transport Required<select id="stuTransportRequiredInput"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>' +
                '<label>Route ID<input id="stuRouteIdInput" /></label>' +
                '<label>Pickup Point<input id="stuPickupInput" /></label>' +
                '<label>Drop Point<input id="stuDropInput" /></label>' +
                '<label>Bus ID<input id="stuBusIdInput" /></label>' +
                '<label>RFID Card Number<input id="stuRfidInput" /></label>' +
                '<label>One-way / Two-way<select id="stuCommuteInput"><option value="">Select</option><option value="ONE_WAY">One-way</option><option value="TWO_WAY">Two-way</option></select></label>' +
                '<label>Allergies<input id="stuAllergiesInput" /></label>' +
                '<label>Chronic Illness<input id="stuChronicInput" /></label>' +
                '<label>Special Needs<input id="stuSpecialNeedsInput" /></label>' +
                '<label>Regular Medication<input id="stuMedicationInput" /></label>' +
                '<label>Doctor Name<input id="stuDoctorInput" /></label>' +
                '<label>Emergency Contact<input id="stuEmergencyContactInput" /></label>' +
                '<label>Hostel Required<select id="stuHostelRequiredInput"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>' +
                '<label>Room Number<input id="stuRoomNoInput" /></label>' +
                '<label>Warden Staff ID<input id="stuWardenIdInput" /></label>' +
                '<label>Mess Type<select id="stuMessTypeInput"><option value="">Select</option><option value="VEG">Veg</option><option value="NON_VEG">Non-Veg</option><option value="EGGETARIAN">Eggetarian</option><option value="MIXED">Mixed</option></select></label>' +
                '<label>Guardian Local Contact<input id="stuHostelGuardianInput" /></label>' +
              '</div>' +
            '</section>' +
            '<section id="studentStep8Pane" class="form-section staff-wizard-step hidden">' +
              '<div id="registrationExtra" class="admin-form-grid"></div>' +
              '<div class="form-section-title">Documents / Consent</div>' +
              '<div class="admin-form-grid">' +
                '<label>Document Upload Notes<textarea id="stuDocsNotesInput" rows="4" placeholder="Aadhaar, Birth Certificate, TC, Income Certificate, etc"></textarea></label>' +
                '<label>Sensitive Data Consent<select id="stuSensitiveConsentInput"><option value="">Not recorded</option><option value="true">Yes</option><option value="false">No</option></select></label>' +
                '<label>Consent Text<textarea id="stuConsentTextInput" rows="4" placeholder="I consent to process sensitive student identity data."></textarea></label>' +
              '</div>' +
            '</section>' +
            '<div id="studentWizardNav" class="wizard-nav"><button id="studentWizardPrevBtn" type="button" class="pill">Back</button><button id="studentWizardNextBtn" type="button" class="pill">Next</button></div>' +
            '<p id="studentModalStatus" class="msg"></p>' +
          '</div>',
        saveBtnId: 'saveStudentBtn',
        closeBtnId: 'closeStudentModalBtn'
      }) +
      '<div id="studentSensitiveModal" class="admin-modal hidden">' +
        '<section class="admin-modal-card dash-card">' +
          '<div class="dash-card-head"><h3>Sensitive Student Data</h3></div>' +
          '<div id="studentSensitiveBody" class="student-sensitive-body"></div>' +
          '<p id="studentSensitiveTimer" class="msg"></p>' +
          '<div class="admin-actions">' +
            '<button id="closeStudentSensitiveBtn" type="button" class="pill">Close</button>' +
          '</div>' +
        '</section>' +
      '</div>' +
      '<div id="studentSensitiveReasonModal" class="admin-modal hidden">' +
        '<section class="admin-modal-card dash-card">' +
          '<div class="dash-card-head"><h3>Reason For Sensitive Access</h3></div>' +
          '<div class="admin-form-grid">' +
            '<label>Reason Type<select id="studentSensitiveReasonType"><option value="ADMISSION_VERIFICATION">Admission Verification</option><option value="COMPLIANCE_AUDIT">Compliance Audit</option><option value="PARENT_REQUEST">Parent Request</option><option value="DATA_CORRECTION">Data Correction</option></select></label>' +
            '<label>Reason Details<textarea id="studentSensitiveReasonText" rows="4" placeholder="Enter purpose for accessing sensitive fields"></textarea></label>' +
          '</div>' +
          '<p id="studentSensitiveReasonStatus" class="msg"></p>' +
          '<div class="admin-actions">' +
            '<button id="studentSensitiveReasonCancelBtn" type="button" class="pill">Cancel</button>' +
            '<button id="studentSensitiveReasonSubmitBtn" type="button" class="pill">Continue</button>' +
          '</div>' +
        '</section>' +
      '</div>'
  });

  const institutionSelect = document.getElementById('studentInstitutionSelect');
  const campusFilter = document.getElementById('studentCampusFilter');
  const academicYearFilter = document.getElementById('studentAcademicYearFilter');
  const searchInput = document.getElementById('studentSearchInput');
  const activeFilter = document.getElementById('studentActiveFilter');
  const pageSizeInput = document.getElementById('studentPageSizeInput');
  const loadBtn = document.getElementById('loadStudentsBtn');
  const prevBtn = document.getElementById('studentPrevBtn');
  const nextBtn = document.getElementById('studentNextBtn');
  const addBtn = document.getElementById('openStudentCreateBtn');
  addBtn.disabled = true;
  const showImport = window.attachPeopleImport('students',addBtn,institutionSelect,campusFilter,loadBtn);
  const tableBody = document.getElementById('studentsTableBody');
  const tableWrap = tableBody ? tableBody.closest('.table-wrap') : null;
  const studentsTableViewBtn = document.getElementById('studentsTableViewBtn');
  const studentsCardViewBtn = document.getElementById('studentsCardViewBtn');
  const studentsViewSwitch = document.querySelector('.staff-view-switch.responsive-view-switch');
  const studentsCardWrap = document.getElementById('studentsCardWrap');
  const studentsCardList = document.getElementById('studentsCardList');
  const pageMetaEl = document.getElementById('studentsPageMeta');
  const statusEl = document.getElementById('studentsStatus');
  const sensitiveModal = document.getElementById('studentSensitiveModal');
  const sensitiveBody = document.getElementById('studentSensitiveBody');
  const closeSensitiveBtn = document.getElementById('closeStudentSensitiveBtn');
  const sensitiveTimerEl = document.getElementById('studentSensitiveTimer');
  const sensitiveReasonModal = document.getElementById('studentSensitiveReasonModal');
  const sensitiveReasonTypeInput = document.getElementById('studentSensitiveReasonType');
  const sensitiveReasonTextInput = document.getElementById('studentSensitiveReasonText');
  const sensitiveReasonStatus = document.getElementById('studentSensitiveReasonStatus');
  const sensitiveReasonCancelBtn = document.getElementById('studentSensitiveReasonCancelBtn');
  const sensitiveReasonSubmitBtn = document.getElementById('studentSensitiveReasonSubmitBtn');

  window.GGShell.setupTableControls({
    tableWrap,
    pageMeta: pageMetaEl,
    pageSize: pageSizeInput,
    prevBtn,
    nextBtn,
    viewSwitch: studentsViewSwitch
  });

  const modal = document.getElementById('studentModal');
  const modalTitle = document.getElementById('studentModalTitle');
  const saveBtn = document.getElementById('saveStudentBtn');
  const closeBtn = document.getElementById('closeStudentModalBtn');
  const modalStatusEl = document.getElementById('studentModalStatus');
  const wizardNav = document.getElementById('studentWizardNav');
  const modalActions = modal ? modal.querySelector('.admin-actions') : null;

  const stepBtns = [
    document.getElementById('studentStep1Btn'),
    document.getElementById('studentStep2Btn'),
    document.getElementById('studentStep3Btn'),
    document.getElementById('studentStep4Btn'),
    document.getElementById('studentStep5Btn'),
    document.getElementById('studentStep6Btn'),
    document.getElementById('studentStep7Btn'),
    document.getElementById('studentStep8Btn')
  ];
  const stepPanes = [
    document.getElementById('studentStep1Pane'),
    document.getElementById('studentStep2Pane'),
    document.getElementById('studentStep3Pane'),
    document.getElementById('studentStep4Pane'),
    document.getElementById('studentStep5Pane'),
    document.getElementById('studentStep6Pane'),
    document.getElementById('studentStep7Pane'),
    document.getElementById('studentStep8Pane')
  ];
  const wizardPrevBtn = document.getElementById('studentWizardPrevBtn');
  const wizardNextBtn = document.getElementById('studentWizardNextBtn');

  const studentIdInput = document.getElementById('studentIdInput');
  const stuUniqueIdInput = document.getElementById('stuUniqueIdInput');
  const stuAdmissionNoInput = document.getElementById('stuAdmissionNoInput');
  const stuFirstNameInput = document.getElementById('stuFirstNameInput');
  const stuMiddleNameInput = document.getElementById('stuMiddleNameInput');
  const stuLastNameInput = document.getElementById('stuLastNameInput');
  const stuFullNameInput = document.getElementById('stuFullNameInput');
  const stuGenderInput = document.getElementById('stuGenderInput');
  const stuDobInput = document.getElementById('stuDobInput');
  const stuBloodGroupInput = document.getElementById('stuBloodGroupInput');
  const stuPhotoUrlInput = document.getElementById('stuPhotoUrlInput');
  const stuMobileInput = document.getElementById('stuMobileInput');
  const stuEmailInput = document.getElementById('stuEmailInput');
  const stuWhatsappInput = document.getElementById('stuWhatsappInput');
  const stuActiveInput = document.getElementById('stuActiveInput');

  const stuAadhaarInput = document.getElementById('stuAadhaarInput');
  const stuAadhaarNameInput = document.getElementById('stuAadhaarNameInput');
  const stuAadhaarVerifiedInput = document.getElementById('stuAadhaarVerifiedInput');
  const stuAadhaarMobileInput = document.getElementById('stuAadhaarMobileInput');
  const stuPanInput = document.getElementById('stuPanInput');
  const stuPassportInput = document.getElementById('stuPassportInput');
  const stuVoterInput = document.getElementById('stuVoterInput');

  const stuNationalityInput = document.getElementById('stuNationalityInput');
  const stuReligionInput = document.getElementById('stuReligionInput');
  const stuCasteInput = document.getElementById('stuCasteInput');
  const stuCategoryInput = document.getElementById('stuCategoryInput');
  const stuSubCasteInput = document.getElementById('stuSubCasteInput');
  const stuMinorityInput = document.getElementById('stuMinorityInput');
  const stuEwsInput = document.getElementById('stuEwsInput');
  const stuDisabilityInput = document.getElementById('stuDisabilityInput');
  const stuDisabilityTypeInput = document.getElementById('stuDisabilityTypeInput');
  const stuRteInput = document.getElementById('stuRteInput');
  const stuIncomeCertInput = document.getElementById('stuIncomeCertInput');
  const stuCasteCertInput = document.getElementById('stuCasteCertInput');

  const stuCurAddr1Input = document.getElementById('stuCurAddr1Input');
  const stuCurAddr2Input = document.getElementById('stuCurAddr2Input');
  const stuCurCityInput = document.getElementById('stuCurCityInput');
  const stuCurDistrictInput = document.getElementById('stuCurDistrictInput');
  const stuCurStateInput = document.getElementById('stuCurStateInput');
  const stuCurPincodeInput = document.getElementById('stuCurPincodeInput');
  const stuCurCountryInput = document.getElementById('stuCurCountryInput');
  const stuPerAddr1Input = document.getElementById('stuPerAddr1Input');
  const stuPerAddr2Input = document.getElementById('stuPerAddr2Input');
  const stuPerCityInput = document.getElementById('stuPerCityInput');
  const stuPerDistrictInput = document.getElementById('stuPerDistrictInput');
  const stuPerStateInput = document.getElementById('stuPerStateInput');
  const stuPerPincodeInput = document.getElementById('stuPerPincodeInput');
  const stuPerCountryInput = document.getElementById('stuPerCountryInput');

  const stuFatherFirstInput = document.getElementById('stuFatherFirstInput');
  const stuFatherLastInput = document.getElementById('stuFatherLastInput');
  const stuFatherMobileInput = document.getElementById('stuFatherMobileInput');
  const stuFatherEmailInput = document.getElementById('stuFatherEmailInput');
  const stuFatherOccInput = document.getElementById('stuFatherOccInput');
  const stuFatherEmployerInput = document.getElementById('stuFatherEmployerInput');
  const stuFatherQualInput = document.getElementById('stuFatherQualInput');
  const stuFatherIncomeInput = document.getElementById('stuFatherIncomeInput');
  const stuFatherAadhaarInput = document.getElementById('stuFatherAadhaarInput');
  const stuFatherPanInput = document.getElementById('stuFatherPanInput');
  const stuMotherFirstInput = document.getElementById('stuMotherFirstInput');
  const stuMotherLastInput = document.getElementById('stuMotherLastInput');
  const stuMotherMobileInput = document.getElementById('stuMotherMobileInput');
  const stuMotherEmailInput = document.getElementById('stuMotherEmailInput');
  const stuMotherOccInput = document.getElementById('stuMotherOccInput');
  const stuMotherEmployerInput = document.getElementById('stuMotherEmployerInput');
  const stuMotherQualInput = document.getElementById('stuMotherQualInput');
  const stuMotherIncomeInput = document.getElementById('stuMotherIncomeInput');
  const stuMotherAadhaarInput = document.getElementById('stuMotherAadhaarInput');
  const stuMotherPanInput = document.getElementById('stuMotherPanInput');

  const stuInstitutionInput = document.getElementById('stuInstitutionInput');
  const stuCampusInput = document.getElementById('stuCampusInput');
  const stuAcademicYearInput = document.getElementById('stuAcademicYearInput');
  const stuBoardInput = document.getElementById('stuBoardInput');
  const stuCourseInput = document.getElementById('stuCourseInput');
  const stuSectionInput = document.getElementById('stuSectionInput');
  const stuRollNoInput = document.getElementById('stuRollNoInput');
  const stuAdmissionDateInput = document.getElementById('stuAdmissionDateInput');
  const stuAdmissionTypeInput = document.getElementById('stuAdmissionTypeInput');
  const stuAdmissionCategoryInput = document.getElementById('stuAdmissionCategoryInput');
  const stuPrevSchoolInput = document.getElementById('stuPrevSchoolInput');
  const stuPrevBoardInput = document.getElementById('stuPrevBoardInput');
  const stuTcNoInput = document.getElementById('stuTcNoInput');
  const stuTcDateInput = document.getElementById('stuTcDateInput');
  const stuPrevMarksInput = document.getElementById('stuPrevMarksInput');
  const stuStreamInput = document.getElementById('stuStreamInput');
  const stuElectivesInput = document.getElementById('stuElectivesInput');
  const stuMediumInput = document.getElementById('stuMediumInput');

  const stuTransportRequiredInput = document.getElementById('stuTransportRequiredInput');
  const stuRouteIdInput = document.getElementById('stuRouteIdInput');
  const stuPickupInput = document.getElementById('stuPickupInput');
  const stuDropInput = document.getElementById('stuDropInput');
  const stuBusIdInput = document.getElementById('stuBusIdInput');
  const stuRfidInput = document.getElementById('stuRfidInput');
  const stuCommuteInput = document.getElementById('stuCommuteInput');
  const stuAllergiesInput = document.getElementById('stuAllergiesInput');
  const stuChronicInput = document.getElementById('stuChronicInput');
  const stuSpecialNeedsInput = document.getElementById('stuSpecialNeedsInput');
  const stuMedicationInput = document.getElementById('stuMedicationInput');
  const stuDoctorInput = document.getElementById('stuDoctorInput');
  const stuEmergencyContactInput = document.getElementById('stuEmergencyContactInput');
  const stuHostelRequiredInput = document.getElementById('stuHostelRequiredInput');
  const stuRoomNoInput = document.getElementById('stuRoomNoInput');
  const stuWardenIdInput = document.getElementById('stuWardenIdInput');
  const stuMessTypeInput = document.getElementById('stuMessTypeInput');
  const stuHostelGuardianInput = document.getElementById('stuHostelGuardianInput');

  const stuDocsNotesInput = document.getElementById('stuDocsNotesInput');
  const stuSensitiveConsentInput = document.getElementById('stuSensitiveConsentInput');
  const stuConsentTextInput = document.getElementById('stuConsentTextInput');

  let page = 1;
  let pageSize = 10;
  let totalPages = 1;
  let canManage = false;
  let rows = [];
  let studentsViewMode = 'table';
  let preferredResponsiveMode = '';
  let wizardStep = 1;
  let pendingSensitiveStudentId = '';
  const urlParams = new URLSearchParams(window.location.search || '');
  let pendingFocusStudentId = String(urlParams.get('focusStudentId') || '').trim();
  let pendingFocusMode = String(urlParams.get('focusMode') || 'edit').trim().toLowerCase();
  let pendingFocusTriedSearch = false;
  let sensitiveHideTimer = null;
  let sensitiveTickTimer = null;
  let lookups = { institutions: [], campuses: [], boards: [], courses: [], academicYears: [], sections: [] };

  function cleanText(value) { return String(value || '').trim(); }
  function toBool(value) {
    const v = cleanText(value).toLowerCase();
    if (v === 'true') return true;
    if (v === 'false') return false;
    return undefined;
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
  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function updatePager(total) {
    pageMetaEl.textContent = `Page ${page} of ${Math.max(1, totalPages)} • ${total} record(s)`;
    prevBtn.disabled = page <= 1;
    nextBtn.disabled = page >= totalPages;
  }

  function setStudentsViewMode(nextMode) {
    studentsViewMode = nextMode === 'card' ? 'card' : 'table';
    if (tableWrap) tableWrap.classList.toggle('hidden', studentsViewMode !== 'table');
    if (studentsCardWrap) studentsCardWrap.classList.toggle('hidden', studentsViewMode !== 'card');
    if (studentsTableViewBtn) studentsTableViewBtn.classList.toggle('active', studentsViewMode === 'table');
    if (studentsCardViewBtn) studentsCardViewBtn.classList.toggle('active', studentsViewMode === 'card');
  }

  function applyResponsiveViewMode() {
    const isDesktop = window.innerWidth > 1100;
    if (!isDesktop) {
      setStudentsViewMode('card');
      return;
    }
    const target = preferredResponsiveMode === 'card' ? 'card' : 'table';
    if (studentsViewMode === target) return;
    setStudentsViewMode(target);
  }

  function allocationReady(){
    return stuCampusInput.value && stuAcademicYearInput.value && stuCourseInput.value &&
      (stuSectionInput.options.length<=1 || stuSectionInput.value);
  }
  const validParentMobile=input=>!input.value||/^\d{10}$/.test(input.value.trim());
  const showTabs = window.GGShell.wizardTabs(stepBtns,i=>setWizardStep(i+1),{
    label:'Student registration', panes:stepPanes,
    valid:i=>{
      if(i===0&&!cleanText(stuFirstNameInput.value))return false;
      if(i===4&&![stuFatherMobileInput,stuMotherMobileInput].every(validParentMobile))return false;
      if(i===5&&!allocationReady())return false;
      return !stepPanes[i].querySelector(':invalid');
    }
  });

  function setWizardStep(next) {
    wizardStep = Math.max(1, Math.min(8, Number(next || 1)));
    showTabs(wizardStep-1);
    window.GGShell.applyReadOnlyState(wizardPrevBtn, wizardStep === 1, 'Already at first step');
    window.GGShell.applyReadOnlyState(wizardNextBtn, wizardStep === 8, 'Already at last step');
    saveBtn.classList.toggle('hidden', wizardStep !== 8 && !(wizardStep===6&&studentIdInput.value));
  }

  function moveWizardNavToFooter() {
    if (!modalActions || !wizardNav || !wizardPrevBtn || !wizardNextBtn || !saveBtn) return;
    modalActions.insertBefore(wizardPrevBtn, saveBtn);
    modalActions.insertBefore(wizardNextBtn, saveBtn);
    wizardNav.remove();
  }

  function syncInstitutionSelectorVisibility() {
    const institutions = Array.isArray(lookups.institutions) ? lookups.institutions : [];
    const hideInstitutionSelector = institutions.length <= 1;
    const soleInstitutionId = hideInstitutionSelector && institutions.length === 1
      ? cleanText(institutions[0].id)
      : '';

    if (hideInstitutionSelector && soleInstitutionId) {
      institutionSelect.value = soleInstitutionId;
      stuInstitutionInput.value = soleInstitutionId;
    }

    institutionSelect.classList.toggle('hidden', hideInstitutionSelector);
    const modalInstitutionWrap = stuInstitutionInput.closest('label');
    if (modalInstitutionWrap) {
      modalInstitutionWrap.classList.toggle('hidden', hideInstitutionSelector);
    } else {
      stuInstitutionInput.classList.toggle('hidden', hideInstitutionSelector);
    }
  }

  function renderLookupOptions() {
    const selectedInstitution = cleanText(institutionSelect.value);
    const selectedCampusFilter = cleanText(campusFilter.value);
    const selectedStuCampus = cleanText(stuCampusInput.value);
    const selectedYearFilter = cleanText(academicYearFilter.value);
    const selectedStuYear = cleanText(stuAcademicYearInput.value);

    institutionSelect.innerHTML = lookups.institutions.map((x) => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}</option>`).join('');
    if (selectedInstitution && lookups.institutions.some((x) => String(x.id) === selectedInstitution)) {
      institutionSelect.value = selectedInstitution;
    } else if (lookups.institutions.length === 1) {
      institutionSelect.value = String(lookups.institutions[0].id || '');
    }

    stuInstitutionInput.innerHTML = institutionSelect.innerHTML;
    if (cleanText(institutionSelect.value)) stuInstitutionInput.value = cleanText(institutionSelect.value);
    syncInstitutionSelectorVisibility();

    campusFilter.innerHTML = `<option value="">All Campuses</option>${lookups.campuses.map((x) => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}</option>`).join('')}`;
    if (selectedCampusFilter && lookups.campuses.some((x) => String(x.id) === selectedCampusFilter)) {
      campusFilter.value = selectedCampusFilter;
    } else {
      campusFilter.value = '';
    }

    stuCampusInput.innerHTML = `<option value="">Select Campus</option>${lookups.campuses.map((x) => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}</option>`).join('')}`;
    if (selectedStuCampus && lookups.campuses.some((x) => String(x.id) === selectedStuCampus)) {
      stuCampusInput.value = selectedStuCampus;
    } else {
      stuCampusInput.value = '';
    }
    const singleCampus = lookups.campuses.length === 1;
    campusFilter.classList.toggle('hidden',singleCampus);
    stuCampusInput.closest('label').classList.toggle('hidden',singleCampus);
    if(singleCampus) campusFilter.value = stuCampusInput.value = lookups.campuses[0].id;

    academicYearFilter.innerHTML = `<option value="">All Academic Years</option>${lookups.academicYears.map((x) => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.displayName || x.yearCode)}</option>`).join('')}`;
    if (selectedYearFilter && lookups.academicYears.some((x) => String(x.id) === selectedYearFilter)) {
      academicYearFilter.value = selectedYearFilter;
    } else {
      academicYearFilter.value = '';
    }

    stuAcademicYearInput.innerHTML = `<option value="">Select Academic Year</option>${lookups.academicYears.map((x) => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.displayName || x.yearCode)}</option>`).join('')}`;
    if (selectedStuYear && lookups.academicYears.some((x) => String(x.id) === selectedStuYear)) {
      stuAcademicYearInput.value = selectedStuYear;
    }

    stuBoardInput.innerHTML = `<option value="">Select Board</option>${lookups.boards.map((x) => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}</option>`).join('')}`;
    stuCourseInput.innerHTML = `<option value="">Select Course</option>${lookups.courses.map((x) => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}</option>`).join('')}`;
    renderSectionOptions();
  }

  function renderSectionOptions() {
    const campusId = cleanText(stuCampusInput.value);
    const courseId = cleanText(stuCourseInput.value);
    const year=stuAcademicYearInput.value;
    const filtered = lookups.sections.filter((x) => (!year||!x.year||year===x.year)&&(!campusId || x.campusId === campusId) && (!courseId || x.courseId === courseId));
    stuSectionInput.innerHTML = `<option value="">Select Section</option>${filtered.map((x) => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}</option>`).join('')}`;
    const classOnly=!!(campusId&&year&&courseId&&!filtered.length);
    stuSectionInput.closest('label').hidden=classOnly;
    if(filtered.length===1&&courseId&&year&&campusId)stuSectionInput.value=filtered[0].id;
  }

  async function loadLookups() {
    addBtn.disabled = true;
    const query = new URLSearchParams({ token: window.GGShell.getSessionToken() });
    const institutionId = cleanText(institutionSelect.value || window.GGShell.getActiveProfile()?.tenantId || '');
    if (institutionId) query.set('institutionId', institutionId);
    const out = await window.GGShell.getJson(window.GGShell.api('/students/lookups?' + query.toString()));
    if (!out.ok) throw new Error(out.error || 'Unable to load student lookups');
    canManage = Boolean(out.canManage);
    showImport(canManage);
    lookups = {
      institutions: Array.isArray(out.institutions) ? out.institutions : [],
      campuses: Array.isArray(out.campuses) ? out.campuses : [],
      boards: Array.isArray(out.boards) ? out.boards : [],
      courses: Array.isArray(out.courses) ? out.courses : [],
      academicYears: Array.isArray(out.academicYears) ? out.academicYears : [],
      sections: Array.isArray(out.sections) ? out.sections : []
    };
    renderLookupOptions();
    window.GGShell.applyReadOnlyState(addBtn, !canManage, 'View-only access. You can view students but cannot modify.');
  }

  function placementActions(row){
    if(!canManage||row.softDeleted||!row.isActive)return '';
    const id=escapeHtml(row.studentId);
    const action='<button type="button" class="pill" data-allocate="'+id+'">'+(row.courseId?'Change class':'Allocate class')+'</button>';
    if(!window.GGShell.canOpen('invitations'))return action;
    const query=new URLSearchParams({institutionId:institutionSelect.value,campusId:row.campusId,studentId:row.studentId});
    return action+' <a class="pill" href="./invitations.html?'+escapeHtml(query.toString())+'">Parent access</a>';
  }
  for(const host of [tableBody,studentsCardList])host?.addEventListener('click',event=>{
    const id=event.target.closest('[data-allocate]')?.dataset.allocate;
    if(id&&canManage){openEdit(id);setWizardStep(6);}
  });

  function studentLabel(row,name){
    const path=row.profilePhotoUrl||row.photo;
    const school=institutionSelect.value||window.GGShell.getActiveProfile()?.tenantId;
    if(!row.photoVersion||!/^\/uploads\/student-photos\//.test(path))return escapeHtml(name);
    return '<span class="student-photo-label"><img alt="" width="36" height="36" loading="lazy" '+
      window.GGShell.fileAttributes(path,school,true,row.photoVersion)+'>'+escapeHtml(name)+'</span>';
  }

  function renderTable() {
    if (!rows.length) {
      tableBody.innerHTML = '<tr><td colspan="11">No students found.</td></tr>';
      return;
    }
    const isArchivedView = cleanText(activeFilter.value) === 'archived';
    tableBody.innerHTML = rows.map((row) => (
      '<tr>' +
      `<td>${escapeHtml(row.studentUniqueId)}</td>` +
      `<td>${escapeHtml(row.admissionNumber || '-')}</td>` +
      `<td>${studentLabel(row,row.fullName)}</td>` +
      `<td>${escapeHtml(row.campusName || '-')}</td>` +
      `<td>${escapeHtml(row.academicYearName || '-')}</td>` +
      `<td>${escapeHtml(row.courseName || '-')}</td>` +
      `<td>${escapeHtml(row.sectionName || '-')}</td>` +
      `<td>${escapeHtml(row.studentMobile?'******'+row.studentMobile.slice(-4):'-')}</td>` +
      `<td>${escapeHtml(row.aadhaarMasked || '-')}</td>` +
      `<td>${row.isActive ? 'Active' : 'Inactive'}</td>` +
      (isArchivedView
        ? `<td><button type="button" class="pill" data-action="restore" data-id="${escapeHtml(row.studentId)}">Restore</button></td>`
        : `<td>${placementActions(row)}<button type="button" class="pill" data-action="edit" data-id="${escapeHtml(row.studentId)}">Edit</button><button type="button" class="pill" data-action="archive" data-id="${escapeHtml(row.studentId)}">Archive</button><button type="button" class="pill" data-action="sensitive" data-id="${escapeHtml(row.studentId)}">Sensitive</button></td>`) +
      '</tr>'
    )).join('');
    tableBody.querySelectorAll('button[data-action="edit"]').forEach((btn) => {
      window.GGShell.applyReadOnlyState(btn, !canManage, 'View-only access. You can view students but cannot modify.');
      btn.addEventListener('click', () => openEdit(String(btn.getAttribute('data-id') || '')));
    });
    tableBody.querySelectorAll('button[data-action="archive"]').forEach((btn) => {
      window.GGShell.applyReadOnlyState(btn, !canManage, 'View-only access. You can view students but cannot modify.');
      btn.addEventListener('click', async () => {
        if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), 'View-only access. You can view students but cannot modify.')) return;
        await archiveStudent(String(btn.getAttribute('data-id') || ''));
      });
    });
    tableBody.querySelectorAll('button[data-action="restore"]').forEach((btn) => {
      window.GGShell.applyReadOnlyState(btn, !canManage, 'View-only access. You can view students but cannot modify.');
      btn.addEventListener('click', async () => {
        if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), 'View-only access. You can view students but cannot modify.')) return;
        await restoreStudent(String(btn.getAttribute('data-id') || ''));
      });
    });
    tableBody.querySelectorAll('button[data-action="sensitive"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const studentId = String(btn.getAttribute('data-id') || '');
        pendingSensitiveStudentId = studentId;
        setSensitiveReasonStatus('', false);
        if (sensitiveReasonTextInput) sensitiveReasonTextInput.value = '';
        if (sensitiveReasonModal) sensitiveReasonModal.classList.remove('hidden');
      });
    });
  }

  function renderCards() {
    if (!studentsCardList) return;
    if (!rows.length) {
      studentsCardList.innerHTML = '<p class="msg">No students found.</p>';
      return;
    }
    const isArchivedView = cleanText(activeFilter.value) === 'archived';
    studentsCardList.innerHTML = rows.map((row) => {
      const studentId = String(row.studentId || '').trim();
      const statusLabel = row.isActive ? 'Active' : 'Inactive';
      const actionButtons = isArchivedView
        ? `<button type="button" class="pill" data-action="restore" data-id="${escapeHtml(studentId)}">Restore</button>`
        : `<button type="button" class="pill" data-action="edit" data-id="${escapeHtml(studentId)}">Edit</button>
           <button type="button" class="pill" data-action="archive" data-id="${escapeHtml(studentId)}">Archive</button>
           <button type="button" class="pill" data-action="sensitive" data-id="${escapeHtml(studentId)}">Sensitive</button>`;
      return (
        '<article class="responsive-card-item">' +
          '<div class="responsive-card-head">' +
            `<strong>${studentLabel(row,row.fullName || '-')}</strong>` +
            `<span class="pill ${row.isActive ? 'staff-card-active' : 'staff-card-inactive'}">${statusLabel}</span>` +
          '</div>' +
          '<div class="responsive-card-meta">' +
            `<span>ID: ${escapeHtml(row.studentUniqueId || '-')}</span>` +
            `<span>Adm: ${escapeHtml(row.admissionNumber || '-')}</span>` +
            `<span>${escapeHtml(row.campusName || '-')} • ${escapeHtml(row.courseName || '-')} ${escapeHtml(row.sectionName || '-')}</span>` +
            `<span>Year: ${escapeHtml(row.academicYearName || '-')}</span>` +
            `<span>Mob: ${escapeHtml(row.studentMobile?'******'+row.studentMobile.slice(-4):'-')}</span>` +
            `<span>Aadhaar: ${escapeHtml(row.aadhaarMasked || '-')}</span>` +
          '</div>' +
          `<div class="responsive-card-actions">${placementActions(row)}${actionButtons}</div>` +
        '</article>'
      );
    }).join('');

    studentsCardList.querySelectorAll('button[data-action="edit"]').forEach((btn) => {
      window.GGShell.applyReadOnlyState(btn, !canManage, 'View-only access. You can view students but cannot modify.');
      btn.addEventListener('click', () => openEdit(String(btn.getAttribute('data-id') || '')));
    });
    studentsCardList.querySelectorAll('button[data-action="archive"]').forEach((btn) => {
      window.GGShell.applyReadOnlyState(btn, !canManage, 'View-only access. You can view students but cannot modify.');
      btn.addEventListener('click', async () => {
        if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), 'View-only access. You can view students but cannot modify.')) return;
        await archiveStudent(String(btn.getAttribute('data-id') || ''));
      });
    });
    studentsCardList.querySelectorAll('button[data-action="restore"]').forEach((btn) => {
      window.GGShell.applyReadOnlyState(btn, !canManage, 'View-only access. You can view students but cannot modify.');
      btn.addEventListener('click', async () => {
        if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), 'View-only access. You can view students but cannot modify.')) return;
        await restoreStudent(String(btn.getAttribute('data-id') || ''));
      });
    });
    studentsCardList.querySelectorAll('button[data-action="sensitive"]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        pendingSensitiveStudentId = String(btn.getAttribute('data-id') || '');
        setSensitiveReasonStatus('', false);
        if (sensitiveReasonTextInput) sensitiveReasonTextInput.value = '';
        if (sensitiveReasonModal) sensitiveReasonModal.classList.remove('hidden');
      });
    });
  }

  async function loadRows() {
    const institutionId = cleanText(institutionSelect.value || (lookups.institutions[0] && lookups.institutions.length === 1 ? lookups.institutions[0].id : ''));
    if (!institutionId) {
      tableBody.innerHTML = '<tr><td colspan="11">Select institution.</td></tr>';
      if (studentsCardList) studentsCardList.innerHTML = '<p class="msg">Select institution.</p>';
      return;
    }
    const query = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId,
      page: String(page),
      pageSize: String(pageSize)
    });
    const campusId = cleanText(campusFilter.value);
    const academicYearId = cleanText(academicYearFilter.value);
    const search = cleanText(searchInput.value);
    const isActive = cleanText(activeFilter.value);
    if (campusId) query.set('campusId', campusId);
    if (academicYearId) query.set('academicYearId', academicYearId);
    if (search) query.set('search', search);
    if (isActive === 'archived') query.set('archived', 'true');
    else if (isActive) query.set('isActive', isActive);
    setStatus('Loading students...');
    const out = await window.GGShell.getJson(window.GGShell.api('/students/list?' + query.toString()));
    if (!out.ok) {
      setStatus(out.error || 'Unable to load students', true);
      tableBody.innerHTML = '<tr><td colspan="11">Failed to load.</td></tr>';
      if (studentsCardList) studentsCardList.innerHTML = '<p class="msg">Failed to load.</p>';
      return;
    }
    rows = Array.isArray(out.rows) ? out.rows : [];
    if (institutionId===window.GGShell.getActiveProfile()?.tenantId) {
      const recent=rows.map(r=>({label:[r.fullName,r.rollNumber,r.campusName,r.courseName,r.sectionName].filter(Boolean).join(' | '),
        photo:r.photoVersion?r.profilePhotoUrl:null,photoVersion:r.photoVersion}));
      window.GGSync.write('recent-students',{recent}).catch(()=>{});
    }
    totalPages = Number(out.totalPages || 1);
    canManage = Boolean(out.canManage);
    showImport(canManage);
    renderTable();
    renderCards();
    updatePager(Number(out.total || rows.length));
    setStatus('Loaded.');
    if (pendingFocusStudentId) {
      const found = rows.some((x) => String(x.studentId) === pendingFocusStudentId);
      if (found) {
        const targetId = pendingFocusStudentId;
        pendingFocusStudentId = '';
        if (pendingFocusMode === 'sensitive') {
          pendingSensitiveStudentId = targetId;
          setSensitiveReasonStatus('', false);
          if (sensitiveReasonTextInput) sensitiveReasonTextInput.value = '';
          if (sensitiveReasonModal) sensitiveReasonModal.classList.remove('hidden');
        } else {
          openEdit(targetId);
        }
      } else if (!pendingFocusTriedSearch) {
        pendingFocusTriedSearch = true;
        searchInput.value = pendingFocusStudentId;
        page = 1;
        await loadRows();
      } else {
        pendingFocusStudentId = '';
        setStatus('Linked student was not found in current institution.', true);
      }
    }
  }

  async function archiveStudent(studentId) {
    const out = await window.GGShell.patchJson(window.GGShell.api('/students/archive'), {
      token: window.GGShell.getSessionToken(),
      institutionId: cleanText(institutionSelect.value),
      studentId: cleanText(studentId)
    });
    if (!out.ok) return setStatus(out.error || 'Failed to archive student', true);
    await loadRows();
    setStatus('Student archived.');
  }

  async function restoreStudent(studentId) {
    const out = await window.GGShell.patchJson(window.GGShell.api('/students/restore'), {
      token: window.GGShell.getSessionToken(),
      institutionId: cleanText(institutionSelect.value),
      studentId: cleanText(studentId)
    });
    if (!out.ok) return setStatus(out.error || 'Failed to restore student', true);
    await loadRows();
    setStatus('Student restored.');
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

  async function viewSensitive(studentId, reasonText) {
    const institutionId = cleanText(institutionSelect.value);
    if (!institutionId || !cleanText(studentId)) return;
    if (reasonText.length < 8) {
      setStatus('Reason must be at least 8 characters.', true);
      return;
    }
    const query = new URLSearchParams({
      token: window.GGShell.getSessionToken(),
      institutionId,
      studentId: cleanText(studentId),
      reason: reasonText
    });
    setStatus('Loading sensitive data...');
    const out = await window.GGShell.getJson(window.GGShell.api('/students/sensitive?' + query.toString()));
    if (!out.ok) return setStatus(out.error || 'Unable to load sensitive data', true);
    if (sensitiveBody) {
      const student = out.student || {};
      const parents = Array.isArray(out.parents) ? out.parents : [];
      sensitiveBody.innerHTML =
        '<section class="dash-card">' +
          '<div class="dash-card-head"><h3>Student</h3></div>' +
          '<div class="table-wrap"><table class="entity-table"><tbody>' +
            `<tr><th>Student</th><td>${escapeHtml(student.fullName || '-')}</td></tr>` +
            `<tr><th>Aadhaar (Masked)</th><td>${escapeHtml(student.aadhaarMasked || '-')}</td></tr>` +
            `<tr><th>Aadhaar</th><td class="sensitive-unmasked" data-sensitive-value="1">${escapeHtml(student.aadhaarNumber || '-')}</td></tr>` +
            `<tr><th>PAN (Masked)</th><td>${escapeHtml(student.panMasked || '-')}</td></tr>` +
            `<tr><th>PAN</th><td class="sensitive-unmasked" data-sensitive-value="1">${escapeHtml(student.panNumber || '-')}</td></tr>` +
            `<tr><th>Passport (Masked)</th><td>${escapeHtml(student.passportMasked || '-')}</td></tr>` +
            `<tr><th>Passport</th><td class="sensitive-unmasked" data-sensitive-value="1">${escapeHtml(student.passportNumber || '-')}</td></tr>` +
            `<tr><th>Voter ID (Masked)</th><td>${escapeHtml(student.voterIdMasked || '-')}</td></tr>` +
            `<tr><th>Voter ID</th><td class="sensitive-unmasked" data-sensitive-value="1">${escapeHtml(student.voterIdNumber || '-')}</td></tr>` +
            Object.entries(student.registration?.answers||{}).map(([k,v])=>
              `<tr><th>${escapeHtml(student.registration.labels[k])}</th><td class="sensitive-unmasked" data-sensitive-value="1">${escapeHtml(v)}</td></tr>`).join('') +
          '</tbody></table></div>' +
        '</section>' +
        '<section class="dash-card">' +
          '<div class="dash-card-head"><h3>Parents</h3></div>' +
          '<div class="table-wrap"><table class="entity-table">' +
            '<thead><tr><th>Type</th><th>Name</th><th>Aadhaar (Masked)</th><th>Aadhaar</th><th>PAN (Masked)</th><th>PAN</th></tr></thead>' +
            '<tbody>' +
              (parents.length
                ? parents.map((p) =>
                    '<tr>' +
                    `<td>${escapeHtml(p.parentType || '-')}</td>` +
                    `<td>${escapeHtml(p.fullName || '-')}</td>` +
                    `<td>${escapeHtml(p.aadhaarMasked || '-')}</td>` +
                    `<td class="sensitive-unmasked" data-sensitive-value="1">${escapeHtml(p.aadhaarNumber || '-')}</td>` +
                    `<td>${escapeHtml(p.panMasked || '-')}</td>` +
                    `<td class="sensitive-unmasked" data-sensitive-value="1">${escapeHtml(p.panNumber || '-')}</td>` +
                    '</tr>'
                  ).join('')
                : '<tr><td colspan="6">No parent sensitive data found.</td></tr>') +
            '</tbody>' +
          '</table></div>' +
        '</section>';
    }
    if (sensitiveModal) sensitiveModal.classList.remove('hidden');
    startSensitiveAutoHide(45);
    setStatus('Sensitive data viewed and audited.');
  }

  function autoFillFullName() {
    stuFullNameInput.value = [cleanText(stuFirstNameInput.value), cleanText(stuMiddleNameInput.value), cleanText(stuLastNameInput.value)].filter(Boolean).join(' ');
  }

  const registrationBindings = {
    'identity.studentUniqueId': stuUniqueIdInput,
    'identity.admissionNumber': stuAdmissionNoInput,
    'identity.firstName': stuFirstNameInput,
    'identity.middleName': stuMiddleNameInput,
    'identity.lastName': stuLastNameInput,
    'identity.gender': stuGenderInput,
    'identity.dateOfBirth': stuDobInput,
    'identity.photoUrl': stuPhotoUrlInput,
    'identity.studentMobile': stuMobileInput,
    'identity.studentEmail': stuEmailInput,
    'identity.whatsappNumber': stuWhatsappInput,
    'governmentIds.aadhaarNumber': stuAadhaarInput,
    'governmentIds.aadhaarName': stuAadhaarNameInput,
    'governmentIds.aadhaarVerified': stuAadhaarVerifiedInput,
    'governmentIds.aadhaarLinkedMobile': stuAadhaarMobileInput,
    'governmentIds.pan': stuPanInput,
    'governmentIds.passportNumber': stuPassportInput,
    'governmentIds.voterId': stuVoterInput,
    'social.religion': stuReligionInput,
    'social.caste': stuCasteInput,
    'social.category': stuCategoryInput,
    'social.subCaste': stuSubCasteInput,
    'social.minorityStatus': stuMinorityInput,
    'social.economicallyWeakerSection': stuEwsInput,
    'social.disabilityStatus': stuDisabilityInput,
    'social.disabilityType': stuDisabilityTypeInput,
    'social.rteBeneficiary': stuRteInput,
    'social.incomeCertificateNumber': stuIncomeCertInput,
    'social.casteCertificateNumber': stuCasteCertInput,
    'contact.currentAddressLine1': stuCurAddr1Input,
    'contact.currentAddressLine2': stuCurAddr2Input,
    'contact.currentCity': stuCurCityInput,
    'contact.currentDistrict': stuCurDistrictInput,
    'contact.currentState': stuCurStateInput,
    'contact.currentPincode': stuCurPincodeInput,
    'contact.currentCountry': stuCurCountryInput,
    'contact.permanentAddressLine1': stuPerAddr1Input,
    'contact.permanentAddressLine2': stuPerAddr2Input,
    'contact.permanentCity': stuPerCityInput,
    'contact.permanentDistrict': stuPerDistrictInput,
    'contact.permanentState': stuPerStateInput,
    'contact.permanentPincode': stuPerPincodeInput,
    'contact.permanentCountry': stuPerCountryInput,
    'parents.father.firstName': stuFatherFirstInput,
    'parents.father.lastName': stuFatherLastInput,
    'parents.father.mobileNumber': stuFatherMobileInput,
    'parents.father.email': stuFatherEmailInput,
    'parents.father.occupation': stuFatherOccInput,
    'parents.father.employerName': stuFatherEmployerInput,
    'parents.father.qualification': stuFatherQualInput,
    'parents.father.annualIncome': stuFatherIncomeInput,
    'parents.father.aadhaarNumber': stuFatherAadhaarInput,
    'parents.father.pan': stuFatherPanInput,
    'parents.mother.firstName': stuMotherFirstInput,
    'parents.mother.lastName': stuMotherLastInput,
    'parents.mother.mobileNumber': stuMotherMobileInput,
    'parents.mother.email': stuMotherEmailInput,
    'parents.mother.occupation': stuMotherOccInput,
    'parents.mother.employerName': stuMotherEmployerInput,
    'parents.mother.qualification': stuMotherQualInput,
    'parents.mother.annualIncome': stuMotherIncomeInput,
    'parents.mother.aadhaarNumber': stuMotherAadhaarInput,
    'parents.mother.pan': stuMotherPanInput,
    'academic.academicYearId': stuAcademicYearInput,
    'academic.boardId': stuBoardInput,
    'academic.courseId': stuCourseInput,
    'academic.sectionId': stuSectionInput,
    'academic.rollNumber': stuRollNoInput,
    'academic.admissionDate': stuAdmissionDateInput,
    'academic.admissionType': stuAdmissionTypeInput,
    'academic.admissionCategory': stuAdmissionCategoryInput,
    'academic.previousSchoolName': stuPrevSchoolInput,
    'academic.previousSchoolBoard': stuPrevBoardInput,
    'academic.tcNumber': stuTcNoInput,
    'academic.tcDate': stuTcDateInput,
    'academic.previousYearMarksPercent': stuPrevMarksInput,
    'academic.stream': stuStreamInput,
    'academic.electives': stuElectivesInput,
    'academic.mediumOfInstruction': stuMediumInput,
    'transport.transportRequired': stuTransportRequiredInput,
    'transport.routeId': stuRouteIdInput,
    'transport.pickupPoint': stuPickupInput,
    'transport.dropPoint': stuDropInput,
    'transport.busId': stuBusIdInput,
    'transport.rfidCardNumber': stuRfidInput,
    'transport.commuteType': stuCommuteInput,
    'health.bloodGroup': stuBloodGroupInput,
    'health.allergies': stuAllergiesInput,
    'health.chronicIllness': stuChronicInput,
    'health.specialNeeds': stuSpecialNeedsInput,
    'health.regularMedication': stuMedicationInput,
    'health.doctorName': stuDoctorInput,
    'health.emergencyContact': stuEmergencyContactInput,
    'hostel.hostelRequired': stuHostelRequiredInput,
    'hostel.roomNumber': stuRoomNoInput,
    'hostel.wardenStaffId': stuWardenIdInput,
    'hostel.messType': stuMessTypeInput,
    'hostel.guardianLocalContact': stuHostelGuardianInput,
    'consent.sensitiveDataConsent': stuSensitiveConsentInput,
    'consent.consentText': stuConsentTextInput,
    'social.nationality': stuNationalityInput,
  };
  let registration, formRequest=0;
  function resetRegistration(){
    formRequest++;
    registration?.destroy();
    registration=null;
    saveBtn.disabled=false;
  }
  async function schoolForm(){
    if(studentIdInput.value||modal.classList.contains('hidden'))return;
    const initial=registration?.collect().answers;
    resetRegistration();
    const seq=formRequest;
    saveBtn.disabled=true;
    setModalStatus('Loading registration form...');
    const query=new URLSearchParams({institutionId:stuInstitutionInput.value||institutionSelect.value});
    if(stuCampusInput.value)query.set('campusId',stuCampusInput.value);
    if(stuBoardInput.value)query.set('boardId',stuBoardInput.value);
    try{
      const response=await fetch(window.GGShell.api('/students/field-policy/effective?'+query),{
        cache:'no-store',headers:{Authorization:'Bearer '+window.GGShell.getSessionToken()}
      });
      const out=await response.json();
      if(seq!==formRequest)return;
      if(!out.ok)throw Error();
      if(out.publishedRevision){
        const fields=out.rules.filter(f=>f.stage&&!["identity.bloodGroup","academic.institutionId","academic.campusId","identity.fullName","object"].includes(f.fieldKey));
        registration=window.GGRegistration(modal,document.getElementById('registrationExtra'),out.publishedRevision,fields,registrationBindings,initial);
      }
      setModalStatus('');
      saveBtn.disabled=false;
    }catch{
      if(seq===formRequest)setModalStatus('Cannot load the school form. Check your connection and reopen Add Student.',true);
    }
  }
  function clearModal() {
    resetRegistration();
    modal.querySelectorAll('input, select, textarea').forEach((el) => {
      if (el.id === 'stuActiveInput' || el.id === 'stuSensitiveConsentInput') return;
      if (el.tagName === 'SELECT') el.value = '';
      else el.value = '';
    });
    stuActiveInput.value = 'true';
    stuSensitiveConsentInput.value = '';
    studentIdInput.value = '';
    stuAcademicYearInput.disabled=false;
    stuInstitutionInput.disabled=true;
    stuFatherMobileInput.placeholder=stuMotherMobileInput.placeholder='';
    stuSectionInput.closest('label').hidden=false;
    setWizardStep(1);
    clearModalErrors();
    setModalStatus('');
  }

  function openCreate() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setStatus(msg, true), 'View-only access. You can view students but cannot modify.')) return;
    clearModal();
    modalTitle.textContent = 'Add Student';
    stuCampusInput.disabled = false;
    modal.classList.remove('hidden');
    stuInstitutionInput.value=institutionSelect.value;
    stuCampusInput.value=campusFilter.value||(lookups.campuses.length===1?lookups.campuses[0].id:'');
    stuAcademicYearInput.value=academicYearFilter.value||lookups.academicYears.find(x=>x.isCurrent)?.id||(lookups.academicYears.length===1?lookups.academicYears[0].id:'');
    campusBoards();
    campusClasses();
    schoolForm();
  }

  function openEdit(studentId) {
    const row = rows.find((x) => String(x.studentId) === String(studentId));
    if (!row) return;
    clearModal();
    modalTitle.textContent = 'Edit Student';
    studentIdInput.value = row.studentId || '';
    stuUniqueIdInput.value = row.studentUniqueId || '';
    stuAdmissionNoInput.value = row.admissionNumber || '';
    stuFullNameInput.value = row.fullName || '';
    const parts = String(row.fullName || '').trim().split(/\s+/);
    stuInstitutionInput.value=institutionSelect.value;
    stuFirstNameInput.value = row.firstName || parts.shift() || '';
    stuLastNameInput.value = row.firstName?(row.lastName||''):(parts.pop()||'');
    stuMiddleNameInput.value = row.firstName?(row.middleName||''):parts.join(' ');
    for(const [type,first,last,mobile] of [['FATHER',stuFatherFirstInput,stuFatherLastInput,stuFatherMobileInput],
      ['MOTHER',stuMotherFirstInput,stuMotherLastInput,stuMotherMobileInput]]){
      const parent=row.family?.[type];
      first.value=parent?.first||'';
      last.value=parent?.last||'';
      mobile.placeholder=parent?.mobile||'';
    }
    stuMobileInput.value = row.studentMobile || '';
    stuEmailInput.value = row.studentEmail || '';
    stuGenderInput.value = row.gender || '';
    stuDobInput.value = row.dateOfBirth || '';
    stuCampusInput.value = row.campusId || '';
    stuCampusInput.disabled=true;
    stuAcademicYearInput.disabled=!!row.academicYearId;
    stuAcademicYearInput.value = row.academicYearId || '';
    campusBoards();
    if(row.boardId)stuBoardInput.value=row.boardId;
    campusClasses();
    stuCourseInput.value = row.courseId || '';
    renderSectionOptions();
    if(row.sectionId)stuSectionInput.value = row.sectionId;
    stuRollNoInput.value = row.rollNumber || '';
    stuActiveInput.value = row.isActive ? 'true' : 'false';
    modal.classList.remove('hidden');
  }

  function closeModal() {
    resetRegistration();
    clearModalErrors();
    modal.classList.add('hidden');
  }

  function payload() {
    return {
      revision:rows.find(r=>r.studentId===studentIdInput.value)?.revision,
      studentId: cleanText(studentIdInput.value) || undefined,
      institutionId: cleanText(stuInstitutionInput.value || institutionSelect.value),
      campusId: cleanText(stuCampusInput.value || campusFilter.value) || undefined,
      isActive: toBool(stuActiveInput.value),
      identity: {
        studentUniqueId: cleanText(stuUniqueIdInput.value) || undefined,
        admissionNumber: cleanText(stuAdmissionNoInput.value) || undefined,
        firstName: cleanText(stuFirstNameInput.value),
        middleName: cleanText(stuMiddleNameInput.value) || undefined,
        lastName: cleanText(stuLastNameInput.value) || undefined,
        gender: cleanText(stuGenderInput.value) || undefined,
        dateOfBirth: cleanText(stuDobInput.value) || undefined,
        bloodGroup: cleanText(stuBloodGroupInput.value) || undefined,
        photoUrl: cleanText(stuPhotoUrlInput.value) || undefined,
        studentMobile: cleanText(stuMobileInput.value) || undefined,
        studentEmail: cleanText(stuEmailInput.value) || undefined,
        whatsappNumber: cleanText(stuWhatsappInput.value) || undefined,
        nationality: cleanText(stuNationalityInput.value) || undefined
      },
      governmentIds: {
        aadhaarNumber: cleanText(stuAadhaarInput.value) || undefined,
        aadhaarName: cleanText(stuAadhaarNameInput.value) || undefined,
        aadhaarVerified: toBool(stuAadhaarVerifiedInput.value),
        aadhaarLinkedMobile: cleanText(stuAadhaarMobileInput.value) || undefined,
        pan: cleanText(stuPanInput.value) || undefined,
        passportNumber: cleanText(stuPassportInput.value) || undefined,
        voterId: cleanText(stuVoterInput.value) || undefined
      },
      social: {
        religion: cleanText(stuReligionInput.value) || undefined,
        caste: cleanText(stuCasteInput.value) || undefined,
        category: cleanText(stuCategoryInput.value) || undefined,
        subCaste: cleanText(stuSubCasteInput.value) || undefined,
        minorityStatus: toBool(stuMinorityInput.value),
        economicallyWeakerSection: toBool(stuEwsInput.value),
        disabilityStatus: toBool(stuDisabilityInput.value),
        disabilityType: cleanText(stuDisabilityTypeInput.value) || undefined,
        rteBeneficiary: toBool(stuRteInput.value),
        incomeCertificateNumber: cleanText(stuIncomeCertInput.value) || undefined,
        casteCertificateNumber: cleanText(stuCasteCertInput.value) || undefined
      },
      contact: {
        currentAddressLine1: cleanText(stuCurAddr1Input.value) || undefined,
        currentAddressLine2: cleanText(stuCurAddr2Input.value) || undefined,
        currentCity: cleanText(stuCurCityInput.value) || undefined,
        currentDistrict: cleanText(stuCurDistrictInput.value) || undefined,
        currentState: cleanText(stuCurStateInput.value) || undefined,
        currentPincode: cleanText(stuCurPincodeInput.value) || undefined,
        currentCountry: cleanText(stuCurCountryInput.value) || undefined,
        permanentAddressLine1: cleanText(stuPerAddr1Input.value) || undefined,
        permanentAddressLine2: cleanText(stuPerAddr2Input.value) || undefined,
        permanentCity: cleanText(stuPerCityInput.value) || undefined,
        permanentDistrict: cleanText(stuPerDistrictInput.value) || undefined,
        permanentState: cleanText(stuPerStateInput.value) || undefined,
        permanentPincode: cleanText(stuPerPincodeInput.value) || undefined,
        permanentCountry: cleanText(stuPerCountryInput.value) || undefined
      },
      parents: [
        {
          parentType: 'FATHER',
          firstName: cleanText(stuFatherFirstInput.value) || undefined,
          lastName: cleanText(stuFatherLastInput.value) || undefined,
          mobileNumber: cleanText(stuFatherMobileInput.value) || undefined,
          email: cleanText(stuFatherEmailInput.value) || undefined,
          occupation: cleanText(stuFatherOccInput.value) || undefined,
          employerName: cleanText(stuFatherEmployerInput.value) || undefined,
          qualification: cleanText(stuFatherQualInput.value) || undefined,
          annualIncome: cleanText(stuFatherIncomeInput.value) || undefined,
          aadhaarNumber: cleanText(stuFatherAadhaarInput.value) || undefined,
          pan: cleanText(stuFatherPanInput.value) || undefined
        },
        {
          parentType: 'MOTHER',
          firstName: cleanText(stuMotherFirstInput.value) || undefined,
          lastName: cleanText(stuMotherLastInput.value) || undefined,
          mobileNumber: cleanText(stuMotherMobileInput.value) || undefined,
          email: cleanText(stuMotherEmailInput.value) || undefined,
          occupation: cleanText(stuMotherOccInput.value) || undefined,
          employerName: cleanText(stuMotherEmployerInput.value) || undefined,
          qualification: cleanText(stuMotherQualInput.value) || undefined,
          annualIncome: cleanText(stuMotherIncomeInput.value) || undefined,
          aadhaarNumber: cleanText(stuMotherAadhaarInput.value) || undefined,
          pan: cleanText(stuMotherPanInput.value) || undefined
        }
      ],
      academic: {
        institutionId: cleanText(stuInstitutionInput.value) || undefined,
        campusId: cleanText(stuCampusInput.value) || undefined,
        academicYearId: cleanText(stuAcademicYearInput.value) || undefined,
        boardId: cleanText(stuBoardInput.value) || undefined,
        courseId: cleanText(stuCourseInput.value) || undefined,
        sectionId: cleanText(stuSectionInput.value) || undefined,
        rollNumber: cleanText(stuRollNoInput.value) || undefined,
        admissionDate: cleanText(stuAdmissionDateInput.value) || undefined,
        admissionType: cleanText(stuAdmissionTypeInput.value) || undefined,
        admissionCategory: cleanText(stuAdmissionCategoryInput.value) || undefined,
        previousSchoolName: cleanText(stuPrevSchoolInput.value) || undefined,
        previousSchoolBoard: cleanText(stuPrevBoardInput.value) || undefined,
        tcNumber: cleanText(stuTcNoInput.value) || undefined,
        tcDate: cleanText(stuTcDateInput.value) || undefined,
        previousYearMarksPercent: cleanText(stuPrevMarksInput.value) || undefined,
        stream: cleanText(stuStreamInput.value) || undefined,
        electives: cleanText(stuElectivesInput.value) ? cleanText(stuElectivesInput.value).split(',').map((x) => x.trim()).filter(Boolean) : [],
        mediumOfInstruction: cleanText(stuMediumInput.value) || undefined
      },
      transport: {
        transportRequired: toBool(stuTransportRequiredInput.value),
        routeId: cleanText(stuRouteIdInput.value) || undefined,
        pickupPoint: cleanText(stuPickupInput.value) || undefined,
        dropPoint: cleanText(stuDropInput.value) || undefined,
        busId: cleanText(stuBusIdInput.value) || undefined,
        rfidCardNumber: cleanText(stuRfidInput.value) || undefined,
        commuteType: cleanText(stuCommuteInput.value) || undefined
      },
      health: {
        bloodGroup: cleanText(stuBloodGroupInput.value) || undefined,
        allergies: cleanText(stuAllergiesInput.value) || undefined,
        chronicIllness: cleanText(stuChronicInput.value) || undefined,
        specialNeeds: cleanText(stuSpecialNeedsInput.value) || undefined,
        regularMedication: cleanText(stuMedicationInput.value) || undefined,
        doctorName: cleanText(stuDoctorInput.value) || undefined,
        emergencyContact: cleanText(stuEmergencyContactInput.value) || undefined
      },
      hostel: {
        hostelRequired: toBool(stuHostelRequiredInput.value),
        roomNumber: cleanText(stuRoomNoInput.value) || undefined,
        wardenStaffId: cleanText(stuWardenIdInput.value) || undefined,
        messType: cleanText(stuMessTypeInput.value) || undefined,
        guardianLocalContact: cleanText(stuHostelGuardianInput.value) || undefined
      },
      documents: cleanText(stuDocsNotesInput.value) ? [{ type: 'NOTES', text: cleanText(stuDocsNotesInput.value) }] : [],
      consent: {
        sensitiveDataConsent: toBool(stuSensitiveConsentInput.value),
        consentText: cleanText(stuConsentTextInput.value) || undefined,
        source: 'STUDENT_ADMISSION_FORM'
      }
    };
  }

  async function saveStudent() {
    if (window.GGShell.denyIfReadOnly(!canManage, (msg) => setModalStatus(msg, true), 'View-only access. You can view students but cannot modify.')) return;
    clearModalErrors();
    if (!cleanText(stuFirstNameInput.value)) {
      setWizardStep(1);
      setModalStatus('First name is required.', true);
      return;
    }
    if (!cleanText(stuInstitutionInput.value || institutionSelect.value)) {
      setWizardStep(6);
      setModalStatus('Institution is required.', true);
      return;
    }
    if(saveBtn.disabled)return;
    if(!allocationReady()){
      setWizardStep(6);
      setModalStatus('Choose the campus, academic year, class and any applicable section.',true);
      return;
    }
    for(const mobile of [stuFatherMobileInput,stuMotherMobileInput]){
      if(!validParentMobile(mobile)){
        setWizardStep(5);mobile.focus();setModalStatus('Enter a 10-digit parent mobile number.',true);return;
      }
    }
    const invalid=registration?.invalid();
    if(invalid){
      setWizardStep(Number(invalid.closest('.staff-wizard-step').id.match(/\d+/)[0]));
      invalid.reportValidity();
      return;
    }
    const body = { token: window.GGShell.getSessionToken(), payload: {...payload(),registration:registration?.collect()} };
    setModalStatus('Saving student...');
    saveBtn.disabled=true;
    let out;
    try{out=await window.GGShell.postJson(window.GGShell.api('/students/upsert'), body);}
    catch{setModalStatus('Unable to confirm the save. Refresh the list before trying again.',true);return;}
    finally{saveBtn.disabled=false;}
    if (!out.ok) {
      if(/roll number|academic|class|section|seats/i.test(out.error))setWizardStep(6);
      else if(/parent/i.test(out.error))setWizardStep(5);
      applyModalApiErrors(out);
      setModalStatus(out.error || 'Unable to save student', true);
      return;
    }
    setModalStatus('Student saved.');
    closeModal();
    await loadRows();
  }

  loadBtn.addEventListener('click', async () => {
    page = 1;
    await loadRows();
  });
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
    pageSize = Number(pageSizeInput.value || 10);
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
    await loadLookups();
    stuInstitutionInput.value = institutionSelect.value;
    page = 1;
    await loadRows();
  });
  function campusBoards(){
    const ids=lookups.campuses.find(c=>c.id===stuCampusInput.value)?.boardIds;
    const boards=lookups.boards.filter(b=>!ids||ids.includes(b.id));
    stuBoardInput.replaceChildren(new Option('Select Board',''),...boards.map(b=>new Option(b.name,b.id)));
    if(boards.length===1)stuBoardInput.value=boards[0].id;
  }
  function campusClasses(){
    const previous=stuCourseInput.value,campus=stuCampusInput.value,year=stuAcademicYearInput.value;
    const courses=lookups.courses.filter(c=>!c.offerings||c.offerings.some(o=>(!campus||campus===o.campus)&&(!year||year===o.year)));
    stuCourseInput.replaceChildren(new Option('Select Course',''),...courses.map(c=>new Option(c.name,c.id)));
    if(courses.some(c=>c.id===previous))stuCourseInput.value=previous;
    renderSectionOptions();
  }
  stuCampusInput.addEventListener('change',campusBoards);
  stuCampusInput.addEventListener('change',campusClasses);
  stuAcademicYearInput.addEventListener('change',campusClasses);
  for(const control of [stuInstitutionInput,stuCampusInput,stuBoardInput])control.addEventListener('change',schoolForm);
  stuCourseInput.addEventListener('change', renderSectionOptions);
  addBtn.addEventListener('click', openCreate);
  if (studentsTableViewBtn) studentsTableViewBtn.addEventListener('click', () => {
    preferredResponsiveMode = 'table';
    applyResponsiveViewMode();
  });
  if (studentsCardViewBtn) studentsCardViewBtn.addEventListener('click', () => {
    preferredResponsiveMode = 'card';
    applyResponsiveViewMode();
  });
  closeBtn.addEventListener('click', closeModal);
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
      pendingSensitiveStudentId = '';
      setSensitiveReasonStatus('', false);
      if (sensitiveReasonTextInput) sensitiveReasonTextInput.value = '';
      if (sensitiveReasonModal) sensitiveReasonModal.classList.add('hidden');
    });
  }
  if (sensitiveReasonSubmitBtn) {
    sensitiveReasonSubmitBtn.addEventListener('click', async () => {
      const reasonType = cleanText(sensitiveReasonTypeInput ? sensitiveReasonTypeInput.value : 'ADMISSION_VERIFICATION');
      const reasonDetails = cleanText(sensitiveReasonTextInput ? sensitiveReasonTextInput.value : '');
      if (reasonDetails.length < 8) {
        setSensitiveReasonStatus('Reason details must be at least 8 characters.', true);
        return;
      }
      const reasonText = `${reasonType}: ${reasonDetails}`;
      setSensitiveReasonStatus('', false);
      if (sensitiveReasonModal) sensitiveReasonModal.classList.add('hidden');
      const targetStudentId = pendingSensitiveStudentId;
      pendingSensitiveStudentId = '';
      await viewSensitive(targetStudentId, reasonText);
      if (sensitiveReasonTextInput) sensitiveReasonTextInput.value = '';
    });
  }
  if (sensitiveReasonModal) {
    sensitiveReasonModal.addEventListener('click', (event) => {
      if (event.target === sensitiveReasonModal) {
        pendingSensitiveStudentId = '';
        setSensitiveReasonStatus('', false);
        if (sensitiveReasonTextInput) sensitiveReasonTextInput.value = '';
        sensitiveReasonModal.classList.add('hidden');
      }
    });
  }
  saveBtn.addEventListener('click', saveStudent);
  wizardPrevBtn.addEventListener('click', () => setWizardStep(wizardStep - 1));
  wizardNextBtn.addEventListener('click', () => setWizardStep(wizardStep + 1));
  [stuFirstNameInput, stuMiddleNameInput, stuLastNameInput].forEach((el) => el.addEventListener('input', autoFillFullName));
  window.addEventListener('resize', applyResponsiveViewMode);

  async function recentStudents(){
    const grid=document.getElementById('pageAccessStatus').nextElementSibling;
    grid.style.display='none';
    const panel=document.createElement('article');
    panel.className='dash-card';
    const saved=window.GGShell.savedScreen?.();
    panel.textContent=saved?'My students':'Recent students';
    grid.before(panel);
    window.addEventListener('online',()=>location.reload(),{once:true});
    const cached=saved?{recent:saved.record.classes.flatMap(c=>c.students.map(student=>
      ({...student,label:[student.name,student.roll,c.label].filter(Boolean).join(' / ')})))}:await window.GGSync.read('recent-students');
    if(saved&&!saved.valid()){panel.replaceChildren();return;}
    if (!cached) {panel.textContent='Offline. No recent student page available.';return;}
    const input=document.createElement('input');
    input.placeholder='Search name, roll or class';
    input.setAttribute('aria-label',input.placeholder);
    const list=document.createElement('ul');
    panel.append(input,list);
    input.oninput=()=>{
      list.replaceChildren();
      if(saved&&!saved.valid())return;
      for (const row of cached.recent) {
        const label=typeof row==='string'?row:row.label;
        if(!label.toLowerCase().includes(input.value.toLowerCase()))continue;
        const li=document.createElement('li');
        li.innerHTML=studentLabel(row,label);
        list.append(li);
      }
    };
    input.oninput();
    if(!saved)setTimeout(()=>panel.textContent='Connect to load your student list.',Math.max(0,cached.syncedAt+window.GGSync.ttl-Date.now()));
  }

  (async function boot() {
    await window.GGShell.boot();
    if (window.GGShell.networkUnavailable()) return recentStudents();
    if (!document.getElementById('pageAccessStatus').hidden) return;
    window.addEventListener('offline',recentStudents,{once:true});
    applyResponsiveViewMode();
    moveWizardNavToFooter();
    pageSize = Number(pageSizeInput.value || 10);
    try {
      await loadLookups();
      const deepInstitutionId = cleanText(urlParams.get('institutionId'));
      const currentInstitutionId = cleanText(institutionSelect.value);
      if (deepInstitutionId && lookups.institutions.some((x) => String(x.id || '') === deepInstitutionId)) {
        institutionSelect.value = deepInstitutionId;
        if (deepInstitutionId !== currentInstitutionId) {
          await loadLookups();
        }
      }
      if (!cleanText(institutionSelect.value) && lookups.institutions.length) institutionSelect.value = String(lookups.institutions[0].id || '');
      stuInstitutionInput.value = institutionSelect.value;
      if (!cleanText(stuAcademicYearInput.value)) {
        const current = lookups.academicYears.find((x) => x.isCurrent) || lookups.academicYears[0];
        if (current) stuAcademicYearInput.value = String(current.id || '');
      }
      if(urlParams.has('setupSite')&&[...campusFilter.options].some(o=>o.value===urlParams.get('campusId')))
        campusFilter.value=urlParams.get('campusId');
      await loadRows();
    } catch (err) {
      setStatus(String(err && err.message ? err.message : err || 'Failed to load students'), true);
    }
  })();
})();

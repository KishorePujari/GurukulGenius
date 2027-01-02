(function () {
  'use strict';

  const apiRoot = (window.GG_CONFIG && window.GG_CONFIG.API_V1_ROOT) || '/v1';
  const ENABLE_UI_MODE_TOGGLE = true;
  let paused=new Set();
  let appliedRevision,monitored,recoveryId;
  function recordOutcome(feature,success){
    if(feature!==monitored||!runtimeEnabled(feature)||!runtimeEnabled('diagnostics'))return;
    try{
      const key=window.GGDevice?.key?.();
      if(!key||!localStorage.getItem(key))return;
      const name=key+':outcome';
      const prior=JSON.parse(sessionStorage.getItem(name)||'null');
      if(prior?.revision===appliedRevision&&prior?.recoveryId===recoveryId&&(!prior.success||success))return;
      sessionStorage.setItem(name,JSON.stringify({revision:appliedRevision,recoveryId,feature,success,at:Date.now()}));
      window.dispatchEvent(new Event('gg:issue'));
    }catch{ /* Diagnostics must not block a workflow. */ }
  }
  const runtimeEnabled=feature=>!paused.has(feature);
  async function applyCompatibility(policy,version){
    if(version===contextVersion){
      appliedRevision=policy?.version;
      monitored=undefined;
      recoveryId=undefined;
    }
    if(!policy?.disabled?.length&&!policy?.monitored){
      if(version===contextVersion)paused=new Set(policy===null?
        ['nativeGps','diagnostics','liveTransport','liveInbox','rowSync']:[]);
      return;
    }
    let device={platform:'web'};
    if(window.GG_CONFIG?.nativeApp){
      device={platform:window.webkit?.messageHandlers?.ggSession?'ios':'android'};
      try {
        const details=await window.GGDevice?.compatibility?.();
        if(details?.platform)device=details;
      } catch { /* Older shells can still match platform-wide rules. */ }
    }
    if(version!==contextVersion)return;
    const within=(value,min,max)=>(!min||value>=min)&&(!max||value<=max);
    const matches=r=>
      (r.platform==='all'||r.platform===device.platform) && (r.maker==='all'||r.maker===device.maker) &&
      within(device.os,r.minOS,r.maxOS) && within(device.build,r.minBuild,r.maxBuild);
    paused=new Set(policy.disabled.filter(matches).map(r=>r.feature));
    recoveryId=policy.recovery?.find(matches)?.id;
    if(policy.monitored&&matches(policy.monitored)&&runtimeEnabled(policy.monitored.feature))
      monitored=policy.monitored.feature;
  }

  const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const SOFTWARE_ADMIN_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const INSTITUTION_ADMIN_ROLES = new Set(['CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN', 'PRINCIPAL']);
  const HIGH_INSTITUTION_PROFILE_ROLES = new Set(['CHAIRMAN_FOUNDER', 'SUPER_ADMIN']);
  const POLICY_MODES = ['INHERIT', 'MANDATORY_ON', 'MANDATORY_OFF', 'USER_CONTROLLED'];
  const ATTENDANCE_VIEW_PERMS = ['attendance.view', 'attendance.manage'];
  const ATTENDANCE_MANAGE_PERMS = ['attendance.manage'];
  const NOTICEBOARD_VIEW_PERMS = ['noticeboard.view', 'noticeboard.manage'];
  const NOTICEBOARD_MANAGE_PERMS = ['noticeboard.manage'];

  const ROLE_DISPLAY_MAP = {
    PARENT: 'Parent',
    TEACHER: 'Teacher',
    PRINCIPAL: 'Principal',
    CAMPUS_ADMIN: 'Campus Admin',
    COMPANY_ASSOCIATE: 'Company Associate',
    FEE_COLLECTOR: 'Fee Collector',
    COMPANY_CEO: 'Company CEO',
    CHAIRMAN_FOUNDER: 'Chairman Founder',
    LIBRARIAN: 'Librarian',
    FRONT_DESK: 'Front Desk',
    SUPER_ADMIN: 'Super Admin',
    HOSTEL_WARDEN: 'Hostel Warden',
    SECURITY: 'Security',
    DRIVER: 'Driver',
    ATTENDANT: 'Attendant',
    STUDENT: 'Student',
    USER: 'User',
    HR_ADMIN: 'HR Admin'
  };

  const NAV_ITEMS = [
    {
      group: 'Platform Settings',
      items: [
        { key: 'company_config', href: './company_config.html', label: 'Software Capabilities', roleClass: 'company-admin-only', id: 'navCompanyConfigBtn', icon: '<path d="M12 2a3 3 0 0 1 3 3v1.2a6.8 6.8 0 0 1 1.4.6l.9-.9a2 2 0 1 1 2.8 2.8l-.9.9a6.8 6.8 0 0 1 .6 1.4H21a2 2 0 1 1 0 4h-1.2a6.8 6.8 0 0 1-.6 1.4l.9.9a2 2 0 1 1-2.8 2.8l-.9-.9a6.8 6.8 0 0 1-1.4.6V21a3 3 0 0 1-6 0v-1.2a6.8 6.8 0 0 1-1.4-.6l-.9.9a2 2 0 1 1-2.8-2.8l.9-.9a6.8 6.8 0 0 1-.6-1.4H3a2 2 0 1 1 0-4h1.2a6.8 6.8 0 0 1 .6-1.4l-.9-.9a2 2 0 1 1 2.8-2.8l.9.9a6.8 6.8 0 0 1 1.4-.6V5a3 3 0 0 1 3-3zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/>' },
        { key: 'institution_config', href: './institution_config.html', label: 'Institution Overrides', roleClass: 'company-admin-only', id: 'navInstitutionConfigBtn', icon: '<path d="M4 4h16v16H4zm3 3v10h10V7zm2 2h6v2H9zm0 4h4v2H9z"/>' },


        { key: 'licenses', href: './licenses.html', label: 'Subscriptions', roleClass: 'company-admin-only', icon: '<path d="M2 4h20v16H2zm2 2v3h16V6zm0 6v6h16v-6zm2 2h5v2H6z" fill-rule="evenodd"/>' },
        { key: 'platform_health', href: './platform_health.html', label: 'Platform Health', roleClass: 'company-admin-only', icon: '<path d="M2 11h5l3-8 4 14 2-6h6v2h-5l-3 9-4-13-2 4H2z"/>' },
        { key: 'server_routing', href: './server_routing.html', label: 'Server Routing', roleClass: 'company-admin-only', icon: '<path d="M3 3h18v7H3zm0 11h18v7H3zM5 5v3h3V5zm0 11v3h3v-3z" fill-rule="evenodd"/>' },
        { key: 'capability_registry', href: './capability_registry.html', label: 'Capability Registry', roleClass: 'company-admin-only', icon: '<path d="M5 4h14v4H5zm0 6h14v10H5zm2 2v6h4v-6zm6 0v2h4v-2zm0 4v2h4v-2z"/>' },
        { key: 'capability_features', href: './capability_features.html', label: 'Capability Features', roleClass: 'company-admin-only', icon: '<path d="M4 5h16v3H4zm0 5h16v9H4zm3 2v2h3v-2zm5 0v2h5v-2zm-5 4v2h10v-2z"/>' },
        { key: 'capability_dependencies', href: './capability_dependencies.html', label: 'Capability Dependencies', roleClass: 'company-admin-only', icon: '<path d="M7 7h4v4H7zm6 0h4v4h-4zM7 13h4v4H7zm10-7h1a2 2 0 0 1 2 2v1h-2V8h-1zm1 7h2v1a2 2 0 0 1-2 2h-1v-2h1zM6 17v1H5a2 2 0 0 1-2-2v-1h2v1zm0-11V4h1a2 2 0 0 1 2 2v1H7V6zM12 9h1v2h-1zm0 4h1v2h-1z"/>' },
        { key: 'institution_management', href: './institution_management.html', label: 'Institution Mgmt', roleClass: 'company-admin-only', icon: '<path d="M4 4h16v16H4zm3 3v2h10V7zm0 4v2h10v-2zm0 4v2h6v-2z"/>' },
        { key: 'class_assignment_roles_software', href: './class_assignment_roles_software.html', label: 'Class Roles (Software)', roleClass: 'company-admin-only', icon: '<path d="M4 4h16v4H4zm0 6h10v10H4zm12 0h4v10h-4z"/>' },
        { key: 'rbac_matrix', href: './rbac_matrix.html', label: 'Role Access (Software)', roleClass: 'company-admin-only', icon: '<path d="M12 2 4 6v6c0 5.2 3.4 9.9 8 11 4.6-1.1 8-5.8 8-11V6zm-1 6h2v6h-2zm0 7h2v2h-2z"/>' },
        {
          key: 'masters_data_platform',
          label: 'Master Data',
          icon: '<path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3H4zm0 5h16v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm3 2v2h4v-2zm0 3v2h7v-2z"/>',
          roleClass: 'company-admin-only',
          children: [
            { key: 'boards_master', href: './boards_master.html', label: 'Boards', roleClass: 'company-admin-only', icon: '<path d="M4 5h16v3H4zm0 5h16v9H4zm3 2v5h2v-5zm4 0v5h2v-5z"/>' },
            { key: 'countries_master', href: './countries_master.html', label: 'Countries', roleClass: 'company-admin-only', icon: '<path d="M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9zm-1 2.1v3.2a14 14 0 0 1-3.7-.8A7 7 0 0 1 11 5.1zm2 13.8v-3.3a14 14 0 0 1 3.8.8A7 7 0 0 1 13 18.9z"/>' },
            { key: 'states_master', href: './states_master.html', label: 'States', roleClass: 'company-admin-only', icon: '<path d="M5 5h14v14H5zm3 3h8v2H8zm0 4h6v2H8z"/>' },
            { key: 'qualifications_master', href: './qualifications_master.html', label: 'Qualifications', roleClass: 'company-admin-only', icon: '<path d="m12 3 9 5-9 5-9-5zm-6 7.5 6 3.3 6-3.3V14l-6 3.3L6 14z"/>' },
            { key: 'departments_master', href: './departments_master.html', label: 'Departments', roleClass: 'company-admin-only', icon: '<path d="M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z"/>' },
            { key: 'designations_master', href: './designations_master.html', label: 'Designations', roleClass: 'company-admin-only', icon: '<path d="M12 2a5 5 0 0 1 5 5v2h1a2 2 0 0 1 2 2v9H4v-9a2 2 0 0 1 2-2h1V7a5 5 0 0 1 5-5zm-3 7h6V7a3 3 0 1 0-6 0z"/>' },
            { key: 'roles_master', href: './roles_master.html', label: 'Roles', roleClass: 'company-admin-only', icon: '<path d="M12 2 4 6v6c0 5.2 3.4 9.9 8 11 4.6-1.1 8-5.8 8-11V6zm-1 7h2v5h-2zm0 6h2v2h-2z"/>' }
          ]
        }
      ]
    },
    { group: 'Operations', items: [{ key: 'dashboard', href: './dashboard.html', label: 'Home', icon: '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.8v-5.3a2.2 2.2 0 0 0-4.4 0V21H5a1 1 0 0 1-1-1z"/>' }, { key: 'homework_parent', href: './homework_parent.html', label: 'Homework', icon: '<path d="M6 3h9l5 5v13H6zm8 1.5V9h4.5M9 13h8v2H9zm0 4h6v2H9z"/>' }, { key: 'circulars_feed', href: './circulars_feed.html', label: 'Circulars', icon: '<path d="M3 5h18v2H3zm0 5h18v2H3zm0 5h12v2H3z"/>' }, { key: 'notice_board', href: './notice_board.html', label: 'Notice Board', icon: '<path d="M5 4h14v16H5zm3 3h8v2H8zm0 4h8v2H8zm0 4h5v2H8z"/>' }, { key: 'attendance_parent', href: './attendance_parent.html', label: 'Attendance', icon: '<path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.3 0-8 2.1-8 4.5V21h16v-2.5c0-2.4-3.7-4.5-8-4.5z"/>' }, { key: 'leaves_root', href: './attendance_leaves.html?mode=requester', label: 'Leaves', icon: '<path d="M6 3h12a2 2 0 0 1 2 2v14l-4-2-4 2-4-2-4 2V5a2 2 0 0 1 2-2zm2 4v2h8V7zm0 4v2h6v-2z"/>' }] },
    {
      group: 'Operations',
      items: [
        { key: 'manage_homework', href: './manage_homework.html', label: 'Manage Homework', icon: '<path d="M6 3h9l5 5v13H6zm8 1.5V9h4.5M9 13h8v2H9zm0 4h6v2H9z"/>' },
        { key: 'manage_circulars', href: './manage_circulars.html', label: 'Manage Circulars', icon: '<path d="M3 5h18v2H3zm0 5h18v2H3zm0 5h12v2H3z"/>' },
        { key: 'manage_notice_board', href: './manage_notice_board.html', label: 'Manage Notice Board', icon: '<path d="M5 4h14v16H5zm3 3h8v2H8zm0 4h8v2H8zm0 4h5v2H8z"/>' },
        { key: 'invitations', href: './invitations.html', label: 'User Invitations', icon: '<path d="M2 4h20v16H2zm2 2 8 6 8-6H4zm16 3-8 6-8-6v9h16z" fill-rule="evenodd"/>' },
        {
          key: 'attendance_suite',
          label: 'Attendance',
          icon: '<path d="M7 2v2H5a2 2 0 0 0-2 2v13a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2zm11 8H6v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1z"/>',
          children: [
            { key: 'attendance_take', href: './attendance_take.html', label: 'Take Attendance', icon: '<path d="M9 2h6v2H9zM4 6h16v14H4zm3 3v2h10V9zm0 4v2h6v-2z"/>' },
            { key: 'attendance_review', href: './attendance_review.html', label: 'Attendance Review', icon: '<path d="M4 5h16v3H4zm0 5h16v11H4zm3 2v7h10v-7zm2 2h6v3H9z"/>' },
            { key: 'attendance_leaves', href: './attendance_leaves.html', label: 'Student Leave Requests', icon: '<path d="M12 2 3 7v5c0 5.2 3.4 9.9 9 11 5.6-1.1 9-5.8 9-11V7zm-1 6h2v5h-2zm0 6h2v2h-2z"/>' }
          ]
        },
        { key: 'library', href: './library.html', label: 'Library', icon: '<path d="M2 4h4v16H2zm6 0h4v16H8zm5 2 4-1 5 14-4 1z"/>' },
        { key: 'manage_library', href: './manage_library.html', label: 'Manage Library', icon: '<path d="M2 4h4v16H2zm6 0h4v16H8zm5 2 4-1 5 14-4 1z"/>' },
        { key: 'admissions', href: './admissions.html', label: 'Admissions', icon: '<path d="M8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3M0 21v-2c0-6 16-6 16 0v2zm19-16h2v3h3v2h-3v3h-2v-3h-3V8h3z"/>' },
        { key: 'student_lifecycle', href: './student_lifecycle.html', label: 'Student Lifecycle', icon: '<path d="M3 6h13V2l6 5-6 5V8H3zm18 10H8v-4l-6 5 6 5v-4h13z"/>' },
        { key: 'exams_dashboard', href: './exams_dashboard.html', label: 'Exams & Results', icon: '<path d="M5 2h14v20H5zM7 4v16h10V4zm2 3h6v2H9zm0 4h6v2H9zm0 4h4v2H9z" fill-rule="evenodd"/>' },
        { key: 'manage_exams', href: './manage_exams.html', label: 'Manage Exams', icon: '<path d="M5 2h14v20H5zM7 4v16h10V4zm2 3h6v2H9zm0 4h6v2H9zm0 4h4v2H9z" fill-rule="evenodd"/>' },
        { key: 'marks_entry', href: './marks_entry.html', label: 'Marks Entry', icon: '<path d="M5 2h14v20H5zM7 4v16h10V4zm2 3h6v2H9zm0 4h6v2H9zm0 4h4v2H9z" fill-rule="evenodd"/>' },
        { key: 'exam_reports', href: './exam_reports.html', label: 'Exam Reports', icon: '<path d="M5 2h14v20H5zM7 4v16h10V4zm2 3h6v2H9zm0 4h6v2H9zm0 4h4v2H9z" fill-rule="evenodd"/>' },
        { key: 'timetable', href: './timetable.html', label: 'My Timetable', icon: '<path d="M4 4h3V2h2v2h6V2h2v2h3v17H4zm2 5v10h12V9zm2 2h3v3H8zm5 0h3v3h-3zM8 15h3v2H8z" fill-rule="evenodd"/>' },
        { key: 'academic_calendar', href: './academic_calendar.html', label: 'Calendar', icon: '<path d="M4 4h3V2h2v2h6V2h2v2h3v17H4zm2 5v10h12V9zm2 2h3v3H8zm5 0h3v3h-3zM8 15h3v2H8z" fill-rule="evenodd"/>' },
        { key: 'manage_academic_calendar', href: './manage_academic_calendar.html', label: 'Manage Calendar', icon: '<path d="M4 4h3V2h2v2h6V2h2v2h3v17H4zm2 5v10h12V9zm2 2h3v3H8zm5 0h3v3h-3zM8 15h3v2H8z" fill-rule="evenodd"/>' },
        { key: 'manage_timetable', href: './manage_timetable.html', label: 'Manage Timetable', icon: '<path d="M4 4h3V2h2v2h6V2h2v2h3v17H4zm2 5v10h12V9zm2 2h3v3H8zm5 0h3v3h-3zM8 15h3v2H8z" fill-rule="evenodd"/>' },
        { key: 'teacher_substitutions', href: './teacher_substitutions.html', label: 'Teacher Substitutions', icon: '<path d="M4 4h3V2h2v2h6V2h2v2h3v17H4zm2 5v10h12V9zm2 2h3v3H8zm5 0h3v3h-3zM8 15h3v2H8z" fill-rule="evenodd"/>' },
      ]
    },
    {
      group: 'Operations',
      items: [
        { key:'surveys',href:'./surveys.html',label:'Surveys',icon:'<path d="M3 3h18v18H3zm2 2v14h14V5zm2 3h2v8H7zm4 3h2v5h-2zm4-4h2v9h-2z"/>' },
        { key:'accreditation',href:'./accreditation.html',label:'Accreditation',icon:'<path d="M5 2h14v15H5zm2 2v11h10V4zm1 5 1.5-1.5 2 2 3-3L16 8l-4.5 4.5zM8 18h8v5l-4-2-4 2z"/>' },
        { key:'governance',href:'./governance.html',label:'Governance',icon:'<path d="M12 2 3 6v6c0 5 5 9 9 10 4-1 9-5 9-10V6zm-2 15-4-4 1.5-1.5L10 14l6-6 1.5 1.5z"/>' },
        { key:'executive',href:'./executive.html',label:'Executive Dashboard',icon:'<path d="M3 3h8v10H3zm10 0h8v6h-8zm0 8h8v10h-8zM3 15h8v6H3z"/>' },
        { key:'giving',href:'./giving.html',label:'Giving & Impact',icon:'<path d="M12 21 3 12C-2 6 6 0 12 6c6-6 14 0 9 6z"/>' },
        { key:'alumni',href:'./alumni.html',label:'Alumni & Careers',icon:'<path d="M12 2L1 8l11 6 9-5v7h2V8L12 2zM5 12v6q7 6 14 0v-6l-7 4z"/>' },
        { key:'support',href:'./support.html',label:'Support Tickets',icon:'<path d="M3 4h18v14H9l-6 4V4zm2 2v12l3-2h11V6H5zm3 3h8v2H8zm0 4h5v2H8z" fill-rule="evenodd"/>' },
        { key:'lms',href:'./lms.html',label:'Learning',icon:'<path d="M2 5q5-2 9 0v15q-4-2-9 0zm11 0q4-2 9 0v15q-5-2-9 0z"/>' },
        { key:'planning',href:'./academic_planning.html',label:'Academic Planning',icon:'<path d="M3 3h8v18H3zm10 0h8v18h-8zM5 6v2h4V6zm10 0v2h4V6zm0 4v2h4v-2z" fill-rule="evenodd"/>' },
        { key:'hostel',href:'./hostel.html',label:'Hostel',icon:'<path d="M3 3h3v10h15v-2a4 4 0 0 0-4-4h-5v5H7V9a2 2 0 1 1 4 0v3H7v1H6v2h15v5h-2v-3H5v3H3z"/>' },
        { key:'school_health',href:'./school_health.html',label:'School Health',icon:'<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>' },
        { key:'visitor',href:'./visitor.html',label:'Campus Security',icon:'<path d="M12 2 3 6v6q0 6 9 10 9-4 9-10V6zm0 3 6 3v4q0 4-6 7-6-3-6-7V8zm-1 8-2-2-1 1 3 3 5-5-1-1z"/>' },
        { key:'facilities',href:'./facilities.html',label:'Facilities',icon:'<path d="M3 3h12v6h6v12H3zm3 4h3V5H6zm5 0h2V5h-2zm-5 5h3V9H6zm5 0h2V9h-2zm5 2h3v-3h-3zm-7 5h3v-5H9z"/>' },
        { key:'fixed_assets',href:'./fixed_assets.html',label:'Fixed Assets',icon:'<path d="M3 3h18v18H3zm2 2v14h14V5zm2 2h2v10H7zm4 0h1v10h-1zm3 0h3v10h-3z"/>' },
        { key:'school_store',href:'./school_store.html',label:'School Store',icon:'<path d="M4 3h16l3 7-2 2v9H3v-9l-2-2zm1 10v6h4v-6zm6 0v6h8v-6z"/>' },
        { key:'procurement',href:'./procurement.html',label:'Procurement & Inventory',icon:'<path d="M2 6 12 1l10 5v12l-10 5-10-5zm3 1 7 3.5L19 7l-7-3.5zm-1 2v8l7 3.5v-8zm16 0-7 3.5v8l7-3.5z"/>' },
        { key:'staff_attendance',href:'./staff_attendance.html',label:'Employee Attendance',icon:'<path d="M3 4h18v17H3zm2 5v10h14V9zm3 4 3 3 5-5-1-1-4 4-2-2z"/>' },
        { key:'my_payslips',href:'./my_payslips.html',label:'My Payslips',icon:'<path d="M5 3h14v18H5zm2 4v2h10V7zm0 5v2h10v-2z"/>' },
        { key: 'fees_collections', href: './fees_collections.html', label: 'Fees', icon: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5zm2.5.5v1h13V8zm0 3v5h13v-5z"/>' }
      ]
    },
    {
      group: 'Settings',
      items: [
        { key: 'campus_management', href: './campus_management.html', label: 'Campus Management', roleClass: 'admin-access-only', icon: '<path d="M3 19h18v2H3zm2-2V8l4-3 4 3v9H5zm10 0v-6l3-2 3 2v6z"/>' },
        { key: 'academic_years_master', href: './academic_years_master.html', label: 'Academic Year Management', roleClass: 'admin-access-only', icon: '<path d="M5 4h2V2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2zm0 5v9h14V9z"/>' },
        {key:'registration_designer',href:'./registration_designer.html',label:'Registration Settings',icon:'<path d="M4 3h16v18H4zm2 2v14h12V5zm2 2h8v2H8zm0 4h8v2H8zm0 4h5v2H8z" fill-rule="evenodd"/>'},
        { key: 'students', href: './students.html', label: 'Students', icon: '<path d="M16 13c2 0 3.5-1.6 3.5-3.5S18 6 16 6s-3.5 1.6-3.5 3.5S14 13 16 13zm-8 0c2 0 3.5-1.6 3.5-3.5S10 6 8 6 4.5 7.6 4.5 9.5 6 13 8 13zm0 2c-2.8 0-5 1.7-5 3.8V21h10v-2.2C13 16.7 10.8 15 8 15zm8 0c-.9 0-1.8.2-2.5.5 1.2.8 2 2 2 3.3V21H21v-2.2c0-2.1-2.2-3.8-5-3.8z"/>' },
            { key: 'salary_settings', href: './salary_settings.html', label: 'Salary Settings', icon: '<path d="M5 8h14v8H5zM4 6h16v2H4zm0 10h16v2H4z"/>' },
            { key: 'payroll_processing', href: './payroll_processing.html', label: 'Payroll Processing', icon: '<path d="M5 4h14v16H5zm3 4h8v2H8zm0 4h8v2H8z"/>' },
        { key: 'staff_settings', href: './staff_settings.html', label: 'Employee Management', icon: '<path d="M16 13c2 0 3.5-1.6 3.5-3.5S18 6 16 6s-3.5 1.6-3.5 3.5S14 13 16 13zm-8 0c2 0 3.5-1.6 3.5-3.5S10 6 8 6 4.5 7.6 4.5 9.5 6 13 8 13zm0 2c-2.8 0-5 1.7-5 3.8V21h10v-2.2C13 16.7 10.8 15 8 15zm8 0c-.9 0-1.8.2-2.5.5 1.2.8 2 2 2 3.3V21H21v-2.2c0-2.1-2.2-3.8-5-3.8z"/>' },
        { key: 'workflow_approvals', href: './workflow_approvals.html', label: 'Workflow Approvals', icon: '<path d="M12 3 3 7v5c0 5.2 3.4 9.9 9 11 5.6-1.1 9-5.8 9-11V7zm-1 5h2v5h-2zm0 6h2v2h-2z"/>' },
        { key: 'leave_policy', href: './leave_policy.html', label: 'Leave Policy', icon: '<path d="M7 2v2H5a2 2 0 0 0-2 2v13a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2zm11 8H6v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1z"/>' },
        {
          key: 'finance_payroll',
          label: 'Finance',
          icon: '<path d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm3 1v10h12V7zm2 2h8v2H8zm0 4h5v2H8z"/>',
          children: [
            { key:'finance_dashboard',href:'./finance_dashboard.html',label:'Reconciliation',icon:'<path d="M3 20h18v2H3zm2-9h3v7H5zm6-7h3v14h-3zm6 4h3v10h-3z"/>' },
            { key:'expense_books',href:'./expense_books.html',label:'Expenses & Ledgers',icon:'<path d="M3 20h18v2H3zm2-9h3v7H5zm6-7h3v14h-3zm6 4h3v10h-3z"/>' },
            { key: 'payment_accounts', href: './payment_accounts.html', label: 'Payment Accounts', icon: '<path d="M12 2 2 7v2h20V7zM4 10h3v8H4zm7 0h3v8h-3zm7 0h3v8h-3zM2 19h20v3H2z"/>' },
          ]
        }
      ]
    },
    {
      group: 'Insights',
      items: [
        { key: 'attendance_compliance', href: './attendance_compliance.html', label: 'Attendance Compliance', roleClass: 'admin-access-only', icon: '<path d="M4 19h16v2H4zM6 17V9h2v8zm5 0V5h2v12zm5 0v-6h2v6z"/>' },
        { key: 'circular_compliance', href: './circular_compliance.html', label: 'Circular Compliance', roleClass: 'admin-access-only', icon: '<path d="M4 5h16v3H4zm0 5h16v11H4zm3 2v7h2v-7zm4 0v7h2v-7zm4 0v7h2v-7z"/>' },
        { key: 'attendance_reports', href: './attendance_reports.html', label: 'Attendance Reports', roleClass: 'admin-access-only', icon: '<path d="M4 5h16v3H4zm0 5h16v11H4zm3 2v7h2v-7zm4 2v5h2v-5zm4-3v8h2v-8z"/>' },
        { key: 'attendance_corrections', href: './attendance_corrections.html', label: 'Attendance Corrections', roleClass: 'admin-access-only', icon: '<path d="M11 4h2v4h-2zm-5.7 3.3 1.4-1.4L9.5 8.7 8.1 10zm11.4 0L15.9 10l-1.4-1.3 2.8-2.8zM4 11h4v2H4zm12 0h4v2h-4zM8.1 16l1.4 1.3-2.8 2.8-1.4-1.4zm7.8 0 2.8 2.7-1.4 1.4-2.8-2.8zM12 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm-1 2h2v3h-2zm0 4h2v2h-2z"/>' }
      ]
    },
    {
      group: 'Settings',
      items: [
        {
          key: 'access_control',
          label: 'Access Control',
          icon: '<path d="M12 2 4 6v6c0 5.2 3.4 9.9 8 11 4.6-1.1 8-5.8 8-11V6zm0 3.1L18 7.2V12c0 4.2-2.6 8.1-6 9.2-3.4-1.1-6-5-6-9.2V7.2zM11 10h2v6h-2zm0 7h2v2h-2z"/>',
          roleClass: 'institution-capability-only',
          children: [
            { key: 'class_assignment_roles_institution', href: './class_assignment_roles_institution.html', label: 'Class Roles (Institution)', roleClass: 'institution-capability-only', icon: '<path d="M3 6h18v3H3zm0 5h18v9H3zm4 2h4v2H7zm6 0h4v2h-4z"/>' },
            { key: 'rbac_matrix_institution', href: './rbac_matrix_institution.html', label: 'Role Access (Institution)', roleClass: 'admin-access-only', icon: '<path d="M12 2 4 6v6c0 5.2 3.4 9.9 8 11 4.6-1.1 8-5.8 8-11V6zm-1 6h2v6h-2zm0 7h2v2h-2z"/>' },
            { key: 'users', href: './users.html', label: 'Users', roleClass: 'admin-access-only', icon: '<path d="M16 13c2 0 3.5-1.6 3.5-3.5S18 6 16 6s-3.5 1.6-3.5 3.5S14 13 16 13zm-8 0c2 0 3.5-1.6 3.5-3.5S10 6 8 6 4.5 7.6 4.5 9.5 6 13 8 13zm0 2c-2.8 0-5 1.7-5 3.8V21h10v-2.2C13 16.7 10.8 15 8 15zm8 0c-.9 0-1.8.2-2.5.5 1.2.8 2 2 2 3.3V21H21v-2.2c0-2.1-2.2-3.8-5-3.8z"/>' },
            { key: 'user_access_overrides', href: './user_access_overrides.html', label: 'User Overrides', roleClass: 'admin-access-only', icon: '<path d="M12 4a4 4 0 1 1-4 4 4 4 0 0 1 4-4zm-7 14c0-3.3 3.1-5 7-5s7 1.7 7 5v2H5z"/>' },
            { key: 'access_audit', href: './access_audit.html', label: 'Access Audit', roleClass: 'admin-access-only', icon: '<path d="M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9zm1 5v5.2l3.2 1.9-1 1.7-4.2-2.5V8z"/>' },
            // DEV_ONLY
            { key: 'access_debug', href: './access_debug.html', label: 'Access Debug', roleClass: 'admin-access-only', icon: '<path d="M7 3h10v3h3v15H4V6h3zm1 5v2h8V8zm0 4v2h8v-2z"/>' }
            // END_DEV_ONLY
          ]
        },
        { key: 'courses_master', href: './courses_master.html', label: 'Courses', roleClass: 'admin-access-only', icon: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5a2.5 2.5 0 0 0-2.5-2.5H6.5A2.5 2.5 0 0 0 4 18.5zm2.5-.5A.5.5 0 0 0 6 5.5V16a3.9 3.9 0 0 1 1.5-.3H18V5z"/>' },
        { key: 'class_sections', href: './class_sections.html', label: 'Classes & Sections', roleClass: 'admin-access-only', icon: '<path d="M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z"/>' },
        { key: 'subjects_master', href: './subjects_master.html', label: 'Subjects', roleClass: 'admin-access-only', icon: '<path d="M4 6h16v12H4zm2 2v8h12V8zm2 2h8v2H8z"/>' },
        { key: 'attendance_policy', href: './attendance_policy.html', label: 'Attendance Policy', roleClass: 'admin-access-only', icon: '<path d="M12 2a3 3 0 0 1 3 3v1.2a6.8 6.8 0 0 1 1.4.6l.9-.9a2 2 0 1 1 2.8 2.8l-.9.9a6.8 6.8 0 0 1 .6 1.4H21a2 2 0 1 1 0 4h-1.2a6.8 6.8 0 0 1-.6 1.4l.9.9a2 2 0 1 1-2.8 2.8l-.9-.9a6.8 6.8 0 0 1-1.4.6V21a3 3 0 1 1-6 0v-1.2a6.8 6.8 0 0 1-1.4-.6l-.9.9a2 2 0 1 1-2.8-2.8l.9-.9a6.8 6.8 0 0 1-.6-1.4H3a2 2 0 1 1 0-4h1.2a6.8 6.8 0 0 1 .6-1.4l-.9-.9a2 2 0 1 1 2.8-2.8l.9.9a6.8 6.8 0 0 1 1.4-.6V5a3 3 0 0 1 3-3zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/>' }
      ]
    },
    {
      group: 'Operations',
      items: [
        { key: 'transport', href: './transport.html', label: 'Transport', icon: '<path d="M5 16a2 2 0 0 1-2-2v-3.5A4.5 4.5 0 0 1 7.5 6h6A4.5 4.5 0 0 1 18 10.5V14a2 2 0 0 1-2 2h-1.5v2H9v-2zm1-2h9v-3.5A2.5 2.5 0 0 0 12.5 8h-6A2.5 2.5 0 0 0 4 10.5V14zM7.5 20a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm8 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/>' },
        { key: 'notifications_communication', href: './notifications_communication.html', label: 'Communication', icon: '<path d="M12 22a2.5 2.5 0 0 0 2.4-2h-4.8A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 1 0-14 0v5L3 18v1h18v-1z"/>' }
      ]
    },
    {
      group: 'My Space',
      items: [
        { key: 'personal_settings', href: './personal_settings.html', label: 'Personal Settings', icon: '<path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.3 0-8 2.1-8 4.5V21h16v-2.5c0-2.4-3.7-4.5-8-4.5z"/>' }
      ]
    }
  ];

  // Descendants inherit the platform boundary, including future nested menus.
  function platformTree(items) {
    return items.flatMap(item => [item.key, ...platformTree(item.children || [])]);
  }
  const platformKeys = new Set(['registration_templates','onboarding','readiness',...platformTree(NAV_ITEMS.find(group => group.group === 'Platform Settings').items)]);
  const onlineAdminKeys = new Set([...platformKeys,'registration_designer','campus_management','academic_years_master']);
  function platformPage() {
    return onlineAdminKeys.has(state.activeNavKey) || onlineAdminKeys.has(location.pathname.split('/').pop().replace(/\.html$/, ''));
  }

  const MENU_GROUPS = {
    'My Space':['personal_settings','my_payslips','support','surveys','alumni'],
    Academics:['class_sections','manage_homework','exams_dashboard','manage_exams','marks_entry','exam_reports','timetable','academic_calendar','manage_academic_calendar','manage_timetable','teacher_substitutions','planning','lms','library','manage_library'],
    Communication:['notifications_communication','manage_circulars','manage_notice_board'],
    People:['students','admissions','student_lifecycle','invitations'],
    'Human Resources':['staff_settings','staff_attendance','leave_policy','workflow_approvals','salary_settings','payroll_processing'],
    Finance:['fees_collections','finance_payroll','giving'],
    Insights:['executive','governance','accreditation','attendance_compliance','attendance_reports','circular_compliance']
  };
  const menuGroup=new Map(Object.entries(MENU_GROUPS).flatMap(([heading,keys])=>keys.map(key=>[key,heading])));

  const GROUP_ICON_MAP = {
    Academics:'<path d="M1 8l11-5 11 5-11 5zM5 12l7 3 7-3v5l-7 4-7-4z"/>',
    Communication:'<path d="M3 4h18v13H9l-6 4z"/>',
    People:'<path d="M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M1 21v-3q8-9 16 0v3zM16 5a3 3 0 0 1 0 6zM17 14q6 1 6 7h-4q0-5-2-7"/>',
    'Human Resources':'<path d="M3 7h18v14H3zM8 3h8v3H8z"/>',
    Finance:'<path d="M2 9l10-6 10 6v1H2zM4 12h3v7H4zm7 0h2v7h-2zm6 0h3v7h-3zM2 20h20v2H2z"/>',
    Pinned:'<path d="M12 2l3 7 8 1-6 5 2 7-7-4-7 4 2-7-6-5 8-1z"/>',
    'Platform Settings': '<path d="M12 2a3 3 0 0 1 3 3v1.2a6.8 6.8 0 0 1 1.4.6l.9-.9a2 2 0 1 1 2.8 2.8l-.9.9a6.8 6.8 0 0 1 .6 1.4H21a2 2 0 1 1 0 4h-1.2a6.8 6.8 0 0 1-.6 1.4l.9.9a2 2 0 1 1-2.8 2.8l-.9-.9a6.8 6.8 0 0 1-1.4.6V21a3 3 0 0 1-6 0v-1.2a6.8 6.8 0 0 1-1.4-.6l-.9.9a2 2 0 1 1-2.8-2.8l.9-.9a6.8 6.8 0 0 1-.6-1.4H3a2 2 0 1 1 0-4h1.2a6.8 6.8 0 0 1 .6-1.4l-.9-.9a2 2 0 1 1 2.8-2.8l.9.9a6.8 6.8 0 0 1 1.4-.6V5a3 3 0 0 1 3-3zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/>',
    Settings: '<path d="M4 4h16v16H4zm3 3v2h10V7zm0 4v2h10v-2zm0 4v2h6v-2z"/>',
    Operations: '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.8v-5.3a2.2 2.2 0 0 0-4.4 0V21H5a1 1 0 0 1-1-1z"/>',
    Insights: '<path d="M4 19h16v2H4zM6 17V9h2v8zm5 0V5h2v12zm5 0v-6h2v6z"/>',
    'My Space': '<path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.3 0-8 2.1-8 4.5V21h16v-2.5c0-2.4-3.7-4.5-8-4.5z"/>'
  };

  const GROUP_ORDER = ['My Space','Academics','Communication','Operations','People','Human Resources','Finance','Insights','Settings','Platform Settings'];

  const GROUP_ITEM_ORDER = {
    Operations: ['dashboard', 'homework_parent', 'circulars_feed', 'notice_board', 'attendance_parent', 'manage_homework', 'manage_circulars', 'manage_notice_board', 'invitations', 'attendance_suite', 'exams_dashboard', 'manage_exams', 'marks_entry', 'exam_reports', 'timetable', 'academic_calendar', 'manage_academic_calendar', 'manage_timetable', 'teacher_substitutions', 'staff_attendance','my_payslips','fees_collections', 'transport', 'notifications_communication'],
    Insights: ['attendance_compliance', 'circular_compliance', 'attendance_review', 'attendance_reports', 'attendance_corrections', 'access_audit'],
    Settings: ['students', 'staff_settings', 'class_assignment_roles_institution', 'access_control', 'courses_master', 'subjects_master', 'attendance_policy', 'leave_policy', 'finance_payroll', 'workflow_approvals'],
    'My Space': ['personal_settings'],
    'Platform Settings': ['company_config', 'institution_config', 'onboarding', 'readiness', 'licenses', 'server_routing', 'platform_health', 'capability_registry', 'capability_features', 'capability_dependencies', 'institution_management', 'campus_management', 'class_assignment_roles_software', 'rbac_matrix', 'access_audit', 'masters_data_platform']
  };

  const CHILD_ITEM_ORDER = {
    masters_data_platform: ['boards_master', 'countries_master', 'states_master', 'qualifications_master', 'departments_master', 'designations_master', 'roles_master'],
    access_control: ['users', 'user_access_overrides', 'rbac_matrix_institution', 'class_assignment_roles_institution', 'access_audit',
      // DEV_ONLY
      'access_debug'
      // END_DEV_ONLY
    ],
    attendance_suite: ['attendance_take', 'attendance_review', 'attendance_leaves'],
    finance_payroll: ['finance_dashboard','expense_books','payment_accounts']
  };


  const NAV_PERMISSION_RULES = {
    class_sections: { anyOf: ['academics.view', 'academics.manage'] },
    attendance: { anyOf: ATTENDANCE_VIEW_PERMS },
    dashboard: { anyOf: ['dashboard.view', 'dashboard.manage'] },
    // Account self-service uses the verified session, not staff administration permissions.
    personal_settings: { anyOf: [] },

    homework_parent: { anyOf: ['homework.view', 'homework.manage'] },
    manage_homework: { anyOf: ['homework.manage'] },

    circulars_feed: { anyOf: ['circular.view', 'circular.manage'] },
    circular_detail: { anyOf: ['circular.view', 'circular.manage'] },
    manage_circulars: { anyOf: ['circular.manage'] },
    circular_compliance: { anyOf: ['circular.manage'] },
    notice_board: { anyOf: NOTICEBOARD_VIEW_PERMS },
    manage_notice_board: { anyOf: NOTICEBOARD_MANAGE_PERMS },
    invitations: { anyOf: ['invitations.view','invitations.manage'] },

    attendance_parent: { anyOf: ATTENDANCE_VIEW_PERMS },
    leaves_root: { anyOf: ATTENDANCE_VIEW_PERMS },
    attendance_take: { anyOf: ATTENDANCE_MANAGE_PERMS },
    attendance_review: { anyOf: ATTENDANCE_VIEW_PERMS },
    attendance_leaves: { anyOf: ATTENDANCE_VIEW_PERMS },
    attendance_compliance: { anyOf: ATTENDANCE_VIEW_PERMS },
    attendance_reports: { anyOf: ATTENDANCE_VIEW_PERMS },
    attendance_corrections: { anyOf: ATTENDANCE_MANAGE_PERMS },
    attendance_policy: { anyOf: ATTENDANCE_MANAGE_PERMS },

    students: { anyOf: ['students.view', 'students.manage'] },
    registration_templates: { anyOf: ['students.manage'] },
    registration_designer: { anyOf: ['students.manage','students.view','hr.manage','hr.view'] },
    admissions: { anyOf: ['admissions.view','admissions.manage','admissions.approve'] },
    library: { anyOf: ['library.view'] },
    manage_library: { anyOf: ['library.manage'] },
    student_lifecycle: { anyOf: ['students.promote','certificates.manage'] },
    staff_settings: { anyOf: ['hr.view', 'hr.manage'] },
    workflow_approvals: { anyOf: ['hr.manage'] },
    leave_policy: { anyOf: ['hr.view', 'hr.manage'] },

    payment_accounts:{anyOf:['fees.accounts.manage']},
    finance_dashboard:{anyOf:['fees.finance.view']},
    expense_books:{anyOf:['fees.books.view']},
    procurement:{anyOf:['procurement.view']},
    school_store:{anyOf:['store.view']},
    fixed_assets:{anyOf:['assets.view']},
    surveys:{anyOf:['surveys.view']},
    accreditation:{anyOf:['accreditation.view']},
    governance:{anyOf:['governance.view']},
    facilities:{anyOf:['facilities.view']},
    executive:{anyOf:['dashboard.executive.view']},
    alumni:{anyOf:['alumni.view']},
    giving:{anyOf:['giving.view']},
    support:{anyOf:['support.ticket.view']},
    lms:{anyOf:['lms.view']},
    planning:{anyOf:['planning.view']},
    hostel:{anyOf:['hostel.view']},
    school_health:{anyOf:['health.view']},
    visitor:{anyOf:['visitor.view']},
    salary_settings:{anyOf:['payroll.settings.manage']},
    payroll_processing:{anyOf:['payroll.process','payroll.publish']},
    staff_attendance:{anyOf:['staff.attendance.manage']},
    my_payslips:{anyOf:['payslip.self.view']},

    users: { anyOf: ['users.view', 'users.manage'] },
    user_access_overrides: { anyOf: ['functionality.override'] },
    rbac_matrix_institution: { anyOf: ['rbac.manage'] },
    class_assignment_roles_institution: { anyOf: ['class_roles.institution.manage', 'academics.manage'] },
    access_audit: { anyOf: ['access.audit.view', 'audit.view','access_control.manage'] },
    // DEV_ONLY
    access_debug: { anyOf: ['access.debug.view', 'users.manage', 'rbac.manage'] },
    // END_DEV_ONLY

    courses_master: { anyOf: ['courses.manage', 'academics.manage', 'academics.view', 'masters.manage', 'masters.view', 'access_control.manage'] },
    subjects_master: { anyOf: ['subjects.manage', 'academics.manage', 'academics.view', 'masters.manage', 'masters.view', 'access_control.manage'] },
    exams_dashboard: { anyOf: ['exams.view'] },
    manage_exams: { anyOf: ['exams.manage'] },
    marks_entry: { anyOf: ['exams.marks.entry'] },
    exam_reports: { anyOf: ['exams.report'] },
    timetable: { anyOf: ['timetable.view'] },
    academic_calendar: { anyOf: ['timetable.view'] },
    manage_academic_calendar: { anyOf: ['timetable.manage'] },
    manage_timetable: { anyOf: ['timetable.manage'] },
    teacher_substitutions: { anyOf: ['timetable.manage'] },

    fees_collections: { anyOf: ['fees.view', 'fees.manage', 'fees.plan.manage', 'fees.collect', 'fees.discount.request', 'fees.discount.review', 'fees.refund', 'fees.reconcile', 'fees.report.view','fees.credit.manage','fees.cancel','fees.refund.approve'] },
    transport: { anyOf: ['transport.view', 'transport.manage'] },
    notifications_communication: { anyOf: ['communication.view', 'communication.send', 'notifications.view', 'notifications.manage'] },

    onboarding: { anyOf: ['onboarding.manage', 'institution.manage', 'campus.manage', 'users.manage'] },
    licenses: { anyOf: ['licenses.manage'] },
    server_routing: { anyOf: ['capability.software.manage'] },
    platform_health: { anyOf: ['capability.software.manage'] },
    company_config: { anyOf: ['capability.software.manage', 'feature_flags.manage'] },
    institution_config: { anyOf: ['capability.institution.manage', 'feature_flags.manage'] },
    capability_registry: { anyOf: ['capability.registry.manage', 'capability.software.manage'] },
    capability_features: { anyOf: ['capability.features.manage', 'capability.software.manage'] },
    capability_dependencies: { anyOf: ['capability.dependencies.manage', 'capability.software.manage'] },
    institution_management: { anyOf: ['institution.manage', 'institution.read'] },
    campus_management: { anyOf: ['campus.manage', 'campus.read'] },
    class_assignment_roles_software: { anyOf: ['class_roles.software.manage', 'capability.software.manage'] },
    rbac_matrix: { anyOf: ['rbac.manage'] },
    boards_master: { anyOf: ['masters.manage', 'masters.view'] },
    countries_master: { anyOf: ['masters.manage', 'masters.view'] },
    states_master: { anyOf: ['masters.manage', 'masters.view'] },
    academic_years_master: { anyOf: ['masters.manage', 'masters.view'] },
    qualifications_master: { anyOf: ['masters.manage', 'masters.view'] },
    departments_master: { anyOf: ['masters.manage', 'masters.view'] },
    designations_master: { anyOf: ['masters.manage', 'masters.view'] },
    roles_master: { anyOf: ['masters.manage', 'masters.view'] }
  };
  const NAV_FEATURE_RULES = {
    exams_dashboard: ['EXAMS_MANAGEMENT'],
    manage_exams: ['EXAMS_MANAGEMENT'],
    marks_entry: ['EXAMS_MANAGEMENT'],
    exam_reports: ['EXAMS_MANAGEMENT'],
    campus_management: ['CAMPUS_MANAGEMENT'],
    timetable: ['TIMETABLE'], academic_calendar: ['TIMETABLE'], manage_academic_calendar: ['TIMETABLE'],
    manage_timetable: ['TIMETABLE'], teacher_substitutions: ['TIMETABLE'],
    licenses: ['LICENSE_MANAGEMENT'],
    invitations: ['USER_INVITATIONS','USERS_MANAGEMENT'],
    onboarding: ['INSTITUTION_ONBOARDING', 'INSTITUTION_MANAGEMENT', 'CAMPUS_MANAGEMENT', 'USERS_MANAGEMENT'],
    class_sections: ['ACADEMICS_MANAGEMENT'],
    courses_master: ['ACADEMICS_MANAGEMENT'],
    subjects_master: ['ACADEMICS_MANAGEMENT'],
    users: ['USERS_MANAGEMENT'],
    user_access_overrides: ['USER_ACCESS_OVERRIDES'],
    rbac_matrix: ['ROLE_ACCESS_CONTROL'],
    rbac_matrix_institution: ['ROLE_ACCESS_CONTROL'],
    notifications_communication: ['COMMUNICATION_CENTER', 'NOTIFICATIONS_CENTER'],
    students: ['STUDENT_MANAGEMENT'],
    registration_templates: ['STUDENT_MANAGEMENT'],
    admissions: ['STUDENT_MANAGEMENT','ADMISSIONS'],
    library: ['LIBRARY_MANAGEMENT'],
    manage_library: ['LIBRARY_MANAGEMENT'],
    student_lifecycle: ['STUDENT_MANAGEMENT'],
    staff_settings: ['STAFF_MANAGEMENT'],
    workflow_approvals: ['WORKFLOW_APPROVALS'],
    leave_policy: ['LEAVE_POLICY_MANAGEMENT'],
    salary_settings:['PAYROLL_MANAGEMENT'],payroll_processing:['PAYROLL_MANAGEMENT'],
    my_payslips:['PAYROLL_MANAGEMENT'],staff_attendance:['STAFF_MANAGEMENT'],
    payment_accounts: ['FEES_MANAGEMENT'],
    finance_dashboard: ['FEES_MANAGEMENT'],
    expense_books: ['FEES_MANAGEMENT'],
    procurement:['PROCUREMENT'],
    school_store:['SCHOOL_STORE'],
    fixed_assets:['FIXED_ASSETS'],
    surveys:['SURVEYS'],
    accreditation:['ACCREDITATION'],
    governance:['GOVERNANCE'],
    facilities:['FACILITIES'],
    executive:['EXECUTIVE_DASHBOARD'],
    alumni:['ALUMNI'],
    giving:['GIVING'],
    support:['SUPPORT_TICKETING'],
    lms:['LMS'],
    planning:['ACADEMIC_PLANNING'],
    hostel:['HOSTEL'],
    school_health:['HEALTH_RECORDS'],
    visitor:['VISITOR_MANAGEMENT'],
    fees_collections: ['FEES_MANAGEMENT'],
    transport: ['TRANSPORT_MANAGEMENT'],
    dashboard: ['DASHBOARD'],
    homework_parent: ['HOMEWORK'],
    manage_homework: ['HOMEWORK'],
    circulars_feed: ['CIRCULARS'],
    circular_detail: ['CIRCULARS'],
    manage_circulars: ['CIRCULARS'],
    circular_compliance: ['CIRCULARS'],
    notice_board: ['DIGITAL_NOTICE_BOARD'],
    manage_notice_board: ['DIGITAL_NOTICE_BOARD'],
    attendance_parent: ['ATTENDANCE_PARENT_VIEW', 'ATTENDANCE_MANAGEMENT'],
    leaves_root: ['ATTENDANCE_LEAVES', 'ATTENDANCE_MANAGEMENT'],
    attendance_take: ['ATTENDANCE_TAKE', 'ATTENDANCE_MANAGEMENT'],
    attendance_review: ['ATTENDANCE_REVIEW', 'ATTENDANCE_MANAGEMENT'],
    attendance_leaves: ['ATTENDANCE_LEAVES', 'ATTENDANCE_MANAGEMENT'],
    attendance_compliance: ['ATTENDANCE_COMPLIANCE', 'ATTENDANCE_MANAGEMENT'],
    attendance_reports: ['ATTENDANCE_REVIEW', 'ATTENDANCE_MANAGEMENT'],
    attendance_corrections: ['ATTENDANCE_REVIEW', 'ATTENDANCE_MANAGEMENT'],
    attendance_policy: ['ATTENDANCE_POLICY', 'ATTENDANCE_MANAGEMENT']
  };

  // Menu discovery is narrower than direct access (e.g. a family's own application).
  const familyMenu = new Set([
    'dashboard','homework_parent','circulars_feed','notice_board','attendance_parent',
    'leaves_root','academic_calendar','fees_collections','transport','notifications_communication',
    'exams_dashboard','timetable','planning','lms','library','personal_settings','support',
    'surveys','alumni','hostel','school_health','school_store','visitor'
  ]);
  const primaryPage = {
    PARENT:'attendance_parent', STUDENT:'attendance_parent', TEACHER:'attendance_take',
    DRIVER:'transport', ATTENDANT:'transport', SECURITY:'visitor', FRONT_DESK:'admissions',
    LIBRARIAN:'manage_library', HR_ADMIN:'staff_settings', HOSTEL_WARDEN:'hostel',
    FEE_COLLECTOR:'fees_collections', ACCOUNTANT:'fees_collections', FINANCE_ADMIN:'fees_collections',
    HEALTH_OFFICER:'school_health', HEALTH_ADMIN:'school_health', TECHNICIAN:'facilities',
    STORE_MANAGER:'school_store', VENDOR:'school_store', ALUMNI_COORDINATOR:'alumni', ALUMNI_USER:'alumni'
  };

  let el = {};

  function collectElements() {
    el = {
      message: document.getElementById('message'),
      activeContextCard: document.getElementById('activeContextCard'),
      profileSelect: document.getElementById('profileSelect'),
      wardSelect: document.getElementById('wardSelect'),
      refreshContextBtn: document.getElementById('refreshContextBtn'),
      themeToggleBtn: document.getElementById('themeToggleBtn'),
      uiModeToggleBtn: document.getElementById('uiModeToggleBtn'),
      logoutBtn: document.getElementById('logoutBtn'),
      sidebarLogoImg: document.getElementById('sidebarLogoImg'),
      sidebarBrandName: document.getElementById('sidebarBrandName'),
      waitOverlay: document.getElementById('waitOverlay'),
      waitTitle: document.getElementById('waitTitle'),
      waitText: document.getElementById('waitText'),
      dashShell: document.querySelector('.dash-shell'),
      dashSidebar: document.querySelector('.dash-sidebar'),
      navToggleBtn: document.getElementById('navToggleBtn'),
      navBackdrop: document.getElementById('navBackdrop'),
      mobileMenuBtn: document.getElementById('mobileMenuBtn'),
      userAvatarBtn: document.getElementById('userAvatarBtn'),
      navCompanyConfigBtn: document.getElementById('navCompanyConfigBtn'),
      navInstitutionConfigBtn: document.getElementById('navInstitutionConfigBtn'),
      botNudge: document.getElementById('botNudge'),
      botNudgeTryBtn: document.getElementById('botNudgeTryBtn'),
      botNudgeCloseBtn: document.getElementById('botNudgeCloseBtn'),
      botLauncher: document.getElementById('botLauncher'),
      botPanel: document.getElementById('botPanel'),
      botCloseBtn: document.getElementById('botCloseBtn'),
      botMessages: document.getElementById('botMessages'),
      botForm: document.getElementById('botForm'),
      botInput: document.getElementById('botInput'),
      appErrorOverlay: document.getElementById('appErrorOverlay'),
      appErrorTitle: document.getElementById('appErrorTitle'),
      appErrorText: document.getElementById('appErrorText'),
      appErrorCloseBtn: document.getElementById('appErrorCloseBtn'),
      appErrorOkBtn: document.getElementById('appErrorOkBtn'),
      demoSessionBanner: document.getElementById('demoSessionBanner'),
      demoBannerRole: document.getElementById('demoBannerRole'),
      demoSwitchRoleBtn: document.getElementById('demoSwitchRoleBtn'),
      demoResetBtn: document.getElementById('demoResetBtn'),
      demoExitBtn: document.getElementById('demoExitBtn')
    };
  }

  const state = {
    sessionToken: '',
    navPinned: false,
    suppressSelectChange: false,
    navOpen: false,
    navSections: {},
    theme: 'light',
    uiMode: 'accessible',
    activeProfile: null,
    activePermissions: [],
    activeFeatureFlags: {},
    permissionsLoaded: false,
    profiles: [],
    wards: [],
    activeWardId: '',
    activeNavKey: 'dashboard',
    bound: false,
    isDemo: false,
    demoRoleCode: '',
    demoRoleName: ''
  };

  const pushRegistrationState = {
    inFlight: false
  };

  function api(path) {
    return `${apiRoot}${path}`;
  }

  function fileAttributes(raw,school,image=false,version='') {
    const value=String(raw || '');
    const path=value.match(/\/uploads\/(?:student-photos|staff-photos|staff-documents|attendance-leave-docs|homework-answers|homework-attachments|notice-attachments|circular-attachments)\/[a-z0-9_.-]+$/i)?.[0];
    const quote=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
    if (path) return (image?'':'href="#" ')+ 'data-private-file="'+quote(path)+'" data-school="'+quote(school||state.activeProfile?.tenantId||'')+'"'+
      (image&&version?' data-photo-version="'+quote(version)+'"':'');
    if (!/^(https?:\/\/|\.\/?|\/[^/])/i.test(value) && !(image && /^data:image\/(png|jpeg|webp|gif);base64,/i.test(value))) return '';
    return (image?'src':'href')+'="'+quote(value)+'"';
  }

  async function readPrivate(element,photoVersion) {
    const token=state.sessionToken;
    const {privateFile:path,school:institutionId}=element.dataset;
    const request=direct=>fetch(api('/files/read'),{
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({institutionId,path,thumbnail:element.tagName==='IMG',direct,photoVersion}),cache:'no-store',redirect:'error'
    });
    let response=await request(!window.GG_CONFIG?.nativeApp);
    if(response.ok&&response.headers.get('content-type')?.startsWith('application/json')){
      const {url}=await response.json();
      try{
        if(!url?.startsWith('https://'))throw Error();
        response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'});
        if(!response.ok)throw Error();
      }catch{response=await request(false);}
    }
    if (!response.ok) throw new Error('File unavailable');
    const blob=await response.blob();
    if (token!==state.sessionToken || element.dataset.privateFile!==path || element.dataset.school!==institutionId) return;
    return blob;
  }

  const pendingPhotos=new Map();
  async function thumbnail(img){
    const sync=window.GGSync,p=state.activeProfile;
    const {privateFile:path,school,photoVersion:version}=img.dataset;
    if(!sync?.nativeRecords||!sync.identity()||!p||p.tenantId!==school||p.roleCode.startsWith('COMPANY_')||
      !/^\/uploads\/(student|staff)-photos\//.test(path)||!/^[-a-f0-9]{36}$/.test(version))return readPrivate(img);
    const owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    const valid=()=>owner===sync.identity()&&epoch===localStorage.getItem('gg_read_epoch')&&
      p===state.activeProfile&&state.sessionToken;
    const resource='feed:photo:'+path;
    const key=JSON.stringify([owner,epoch,resource,version]);
    if(!pendingPhotos.has(key)){
      const task=(async()=>{
        const previous=await sync.read(resource);
        if(!valid())return;
        if(previous?.version===version&&previous.expires>Date.now()&&previous.syncedAt<=Date.now()&&
          typeof previous.data==='string'&&previous.data.length<=131072){
          return new Blob([Uint8Array.from(atob(previous.data),c=>c.charCodeAt(0))],{type:'image/jpeg'});
        }
        if(!navigator.onLine||savedScreen)return;
        const blob=await readPrivate(img,version);
        if(!valid()||blob?.type!=='image/jpeg'||blob.size>98304)return;
        const bytes=new Uint8Array(await blob.arrayBuffer());
        let binary='';
        for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
        if(!valid())return;
        const ttl=sync.academicLifetime(p);
        if(ttl>0)await sync.write(resource,{version,data:btoa(binary),expires:Date.now()+ttl},ttl).catch(()=>{});
        if(valid())return blob;
      })().finally(()=>pendingPhotos.delete(key));
      pendingPhotos.set(key,task);
    }
    const result=await pendingPhotos.get(key);
    if(valid()&&path===img.dataset.privateFile&&version===img.dataset.photoVersion&&school===img.dataset.school)return result;
  }

  async function preparePhotos(classes){
    const sync=window.GGSync;
    if(!sync?.nativeRecords||!navigator.onLine||navigator.connection?.saveData||!canSync('attendance_take'))return;
    const owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch'),school=state.activeProfile?.tenantId;
    const jobs=classes.flatMap(c=>c.students.filter(s=>s.photo&&s.photoVersion));
    let remaining=48;
    async function worker(){
      while(jobs.length&&remaining>0&&!document.hidden&&navigator.onLine){
        const {photo:privateFile,photoVersion}=jobs.shift();
        const existing=await sync.read('feed:photo:'+privateFile);
        if(!owner||owner!==sync.identity()||epoch!==localStorage.getItem('gg_read_epoch')||!canSync('attendance_take'))return;
        if(existing?.version===photoVersion&&existing.expires>Date.now())continue;
        if(remaining--<=0)return;
        await thumbnail({tagName:'IMG',dataset:{school,privateFile,photoVersion}}).catch(()=>{});
      }
    }
    await Promise.all([worker(),worker()]);
  }
  async function previewPhoto(img) {
    try {
      const blob=await thumbnail(img);
      if (!blob || !img.isConnected || !/^image\/(png|jpeg|gif|webp)$/.test(blob.type)) return;
      const url=URL.createObjectURL(blob);
      const release=()=>URL.revokeObjectURL(url);
      img.addEventListener('load',release,{once:true});
      img.addEventListener('error',release,{once:true});
      img.src=url;
    } catch { /* Leave the photo placeholder in place. */ }
  }

  function setPhoto(img,value,school,version) {
    const template=document.createElement('template');
    template.innerHTML='<img '+fileAttributes(value,school,true,version)+'>';
    const photo=template.content.firstChild;
    img.removeAttribute('data-private-file');
    img.removeAttribute('data-photo-version');
    img.src=photo.getAttribute('src') || './assets/brand/logo-mark-64.png';
    if (photo.dataset.privateFile) {
      Object.assign(img.dataset,photo.dataset);
      previewPhoto(img);
    }
  }

  if (typeof MutationObserver!=='undefined' && typeof IntersectionObserver!=='undefined') {
    const visible=new IntersectionObserver(entries=>entries.forEach(entry=>{
      if (entry.isIntersecting) {
        visible.unobserve(entry.target);
        previewPhoto(entry.target);
      }
    }));
    new MutationObserver(records=>records.forEach(record=>{
      for (const node of record.addedNodes) {
        if (node.matches?.('img[data-private-file]')) visible.observe(node);
        node.querySelectorAll?.('img[data-private-file]').forEach(img=>visible.observe(img));
      }
      for (const node of record.removedNodes) {
        if (node.matches?.('img[data-private-file]')) visible.unobserve(node);
        node.querySelectorAll?.('img[data-private-file]').forEach(img=>visible.unobserve(img));
      }
    })).observe(document.documentElement,{childList:true,subtree:true});
  }
  async function downloadPrivate(event) {
    const link=event.target.closest?.('a[data-private-file]');
    if (!link) return;
    event.preventDefault();
    try {
      const path=link.dataset.privateFile;
      const screen=savedScreen;
      const answer=routeName()==='homework_detail'&&path.startsWith('/uploads/homework-answers/')&&
        state.activeProfile?.roleCode==='TEACHER'&&link.dataset.school===state.activeProfile.tenantId;
      const switched=screen?.transport;
      const work=answer&&screen?.record.rows[0];
      const attempt=work?.review?.submissions.find(s=>s.submission_id===link.dataset.submissionId&&s.submission_file_url===path);
      if(switched&&(!attempt||work.id!==new URLSearchParams(location.search).get('id')||
          work.editor?.profileId!==state.activeProfile.profileId||work.workCampus!==screen.campusId))throw Error();
      const request=attempt&&{homeworkId:work.id,campusId:work.workCampus,revision:work.workRevision,
        studentId:attempt.student_id,submissionId:attempt.submission_id,version:attempt.attempt_version};
      const store=answer&&window.GGData&&privateView('manage_homework','answer:'+
        (request?JSON.stringify([switched?.scope,request]):path));
      const current=()=>store.valid()&&link.isConnected&&(!screen||screen.valid()&&screen===savedScreen&&
        (!work||work===screen.record.rows[0]));
      if(store){
        const copy=await store.read().catch(()=>null);
        if(!current())return;
        let row=copy?.value;
        if(!await window.GGData.intact(row,current)){
          if(!current())return;
          row=null;
          if(switched){
            const media=await switched.answer(request);
            if(!current())return;
            row={id:work.id,revision:crypto.randomUUID()};
            await window.GGData.provision([row],[{id:work.id,media}],current,Date.now());
            if(!row.file||!current())throw Error();
            await store.save(row);
          }
        }
        if(!current())return;
        if(row){
          const host=document.createElement('div');
          link.after(host);
          window.GGData.attachment(host,row,()=>{},'Open saved answer',{valid:current});
          host.querySelector('button')?.click();
          return;
        }
      }
      if(screen?.transport)throw Error('Requires the selected school session.');
      const blob=await readPrivate(link);
      if (!blob) return;
      if(store&&blob.size<=8388608&&current()){
        const row={id:path,revision:crypto.randomUUID()};
        try{
          const url=await new Promise((resolve,reject)=>{
            const reader=new FileReader();
            reader.onload=()=>resolve(reader.result);
            reader.onerror=reject;
            reader.readAsDataURL(blob);
          });
          await window.GGData.provision([row],[{id:path,media:url}],current,Date.now());
          if(row.file&&current())await store.save(row);
        }catch{ /* Storage pressure must not prevent an authorized download. */ }
      }
      if(store&&!current())return;
      const download=document.createElement('a');
      download.href=URL.createObjectURL(blob);
      download.download='attachment.'+link.dataset.privateFile.split('.').pop();
      download.click();
      setTimeout(()=>URL.revokeObjectURL(download.href),30000);
    } catch { showErrorDialog('This file is unavailable or you no longer have access.'); }
  }

  function toRoleDisplayName(roleCode) {
    const raw = String(roleCode || '').trim();
    const key = raw.toUpperCase();
    if (!key) return '-';
    if (ROLE_DISPLAY_MAP[key]) return ROLE_DISPLAY_MAP[key];
    return key
      .split('_')
      .filter(Boolean)
      .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
      .join(' ');
  }

  function roleLabel(profile) {
    const explicit = String(profile?.roleName || profile?.role_name || '').trim();
    return explicit || toRoleDisplayName(profile?.roleCode);
  }

  function normalizeRoleCode(raw) {
    return String(raw || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function currentRoleCode() {
    return normalizeRoleCode(state.activeProfile?.roleCode);
  }

  function isWardAwareRole(roleCode) {
    const role = normalizeRoleCode(roleCode);
    return role === 'PARENT' || role === 'STUDENT';
  }

  function getActiveWardRecord() {
    const activeWardId = String(state.activeWardId || '').trim();
    if (!activeWardId) return null;
    return (Array.isArray(state.wards) ? state.wards : []).find(
      (row) => String(row.studentId || '').trim() === activeWardId
    ) || null;
  }

  function emitWardChanged() {
    invalidateReads();
    window.dispatchEvent(new CustomEvent('gg:ward-changed', {
      detail: {
        wardId: String(state.activeWardId || ''),
        ward: getActiveWardRecord(),
        wards: Array.isArray(state.wards) ? state.wards.slice() : []
      }
    }));
  }

  function renderWardSelect() {
    if (!el.wardSelect) return;
    const wards = Array.isArray(state.wards) ? state.wards : [];
    const canShow = isWardAwareRole(currentRoleCode()) && wards.length > 0;
    el.wardSelect.classList.toggle('hidden', !canShow || wards.length===1);
    el.wardSelect.innerHTML = '';
    if (!canShow) return;

    const wardIds = wards.map((row) => String(row.studentId || '').trim()).filter(Boolean);
    if (!wardIds.includes(String(state.activeWardId || '').trim())) {
      state.activeWardId = wardIds[0] || '';
    }

    const names = wards.map(row => String(row.fullName || row.studentName || '').trim());
    wards.forEach((row, index) => {
      const option = document.createElement('option');
      const wardId = String(row.studentId || '').trim();
      const wardName = names[index] || `Student ${index + 1}`;
      const duplicate = names.indexOf(wardName) !== names.lastIndexOf(wardName);
      const wardMeta = duplicate && row.admissionNumber ? ` • ${row.admissionNumber}` : '';
      option.value = wardId;
      option.textContent = `${wardName}${wardMeta}`;
      if (wardId === state.activeWardId) option.selected = true;
      el.wardSelect.appendChild(option);
    });
  }

  async function hydrateWards(activeProfile) {
    const version=contextVersion;
    state.wards = [];
    state.activeWardId = '';
    if (!isWardAwareRole(activeProfile?.roleCode)) {
      renderWardSelect();
      emitWardChanged();
      return;
    }
    const institutionId = String(activeProfile?.tenantId || '').trim();
    if (!institutionId || !state.sessionToken) {
      renderWardSelect();
      emitWardChanged();
      return;
    }
    const wardModule = {support:'support',lms:'lms',planning:'planning',hostel:'hostel',school_health:'school-health',visitor:'visitor',school_store:'store/distribution',fees_collections:'fees',exams_dashboard:'exams',timetable:'timetable',
      academic_calendar:'timetable',library:'library',transport:'transport'}[state.activeNavKey];
    const out = wardModule
      ? await fetch(api('/'+wardModule+'/wards'), {
        method:'POST', headers:{Authorization:'Bearer '+state.sessionToken,'Content-Type':'application/json'},
        body:JSON.stringify({institutionId,manage:false})
      }).then(response=>response.json()).catch(()=>null)
      : await fetch(api('/enrollment/wards'),{
        method:'POST',headers:{Authorization:'Bearer '+state.sessionToken,'Content-Type':'application/json'},
        body:JSON.stringify({institutionId}),cache:'no-store'
      }).then(response=>response.json()).catch(()=>null);
    if(version!==contextVersion||activeProfile?.profileId!==state.activeProfile?.profileId)return;
    if (out && out.ok !== false && Array.isArray(out.wards)) {
      state.wards = [...new Map(out.wards.filter(row=>row?.studentId).map(row=>[row.studentId,row])).values()];
    }
    const persistedKey = `gg_active_ward_${institutionId}_${activeProfile.profileId}`;
    let persistedWardId = '';
    try {
      persistedWardId = String(localStorage.getItem(persistedKey) || '').trim();
    } catch (_err) {
      persistedWardId = '';
    }
    const validIds = state.wards.map((row) => String(row.studentId || '').trim()).filter(Boolean);
    state.activeWardId = validIds.includes(persistedWardId) ? persistedWardId : (validIds[0] || '');
    if(out?.ok!==false && Array.isArray(out?.wards))
      localStorage.setItem(persistedKey,state.activeWardId);
    renderWardSelect();
    emitWardChanged();
    if (validIds.length) {
      setMessage('');
    } else {
      setMessage(out?.wards?'No child linked. Contact your school.':'Unable to load children. Please refresh.');
    }
  }

  function syncDemoSessionBanner() {
    const banner = el.demoSessionBanner;
    if (!(banner instanceof HTMLElement)) return;
    banner.classList.toggle('hidden', !state.isDemo);
    if (!state.isDemo) return;
    if (el.demoBannerRole) {
      const roleText = String(state.demoRoleName || toRoleDisplayName(state.demoRoleCode || currentRoleCode()) || 'Demo Role').trim();
      el.demoBannerRole.textContent = roleText;
    }
  }

  function iconSvg(path) {
    return `<svg class="nav-ico" viewBox="0 0 24 24">${path}</svg>`;
  }

  function escapeAttr(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function hasActiveChild(item, activeNavKey) {
    if (!Array.isArray(item?.children)) return false;
    return item.children.some((child) => String(child.key || '') === String(activeNavKey || ''));
  }

  function sectionStorageKey(){
    const p=state.activeProfile;
    return ['gg_nav_sections',p?.tenantId,p?.campusId,p?.profileId,p?.roleCode].join(':');
  }

  function readNavSections() {
    try {
      const parsed = JSON.parse(localStorage.getItem(sectionStorageKey()) || '{}');
      if (!parsed || typeof parsed !== 'object') return {};
      return parsed;
    } catch (_err) {
      return {};
    }
  }

  function saveNavSections() {
    try {
      localStorage.setItem(sectionStorageKey(), JSON.stringify(state.navSections || {}));
    } catch (_err) {
      // ignore
    }
  }

  function roleGates(role){
    const company=SOFTWARE_ADMIN_ROLES.has(role),institution=INSTITUTION_ADMIN_ROLES.has(role);
    return {
      'company-admin-only':company,'institution-admin-only':institution,
      'institution-capability-only':company||HIGH_INSTITUTION_PROFILE_ROLES.has(role),
      'campus-profile-only':company||HIGH_INSTITUTION_PROFILE_ROLES.has(role),
      'admin-access-only':company||institution
    };
  }

  function navigationFor(role){
    const gates=roleGates(role);
    const seen=new Set(),groups=new Map(),rootItems=[];
    const root=new Set(['dashboard','homework_parent','attendance_parent','leaves_root','circulars_feed','notice_board','academic_calendar']);
    const family=isWardAwareRole(role);
    const primary=primaryPage[role];
    const selfServiceFacilities=role!=='TECHNICIAN'&&!getCurrentPermissionSet().has('facilities.manage');
    if(family){
      root.add('transport');
      root.add('fees_collections');
      root.add('notifications_communication');
    }
    const homeworkManager=!family&&isItemAllowedByPermission({key:'manage_homework'});
    if(homeworkManager)root.add('manage_homework');
    function visible(item){
      if(item.key==='manage_circulars'||item.key==='circular_compliance')return null;
      if(family&&!familyMenu.has(item.key))return null;
      if(!family&&item.key==='attendance_parent')return null;
      if(item.key==='homework_parent'&&(homeworkManager||role==='HR_ADMIN'))return null;
      if(item.key==='attendance_policy'&&role==='TEACHER')return null;
      if(item.key==='manage_homework')item={...item,label:'Homework'};
      if(!item.key||seen.has(item.key)||(item.roleClass&&!gates[item.roleClass])||!isItemAllowedByPermission(item))return null;
      seen.add(item.key);
      if(!item.children){
        if(family){
          const label={visitor:'Student pickup',planning:'Syllabus & progress',notifications_communication:'Alerts'}[item.key];
          if(label)return {...item,label};
        }
        if(item.key===primary){
          rootItems.push(item);
          return null;
        }
        if(role==='CAMPUS_ADMIN'){
          const label={campus_management:'My Campuses',academic_years_master:'Academic Years'}[item.key];
          if(label)return {...item,label};
        }
        return item;
      }
      const children=item.children.map(visible).filter(Boolean);
      if(children.length===1)return {...children[0],icon:children[0].icon||item.icon};
      return children.length?{...item,children}:null;
    }
    for(const group of NAV_ITEMS)for(const source of group.items){
      const item=visible(source);
      if(!item)continue;
      if(root.has(item.key)){rootItems.push(item);continue;}
      const maintenance=item.key==='facilities'&&selfServiceFacilities;
      const heading=maintenance?'My Space':menuGroup.get(item.key)||(family?'My Space':group.group);
      if(!groups.has(heading))groups.set(heading,[]);
      groups.get(heading).push(maintenance?{...item,label:'Maintenance requests'}:item);
    }
    if(!family&&primary)rootItems.sort((a,b)=>{
      const rank=key=>key==='dashboard'?0:key===primary?1:2;
      return rank(a.key)-rank(b.key);
    });
    const mergedGroups=Array.from(groups,([heading,items])=>({heading,items}));
    const destinations=[...rootItems,...mergedGroups.flatMap(g=>g.items.flatMap(i=>i.children||[i]))];
    return {mergedGroups,rootItems,destinations};
  }

  function normalizePermissionCode(value) {
    return String(value || '').trim().toLowerCase();
  }

  function normalizeFeatureCode(value) {
    return String(value || '').trim().toUpperCase();
  }

  function normalizeFeatureFlags(raw) {
    const out = {};
    if (Array.isArray(raw)) {
      raw.forEach((row) => {
        if (!row || typeof row !== 'object') return;
        const code = normalizeFeatureCode(row.featureCode || row.feature_code || row.code);
        if (!code) return;
        const enabled =
          Boolean(row.effectiveEnabled) ||
          Boolean(row.isEnabled) ||
          Boolean(row.is_enabled) ||
          Boolean(row.enabled) ||
          String(row.status || '').toUpperCase() === 'ENABLED' ||
          String(row.effectiveStatus || '').toUpperCase() === 'ENABLED';
        out[code] = {
          enabled,
          effectiveEnabled: enabled
        };
      });
      return out;
    }
    if (raw && typeof raw === 'object') {
      Object.keys(raw).forEach((key) => {
        const code = normalizeFeatureCode(key);
        if (!code) return;
        const value = raw[key];
        if (value && typeof value === 'object') {
          const enabled =
            Boolean(value.effectiveEnabled) ||
            Boolean(value.isEnabled) ||
            Boolean(value.is_enabled) ||
            Boolean(value.enabled) ||
            String(value.status || '').toUpperCase() === 'ENABLED' ||
            String(value.effectiveStatus || '').toUpperCase() === 'ENABLED';
          out[code] = {
            enabled,
            effectiveEnabled: enabled
          };
        } else {
          const isEnabled =
            value === true ||
            String(value || '').toUpperCase() === 'ENABLED' ||
            String(value || '').toUpperCase() === 'TRUE' ||
            String(value || '').toUpperCase() === '1';
          out[code] = { enabled: isEnabled, effectiveEnabled: isEnabled };
        }
      });
    }
    return out;
  }

  function getCurrentPermissionSet() {
    return new Set(state.permissionsLoaded ? state.activePermissions : []);
  }

  function isFeatureEnabled(raw) {
    if (raw === true) return true;
    if (raw === false || raw == null) return false;
    if (typeof raw === 'object') {
      if (raw.effectiveEnabled === true) return true;
      if (raw.enabled === true) return true;
      if (raw.value === true) return true;
      if (String(raw.status || '').toUpperCase() === 'ENABLED') return true;
      if (String(raw.effectiveStatus || '').toUpperCase() === 'ENABLED') return true;
    }
    return false;
  }

  function isItemAllowedByPermission(item) {
    if(workspace&&!workspace.context)return !!item?.children||workspace.routes.has(item?.key);
    if (!item) return true;
    if (!state.permissionsLoaded) return false;
    if (onlineAdminKeys.has(item.key) && (state.isDemo || networkUnavailable || !navigator.onLine)) return false;
    if (['campus_management','academic_years_master'].includes(item.key) && !COMPANY_ROLES.has(currentRoleCode()) && !['SUPER_ADMIN','CAMPUS_ADMIN'].includes(currentRoleCode())) return false;
    if (currentRoleCode()==='CAMPUS_ADMIN' && ['class_assignment_roles_institution','rbac_matrix_institution','user_access_overrides'].includes(item.key)) return false;
    if (platformKeys.has(item.key) && !COMPANY_ROLES.has(currentRoleCode())) return false;
    if (item.key==='sync_center') return !!window.GG_CONFIG?.nativeApp && !state.isDemo &&
      ['dashboard','attendance_parent','attendance_take','manage_homework','notifications_communication','students','academic_calendar','notice_board','homework_parent',
        'timetable','marks_entry','planning','transport','hostel','manage_library','school_store','facilities','support','fixed_assets','governance','accreditation'].some(canSync);
    const key = item.key === 'readiness' ? 'onboarding' : String(item.key || '').trim();
    if (!key) return true;
    const role = currentRoleCode();
    if(key==='registration_designer')return registrationTypes().length>0;
    if (key === 'manage_homework' && ['PARENT','STUDENT'].includes(role))return false;
    if (['manage_circulars','circular_compliance'].includes(key) && (role === 'PARENT' || role === 'STUDENT')) return false;
    if(key==='giving'){
      const granted=getCurrentPermissionSet();
      if(['STUDENT','ALUMNI_USER'].includes(role)){
        if(!granted.has('alumni.view')||(role==='STUDENT'&&state.activeNavKey!=='giving'))return false;
      }else if(!['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','ALUMNI_COORDINATOR'].includes(role)||!granted.has('giving.manage'))return false;
    }
    if(key==='surveys'&&!['PARENT','STUDENT'].includes(role)&&
      (!['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER','SUPER_ADMIN','PRINCIPAL','VICE_PRINCIPAL','CAMPUS_ADMIN'].includes(role)
      ||!getCurrentPermissionSet().has(normalizePermissionCode('surveys.manage'))))return false;
    if(['governance','accreditation'].includes(key)&&!['COMPANY_CEO','COMPANY_ASSOCIATE','CHAIRMAN_FOUNDER','SUPER_ADMIN','CAMPUS_ADMIN','PRINCIPAL','VICE_PRINCIPAL'].includes(role))return false;
    if(key==='procurement'&&['PARENT','STUDENT','VENDOR'].includes(role))return false;
    if(key==='fixed_assets'&&['PARENT','STUDENT','VENDOR'].includes(role))return false;
    if(key==='facilities'&&['PARENT','STUDENT','VENDOR'].includes(role))return false;
    if(key==='school_health'&&!['PARENT','HEALTH_ADMIN','HEALTH_OFFICER','SUPER_ADMIN'].includes(role))return false;
    if(key==='visitor'&&['STUDENT','VENDOR'].includes(role))return false;
    if(key==='school_store'&&role==='VENDOR'&&!getCurrentPermissionSet().has('store.fulfil'))return false;
    if (['my_payslips','payroll_processing','salary_settings','staff_attendance','manage_library','manage_exams','marks_entry','exam_reports'].includes(key) && ['PARENT','STUDENT'].includes(role)) return false;
    // DEV_ONLY
    const navDebug = String(localStorage.getItem('gg_nav_debug') || '').toLowerCase() === '1';
    const shouldDebug = navDebug && (key === 'circulars_feed' || key === 'manage_circulars' || key === 'attendance_suite');
    // END_DEV_ONLY
    const featureRule = NAV_FEATURE_RULES[key];
    if (Array.isArray(featureRule) && featureRule.length) {
      const featureFlags = state.activeFeatureFlags && typeof state.activeFeatureFlags === 'object'
        ? state.activeFeatureFlags
        : {};
      if (featureRule.some(code => {
        const flag = featureFlags[normalizeFeatureCode(code)];
        return flag != null && !isFeatureEnabled(flag);
      })) return false;
    }
    const rule = NAV_PERMISSION_RULES[key];
    if(key==='access_audit' && ['COMPANY_CEO','SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(role) &&
       getCurrentPermissionSet().has('institution.manage'))return true;
    if (!rule) return true;
    const current = getCurrentPermissionSet();
    const anyOf = Array.isArray(rule.anyOf) ? rule.anyOf : [];
    if (!anyOf.length) return true;
    if (key === 'licenses' && !COMPANY_ROLES.has(role)) return false;
    if (['finance_dashboard','expense_books'].includes(key)&&!['COMPANY_CEO','COMPANY_ASSOCIATE','SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(role)) return false;
    if (key === 'payment_accounts' && ['PARENT','STUDENT'].includes(role)) return false;
    if (key === 'onboarding') return COMPANY_ROLES.has(role) && anyOf.every(p => current.has(p));
    const permissionOk = anyOf.some((permission) => current.has(normalizePermissionCode(permission)));
    // DEV_ONLY
    if (shouldDebug) {
      console.log('[GG NAV DEBUG] permission check', {
        key,
        anyOf,
        permissionOk,
        currentPermissions: Array.from(current)
      });
    }
    // END_DEV_ONLY
    if (permissionOk) return true;
    return false;
  }

  function canSync(key) {
    if (onlineAdminKeys.has(key)) return false;
    if (!isItemAllowedByPermission({key})) return false;
    const permissions=getCurrentPermissionSet();
    return key!=='notifications_communication' || permissions.has('notifications.manage') ||
      permissions.has('notifications.broadcast');
  }

  function findNavItemByKey(navKey) {
    const wanted = String(navKey || '').trim();
    if (!wanted) return null;
    for (const group of NAV_ITEMS) {
      const items = Array.isArray(group?.items) ? group.items : [];
      for (const item of items) {
        if (String(item?.key || '') === wanted) return item;
        const children = Array.isArray(item?.children) ? item.children : [];
        for (const child of children) {
          if (String(child?.key || '') === wanted) return child;
        }
      }
    }
    return null;
  }

  function roleAwareNavHref(navItemOrKey, fallbackHref, roleCode) {
    const key = typeof navItemOrKey === 'string'
      ? String(navItemOrKey || '').trim()
      : String((navItemOrKey && navItemOrKey.key) || '').trim();
    const href = String(fallbackHref || (typeof navItemOrKey === 'object' && navItemOrKey ? navItemOrKey.href : '') || './dashboard.html');
    const role = normalizeRoleCode(roleCode || currentRoleCode());
    if (key === 'homework_parent') return './homework_parent.html';
    if (key === 'leaves_root') return './attendance_leaves.html?mode=requester';
    return href;
  }

  function mobileTabsForRole(roleCode) {

    const role=normalizeRoleCode(roleCode);
    const allowed=new Set(navigationFor(role).destinations.map(x=>x.key));
    const primary=primaryPage[role];
    const tabs=allowed.has('dashboard')?['dashboard','tasks']:[];
    if(allowed.has('notifications_communication')&&['TEACHER','PARENT'].includes(role)&&
       window.GGShell?.canUse('communication.family','COMMUNICATION_DIRECT_MESSAGE'))tabs.push('messages');
    else if(primary!=='tasks'&&allowed.has(primary))tabs.push(primary);
    if(allowed.has('notifications_communication'))tabs.push('notifications');
    if(tabs.length<4&&botAvailable())tabs.push('guru');
    return [...tabs,'more'];
  }

  function mobileTabMeta(tabKey) {
    const key = String(tabKey || '').trim();
    if(key==='messages')return {key,label:'Messages',route:'./notifications_communication.html?view=messages',
      icon:'<path d="M3 3h18v14H8l-5 4V3zm4 5v2h10V8H7zm0 4v2h7v-2H7z" fill-rule="evenodd"/>'};
    if (key === 'tasks') {
      return {
        key,
        label: 'Today',
        route: './dashboard.html#tasks',
        icon: '<path d="M4 4h16v4H4zm0 6h16v10H4zm3 2v2h4v-2zm0 4v2h7v-2z"/>'
      };
    }
    if (key === 'notifications') {
      return {
        key,
        label: 'Alerts',
        route: './notifications_communication.html',
        icon: '<path d="M12 22a2.5 2.5 0 0 0 2.4-2h-4.8A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 1 0-14 0v5L3 18v1h18v-1z"/>'
      };
    }
    if (key === 'guru') {
      return {
        key,
        label: 'Guru',
        route: '#guru-panel',
        icon: '<path d="M12 3c4.97 0 9 3.36 9 7.5S16.97 18 12 18c-.94 0-1.85-.12-2.7-.34L4 21l1.5-4.2C4 15.5 3 13.7 3 10.5 3 6.36 7.03 3 12 3z"/>'
      };
    }
    if (key === 'more') {
      return {
        key,
        label: 'More',
        route: '#more',
        icon: '<path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z"/>'
      };
    }
    const navItem = findNavItemByKey(key);
    if (navItem) {
      const route = roleAwareNavHref(navItem, String(navItem.href || './dashboard.html'), currentRoleCode());
      return {
        key,
        label: ({visitor:'Gate',manage_library:'Library',staff_settings:'Staff',school_health:'Health',
          school_store:'Store',attendance_take:'Attendance',fees_collections:'Fees'})[key] || String(navItem.label || 'Open'),
        route,
        icon: String(navItem.icon || '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.8v-5.3a2.2 2.2 0 0 0-4.4 0V21H5a1 1 0 0 1-1-1z"/>')
      };
    }
    return {
      key,
      label: 'Home',
      route: './dashboard.html',
      icon: '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.8v-5.3a2.2 2.2 0 0 0-4.4 0V21H5a1 1 0 0 1-1-1z"/>'
    };
  }

  function topTabs(key) {
    if (!['dashboard','personal_settings','notifications_communication'].includes(key)) return '';
    return `
      <section class="dashboard-top-tabs-shell" aria-label="Dashboard navigation">
        <div class="dashboard-tabbar dashboard-tabbar-browser" role="tablist" aria-label="Dashboard tabs">
          <button id="dashboardTabBtn" class="dashboard-tab-btn active" type="button" role="tab" aria-selected="true">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.8v-5.3a2.2 2.2 0 0 0-4.4 0V21H5a1 1 0 0 1-1-1z"/></svg>
            <span class="wide-tab-label">Dashboard</span><span class="compact-tab-label">Home</span>
          </button>
          <button id="tasksTabBtn" class="dashboard-tab-btn" type="button" role="tab" aria-selected="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3zm0 4H4v12h16V7h-3v2H7zm2 4h6v2H9zm0 4h6v2H9z"/></svg>
            <span>Tasks</span>
          </button>
          <button id="notificationsTabBtn" class="dashboard-tab-btn" type="button" role="tab" aria-selected="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22a2.5 2.5 0 0 0 2.4-2h-4.8A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 1 0-14 0v5L3 18v1h18v-1z"/></svg>
            <span>Alerts</span>
          </button>
          <button id="profileTabBtn" class="dashboard-tab-btn" type="button" role="tab" aria-selected="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.3 0-8 2.1-8 4.5V21h16v-2.5c0-2.4-3.7-4.5-8-4.5z"/></svg>
            <span>Profile</span>
          </button>
          <button id="guruTabBtn" class="dashboard-tab-btn" type="button" role="tab" aria-selected="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C7 3 3 6.8 3 11.4c0 2.6 1.3 4.9 3.4 6.5V22l3.6-2c.6.1 1.3.2 2 .2 5 0 9-3.8 9-8.6S17 3 12 3zm-3.2 9.1a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4zm3.2 0a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4zm3.2 0a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4z"/></svg>
            <span>GURU</span>
          </button>
        </div>
      </section>
    `;
  }

  function selectTopTab(mode) {
    if(mode==='tasks'||mode==='dashboard'){
      for(const btn of document.querySelectorAll('#mobileBottomNav [data-mobile-route^="./dashboard.html"]')){
        const active=btn.dataset.mobileRoute.endsWith('#tasks')===(mode==='tasks');
        btn.classList.toggle('active',active);
        if(active)btn.setAttribute('aria-current','page');
        else btn.removeAttribute('aria-current');
      }
    }
    const bar=document.querySelector('.dashboard-top-tabs-shell .dashboard-tabbar');
    if (!bar) return;
    for (const tab of bar.querySelectorAll('.dashboard-tab-btn')) {
      const selected=tab.id===mode+'TabBtn';
      tab.classList.toggle('active',selected);
      tab.setAttribute('aria-selected',String(selected));
      tab.tabIndex=selected?0:-1;
      if (selected && bar.clientWidth) bar.scrollLeft=tab.offsetLeft-bar.offsetLeft-(bar.clientWidth-tab.offsetWidth)/2;
    }
  }

  function setupTopTabs(key) {
    const bar=document.querySelector('.dashboard-top-tabs-shell');
    if (!bar) return;
    document.body.classList.add('dashboard-with-top-tabs');
    bar.addEventListener('keydown',event=>{
      if(!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;
      const tabs=[...bar.querySelectorAll('[role=tab]:not([hidden]):not(:disabled)')].filter(t=>t.getClientRects().length);
      const index=tabs.indexOf(event.target);
      if(index<0)return;
      event.preventDefault();
      const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:
        (index+tabs.length+(event.key==='ArrowRight'?1:-1))%tabs.length;
      tabs[next].focus();
    });
    const dashboard=document.getElementById('dashboardTabBtn');
    const tasks=document.getElementById('tasksTabBtn');
    const notifications=document.getElementById('notificationsTabBtn');
    const profile=document.getElementById('profileTabBtn');
    if (key!=='dashboard') {
      dashboard.onclick=()=>location.assign('./dashboard.html');
      tasks.onclick=()=>location.assign('./dashboard.html#tasks');
    }
    notifications.onclick=()=>{
      if (key!=='notifications_communication'||new URLSearchParams(location.search).has('view')) location.assign('./notifications_communication.html');
    };
    profile.onclick=()=>{
      if (key!=='personal_settings') location.assign('./personal_settings.html');
    };
    document.getElementById('guruTabBtn').onclick=()=>document.getElementById('botLauncher')?.click();
    document.getElementById('guruTabBtn').hidden=!botAvailable();
  }

  function refreshTopTabs(key) {
    const bar=document.querySelector('.dashboard-top-tabs-shell');
    if (!bar) return;
    const dashboardAllowed=isItemAllowedByPermission({key:'dashboard'});
    document.getElementById('dashboardTabBtn').hidden=!dashboardAllowed;
    document.getElementById('tasksTabBtn').hidden=!dashboardAllowed;
    document.getElementById('notificationsTabBtn').hidden=!isItemAllowedByPermission({key:'notifications_communication'});
    selectTopTab(key==='personal_settings'?'profile':key==='notifications_communication'?'notifications':
      location.hash==='#tasks'?'tasks':'dashboard');
  }

  function renderMobileBottomNav(activeNavKey) {
    const role = currentRoleCode();
    const tabs = mobileTabsForRole(role);
    const activeKey = String(activeNavKey || state.activeNavKey || '').trim();
    const html = tabs.map((tabKey) => {
      const meta = mobileTabMeta(tabKey);
      const isMore = meta.key === 'more';
      const isGuru = meta.key === 'guru';
      const current = activeKey==='notifications_communication'?(new URLSearchParams(location.search).get('view')==='messages'?'messages':'notifications'):
        activeKey==='dashboard'&&location.hash==='#tasks'?'tasks':activeKey;
      const isActive = !isMore && meta.key === current;
      const cls = ['mobile-bottom-btn'];
      if (isActive) cls.push('active');
      const attr = isMore
        ? ' data-mobile-action="more"'
        : isGuru
          ? ' data-mobile-action="guru"'
          : ` data-mobile-route="${escapeAttr(meta.route)}"`;
      const labelAttr = escapeAttr(({notifications:'Alerts',attendance_take:'Roll call',attendance_parent:'Attendance',
        staff_settings:'Staff',fees_collections:'Fees'})[meta.key]||meta.label);
      const badge=['messages','notifications'].includes(meta.key)?`<b data-badge="${meta.key}"></b>`:'';
      return `<button type="button" class="${cls.join(' ')}" title="${labelAttr}" aria-label="${labelAttr}"${isActive?' aria-current="page"':''}${attr}>${iconSvg(meta.icon)}<span>${labelAttr}</span>${badge}</button>`;
    }).join('');
    return `<div id="mobileBottomNav" class="mobile-bottom-nav-shell"><nav class="mobile-bottom-nav" aria-label="Mobile quick navigation">${html}</nav></div>`;
  }

  function mobileBadge(key,count){
    const b=document.querySelector('#mobileBottomNav [data-badge="'+key+'"]');
    if(!b)return;
    b.textContent=count>99?'99+':count?String(count):'';
    b.parentNode.setAttribute('aria-label',b.parentNode.title+(count?', '+count+' unread':''));
  }
  window.addEventListener('gg:inbox-count',e=>mobileBadge('notifications',e.detail.count));
  window.addEventListener('gg:chat-count',e=>mobileBadge('messages',e.detail.count));
  let chatBadgeRequest=0;
  window.addEventListener('gg:inbox-changed',async()=>{
    const request=++chatBadgeRequest;
    if(!document.querySelector('[data-badge="messages"]')||document.hidden||
       (state.activeNavKey==='notifications_communication'&&new URLSearchParams(location.search).get('view')==='messages'))return;
    const p=state.activeProfile,token=state.sessionToken;
    const campusId=p?.campusId||getActiveWardRecord()?.campusId;
    if(!campusId||!token)return;
    const out=await fetch(api('/family/rooms'),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({institutionId:p.tenantId,campusId,countOnly:true})}).then(r=>r.json()).catch(()=>null);
    if(out?.ok&&request===chatBadgeRequest&&p===state.activeProfile&&token===state.sessionToken)mobileBadge('messages',out.count);
  });
  function openPageFinder(){
    const profile=state.activeProfile,version=contextVersion;
    if(!profile||!state.permissionsLoaded)return;
    const role=currentRoleCode(),{destinations}=navigationFor(role);
    const dialog=document.createElement('dialog');
    dialog.id='pageFinder';
    dialog.className='dash-card';
    dialog.setAttribute('aria-labelledby','finderTitle');
    dialog.innerHTML=`<div class="dash-card-head"><h3 id="finderTitle">Find a page</h3>
      <button type="button" class="pill">Close</button></div>
      <input type="search" aria-label="Search pages" placeholder="Search pages" autofocus>
      <p role="status"></p><div class="finder-results"></div>`;
    const search=dialog.querySelector('input'),results=dialog.querySelector('.finder-results');
    const status=dialog.querySelector('p');
    const editable=state.pins!==null&&!state.isDemo;
    let saving=false;
    const allowedPins=()=>state.pins?.filter(key=>destinations.some(d=>d.key===key))||[];
    async function toggle(item){
      if(saving||version!==contextVersion)return;
      const pins=allowedPins().filter(key=>key!==item.key);
      if(!state.pins.includes(item.key))pins.push(item.key);
      if(pins.length>5){status.textContent='Unpin a page first. You can pin up to five.';return;}
      saving=true;
      status.textContent='Saving shortcuts...';
      try{
        const response=await fetch(api('/auth/me/navigation'),{method:'POST',headers:{
          Authorization:'Bearer '+state.sessionToken,'Content-Type':'application/json'
        },body:JSON.stringify({institutionId:profile.tenantId,campusId:profile.campusId||null,profileId:profile.profileId,pins})});
        if(!response.ok||!(await response.json()).ok)throw Error();
        if(version!==contextVersion)return;
        state.pins=pins;
        document.querySelector('.dash-nav').innerHTML=renderNav(state.activeNavKey,role);
        render();
        results.querySelector('[data-key="'+item.key+'"]')?.focus();
      }catch{status.textContent='Could not save shortcuts. Check your connection and retry.';}
      finally{saving=false;}
    }
    function render(){
      const q=search.value.trim().toLowerCase();
      results.replaceChildren();
      for(const item of destinations){
        if(!item.label.toLowerCase().includes(q))continue;
        const row=document.createElement('div'),link=document.createElement('a');
        link.href=roleAwareNavHref(item,item.href,role);
        link.textContent=item.label;
        row.append(link);
        if(editable){
          const button=document.createElement('button');
          button.className='pill';button.dataset.key=item.key;
          button.textContent=state.pins.includes(item.key)?'Unpin':'Pin';
          button.setAttribute('aria-label',button.textContent+' '+item.label);
          button.onclick=()=>toggle(item);row.append(button);
        }
        results.append(row);
      }
      status.textContent=!results.children.length?'No matching pages.':editable?allowedPins().length+' of 5 pages pinned':'';
    }
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    search.oninput=render;
    document.body.append(dialog);render();dialog.showModal();
  }

  // Keep the selected register visible without offering a one-item dropdown.
  function showFixedChoice(field){
    if(!(field instanceof HTMLSelectElement)||field.multiple)return;
    const label=field.closest('label');
    if(!label)return;
    const options=Array.from(field.options).filter(o=>o.value&&!o.disabled);
    const fixed=options.length===1&&field.value===options[0].value;
    let summary=label.querySelector('.gg-fixed-choice');
    if(fixed&&!summary){
      summary=document.createElement('strong');
      summary.className='gg-fixed-choice';
      field.after(summary);
    }
    field.classList.toggle('gg-fixed-control',fixed);
    if(summary){
      summary.textContent=fixed?options[0].textContent:'';
      summary.hidden=!fixed;
    }
  }

  // Use only with scoped lookup controls, never with optional publication audiences.
  function selectContext(field,{hideSingle=true,preferred}={}){
    if(!(field instanceof HTMLSelectElement)||field.multiple)return '';
    const ids=new Set(Array.from(field.options).filter(o=>!o.disabled&&o.value).map(o=>o.value));
    const only=ids.size===1;
    if(only)field.value=ids.values().next().value;
    else if(!field.value&&preferred&&ids.has(preferred))field.value=preferred;
    const container=field.closest('label')||field;
    container.classList.toggle('gg-single-context',only&&hideSingle);
    return field.value;
  }

  function renderNav(activeNavKey, roleCode) {
    if(['manage_circulars','circular_detail','circular_compliance'].includes(activeNavKey))activeNavKey='circulars_feed';
    const {mergedGroups,rootItems,destinations}=navigationFor(roleCode);
    const shortcuts=state.pins?.map(key=>destinations.find(i=>i.key===key)).filter(Boolean)||[];
    if(shortcuts.length)mergedGroups.push({heading:'Pinned',items:shortcuts.map(({id,...item})=>item)});

    const rankByOrder = (key, orderList) => {
      const idx = orderList.indexOf(key);
      return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
    };
    const sortByOrder = (items, orderList) => {
      return [...items].sort((a, b) => {
        const ar = rankByOrder(String(a && a.key || ''), orderList);
        const br = rankByOrder(String(b && b.key || ''), orderList);
        if (ar !== br) return ar - br;
        return 0;
      });
    };

    mergedGroups.forEach((group) => {
      const orderList = MENU_GROUPS[group.heading] || GROUP_ITEM_ORDER[group.heading] || [];
      if (orderList.length) group.items = sortByOrder(group.items, orderList);
      group.items = group.items.map((item) => {
        if (!Array.isArray(item.children) || !item.children.length) return item;
        const childOrder = CHILD_ITEM_ORDER[String(item.key || '')] || [];
        if (!childOrder.length) return item;
        return { ...item, children: sortByOrder(item.children, childOrder) };
      });
    });

    const groupRank = (heading) => {
      if(heading==='Pinned')return -1;
      const idx = GROUP_ORDER.indexOf(heading);
      return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
    };
    mergedGroups.sort((a, b) => groupRank(a.heading) - groupRank(b.heading));


    if (isItemAllowedByPermission({key:'sync_center'})) rootItems.push({
      key:'sync_center',href:'./sync_center.html',label:'Sync Center',
      icon:'<path d="M20 4v6h-6l2.4-2.4A6 6 0 0 0 6 11H4a8 8 0 0 1 13.8-4.8L20 4ZM4 20v-6h6l-2.4 2.4A6 6 0 0 0 18 13h2a8 8 0 0 1-13.8 4.8L4 20Z"/>'
    });
    const rootLinks = rootItems.map((item) => {
      const classes = ['dash-nav-btn'];
      if (item.roleClass) classes.push(item.roleClass);
      if (item.key === activeNavKey) classes.push('active');
      const idAttr = item.id ? ` id="${item.id}"` : '';
      const itemLabelAttr = escapeAttr(item.label);
      const itemHref = roleAwareNavHref(item, item.href, roleCode);
      return `<a${idAttr} href="${itemHref}" class="${classes.join(' ')}" title="${itemLabelAttr}" aria-label="${itemLabelAttr}">${iconSvg(item.icon)}<span class="nav-label">${item.label}</span></a>`;
    }).join('');

    const groupedLinks = mergedGroups.map((group) => {
      if (!Array.isArray(group.items) || !group.items.length) return '';
      const links = group.items.map((item) => {
        if (Array.isArray(item.children) && item.children.length) {
          const parentKey = String(item.key || '');
          const parentActive = hasActiveChild(item, activeNavKey);
          const persisted = Object.prototype.hasOwnProperty.call(state.navSections, parentKey)
            ? Boolean(state.navSections[parentKey])
            : null;
          const isOpen = parentActive || persisted === true;
          const parentClasses = ['nav-parent'];
          if (isOpen) parentClasses.push('open');
          if (item.roleClass) parentClasses.push(item.roleClass);

          const childLinks = item.children.map((child) => {
            const classes = ['dash-nav-btn', 'dash-sub-nav-btn'];
            if (child.roleClass) classes.push(child.roleClass);
            if (child.key === activeNavKey) classes.push('active');
            const idAttr = child.id ? ` id="${child.id}"` : '';
            const labelAttr = escapeAttr(child.label);
            const childIcon = child.icon
              ? `<span class="sub-ico">${iconSvg(child.icon)}</span>`
              : '<span class="sub-dot" aria-hidden="true"></span>';
            const childHref = roleAwareNavHref(child, child.href, roleCode);
            return `<a${idAttr} href="${childHref}" class="${classes.join(' ')}" title="${labelAttr}" aria-label="${labelAttr}" data-parent-key="${parentKey}">${childIcon}<span class="nav-label">${child.label}</span></a>`;
          }).join('');

          const itemLabelAttr = escapeAttr(item.label);
          return `
            <div class="${parentClasses.join(' ')}" data-nav-parent="${parentKey}">
              <button type="button" class="dash-nav-btn dash-nav-parent-btn ${parentActive ? 'active' : ''}" title="${itemLabelAttr}" aria-label="${itemLabelAttr}" aria-expanded="${isOpen ? 'true' : 'false'}">
                ${iconSvg(item.icon)}
                <span class="nav-label">${item.label}</span>
                <span class="nav-caret">⌄</span>
              </button>
              <div class="dash-sub-nav" tabindex="0" role="group" aria-label="${itemLabelAttr}">${childLinks}</div>
            </div>
          `;
        }

        const classes = ['dash-nav-btn'];
        if (item.roleClass) classes.push(item.roleClass);
        if (item.key === activeNavKey) classes.push('active');
        const idAttr = item.id ? ` id="${item.id}"` : '';
        const itemLabelAttr = escapeAttr(item.label);
        const itemHref = roleAwareNavHref(item, item.href, roleCode);
        return `<a${idAttr} href="${itemHref}" class="${classes.join(' ')}" title="${itemLabelAttr}" aria-label="${itemLabelAttr}">${iconSvg(item.icon)}<span class="nav-label">${item.label}</span></a>`;
      }).join('');
      const heading = group.heading;
      const headingIcon = GROUP_ICON_MAP[heading] || GROUP_ICON_MAP.Operations;
      const groupKey = `group::${heading}`;
      const groupActive = Array.isArray(group.items)
        && group.items.some((item) => {
          if (String(item.key || '') === String(activeNavKey || '')) return true;
          return hasActiveChild(item, activeNavKey);
        });
      const persisted = Object.prototype.hasOwnProperty.call(state.navSections, groupKey)
        ? Boolean(state.navSections[groupKey])
        : null;
      const isOpen = groupActive || (persisted ?? (heading==='Pinned'));
      const headingAttr = escapeAttr(heading);
      if (!links) return '';
      return `
        <div class="nav-parent nav-group-parent ${isOpen ? 'open' : ''}" data-nav-parent="${groupKey}">
          <button type="button" class="dash-nav-btn dash-nav-parent-btn nav-group-btn" title="${headingAttr}" aria-label="${headingAttr}" aria-expanded="${isOpen ? 'true' : 'false'}">
            ${iconSvg(headingIcon)}
            <span class="nav-label">${heading}</span>
            <span class="nav-caret">⌄</span>
          </button>
          <div class="dash-sub-nav" tabindex="0" role="group" aria-label="${headingAttr}">${links}</div>
        </div>
      `;
    }).filter(Boolean).join('');

    return `${rootLinks}${groupedLinks}`;
  }

  function setNavParentOpen(parent, isOpen) {
    if (!(parent instanceof HTMLElement)) return;
    const next = Boolean(isOpen);
    parent.classList.toggle('open', next);
    const btn = parent.querySelector(':scope > .dash-nav-parent-btn');
    if (btn instanceof HTMLElement) btn.setAttribute('aria-expanded', next ? 'true' : 'false');
  }

  const templates = {
    placeholderCard(title, desc) {
      return `<article class="dash-card"><div class="dash-card-head"><h3>${title}</h3></div><p class="msg">${desc}</p></article>`;
    },
    policyCard(opts) {
      return `
        <article class="dash-card">
          <div class="dash-card-head"><h3>${opts.heading}</h3><button id="${opts.refreshId}" type="button" class="pill">Refresh</button></div>
          <p id="${opts.statusId}" class="msg"></p>
          <div id="${opts.paneId}" class="notification-list"></div>
        </article>
      `;
    },
    personalPreferencesCard() {
      return `
        <article class="dash-card">
          <div class="dash-card-head"><h3>Notifications</h3><div><button id="personalPrefsRefreshBtn" type="button" class="pill">Refresh</button><button id="personalPrefsSaveBtn" type="button" class="pill" disabled>Save</button></div></div>
          <p id="personalStatus" role="status" class="msg"></p>
          <div id="personalPreferencesPane" class="notification-list"></div>
        </article>
      `;
    },
    changePasswordCard() {
      return `
        <article class="dash-card">
          <div class="dash-card-head"><h3>Change Password</h3></div>
          <form id="personalPasswordForm" class="password-form">
            <label>Current Password<input id="personalCurrentPasswordInput" type="password" autocomplete="current-password" /></label>
            <label>New Password<input id="personalNewPasswordInput" type="password" autocomplete="new-password" /></label>
            <label>Confirm New Password<input id="personalConfirmPasswordInput" type="password" autocomplete="new-password" /></label>
            <button type="submit">Change Password</button>
          </form>
        </article>
      `;
    },
    communicationFeed(prefix,filters) {
      const notice=prefix==='nb';
      return `<section class="dash-card news-tools">
        <div class="dash-card-head"><h3></h3><span id="${prefix}PageMeta" aria-live="polite"></span></div>
        <form class="news-search" role="search">
          <input type="search" id="${prefix}Search" placeholder="Search ${notice?'notices':'circulars'}" aria-label="Search ${notice?'notices':'circulars'}">
          ${filters}
          <div class="news-actions">
            <button id="${prefix}LoadBtn" class="pill" type="submit">Search</button>
            <button id="${prefix}RefreshBtn" class="pill" type="button">Refresh</button>
            <button id="${prefix}PrevBtn" class="pill" type="button">Prev</button>
            <button id="${prefix}NextBtn" class="pill" type="button">Next</button>
          </div>
        </form>
        <p id="${prefix}Msg" class="msg" role="status"></p>
      </section><div class="news-list" id="${notice?'nbBody':'cfList'}"></div>`;
    },
    adminTableCard(opts) {
      const hasAdd = Boolean(opts && opts.addBtnId && opts.addBtnLabel);
      const addBtnHtml = hasAdd
        ? `<button id="${opts.addBtnId}" type="button" class="pill cta-create-inst"><span class="cta-create-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M11 5h2v14h-2zM5 11h14v2H5z"/></svg></span><span>${opts.addBtnLabel}</span><span class="cta-create-sheen" aria-hidden="true"></span></button>`
        : '';
      const topActionsHtml = addBtnHtml ? `<div class="dash-card-head table-actions-head">${addBtnHtml}</div>` : '';
      return `
        <article class="dash-card">
          ${topActionsHtml}
          <div class="admin-filters">${opts.filtersHtml}</div>
          <p ${opts.pageMetaId?'id="'+opts.pageMetaId+'"':''} class="msg"></p>
          <div class="table-wrap"><table class="entity-table"><thead>${opts.tableHeadHtml}</thead><tbody id="${opts.tableBodyId}"></tbody></table></div>
          <p ${opts.statusId?'id="'+opts.statusId+'"':''} class="msg" role="status"></p>
        </article>
      `;
    },
    adminModal(opts) {
      const actionsHtml = opts.actionsHtml || `<button id="${opts.saveBtnId}" type="button" class="pill">Save</button><button id="${opts.closeBtnId}" type="button" class="pill">Close</button>`;
      return `
        <div id="${opts.id}" class="admin-modal hidden">
          <section class="admin-modal-card dash-card" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="${opts.titleId||opts.id+'Heading'}">
            <div class="dash-card-head"><h3 id="${opts.titleId||opts.id+'Heading'}">${opts.title}</h3></div>
            <div class="admin-modal-body">${opts.bodyHtml}</div>
            <div class="admin-actions">${actionsHtml}</div>
          </section>
        </div>
      `;
    }
  };

  function mountPage(options) {
    const title = String(options?.title || 'Dashboard');
    const safeTitle = title
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
    const activeNav = String(options?.activeNav || 'dashboard');
    const contentHtml = String(options?.contentHtml || '');
    const includeContextPanel = false;
    state.activeNavKey = activeNav;
    state.navSections = readNavSections();

    document.body.className = 'dashboard-page';
    document.body.innerHTML = `
      <a href="#pageContent" class="gg-skip">Skip to content</a>
      <main class="dash-shell">
        <aside class="dash-sidebar" id="mainSidebar" aria-label="Main navigation">
          <div class="dash-brand-meta"><div class="dash-logo"><img id="sidebarLogoImg" src="${window.GGAsset?.('./assets/brand/logo-mark-64.png')||'./assets/brand/logo-mark-64.png'}" alt="Organization logo" /></div><p id="sidebarBrandName" class="dash-brand-name">Gurukul Genius</p></div>
          <button id="navToggleBtn" class="nav-toggle-btn" type="button" aria-pressed="false" title="Pin sidebar" aria-label="Toggle sidebar"></button>
          <button id="findPage" type="button" class="pill" hidden>Find a page</button>
          <nav class="dash-nav" tabindex="0" aria-label="Pages">${renderNav(activeNav, currentRoleCode())}</nav>
        </aside>

        <div class="dash-top-strip">
          <div class="dash-top-left">
            <button id="mobileMenuBtn" type="button" class="icon-action mobile-only" title="Menu"><svg viewBox="0 0 24 24"><path d="M4 7h16v2H4zm0 5h16v2H4zm0 5h16v2H4z"/></svg><span>Menu</span></button>
          </div>
          <div class="dash-top-actions" role="toolbar" aria-label="Page actions">
            <span class="mobile-page-name" aria-hidden="true">${safeTitle}</span>
            <select id="profileSelect" class="profile-combo hidden" aria-label="Switch school, campus or role"></select>
            <button id="inboxBell" hidden type="button" class="icon-action" title="Notifications" aria-label="Notifications">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a2 2 0 0 0-2 2v.3A7 7 0 0 0 5 11v4l-2 2v1h18v-1l-2-2v-4a7 7 0 0 0-5-6.7V4a2 2 0 0 0-2-2M9 20a3 3 0 0 0 6 0z"/></svg>
              <b hidden aria-hidden="true"></b>
            </button>
            <button id="refreshContextBtn" type="button" class="icon-action" title="Refresh"><svg viewBox="0 0 24 24"><path d="M12 5a7 7 0 1 1-6.4 9.8h2.2A5 5 0 1 0 12 7h-1.7l2.7-2.7L15.7 7z"/></svg><span>Refresh</span></button>
            ${ENABLE_UI_MODE_TOGGLE ? '<button id="uiModeToggleBtn" type="button" class="icon-action" title="Style mode"><svg viewBox="0 0 24 24"><path d="M12 3 4 7v5c0 5.2 3.4 9.9 8 11 4.6-1.1 8-5.8 8-11V7zm0 2.2L18 8v4c0 3.8-2.2 7.3-6 8.7-3.8-1.4-6-4.9-6-8.7V8z"/></svg><span>Wow</span></button>' : ''}
            <button id="themeToggleBtn" type="button" class="icon-action" title="Theme"><svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a1 1 0 0 1 .9 1.5 7 7 0 0 0 7.4 10.1 1 1 0 0 1 1.5.8z"/></svg><span>Dark</span></button>
            <select id="wardSelect" class="profile-combo ward-combo hidden" aria-label="Switch child" title="Switch child"></select>
            <button id="logoutBtn" type="button" class="icon-action" title="Logout"><svg viewBox="0 0 24 24"><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5v-2H5V6h5zm6.6 3.4L15.2 8.8 17.4 11H8v2h9.4l-2.2 2.2 1.4 1.4L21.2 12z"/></svg><span>Logout</span></button>
            <button id="userAvatarBtn" class="user-avatar" type="button" aria-label="User profile"><img src="${window.GGAsset?.('./assets/brand/logo-mark-64.png')||'./assets/brand/logo-mark-64.png'}" alt="User profile" /></button>
          </div>
        </div>

        <section class="dash-main" id="pageContent" tabindex="-1" aria-label="${escapeAttr(title)}">
          <aside id="inboxAlert" hidden>
            <strong role="status"></strong><a href="./notifications_communication.html#inboxCard">View inbox</a>
            <button type="button" class="pill">Dismiss</button>
          </aside>
          <!-- DEV_ONLY -->
          <div id="demoSessionBanner" class="demo-session-banner hidden">
            <div class="demo-session-meta">
              <strong>Demo Mode</strong>
              <span id="demoBannerRole">-</span>
              <span>Changes are not saved permanently.</span>
            </div>
            <div class="demo-session-actions">
              <button id="demoSwitchRoleBtn" type="button" class="pill">Switch Role</button>
              <button id="demoResetBtn" type="button" class="pill">Reset Demo</button>
              <button id="demoExitBtn" type="button" class="pill">Exit Demo</button>
            </div>
          </div>
          <!-- END_DEV_ONLY -->
          <div class="dash-topbar"><h1 class="dash-top-title">${safeTitle}</h1></div>
          <p id="pageAccessStatus" role="status">Checking access...</p>
          <section class="dash-grid" style="grid-template-columns:1fr;display:none;">
            ${topTabs(activeNav)}
            ${contentHtml}
            ${includeContextPanel ? '<section id="contextPanel" class="dash-card context-panel"><div class="dash-card-head"><h3>Active Context</h3><span class="pill">Live</span></div><div id="activeContextCard" class="context-card"></div></section>' : '<div id="activeContextCard" class="hidden"></div>'}
            <p id="message" class="msg"></p>
          </section>
        </section>
      </main>
      <div class="powered-footer">Engineered by <a href="https://evervictus.com" target="_blank" rel="noopener noreferrer"><strong>EverVictus</strong></a></div>
      ${renderMobileBottomNav(activeNav)}
      <div id="botNudge" class="bot-nudge hidden" role="status" aria-live="polite">
        <span>Need help? Try</span>
        <button id="botNudgeTryBtn" type="button">Guru</button>
        <span>Assistant</span>
        <button id="botNudgeCloseBtn" type="button" aria-label="Dismiss">×</button>
      </div>
      <button id="botLauncher" class="bot-launcher" type="button" aria-label="Open Guru Bot">
        <img src="${window.GGAsset?.('./assets/brand/guru-bot-icon.svg')||'./assets/brand/guru-bot-icon.svg'}" alt="Guru Bot" />
      </button>
      <section id="botPanel" class="bot-panel hidden" aria-live="polite">
        <header>
          <strong>Guru Bot</strong>
          <button id="botCloseBtn" type="button" aria-label="Close bot">×</button>
        </header>
        <div id="botMessages" class="bot-messages"></div>
        <form id="botForm" class="bot-form">
          <input id="botInput" type="text" placeholder="Ask about attendance, fees, transport..." autocomplete="off" />
          <button type="submit">Send</button>
        </form>
      </section>
      <div id="appErrorOverlay" class="gg-error-overlay hidden" aria-hidden="true">
        <section class="gg-error-card" role="alertdialog" aria-modal="true" aria-labelledby="appErrorTitle" aria-describedby="appErrorText">
          <header class="gg-error-head">
            <div>
              <p class="gg-error-eyebrow">Action Needed</p>
              <h3 id="appErrorTitle">Something went wrong</h3>
            </div>
            <button id="appErrorCloseBtn" type="button" class="icon-action" aria-label="Close error dialog">×</button>
          </header>
          <p id="appErrorText" class="gg-error-text">Please try again.</p>
          <div class="gg-error-actions">
            <button id="appErrorOkBtn" type="button" class="pill active">OK</button>
          </div>
        </section>
      </div>
      <div id="navBackdrop" class="nav-backdrop hidden"></div>
      <div id="waitOverlay" class="wait-overlay hidden" aria-live="polite" aria-busy="true"><div class="wait-card"><div class="orbit"><span></span><span></span><span></span></div><h3 id="waitTitle">Please wait</h3><p id="waitText">Processing your request...</p></div></div>
    `;

    collectElements();
    const strip = document.querySelector('.dash-top-strip');
    // Android's fitsSystemWindows already places the WebView below the status bar.
    if (window.GGNative?.sessionGateway && !window.webkit?.messageHandlers?.ggSession) {
      strip.style.setProperty('--header-safe-top', '0px');
    }
    setupTopTabs(activeNav);
    const syncHeader = () => {
      el.dashShell.style.setProperty('--header-height', strip.offsetHeight + 'px');
    };
    syncHeader();
    if (window.ResizeObserver) new ResizeObserver(syncHeader).observe(strip, { box: 'border-box' });
    el.mobileMenuBtn.setAttribute('aria-controls', 'mainSidebar');
    el.mobileMenuBtn.setAttribute('aria-expanded', 'false');
    bindErrorDialog();
    applyPageTitleInFirstCard(title, activeNav);
    setupKeyboardAccess();
  }

  function setupKeyboardAccess(){
    const grid=document.querySelector('.dash-grid');
    const watched=new WeakSet();
    const resize=new ResizeObserver(entries=>{
      for(const {target} of entries){
        const wrap=target.closest('.table-wrap');
        if(!wrap)continue;
        wrap.tabIndex=wrap.scrollWidth>wrap.clientWidth||wrap.scrollHeight>wrap.clientHeight?0:-1;
      }
    });
    function watch(node){
      if(!(node instanceof Element))return;
      for(const table of [node,...node.querySelectorAll('.table-wrap table')]){
        if(!table.matches('.table-wrap table')||watched.has(table))continue;
        watched.add(table);
        const wrap=table.closest('.table-wrap');
        wrap.setAttribute('role','region');
        if(!wrap.hasAttribute('aria-label'))wrap.setAttribute('aria-label',
          wrap.closest('article')?.querySelector('h2,h3')?.textContent.trim()||document.title);
        resize.observe(wrap);
        resize.observe(table);
      }
    }
    watch(grid);
    new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(watch))).observe(grid,{childList:true,subtree:true});
    const focusable='button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],summary,[tabindex="0"]';
    for(const modal of grid.querySelectorAll('.admin-modal')){
      const panel=modal.querySelector('[role="dialog"]');
      if(!panel)continue;
      let trigger;
      new MutationObserver(()=>{
        if(modal.classList.contains('hidden')){
          trigger?.focus();
          trigger=null;
        }else if(!trigger){
          trigger=document.activeElement;
          panel.focus();
        }
      }).observe(modal,{attributes:true,attributeFilter:['class']});
    }
    document.addEventListener('keydown',e=>{
      if(e.defaultPrevented||!['Escape','Tab'].includes(e.key))return;
      const box=e.target.closest('.admin-modal')||(innerWidth<=760&&state.navOpen?el.dashSidebar:null);
      if(!box)return;
      if(e.key==='Escape'){
        box.querySelector('.admin-actions button[id*="close" i]')?.click();
        return;
      }
      const list=[...box.querySelectorAll(focusable)].filter(x=>x.tabIndex>=0&&x.getClientRects().length&&getComputedStyle(x).visibility==='visible');
      if(!list.length)return;
      if(!list.includes(e.target)||e.target===(e.shiftKey?list[0]:list.at(-1))){
        e.preventDefault();
        (e.shiftKey?list.at(-1):list[0]).focus();
      }
    });
  }

  function applyPageTitleInFirstCard(title, activeNav) {
    if (String(activeNav || '') === 'dashboard') return;
    const safeTitle = String(title || '').trim();
    if (!safeTitle) return;
    const grid = document.querySelector('.dash-main .dash-grid');
    if (!(grid instanceof HTMLElement)) return;
    const firstCard = grid.querySelector(':scope > .dash-card');
    if (!(firstCard instanceof HTMLElement)) return;

    let head = firstCard.querySelector(':scope > .dash-card-head');
    if (!(head instanceof HTMLElement)) {
      head = document.createElement('div');
      head.className = 'dash-card-head';
      firstCard.insertBefore(head, firstCard.firstChild);
    }
    head.classList.add('page-title-actions-head');

    let titleNode = head.querySelector(':scope > h3');
    if (!(titleNode instanceof HTMLElement)) {
      titleNode = document.createElement('h3');
      head.insertBefore(titleNode, head.firstChild);
    }
    titleNode.textContent = safeTitle;
  }

  function setMessage(msg, isError) {
    if (!el.message) return;
    el.message.textContent = String(msg || '');
    el.message.style.color = isError ? 'var(--message-error,#b42318)' : 'var(--message-info,#0f2f93)';
  }

  function closeErrorDialog() {
    if (!(el.appErrorOverlay instanceof HTMLElement)) return;
    el.appErrorOverlay.classList.add('hidden');
    el.appErrorOverlay.setAttribute('aria-hidden', 'true');
  }

  function showErrorDialog(message, options) {
    const text = String(message || '').trim() || 'Something went wrong.';
    const title = String(options?.title || 'Something went wrong').trim() || 'Something went wrong';
    setMessage(text, true);
    if (!(el.appErrorOverlay instanceof HTMLElement) || !(el.appErrorTitle instanceof HTMLElement) || !(el.appErrorText instanceof HTMLElement)) return;
    el.appErrorTitle.textContent = title;
    el.appErrorText.textContent = text;
    el.appErrorOverlay.classList.remove('hidden');
    el.appErrorOverlay.setAttribute('aria-hidden', 'false');
    if (el.appErrorOkBtn instanceof HTMLElement) el.appErrorOkBtn.focus();
  }

  function bindErrorDialog() {
    if (el.appErrorCloseBtn instanceof HTMLElement) {
      el.appErrorCloseBtn.onclick = closeErrorDialog;
    }
    if (el.appErrorOkBtn instanceof HTMLElement) {
      el.appErrorOkBtn.onclick = closeErrorDialog;
    }
    if (el.appErrorOverlay instanceof HTMLElement) {
      el.appErrorOverlay.onclick = (event) => {
        if (event.target === el.appErrorOverlay) closeErrorDialog();
      };
    }
  }

  function applyReadOnlyState(element, isReadOnly, reason) {
    if (!element) return;
    const readOnly = Boolean(isReadOnly);
    const message = String(reason || 'View-only access. You cannot modify this.');
    if ('disabled' in element) element.disabled = readOnly;
    element.classList.toggle('readonly-dither', readOnly);
    element.setAttribute('aria-disabled', readOnly ? 'true' : 'false');
    if (readOnly) element.setAttribute('title', message);
  }

  function denyIfReadOnly(isReadOnly, onDeny, reason) {
    if (!isReadOnly) return false;
    if (typeof onDeny === 'function') onDeny(String(reason || 'View-only access. You cannot modify this.'));
    return true;
  }

  function clearFieldErrors(root) {
    if (!root || !(root instanceof HTMLElement)) return;
    root.querySelectorAll('.field-error').forEach((node) => node.remove());
    root.querySelectorAll('.input-error').forEach((node) => node.classList.remove('input-error'));
  }

  function applyFieldErrors(root, errors) {
    if (!root || !(root instanceof HTMLElement)) return false;
    clearFieldErrors(root);
    const rows = Array.isArray(errors) ? errors : [];
    let applied = false;
    const normalizeKey = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    rows.forEach((row) => {
      const field = String(row?.field || '').trim();
      const message = String(row?.message || '').trim();
      if (!field || !message) return;
      const escaped = CSS.escape(field);
      let input = root.querySelector(`[id="${escaped}"], [name="${escaped}"]`);
      if (!(input instanceof HTMLElement)) {
        const key = normalizeKey(field);
        const all = Array.from(root.querySelectorAll('input, select, textarea'));
        const match = all.find((node) => {
          const idKey = normalizeKey(node.getAttribute('id'));
          const nameKey = normalizeKey(node.getAttribute('name'));
          return (idKey && (idKey === key || idKey.endsWith(key) || idKey.includes(key)))
            || (nameKey && (nameKey === key || nameKey.endsWith(key) || nameKey.includes(key)));
        });
        if (match instanceof HTMLElement) input = match;
      }
      if (!(input instanceof HTMLElement)) return;
      input.classList.add('input-error');
      const msg = document.createElement('div');
      msg.className = 'field-error';
      msg.textContent = message;
      const parent = input.closest('label') || input.parentElement;
      if (parent) parent.appendChild(msg);
      applied = true;
    });
    return applied;
  }

  function setBusy(isBusy, title, text) {
    if (!el.waitOverlay || !el.waitTitle || !el.waitText) return;
    el.waitTitle.textContent = title || 'Please wait';
    el.waitText.textContent = text || 'Processing your request...';
    el.waitOverlay.classList.toggle('hidden', !isBusy);
  }

  function goToLogin(reason) {
    if (!window.GGSession || !localStorage.getItem('gg_draft_reauth')) clearLocalSnapshots();
    const r = encodeURIComponent(reason || 'unauthorized');
    window.location.href = `./index.html?reason=${r}`;
  }

  function goToFirstLoginPasswordChange() {
    window.location.href = './first_login_password_change.html';
  }

  function setTheme(nextTheme) {
    state.theme = nextTheme === 'dark' ? 'dark' : 'light';
    document.body.setAttribute('data-theme', state.theme);
    const nextLabel = state.theme === 'dark' ? 'Light' : 'Dark';
    if (el.themeToggleBtn) {
      const label = el.themeToggleBtn.querySelector('span');
      if (label) label.textContent = nextLabel;
      el.themeToggleBtn.title = `Switch to ${nextLabel.toLowerCase()} mode`;
    }
    try {
      localStorage.setItem('gg_theme_mode', state.theme);
    } catch (_err) {
      // ignore
    }
  }

  function setUiMode(nextMode) {
    state.uiMode = nextMode === 'neo' ? 'neo' : 'accessible';
    document.body.setAttribute('data-ui-mode', state.uiMode);
    if (el.uiModeToggleBtn) {
      const nextLabel = state.uiMode === 'neo' ? 'Classic' : 'Wow';
      const label = el.uiModeToggleBtn.querySelector('span');
      if (label) label.textContent = nextLabel;
      el.uiModeToggleBtn.title = state.uiMode === 'neo'
        ? 'Switch to Classic style'
        : 'Switch to Wow style';
    }
    try {
      localStorage.setItem('gg_ui_mode', state.uiMode);
    } catch (_err) {
      // ignore
    }
  }

  function readUiModePreference() {
    try {
      const stored = String(localStorage.getItem('gg_ui_mode') || '').toLowerCase();
      if (stored === 'neo' || stored === 'accessible') return stored;
    } catch (_err) {
      // ignore
    }
    return 'accessible';
  }

  function readThemePreference() {
    try {
      const stored = String(localStorage.getItem('gg_theme_mode') || '').toLowerCase();
      if (stored === 'dark' || stored === 'light') return stored;
    } catch (_err) {
      // ignore
    }
    return 'light';
  }

  function normalizeErrorText(input, fallback) {
    const raw = String(input || '').trim();
    if (!raw) return String(fallback || 'Something went wrong');
    return raw.replace(/\s+/g, ' ');
  }

  async function parseJsonSafe(res) {
    const text = await res.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch (_err) {
      return null;
    }
  }

  function extractApiError(payload, status, fallback) {
    if(status>=500)return 'We couldn’t complete that request. Please try again shortly.';
    const directError = String(payload?.error || payload?.message || '').trim();
    if (directError.toLowerCase().includes('password_change_required')) {
      return 'Password update required before using this page.';
    }
    if (payload && typeof payload === 'object') {
      const direct = String(payload.error || payload.message || '').trim();
      if (direct) return normalizeErrorText(direct, fallback);
      if (Array.isArray(payload.errors) && payload.errors.length) {
        const first = payload.errors[0];
        if (typeof first === 'string') return normalizeErrorText(first, fallback);
        if (first && typeof first === 'object') {
          const field = Array.isArray(first.path) ? String(first.path.join('.')) : '';
          const msg = String(first.message || '').trim();
          if (field && msg) return normalizeErrorText(`${field}: ${msg}`, fallback);
          if (msg) return normalizeErrorText(msg, fallback);
        }
      }
    }
    if (status === 400) return 'Invalid request. Please check highlighted fields.';
    if (status === 401) return 'Please sign in again.';
    if (status === 403) return 'You are not allowed to perform this action.';
    if (status === 404) return 'Requested data was not found.';
    if (status === 409) return 'Conflict detected. Refresh and try again.';
    return 'We couldn’t complete that request. Please try again.';
  }

  function extractApiErrors(payload) {
    if (!payload || typeof payload !== 'object') return [];
    if (!Array.isArray(payload.errors)) return [];
    return payload.errors
      .map((row) => {
        if (!row || typeof row !== 'object') return null;
        const field = String(row.field || '').trim();
        const message = String(row.message || '').trim();
        if (!field && !message) return null;
        return { field: field || 'request', message: message || 'Invalid value' };
      })
      .filter(Boolean);
  }

  async function platformFetch(url, options) {
    if (!platformPage() || !pageAllowed()) throw Error('Platform Settings is unavailable.');
    try {
      const response = await fetch(url, {...options, cache:'no-store'});
      if (response.status >= 500) lockPlatform();
      return response;
    } catch (error) {
      if (error.name !== 'AbortError') lockPlatform();
      throw error;
    }
  }

  async function sendJson(method, url, body) {
    let res;
    try {
      res = await (platformPage() ? platformFetch : fetch)(url, {
        method,
        ...(window.GGSession&&url===api('/notices/receipt')&&typeof AbortSignal.timeout==='function'
          ?{signal:AbortSignal.timeout(10000)}:{}),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    } catch (_err) {
      return { ok: false, offline:true, error: 'Can’t connect to your school. Check your connection and try again.' };
    }
    const payload = await parseJsonSafe(res).catch(()=>null);
    const draftRequest=url===api('/sync-telemetry/draft');
    if(res.ok && payload?.ok)activeReads.clear();
    if (draftRequest && (typeof payload?.ok!=='boolean' || (res.ok && payload.ok!==true))) {
      return {ok:false,retryable:true,error:'Draft backup not confirmed.'};
    }
    if (!res.ok) {
      const directError = String(payload?.error || payload?.message || '').toLowerCase();
      if (directError.includes('password_change_required')) {
        goToFirstLoginPasswordChange();
        return { ok: false, error: 'Password update required before using this page.', errors: [] };
      }
      return {
        ok: false,
        error: extractApiError(payload, res.status, `Request failed (${res.status})`),
        retryable:res.status>=500 || res.status===408 || res.status===429 ||
          (draftRequest && ![400,403,409,413,422].includes(res.status)),
        conflict:res.status===409,
        errors: extractApiErrors(payload)
      };
    }
    if (payload?.ok && /\/(software-capabilities|security\/(rbac|users\/overrides|capabilities))(\/|$)/.test(url)) {
      scheduleAccessRefresh();
      try {
        localStorage.setItem('gg_access_changed', String(Date.now()));
      } catch (_err) {
        // Storage can be disabled in a WebView.
      }
    }
    if (payload && typeof payload === 'object') return payload;
    return { ok: false, error: 'Unexpected server response.', errors: [] };
  }

  async function postJson(url, body) { return sendJson('POST', url, body); }
  async function optimizePhoto(data,max=1920){
    if(typeof data!=='string'||data.length<210000||!/^data:image\/jpeg;base64,/i.test(data))return data;
    try{
      const image=new Image();
      image.src=data;
      await image.decode();
      if(!image.width||!image.height||image.width*image.height>25000000)return data;
      const ratio=Math.min(1,max/Math.max(image.width,image.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.width*ratio));
      canvas.height=Math.max(1,Math.round(image.height*ratio));
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      const smaller=canvas.toDataURL('image/jpeg',0.86);
      if(smaller.startsWith('data:image/jpeg;base64,')&&smaller.length<data.length)return smaller;
    }catch{ /* Unsupported decoders retain the original upload. */ }
    return data;
  }
  async function postAttachment(url,payload){
    if(payload.fileDataUrl&&payload.mimeType){
      const owner=readContext();
      const data=await optimizePhoto(payload.fileDataUrl);
      payload={...payload,fileDataUrl:data};
      if(owner!==readContext())return {ok:false,error:'Profile changed.'};
      if((window.GG_CONFIG?.nativeApp||!window.GG_DIRECT_UPLOAD)&&data.length>524288&&window.crypto?.subtle){
        const {fileDataUrl,...meta}=payload;
        const encoded=fileDataUrl.split(',')[1],bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
        const sourceHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
          b=>b.toString(16).padStart(2,'0')).join('');
        const send=body=>owner===readContext()?postJson(url,{...meta,...body}):{ok:false,error:'Profile changed.'};
        const start=await send({begin:bytes.length,sourceHash});
        if(!start.ok||start.attachmentId)return start;
        if(start.resume){
          let offset=start.offset;
          const ticket=start.ticket;
          while(offset<bytes.length){
            const part={offset,data:encoded.slice(offset/3*4,offset/3*4+524288)};
            const result=await send({ticket,part});
            if(!result.ok)return result;
            if(result.offset!==Math.min(bytes.length,offset+393216))return {ok:false,error:'Retry this upload.'};
            offset=result.offset;
          }
          return send({ticket,sourceHash});
        }
      }
    }
    if(window.GG_CONFIG?.nativeApp||!payload.fileDataUrl||!payload.mimeType||!window.GG_DIRECT_UPLOAD)return postJson(url,payload);
    const {fileDataUrl,...meta}=payload;
    const raw=atob(fileDataUrl.split(',')[1]);
    const ticket=await postJson(url,{...meta,begin:raw.length});
    if(!ticket.ok)return ticket;
    if(!ticket.direct)return postJson(url,payload);
    if(!ticket.url?.startsWith('https://'))return {ok:false,error:'Upload unavailable.'};
    try{
      const response=await fetch(ticket.url,{method:'PUT',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
        headers:{'Content-Type':meta.mimeType},body:Uint8Array.from(raw,c=>c.charCodeAt(0))});
      if(!response.ok)throw Error();
    }catch{return {ok:false,error:'Upload interrupted. Please retry.'};}
    return postJson(url,{...meta,ticket:ticket.ticket});
  }
  async function putJson(url, body) { return sendJson('PUT', url, body); }
  async function patchJson(url, body) { return sendJson('PATCH', url, body); }

  // Keep private baselines in this page only. Each refresh still requires a successful API response.
  const rowPages=new Map(),activeReads=new Map();
  const rowPaths=new Set(['homework','homework/calendar','circulars','notices','students/list',
    'notifications/inbox','attendance/sessions','attendance/sessions/entries','attendance/compliance',
    'attendance/reports','attendance/leaves','attendance/corrections','hr-staff/tasks']);
  let readEpoch=0;
  function invalidateReads(){
    readEpoch++;
    rowPages.clear();
    activeReads.clear();
  }
  function readContext(){
    const p=state.activeProfile;
    return JSON.stringify([contextVersion,p?.tenantId,p?.campusId,p?.profileId,state.activeWardId]);
  }
  async function getJson(url) {
    if(!state.sessionToken || !state.activeProfile || typeof url!=='string' || !url.startsWith(apiRoot+'/'))return readJson(url);
    const target=new URL(url,location.href);
    const path=target.pathname.slice(new URL(apiRoot+'/',location.href).pathname.length).replace(/\/$/,'');
    if(!runtimeEnabled('rowSync') || !rowPaths.has(path) || target.searchParams.get('token')!==state.sessionToken)return readJson(url);
    target.searchParams.delete('token');
    const context=readContext(),epoch=readEpoch;
    const key=JSON.stringify([context,target.href]);
    if(!activeReads.has(key)){
      const entry=rowPages.get(key);
      const baseline=entry && Date.now()<entry.until?entry:null;
      const promise=readJson(url,baseline?.versions||[]).then(async out=>{
        let invalidDelta=false;
        if(out?.ok && out.ggDelta){
          try {
            const rows=[],versions=[];
            if(!baseline || !Array.isArray(out.ggDelta) || out.ggDelta.length>150)throw Error();
            for(const part of out.ggDelta){
              const [hash,row]=Number.isInteger(part)?[baseline.versions[part],baseline.rows[part]]:part;
              if(!row || typeof row!=='object' || !/^[a-f0-9]{32}$/.test(hash))throw Error();
              versions.push(hash);rows.push(row);
            }
            delete out.ggDelta;
            Object.assign(out,{rows,ggVersions:versions});
          } catch {invalidDelta=true;out=await readJson(url);}
        }
        if(context!==readContext())return {ok:false,error:'Profile changed. Refresh this screen.'};
        const versions=out?.ggVersions;
        recordOutcome('rowSync',!invalidDelta&&!!out?.ok&&Array.isArray(versions)&&versions.length===out.rows?.length);
        if(out)delete out.ggVersions;
        if(epoch===readEpoch && activeReads.get(key)===promise){
          rowPages.delete(key);
          if(out?.ok && Array.isArray(versions) && versions.length===out.rows?.length && versions.length<=150 &&
            versions.every(hash=>/^[a-f0-9]{32}$/.test(hash))){
            if(rowPages.size>=4)rowPages.delete(rowPages.keys().next().value);
            rowPages.set(key,{rows:out.rows,versions,until:Date.now()+120000});
          }
        }
        return out;
      }).finally(()=>{if(activeReads.get(key)===promise)activeReads.delete(key);});
      activeReads.set(key,promise);
    }
    const out=await activeReads.get(key);
    // Callers may modify their rows for display; do not mutate the baseline.
    return JSON.parse(JSON.stringify(out));
  }
  async function readJson(url,versions,revisionHeader) {
    let res;
    try {
      res = platformPage() ? await platformFetch(url) :
        await fetch(url,versions||revisionHeader?{headers:{'X-GG-Rows':revisionHeader||['v1',...versions].join(',')},cache:'no-store'}:undefined);
    } catch (_err) {
      return { ok: false, offline:true, error: 'Can’t connect to your school. Check your connection and try again.' };
    }
    const payload = await parseJsonSafe(res);
    if (!res.ok) {
      const directError = String(payload?.error || payload?.message || '').toLowerCase();
      if (directError.includes('password_change_required')) {
        goToFirstLoginPasswordChange();
        return { ok: false, error: 'Password update required before using this page.', errors: [] };
      }
      return {
        ok: false,
        denied:res.status===401||res.status===403,
        offline:res.status>=500||res.status===408,
        error: extractApiError(payload, res.status, `Request failed (${res.status})`),
        errors: extractApiErrors(payload)
      };
    }
    if (payload && typeof payload === 'object') return payload;
    return { ok: false, error: 'Unexpected server response.', errors: [] };
  }

  function getInstitutionBrandingMap() {
    try {
      return JSON.parse(localStorage.getItem('gg_institution_branding') || '{}');
    } catch (_err) {
      return {};
    }
  }

  function hexToRgba(input, alpha) {
    const value = String(input || '').trim().replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(value)) return '';
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    const a = Math.max(0, Math.min(1, Number(alpha)));
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  function clearInstitutionThemeTokens() {
    const keys = [
      '--gg-icon-default',
      '--gg-icon-muted',
      '--gg-icon-border',
      '--gg-icon-bg',
      '--gg-icon-hover-bg',
      '--gg-icon-active',
      '--gg-icon-active-bg',
      '--gg-icon-active-border',
      '--gg-icon-sub-dot',
      '--gg-brand-primary',
      '--gg-brand-secondary',
      '--gg-brand-accent',
      '--gg-brand-primary-rgb',
      '--gg-brand-secondary-rgb',
      '--gg-brand-accent-rgb'
    ];
    keys.forEach((key) => document.body.style.removeProperty(key));
  }

  function hexToRgbTuple(input) {
    const value = String(input || '').trim().replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(value)) return '';
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return `${r}, ${g}, ${b}`;
  }

  function applyBranding(activeProfile) {
    if (!el.sidebarBrandName || !el.sidebarLogoImg) return;

    const role = String(activeProfile?.roleCode || '').toUpperCase();
    const tenantId = String(activeProfile?.tenantId || '').trim();
    const tenantName = String(activeProfile?.tenantName || '').trim();
    const defaultLogo = './assets/brand/logo-mark-64.png';

    const map = getInstitutionBrandingMap();
    const branded = map[tenantId] || {};
    const isCompanyRole = COMPANY_ROLES.has(role);

    const brandName = isCompanyRole
      ? 'Gurukul Genius'
      : (String(branded.name || tenantName || 'Institution').trim() || 'Institution');
    const brandLogo = isCompanyRole
      ? './assets/brand/logo-mark-64.png'
      : (String(branded.logoUrl || (activeProfile?.tenantLogoUrl ? window.GG_CONFIG.API_ROOT + activeProfile.tenantLogoUrl : '')).trim() || defaultLogo);

    el.sidebarBrandName.textContent = brandName;
    el.sidebarBrandName.title = brandName;
    el.sidebarLogoImg.toggleAttribute('data-product-mark',brandLogo===defaultLogo);
    el.sidebarLogoImg.src = window.GGAsset?.(brandLogo)||brandLogo;
    el.sidebarLogoImg.alt = `${brandName} logo`;

    if (isCompanyRole) {
      clearInstitutionThemeTokens();
      return;
    }

    const primary = String(branded.primaryColor || '').trim();
    const secondary = String(branded.secondaryColor || '').trim();
    const accent = String(branded.accentColor || '').trim();
    if (!primary && !secondary && !accent) {
      clearInstitutionThemeTokens();
      return;
    }

    const activeColor = primary || accent || '#1565c0';
    const dotColor = secondary || primary || '#1e88e5';
    const defaultColor = accent || primary || '#355164';
    const borderColor = hexToRgba(activeColor, 0.28) || '#d6e3f2';
    const bgColor = hexToRgba(activeColor, 0.08) || '#f8fbff';
    const hoverBg = hexToRgba(activeColor, 0.14) || '#eef6ff';
    const activeBg = hexToRgba(activeColor, 0.18) || '#e9f0ff';
    const activeRgb = hexToRgbTuple(activeColor) || '31, 103, 255';
    const secondaryRgb = hexToRgbTuple(dotColor) || activeRgb;
    const accentRgb = hexToRgbTuple(defaultColor) || activeRgb;

    document.body.style.setProperty('--gg-icon-default', defaultColor);
    document.body.style.setProperty('--gg-icon-muted', dotColor);
    document.body.style.setProperty('--gg-icon-border', borderColor);
    document.body.style.setProperty('--gg-icon-bg', bgColor);
    document.body.style.setProperty('--gg-icon-hover-bg', hoverBg);
    document.body.style.setProperty('--gg-icon-active', activeColor);
    document.body.style.setProperty('--gg-icon-active-bg', activeBg);
    document.body.style.setProperty('--gg-icon-active-border', borderColor);
    document.body.style.setProperty('--gg-icon-sub-dot', dotColor);
    document.body.style.setProperty('--gg-brand-primary', activeColor);
    document.body.style.setProperty('--gg-brand-secondary', dotColor);
    document.body.style.setProperty('--gg-brand-accent', defaultColor);
    document.body.style.setProperty('--gg-brand-primary-rgb', activeRgb);
    document.body.style.setProperty('--gg-brand-secondary-rgb', secondaryRgb);
    document.body.style.setProperty('--gg-brand-accent-rgb', accentRgb);
  }

  function applyRoleGatedNav() {
    for(const id of ['botLauncher','guruTabBtn']){
      const node=document.getElementById(id);
      if(node)node.hidden=!botAvailable();
    }
    if(!botAvailable()){
      el.botPanel?.classList.add('hidden');
      el.botNudge?.classList.add('hidden');
    }
    for(const [name,shown] of Object.entries(roleGates(currentRoleCode()))){
      document.querySelectorAll('.'+name).forEach(node=>node.classList.toggle('hidden',!shown));
    }
  }

  function renderContext(activeProfile, profiles) {
    if(state.activeProfile?.profileId!==activeProfile?.profileId){
      state.wards=[];
      state.activeWardId='';
    }
    state.activeProfile = activeProfile || null;
    state.navSections=readNavSections();
    document.getElementById('pageFinder')?.remove();
    const finder=document.getElementById('findPage');
    finder.hidden=!state.permissionsLoaded;
    finder.onclick=openPageFinder;
    state.profiles = Array.isArray(profiles) ? profiles : [];
    state.activeNavKey = String(state.activeNavKey || 'dashboard');

    const campusLabel = activeProfile?.campusName || activeProfile?.campusId || '-';
    const roleDisplay = roleLabel(activeProfile);

    if (el.activeContextCard) {
      const tenantLabel = activeProfile?.tenantName || activeProfile?.tenantId || '-';
      el.activeContextCard.innerHTML = `
        <strong>${activeProfile?.name || '-'} (${roleDisplay})</strong>
        <div class="context-meta">Institution: ${tenantLabel}</div>
        <div class="context-meta">Campus: ${campusLabel}</div>
      `;
    }

    const navRoot = document.querySelector('.dash-nav');
    if (navRoot instanceof HTMLElement) navRoot.innerHTML = renderNav(state.activeNavKey, currentRoleCode());
    const mobileBottom = document.getElementById('mobileBottomNav');
    if (mobileBottom instanceof HTMLElement) mobileBottom.outerHTML = renderMobileBottomNav(state.activeNavKey);
    collectElements();
    applyBranding(activeProfile);
    applyRoleGatedNav();
    renderWardSelect();

    if (!el.profileSelect) return;
    const canSwitch = Array.isArray(profiles) && profiles.length > 1;
    el.profileSelect.classList.toggle('hidden', !canSwitch);
    state.suppressSelectChange = true;
    el.profileSelect.innerHTML = '';

    if (!canSwitch) {
      if (!isWardAwareRole(currentRoleCode())) {
        setMessage('');
      }
      state.suppressSelectChange = false;
      return;
    }

    const varies=key=>new Set(profiles.map(p=>p[key]||'')).size>1;
    const school=varies('tenantId'),role=varies('roleCode'),site=varies('campusId');
    el.profileSelect.title='Switch '+[school&&'school',site&&'campus',role&&'role'].filter(Boolean).join(' / ');
    const labels=profiles.map(p=>[role&&roleLabel(p),school&&p.tenantName,site&&(p.campusName||'Institution-wide')]
      .filter(Boolean).join(' / ')||roleLabel(p));
    profiles.forEach((p,index) => {
      const opt = document.createElement('option');
      opt.value = p.profileId;
      opt.textContent = labels[index]+(labels.indexOf(labels[index])!==labels.lastIndexOf(labels[index])?' ('+(index+1)+')':'');
      if (p.profileId === activeProfile.profileId) opt.selected = true;
      el.profileSelect.appendChild(opt);
    });

    state.suppressSelectChange = false;
  }

  let accessRefreshTimer;
  function scheduleAccessRefresh() {
    clearTimeout(accessRefreshTimer);
    accessRefreshTimer = setTimeout(() => {
      if (state.sessionToken) loadContext().catch(() => setMessage('Unable to refresh access.', true));
    }, 300);
  }

  function revokeOfflineReads(){
    if(!window.GGSession)return;
    localStorage.setItem('gg_read_epoch',crypto.randomUUID());
    window.dispatchEvent(new Event('gg:reads-revoked'));
  }

  function clearLocalSnapshots() {
    invalidateReads();
    window.GGWork?.stopRecovery();
    try {sessionStorage.removeItem('gg_pending_web');} catch (_) {}
    void window.GGBackground?.({op:'clear'});
    try { localStorage.removeItem('gg_mobile_vault'); } catch (_) {}
    try { sessionStorage.removeItem('gg_snapshot_key'); } catch (_) {}
    if (window.GGSync) void window.GGSync.clear();
    else {
      // Logout also runs on pages that do not load the offline helpers.
      try { window.indexedDB.deleteDatabase('gg-session-sync'); } catch (_) {}
    }
  }

  // Concurrent requests share the same verification, never a previous permission grant.
  const startupRequests = new Map();
  function showUpdate(update,auth){
    const key='gg_update_later:'+update.url+':'+update.latest;
    if(!update.required&&Number(localStorage.getItem(key))>Date.now())return;
    document.getElementById('mobileUpdate')?.remove();
    const layer=document.createElement('section');
    layer.id='mobileUpdate';
    layer.dataset.required=String(update.required);
    layer.setAttribute('role','dialog');
    layer.setAttribute('aria-modal','true');
    layer.setAttribute('aria-labelledby','updateTitle');
    layer.innerHTML='<div><h2 id="updateTitle"></h2><p></p><a class="pill primary">Update in store</a> <button class="pill"></button></div>';
    layer.querySelector('h2').textContent=update.required?'Update required':'An update is available';
    layer.querySelector('p').textContent=update.required?
      'Update the app to continue. To keep saved work, do not uninstall it.':
      'Update now or choose Later to be reminded tomorrow.';
    const link=layer.querySelector('a'),button=layer.querySelector('button');
    link.href=update.url;
    link.rel='noreferrer';
    button.textContent=update.required?'Check again':'Later';
    if(update.required){
      const others=(auth.profiles||[]).filter(p=>p.tenantId!==auth.activeProfile?.tenantId);
      if(others.length){
        const select=document.createElement('select');
        select.setAttribute('aria-label','Switch school');
        select.add(new Option('Switch school...', ''));
        for(const p of others)select.add(new Option([p.tenantName,roleLabel(p),p.campusName].filter(Boolean).join(' / '),p.profileId));
        select.onchange=async()=>{
          if(!select.value)return;
          select.disabled=true;
          try{
            if(window.GGSync?.nativeRecords&&!await safeSchoolSwitch()){
              select.disabled=false;
              select.value='';
              layer.querySelector('p').textContent='Finish syncing saved work before switching schools.';
              return;
            }
            const out=await postJson(api('/auth/profile/select'),{token:state.sessionToken,profileId:select.value});
            if(!out.ok||out.activeProfile?.profileId!==select.value)throw Error();
            await storeAuth({...auth,activeProfile:out.activeProfile});
            location.replace('./dashboard.html');
          }catch{
            select.disabled=false;select.value='';
            layer.querySelector('p').textContent='School switch failed. Please try again.';
          }
        };
        button.after(select);
      }
    }
    const previous=document.activeElement;
    const siblings=Array.from(document.body.children).filter(node=>!node.inert);
    siblings.forEach(node=>node.inert=true);
    button.onclick=()=>{
      if(update.required)return location.reload();
      localStorage.setItem(key,String(Date.now()+86400000));
      siblings.forEach(node=>node.inert=false);
      layer.remove();previous?.focus();
    };
    layer.onkeydown=e=>{
      if(e.key==='Escape'&&!update.required)button.click();
      if(e.key==='Tab'){
        const last=layer.querySelector('select:not(:disabled)')||button;
        if(e.shiftKey&&document.activeElement===link){e.preventDefault();last.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();link.focus();}
      }
    };
    document.body.append(layer);
    link.focus();
  }
  function bootstrap(token) {
    if (!navigator.onLine) return Promise.resolve({ok:false,offline:true,error:'Offline. Reconnect to verify access.'});
    if (!startupRequests.has(token)) {
      const request = (async()=>{
        try {
          const headers={Authorization:'Bearer '+token};
          let device;
          if(window.GG_CONFIG?.nativeApp){
            try{device=await window.GGDevice?.compatibility?.();}catch{ /* Legacy bridge. */ }
            if(device?.platform&&device.appId&&device.build)
              headers['X-GG-App']=[device.platform,device.appId,device.build].join(':');
          }
          const response=await fetch(api('/auth/me/bootstrap'),{
            headers,cache:'no-store',...(window.GGSession&&typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(10000)}:{})
          });
          if (response.status>=500) return {ok:false,offline:true,error:'School server unavailable. Retry later.'};
          const payload=await response.json();
          if(payload.update){
            const valid=device?.platform==='android'?
              payload.update.url==='https://play.google.com/store/apps/details?id='+device.appId:
              device?.platform==='ios'&&/^https:\/\/apps\.apple\.com\/app\/id[1-9][0-9]{4,17}$/.test(payload.update.url);
            if(!valid)return {ok:false,offline:true,error:'Unable to verify the update.'};
            if(response.status===426&&payload.update.required)return payload;
          }
          return response.ok ? payload : {ok:false,unauthorized:response.status===401,denied:[401,403].includes(response.status),error:payload.error||'Unable to verify access.'};
        } catch (error) {
          return {ok:false,offline:error instanceof TypeError||error?.name==='TimeoutError',error:'Unable to reach the server.'};
        }
      })().finally(()=>startupRequests.delete(token));
      startupRequests.set(token,request);
    }
    return startupRequests.get(token);
  }
  let contextVersion = 0;
  let networkUnavailable=false;
  let workspace=null;
  function mountWorkspace(profile,profiles,groups,chosen,routes,copy,valid,transport,projection){
    closeInbox();
    inboxRequest?.abort();
    const owner=workspace?.owner||state.activeProfile;
    const group=groups.find(g=>g.id===chosen);
    if(!valid()||!group)throw Error();
    const context=group.context?.[0]?.context;
    workspace={owner,routes,context};
    networkUnavailable=true;
    state.activePermissions=context?.permissions?.map(normalizePermissionCode)|| (routes.has('notifications_communication')?['communication.family']:[]);
    state.activeFeatureFlags={...Object.fromEntries((context?.disabled||[]).map(k=>[k,false])),BOT_ASSISTANT:false};
    state.pins=[];
    state.permissionsLoaded=true;
    savedScreen=null;
    const status=document.getElementById('pageAccessStatus');
    status.hidden=true;
    const host=status.nextElementSibling;
    host.style.display='grid';
    const readers={fees_collections:['fees'],library:['library'],exams_dashboard:['exams'],homework_parent:['homework','#hwpFeed'],attendance_parent:['attendance','.atp-root'],
      circulars_feed:['circulars','#cfBucket'],notice_board:['notices','#nbPageSize'],
      ...(new URLSearchParams(location.search).get('view')==='messages'?{notifications_communication:['chats','#inboxCard']}:{}),
      academic_calendar:['calendar','#ttAgenda'],timetable:['timetable','#ttAgenda']};
    for(const id of ['inboxBell','inboxAlert'])document.getElementById(id).hidden=true;
    renderContext(profile,profiles);
    state.wards=isWardAwareRole(profile.roleCode)?groups.map(g=>({studentId:g.id,campusId:g.campusId,fullName:g.label})):[];
    state.activeWardId=state.wards.length?chosen:'';
    renderWardSelect();
    setBusy(false);
    const family=isWardAwareRole(profile.roleCode);
    if(!family&&!profile.campusId&&groups.length>1){
      const picker=document.createElement('select');
      picker.setAttribute('aria-label','Switch campus');
      picker.replaceChildren(...groups.map(g=>new Option(g.label,g.id,false,g.id===chosen)));
      picker.onchange=()=>window.GGSchools.select(profile,picker.value,profiles);
      el.profileSelect.after(picker);
    }
    const path=routeName(),params=new URLSearchParams(location.search);
    const key=({homework_calendar:'homework_parent',homework_detail:profile.roleCode==='TEACHER'&&params.get('from')!=='parent'?'manage_homework':'homework_parent',circular_detail:'circulars_feed',attendance_leaves:'leaves_root'})[path]||path;
    const matches=[['institutionId',profile.tenantId],['campusId',group.campusId],['studentId',family?chosen:null]]
      .every(([k,v])=>!params.has(k)||params.get(k)===v);
    const record={syncedAt:copy.syncedAt,expires:copy.expires};
    if(family&&savedRoutes[path]?.startsWith('feed:view:'))
      record.expires=Math.min(copy.expires,copy.syncedAt+8*3600000);
    let ready=false;
    if(record.expires>Date.now()&&matches&&key===state.activeNavKey&&routes.has(key)&&isItemAllowedByPermission({key})&&valid()){
      if(path==='dashboard'&&host.querySelector('#roleHome')){
        projection??={current:{actions:[...routes].filter(k=>k!=='dashboard'),widgets:[]},data:{},periods:[],campuses:[],
          canManage:false,student:family?group.label:undefined,serverTime:copy.day+'T12:00:00+05:30'};
        ready=true;
      }else if(path==='manage_homework'&&group.actions.includes('publishWork')&&group.classes?.length){
        record.rows=group.homework||[];
        const classes=group.classes;
        const distinct=field=>[...new Set(classes.map(c=>c[field]))].map(id=>({id,name:classes.find(c=>c[field]===id).title}));
        Object.assign(record,{courses:distinct('courseId'),academicYears:distinct('yearId'),
          sections:classes.map(c=>({id:c.id,name:c.title,campusId:group.campusId,academicYearId:c.yearId,courseId:c.courseId})),
          ...context?.editor,classes,canCreate:true,canEvaluate:false,viewerType:profile.roleCode,
          institutions:[{id:profile.tenantId,name:profile.tenantName}],campuses:[{id:group.campusId,name:group.label}]});
        ready=true;
      }else if(path==='students'&&profile.roleCode==='TEACHER'){
        record.classes=group.attendance.filter(r=>r.members?.length).map(r=>({label:r.title,students:r.members}));
        ready=record.classes.length>0;
      }else if(path==='attendance_take'&&group.actions.includes('register')){
        Object.assign(record,{profileId:profile.profileId,institutionId:profile.tenantId,day:copy.day,
          classes:(group.attendance||[]).filter(r=>r.policy?.campusId===group.campusId&&r.members?.length)
            .map(r=>({...r.policy,students:r.members}))});
        ready=record.classes.length>0&&window.GGRegister?.matches(record,profile);
      }else if(path==='personal_settings'&&context?.leave&&group.actions.includes('employeeLeave')){
        record.value=context.leave;
        ready=true;
      }else if(path==='support'&&group.actions.includes('ticket')){
        ready=true;
      }else if(path==='notifications_communication'&&!['messages','manage'].includes(params.get('view'))&&
        group.actions.includes('alertRead')&&Array.isArray(group.alerts)){
        record.value=group.alerts;
        ready=true;
      }else{
        const detail=path==='homework_detail'||path==='circular_detail';
        const source=({homework_calendar:['homework'],homework_detail:['homework','#hwParentView'],circular_detail:['circulars'],
          attendance_leaves:['leaves']})[path]||readers[path];
        if(source&&(!source[1]||host.querySelector(source[1]))&&Array.isArray(group[source[0]])){
          if(savedRoutes[path]?.startsWith('feed:view:')&&family)
            Object.assign(record,{delta:true,school:profile.tenantId,campus:group.campusId,studentId:chosen,
              title:({fees:'Fees',library:'Issued books',exams:'Exams'})[source[0]]});
          record.rows=group[source[0]].filter(r=>(!detail||r.id===params.get('id'))&&(!r.until||Date.parse(r.until)>Date.now()));
          ready=true;
        }
      }
    }
    if(ready)savedScreen={valid,transport,campusId:group.campusId,groupId:chosen,record,projection};
    else{
      host.replaceChildren();
      status.hidden=false;
      status.textContent=matches?'Connect to your school to load this page. ':'This link is for a different selection. ';
      const back=element('a','Dashboard','pill');
      back.href='./dashboard.html';
      status.append(back);
    }
    return host;
  }

  let savedScreen=null,collection=null;
  const localListeners=new Set();
  function onVerified(fn){
    localListeners.add(fn);
    if(savedScreen?.verified && savedScreen.valid())void Promise.resolve().then(fn).catch(()=>{});
    return ()=>localListeners.delete(fn);
  }
  function invalidateLocalAccess(message){
    revokeOfflineReads();
    if(collection||savedScreen){
      state.permissionsLoaded=false;
      const back=document.createElement('a');
      back.href='./dashboard.html';
      back.textContent='Return to Dashboard';
      const reason=document.createElement('p');
      reason.setAttribute('role','alert');
      reason.textContent=message||'Connect to refresh your access.';
      document.body.replaceChildren(reason,back);
    }
  }
  // Resolve the normal controller as soon as a verified local scope is available.
  // Security checks and scoped deltas continue without remounting that controller.
  async function startCollection(auth,version,name){
    const page=routeName(),query=new URLSearchParams(location.search);
    const teacher=auth.activeProfile?.roleCode==='TEACHER';
    const messages=page==='notifications_communication'&&query.get('view')==='messages';
    const register=teacher&&page==='attendance_take';
    const editor=teacher&&page==='manage_homework';
    if(!name&&!messages&&!register&&!editor)return false;
    const scoped=savedRoutes[page]?.startsWith('feed:view:');
    if(scoped&&!await restoreNavigation(auth,version))return false;
    const saved=await savedCopy(auth);
    if(!saved||!saved.valid()||saved.record.missing||version!==contextVersion)return false;
    if(register&&(saved.record.directoryOnly||query.has('date')&&query.get('date')!==saved.record.day||
      query.has('section')&&!saved.record.classes.some(c=>c.id===query.get('section'))))return false;
    if((!scoped&&!await restoreNavigation(auth,version))||version!==contextVersion||!saved.valid())return false;
    if(name){
      collection=await window.GGData.collection(name);
      if(!collection?.valid()||version!==contextVersion)return false;
    }
    const status=document.getElementById('pageAccessStatus');
    status.hidden=true;
    status.nextElementSibling.style.display='grid';
    savedScreen={...saved,valid:collection?.valid||saved.valid,verified:false};
    const active=savedScreen;
    const check=()=>{
      if(active!==savedScreen)return;
      if(!active.valid()){
        document.body.replaceChildren(element('a','Return to Dashboard','pill'));
        document.body.firstChild.href='./dashboard.html';
        return;
      }
      setTimeout(check,Math.min(2147483647,Math.max(1000,active.record.expires-Date.now()+1)));
    };
    if(!collection)check();
    else if(page==='homework_detail'||page==='circular_detail'){
      const id=query.get('id');
      const update=()=>{
        const row=collection.rows().find(r=>r.id===id);
        active.record.rows=row?[row]:[];
        if(!row){
          const back=element('a','Return to Dashboard','pill');
          back.href='./dashboard.html';
          status.nextElementSibling.replaceChildren(element('p','This item is no longer available.'),back);
        }
      };
      update();
      collection.subscribe(update);
      check();
    }
    setBusy(false);
    return true;
  }
  async function verifyCollection(auth,version){
    const active=savedScreen;
    const current=()=>version===contextVersion&&active===savedScreen&&active.valid();
    let busy=false,retry,delay=5000;
    function retryLater(){
      if(!current()||document.hidden||!navigator.onLine)return;
      retry=setTimeout(verify,delay);
      delay=Math.min(delay*2,120000);
    }
    async function verify(){
      if(!current()||busy||document.hidden||!navigator.onLine)return;
      clearTimeout(retry);
      busy=true;
      try{
        let out=await bootstrap(state.sessionToken);
        if(!current())return;
        if(out.unauthorized&&window.GGSession?.renew&&await window.GGSession.renew()){
          if(!current())return;
          out=await bootstrap(state.sessionToken);
        }
        if(!current())return;
        if(out.offline&&out.error!=='Unable to verify the update.')return retryLater();
        const snap=out.snapshot,p=auth.activeProfile;
        if(!out.ok||out.update?.required||out.requiresPasswordChange||
          !['tenantId','profileId','roleCode','campusId'].every(k=>(out.activeProfile?.[k]??null)===(p[k]??null))||
          snap?.tenantId!==p.tenantId||snap.profileId!==p.profileId||!Array.isArray(snap.effectivePermissions)||
          readPolicy(snap.effectivePermissions.map(normalizePermissionCode).filter(Boolean),normalizeFeatureFlags(snap.effectiveFeatureFlags))!==
            readPolicy(state.activePermissions,state.activeFeatureFlags)){
          invalidateLocalAccess(out.error||'Access changed. Reopen your dashboard.');
          if(out.update?.required)location.replace('./dashboard.html');
          return;
        }
        await applyCompatibility(out.compatibility,version);
        if(!current())return;
        networkUnavailable=false;
        await bindHints(state.activeProfile);
        if(!current())return;
        if(collection)await collection.refresh();
        if(!current())return;
        active.verified=true;
        delay=5000;
        void window.GGFlows?.retry();
        startInbox();
        await Promise.all([...localListeners].map(fn=>fn()));
      }catch{ retryLater(); }
      finally{busy=false;}
    }
    window.addEventListener('online',verify);
    document.addEventListener('visibilitychange',verify);
    window.addEventListener('gg:unlocked',verify);
    window.addEventListener('gg:access-verified',verify);
    await verify();
  }
  const navResource='feed:navigation-v1';
  const navLifetime=7*86400000;
  function refreshPlatformNav(){
    document.getElementById('pageFinder')?.remove();
    const nav = document.querySelector('.dash-nav');
    if (nav) nav.innerHTML = renderNav(state.activeNavKey,currentRoleCode());
  }
  function lockPlatform(){
    networkUnavailable = true;
    refreshPlatformNav();
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
    const status = document.getElementById('pageAccessStatus');
    status.hidden = false;
    status.textContent = platformKeys.has(state.activeNavKey) ? 'Reconnect to use Platform Settings. ' : 'Reconnect to manage school settings. ';
    const retry = document.createElement('button');
    retry.textContent = 'Try again';
    retry.onclick = () => location.reload();
    status.append(retry);
    status.nextElementSibling.style.display = 'none';
    setBusy(false);
  }
  function pageAllowed(){
    const page=location.pathname.split('/').pop().replace(/\.html$/,'');
    if (platformKeys.has(page)) return isItemAllowedByPermission({key:page});
    const aliases={attendance_leaves:state.activeNavKey,homework_calendar:'homework_parent',
      homework_analytics:'manage_homework',homework_detail:'homework_parent'};
    const key=aliases[page]||(NAV_PERMISSION_RULES[page]?page:state.activeNavKey);
    return state.permissionsLoaded && isItemAllowedByPermission({key});
  }

  function schoolProfiles(profiles,active){
    return [active,...profiles.filter(p=>p.profileId!==active.profileId &&
      p.roleCode&&!p.roleCode.startsWith('COMPANY_')).map(p=>({
        profileId:p.profileId,tenantId:p.tenantId,tenantName:p.tenantName,roleCode:p.roleCode,
        roleName:p.roleName,campusId:p.campusId,campusName:p.campusName
      }))];
  }

  // Wi-Fi connectivity alone says nothing about gateway reachability.
  async function savedSwitchNeeded(){
    if(networkUnavailable||!navigator.onLine)return true;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),3000);
    try{
      const response=await fetch(api('/health'),{cache:'no-store',credentials:'omit',signal:controller.signal});
      return response.status===408||response.status>=500;
    }catch{return true;}
    finally{clearTimeout(timer);}
  }

  async function safeSchoolSwitch(){
    try{
      if(await window.GGBackground({op:'switchCheck'})!=='ready')return false;
      const sync=window.GGSync;
      const owner=sync.identity();
      if((await sync.read('draft:workspace-v1'))?.jobs?.length){
        await loadHelper('GGSchools','school-workspaces');
        if(!await window.GGSchools.ready())return false;
      }
      await loadHelper('GGWork','offline-work');
      const work=window.GGWork;
      for(const kind of ['homework','message']){
        const scope=work.draftScope(kind);
        await work.reconcile(scope);
        if((await sync.read(work.draftKey(scope)))?.value?.action)return false;
      }
      await work.reconcile();
      if((await sync.read('attendance-pending'))?.item)return false;
      const flows=await sync.read('workflow-pending');
      if(flows?.body?.items?.length||flows?.blocked?.length)return false;
      return !!owner&&owner===sync.identity();
    }catch{return false;}
  }

  async function saveNavigation(out){
    const sync=window.GGSync;
    if(!sync?.nativeRecords||!state.permissionsLoaded||state.isDemo||out.requiresPasswordChange)return;
    const p=out.activeProfile,owner=sync.identity();
    if(!owner||!p?.tenantId||!p.profileId||!p.roleCode)return;
    const [,session,tenant,profile,role,campus]=JSON.parse(owner);
    if(!session||tenant!==p.tenantId||profile!==p.profileId||role!==p.roleCode||
        (campus??null)!==(p.campusId??null))return;
    const profiles=schoolProfiles(state.profiles,p);
    const lifetime=Math.min(navLifetime,Math.max(1,Number(p.offlineAccessDays)||1)*86400000);
    const wards=state.wards.map(({studentId,fullName,studentName,campusId})=>({studentId,fullName:fullName||studentName,campusId}));
    await sync.write(navResource,{owner,profiles,wards,permissions:state.activePermissions,flags:state.activeFeatureFlags,
      pins:state.pins?.filter(key=>!onlineAdminKeys.has(key)),profile:p,expires:Date.now()+lifetime},lifetime);
  }

  async function restoreNavigation(auth,version){
    const sync=window.GGSync;
    if(!sync?.nativeRecords||auth.isDemo||auth.requiresPasswordChange)return false;
    const owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    if(!owner)return false;
    let nav=await sync.read(navResource);
    if(!nav && document.readyState!=='complete'){
      await new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
      if(version!==contextVersion||owner!==sync.identity()||epoch!==localStorage.getItem('gg_read_epoch'))return false;
      nav=await sync.read(navResource);
    }
    const valid=()=>version===contextVersion && owner===sync.identity() &&
      epoch===localStorage.getItem('gg_read_epoch') && nav?.owner===owner &&
      nav.syncedAt<=Date.now() && Date.now()<nav.expires && nav.expires<=nav.syncedAt+navLifetime;
    if(!valid() || !nav.profile || !Array.isArray(nav.permissions)||!nav.flags||
        !['tenantId','profileId','campusId','roleCode'].every(k=>
          (nav.profile[k]??null)===(auth.activeProfile?.[k]??null)))return false;
    const selected=isWardAwareRole(nav.profile.roleCode)?JSON.parse(owner)[6]:'';
    if(selected&&Array.isArray(nav.wards)&&!nav.wards.some(w=>w?.studentId===selected))return false;
    state.activePermissions=nav.permissions;
    state.activeFeatureFlags=nav.flags;
    state.pins=Array.isArray(nav.pins)?nav.pins:null;
    state.permissionsLoaded=true;
    renderContext(nav.profile,nav.profiles?.length?nav.profiles:[nav.profile]);
    if(isWardAwareRole(nav.profile.roleCode)&&Array.isArray(nav.wards)){
      state.wards=nav.wards;
      state.activeWardId=selected||'';
      renderWardSelect();
    }
    refreshTopTabs(state.activeNavKey);
    document.getElementById('refreshContextBtn')?.addEventListener('click',event=>{
      event.stopImmediatePropagation();
      location.reload();
    },true);
    const expire=()=>{
      if(valid())return;
      state.permissionsLoaded=false;
      document.body.replaceChildren(document.createTextNode('Connect to refresh your access.'));
      window.addEventListener('online',()=>location.reload(),{once:true});
    };
    setTimeout(expire,Math.max(1,nav.expires-Date.now()+10));
    for(const event of ['gg:reads-revoked','gg:unlocked','storage','pageshow','gg:ward-changed'])
      window.addEventListener(event,expire);
    document.addEventListener('visibilitychange',expire);
    if(!pageAllowed()){
      const status=document.getElementById('pageAccessStatus');
      status.hidden=false;
      status.textContent='You do not have access to this page.';
      status.nextElementSibling.style.display='none';
      setBusy(false);
      return new Promise(()=>{});
    }
    return true;
  }
  function readPolicy(permissions,flags){
    return JSON.stringify([[...permissions].sort(),Object.keys(flags).sort().map(k=>[k,flags[k].enabled])]);
  }
  if(window.GGSession)window.addEventListener('gg:access-verified',async()=>{
    if(savedScreen?.verified!==undefined&&!workspace)return;
    if(!savedScreen && !window.GGBundledScreen && !networkUnavailable){
      if(state.sessionToken)await loadContext();
      return;
    }
    const auth=await window.GGSession.read();
    if(!auth?.token)return;
    const out=await bootstrap(auth.token);
    if(out.offline || (await window.GGSession.read())?.token!==auth.token)return;
    const snapshot=out.snapshot;
    if(out.ok && !out.requiresPasswordChange && !out.update?.required &&
       ['tenantId','profileId','campusId','roleCode'].every(k=>(auth.activeProfile?.[k]??null)===(out.activeProfile?.[k]??null)) &&
       snapshot?.profileId===auth.activeProfile.profileId && snapshot.tenantId===auth.activeProfile.tenantId &&
       Array.isArray(snapshot.effectivePermissions) &&
       readPolicy(snapshot.effectivePermissions.map(normalizePermissionCode).filter(Boolean),
         normalizeFeatureFlags(snapshot.effectiveFeatureFlags))===localStorage.getItem('gg_read_policy'))return;
    revokeOfflineReads();
    document.body.replaceChildren(document.createTextNode('Access changed. Reconnect to refresh your account.'));
    location.replace('./dashboard.html');
  });
  // Only screens with a scoped saved renderer can bypass a live bootstrap.
  const savedRoutes=Object.freeze({
    notifications_communication:'feed:private:inbox',personal_settings:'feed:private:employee-leave',
    fees_collections:'feed:view:fees',library:'feed:view:library',exams_dashboard:'feed:view:exams',
    students:'teacher-directory',attendance_take:'teacher-roster',attendance_parent:'feed:attendance',
    manage_homework:'feed:homework-editor',homework_parent:'feed:homework',
    homework_detail:'feed:homework',homework_calendar:'feed:homework',
    circular_detail:'feed:circulars',circulars_feed:'feed:circulars',
    timetable:'feed:timetable',notice_board:'feed:notices',
    academic_calendar:'feed:calendar',attendance_leaves:'feed:leaves'
  });
  const routeName=()=>location.pathname.split('/').pop().replace(/\.html$/,'');
  const localPage=()=>Object.hasOwn(savedRoutes,routeName());
  async function savedCopy(auth){
    const sync=window.GGSync,p=auth.activeProfile;
    if(!window.GGSession || !sync?.mobile || !sync.identity() || !p || auth.isDemo || auth.requiresPasswordChange)return false;
    const name=state.activeNavKey;
    const family=['PARENT','STUDENT'].includes(p.roleCode);
    const path=routeName();
    if(!localPage())return false;
    const resource=path==='notifications_communication'&&new URLSearchParams(location.search).get('view')==='messages'
      ?'feed:private:family:campuses':savedRoutes[path],teacher=p.roleCode==='TEACHER';
    const accessKey=resource==='feed:homework'?'homework_parent':name;
    if(resource.startsWith('feed:private:')){
      if(!state.permissionsLoaded && resource==='feed:private:family:campuses'){
        if(!['PARENT','TEACHER'].includes(p.roleCode))return false;
      }else if(!state.permissionsLoaded||p.roleCode.startsWith('COMPANY_')||!isItemAllowedByPermission({key:path}))return false;
      if(path==='personal_settings'&&(family||!p.campusId||!getCurrentPermissionSet().has('staff.leave.self')))return false;
    }else if(state.permissionsLoaded&&!canSync(accessKey))return false;
    if((['teacher-roster','feed:homework-editor'].includes(resource)&&!teacher)||
       (['feed:attendance','feed:leaves'].includes(resource)&&!family)||
       (['feed:homework','feed:timetable'].includes(resource)&&!teacher&&!family)||
       (path==='attendance_leaves'&&name!=='leaves_root')||
       (path==='circular_detail'&&name!=='circulars_feed')||
       (resource==='feed:notices'&&p.roleCode.startsWith('COMPANY_')))return false;
    const requested=new URLSearchParams(location.search);
    if([['institutionId',p.tenantId],['campusId',p.campusId],['studentId',JSON.parse(sync.identity())[6]]]
      .some(([key,value])=>requested.has(key)&&requested.get(key)!==value))return false;
    if(path==='students'&&(!teacher||!state.permissionsLoaded||!canSync('attendance_take')))return false;
    const owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    let record=name==='attendance_take'?await window.GGRegister?.forToday(p):await sync.read(resource);
    if(resource.startsWith('feed:private:')&&!record?.value)return false;
    if(!record && resource==='feed:homework' && networkUnavailable && sync.nativeRecords)
      record={missing:true,rows:[],syncedAt:Date.now(),expires:Date.now()+navLifetime};
    if(resource.startsWith('feed:view:')){
      const child=getActiveWardRecord();
      if(!family||!child||record?.studentId!==child.studentId||record?.school!==p.tenantId||
        !record?.campus||record.campus!==(child.campusId||p.campusId)||(p.campusId&&record.campus!==p.campusId))return false;
    }
    if(path==='students'&&(!window.GGRegister?.owns(record,p)||!record?.classes?.length))return false;
    if(name==='timetable'){
      const week=await sync.read('feed:work:timetable');
      if(week?.rows?.length && week.syncedAt>(record?.syncedAt||0) && (!p.campusId || week.campus===p.campusId)){
        record={...week,rows:week.rows.map(day=>({id:day.label,body:day.periods.join('\n')||'No scheduled lessons'}))};
      }
    }
    const valid=()=>owner===sync.identity() && epoch===localStorage.getItem('gg_read_epoch') &&
      record?.syncedAt<=Date.now() && Date.now()<record.expires;
    if(!valid() || (family && name!=='notice_board' && !JSON.parse(owner)[6]) ||
      (name==='attendance_take' && (!window.GGRegister?.owns(record,p) || !record.classes?.length)))return false;
    if(path==='homework_detail'||path==='circular_detail'){
      const row=record.rows.find(item=>item.id===requested.get('id'));
      if(!row||row.until&&!(Date.parse(row.until)>Date.now()))return false;
      record={...record,rows:[row],expires:Math.min(record.expires,row.until?Date.parse(row.until):Infinity)};
    }
    return {record,valid};
  }

  // Keep date-only school days independent of device timezone and daylight saving.
  const dayKey=d=>d.toISOString().slice(0,10);
  const localDay=()=>dayKey(new Date(Date.now()-new Date().getTimezoneOffset()*60000));
  const monthLabel=d=>d.toLocaleDateString(undefined,{month:'long',year:'numeric',timeZone:'UTC'});
  function element(tag,text,cls){
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text)n.textContent=text;
    return n;
  }
  function monthView(host,entries,{month,startMonth,preview=false,attendance=false,empty='Nothing scheduled',min,max}={}){
    const today=localDay();
    const start=month||startMonth||today.slice(0,7);
    let cursor=new Date(start+'-01T00:00:00Z');
    if(!Number.isFinite(+cursor))return;
    const box=element('section',null,'gg-month');
    const header=element('div',null,'gm-head'),grid=element('div',null,'gm-grid');
    const details=element('div',null,'gm-detail');
    details.setAttribute('aria-live','polite');
    box.append(header,grid,details);
    host.replaceChildren(box);
    const button=(label,handler)=>{
      const b=element('button',label,'pill');
      b.type='button';
      b.onclick=handler;
      return b;
    };
    function paint(){
      const prefix=dayKey(cursor).slice(0,7);
      const heading=element('strong',monthLabel(cursor));
      header.replaceChildren(heading);
      if(!month&&!preview){
        const change=step=>{cursor.setUTCMonth(cursor.getUTCMonth()+step);paint();};
        const prev=button('Prev',()=>change(-1)),next=button('Next',()=>change(1));
        prev.disabled=prefix<=(min||'1900-01');
        next.disabled=prefix>=(max||'2200-12');
        header.prepend(prev);
        header.append(next);
      }
      grid.replaceChildren();
      const labels=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
      for(const label of labels)grid.append(element('small',label));
      for(let i=0;i<cursor.getUTCDay();i++)grid.append(element('span'));
      let focus,latest;
      const select=(cell,key,items)=>{
        for(const old of grid.querySelectorAll('[aria-pressed=true]'))old.setAttribute('aria-pressed','false');
        cell.setAttribute('aria-pressed','true');
        details.replaceChildren(element('strong',new Date(key+'T00:00:00Z').toLocaleDateString(undefined,
          {weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})));
        for(const item of items)details.append(element('p',item.text));
        if(!items.length)details.append(element('p',empty));
      };
      const counts=new Map();
      for(const d=new Date(cursor);dayKey(d).startsWith(prefix);d.setUTCDate(d.getUTCDate()+1)){
        const key=dayKey(d);
        const items=entries.filter(e=>e.from<=key && key<=(e.to||e.from));
        const label=items.map(i=>i.label).join(', ')||empty;
        const cell=element(preview?'span':'button',String(d.getUTCDate()),'gm-day');
        if(items.length){
          const item=items[0];
          cell.dataset.tone=item.tone||'event';
          cell.append(element('small',attendance?item.mark:String(items.length)));
          counts.set(item.label,(counts.get(item.label)||0)+1);
        }
        cell.setAttribute('aria-label',key+': '+label);
        if(key===today)cell.setAttribute('aria-current','date');
        if(!preview){
          cell.type='button';
          cell.setAttribute('aria-pressed','false');
          cell.onclick=()=>select(cell,key,items);
          if(items.length)latest=cell;
          if(key===today&&items.length)focus=cell;
        }
        grid.append(cell);
      }
      box.querySelector('.gm-counts')?.remove();
      if(attendance)header.after(element('div',Array.from(counts,([label,n])=>label+' '+n).join('  /  ')||empty,'gm-counts'));
      details.replaceChildren();
      if(!preview){
        const initial=focus||latest;
        if(initial)initial.onclick();
        else details.textContent=empty;
      }
    }
    paint();
  }
  const marks={LEAVE:['Leave','Lv'],ABSENT:['Absent','A'],LATE:['Late','L'],HALF_DAY:['Half day','H'],PRESENT:['Present','P']};
  function attendanceEntry(from,counts,body){
    const active=Object.keys(marks).filter(k=>counts[k]>0);
    const tone=active[0];
    if(!tone&&!body)return null;
    const [label,mark]=marks[tone]||['Recorded','*'];
    return {from,tone,label,mark,text:body||active.map(k=>marks[k][0]+': '+counts[k]).join(' / ')};
  }
  function savedAttendance(host,rows,preview=false){
    const child=rows.find(r=>r.id==='student');
    const entries=rows.filter(r=>r.id!=='student').map(r=>{
      const counts={};
      for(const line of r.body.split('\n')){
        const status=line.split(':').pop().trim().toUpperCase().replaceAll(' ','_');
        counts[status]=(counts[status]||0)+1;
      }
      return attendanceEntry(r.date,counts,r.body);
    }).filter(Boolean);
    const end=child?.date||entries[0]?.from||localDay();
    const first=new Date(end.slice(0,10)+'T00:00:00Z');
    first.setUTCDate(first.getUTCDate()-30);
    const calendar=element('div');
    host.append(element('h3',child?.title||'Attendance'),element('p',child?.body),calendar);
    monthView(calendar,entries,{attendance:true,preview,min:(child?.rangeStart||dayKey(first)).slice(0,7),max:end.slice(0,7),
      startMonth:end.slice(0,7),empty:'No saved mark'});
    if(!preview){
      const history=element('details');
      history.append(element('summary',child?.rangeStart?'History since '+child.rangeStart:'History · Last 31 days'));
      for(const e of entries)history.append(element('strong',e.from),element('p',e.text));
      host.append(history);
    }
  }
  function dateDisclosure(host,title,entries){
    const details=element('details',null,'gm-fold');
    const calendar=element('div');
    details.append(element('summary',title),calendar);
    host.replaceChildren(details);
    details.ontoggle=()=>{if(details.open&&!calendar.childElementCount)monthView(calendar,entries);};
  }
  const eventDates=rows=>rows.map(r=>({from:r.date,to:r.through||(r.until?dayKey(new Date(Date.parse(r.until)-1+330*60000)):r.date),
    label:r.title,text:r.title+' · '+r.body}));
  window.GGDates={monthView,attendanceEntry,savedAttendance,dateDisclosure,eventDates};

  async function openSavedScreen(auth){
    const saved=await savedCopy(auth);
    if(!saved)return false;
    const {record,valid}=saved;
    const name=state.activeNavKey,p=auth.activeProfile;
    const family=['PARENT','STUDENT'].includes(p.roleCode);
    state.activeProfile=p;
    savedScreen=saved;
    const status=document.getElementById('pageAccessStatus');
    status.hidden=true;
    status.textContent='';
    status.nextElementSibling.style.display='grid';
    const back=document.createElement('a');
    back.href='./dashboard.html';
    back.className='pill';
    back.textContent='Dashboard';
    if(!networkUnavailable)document.getElementById('refreshContextBtn').addEventListener('click',event=>{
      event.stopImmediatePropagation();
      location.reload();
    },true);
    function check(){
      if(!valid()){
        document.body.replaceChildren(back,document.createTextNode(' Reconnect to refresh this screen.'));
      }
    }
    for(const event of ['gg:unlocked','storage','pageshow','gg:reads-revoked','gg:ward-changed'])window.addEventListener(event,check);
    document.addEventListener('visibilitychange',check);
    const recheck=()=>{
      check();
      if(valid())setTimeout(recheck,Math.min(2147483647,record.expires-Date.now()+50));
    };
    setTimeout(recheck,Math.max(1,Math.min(2147483647,record.expires-Date.now()+50)));
    if(name!=='leaves_root' && !['homework_detail','notifications_communication'].includes(routeName()) && (family || ['students','timetable','homework_parent','academic_calendar','circulars_feed'].includes(name)))
      window.addEventListener('online',async()=>{
        // The workflow listener starts replay on this same event. Don't abort its fetch.
        if(name==='notice_board'||name==='circulars_feed'){
          await Promise.resolve();
          await window.GGFlows?.whenIdle?.();
        }
        if(valid())location.reload();
      },{once:true});
    return true;
  }
  // Bind before the live request. Persist a display projection, never the API response.
  function privateView(page,key){
    const sync=window.GGSync,p=state.activeProfile;
    const allowed=()=>page==='notifications_communication'?isItemAllowedByPermission({key:page}):canSync(page);
    if(!sync?.nativeRecords||!p||p.roleCode.startsWith('COMPANY_')||!allowed())return;
    const owner=sync.identity(),epoch=localStorage.getItem('gg_read_epoch');
    if(!owner)return;
    const valid=()=>owner===sync.identity()&&epoch===localStorage.getItem('gg_read_epoch')&&allowed();
    const ttl=8*3600000,resource='feed:private:'+key;
    return {valid,async save(value){
      if(!valid())return;
      const expires=Date.now()+ttl;
      await sync.write(resource,{value,expires},ttl);
    },async read(){
      if(!valid())return;
      const row=await sync.read(resource);
      if(valid()&&row?.expires>Date.now()&&row.syncedAt<=Date.now())return row;
    }};
  }
  function familyView(){
    if(!savedScreen||!savedRoutes[routeName()]?.startsWith('feed:view:'))return;
    const record=collection?collection.record():savedScreen.record;
    if(!savedScreen.valid()||!Array.isArray(record?.rows))return;
    return record;
  }

  // Live-only commands need a verified session, never the owner of a switched profile.
  function bindFamily(host,label,paint,activate){
    const saved=savedScreen,source=collection;
    let expanded=false,generation=0;
    const action=element('button',label,'pill');
    action.type='button';
    action.hidden=true;
    host.prepend(action);
    const refresh=()=>{
      const record=familyView();
      const revision=++generation;
      if(!record)return invalidateLocalAccess('Reopen your dashboard to check access.');
      if(!expanded)void paint(record,()=>revision===generation&&!expanded&&saved.valid());
    };
    source?.subscribe(refresh);
    refresh();
    if(!source||saved.transport)return;
    onVerified(()=>{if(saved.valid()&&!expanded)action.hidden=false;});
    action.onclick=()=>{
      if(!saved.valid()||!saved.verified||expanded)return;
      expanded=true;
      action.remove();
      void activate();
    };
  }

  async function recoverNoticeBoard(){
    if(state.activeNavKey!=='notice_board'||!window.GGSession||savedScreen)return false;
    const auth=await window.GGSession.read();
    if(!auth?.token||auth.token!==state.sessionToken||auth.activeProfile?.profileId!==state.activeProfile?.profileId)return false;
    return openSavedScreen(auth);
  }
  if (window.GGSession) window.addEventListener('gg:renewed',event=>{state.sessionToken=event.detail.token;});
  const storeAuth=value=>window.GGSession?window.GGSession.update(value):localStorage.setItem('gg_auth',JSON.stringify(value));
  async function loadContext() {
    if(workspace||collection)return location.reload();
    invalidateReads();
    const version = ++contextVersion;
    const authRaw = localStorage.getItem('gg_auth');
    if (!authRaw) {
      goToLogin('unauthorized');
      return;
    }

    const auth = window.GGSession?await window.GGSession.read():JSON.parse(authRaw);
    if (!auth) return goToLogin('unauthorized');
    state.sessionToken = String(auth.token || '').trim();
    state.isDemo = Boolean(auth.isDemo);
    state.demoRoleCode = String(auth.demoRoleCode || '').trim();
    state.demoRoleName = String(auth.demoRoleName || '').trim();
    try {
      const lastNudgeToken = String(sessionStorage.getItem('gg_bot_nudge_token') || '').trim();
      if (state.sessionToken && lastNudgeToken !== (auth.session||state.sessionToken)) {
        sessionStorage.setItem('gg_bot_nudge_token', auth.session||state.sessionToken);
        sessionStorage.removeItem('gg_bot_nudge_seen');
      }
    } catch (_err) {
      // ignore
    }
    if (!state.sessionToken) {
      goToLogin('unauthorized');
      return;
    }

    if(window.GGSession && !window.GGSync)await loadHelper('GGSync','session-sync').catch(()=>{});
    if(window.GGSync?.nativeRecords&&!auth.isDemo&&!auth.requiresPasswordChange&&auth.activeProfile?.roleCode&&
       !auth.activeProfile.roleCode.startsWith('COMPANY_')){
      const saved=await window.GGSync.read('feed:school:v1:selection');
      if(version!==contextVersion)return;
      if(saved?.expires>Date.now()){
        await loadHelper('GGSchools','school-workspaces');
        await loadHelper('GGData','offline-data');
        const nav=await window.GGSync.read(navResource);
        if(version!==contextVersion)return;
        if(!platformPage()&&nav?.owner===window.GGSync.identity()&&nav.syncedAt<=Date.now()&&nav.expires>Date.now()&&
           nav.expires<=nav.syncedAt+navLifetime&&Array.isArray(nav.profiles)){
          state.activeProfile=auth.activeProfile;
          if(await window.GGSchools.restoreSelection(nav.profiles,nav.expires)){
            if(savedScreen){
              const resource=savedRoutes[routeName()];
              if(resource?.startsWith('feed:view:'))collection=await window.GGData.collection(resource.slice(10),savedScreen);
              else if(['homework_parent','notice_board','circulars_feed','attendance_parent','homework_detail','circular_detail','homework_calendar','timetable','academic_calendar','attendance_leaves'].includes(routeName()))
                collection=await window.GGData.collection(resource.slice(5),savedScreen);
              return;
            }
            return new Promise(()=>{});
          }
        }
        // Never fall through to the owner's page for a stale destination.
        if(version!==contextVersion)return;
        const status=document.getElementById('pageAccessStatus');
        status.hidden=false;
        status.textContent='This selection is no longer available. ';
        const back=element('button','Return to '+roleLabel(auth.activeProfile),'pill');
        back.onclick=()=>window.GGSchools.select(auth.activeProfile,null,[auth.activeProfile]);
        status.append(back);
        setBusy(false);
        return new Promise(()=>{});
      }
    }
    const workflowPath=routeName();
    const workflow=window.GGSync?.nativeRecords&&!platformPage()&&version===1&&
      Object.values(window.GGFlows?.routes||{}).includes(workflowPath);
    let restoredWork=false;
    if(workflow){
      restoredWork=await restoreNavigation(auth,version).catch(()=>false);
      if(version!==contextVersion)return;
      if(restoredWork){
        const status=document.getElementById('pageAccessStatus'),host=status.nextElementSibling;
        const selection=await window.GGFlows.bindSelection(host,workflowPath);
        if(version!==contextVersion)return;
        if(selection?.valid()){
          status.hidden=true;host.style.display='grid';
          setBusy(false);
          networkUnavailable=true;
          savedScreen={valid:selection.valid,verified:false};
          // Continue the original page loader only after live access is verified.
          await new Promise(resolve=>{
            const stop=onVerified(()=>{
              stop();
              selection.activate(()=>{savedScreen=null;resolve();});
            });
            void verifyCollection(auth,version);
          });
          return;
        }
      }
    }
    if(!platformPage() && window.GGSync?.nativeRecords && version===1 && localPage()){
      if(savedRoutes[routeName()].startsWith('feed:view:'))await loadHelper('GGData','offline-data');
      const name=window.GGData?.sourceFor?.(routeName(),auth.activeProfile);
      if(await startCollection(auth,version,name)){
        networkUnavailable=!navigator.onLine;
        void verifyCollection(auth,version);
        return;
      }

    }
    let out = window.GGBundledScreen?{ok:false,offline:true}:await bootstrap(state.sessionToken);
    if (!out.ok && !out.update && !out.offline && window.GGSession && !auth.isDemo && !auth.requiresPasswordChange) {
      try { if (await window.GGSession.renew()) out=await bootstrap(state.sessionToken); }
      catch {out={ok:false,error:'Reconnect to verify your session.'};}
    }
    if (version !== contextVersion) return;
    networkUnavailable=out.offline===true;
    if(out.update?.required){
      revokeOfflineReads();
      closeInbox();
      state.permissionsLoaded=false;
      setBusy(false);
      showUpdate(out.update,auth);
      // Do not run the page's post-boot loaders or treat this as a logout.
      return new Promise(()=>{});
    }
    if(document.getElementById('mobileUpdate')?.dataset.required==='true'){
      if(out.ok)location.reload();
      return;
    }
    if (platformPage() && (networkUnavailable || !navigator.onLine) && !out.denied) {
      lockPlatform();
      return;
    }
    if (!out.ok) {
      if(networkUnavailable && out.error!=='Unable to verify the update.' && window.GGSession){
        const restored=restoredWork||await restoreNavigation(auth,version).catch(()=>false);
        if(!restored){
          if(version!==contextVersion)return;
          setBusy(false);
          const status=document.getElementById('pageAccessStatus');
          status.hidden=false;
          status.nextElementSibling.style.display='none';
          status.textContent='Connect to your school to refresh access.';
          window.addEventListener('online',()=>location.reload(),{once:true});
          return new Promise(()=>{});
        }
        if(localPage() && await openSavedScreen(auth))return;
        if(state.activeNavKey==='dashboard' && document.getElementById('roleHome') && window.GGDashboardSync){
          const profile=state.activeProfile;
          const sites=await window.GGSchools?.campusChoices?.(profile);
          if(version!==contextVersion)return;
          if(sites?.length>1){
            const campus=document.createElement('select');
            campus.className='profile-combo';
            campus.setAttribute('aria-label','Switch campus');
            campus.add(new Option('All campuses',''));
            for(const site of sites)campus.add(new Option(site.label,site.id));
            campus.onchange=async()=>{
              const id=campus.value;
              campus.value='';
              if(!id||version!==contextVersion)return;
              try{await window.GGSchools.select(profile,id,state.profiles);}
              catch{setMessage('Connect to refresh campus access.');}
            };
            el.profileSelect.after(campus);
          }
          const status=document.getElementById('pageAccessStatus');
          status.hidden=true;
          status.nextElementSibling.style.display='grid';
          return;
        }
        if(state.activeNavKey==='sync_center')return;
        const status=document.getElementById('pageAccessStatus');
        const host=status.nextElementSibling;
        host.style.display='none';
        status.hidden=false;
        status.textContent='Connect to your school to load this page.';
        if(workflow&&restoredWork){
          const id=window.GGSync.identity();
          savedScreen={valid:()=>!!id&&window.GGSync.identity()===id&&pageAllowed(),verified:false};
          onVerified(()=>location.reload());
          void verifyCollection(auth,version);
        }else window.addEventListener('online',()=>location.reload(),{once:true});
        setBusy(false);
        return new Promise(()=>{});
      }
      if (window.GGSession && localStorage.getItem('gg_draft_reauth')) return goToLogin('session-expired');
      closeInbox();
      if (String(out.error || '').toLowerCase().includes('expired')) {
        if (window.GGSession) await window.GGSession.expire();
        localStorage.removeItem('gg_auth');
        goToLogin('session-expired');
        return;
      }
      state.permissionsLoaded = false;
      if (!networkUnavailable) {
        if(window.GGSession)revokeOfflineReads();
        else clearLocalSnapshots();
      }
      renderContext(null, []);
      const status = document.getElementById('pageAccessStatus');
      if (status) {
        status.hidden = false;
        status.textContent = out.error || 'Unable to load context';
        status.nextElementSibling.style.display = 'none';
      }
      return;
    }

    await applyCompatibility(out.compatibility,version);
    if(version!==contextVersion)return;
    if(out.update&&!document.getElementById('mobileUpdate'))showUpdate(out.update);
    window.dispatchEvent(new Event('gg:compatibility'));
    state.activePermissions = [];
    state.activeFeatureFlags = {};
    state.permissionsLoaded = false;
    const effective = out;
    if (effective?.ok && effective.snapshot?.profileId === out.activeProfile?.profileId &&
        effective.snapshot?.tenantId === out.activeProfile?.tenantId &&
        Array.isArray(effective.snapshot?.effectivePermissions)) {
      state.activePermissions = effective.snapshot.effectivePermissions
        .map((code) => normalizePermissionCode(code))
        .filter(Boolean);
      state.activeFeatureFlags = normalizeFeatureFlags(effective.snapshot.effectiveFeatureFlags);
      state.permissionsLoaded = true;
    }

    const currentPage = String(window.location.pathname.split('/').pop() || '').trim();
    if (Boolean(out.requiresPasswordChange) && currentPage !== 'first_login_password_change.html') {
      clearLocalSnapshots();
      await storeAuth({
        ...auth,
        profiles: out.profiles || [],
        activeProfile: out.activeProfile || null,
        requiresPasswordChange: true,
        isDemo: Boolean(auth.isDemo),
        demoRoleCode: String(auth.demoRoleCode || ''),
        demoRoleName: String(auth.demoRoleName || ''),
        demoInstitutionCode: String(auth.demoInstitutionCode || '')
      });
      goToFirstLoginPasswordChange();
      return;
    }

    await storeAuth({
      ...auth,
      profiles: out.profiles || [],
      activeProfile: out.activeProfile || null,
      requiresPasswordChange: Boolean(out.requiresPasswordChange),
      isDemo: Boolean(auth.isDemo),
      demoRoleCode: String(auth.demoRoleCode || ''),
      demoRoleName: String(auth.demoRoleName || ''),
      demoInstitutionCode: String(auth.demoInstitutionCode || '')
    });

    state.pins=Array.isArray(out.navigation?.pins)?out.navigation.pins:null;
    renderContext(out.activeProfile, out.profiles || []);
    if(window.GGSession){
      const membership=state.profiles.map(p=>JSON.stringify([p.tenantId,p.profileId,p.campusId,p.roleCode,p.academicYearEnd])).sort();
      const rules=JSON.stringify(['dashboard','academic_calendar','attendance_parent','attendance_take','homework_parent','notice_board','timetable','marks_entry','planning',
        'transport','hostel','manage_library','school_store','facilities','support','fixed_assets','governance','accreditation'].map(canSync).concat([...state.activePermissions].sort(),
        Object.keys(state.activeFeatureFlags).filter(k=>!state.activeFeatureFlags[k].enabled).sort(),membership));
      if(!state.permissionsLoaded || rules!==localStorage.getItem('gg_read_rules'))revokeOfflineReads();
      localStorage.setItem('gg_read_rules',rules);
      localStorage.setItem('gg_read_policy',readPolicy(state.activePermissions,state.activeFeatureFlags));
    }
    if (window.GGRegister && state.permissionsLoaded && !canSync('attendance_take')) {
      await window.GGSync.write('teacher-roster',{},0).catch(()=>{});
      await window.GGSync.write('teacher-directory',{},0).catch(()=>{});
    }
    if(window.GGRegister && state.activeNavKey==='attendance_take' && state.permissionsLoaded &&
        canSync('attendance_take') && new URLSearchParams(location.search).get('offline')==='1' &&
        await openSavedScreen(out))return;
    const status = document.getElementById('pageAccessStatus');
    if (status) {
      const pageKey = currentPage.replace(/\.html$/, '');
      const aliases = {
        attendance_leaves: state.activeNavKey,
        homework_calendar: 'homework_parent',
        homework_analytics: 'manage_homework',
        homework_detail: 'homework_parent'
      };
      const key = aliases[pageKey] || (NAV_PERMISSION_RULES[pageKey] ? pageKey : state.activeNavKey);
      const allowed = pageAllowed();
      if (!allowed && ['academic_calendar','students','attendance_take','manage_homework','notifications_communication'].includes(key)) {
        if(window.GGSession)revokeOfflineReads();
        else clearLocalSnapshots();
      }
      status.hidden = allowed;
      status.textContent = allowed ? '' : state.permissionsLoaded
        ? 'You do not have access to this page.' : 'Unable to verify access. Please refresh.';
      status.nextElementSibling.style.display = allowed ? '' : 'none';
      if (allowed) refreshTopTabs(state.activeNavKey);
    }
    await hydrateWards(out.activeProfile || null);
    if(version!==contextVersion)return;
    await saveNavigation(out).catch(()=>{});
    if(window.GG_CONFIG?.nativeApp && state.permissionsLoaded && !state.isDemo)
      await bindHints(out.activeProfile);
    if(state.permissionsLoaded && !state.isDemo)window.GGData?.start();
    if(state.permissionsLoaded && !state.isDemo && window.GGSync?.nativeRecords && state.activeNavKey==='dashboard' && window.GGSchools){
      const profiles=schoolProfiles(state.profiles,state.activeProfile);
      void window.GGSchools.prepare(profiles,version===1).catch(()=>{});
    }
    if (!state.isDemo && state.permissionsLoaded && window.GG_CONFIG?.nativeApp &&
        location.pathname.endsWith('/dashboard.html')) {
      void resumeWebWork(true).catch(()=>setMessage('Check pending drafts in Sync Center.',true));
      void window.GGFlows?.retry();
    } else if (!state.isDemo && !window.GG_CONFIG?.nativeApp && state.permissionsLoaded) {
      void resumeWebWork().catch(()=>setMessage('Unable to check pending work. Keep this tab open and retry.',true));
    }
    syncDemoSessionBanner();
    await registerNativePushToken(out.activeProfile);
    if (window.GGSession && window.GGDevice && !state.isDemo && state.permissionsLoaded &&
        (/\/(dashboard|sync_center)\.html$/.test(location.pathname)||monitored||recoveryId)) {
      void startDiagnostics().catch(()=>{});
    }
    await consumeNotificationTap();
    startInbox();
  }

  const loadingHelpers=new Map();
  function loadHelper(name,file){
    if(window[name])return Promise.resolve();
    if(!loadingHelpers.has(name)){
      const task=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.onload=()=>window[name]?resolve():reject(Error('Helper unavailable'));
        script.onerror=reject;
        script.src=window.GGAsset?.('./'+file+'.js')||'./'+file+'.js';
        document.head.append(script);
      }).finally(()=>loadingHelpers.delete(name));
      loadingHelpers.set(name,task);
    }
    return loadingHelpers.get(name);
  }
  let diagnostics;
  async function startDiagnostics(){
    if (!diagnostics) diagnostics=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=window.GGAsset?.('./device-intelligence.js')||'./device-intelligence.js';
      script.onload=resolve;
      script.onerror=reject;
      document.head.append(script);
    });
    await diagnostics;
    window.GGDiagnostics.start();
  }
  async function resumeWebWork(mobile=false){
    if (!mobile && (!sessionStorage.getItem('gg_pending_web') || !sessionStorage.getItem('gg_snapshot_key'))) return;
    await loadHelper('GGSync','session-sync');
    await loadHelper('GGWork','offline-work');
    if (mobile) await window.GGWork.recoverMobileDrafts();
    else await window.GGWork.resumeRecovery();
  }

  let streamController, streamRetry, streamWatch, streamRefresh, streamOnline=false, backoff=1000;
  let initialBadge;
  function startInbox(){
    closeInbox();
    void connectInbox();
    // A successful subscription reconciles on "ready". Bound the wait for older proxies.
    if(streamController)initialBadge=setTimeout(()=>void refreshNotificationInboxSummary(true),1800);
    else if(!document.hidden && navigator.onLine)void refreshNotificationInboxSummary(true);
  }
  function closeInbox() {
    clearTimeout(initialBadge);
    clearTimeout(streamRetry);
    clearTimeout(streamWatch);
    clearTimeout(streamRefresh);
    streamRefresh=null;
    streamOnline=false;
    streamController?.abort();
    streamController=null;
  }

  async function connectInbox() {
    streamController?.abort();
    streamController=null;
    streamOnline=false;
    if (!runtimeEnabled('liveInbox') || document.hidden || !navigator.onLine || !state.activeProfile || !state.sessionToken ||
        !isItemAllowedByPermission({key:'notifications_communication'})) return;
    // Use fetch rather than EventSource so the bearer token never appears in URLs.
    const controller=streamController=new AbortController();
    const watchdog=()=>{
      clearTimeout(streamWatch);
      streamWatch=setTimeout(()=>controller.abort(),45000);
    };
    watchdog();
    try {
      const response=await fetch(api('/notifications/inbox/events'),{
        headers:{Authorization:'Bearer '+state.sessionToken,Accept:'text/event-stream'},
        cache:'no-store',signal:controller.signal
      });
      if(response.status===403)backoff=30000;
      if(streamController===controller&&!response.ok)recordOutcome('liveInbox',false);
      if (!response.ok || !response.headers.get('content-type')?.includes('text/event-stream') ||
          !response.body?.getReader) return;
      const reader=response.body.getReader();
      const decoder=new TextDecoder();
      let pending='';
      while (streamController===controller) {
        const {done,value}=await reader.read();
        if (done || streamController!==controller) break;
        watchdog();
        pending+=decoder.decode(value,{stream:true});
        const events=pending.split('\n\n');
        pending=events.pop();
        for (const event of events) {
          if (event!=='data: ready' && event!=='data: changed') continue;
          recordOutcome('liveInbox',true);
          clearTimeout(initialBadge);
          if(event==='data: changed')activeReads.clear();
          streamOnline=true;
          backoff=1000;
          if (!streamRefresh) streamRefresh=setTimeout(()=>{
            streamRefresh=null;
            void refreshNotificationInboxSummary();
            window.dispatchEvent(new Event('gg:inbox-changed'));
          },100);
        }
      }
    } catch (_) {
      // When suspended or offline, the next connection reconciles missed changes.
    } finally {
      if (streamController===controller) {
        if(!streamOnline&&!document.hidden&&navigator.onLine)recordOutcome('liveInbox',false);
        clearTimeout(streamWatch);
        streamOnline=false;
        streamRetry=setTimeout(connectInbox,backoff+Math.random()*500);
        backoff=Math.min(backoff*2,30000);
      }
    }
  }

  let handlingTap = false;
  async function consumeNotificationTap() {
    if(workspace)return;
    const bridge = window.GGNative;
    if (handlingTap || !bridge?.getPendingNotificationOpen || !state.sessionToken ||
        !isItemAllowedByPermission({key:'notifications_communication'})) return;
    handlingTap = true;
    try {
      const raw = bridge.getPendingNotificationOpen();
      if (!raw) return;
      const tap = JSON.parse(raw);
      const age = Date.now() - Number(tap.openedAt);
      if (age >= 0 && age < 300000 && tap.threadId) {
        const out = await patchJson(api('/notifications/thread/read'), {
          token:state.sessionToken, threadId:tap.threadId
        });
        if (!out.ok) return;
      }
      if (bridge.getPendingNotificationOpen() === raw) {
        bridge.clearPendingNotificationOpen();
        localStorage.removeItem('gg_native_notification_open');
      }
    } catch (_) {
      // Leave the pending tap available if the native bridge is not ready.
    } finally {
      handlingTap = false;
    }
  }

  let inboxRequest, inboxTimer, inboxProfile, previousUnread, chatBannerTimer;
  window.addEventListener('gg:foreground-message',()=>{
    if(document.hidden||!state.sessionToken)return;
    void refreshNotificationInboxSummary();
    window.dispatchEvent(new Event('gg:inbox-changed'));
  });
  let lastSummary=0;
  async function refreshNotificationInboxSummary(reconcile=false) {
    const bell = document.getElementById('inboxBell');
    const banner = document.getElementById('inboxAlert');
    if (!bell || !banner) return;
    const profile = state.activeProfile?.profileId;
    const token = state.sessionToken;
    inboxRequest?.abort();
    if (!profile || !token || !isItemAllowedByPermission({key:'notifications_communication'})) {
      bell.hidden = banner.hidden = true;
      inboxProfile = undefined;
      return;
    }
    if (profile !== inboxProfile) {
      inboxProfile = profile;
      bell.hidden = banner.hidden = true;
      previousUnread = undefined;
    }
    const request = inboxRequest = new AbortController();
    try {
      const response = await fetch(api('/notifications/inbox/summary'), {
        headers:{Authorization:'Bearer '+token}, cache:'no-store', signal:request.signal
      });
      if (request.signal.aborted) return;
      if ([401,403].includes(response.status)) bell.hidden = banner.hidden = true;
      if (!response.ok) return;
      const out = await response.json();
      if (!out.ok || request.signal.aborted || profile !== state.activeProfile?.profileId || token !== state.sessionToken) return;
      const count = Number(out.unreadMessages || 0);
      window.dispatchEvent(new CustomEvent('gg:inbox-count',{detail:{profileId:profile,count}}));
      const badge = bell.querySelector('b');
      bell.hidden = false;
      badge.hidden = !count;
      badge.textContent = count > 99 ? '99+' : String(count);
      bell.title = count + ' unread notifications';
      bell.setAttribute('aria-label',bell.title);
      const newest = out.newestUnread || null;
      if (!newest || count < previousUnread?.count) banner.hidden = true;
      if(previousUnread?.newest!==newest)clearTimeout(chatBannerTimer);
      if (previousUnread && newest && newest !== previousUnread.newest && count >= previousUnread.count) {
        const chat=out.newestChat;
        const show=()=>{
          if(document.hidden||profile!==state.activeProfile?.profileId||token!==state.sessionToken)return;
          if(chat&&Array.from(document.querySelectorAll('#familyChat.in-chat .received')).some(row=>
            row.dataset.chatMessage===chat&&row.getClientRects().length))return;
          banner.hidden=false;
          banner.querySelector('strong').textContent=chat?'New school message':'New notification';
          const link=banner.querySelector('a');
          link.href='./notifications_communication.html'+(chat?'?view=messages':'#inboxCard');
          link.textContent=chat?'View messages':'View inbox';
          clearTimeout(inboxTimer);
          inboxTimer=setTimeout(()=>{banner.hidden=true;},10000);
        };
        // Let the conversation refresh and acknowledge the exact incoming message first.
        if(chat&&document.querySelector('#familyChat.in-chat'))chatBannerTimer=setTimeout(show,1200);
        else show();
      }
      previousUnread = {count,newest};
      lastSummary=Date.now();
      // Without push or streaming, even muted conversations can have new messages.
      if(reconcile===true&&!document.hidden)window.dispatchEvent(new Event('gg:inbox-changed'));
    } catch (_) {
      // Keep the last known count when connectivity drops.
    }
  }

  function getNativePushToken() {
    try {
      if (window.GGNative && typeof window.GGNative.getPushToken === 'function') {
        return String(window.GGNative.getPushToken() || '').trim();
      }
    } catch (_err) {
      // ignore native bridge errors
    }
    return String(localStorage.getItem('gg_native_push_token') || '').trim();
  }

  const hintPages={homework:'homework_parent',timetable:'timetable',notices:'notice_board',roster:'attendance_take',
    library:'manage_library',school_store:'school_store',planning:'planning',transport:'transport',
    hostel:'hostel',marks_entry:'marks_entry'};
  let changes=0;
  const hints=new Map(), pendingHints=new Set(), retries=new Map();
  let target='',boundProfile,registeredProfile,hintTimer,hasBridge=false;
  function pushReady(){
    return hasBridge && registeredProfile && registeredProfile===state.activeProfile;
  }
  function marker(name){
    return boundProfile===state.activeProfile && target? hints.get(name+':'+target)||'':'';
  }
  async function recipientHash(profile){
    if(!profile || !crypto.subtle)return '';
    const raw=new TextEncoder().encode(profile.tenantId+':'+profile.profileId);
    const hash=await crypto.subtle.digest('SHA-256',raw);
    return Array.from(new Uint8Array(hash,0,16),x=>x.toString(16).padStart(2,'0')).join('');
  }
  async function savedMarker(name,profile){
    const recipient=await recipientHash(profile);
    return hints.get(name+':'+recipient)||'';
  }
  async function bindHints(profile){
    const recipient=await recipientHash(profile);
    if(profile!==state.activeProfile)return;
    target=recipient;
    boundProfile=profile;
    pendingHints.clear();
    for(const name of Object.keys(hintPages))queueHint(name);
    scheduleHints();
  }
  function queueHint(name){
    const id=marker(name);
    if(id && localStorage.getItem('gg_hint_'+name)!==id)pendingHints.add(name);
  }
  function receiveHints(values,version){
    if(!window.GG_CONFIG?.nativeApp || !Array.isArray(values) || values.length>40)return;
    hasBridge=true;
    if(version===1 && !changes){
      changes=1;
      if(state.permissionsLoaded && state.activeProfile)void registerNativePushToken(state.activeProfile);
    }
    for(const value of values){
      if(typeof value!=='string'|| !/^(homework|timetable|roster|notices|marks_entry|planning|transport|hostel|library|school_store):[a-f0-9]{32}:[a-f0-9]{32}$/.test(value))continue;
      const [name,recipient,id]=value.split(':');
      const key=name+':'+recipient;
      if(hints.get(key)===id)continue;
      hints.delete(key);
      hints.set(key,id);
      if(hints.size>40)hints.delete(hints.keys().next().value);
      if(recipient===target)queueHint(name);
    }
    scheduleHints();
  }
  function readyForHints(){
    return !document.hidden && navigator.onLine && !state.isDemo && state.permissionsLoaded &&
      target && boundProfile===state.activeProfile && !navigator.connection?.saveData &&
      !/2g/.test(navigator.connection?.effectiveType||'');
  }
  async function refreshHints(names,roster){
    const profile=boundProfile,context=readContext(),epoch=localStorage.getItem('gg_read_epoch');
    const ids=names.map(marker);
    const current=()=>profile===boundProfile && context===readContext() &&
      epoch===localStorage.getItem('gg_read_epoch') && readyForHints();
    try{
      await loadHelper('GGSync','session-sync');
      if(!window.GGSync.nativeRecords)return;
      if(roster){
        await loadHelper('GGWork','offline-work');
        await loadHelper('GGRegister','offline-register');
      }else await loadHelper('GGData','offline-data');
      if(!current())return;
      if(roster)await window.GGRegister.refresh(false,true);
      else await window.GGData.refresh(false,names.includes('timetable')?[...names,'calendar']:names);
      if(!current())return;
      names.forEach((name,i)=>{
        if(marker(name)!==ids[i])return;
        retries.delete(name);
        localStorage.setItem('gg_hint_'+name,ids[i]);
      });
    }catch(error){
      if(!current() || error?.message==='Access unavailable')return;
      names.forEach((name,i)=>{
        if(marker(name)!==ids[i])return;
        const retry=retries.get(name);
        const count=retry?.id===ids[i]?retry.count:0;
        if(count>=3)return;
        retries.set(name,{id:ids[i],count:count+1});
        setTimeout(()=>{
          if(marker(name)!==ids[i])return;
          queueHint(name);
          scheduleHints();
        },5000*4**count);
      });
    }finally{
      if(!current() && profile===boundProfile){
        names.forEach(queueHint);
        scheduleHints();
      }
    }
  }
  function scheduleHints(){
    if(!pendingHints.size || hintTimer)return;
    hintTimer=setTimeout(()=>{
      hintTimer=null;
      if(!readyForHints())return;
      const names=[...pendingHints].filter(name=>marker(name) && canSync(hintPages[name]));
      pendingHints.clear();
      if(!names.length)return;
      if(names.includes('roster'))void refreshHints(['roster'],true);
      const feeds=names.filter(name=>['notices','homework','timetable'].includes(name));
      if(feeds.length)void refreshHints(feeds,false);
      for(const name of names){
        if(!feeds.includes(name) && name!=='roster')localStorage.setItem('gg_hint_'+name,marker(name));
        if(retries.get(name)?.id!==marker(name))window.dispatchEvent(new CustomEvent('gg:feed-change',{detail:name}));
      }
    },400);
  }
  window.addEventListener('online',scheduleHints);
  navigator.connection?.addEventListener?.('change',scheduleHints);
  document.addEventListener('visibilitychange',scheduleHints);

  async function registerNativePushToken(activeProfile) {
    if(workspace)return;
    if (pushRegistrationState.inFlight) return;
    const token = String(state.sessionToken || '').trim();
    const pushToken = getNativePushToken();
    const profileCampusId = String(activeProfile?.campusId || '').trim();
    const profileInstitutionId = String(activeProfile?.tenantId || '').trim();
    if (!token || !pushToken || !profileInstitutionId) return;

    const platform=window.GGNative?.platform==='IOS'?'IOS':'ANDROID';
    const syncRecovery=window.GGNative?.supportsSyncRecovery?.()===true?1:0;
    const capability=changes;
    const material=[window.GGSession?'native':token,pushToken,platform,activeProfile.profileId,profileCampusId||'-',
      profileInstitutionId,syncRecovery,capability,activeProfile.roleCode,
      JSON.stringify(state.activePermissions),JSON.stringify(state.activeFeatureFlags)].join('|');
    if(!crypto.subtle)return;
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(material));
    const dedupeKey='v2:'+Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
    if(token!==state.sessionToken || activeProfile.profileId!==state.activeProfile?.profileId)return;
    if (String(localStorage.getItem('gg_push_registration_key') || '') === dedupeKey) {
      registeredProfile=activeProfile;
      return;
    }

    pushRegistrationState.inFlight = true;
    try {
      const out = await putJson(api('/notifications/device-token'), {
        token,
        platform,
        deviceToken: pushToken,
        appVersion: platform.toLowerCase()+'-webview',
        deviceMetaJson: {
          source: platform.toLowerCase()+'_native_bridge',
          syncRecovery,
          changes:capability,
          campusId: profileCampusId || null
        }
      });
      if (out?.ok) {
        localStorage.setItem('gg_push_registration_key', dedupeKey);
        registeredProfile=activeProfile;
      }
      else window.GGDevice?.flag?.('push_registration_failed');
    } catch (_err) {
      window.GGDevice?.flag?.('push_registration_failed');
    } finally {
      pushRegistrationState.inFlight = false;
      if(changes!==capability && state.activeProfile)void registerNativePushToken(state.activeProfile);
    }
  }

  function setNavPinned(next) {
    state.navPinned = Boolean(next);
    if (el.navToggleBtn) {
      el.navToggleBtn.setAttribute('aria-pressed', state.navPinned ? 'true' : 'false');
      el.navToggleBtn.title = state.navPinned ? 'Collapse sidebar' : 'Expand sidebar';
    }
    if (window.innerWidth > 760) setNavOpen(state.navPinned);
    try {
      localStorage.setItem('gg_nav_pinned', state.navPinned ? '1' : '0');
    } catch (_err) {
      // ignore
    }
  }

  function setNavOpen(next) {
    state.navOpen = Boolean(next);
    if (el.dashShell) el.dashShell.classList.toggle('nav-open', state.navOpen);
    const showBackdrop = state.navOpen && window.innerWidth <= 760;
    el.mobileMenuBtn?.setAttribute('aria-expanded', String(showBackdrop));
    if (el.navBackdrop) el.navBackdrop.classList.toggle('hidden', !showBackdrop);
    if (el.navToggleBtn && window.innerWidth <= 760) {
      el.navToggleBtn.setAttribute('aria-pressed', state.navOpen ? 'true' : 'false');
      el.navToggleBtn.title = state.navOpen ? 'Close menu' : 'Open menu';
      el.navToggleBtn.setAttribute('aria-label', el.navToggleBtn.title);
      if (showBackdrop) el.navToggleBtn.focus();
      else if (document.activeElement?.closest('.dash-sidebar')) el.mobileMenuBtn?.focus();
    }
  }

  function botRoleQuickReplies() {
    const role = currentRoleCode();
    if (role === 'TEACHER') return ['How to take attendance?', 'How to view timetable?', 'How to send notifications?', 'How to open students?'];
    if (role === 'PARENT' || role === 'STUDENT') return ['How to check attendance?', 'How to check fee due?', 'How to view timetable?', 'How to view notifications?'];
    if (role === 'COMPANY_CEO' || role === 'COMPANY_ASSOCIATE') return ['Open institution management', 'Open campus management', 'How to manage capabilities?', 'How to open access audit?'];
    return ['How to take attendance?', 'How to check fee due?', 'How to view timetable?', 'How to send notifications?'];
  }

  function botRouteFromText(input) {
    const q = String(input || '').toLowerCase();
    if (q.includes('attendance review') || q.includes('attendance history') || q.includes('view attendance')) return './attendance_review.html';
    if (q.includes('attendance policy')) return './attendance_policy.html';
    if (q.includes('attendance compliance')) return './attendance_compliance.html';
    if (q.includes('attendance report')) return './attendance_reports.html';
    if (q.includes('attendance leave')) return './attendance_leaves.html';
    if (q.includes('attendance') || q.includes('class attendance')) return './attendance_take.html';
    if (q.includes('fee')) return './fees_collections.html';
    if (q.includes('timetable')) return './timetable.html';
    if (q.includes('user')) return './users.html';
    if (q.includes('student')) return './students.html';
    if (q.includes('staff') || q.includes('payroll') || q.includes('hr')) return './staff_settings.html';
    if (q.includes('transport') || q.includes('bus')) return './transport.html';
    if (q.includes('notification') || q.includes('sms') || q.includes('email') || q.includes('whatsapp')) return './notifications_communication.html';
    if (q.includes('institution') && isItemAllowedByPermission({key:'institution_management'})) return './institution_management.html';
    if (q.includes('campus') && isItemAllowedByPermission({key:'campus_management'})) return './campus_management.html';
    if (q.includes('role') || q.includes('access')) {
      const role = currentRoleCode();
      if (SOFTWARE_ADMIN_ROLES.has(role)) return isItemAllowedByPermission({key:'rbac_matrix'}) ? './rbac_matrix.html' : './dashboard.html';
      return './rbac_matrix_institution.html';
    }
    if (q.includes('profile') || q.includes('password')) return './personal_settings.html';
    return './dashboard.html';
  }

  function addBotMessage(text, type, actions) {
    if (!el.botMessages) return;
    const item = document.createElement('div');
    item.className = `bot-msg ${type}`;
    const message = document.createElement('div');
    message.textContent = String(text || '');
    item.appendChild(message);

    if (Array.isArray(actions) && actions.length && type === 'bot') {
      const wrap = document.createElement('div');
      wrap.className = 'bot-actions';
      actions.slice(0, 4).forEach((action) => {
        const label = String(action?.label || '').trim();
        const route = String(action?.route || '').trim();
        if (!label || !route) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bot-action-btn';
        btn.textContent = label;
        btn.addEventListener('click', () => {
          window.location.href = route;
        });
        wrap.appendChild(btn);
      });
      if (wrap.children.length) item.appendChild(wrap);
    }
    el.botMessages.appendChild(item);
    el.botMessages.scrollTop = el.botMessages.scrollHeight;
  }

  function handleBotQuestion(text) {
    const q = String(text || '').toLowerCase();
    if (q.includes('attendance')) return { reply: 'Attendance is split into take, review, policy, compliance, reports and parent summary screens.', actions: [{ label: 'Take Attendance', route: './attendance_take.html' }, { label: 'Attendance Review', route: './attendance_review.html' }, { label: 'Attendance Reports', route: './attendance_reports.html' }, { label: 'Attendance Compliance', route: './attendance_compliance.html' }] };
    if (q.includes('fee')) return { reply: 'Fees overview is under Finance > Fees.', actions: [{ label: 'Open Fees', route: './fees_collections.html' }] };
    if (q.includes('transport')) return { reply: 'Transport alerts and routes are under Operations > Transport.', actions: [{ label: 'Open Transport', route: './transport.html' }] };
    if (q.includes('profile') || q.includes('role')) return { reply: 'Use the profile combo in the top-right strip to switch role/profile.', actions: [{ label: 'Open Personal Settings', route: './personal_settings.html' }] };
    return { reply: 'I can help with attendance, fees, timetable, students, staff, transport and notifications.', actions: [{ label: 'Open Dashboard', route: './dashboard.html' }] };
  }

  async function askBot(text) {
    const message = String(text || '').trim();
    if (!message) return;

    if (!state.sessionToken) {
      const fallback = handleBotQuestion(message);
      addBotMessage(fallback.reply, 'bot', fallback.actions);
      addBotMessage('Quick help shortcuts:', 'bot', botRoleQuickReplies().map((item) => ({ label: item, route: botRouteFromText(item) })));
      return;
    }

    try {
      const out = await postJson(api('/bot/ask?token=' + encodeURIComponent(state.sessionToken)), {
        tenantId: String(state.activeProfile?.tenantId || '').trim() || undefined,
        message
      });
      if (!out?.ok) throw new Error(String(out?.error || 'Bot is unavailable'));
      addBotMessage(String(out.reply || 'No answer available.'), 'bot', Array.isArray(out.actions) ? out.actions : []);
      if (Array.isArray(out.quickReplies) && out.quickReplies.length) {
        addBotMessage('Quick help shortcuts:', 'bot', out.quickReplies.map((item) => ({ label: String(item || ''), route: botRouteFromText(item) })));
      }
    } catch (_err) {
      const fallback = handleBotQuestion(message);
      addBotMessage(fallback.reply, 'bot', fallback.actions);
      addBotMessage('Quick help shortcuts:', 'bot', botRoleQuickReplies().map((item) => ({ label: item, route: botRouteFromText(item) })));
    }
  }

  function toTitleCaseWords(input) {
    const text = String(input || '').trim().replace(/\s+/g, ' ');
    if (!text) return '';
    return text.replace(/(^|[\s.'’\-])(\p{Ll})/gu,(_,prefix,letter)=>prefix+letter.toUpperCase());
  }

  function shouldAutoTitleCaseField(node) {
    if (!node || !(node instanceof HTMLElement)) return false;
    const tag = String(node.tagName || '').toLowerCase();
    if (!(tag === 'input' || tag === 'textarea')) return false;
    if (node.hasAttribute('data-no-autocase')) return false;
    if (node.hasAttribute('readonly') || node.hasAttribute('disabled')) return false;
    const input = node;
    const type = String(input.getAttribute('type') || 'text').toLowerCase();
    if (['email', 'password', 'url', 'number', 'date', 'datetime-local', 'time', 'hidden', 'file'].includes(type)) return false;
    const hint = [
      String(input.id || ''),
      String(input.getAttribute('name') || ''),
      String(input.getAttribute('placeholder') || ''),
      String(input.getAttribute('aria-label') || '')
    ].join(' ').toLowerCase();
    const includeHints = ['name', 'city', 'district', 'state', 'country', 'title', 'tagline', 'branch', 'address', 'street', 'legal', 'institution', 'campus', 'department', 'designation'];
    const excludeHints = ['email', 'password', 'ifsc', 'pan', 'aadhaar', 'mobile', 'phone', 'code', 'token', 'otp', 'regex', 'json', 'url', 'lat', 'long', 'account'];
    if (excludeHints.some((token) => hint.includes(token))) return false;
    if (input.hasAttribute('data-title-case')) return true;
    return includeHints.some((token) => hint.includes(token));
  }

  function normalizeFieldOnBlur(event) {
    const target = event && event.target ? event.target : null;
    if (!target || !(target instanceof HTMLElement)) return;
    const tag = String(target.tagName || '').toLowerCase();
    if (!(tag === 'input' || tag === 'textarea')) return;
    if (target.hasAttribute('readonly') || target.hasAttribute('disabled') || target.hasAttribute('data-no-normalize')) return;
    const type = String(target.getAttribute('type') || 'text').toLowerCase();
    if (['password', 'file', 'hidden', 'date', 'datetime-local', 'time'].includes(type)) return;

    const hint = [
      String(target.id || ''),
      String(target.getAttribute('name') || ''),
      String(target.getAttribute('placeholder') || ''),
      String(target.getAttribute('aria-label') || '')
    ].join(' ').toLowerCase();

    const original = String(target.value || '');
    const isTextarea = tag === 'textarea';
    let normalized = original;

    // Base cleanup for human-entered text.
    // Do not normalize textarea content on blur; preserve user's formatting exactly.
    if (isTextarea) {
      normalized = normalized.replace(/\r\n/g, '\n');
    } else {
      normalized = normalized.trim().replace(/\s+/g, ' ');
    }

    const isEmailField = type === 'email' || hint.includes('email');
    const isPhoneField = hint.includes('mobile') || hint.includes('phone') || (hint.includes('contact')&&!hint.includes('name'));
    const isPanField = hint.includes('pan');
    const isAadhaarField = hint.includes('aadhaar');
    const isIfscField = hint.includes('ifsc');
    const isPostalField = hint.includes('postal') || hint.includes('pin') || hint.includes('zip');

    if (isEmailField) {
      normalized = normalized.toLowerCase();
    } else if (isPanField) {
      normalized = normalized.replace(/\s+/g, '').toUpperCase();
    } else if (isIfscField) {
      normalized = normalized.replace(/\s+/g, '').toUpperCase();
    } else if (isAadhaarField) {
      normalized = normalized.replace(/\D+/g, '').slice(0, 12);
    } else if (isPhoneField) {
      normalized = normalized.replace(/\D+/g, '');
    } else if (isPostalField) {
      normalized = normalized.replace(/\s+/g, '').toUpperCase();
    } else if (shouldAutoTitleCaseField(target)) {
      normalized = toTitleCaseWords(normalized);
    }

    if (normalized === original) return;
    target.value = normalized;
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function centerActiveWizardTab(container, smooth) {
    if (!container) return;
    const active = container.querySelector('.wizard-step-tab.active, .wizard-step-btn.active, .wizard-step-tab[aria-selected="true"], .wizard-step-btn[aria-selected="true"]');
    if (!(active instanceof HTMLElement)) return;
    active.scrollIntoView({
      behavior: smooth ? 'smooth' : 'auto',
      inline: 'center',
      block: 'nearest'
    });
  }

  function setupTableControls(options) {
    const tableWrap = options && options.tableWrap ? options.tableWrap : null;
    if (!tableWrap || !(tableWrap instanceof HTMLElement)) return null;
    const card = tableWrap.closest('.dash-card');
    if (!(card instanceof HTMLElement)) return null;
    const pageMeta = options && options.pageMeta instanceof HTMLElement ? options.pageMeta : null;
    const pageSize = options && options.pageSize instanceof HTMLElement ? options.pageSize : null;
    const prevBtn = options && options.prevBtn instanceof HTMLElement ? options.prevBtn : null;
    const nextBtn = options && options.nextBtn instanceof HTMLElement ? options.nextBtn : null;
    const viewSwitch = options && options.viewSwitch instanceof HTMLElement ? options.viewSwitch : null;

    let bar = card.querySelector('.table-control-bar');
    if (!(bar instanceof HTMLElement)) {
      bar = document.createElement('div');
      bar.className = 'table-control-bar';
      const meta = document.createElement('div');
      meta.className = 'table-control-meta';
      const actions = document.createElement('div');
      actions.className = 'table-control-actions';
      bar.appendChild(meta);
      bar.appendChild(actions);
      card.insertBefore(bar, tableWrap);
    }
    const metaWrap = bar.querySelector('.table-control-meta');
    const actionsWrap = bar.querySelector('.table-control-actions');
    if (!(metaWrap instanceof HTMLElement) || !(actionsWrap instanceof HTMLElement)) return bar;

    if (pageMeta) {
      pageMeta.classList.add('table-meta');
      metaWrap.appendChild(pageMeta);
    }

    if (viewSwitch) {
      viewSwitch.classList.add('table-control-view');
      actionsWrap.appendChild(viewSwitch);
    }

    let pager = actionsWrap.querySelector('.table-control-pager');
    if (!(pager instanceof HTMLElement)) {
      pager = document.createElement('div');
      pager.className = 'table-control-pager';
      actionsWrap.appendChild(pager);
    }

    if (pageSize) pager.appendChild(pageSize);
    if (prevBtn) pager.appendChild(prevBtn);
    if (nextBtn) pager.appendChild(nextBtn);
    return bar;
  }

  function initResponsiveWizardTabs() {
    document.querySelectorAll('.wizard-steps-tabs').forEach((container) => {
      if (!(container instanceof HTMLElement)) return;
      if (container.dataset.wizardInit === '1') {
        centerActiveWizardTab(container, false);
        return;
      }
      container.dataset.wizardInit = '1';
      const modalCard = container.closest('.admin-modal-card');
      if (modalCard instanceof HTMLElement) modalCard.classList.add('wizard-modal-card');
      container.addEventListener('click', (event) => {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        const btn = target.closest('.wizard-step-btn, .wizard-step-tab');
        if (!(btn instanceof HTMLElement)) return;
        setTimeout(() => centerActiveWizardTab(container, true), 0);
      });
      const observer = new MutationObserver(() => centerActiveWizardTab(container, false));
      observer.observe(container, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'aria-selected']
      });
      centerActiveWizardTab(container, false);
    });
  }

  function botAvailable(){
    const flag=state.activeFeatureFlags?.BOT_ASSISTANT;
    return state.permissionsLoaded && (flag==null || isFeatureEnabled(flag));
  }

  function openBot() {
    if(!botAvailable())return;
    el.botPanel?.classList.remove('hidden');
    el.botLauncher?.classList.remove('bot-pulse');
    el.botNudge?.classList.add('hidden');
    try {
      sessionStorage.setItem('gg_bot_nudge_seen', '1');
    } catch (_err) {
      // ignore
    }
    if (!el.botMessages?.children.length) {
      addBotMessage('Hi, I am GURU Assistant. Ask me about attendance, fees, timetable, staff, transport or notifications.', 'bot');
      addBotMessage('Quick help shortcuts:', 'bot', botRoleQuickReplies().map((item) => ({ label: item, route: botRouteFromText(item) })));
    }
  }

  function showBotAttentionNudge() {
    if(!botAvailable())return;
    try {
      if (sessionStorage.getItem('gg_bot_nudge_seen') === '1') return;
      sessionStorage.setItem('gg_bot_nudge_seen', '1');
    } catch (_err) {
      // ignore
    }
    el.botLauncher?.classList.add('bot-pulse');
    el.botNudge?.classList.remove('hidden');
  }

  // Delegate to the original controls so permission checks and pending-work prompts stay intact.
  function mobileActions(trigger, title, actions, showProfile = false) {
    const sheet = document.createElement('dialog');
    sheet.className = 'mobile-actions-sheet';
    sheet.setAttribute('aria-label', title);
    const heading = document.createElement('strong');
    heading.textContent = title;
    sheet.append(heading);
    if (showProfile) {
      const profile = document.createElement('a');
      profile.href = './personal_settings.html';
      profile.textContent = 'My profile';
      sheet.append(profile);
    }
    for (const [id, label] of actions) {
      const control = document.getElementById(id);
      if (!control || control.disabled || control.hidden) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label || control.title || control.textContent.trim();
      button.onclick = () => {
        sheet.close();
        control.click();
      };
      sheet.append(button);
    }
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    cancel.onclick = () => sheet.close();
    sheet.append(cancel);
    sheet.addEventListener('click', event => {
      const bounds = sheet.getBoundingClientRect();
      if (event.target === sheet && (event.clientY < bounds.top || event.clientX < bounds.left || event.clientX > bounds.right)) sheet.close();
    });
    sheet.onclose = () => sheet.remove();
    document.body.append(sheet);
    trigger.focus({preventScroll:true});
    sheet.showModal();
  }

  function bindBaseEvents() {
    if (state.bound) return;
    state.bound = true;

    if (el.refreshContextBtn) {
      el.refreshContextBtn.addEventListener('click', async () => {
        setBusy(true, 'Refreshing context', 'Syncing latest profile mapping...');
        try {
          await loadContext();
          setMessage('Context refreshed.');
        } catch (_err) {
          setMessage('Failed to refresh context', true);
        } finally {
          setBusy(false);
        }
      });
    }

    if (el.logoutBtn) {
      el.logoutBtn.addEventListener('click', async () => {
        if (window.GGWork?.hasPending() && !window.confirm('Signing out will discard unsynced work in this tab. Sign out anyway?')) return;
        closeInbox();
        const deviceToken=getNativePushToken();
        if (deviceToken && state.sessionToken) {
          void fetch(api('/notifications/device-token/remove'),{
            method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
            body:JSON.stringify({token:state.sessionToken,deviceToken})
          }).catch(()=>undefined);
        }
        localStorage.removeItem('gg_push_registration_key');
        if (window.GGSession) await window.GGSession.end();
        else void fetch(api('/auth/logout'),{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
          body:JSON.stringify({token:state.sessionToken})}).catch(()=>{});
        localStorage.removeItem('gg_auth');
        goToLogin('logged-out');
      });
    }

    if (el.themeToggleBtn) {
      el.themeToggleBtn.addEventListener('click', () => {
        setTheme(state.theme === 'dark' ? 'light' : 'dark');
      });
    }

    if (el.uiModeToggleBtn) {
      el.uiModeToggleBtn.addEventListener('click', () => {
        setUiMode(state.uiMode === 'neo' ? 'accessible' : 'neo');
      });
    }

    if (el.userAvatarBtn) {
      const phone = matchMedia('(max-width: 760px)');
      const describeAvatar = () => {
        el.userAvatarBtn.setAttribute('aria-label', phone.matches ? 'Profile and settings' : 'User profile');
        if (phone.matches) el.userAvatarBtn.setAttribute('aria-haspopup','dialog');
        else el.userAvatarBtn.removeAttribute('aria-haspopup');
      };
      describeAvatar();
      phone.addEventListener('change', describeAvatar);
      el.userAvatarBtn.addEventListener('click', () => {
        if (phone.matches) {
          mobileActions(el.userAvatarBtn, 'Profile and settings', [
            ...(botAvailable()?[['botLauncher','GURU']]:[]),
            ['uiModeToggleBtn'], ['themeToggleBtn'], ['refreshContextBtn','Refresh context'], ['logoutBtn','Log out']
          ], true);
          return;
        }
        window.location.href = './personal_settings.html';
      });
    }

    if (el.sidebarLogoImg) {
      el.sidebarLogoImg.style.cursor = 'pointer';
      el.sidebarLogoImg.title = 'Go to Home';
      el.sidebarLogoImg.addEventListener('click', () => {
        window.location.href = './dashboard.html';
      });
    }

    async function switchProfile(profileId,requestedWard='',reconnecting=false) {
        if (state.suppressSelectChange) return;
        const selected=state.profiles.find(p=>p.profileId===profileId);
        el.profileSelect.value=state.activeProfile.profileId;
        const owner=workspace?.owner||state.activeProfile;
        if(!selected||profileId===(reconnecting?owner:state.activeProfile).profileId||el.profileSelect.disabled)return;
        if(window.GGSync?.nativeRecords){
          const owner=window.GGSync.identity(),version=contextVersion;
          const offline=!reconnecting&&(workspace||await savedSwitchNeeded());
          if(!owner||owner!==window.GGSync.identity()||version!==contextVersion||el.profileSelect.disabled)return;
          if(offline){
            try{
              await loadHelper('GGSchools','school-workspaces');
              await window.GGSchools.select(selected,requestedWard,state.profiles);
            }catch{setMessage('Go online to prepare this school.');}
            return;
          }
          if(!await safeSchoolSwitch()||window.GGWork?.hasPending()){
            setMessage('Finish syncing saved work before switching profiles.');
            return;
          }
        }
        if (window.GGWork?.hasPending() && !window.confirm('Switching profiles will discard unsynced work in this tab. Switch anyway?')) {
          el.profileSelect.value=state.activeProfile.profileId;
          return;
        }

        if(el.profileSelect.disabled)return;
        el.profileSelect.disabled=el.wardSelect.disabled=true;
        setBusy(true, 'Switching profile', 'Loading your dashboard...');
        try {
          const out = await postJson(api('/auth/profile/select'), { token: state.sessionToken, profileId });
          if((out.offline||out.retryable&&!out.conflict)&&!reconnecting&&window.GGSync?.nativeRecords){
            await loadHelper('GGSchools','school-workspaces');
            return await window.GGSchools.select(selected,requestedWard,state.profiles);
          }
          if (!out.ok) return setMessage(out.error || 'Switch failed', true);
          const auth=JSON.parse(localStorage.getItem('gg_auth')||'null');
          if (!(window.GGSession?auth?.session:auth?.token===state.sessionToken) ||
              auth?.activeProfile?.profileId!==owner.profileId ||
              ['profileId','tenantId','campusId','roleCode'].some(k=>(selected[k]??null)!==(out.activeProfile?.[k]??null))) {
            return location.replace('./dashboard.html');
          }
          ++contextVersion;
          invalidateReads();
          if(!window.GGSync?.nativeRecords)clearLocalSnapshots();
          closeInbox();
          if(requestedWard&&isWardAwareRole(selected.roleCode))
            localStorage.setItem('gg_active_ward_'+selected.tenantId+'_'+profileId,requestedWard);
          await storeAuth({...auth,activeProfile:out.activeProfile});
          location.replace(reconnecting?location.href:'./dashboard.html');
          return true;
        } catch (_err) {
          setMessage('Failed to switch context', true);
        } finally {
          el.profileSelect.disabled=el.wardSelect.disabled=false;
          setBusy(false);
        }
    }
    if (el.profileSelect) {
      el.profileSelect.addEventListener('change',()=>switchProfile(String(el.profileSelect.value||'').trim()));
      window.GGShell.continueWorkspace=async(p,ward)=>{
        if(!navigator.onLine||!window.GGSync?.nativeRecords)return false;
        const selected=state.profiles.find(q=>['tenantId','campusId','profileId','roleCode'].every(k=>(p[k]??null)===(q[k]??null)));
        if(!selected)return false;
        if(selected.profileId!==(workspace?.owner||state.activeProfile).profileId)
          return switchProfile(selected.profileId,ward,true);
        if(!ward||!state.wards.some(w=>w.studentId===ward)||window.GGWork?.hasPending()||!await safeSchoolSwitch())return false;
        localStorage.setItem('gg_active_ward_'+p.tenantId+'_'+p.profileId,ward);
        location.replace('./dashboard.html');
        return true;
      };
    }

    if (el.wardSelect) {
      el.wardSelect.addEventListener('change', async () => {
        const wardId = String(el.wardSelect.value || '').trim();
        el.wardSelect.value=state.activeWardId;
        if(!wardId||wardId===state.activeWardId||!state.wards.some(w=>w.studentId===wardId))return;
        const version=contextVersion;
        const offline=workspace||window.GGSync?.nativeRecords&&await savedSwitchNeeded();
        if(version!==contextVersion||el.wardSelect.disabled)return;
        if(offline){
          try{
            await loadHelper('GGSchools','school-workspaces');
            await window.GGSchools.select(state.activeProfile,wardId,state.profiles);
          }catch{setMessage('Connect to load this child’s records.');}
          return;
        }
        if(window.GGWork?.hasPending()||window.GGSync?.nativeRecords&&!await safeSchoolSwitch()){
          setMessage('Finish syncing saved work before switching children.');
          return;
        }
        if(version!==contextVersion||el.profileSelect.disabled)return;
        el.wardSelect.value=wardId;
        state.activeWardId = wardId;
        const institutionId = String(state.activeProfile?.tenantId || '').trim();
        if (institutionId) {
          try {
            localStorage.setItem(`gg_active_ward_${institutionId}_${state.activeProfile.profileId}`, wardId);
          } catch (_err) {
            // ignore
          }
        }
        // Recreate the page under the new child before starting any more reads.
        invalidateReads();
        if(/_detail\.html$/.test(location.pathname))location.replace('./dashboard.html');
        else location.reload();
      });
    }

    if (el.navToggleBtn) {
      el.navToggleBtn.addEventListener('click', () => {
        if (window.innerWidth <= 760) {
          setNavOpen(!state.navOpen);
          return;
        }
        setNavPinned(!state.navPinned);
      });
    }

    if (el.mobileMenuBtn) el.mobileMenuBtn.addEventListener('click', () => setNavOpen(!state.navOpen));
    document.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target.closest('.mobile-bottom-btn') : null;
      if (!(target instanceof HTMLElement)) return;
      const action = String(target.getAttribute('data-mobile-action') || '').trim();
      if (action === 'more') {
        event.preventDefault();
        setNavOpen(!state.navOpen);
        return;
      }
      if (action === 'guru') {
        event.preventDefault();
        openBot();
        return;
      }
      const route = String(target.getAttribute('data-mobile-route') || '').trim();
      if (!route) return;
      event.preventDefault();
      window.location.href = route;
    });
    const navRoot = document.querySelector('.dash-nav');
    if (navRoot) {
      navRoot.addEventListener('click', (event) => {
        const trigger = event.target instanceof Element ? event.target.closest('.dash-nav-parent-btn') : null;
        if (!(trigger instanceof HTMLElement)) return;
        const parent = trigger.closest('.nav-parent');
        const key = String(parent?.getAttribute('data-nav-parent') || '').trim();
        if (!key || !(parent instanceof HTMLElement)) return;
        event.preventDefault();
        event.stopPropagation();
        const next = !parent.classList.contains('open');
        setNavParentOpen(parent, next);
        state.navSections[key] = next;
        saveNavSections();
      });
    }
    if (el.navBackdrop) el.navBackdrop.addEventListener('click', () => setNavOpen(false));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && state.navOpen && window.innerWidth <= 760) setNavOpen(false);
    });
    if (el.botLauncher) el.botLauncher.addEventListener('click', openBot);
    if (el.botCloseBtn) el.botCloseBtn.addEventListener('click', () => el.botPanel?.classList.add('hidden'));
    if (el.botNudgeTryBtn) el.botNudgeTryBtn.addEventListener('click', openBot);
    if (el.botNudgeCloseBtn) {
      el.botNudgeCloseBtn.addEventListener('click', () => {
        el.botNudge?.classList.add('hidden');
        el.botLauncher?.classList.remove('bot-pulse');
        try {
          sessionStorage.setItem('gg_bot_nudge_seen', '1');
        } catch (_err) {
          // ignore
        }
      });
    }
    if (el.botForm && el.botInput) {
      el.botForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const text = String(el.botInput?.value || '').trim();
        if (!text) return;
        addBotMessage(text, 'user');
        el.botInput.value = '';
        await askBot(text);
      });
    }

    // DEV_ONLY
    if (el.demoSwitchRoleBtn) {
      el.demoSwitchRoleBtn.addEventListener('click', () => {
        window.location.href = './demo_login.html';
      });
    }
    if (el.demoResetBtn) {
      el.demoResetBtn.addEventListener('click', () => {
        try {
          sessionStorage.removeItem('gg_bot_nudge_seen');
          sessionStorage.removeItem('gg_bot_nudge_token');
        } catch (_err) {
          // ignore
        }
        setMessage('Demo session reset for this browser tab.');
        window.location.reload();
      });
    }
    if (el.demoExitBtn) {
      el.demoExitBtn.addEventListener('click', () => {
        if (window.GGSession) void window.GGSession.end();
        localStorage.removeItem('gg_auth');
        goToLogin('logged-out');
      });
    }
    // END_DEV_ONLY

    if (el.dashSidebar) {
      el.dashSidebar.addEventListener('focusin',()=>{
        if(innerWidth>760&&!state.navPinned)setNavOpen(true);
      });
      el.dashSidebar.addEventListener('focusout',e=>{
        if(innerWidth>760&&!state.navPinned&&!el.dashSidebar.contains(e.relatedTarget))setNavOpen(false);
      });
      el.dashSidebar.addEventListener('mouseenter', () => {
        if (window.innerWidth > 760 && !state.navPinned) setNavOpen(true);
      });
      el.dashSidebar.addEventListener('mouseleave', () => {
        if (window.innerWidth > 760 && !state.navPinned) setNavOpen(false);
      });
    }

    window.addEventListener('resize', () => {
      if (window.innerWidth <= 760) setNavOpen(false);
      else if (state.navPinned) setNavOpen(true);
      else setNavOpen(false);
    });
    document.addEventListener('focusout', normalizeFieldOnBlur);
  }

  async function boot() {
    document.addEventListener('click',downloadPrivate);
    collectElements();
    setTheme(readThemePreference());
    setUiMode(readUiModePreference());
    state.navSections = readNavSections();
    try {
      setNavPinned(localStorage.getItem('gg_nav_pinned') === '1');
    } catch (_err) {
      setNavPinned(false);
    }

    if (window.innerWidth > 760 && !state.navPinned) setNavOpen(false);

    bindBaseEvents();
    document.getElementById('inboxBell')?.addEventListener('click', () => {
      window.location.href = './notifications_communication.html#inboxCard';
    });
    document.querySelector('#inboxAlert button')?.addEventListener('click', () => {
      document.getElementById('inboxAlert').hidden = true;
    });
    const refreshVisible = () => {
      if (!document.hidden && navigator.onLine && state.activeProfile) void refreshNotificationInboxSummary(true);
    };
    let fallbackDelay=20000;
    const resumeInbox = () => {
      fallbackDelay=20000;
      startInbox();
      if (!document.hidden && state.activeProfile) void registerNativePushToken(state.activeProfile);
    };
    document.addEventListener('visibilitychange',resumeInbox);
    window.addEventListener('pagehide',closeInbox);
    window.addEventListener('pageshow',event=>{if (event.persisted) resumeInbox();});
    window.addEventListener('online',resumeInbox);
    window.addEventListener('gg:unlocked',()=>{
      if (navigator.onLine && !savedScreen && !window.GGSession) void loadContext();
    });
    window.addEventListener('offline',closeInbox);
    window.addEventListener('offline',()=>{
      if (platformPage()) lockPlatform();
      else if (COMPANY_ROLES.has(currentRoleCode())||['SUPER_ADMIN','CAMPUS_ADMIN'].includes(currentRoleCode())) refreshPlatformNav();
    });
    window.addEventListener('online',()=>{
      if (platformPage() && networkUnavailable) location.reload();
      else if (COMPANY_ROLES.has(currentRoleCode())||['SUPER_ADMIN','CAMPUS_ADMIN'].includes(currentRoleCode())) refreshPlatformNav();
    });
    window.addEventListener('pageshow',event=>{
      if (event.persisted && platformPage()) location.reload();
    });
    window.addEventListener('gg:nativeContext',()=>{
      if (state.activeProfile) void registerNativePushToken(state.activeProfile);
    });
    window.addEventListener('gg:nativeNotificationOpen', async () => {
      await consumeNotificationTap();
      refreshVisible();
    });
    function reconcileInbox(){
      if(!document.hidden && navigator.onLine && state.activeProfile){
        if(!streamOnline || Date.now()-lastSummary>=180000)refreshVisible();
        fallbackDelay=streamOnline?20000:Math.min(120000,fallbackDelay*2);
      }
      setTimeout(reconcileInbox,fallbackDelay+Math.random()*2000);
    }
    setTimeout(reconcileInbox,fallbackDelay+Math.random()*2000);
    window.addEventListener('storage', event => {
      const p=state.activeProfile;
      if(p&&isWardAwareRole(p.roleCode)&&event.key==='gg_active_ward_'+p.tenantId+'_'+p.profileId&&
        event.newValue!==state.activeWardId&&state.activeWardId)location.reload();
      if (event.key === 'gg_access_changed') scheduleAccessRefresh();
      if (event.key === 'gg_auth' && event.oldValue !== event.newValue) {
        const before = JSON.parse(event.oldValue || '{}');
        const after = JSON.parse(event.newValue || '{}');
        if (before.token !== after.token || before.activeProfile?.profileId !== after.activeProfile?.profileId) {
          clearLocalSnapshots();
          window.location.reload();
        }
      }
    });

    setBusy(true, 'Loading', 'Preparing your context...');
    try {
      await loadContext();
      if(savedScreen)return;
      if((platformPage() || (window.GGSync?.nativeRecords && localPage()))
          && !document.getElementById('pageAccessStatus')?.hidden){
        setBusy(false);
        return new Promise(()=>{});
      }
      showBotAttentionNudge();
      const guided=new URLSearchParams(location.search);
      if(guided.has('setupStep')&&guided.has('setupSite')&&isItemAllowedByPermission({key:'campus_management'})){
        const back=document.createElement('a');
        back.className='pill';
        back.textContent='Return to setup & check progress';
        back.href='./campus_management.html?'+new URLSearchParams({
          institutionId:guided.get('institutionId'),setupSite:guided.get('setupSite')
        });
        document.getElementById('pageContent')?.prepend(back);
      }
      initResponsiveWizardTabs();
    } finally {
      setBusy(false);
    }
  }

  let activeHelp,helpIndex=0;
  function helpButton(title,description){
    const b=document.createElement('button');
    b.type='button';b.className='gg-help';b.textContent='i';
    b.setAttribute('aria-label','About '+title);
    const tip=document.createElement('div');
    tip.id='gg-help-'+(++helpIndex);
    tip.className='gg-help-tip';tip.setAttribute('role','tooltip');
    tip.textContent=description;
    function hide(){
      tip.remove();b.removeAttribute('aria-describedby');
      if(activeHelp===hide)activeHelp=null;
    }
    function show(){
      if(activeHelp===hide)return;
      activeHelp?.();activeHelp=hide;
      (b.closest('dialog[open]')||document.body).append(tip);
      b.setAttribute('aria-describedby',tip.id);
      const rect=b.getBoundingClientRect();
      tip.style.left=Math.max(8,Math.min(rect.left,innerWidth-tip.offsetWidth-12))+'px';
      tip.style.top=Math.max(8,rect.bottom+tip.offsetHeight+8>innerHeight?
        rect.top-tip.offsetHeight-4:rect.bottom+4)+'px';
    }
    let tapped=false;
    b.onpointerdown=e=>{tapped=e.pointerType!=='mouse'&&activeHelp===hide;};
    b.onpointerenter=e=>{if(e.pointerType==='mouse')show();};
    b.onpointerleave=e=>{if(e.pointerType==='mouse'&&b!==document.activeElement)hide();};
    b.onfocus=show;b.onblur=hide;
    b.onclick=e=>{e.preventDefault();e.stopPropagation();if(e.detail&&tapped)hide();else show();};
    return b;
  }
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.gg-help'))activeHelp?.();},true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&activeHelp){activeHelp();e.preventDefault();e.stopPropagation();}
  },true);
  window.addEventListener('scroll',()=>activeHelp?.(),true);
  window.addEventListener('resize',()=>activeHelp?.());
  // Navigation never submits a record. Each form owns its validation and storage.
  function wizardTabs(buttons, go, {panes, valid, label}) {
    const strip = buttons[0].parentElement;
    strip.classList.add('flexible-tabs');
    strip.setAttribute('role','tablist');
    strip.setAttribute('aria-label',label);
    const labels = buttons.map(btn=>btn.textContent.trim());
    buttons.forEach((btn,i)=>{
      btn.setAttribute('role','tab');
      const pane = panes?.[i];
      if (pane) {
        btn.setAttribute('aria-controls',pane.id);
        pane.setAttribute('role','tabpanel');
        pane.setAttribute('aria-labelledby',btn.id);
        for (const event of ['input','change']) pane.addEventListener(event,()=>refresh(i));
      }
      btn.addEventListener('click',()=>go(i));
      btn.addEventListener('keydown',event=>{
        const n=buttons.length;
        const to={Home:0,End:n-1,ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n}[event.key];
        if(!Number.isInteger(to))return;
        event.preventDefault();
        go(to);
        buttons[to].focus();
      });
    });
    function refresh(i,state){
      if(!state){
        const inputs=[...panes[i].querySelectorAll('input:not([type=hidden]),select,textarea')].filter(x=>!x.disabled);
        const started=inputs.some(x=>['checkbox','radio'].includes(x.type)?x.checked:x.value.trim());
        const ok=valid?.(i)??inputs.every(x=>x.validity.valid);
        state=!started?'Not started':ok?'Complete':'In progress';
      }
      buttons[i].dataset.progress=state;
      buttons[i].setAttribute('aria-label',labels[i]+': '+state);
    }
    return (index,states)=>{
      buttons.forEach((btn,i)=>{
        const active=i===index;
        btn.tabIndex=active?0:-1;
        btn.classList.toggle('active',active);
        btn.setAttribute('aria-selected',String(active));
        panes?.[i].classList.toggle('hidden',!active);
        refresh(i,states?.[i]);
      });
      const box=strip.getBoundingClientRect(), tab=buttons[index].getBoundingClientRect();
      if(tab.left<box.left||tab.right>box.right)strip.scrollLeft+=tab.left-box.left-8;
    };
  }

  function registrationTypes(){
    const role=currentRoleCode(),review=['CAMPUS_ADMIN','PRINCIPAL','CHAIRMAN_FOUNDER','CHAIRMAN'].includes(role);
    if(!review&&role!=='SUPER_ADMIN'&&!COMPANY_ROLES.has(role))return [];
    const permitted=(prefix,feature)=>window.GGShell.canUse(prefix+'.manage',feature)||
      review&&window.GGShell.canUse(prefix+'.view',feature);
    return [permitted('students','STUDENT_MANAGEMENT')&&'student',
      permitted('hr','STAFF_MANAGEMENT')&&permitted('hr','HR_SETTINGS')&&'employee'].filter(Boolean);
  }

  window.GGShell = {
    mountWorkspace,workspaceOwner:()=>workspace?.owner,
    registrationTypes,
    wizardTabs,
    helpButton,
    displayName:toTitleCaseWords,
    platformFetch,
    async recoverDashboard(){
      if(!networkUnavailable || !state.sessionToken || document.hidden || !navigator.onLine)return false;
      const version=contextVersion;
      const result=await bootstrap(state.sessionToken);
      if(version!==contextVersion || document.hidden || !networkUnavailable)return false;
      // A locked bridge is not evidence that the session was revoked.
      if(!result.ok && !result.denied && !result.update?.required)return false;
      if(result.denied)revokeOfflineReads();
      location.reload();
      return true;
    },
    receiveHints,marker,savedMarker,pushReady,
    async mobileRead(path,params,field,retain){
      const url=api('/'+path+'?'+params);
      if(!window.GGSync?.nativeRecords)return getJson(url);
      const query=new URLSearchParams(params);
      query.delete('token');
      try{
        const out=await window.GGSync.incremental(path,query.toString(),field,
          header=>readJson(url,undefined,header),retain);
        if(out?.denied)revokeOfflineReads();
        return out;
      }catch{return {ok:false,error:'Unable to refresh. Check the active profile and retry.'};}
    },
    savedRoutes,bindFamily,familyView,privateView,onVerified,
    denySavedView:()=>{
      const resource=savedRoutes[routeName()];
      if((/^feed:(view|private):/.test(resource)||routeName()==='homework_detail')&&window.GGSync?.nativeRecords)revokeOfflineReads();
    },
    collection:()=>collection,invalidateLocalAccess,
    savedScreen:()=>savedScreen,
    recoverNoticeBoard,
    mobileActions,
    dashboardLinks:()=>navigationFor(currentRoleCode()).destinations.map(item=>({
      key:item.key,label:item.label,href:roleAwareNavHref(item,item.href,currentRoleCode()),icon:item.icon
    })),
    selectContext,
    showFixedChoice,
    fileAttributes,setPhoto,preparePhotos,
    selectTopTab,
    canOpen:key=>isItemAllowedByPermission({key}),
    async assignSectionStaff(institutionId,sectionId,refresh){
      const shell=this,token=shell.getSessionToken();
      const dialog=document.createElement('dialog');
      dialog.className='staff-assignment-dialog dash-card';
      dialog.setAttribute('aria-label','Teaching assignments');
      dialog.innerHTML=`<form><h2>Assign staff</h2><p class="context-meta"></p>
        <div class="assignment-list"></div><p role="status" class="msg">Loading assignments...</p>
        <div class="admin-actions"><button class="pill" disabled>Save assignments</button>
        <button type="button" class="pill">Close</button></div></form>`;
      document.body.append(dialog);
      const form=dialog.firstChild,list=form.querySelector('.assignment-list'),status=form.querySelector('.msg');
      const [save,close]=form.querySelectorAll('button');
      close.onclick=()=>dialog.close();
      dialog.onclose=()=>dialog.remove();
      dialog.showModal();
      const path='/academics/section-assignments/composer';
      const params=new URLSearchParams({token,institutionId,sectionId});
      const out=await shell.getJson(shell.api(path+'?'+params)).catch(()=>null);
      if(!dialog.open)return;
      if(!out?.ok||!out.canManage||out.section?.sectionId!==sectionId){
        status.textContent=out?.error||'Assignments unavailable. Check your access and try again.';
        return;
      }
      const s=out.section;
      form.querySelector('.context-meta').textContent=[s.campusName,s.academicYearName,s.courseName,s.sectionName].join(' / ');
      const changes=[],seen=new Set();
      for(const role of out.roles){
        const subjects=role.roleType==='SUBJECT'?out.subjects:[null];
        for(const subject of subjects){
          const softwareRoleId=role.softwareRoleId,institutionSubjectId=subject?.subjectId;
          const existing=out.assignments.filter(a=>a.softwareRoleId===softwareRoleId&&(a.institutionSubjectId||undefined)===institutionSubjectId);
          const row=document.createElement('div');
          row.className='assignment-slot';
          const title=[role.displayName,subject?.subjectName].filter(Boolean).join(' / ');
          list.append(row);
          if(existing.length>1){
            row.textContent=title+': multiple existing assignments. Kept unchanged.';
            continue;
          }
          const [before]=existing;
          if(before)seen.add(before.assignmentId);
          row.innerHTML=`<label><strong></strong><select></select></label>
            <details><summary>Dates and notes</summary><div class="admin-form-grid">
            <label>Valid from<input type="date"></label><label>Valid through<input type="date"></label>
            <label class="access-full">Remarks<input maxlength="1000"></label></div></details>`;
          row.querySelector('strong').textContent=title;
          const select=row.querySelector('select');
          select.add(new Option('Not assigned',''));
          for(const t of out.teacherCandidates)select.add(new Option([t.fullName,t.staffCode].filter(Boolean).join(' / '),t.staffId));
          if(before&&!out.teacherCandidates.some(t=>t.staffId===before.staffId))
            select.add(new Option('Unavailable teacher (replace or clear)',before.staffId));
          select.value=before?.staffId||'';
          const [from,to,note]=row.querySelectorAll('input');
          from.value=before?.validFrom||'';
          to.value=before?.validTo||'';
          note.value=before?.remarks||'';
          from.onchange=()=>{to.min=from.value;};
          const read=()=>({softwareRoleId,institutionSubjectId,staffId:select.value||undefined,
            expectedId:before?.assignmentId??null,validFrom:from.value||undefined,validTo:to.value||undefined,
            remarks:note.value.trim()||undefined});
          const baseline=JSON.stringify(read());
          changes.push(()=>JSON.stringify(read())===baseline?[]:[read()]);
        }
      }
      status.textContent=out.assignments.some(a=>!seen.has(a.assignmentId))?'Assignments outside the current role list are preserved.':
        !out.subjects.length?'Map subjects in Courses to assign subject teachers.':'Only changed assignments will be saved.';
      save.disabled=!changes.length;
      form.onsubmit=async event=>{
        event.preventDefault();
        const assignments=changes.flatMap(read=>read());
        if(!assignments.length)return dialog.close();
        if(assignments.some(a=>!a.staffId&&!a.expectedId)){
          status.textContent='Choose a teacher before adding dates or notes.';return;
        }
        form.inert=true;
        status.textContent='Saving assignments...';
        const result=await shell.postJson(shell.api(path+'/upsert'),{token,institutionId,sectionId,partial:true,assignments}).catch(()=>null);
        form.inert=false;
        if(!result?.ok){status.textContent=result?.error||'Unable to save. Try again.';return;}
        dialog.close();
        await refresh();
      };
    },
    periodTarget(initial={}){
      const box=document.createElement('details');
      box.innerHTML=`<summary>Period requirements</summary><div class="fields admin-form-grid">
        <label>Maximum per day<input type="number" min="1" max="20"></label>
        <label>Required room<input maxlength="80" placeholder="Any room"></label>
        <label>Preferred start<input type="time"></label><label>Preferred end<input type="time"></label>
        <label class="tick"><input type="checkbox">Double periods</label></div>`;
      const [daily,room,start,end,paired]=box.querySelectorAll('input');
      daily.value=initial.perDay??'';
      room.value=initial.room||'';
      start.value=initial.preferred?.start||'';
      end.value=initial.preferred?.end||'';
      paired.checked=!!initial.paired;
      return {box,read(count){
        if((start.value||end.value)&&(!start.value||start.value>=end.value))
          throw Error('Choose a valid preferred time range.');
        if(paired.checked&&(count%2||daily.value==='1'))throw Error('Double periods need an even weekly count and at least two periods per day.');
        return {count,perDay:daily.value?Number(daily.value):undefined,room:room.value.trim()||undefined,
          preferred:start.value?{start:start.value,end:end.value}:undefined,paired:paired.checked};
      }};
    },
    async activeCourses(institutionId){
      const params=new URLSearchParams({token:this.getSessionToken(),type:'courses',institutionId,pageSize:'100',isActive:'true'});
      const rows=[];
      for(let page=1;;page++){
        params.set('page',String(page));
        const out=await this.getJson(this.api('/masters/catalog?'+params));
        if(!out?.ok||!Array.isArray(out.rows))return {ok:false,error:out?.error||'Could not load courses.'};
        rows.push(...out.rows);
        if(page>=Number(out.totalPages||1))return {ok:true,rows};
      }
    },
    selectAcademicYear(select,years,institutionId){
      const active=years.filter(y=>y.isActive!==false);
      const params=new URLSearchParams(location.search);
      const requested=params.get('institutionId')===institutionId?params.get('academicYearId'):null;
      const now=new Date();
      const today=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
      const matching=active.filter(y=>y.startDate&&y.endDate&&y.startDate.slice(0,10)<=today&&today<=y.endDate.slice(0,10));
      const year=years.find(y=>y.academicYearId===requested)||active.find(y=>y.isCurrent)||
        (matching.length===1?matching[0]:active.length===1?active[0]:null);
      if(!year && years.length)select.add(new Option('Choose academic year',''),0);
      select.value=year?.academicYearId||'';
    },
    sectionFields(displayId){
      return '<label>Section code<input id="sectionCode" maxlength="20" placeholder="C"></label>' +
        '<label>Section name<input id="sectionTitle" maxlength="80" placeholder="Sunflower"></label>' +
        '<label>Display name<input id="'+displayId+'" maxlength="80" placeholder="2C - 2nd Sunflower"></label>' +
        '<label>Capacity<input id="sectionSeats" type="number" min="1" max="10000" placeholder="No limit">' +
        '<small id="sectionSeatHint"></small></label>';
    },
    sectionAvailability(row){
      const used=Number(row.occupied||0);
      return used+' occupied · '+(row.capacity==null?'No limit':Math.max(0,row.capacity-used)+' of '+Number(row.capacity)+' available');
    },
    fillSection(display,row){
      display.value=row?.sectionName||'';
      document.getElementById('sectionCode').value=row?.sectionCode||'';
      document.getElementById('sectionTitle').value=row?.sectionTitle||'';
      const seats=document.getElementById('sectionSeats');
      seats.value=row?.capacity??'';
      seats.min=String(Math.max(1,row?.occupied||0));
      document.getElementById('sectionSeatHint').textContent=row?.occupied
        ? row.occupied+' seats in use, including reservations. Blank means no limit.'
        : 'Leave blank for no limit.';
    },
    readSection(display,sectionId){
      const code=document.getElementById('sectionCode').value.trim();
      const name=document.getElementById('sectionTitle').value.trim();
      const displayName=display.value.trim();
      const seats=document.getElementById('sectionSeats');
      if(!seats.checkValidity())return {error:'Enter a whole number from '+seats.min+' to 10,000 or leave capacity blank.'};
      if(!name&&!code&&!(sectionId&&displayName))return {error:'Enter a section code or name.'};
      return {sectionName:displayName||name||code,details:{
        code,name:name||(!code?displayName:''),displayName,capacity:seats.value?Number(seats.value):undefined
      }};
    },
    academicStructure(institutionId,campusId){
      const group=document.createElement('details');
      const title=document.createElement('summary');
      title.className='pill';
      title.textContent='Academic Structure';
      group.append(title);
      const links=document.createElement('div');
      links.className='responsive-card-actions';
      for(const [key,label,local] of [
        ['courses_master','Courses & mappings',false],['subjects_master','Subjects',false],
        ['class_sections','Sections & staff',true],['manage_timetable','Timetable & workload',true]
      ]){
        if(!isItemAllowedByPermission({key}))continue;
        const params=new URLSearchParams({institutionId});
        if(local&&campusId)params.set('campusId',campusId);
        const link=document.createElement('a');
        link.className='pill';
        link.href='./'+key+'.html?'+params;
        link.textContent=label;
        links.append(link);
      }
      group.append(links);
      return links.childElementCount?group.outerHTML:'';
    },
    async loadInstitutionContext(select,showStatus){
      const id=new URLSearchParams(location.search).get('institutionId');
      if(['SUPER_ADMIN','CAMPUS_ADMIN'].includes(currentRoleCode())){
        const p=state.activeProfile;
        select.replaceChildren();
        select.disabled=true;
        if(!p?.tenantId||(id&&id!==p.tenantId)){
          showStatus('Institution unavailable.',true);
          return [];
        }
        select.add(new Option(p.tenantName||'My institution',p.tenantId));
        return [{institutionId:p.tenantId,name:p.tenantName,code:p.tenantCode}];
      }
      const shell=window.GGShell;
      const params=new URLSearchParams({token:shell.getSessionToken(),page:'1',pageSize:'100'});
      if(id)params.set('institutionId',id);
      else params.set('isActive','true');
      const result=await shell.getJson(shell.api('/institution/institutions?'+params));
      const schools=result.ok?(result.institutions||[]).filter(s=>!id||s.institutionId===id):[];
      select.replaceChildren(...schools.map(s=>new Option(s.code+' • '+s.name,s.institutionId)));
      select.disabled=!!id||schools.length<=1;
      if(!schools.length)showStatus(result.error||'Institution unavailable. Return to Institution Management.',true);
      return schools;
    },
    canUse:(permission,feature)=>{
      const flag=state.activeFeatureFlags?.[normalizeFeatureCode(feature)];
      return state.permissionsLoaded&&(!permission||getCurrentPermissionSet().has(normalizePermissionCode(permission)))&&
        (flag==null||isFeatureEnabled(flag));
    },
    canSync,
    runtimeEnabled,
    compatibilityRevision:()=>appliedRevision,
    recoveryId:()=>recoveryId,
    recordOutcome,
    refreshNotificationInboxSummary,
    api,
    postJson,postAttachment,optimizePhoto,
    putJson,
    patchJson,
    getJson,
    getSessionToken: () => state.sessionToken,
    networkUnavailable: () => networkUnavailable,
    getActiveProfile: () => state.activeProfile,
    getWards: () => Array.isArray(state.wards) ? state.wards.slice() : [],
    getActiveWard: () => getActiveWardRecord(),
    getRoleCode: currentRoleCode,
    loadContext,
    setMessage,
    showErrorDialog,
    closeErrorDialog,
    setBusy,
    boot,
    mountPage,
    templates,
    toRoleDisplayName,
    roleLabel,
    policyModes: POLICY_MODES,
    applyReadOnlyState,
    denyIfReadOnly,
    setupTableControls
    ,
    setUiMode,
    clearFieldErrors,
    applyFieldErrors
  };
})();

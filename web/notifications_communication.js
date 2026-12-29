(function () {
  'use strict';

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const ROLE_OPTIONS = [
    'PARENT', 'TEACHER', 'PRINCIPAL', 'CAMPUS_ADMIN', 'SUPER_ADMIN', 'CHAIRMAN_FOUNDER',
    'FRONT_DESK', 'SECURITY', 'STUDENT'
  ];

  window.GGShell.mountPage({
    title: 'Notifications & Communication',
    activeNav: 'notifications_communication',
    includeContextPanel: false,
    contentHtml:
      '<article id="commComposeCard" class="dash-card" hidden>' +
        '<div class="dash-card-head"><h3>Compose Communication</h3><button id="commSendBtn" type="button" class="pill">Send</button></div>' +
        '<div class="admin-filters">' +
          '<select id="commThreadType"><option value="ANNOUNCEMENT">Announcement</option><option value="HOMEWORK">Homework</option><option value="CIRCULAR">Circular</option><option value="DIRECT">Direct</option><option value="SYSTEM">System</option></select>' +
          '<select id="commMessageType"><option value="TEXT">Text</option><option value="HOMEWORK">Homework</option><option value="CIRCULAR">Circular</option><option value="SYSTEM">System</option></select>' +
          '<select id="commPriority"><option value="NORMAL">Normal</option><option value="LOW">Low</option><option value="HIGH">High</option><option value="URGENT">Urgent</option></select>' +
          '<select id="commNotificationCode"><option value="">No Notification Code</option><option value="DIRECT_MESSAGE">DIRECT_MESSAGE</option><option value="HOMEWORK_POSTED">HOMEWORK_POSTED</option><option value="CIRCULAR_POSTED">CIRCULAR_POSTED</option><option value="ATTENDANCE_REMINDER">ATTENDANCE_REMINDER</option><option value="ATTENDANCE_OVERDUE">ATTENDANCE_OVERDUE</option><option value="PARENT_PICKUP_REMINDER">PARENT_PICKUP_REMINDER</option><option value="SOS_ALERT">SOS_ALERT</option></select>' +
          '<select id="commCampusSelect"><option value="">All Campuses</option></select>' +
          '<input id="commTargetProfileIds" placeholder="Target profile IDs (comma separated, optional)" />' +
        '</div>' +
        '<div class="admin-filters">' +
          '<input id="commTitle" placeholder="Message title" />' +
          '<input id="commBody" placeholder="Message body" />' +
        '</div>' +
        '<div id="commRolesWrap" class="admin-filters"></div>' +
        '<p id="commStatus" class="msg"></p>' +
      '</article>' +

      '<article id="sosCard" class="dash-card" hidden>' +
        '<div class="dash-card-head"><h3>SOS Alert (Urgent Pickup/Safety)</h3><button id="sosSendBtn" type="button" class="pill">Send SOS</button></div>' +
        '<div class="admin-filters">' +
          '<select id="sosCampusSelect"><option value="">Current/Default Campus</option></select>' +
          '<input id="sosStudentId" placeholder="Student ID (optional)" />' +
          '<input id="sosMessage" placeholder="Urgent SOS message" />' +
          '<select id="sosPickupRequired"><option value="true">Pickup Required</option><option value="false">Not Pickup Related</option></select>' +
          '<input id="sosTargetProfileIds" placeholder="Additional profile IDs (optional)" />' +
        '</div>' +
        '<p>Only campus responders and parents linked to the selected student can receive this alert. Leave student details out of the message.</p>' +
        '<div id="sosRolesWrap" class="admin-filters"></div>' +
        '<p id="sosStatus" class="msg"></p>' +
      '</article>' +

      '<article id="reminderCard" class="dash-card" hidden>' +
        '<div class="dash-card-head"><h3>Reminder Rules</h3><div><button id="reminderLoadBtn" type="button" class="pill">Load</button><button id="reminderRunNowBtn" type="button" class="pill">Run Now</button><button id="reminderSaveBtn" type="button" class="pill">Save Rule</button></div></div>' +
        '<div class="admin-filters">' +
          '<input id="reminderRuleId" type="hidden" />' +
          '<input id="reminderRuleCode" placeholder="Rule Code (e.g. ATTENDANCE_10AM)" />' +
          '<input id="reminderRuleName" placeholder="Rule Name" />' +
          '<select id="reminderRuleType"><option value="ATTENDANCE_REMINDER">Attendance Reminder</option><option value="ATTENDANCE_OVERDUE">Attendance Overdue</option><option value="PICKUP_REMINDER">Pickup Reminder</option><option value="CUSTOM">Custom</option></select>' +
          '<input id="reminderTriggerTime" type="time" />' +
          '<input id="reminderMinutesBefore" type="number" min="0" max="240" value="10" placeholder="Minutes before" />' +
          '<select id="reminderCampusSelect"><option value="">All Campuses</option></select>' +
          '<select id="reminderEnabled"><option value="true">Enabled</option><option value="false">Disabled</option></select>' +
          '<input id="reminderTargetProfileIds" placeholder="Target profile IDs (optional)" />' +
        '</div>' +
        '<div id="reminderRolesWrap" class="admin-filters"></div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Code</th><th>Name</th><th>Type</th><th>Time</th><th>Before</th><th>Campus</th><th>Targets</th><th>Enabled</th><th>Actions</th></tr></thead><tbody id="reminderTableBody"></tbody></table></div>' +
        '<p id="reminderStatus" class="msg"></p>' +
      '</article>' +

      '<article id="inboxCard" class="dash-card">' +
        '<div class="dash-card-head"><h3>Inbox</h3><div><button id="inboxLoadBtn" type="button" class="pill">Load Inbox</button><button id="inboxMarkReadBtn" type="button" class="pill">Mark Thread Read</button></div></div>' +
        '<div class="admin-filters">' +
          '<select id="inboxPageSize" aria-label="Records per page"><option value="20" selected>20</option><option value="50">50</option></select>' +
          '<select id="inboxIncludeArchived" aria-label="Include archived conversations"><option value="false">Active Threads</option><option value="true">Include Archived</option></select>' +
          '<input id="activeThreadId" readonly placeholder="Selected Thread ID" />' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Thread</th><th>Type</th><th>Unread</th><th>Last Update</th><th>Last Message</th><th>Action</th></tr></thead><tbody id="inboxTableBody"></tbody></table></div>' +
        '<div id="threadMessages" class="notification-list"></div>' +
        '<p id="inboxStatus" class="msg"></p>' +
      '</article>' +

      '<article id="templateCard" class="dash-card" hidden>' +
        '<div class="dash-card-head"><h3>Templates Manager</h3><div><button id="templateSaveBtn" type="button" class="pill">Save Template</button><button id="templateLoadBtn" type="button" class="pill">Load</button><button id="templatePreviewBtn" type="button" class="pill">Preview</button></div></div>' +
        '<div class="admin-filters">' +
          '<input id="templateIdInput" type="hidden" />' +
          '<input id="templateCodeInput" placeholder="Template Code" />' +
          '<input id="templateNameInput" placeholder="Template Name" />' +
          '<input id="templateModuleCodeInput" placeholder="Module Code" />' +
          '<input id="templateEventCodeInput" placeholder="Event Code" />' +
          '<select id="templateChannelTypeInput" aria-label="Template channel"><option value="IN_APP">IN_APP</option><option value="PUSH">PUSH</option><option value="SMS">SMS</option><option value="EMAIL">EMAIL</option><option value="IVR">IVR</option></select>' +
          '<input id="templateLanguageCodeInput" value="en-IN" placeholder="Language" />' +
          '<input id="templateSubjectInput" placeholder="Subject Template (optional)" />' +
          '<input id="templateBodyInput" placeholder="Body Template (use {{token}} placeholders)" />' +
          '<input id="templateVariablesInput" placeholder="Variables CSV (student_name,due_date,...)" />' +
          '<input id="templatePreviewVarsInput" placeholder="Preview vars JSON ({\"student_name\":\"Aarav\"})" />' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Code</th><th>Name</th><th>Channel</th><th>Lang</th><th>Module</th><th>Active</th><th>Actions</th></tr></thead><tbody id="templateTableBody"></tbody></table></div>' +
        '<div id="templatePreviewPane" class="notification-list"></div>' +
        '<p id="templateStatus" class="msg"></p>' +
      '</article>' +

      '<article id="reportCard" class="dash-card" hidden>' +
        '<div class="dash-card-head"><h3>Delivery Reports</h3><div><button id="reportLoadBtn" type="button" class="pill">Load Reports</button><button id="reportStatusBtn" type="button" class="pill">Open Notification Status</button></div></div>' +
        '<div class="admin-filters">' +
          '<input id="reportDateFromInput" aria-label="Report start date" type="date" />' +
          '<input id="reportDateToInput" aria-label="Report end date" type="date" />' +
          '<select id="reportStatusFilter" aria-label="Delivery status"><option value="">All Status</option><option value="DELIVERED">DELIVERED</option><option value="SENT">SENT</option><option value="FAILED">FAILED</option><option value="ACK_PENDING">ACK_PENDING</option><option value="ACKED">ACKED</option></select>' +
          '<select id="reportChannelFilter" aria-label="Delivery channel"><option value="">All Channels</option><option value="IN_APP">IN_APP</option><option value="PUSH">PUSH</option><option value="SMS">SMS</option><option value="EMAIL">EMAIL</option><option value="WHATSAPP">WHATSAPP</option><option value="IVR">IVR</option></select>' +
          '<select id="reportPageSizeInput" aria-label="Reports per page"><option value="20" selected>20</option><option value="50">50</option></select>' +
          '<input id="reportNotificationIdInput" placeholder="Notification ID for detailed status" />' +
        '</div>' +
        '<div id="reportSummaryPane" class="notification-list"></div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>ID</th><th>Recipient</th><th>Code</th><th>Channel</th><th>Status</th><th>Priority</th><th>Created</th></tr></thead><tbody id="reportTableBody"></tbody></table></div>' +
        '<div id="reportStatusPane" class="notification-list"></div>' +
        '<p id="reportStatusText" class="msg"></p>' +
      '</article>' +

      '<article id="prefCard" class="dash-card">' +
        '<div class="dash-card-head"><h3>Recipient Preferences</h3><button id="prefSaveBtn" type="button" class="pill">Save Preferences</button></div>' +
        '<div class="admin-filters">' +
          '<input id="prefProfileIdInput" placeholder="Profile ID" />' +
          '<select id="prefChannelInput" aria-label="Notification channel"><option value="IN_APP">IN_APP</option><option value="PUSH">PUSH</option><option value="SMS">SMS</option><option value="EMAIL">EMAIL</option><option value="IVR">IVR</option></select>' +
          '<input id="prefNotificationCodeInput" placeholder="Notification Code (optional)" />' +
          '<select id="prefOptInInput" aria-label="Notification preference"><option value="true">Opted In</option><option value="false">Opted Out</option></select>' +
          '<input id="prefOrderInput" type="number" min="1" max="200" value="50" placeholder="Order" />' +
          '<input id="prefDndStartInput" aria-label="Quiet hours start" type="time" />' +
          '<input id="prefDndEndInput" aria-label="Quiet hours end" type="time" />' +
          '<button id="prefLoadBtn" type="button" class="pill">Load Preferences</button>' +
        '</div>' +
        '<div class="table-wrap"><table class="entity-table"><thead><tr><th>Channel</th><th>Code</th><th>Opt-in</th><th>Order</th><th>DND</th></tr></thead><tbody id="prefTableBody"></tbody></table></div>' +
        '<p id="prefStatus" class="msg"></p>' +
      '</article>'
  });

  const commSendBtn = document.getElementById('commSendBtn');
  const commThreadType = document.getElementById('commThreadType');
  const commMessageType = document.getElementById('commMessageType');
  const commPriority = document.getElementById('commPriority');
  const commNotificationCode = document.getElementById('commNotificationCode');
  const commCampusSelect = document.getElementById('commCampusSelect');
  const commTargetProfileIds = document.getElementById('commTargetProfileIds');
  const commTitle = document.getElementById('commTitle');
  const commBody = document.getElementById('commBody');
  const commRolesWrap = document.getElementById('commRolesWrap');
  const commStatus = document.getElementById('commStatus');

  const sosSendBtn = document.getElementById('sosSendBtn');
  const sosCampusSelect = document.getElementById('sosCampusSelect');
  const sosStudentId = document.getElementById('sosStudentId');
  const sosMessage = document.getElementById('sosMessage');
  const sosPickupRequired = document.getElementById('sosPickupRequired');
  const sosTargetProfileIds = document.getElementById('sosTargetProfileIds');
  const sosRolesWrap = document.getElementById('sosRolesWrap');
  const sosStatus = document.getElementById('sosStatus');

  const reminderLoadBtn = document.getElementById('reminderLoadBtn');
  const reminderRunNowBtn = document.getElementById('reminderRunNowBtn');
  const reminderSaveBtn = document.getElementById('reminderSaveBtn');
  const reminderRuleId = document.getElementById('reminderRuleId');
  const reminderRuleCode = document.getElementById('reminderRuleCode');
  const reminderRuleName = document.getElementById('reminderRuleName');
  const reminderRuleType = document.getElementById('reminderRuleType');
  const reminderTriggerTime = document.getElementById('reminderTriggerTime');
  const reminderMinutesBefore = document.getElementById('reminderMinutesBefore');
  const reminderCampusSelect = document.getElementById('reminderCampusSelect');
  const reminderEnabled = document.getElementById('reminderEnabled');
  const reminderTargetProfileIds = document.getElementById('reminderTargetProfileIds');
  const reminderRolesWrap = document.getElementById('reminderRolesWrap');
  const reminderTableBody = document.getElementById('reminderTableBody');
  const reminderStatus = document.getElementById('reminderStatus');

  const inboxLoadBtn = document.getElementById('inboxLoadBtn');
  const inboxMarkReadBtn = document.getElementById('inboxMarkReadBtn');
  const inboxPageSize = document.getElementById('inboxPageSize');
  const inboxIncludeArchived = document.getElementById('inboxIncludeArchived');
  const activeThreadId = document.getElementById('activeThreadId');
  const inboxTableBody = document.getElementById('inboxTableBody');
  const threadMessages = document.getElementById('threadMessages');
  const inboxStatus = document.getElementById('inboxStatus');
  const templateSaveBtn = document.getElementById('templateSaveBtn');
  const templateLoadBtn = document.getElementById('templateLoadBtn');
  const templatePreviewBtn = document.getElementById('templatePreviewBtn');
  const templateIdInput = document.getElementById('templateIdInput');
  const templateCodeInput = document.getElementById('templateCodeInput');
  const templateNameInput = document.getElementById('templateNameInput');
  const templateModuleCodeInput = document.getElementById('templateModuleCodeInput');
  const templateEventCodeInput = document.getElementById('templateEventCodeInput');
  const templateChannelTypeInput = document.getElementById('templateChannelTypeInput');
  const templateLanguageCodeInput = document.getElementById('templateLanguageCodeInput');
  const templateSubjectInput = document.getElementById('templateSubjectInput');
  const templateBodyInput = document.getElementById('templateBodyInput');
  const templateVariablesInput = document.getElementById('templateVariablesInput');
  const templatePreviewVarsInput = document.getElementById('templatePreviewVarsInput');
  const templateTableBody = document.getElementById('templateTableBody');
  const templatePreviewPane = document.getElementById('templatePreviewPane');
  const templateStatus = document.getElementById('templateStatus');
  const reportLoadBtn = document.getElementById('reportLoadBtn');
  const reportStatusBtn = document.getElementById('reportStatusBtn');
  const reportDateFromInput = document.getElementById('reportDateFromInput');
  const reportDateToInput = document.getElementById('reportDateToInput');
  const reportStatusFilter = document.getElementById('reportStatusFilter');
  const reportChannelFilter = document.getElementById('reportChannelFilter');
  const reportPageSizeInput = document.getElementById('reportPageSizeInput');
  const reportNotificationIdInput = document.getElementById('reportNotificationIdInput');
  const reportSummaryPane = document.getElementById('reportSummaryPane');
  const reportTableBody = document.getElementById('reportTableBody');
  const reportStatusPane = document.getElementById('reportStatusPane');
  const reportStatusText = document.getElementById('reportStatusText');
  const prefSaveBtn = document.getElementById('prefSaveBtn');
  const prefLoadBtn = document.getElementById('prefLoadBtn');
  const prefProfileIdInput = document.getElementById('prefProfileIdInput');
  const prefChannelInput = document.getElementById('prefChannelInput');
  const prefNotificationCodeInput = document.getElementById('prefNotificationCodeInput');
  const prefOptInInput = document.getElementById('prefOptInInput');
  const prefOrderInput = document.getElementById('prefOrderInput');
  const prefDndStartInput = document.getElementById('prefDndStartInput');
  const prefDndEndInput = document.getElementById('prefDndEndInput');
  const prefTableBody = document.getElementById('prefTableBody');
  const prefStatus = document.getElementById('prefStatus');
  const commComposeCard = document.getElementById('commComposeCard');
  const sosCard = document.getElementById('sosCard');
  const reminderCard = document.getElementById('reminderCard');
  const inboxCard = document.getElementById('inboxCard');
  const templateCard = document.getElementById('templateCard');
  const reportCard = document.getElementById('reportCard');
  const prefCard = document.getElementById('prefCard');

  let canManage = false;
  let canManageReminders = false;
  let currentInboxRows = [];

  function setStatus(el, text, isError) {
    if (!el) return;
    el.textContent = String(text || '');
    el.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function parseCsv(input) {
    return String(input || '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
  }

  function checkedRoles(wrapper, prefix) {
    return Array.from(wrapper.querySelectorAll(`input[name="${prefix}"]:checked`)).map((el) => String(el.value));
  }

  function renderRoleChecks(wrapper, prefix, defaults) {
    const wanted = new Set(Array.isArray(defaults) ? defaults : []);
    const roles = prefix === 'sos_role' ? ['PARENT','PRINCIPAL','CAMPUS_ADMIN','FRONT_DESK','SECURITY','HEALTH_OFFICER'] : ROLE_OPTIONS;
    wrapper.innerHTML = roles.map((role) => {
      const id = `${prefix}_${role}`;
      const checked = wanted.has(role) ? ' checked' : '';
      return `<label for="${id}" class="pill" style="display:inline-flex;align-items:center;gap:8px"><input id="${id}" type="checkbox" name="${prefix}" value="${role}"${checked}/> ${role}</label>`;
    }).join('');
  }

  async function loadCampuses() {
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api('/institution/campuses?token=' + encodeURIComponent(token) + '&page=1&pageSize=100'));
    if (!out.ok) return [];
    return Array.isArray(out.rows) ? out.rows : [];
  }

  function fillCampusSelect(select, rows) {
    const keepFirst = select.querySelector('option') ? select.querySelector('option').outerHTML : '<option value="">All Campuses</option>';
    select.innerHTML = keepFirst + rows.map((row) => `<option value="${escapeHtml(row.id)}">${escapeHtml(row.name || row.code || row.id)}</option>`).join('');
  }

  function currentRoleCode() {
    const profile = window.GGShell.getActiveProfile ? window.GGShell.getActiveProfile() : null;
    return String((profile && profile.roleCode) || '').trim().toUpperCase();
  }

  function isWardAwareRole() {
    const roleCode = currentRoleCode();
    return roleCode === 'PARENT' || roleCode === 'STUDENT';
  }

  function resolveThreadRoute(thread) {
    const row = thread && typeof thread === 'object' ? thread : {};
    const meta = row.metaJson && typeof row.metaJson === 'object' ? row.metaJson : {};
    const threadType = String(row.threadType || '').trim().toUpperCase();
    if(['academic_calendar.html','timetable.html'].includes(meta.deepLink))return './'+meta.deepLink;
    if(threadType==='SYSTEM'&&/^giving\.html\?receipt=[a-f0-9-]+&school=[a-f0-9-]+&campus=[a-f0-9-]+$/.test(meta.givingReceipt))
      return './'+meta.givingReceipt;
    if (threadType === 'HOMEWORK' && meta.homeworkId) {
      const fromParent = isWardAwareRole() ? '&from=parent' : '';
      return `./homework_detail.html?id=${encodeURIComponent(String(meta.homeworkId))}${fromParent}`;
    }
    if (threadType === 'CIRCULAR') return './circulars_feed.html';
    if (threadType === 'ANNOUNCEMENT') return './notice_board.html';
    return '';
  }

  function relatedActionLabel(thread) {
    if(thread?.metaJson?.deepLink==='academic_calendar.html')return 'Open Calendar';
    if(thread?.metaJson?.deepLink==='timetable.html')return 'Open Timetable';
    if(thread?.metaJson?.givingReceipt)return 'Open receipt';
    const threadType = String((thread && thread.threadType) || '').trim().toUpperCase();
    if (threadType === 'HOMEWORK') return 'Open Homework';
    if (threadType === 'CIRCULAR') return 'Open Circulars';
    if (threadType === 'ANNOUNCEMENT') return 'Open Notice Board';
    return 'Open Related';
  }

  function applyViewMode(status = {}) {
    canManage = Boolean(status.canManage);
    canManageReminders = Boolean(status.canManageReminders);
    commComposeCard.hidden = !status.canSend;
    sosCard.hidden = !status.canSendSos;
    reminderCard.hidden = !canManageReminders;
    templateCard.hidden = reportCard.hidden = !canManage;
    if (inboxCard) inboxCard.classList.toggle('dash-card-primary', !canManage);
    if (prefCard) prefCard.hidden = !canManage;
  }

  async function markThreadReadSilently(threadId) {
    const token = window.GGShell.getSessionToken();
    const cleanThreadId = String(threadId || '').trim();
    if (!cleanThreadId) return;
    try {
      await window.GGShell.patchJson(window.GGShell.api('/notifications/thread/read'), {
        token,
        threadId: cleanThreadId
      });
    } catch (_err) {
      // best effort only
    }
  }

  async function loadStatus() {
    applyViewMode();
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api('/notifications/status?token=' + encodeURIComponent(token)));
    if (!out.ok) {
      setStatus(inboxStatus, out.error || 'Communication unavailable', true);
      return false;
    }
    for (const [select, allowed] of [[commThreadType, out.messageTypes], [commMessageType, out.messageTypes],
      [reminderRuleType, out.reminderTypes]]) {
      for (const option of select.options) {
        option.hidden = option.disabled = !allowed.includes(option.value);
      }
      if (select.selectedOptions[0]?.disabled) select.value = Array.from(select.options).find(o => !o.disabled)?.value || '';
    }
    applyViewMode(out);
    return true;
  }

  let privateDraft;
  async function sendCommunication() {
    if (window.GGShell.denyIfReadOnly(commSendBtn.disabled, (msg) => setStatus(commStatus, msg, true), 'View-only access.')) return;
    if (!navigator.onLine && privateDraft) return privateDraft.save();
    const token = window.GGShell.getSessionToken();
    window.GGShell.setBusy(true, 'Sending communication', 'Dispatching inbox and notification queue entries...');
    try {
      const out = await window.GGShell.postJson(window.GGShell.api('/notifications/thread/send'), {
        token,
        title: String(commTitle.value || '').trim(),
        body: String(commBody.value || '').trim(),
        threadType: commThreadType.value,
        messageType: commMessageType.value,
        priority: commPriority.value,
        campusId: String(commCampusSelect.value || '').trim() || undefined,
        notificationCode: String(commNotificationCode.value || '').trim() || undefined,
        targetRoles: checkedRoles(commRolesWrap, 'comm_role'),
        targetProfileIds: parseCsv(commTargetProfileIds.value)
      });
      if (!out.ok) return setStatus(commStatus, out.error || 'Unable to send communication', true);
      void privateDraft?.finish();
      setStatus(commStatus, `Sent to ${out.recipientCount} recipient(s). Thread: ${out.threadId}. Skipped by policy: ${out.skippedByPreference || 0}.`);
      await loadInbox();
    } finally {
      window.GGShell.setBusy(false);
    }
  }

  async function sendSos() {
    const token = window.GGShell.getSessionToken();
    window.GGShell.setBusy(true, 'Sending SOS', 'Creating urgent SOS alert and notification fanout...');
    try {
      const out = await window.GGShell.postJson(window.GGShell.api('/notifications/sos/send'), {
        token,
        campusId: String(sosCampusSelect.value || '').trim() || undefined,
        studentId: String(sosStudentId.value || '').trim() || undefined,
        message: String(sosMessage.value || '').trim(),
        pickupRequired: String(sosPickupRequired.value) === 'true',
        targetRoles: checkedRoles(sosRolesWrap, 'sos_role'),
        targetProfileIds: parseCsv(sosTargetProfileIds.value)
      });
      if (!out.ok) return setStatus(sosStatus, out.error || 'Unable to send SOS', true);
      setStatus(sosStatus, `SOS sent. Alert ID: ${out.sosAlertId}. Recipients: ${out.recipientCount}.`);
      await loadInbox();
    } finally {
      window.GGShell.setBusy(false);
    }
  }

  function renderReminderRows(rows) {
    if (!rows.length) {
      reminderTableBody.innerHTML = '<tr><td colspan="9">No reminder rules found.</td></tr>';
      return;
    }
    reminderTableBody.innerHTML = rows.map((row) => {
      const campusLabel = row.campusId ? row.campusId : 'All';
      const targets = (row.targetRoles || []).join(', ') || (row.targetProfileIds || []).join(', ');
      return '<tr>' +
        `<td>${escapeHtml(row.ruleCode)}</td>` +
        `<td>${escapeHtml(row.ruleName)}</td>` +
        `<td>${escapeHtml(row.ruleType)}</td>` +
        `<td>${escapeHtml(row.triggerTime || '-')}</td>` +
        `<td>${escapeHtml(String(row.notifyMinutesBefore || 0))}</td>` +
        `<td>${escapeHtml(campusLabel)}</td>` +
        `<td>${escapeHtml(targets || '-')}</td>` +
        `<td>${row.isEnabled ? 'Yes' : 'No'}</td>` +
        `<td><button type="button" class="pill" data-action="edit-reminder" data-id="${escapeHtml(row.ruleId)}">Edit</button></td>` +
      '</tr>';
    }).join('');
  }

  async function loadReminderRules() {
    const token = window.GGShell.getSessionToken();
    const query = String(reminderCampusSelect.value || '').trim();
    const out = await window.GGShell.getJson(window.GGShell.api('/notifications/reminder-rules?token=' + encodeURIComponent(token) + (query ? '&campusId=' + encodeURIComponent(query) : '')));
    if (!out.ok) return setStatus(reminderStatus, out.error || 'Unable to load rules', true);
    setStatus(reminderStatus, `Loaded ${Array.isArray(out.rows) ? out.rows.length : 0} reminder rule(s).`);
    renderReminderRows(Array.isArray(out.rows) ? out.rows : []);
  }

  async function saveReminderRule() {
    if (window.GGShell.denyIfReadOnly(reminderSaveBtn.disabled, (msg) => setStatus(reminderStatus, msg, true), 'View-only access.')) return;
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.putJson(window.GGShell.api('/notifications/reminder-rules'), {
      token,
      ruleId: String(reminderRuleId.value || '').trim() || undefined,
      campusId: String(reminderCampusSelect.value || '').trim() || undefined,
      ruleCode: String(reminderRuleCode.value || '').trim(),
      ruleName: String(reminderRuleName.value || '').trim(),
      ruleType: reminderRuleType.value,
      triggerTime: String(reminderTriggerTime.value || '').trim() || undefined,
      notifyMinutesBefore: Number(reminderMinutesBefore.value || 0),
      targetRoles: checkedRoles(reminderRolesWrap, 'reminder_role'),
      targetProfileIds: parseCsv(reminderTargetProfileIds.value),
      isEnabled: String(reminderEnabled.value) === 'true'
    });
    if (!out.ok) return setStatus(reminderStatus, out.error || 'Unable to save rule', true);
    setStatus(reminderStatus, `Saved rule ${out.ruleCode}.`);
    reminderRuleId.value = String(out.ruleId || '');
    await loadReminderRules();
  }

  async function runReminderRulesNow() {
    if (window.GGShell.denyIfReadOnly(reminderRunNowBtn.disabled, (msg) => setStatus(reminderStatus, msg, true), 'View-only access.')) return;
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.postJson(window.GGShell.api('/notifications/reminder-rules/run-now'), {
      token,
      campusId: String(reminderCampusSelect.value || '').trim() || undefined
    });
    if (!out.ok) return setStatus(reminderStatus, out.error || 'Unable to run reminder rules', true);
    setStatus(reminderStatus, `Triggered ${out.triggered} rule(s).`);
    await loadInbox();
  }

  function renderInboxRows(rows) {
    currentInboxRows = Array.isArray(rows) ? rows : [];
    if (!rows.length) {
      inboxTableBody.innerHTML = '<tr><td colspan="6">No inbox threads found.</td></tr>';
      return;
    }
    inboxTableBody.innerHTML = rows.map((row) => {
      const msg = row.lastMessage && row.lastMessage.body ? row.lastMessage.body : '';
      const route = resolveThreadRoute(row);
      const relatedAction = route
        ? `<button type="button" class="pill" data-action="open-related" data-route="${escapeHtml(route)}" data-thread-id="${escapeHtml(String(row.threadId || ''))}">${escapeHtml(relatedActionLabel(row))}</button>`
        : '';
      return '<tr>' +
        `<td>${escapeHtml(row.title || '')}</td>` +
        `<td>${escapeHtml(row.threadType || '')}</td>` +
        `<td>${escapeHtml(String(row.unreadCount || 0))}</td>` +
        `<td>${escapeHtml(String(row.updatedAt || ''))}</td>` +
        `<td>${escapeHtml(msg).slice(0, 120)}</td>` +
        `<td><div class="feed-toolbar-actions"><button type="button" class="pill" data-action="open-thread" data-thread-id="${escapeHtml(row.threadId)}">Open Thread</button>${relatedAction}</div></td>` +
      '</tr>';
    }).join('');
  }

  function renderThreadMessages(thread, rows) {
    if (!rows.length) {
      threadMessages.innerHTML = '<p class="msg">No messages in selected thread.</p>';
      return;
    }
    const cards = rows.map((row) => (
      `<div class="notification-item">` +
        `<div><strong>${escapeHtml(row.senderName || 'System')}</strong> <span class="context-meta">${escapeHtml(row.createdAt || '')} • ${escapeHtml(row.priority || '')}</span></div>` +
        `<div>${escapeHtml(row.title || '')}</div>` +
        `<div class="context-meta">${escapeHtml(row.body || '')}</div>` +
      `</div>`
    )).join('');
    const route = resolveThreadRoute(thread);
    const action = route
      ? `<button type="button" class="pill" data-action="open-related" data-route="${escapeHtml(route)}" data-thread-id="${escapeHtml(String(thread.threadId || ''))}">${escapeHtml(relatedActionLabel(thread))}</button>`
      : '';
    threadMessages.innerHTML = `<div class="dash-card-head"><h3>${escapeHtml(thread.title || 'Thread')}</h3><div class="feed-toolbar-actions"><span class="pill">${escapeHtml(thread.threadType || '')}</span>${action}</div></div>${cards}`;
  }

  async function openThread(threadId) {
    const shell=window.GGShell,saved=shell.savedScreen?.();
    const store=shell.privateView?.('notifications_communication','thread:'+threadId);
    if(saved){
      const thread=currentInboxRows.find(r=>r.threadId===threadId);
      threadMessages.replaceChildren();
      const copy=thread&&await store?.read().catch(()=>null);
      if(!saved.valid())return;
      if(!copy?.value)return setStatus(inboxStatus,'Connect to open this thread.',true);
      renderThreadMessages(thread,copy.value);
      setTimeout(()=>{if(!saved.valid()||Date.now()>=copy.expires)threadMessages.replaceChildren();},copy.expires-Date.now()+10);
      return;
    }
    const token = window.GGShell.getSessionToken();
    activeThreadId.value = threadId;
    const out = await window.GGShell.getJson(window.GGShell.api('/notifications/thread/messages?token=' + encodeURIComponent(token) + '&threadId=' + encodeURIComponent(threadId) + '&page=1&pageSize=100'));
    if(out.denied)shell.denySavedView?.();
    if (!out.ok) return setStatus(inboxStatus, out.error || 'Unable to load thread', true);
    void store?.save((out.rows||[]).map(({senderName,createdAt,priority,title,body})=>({senderName,createdAt,priority,title,body}))).catch(()=>{});
    renderThreadMessages(out.thread || {}, Array.isArray(out.rows) ? out.rows : []);
    if (currentInboxRows.some(row => row.threadId === threadId && row.unreadCount > 0)) {
      await markThreadReadSilently(threadId);
      await loadInbox();
    }
  }

  let inboxVersion=0;
  async function loadInbox(refreshBadge=true) {
    if(window.GGShell.savedScreen?.())return;
    const store=window.GGShell.privateView?.('notifications_communication','inbox');
    const version=++inboxVersion;
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api(
      '/notifications/inbox?token=' + encodeURIComponent(token)
      + '&page=1&pageSize=' + encodeURIComponent(String(inboxPageSize.value || '20'))
      + '&includeArchived=' + encodeURIComponent(String(inboxIncludeArchived.value || 'false'))
    ));
    if(version!==inboxVersion)return;
    if(out.denied)window.GGShell.denySavedView?.();
    if (!out.ok) return setStatus(inboxStatus, out.error || 'Unable to load inbox', true);
    renderInboxRows(Array.isArray(out.rows) ? out.rows : []);
    void store?.save(currentInboxRows.map(({threadId,title,threadType,unreadCount,updatedAt,lastMessage})=>({
      threadId,title,threadType,unreadCount,updatedAt,lastMessage:{body:lastMessage?.body?.slice(0,120)}
    }))).catch(()=>{});
    setStatus(inboxStatus, `Loaded ${out.total || 0} thread(s).`);
    if (refreshBadge && typeof window.GGShell.refreshNotificationInboxSummary === 'function') {
      await window.GGShell.refreshNotificationInboxSummary();
    }
  }

  async function markCurrentThreadRead() {
    const token = window.GGShell.getSessionToken();
    const threadId = String(activeThreadId.value || '').trim();
    if (!threadId) return setStatus(inboxStatus, 'Select a thread first.', true);
    const out = await window.GGShell.patchJson(window.GGShell.api('/notifications/thread/read'), {
      token,
      threadId
    });
    if (!out.ok) return setStatus(inboxStatus, out.error || 'Unable to mark read', true);
    setStatus(inboxStatus, 'Thread marked as read.');
    await loadInbox();
  }

  function parseJson(input, fallback) {
    try {
      const text = String(input || '').trim();
      if (!text) return fallback;
      return JSON.parse(text);
    } catch (_err) {
      return fallback;
    }
  }

  function renderTemplateRows(rows) {
    if (!rows.length) {
      templateTableBody.innerHTML = '<tr><td colspan="7">No templates found.</td></tr>';
      return;
    }
    templateTableBody.innerHTML = rows.map((row) => (
      '<tr>' +
      `<td>${escapeHtml(row.template_code || '')}</td>` +
      `<td>${escapeHtml(row.template_name || '')}</td>` +
      `<td>${escapeHtml(row.channel_type || '')}</td>` +
      `<td>${escapeHtml(row.language_code || '')}</td>` +
      `<td>${escapeHtml(row.module_code || '')}</td>` +
      `<td>${row.is_active ? 'Yes' : 'No'}</td>` +
      `<td><button type="button" class="pill" data-action="template-edit" data-id="${escapeHtml(row.id || '')}">Edit</button></td>` +
      '</tr>'
    )).join('');
  }

  async function loadTemplates() {
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api('/api/templates?token=' + encodeURIComponent(token)));
    if (!out.ok) return setStatus(templateStatus, out.error || 'Unable to load templates', true);
    renderTemplateRows(Array.isArray(out.rows) ? out.rows : []);
    setStatus(templateStatus, `Loaded ${Array.isArray(out.rows) ? out.rows.length : 0} template(s).`);
  }

  async function saveTemplate() {
    const token = window.GGShell.getSessionToken();
    const vars = parseCsv(templateVariablesInput.value);
    const out = await window.GGShell.postJson(window.GGShell.api('/api/templates'), {
      token,
      templateId: String(templateIdInput.value || '').trim() || undefined,
      templateCode: String(templateCodeInput.value || '').trim(),
      templateName: String(templateNameInput.value || '').trim(),
      moduleCode: String(templateModuleCodeInput.value || '').trim() || undefined,
      eventCode: String(templateEventCodeInput.value || '').trim() || undefined,
      channelType: String(templateChannelTypeInput.value || 'IN_APP'),
      languageCode: String(templateLanguageCodeInput.value || 'en-IN').trim(),
      subjectTemplate: String(templateSubjectInput.value || '').trim() || undefined,
      bodyTemplate: String(templateBodyInput.value || '').trim(),
      variablesJson: vars
    });
    if (!out.ok) return setStatus(templateStatus, out.error || 'Unable to save template', true);
    templateIdInput.value = String(out.templateId || '');
    setStatus(templateStatus, 'Template saved.');
    await loadTemplates();
  }

  async function previewTemplate() {
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.postJson(window.GGShell.api('/api/templates/preview'), {
      token,
      templateId: String(templateIdInput.value || '').trim() || undefined,
      templateCode: String(templateCodeInput.value || '').trim() || undefined,
      channelType: String(templateChannelTypeInput.value || 'IN_APP'),
      languageCode: String(templateLanguageCodeInput.value || 'en-IN'),
      variablesJson: parseJson(templatePreviewVarsInput.value, {})
    });
    if (!out.ok) return setStatus(templateStatus, out.error || 'Unable to preview template', true);
    templatePreviewPane.innerHTML = `<div class="notification-item"><div><strong>Subject</strong></div><div class="context-meta">${escapeHtml(out.subject || '')}</div></div><div class="notification-item"><div><strong>Body</strong></div><div class="context-meta">${escapeHtml(out.body || '')}</div></div>`;
    setStatus(templateStatus, 'Preview generated.');
  }

  function renderReportRows(rows) {
    if (!rows.length) {
      reportTableBody.innerHTML = '<tr><td colspan="7">No report rows found.</td></tr>';
      return;
    }
    reportTableBody.innerHTML = rows.map((row) => (
      '<tr>' +
      `<td>${escapeHtml(row.id || '')}</td>` +
      `<td>${escapeHtml(row.display_name || '')}</td>` +
      `<td>${escapeHtml(row.notification_code || '')}</td>` +
      `<td>${escapeHtml(row.current_channel || '')}</td>` +
      `<td>${escapeHtml(row.status || '')}</td>` +
      `<td>${escapeHtml(row.priority || '')}</td>` +
      `<td>${escapeHtml(row.created_at || '')}</td>` +
      '</tr>'
    )).join('');
  }

  async function loadReports() {
    const token = window.GGShell.getSessionToken();
    const query = [
      'token=' + encodeURIComponent(token),
      'page=1',
      'pageSize=' + encodeURIComponent(String(reportPageSizeInput.value || '20')),
      'dateFrom=' + encodeURIComponent(String(reportDateFromInput.value || '')),
      'dateTo=' + encodeURIComponent(String(reportDateToInput.value || '')),
      'status=' + encodeURIComponent(String(reportStatusFilter.value || '')),
      'channel=' + encodeURIComponent(String(reportChannelFilter.value || ''))
    ].join('&');
    const out = await window.GGShell.getJson(window.GGShell.api('/api/notifications/reports?' + query));
    if (!out.ok) return setStatus(reportStatusText, out.error || 'Unable to load reports', true);
    renderReportRows(Array.isArray(out.rows) ? out.rows : []);
    const s = out.summary || {};
    reportSummaryPane.innerHTML = `<div class="notification-item"><div>Total: ${Number(s.total || 0)} | Delivered: ${Number(s.delivered || 0)} | Sent: ${Number(s.sent || 0)} | Failed: ${Number(s.failed || 0)} | Ack Pending: ${Number(s.ackPending || 0)} | Acked: ${Number(s.acked || 0)}</div></div>`;
    setStatus(reportStatusText, `Loaded ${Number(out.total || 0)} row(s).`);
  }

  async function loadNotificationStatus() {
    const token = window.GGShell.getSessionToken();
    const notificationId = String(reportNotificationIdInput.value || '').trim();
    if (!notificationId) return setStatus(reportStatusText, 'Enter notification id first.', true);
    const out = await window.GGShell.getJson(window.GGShell.api('/api/notifications/' + encodeURIComponent(notificationId) + '/status?token=' + encodeURIComponent(token)));
    if (!out.ok) return setStatus(reportStatusText, out.error || 'Unable to load notification status', true);
    const deliveries = Array.isArray(out.deliveries) ? out.deliveries : [];
    const acks = Array.isArray(out.acknowledgements) ? out.acknowledgements : [];
    reportStatusPane.innerHTML = `<div class="notification-item"><div><strong>Notification:</strong> ${escapeHtml((out.notification && out.notification.title) || '')}</div><div class="context-meta">Status: ${escapeHtml((out.notification && out.notification.status) || '')}</div></div><div class="notification-item"><div><strong>Deliveries:</strong> ${deliveries.length}</div><div class="context-meta">${escapeHtml(JSON.stringify(deliveries.slice(0, 20), null, 2))}</div></div><div class="notification-item"><div><strong>Acknowledgements:</strong> ${acks.length}</div><div class="context-meta">${escapeHtml(JSON.stringify(acks.slice(0, 20), null, 2))}</div></div>`;
    setStatus(reportStatusText, 'Notification status loaded.');
  }

  function renderPreferencesRows(rows) {
    if (!rows.length) {
      prefTableBody.innerHTML = '<tr><td colspan="5">No preferences found.</td></tr>';
      return;
    }
    prefTableBody.innerHTML = rows.map((row) => (
      '<tr>' +
      `<td>${escapeHtml(row.channel_type || '')}</td>` +
      `<td>${escapeHtml(row.notification_code || '')}</td>` +
      `<td>${row.is_opted_in ? 'Yes' : 'No'}</td>` +
      `<td>${escapeHtml(String(row.preferred_order || ''))}</td>` +
      `<td>${escapeHtml(((row.dnd_start || '') + ' - ' + (row.dnd_end || '')).trim())}</td>` +
      '</tr>'
    )).join('');
  }

  async function savePreference() {
    const token = window.GGShell.getSessionToken();
    const profileId = String(prefProfileIdInput.value || '').trim();
    if (!profileId) return setStatus(prefStatus, 'Profile ID is required.', true);
    const out = await window.GGShell.postJson(window.GGShell.api('/api/recipient_preferences'), {
      token,
      profileId,
      preferences: [{
        channelType: String(prefChannelInput.value || 'IN_APP'),
        notificationCode: String(prefNotificationCodeInput.value || '').trim() || undefined,
        isOptedIn: String(prefOptInInput.value || 'true') === 'true',
        preferredOrder: Number(prefOrderInput.value || 50),
        dndStart: String(prefDndStartInput.value || '').trim() || undefined,
        dndEnd: String(prefDndEndInput.value || '').trim() || undefined
      }]
    });
    if (!out.ok) return setStatus(prefStatus, out.error || 'Unable to save preference', true);
    setStatus(prefStatus, `Updated ${Number(out.updated || 0)} preference row(s).`);
    await loadPreferences();
  }

  async function loadPreferences() {
    const token = window.GGShell.getSessionToken();
    const profileId = String(prefProfileIdInput.value || '').trim();
    if (!profileId) return setStatus(prefStatus, 'Profile ID is required.', true);
    const out = await window.GGShell.getJson(window.GGShell.api('/api/recipient_preferences/' + encodeURIComponent(profileId) + '?token=' + encodeURIComponent(token)));
    if (!out.ok) return setStatus(prefStatus, out.error || 'Unable to load preferences', true);
    renderPreferencesRows(Array.isArray(out.rows) ? out.rows : []);
    setStatus(prefStatus, `Loaded ${Array.isArray(out.rows) ? out.rows.length : 0} preference row(s).`);
  }

  function seedPreferenceProfile() {
    const profile = window.GGShell.getActiveProfile ? window.GGShell.getActiveProfile() : null;
    const profileId = String((profile && profile.profileId) || '').trim();
    if (profileId && !String(prefProfileIdInput.value || '').trim()) {
      prefProfileIdInput.value = profileId;
    }
  }

  function attachTableHandlers() {
    reminderTableBody.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-action="edit-reminder"]');
      if (!btn) return;
      const row = btn.closest('tr');
      if (!row) return;
      const cells = row.querySelectorAll('td');
      reminderRuleId.value = String(btn.getAttribute('data-id') || '');
      reminderRuleCode.value = cells[0] ? cells[0].textContent.trim() : '';
      reminderRuleName.value = cells[1] ? cells[1].textContent.trim() : '';
      reminderRuleType.value = cells[2] ? cells[2].textContent.trim() : 'CUSTOM';
      const timeText = cells[3] ? cells[3].textContent.trim() : '';
      reminderTriggerTime.value = timeText === '-' ? '' : timeText;
      reminderMinutesBefore.value = cells[4] ? cells[4].textContent.trim() : '0';
      reminderEnabled.value = (cells[7] && cells[7].textContent.trim() === 'Yes') ? 'true' : 'false';
      setStatus(reminderStatus, `Loaded rule ${reminderRuleCode.value} for edit.`);
    });

    inboxTableBody.addEventListener('click', async (event) => {
      const btn = event.target.closest('button[data-action="open-thread"]');
      if (btn) {
        const threadId = String(btn.getAttribute('data-thread-id') || '').trim();
        if (!threadId) return;
        openThread(threadId);
        return;
      }
      const relatedBtn = event.target.closest('button[data-action="open-related"]');
      if (!relatedBtn) return;
      const route = String(relatedBtn.getAttribute('data-route') || '').trim();
      const threadId = String(relatedBtn.getAttribute('data-thread-id') || '').trim();
      if (!route) return;
      await markThreadReadSilently(threadId);
      if (window.GGShell && typeof window.GGShell.refreshNotificationInboxSummary === 'function') {
        await window.GGShell.refreshNotificationInboxSummary();
      }
      window.location.href = route;
    });

    threadMessages.addEventListener('click', async (event) => {
      const btn = event.target.closest('button[data-action="open-related"]');
      if (!btn) return;
      const route = String(btn.getAttribute('data-route') || '').trim();
      const threadId = String(btn.getAttribute('data-thread-id') || '').trim();
      if (!route) return;
      await markThreadReadSilently(threadId);
      if (window.GGShell && typeof window.GGShell.refreshNotificationInboxSummary === 'function') {
        await window.GGShell.refreshNotificationInboxSummary();
      }
      window.location.href = route;
    });

    templateTableBody.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-action="template-edit"]');
      if (!btn) return;
      const row = btn.closest('tr');
      if (!row) return;
      const cells = row.querySelectorAll('td');
      templateIdInput.value = String(btn.getAttribute('data-id') || '');
      templateCodeInput.value = cells[0] ? cells[0].textContent.trim() : '';
      templateNameInput.value = cells[1] ? cells[1].textContent.trim() : '';
      templateChannelTypeInput.value = cells[2] ? cells[2].textContent.trim() : 'IN_APP';
      templateLanguageCodeInput.value = cells[3] ? cells[3].textContent.trim() : 'en-IN';
      templateModuleCodeInput.value = cells[4] ? cells[4].textContent.trim() : '';
      setStatus(templateStatus, `Loaded template ${templateCodeInput.value} for edit.`);
    });
  }

  commSendBtn.addEventListener('click', sendCommunication);
  sosSendBtn.addEventListener('click', sendSos);
  reminderLoadBtn.addEventListener('click', loadReminderRules);
  reminderSaveBtn.addEventListener('click', saveReminderRule);
  reminderRunNowBtn.addEventListener('click', runReminderRulesNow);
  inboxLoadBtn.addEventListener('click', loadInbox);
  window.addEventListener('gg:inbox-changed',()=>{if (!document.hidden) void loadInbox(false);});
  inboxMarkReadBtn.addEventListener('click', markCurrentThreadRead);
  templateSaveBtn.addEventListener('click', saveTemplate);
  templateLoadBtn.addEventListener('click', loadTemplates);
  templatePreviewBtn.addEventListener('click', previewTemplate);
  reportLoadBtn.addEventListener('click', loadReports);
  reportStatusBtn.addEventListener('click', loadNotificationStatus);
  prefSaveBtn.addEventListener('click', savePreference);
  prefLoadBtn.addEventListener('click', loadPreferences);
  attachTableHandlers();

  (async function boot() {
    await window.GGShell.boot();
    if (!window.GGShell.canOpen('notifications_communication')) return;
    const saved=window.GGShell.savedScreen?.();
    if(saved){
      if(!saved.valid())return;
      document.getElementById('pageAccessStatus').nextElementSibling.replaceChildren(inboxCard);
      inboxCard.classList.remove('hidden');
      activeThreadId.hidden=true;
      for(const control of [inboxMarkReadBtn,inboxLoadBtn,inboxPageSize,inboxIncludeArchived])control.disabled=true;
      renderInboxRows(saved.record.value);
      if(['PARENT','TEACHER'].includes(currentRoleCode()))await window.GGFamily(inboxCard);
      return;
    }
    renderRoleChecks(commRolesWrap, 'comm_role', ['PARENT', 'TEACHER', 'PRINCIPAL']);
    renderRoleChecks(sosRolesWrap, 'sos_role', ['PARENT', 'PRINCIPAL', 'FRONT_DESK', 'SECURITY']);
    renderRoleChecks(reminderRolesWrap, 'reminder_role', ['TEACHER']);

    const campuses = await loadCampuses();
    fillCampusSelect(commCampusSelect, campuses);
    fillCampusSelect(sosCampusSelect, campuses);
    fillCampusSelect(reminderCampusSelect, campuses);

    if (!await loadStatus()) return;
    if (['PARENT','TEACHER'].includes(currentRoleCode())) window.GGFamily(inboxCard);
    if (!commSendBtn.disabled) privateDraft=window.GGWork.draft('message',commStatus,null,[
      commTitle,commBody,commPriority,commThreadType,commMessageType,commCampusSelect,
      commNotificationCode,commTargetProfileIds,...commRolesWrap.querySelectorAll('input[name="comm_role"]')
    ]);
    await loadInbox(false);
    seedPreferenceProfile();
    if (canManageReminders) await loadReminderRules();
    if (canManage) {
      await loadTemplates();
      await loadReports();
    }
    if (!canManage) {
      setStatus(inboxStatus, `Loaded ${currentInboxRows.length} thread(s). Tap Open Homework to jump into the assignment.`, false);
    }
  })();
})();

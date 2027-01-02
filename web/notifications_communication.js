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

  const shell=window.GGShell;
  const view=new URLSearchParams(location.search).get('view');
  const messages=view==='messages', tools=view==='manage';
  shell.mountPage({
    title: tools?'Communication':messages?'Messages':'Alerts',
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

      `<article id="inboxCard" class="dash-card alert-centre">
        <div class="dash-card-head">
          <h3>${messages?'Messages':tools?'Communication':'Alerts'}</h3>
          <nav aria-label="Communication views">
            <a href="./notifications_communication.html" id="alertsLink" hidden>Alerts</a>
            <a href="?view=messages" id="messagesLink" hidden>Messages</a>
            <a href="?view=manage" id="manageLink" hidden>Manage</a>
          </nav>
        </div>
        <div id="alertControls" hidden>
          <div role="group" aria-label="Filter alerts">
            <button class="pill" data-filter="pending" aria-pressed="true">Pending</button>
            <button class="pill" data-filter="all" aria-pressed="false">All</button>
            <button class="pill" data-filter="read" aria-pressed="false">Read</button>
          </div>
          <button class="pill" id="readAll" hidden>Mark all as read</button>
        </div>
        <p id="inboxStatus" role="status"></p>
        <div id="threadMessages" tabindex="-1"></div>
        <div id="alertRows"></div>
        <button class="pill" id="olderAlerts" hidden>Show more</button>
        <button class="pill" id="archiveAlerts" hidden>Archived</button>
      </article>` +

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

      '<article id="prefCard" class="dash-card" hidden>' +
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

  const byId=id=>document.getElementById(id);
  const list=byId('alertRows'),readAll=byId('readAll'),older=byId('olderAlerts');
  let filter='pending',page=1,version=0,loaded=false;
  const archived=byId('archiveAlerts');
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
    if(meta.deepLink==='notifications_communication.html?view=messages')return './'+meta.deepLink;
    if(['academic_calendar.html','timetable.html','exams_dashboard.html'].includes(meta.deepLink))return './'+meta.deepLink;
    if(['ATTENDANCE_REMINDER','ATTENDANCE_OVERDUE'].includes(meta.reminderRuleType))
      return isWardAwareRole()?'./attendance_parent.html':shell.canOpen('attendance_take')?'./attendance_take.html':'';
    if(threadType==='CIRCULAR'&&meta.circularId)
      return './circular_detail.html?id='+encodeURIComponent(meta.circularId)+'&institutionId='+encodeURIComponent(shell.getActiveProfile().tenantId);
    if(threadType==='ANNOUNCEMENT'&&meta.noticeId)return './notice_board.html?noticeId='+encodeURIComponent(meta.noticeId);
    if(threadType==='SYSTEM'&&/^giving\.html\?receipt=[a-f0-9-]+&school=[a-f0-9-]+&campus=[a-f0-9-]+$/.test(meta.givingReceipt))
      return './'+meta.givingReceipt;
    if (threadType === 'HOMEWORK' && meta.homeworkId) {
      const fromParent = isWardAwareRole() ? '&from=parent' : '';
      return `./homework_detail.html?id=${encodeURIComponent(String(meta.homeworkId))}${fromParent}`;
    }
    if (threadType === 'CIRCULAR') return './circulars_feed.html';
    return '';
  }

  function applyViewMode(status = {}) {
    canManage = Boolean(status.canManage);
    canManageReminders = Boolean(status.canManageReminders);
    const available=status.canSend||status.canSendSos||canManageReminders||canManage;
    byId('manageLink').hidden=tools||!available;
    commComposeCard.hidden=!tools||!status.canSend;
    sosCard.hidden=!tools||!status.canSendSos;
    reminderCard.hidden=!tools||!canManageReminders;
    templateCard.hidden=reportCard.hidden=prefCard.hidden=!tools||!canManage;
    if(tools&&status.ok&&!available)setStatus(inboxStatus,'Communication tools are not available for this role.',true);
  }


  async function loadStatus() {
    applyViewMode();
    const token = window.GGShell.getSessionToken();
    const out = await window.GGShell.getJson(window.GGShell.api('/notifications/status?token=' + encodeURIComponent(token)));
    if (!out.ok) {
      if(tools)setStatus(inboxStatus,'Could not load communication tools.',true);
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
      setStatus(commStatus, `Sent to ${out.recipientCount} recipient(s).`+(out.skippedByPreference?` Skipped by preference: ${out.skippedByPreference}.`:''));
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

  const unread=row=>row.isUnread||Number(row.unreadCount)>0;
  const matches=row=>filter==='archived'?row.isArchived:!row.isArchived&&
    (filter==='all'||(filter==='read'?!unread(row):unread(row)||row.action));
  function renderInboxRows(){
    const rows=currentInboxRows.filter(matches);
    const children=shell.getWards?.()||[];
    const today=new Date(),yesterday=new Date();
    yesterday.setDate(today.getDate()-1);
    let last='';
    list.replaceChildren();
    for(const row of rows){
      const date=new Date(row.lastMessage?.createdAt||row.updatedAt);
      const valid=Number.isFinite(+date);
      const group=!valid?'Earlier':date.toDateString()===today.toDateString()?'Today':
        date.toDateString()===yesterday.toDateString()?'Yesterday':date.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
      if(group!==last){
        const heading=document.createElement('h4');
        heading.textContent=last=group;
        list.append(heading);
      }
      const button=document.createElement('button');
      button.type='button';
      button.className='alert-entry';
      button.dataset.unread=String(!!unread(row));
      const meta=row.metaJson||{};
      const child=children.length>1?children.filter(c=>row.units?.includes(c.studentId)||c.studentId===meta.studentId).map(c=>c.fullName).join(', '):'';
      const due=row.deadline||meta.dueAt;
      const hints=[unread(row)?'Unread':'',row.lastMessage?.priority==='HIGH'?'Important':'',child,
        row.action==='Homework'?'Homework pending':row.action,
        due&&Number.isFinite(Date.parse(due))?'Due '+new Date(due).toLocaleDateString(undefined,{day:'numeric',month:'short'}):''].filter(Boolean);
      button.innerHTML='<span><strong>'+escapeHtml(row.title||row.lastMessage?.title||'School update')+'</strong>'+
        '<span class="alert-preview">'+escapeHtml(row.lastMessage?.body)+'</span>'+
        (hints.length?'<small>'+escapeHtml(hints.join(' · '))+'</small>':'')+'</span>'+
        '<time>'+(valid?date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):'')+'</time><span aria-hidden="true">›</span>';
      button.onclick=()=>openAlert(row,button);
      list.append(button);
    }
    readAll.hidden=filter==='archived'||!rows.some(unread);
    readAll.textContent=shell.savedScreen?.()||!navigator.onLine?'Mark saved as read':'Mark all as read';
    archived.hidden=!!shell.savedScreen?.()||!['all','archived'].includes(filter);
    archived.textContent=filter==='archived'?'Back to all':'Archived';
    if(!rows.length){
      const empty=document.createElement('p');
      empty.textContent=filter==='pending'?'You’re all caught up.':filter==='read'?'No read alerts yet.':'No alerts here.';
      list.append(empty);
    }
  }

  async function cacheRows(snapshot=false){
    if(!snapshot&&(filter==='archived'||!complete&&filter!=='all'))return;
    const store=shell.privateView?.('notifications_communication','inbox');
    if(!store)return;
    const rows=currentInboxRows.slice(0,100).map(row=>{
      const m=row.metaJson||{},last=row.lastMessage||{};
      const metaJson=Object.fromEntries(['homeworkId','noticeId','circularId','studentId','deepLink','dueAt','reminderRuleType','givingReceipt']
        .filter(key=>typeof m[key]==='string').map(key=>[key,m[key]]));
      return {...row,metaJson,lastMessage:{messageId:last.messageId,body:last.body?.slice(0,500),
        truncated:!!last.truncated||last.body?.length>500,createdAt:last.createdAt,priority:last.priority}};
    });
    await store.save(rows).catch(()=>{});
  }

  async function markRead(rows,all=false){
    const items=rows.filter(unread).map(r=>({threadId:r.threadId,messageId:r.lastMessage?.messageId||null}));
    if(!items.length)return true;
    const saved=shell.savedScreen?.();
    if(saved&&!saved.valid())return false;
    const token=shell.getSessionToken();
    const owner=window.GGSync?.identity?.();
    let queued=false;
    const out=saved||!navigator.onLine?{offline:true}:await shell.patchJson(shell.api('/notifications/thread/read'),
      {token,...(all?{all:true}:{items})});
    if(owner!==window.GGSync?.identity?.()||token!==shell.getSessionToken()||saved&&!saved.valid())return false;
    if(!out.ok){
      if((out.offline||out.retryable)&&window.GGFlows?.alertRead&&items.length<=100){
        try{
          if(saved?.transport)await saved.transport.queue('alertRead',{items});
          else await window.GGFlows.alertRead(items);
          queued=true;
        }catch{}
      }
      if(!queued){setStatus(inboxStatus,'Could not update read status. Please try again.',true);return false;}
    }
    if(owner!==window.GGSync?.identity?.()||token!==shell.getSessionToken()||saved&&!saved.valid())return false;
    ++version;
    older.disabled=false;
    for(const row of rows){row.unreadCount=0;row.isUnread=false;}
    renderInboxRows();
    if(saved?.transport)return true;
    if(saved){
      const store=await window.GGSync.vault('feed:private:inbox');
      const record=saved.record;
      await store.save({...record,value:currentInboxRows},record.expires-record.syncedAt).catch(()=>{});
    }else await cacheRows();
    if(!queued)void shell.refreshNotificationInboxSummary?.();
    return true;
  }

  let opening=false;
  async function openAlert(row,button){
    if(opening)return;
    opening=true;
    try{
      const saved=shell.savedScreen?.();
      if(saved&&!saved.valid())return;
      const route=resolveThreadRoute(row);
      if(route){
        await markRead([row]);
        if(!saved||saved.valid())location.assign(route);
        return;
      }
      const store=saved?.transport?null:shell.privateView?.('notifications_communication','thread:'+row.threadId);
      const out=saved?null:await shell.getJson(shell.api('/notifications/thread/messages?token='+encodeURIComponent(shell.getSessionToken())+'&threadId='+encodeURIComponent(row.threadId)+'&page=1&pageSize=100'));
      if(out?.denied){shell.denySavedView?.();return;}
      let history=out?.rows;
      if(out?.ok)void store?.save(history.map(({senderName,createdAt,title,body})=>({senderName,createdAt,title,body,version:row.lastMessage?.messageId}))).catch(()=>{});
      else if(saved||out?.offline){
        history=(await store?.read().catch(()=>null))?.value;
        if(row.lastMessage?.messageId&&history?.[0]?.version!==row.lastMessage.messageId)history=null;
        if(!history?.length&&row.lastMessage?.body)history=[row.lastMessage];
      }
      if(!button.isConnected||saved&&!saved.valid())return;
      if(!history?.length){
        setStatus(inboxStatus,'Connect to read the full message.',true);
        return;
      }
      threadMessages.innerHTML='<div class="dash-card-head"><h4>'+escapeHtml(row.title)+'</h4><button class="pill">Back to alerts</button></div>'+
        history.map(m=>'<p><strong>'+escapeHtml(m.senderName||'School')+'</strong> '+escapeHtml(m.createdAt?new Date(m.createdAt).toLocaleString():'')+
          '<br>'+escapeHtml(m.title)+'</p><p>'+escapeHtml(m.body)+'</p>').join('');
      threadMessages.querySelector('button').onclick=()=>{
        threadMessages.replaceChildren();list.hidden=false;byId('alertControls').hidden=false;
        renderInboxRows();
        if(!older.hidden&&filter==='pending')void loadInbox(false);
        document.querySelector('[data-filter][aria-pressed=true]')?.focus();
      };
      list.hidden=true;
      byId('alertControls').hidden=true;
      threadMessages.focus();
      if(history[0].truncated)setStatus(inboxStatus,'Connect to read the full message.');
      else await markRead([row]);
    }finally{opening=false;}
  }

  let complete=false;
  async function loadInbox(refreshBadge=true,more=false){
    if(tools||messages||!loaded)return;
    const saved=shell.savedScreen?.();
    if(saved){
      if(saved.valid()){
        const seen=saved.transport?(await saved.transport.pending()).filter(i=>i.op==='alertRead').flatMap(i=>i.items):[];
        if(!saved.valid())return;
        currentInboxRows=saved.record.value.map(row=>seen.some(i=>i.threadId===row.threadId&&
          i.messageId===(row.lastMessage?.messageId||null))?{...row,isUnread:false,unreadCount:0}:{...row});
        renderInboxRows();
      }
      return;
    }
    const request=++version,next=more?page+1:1;
    older.disabled=true;
    const snapshot=!more&&filter!=='archived'&&shell.privateView?.('notifications_communication','inbox');
    const query=new URLSearchParams({token:shell.getSessionToken(),filter:snapshot?'all':filter,page:next,pageSize:50});
    if(snapshot){
      const recent=await shell.getJson(shell.api('/notifications/inbox?'+query));
      if(request!==version||!snapshot.valid())return;
      if(recent.ok){
        currentInboxRows=recent.rows;
        complete=recent.totalPages<=1;
        await cacheRows(true);
        if(request!==version)return;
        if(complete||filter==='all'){
          page=1;
          older.disabled=false;
          older.hidden=complete;
          setStatus(inboxStatus,'');
          renderInboxRows();
          return;
        }
      }else if(recent.denied){
        currentInboxRows=[];complete=false;
        list.replaceChildren();threadMessages.replaceChildren();shell.denySavedView?.();return;
      }
      query.set('filter',filter);
    }
    complete=false;
    const out=await shell.getJson(shell.api('/notifications/inbox?'+query));
    if(request!==version)return;
    older.disabled=false;
    if(!out.ok){
      if(out.denied){list.replaceChildren();threadMessages.replaceChildren();shell.denySavedView?.();}
      else if(out.offline&&filter!=='archived'){
        const copy=await shell.privateView?.('notifications_communication','inbox')?.read().catch(()=>null);
        if(copy&&request===version){currentInboxRows=copy.value;renderInboxRows();return;}
      }
      return setStatus(inboxStatus,'Could not refresh alerts. Try again when connected.',true);
    }
    page=next;
    currentInboxRows=more?[...new Map([...currentInboxRows,...out.rows].map(r=>[r.threadId,r])).values()]:out.rows;
    older.hidden=page>=out.totalPages;
    setStatus(inboxStatus,'');
    renderInboxRows();
    await cacheRows();
    if(refreshBadge)void shell.refreshNotificationInboxSummary?.();
  }
  function chooseFilter(next){
    ++version;
    filter=next;
    for(const b of document.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
    older.hidden=true;
    archived.hidden=true;
    list.replaceChildren();
    if(complete&&next!=='archived')return renderInboxRows();
    void loadInbox(false);
  }
  for(const b of document.querySelectorAll('[data-filter]'))b.onclick=()=>chooseFilter(b.dataset.filter);
  archived.onclick=()=>chooseFilter(filter==='archived'?'all':'archived');
  older.onclick=()=>loadInbox(false,true);
  readAll.onclick=async()=>{
    readAll.disabled=true;
    try{if(await markRead(currentInboxRows,true))await loadInbox(false);}
    finally{readAll.disabled=false;}
  };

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
  let lastCount,refreshTimer;
  const refresh=()=>{
    clearTimeout(refreshTimer);
    refreshTimer=setTimeout(()=>{if(!document.hidden&&!opening)void loadInbox(false);},150);
  };
  window.addEventListener('gg:inbox-count',({detail})=>{
    if(lastCount!==undefined&&lastCount!==detail.count)refresh();
    lastCount=detail.count;
  });
  window.addEventListener('gg:inbox-changed',refresh);
  window.addEventListener('online',refresh);
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
  document.addEventListener('visibilitychange',refresh);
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
    if(saved&&!saved.valid())return;
    if(saved)document.getElementById('pageAccessStatus').nextElementSibling.replaceChildren(inboxCard);
    const family=['PARENT','TEACHER'].includes(currentRoleCode())&&shell.canUse?.('communication.family','COMMUNICATION_DIRECT_MESSAGE');
    byId('alertsLink').hidden=!messages&&!tools;
    byId('messagesLink').hidden=messages||!family;
    if(messages){
      if(family)await window.GGFamily(inboxCard);
      if(!byId('familyChat'))setStatus(inboxStatus,'No conversations available.');
      return;
    }
    if(!tools){
      loaded=true;
      if(saved?.transport)saved.transport.refreshCollection=group=>{
        if(!saved.valid()||!group.actions.includes('alertRead')||!Array.isArray(group.alerts))return false;
        saved.record.value=group.alerts;
        threadMessages.replaceChildren();
        list.hidden=false;
        byId('alertControls').hidden=false;
        void loadInbox(false);
        return true;
      };
      byId('alertControls').hidden=false;
      if(!saved)void loadStatus();
      await loadInbox(false);
      return;
    }
    if(saved)return setStatus(inboxStatus,'Connect to manage communication.');
    inboxCard.parentNode.prepend(inboxCard);
    if(!await loadStatus())return;
    renderRoleChecks(commRolesWrap, 'comm_role', ['PARENT', 'TEACHER', 'PRINCIPAL']);
    renderRoleChecks(sosRolesWrap, 'sos_role', ['PARENT', 'PRINCIPAL', 'FRONT_DESK', 'SECURITY']);
    renderRoleChecks(reminderRolesWrap, 'reminder_role', ['TEACHER']);
    const campuses = await loadCampuses();
    fillCampusSelect(commCampusSelect, campuses);
    fillCampusSelect(sosCampusSelect, campuses);
    fillCampusSelect(reminderCampusSelect, campuses);

    if (!commComposeCard.hidden&&!commSendBtn.disabled) privateDraft=window.GGWork.draft('message',commStatus,null,[
      commTitle,commBody,commPriority,commThreadType,commMessageType,commCampusSelect,
      commNotificationCode,commTargetProfileIds,...commRolesWrap.querySelectorAll('input[name="comm_role"]')
    ]);
    seedPreferenceProfile();
    if (canManageReminders) await loadReminderRules();
    if (canManage) {
      if(['SUPER_ADMIN','CHAIRMAN_FOUNDER'].includes(currentRoleCode())&&shell.canUse('notifications.policy.institution.manage','COMMUNICATION_DIRECT_MESSAGE')){
        const box=document.createElement('form');
        box.className='dash-card';
        box.innerHTML='<h3>Parent messaging hours</h3><p></p><div class="admin-filters"><label>From<input type="time" required></label><label>Until<input type="time" required></label><button class="pill">Save hours</button><button class="pill" type="button">Allow all day</button></div><p role="status"></p>';
        inboxCard.after(box);
        const [start,end]=box.querySelectorAll('input'),hint=box.querySelector('p'),status=box.querySelector('[role=status]');
        async function hours(schoolHours){
          const out=await fetch(shell.api('/family/preferences'),{method:'POST',headers:{Authorization:'Bearer '+shell.getSessionToken(),'Content-Type':'application/json'},
            body:JSON.stringify({institutionId:shell.getActiveProfile().tenantId,schoolHours})}).then(r=>r.json()).catch(()=>null);
          if(!out?.hours){status.textContent='Could not update messaging hours.';return;}
          hint.textContent='All campuses · '+out.hours.timezone+(out.hours.opens?'':' · All day');
          start.value=out.hours.opens||'';end.value=out.hours.closes||'';
          if(schoolHours!=='get')status.textContent='Messaging hours saved.';
        }
        box.onsubmit=e=>{e.preventDefault();void hours({opens:start.value,closes:end.value});};
        box.querySelector('[type=button]').onclick=()=>hours(null);
        void hours('get');
      }
      await loadTemplates();
      await loadReports();
    }
  })();
})();

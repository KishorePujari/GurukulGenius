const messageEl = document.getElementById('message');
const activeContextCard = document.getElementById('activeContextCard');
const profileSelect = document.getElementById('profileSelect');
const refreshContextBtn = document.getElementById('refreshContextBtn');
const themeToggleBtn = document.getElementById('themeToggleBtn');
const logoutBtn = document.getElementById('logoutBtn');
const currentContextChip = document.getElementById('currentContextChip');
const sidebarLogoImg = document.getElementById('sidebarLogoImg');
const sidebarBrandName = document.getElementById('sidebarBrandName');
const waitOverlay = document.getElementById('waitOverlay');
const waitTitle = document.getElementById('waitTitle');
const waitText = document.getElementById('waitText');
const dashShell = document.querySelector('.dash-shell');
const dashSidebar = document.querySelector('.dash-sidebar');
const navToggleBtn = document.getElementById('navToggleBtn');
const navBackdrop = document.getElementById('navBackdrop');
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const userAvatarBtn = document.getElementById('userAvatarBtn');
const navCompanyConfigBtn = document.getElementById('navCompanyConfigBtn');
const navInstitutionConfigBtn = document.getElementById('navInstitutionConfigBtn');

const botLauncher = document.getElementById('botLauncher');
const botPanel = document.getElementById('botPanel');
const botCloseBtn = document.getElementById('botCloseBtn');
const botMessages = document.getElementById('botMessages');
const botForm = document.getElementById('botForm');
const botInput = document.getElementById('botInput');
const botNudge = document.getElementById('botNudge');
const botNudgeTryBtn = document.getElementById('botNudgeTryBtn');
const botNudgeCloseBtn = document.getElementById('botNudgeCloseBtn');

const apiRoot = (window.GG_CONFIG && window.GG_CONFIG.API_V1_ROOT) || '/v1';

let sessionToken = '';
let navPinned = false;
let suppressSelectChange = false;
let navOpen = false;
let theme = 'light';
let activeProfileContext = null;

const SOFTWARE_ADMIN_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
const INSTITUTION_ADMIN_ROLES = new Set(['CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN']);
const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);

const ROLE_DISPLAY_MAP = {
  SUPER_ADMIN: 'Super Admin',
  COMPANY_CEO: 'Company CEO',
  COMPANY_ASSOCIATE: 'Company Associate',
  CHAIRMAN_FOUNDER: 'Chairman Founder',
  CAMPUS_ADMIN: 'Campus Admin',
  PRINCIPAL: 'Principal',
  TEACHER: 'Teacher',
  STUDENT: 'Student',
  PARENT: 'Parent'
};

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

function currentRoleCode() {
  return String(activeProfileContext?.roleCode || '').trim().toUpperCase();
}

function applyRoleGatedNav() {
  if (navCompanyConfigBtn) navCompanyConfigBtn.classList.toggle('hidden', !SOFTWARE_ADMIN_ROLES.has(currentRoleCode()));
  if (navInstitutionConfigBtn) navInstitutionConfigBtn.classList.toggle('hidden', !INSTITUTION_ADMIN_ROLES.has(currentRoleCode()));
}

function getInstitutionBrandingMap() {
  try {
    return JSON.parse(localStorage.getItem('gg_institution_branding') || '{}');
  } catch (_err) {
    return {};
  }
}

function applyBranding(activeProfile) {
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
    : (String(branded.logoUrl || '').trim() || defaultLogo);

  sidebarBrandName.textContent = brandName;
  sidebarBrandName.title = brandName;
  sidebarLogoImg.src = brandLogo;
  sidebarLogoImg.alt = `${brandName} logo`;
}

function goToLogin(reason) {
  const r = encodeURIComponent(reason || 'unauthorized');
  window.location.href = `./index.html?reason=${r}`;
}

function setMessage(msg, isError = false) {
  messageEl.textContent = msg;
  messageEl.style.color = isError ? '#b42318' : '#0f2f93';
}

function setBusy(isBusy, title = 'Please wait', text = 'Processing your request...') {
  waitTitle.textContent = title;
  waitText.textContent = text;
  waitOverlay.classList.toggle('hidden', !isBusy);
}

function api(path) {
  return `${apiRoot}${path}`;
}

function setTheme(nextTheme) {
  theme = nextTheme === 'dark' ? 'dark' : 'light';
  document.body.setAttribute('data-theme', theme);
  const nextLabel = theme === 'dark' ? 'Light' : 'Dark';
  const label = themeToggleBtn.querySelector('span');
  if (label) label.textContent = nextLabel;
  themeToggleBtn.title = `Switch to ${nextLabel.toLowerCase()} mode`;
  try {
    localStorage.setItem('gg_theme_mode', theme);
  } catch (_err) {
    // ignore localStorage errors
  }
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

async function sendJson(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return await res.json();
}

async function postJson(url, body) {
  return sendJson('POST', url, body);
}

async function getJson(url) {
  const res = await fetch(url);
  return await res.json();
}

function addBotMessage(kind, text) {
  const el = document.createElement('div');
  el.className = `bot-msg ${kind}`;
  el.textContent = text;
  botMessages.appendChild(el);
  botMessages.scrollTop = botMessages.scrollHeight;
}

function botFallback(message) {
  const q = String(message || '').toLowerCase();
  if (q.includes('attendance')) return 'Go to Students > Attendance to mark present/absent and publish the daily summary.';
  if (q.includes('fee')) return 'Open Fees to check pending dues, invoices, and receipts for each student.';
  if (q.includes('transport') || q.includes('bus')) return 'Open Transport for route mapping, stop assignments, and live route alerts.';
  if (q.includes('exam') || q.includes('marks')) return 'Open Academics for exam setup, marks entry, and report generation.';
  return 'I can help with attendance, fees, transport, and academics. Ask a specific task and I will guide step-by-step.';
}

function maybeShowBotNudge() {
  botNudge.classList.remove('hidden');
  botLauncher.classList.add('bot-pulse');
}

function hideBotNudge() {
  botNudge.classList.add('hidden');
  botLauncher.classList.remove('bot-pulse');
}

async function askBot(question) {
  const token = String(sessionToken || '').trim();
  if (!token) return botFallback(question);
  try {
    const out = await postJson(api('/assistant/chat'), { token, message: question });
    if (out && out.ok && out.reply) return String(out.reply);
  } catch (_err) {
    // fallback
  }
  return botFallback(question);
}

function renderContext(activeProfile, profiles) {
  const campusLabel = activeProfile?.campusName || activeProfile?.campusId || '-';
  const tenantLabel = activeProfile?.tenantName || activeProfile?.tenantId || '-';
  const roleDisplay = roleLabel(activeProfile);

  activeContextCard.innerHTML = `
    <strong>${activeProfile?.name || '-'} (${roleDisplay})</strong>
    <div class="context-meta">Institution: ${tenantLabel}</div>
    <div class="context-meta">Campus: ${campusLabel}</div>
  `;
  currentContextChip.textContent = `${roleDisplay} • ${campusLabel}`;

  activeProfileContext = activeProfile || null;
  applyBranding(activeProfile);
  applyRoleGatedNav();

  const canSwitch = Array.isArray(profiles) && profiles.length > 1;
  profileSelect.classList.toggle('hidden', !canSwitch);
  suppressSelectChange = true;
  profileSelect.innerHTML = '';

  if (!canSwitch) {
    setMessage('Single profile linked. No switching required.');
    suppressSelectChange = false;
    return;
  }

  profiles.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.profileId;
    const campus = p.campusName || p.campusId || '-';
    opt.textContent = `${roleLabel(p)} • ${campus} • ${p.name}`;
    if (p.profileId === activeProfile.profileId) opt.selected = true;
    profileSelect.appendChild(opt);
  });

  suppressSelectChange = false;
}

async function loadContext() {
  const authRaw = localStorage.getItem('gg_auth');
  if (!authRaw) {
    goToLogin('unauthorized');
    return;
  }

  const auth = JSON.parse(authRaw);
  sessionToken = String(auth.token || '').trim();
  if (!sessionToken) {
    goToLogin('unauthorized');
    return;
  }

  const out = await getJson(api('/auth/me/context?token=' + encodeURIComponent(sessionToken)));
  if (!out.ok) {
    if (String(out.error || '').toLowerCase().includes('expired')) {
      localStorage.removeItem('gg_auth');
      goToLogin('session-expired');
      return;
    }
    setMessage(out.error || 'Unable to load context', true);
    return;
  }

  localStorage.setItem('gg_auth', JSON.stringify({
    ...auth,
    profiles: out.profiles || [],
    activeProfile: out.activeProfile || null
  }));

  renderContext(out.activeProfile, out.profiles || []);
}

function setNavPinned(next) {
  navPinned = Boolean(next);
  navToggleBtn.setAttribute('aria-pressed', navPinned ? 'true' : 'false');
  navToggleBtn.title = navPinned ? 'Unpin sidebar' : 'Pin sidebar';
  if (window.innerWidth > 760) setNavOpen(navPinned);
  try {
    localStorage.setItem('gg_nav_pinned', navPinned ? '1' : '0');
  } catch (_err) {
    // ignore
  }
}

function setNavOpen(next) {
  navOpen = Boolean(next);
  dashShell.classList.toggle('nav-open', navOpen);
  navBackdrop.classList.toggle('hidden', !(navOpen && window.innerWidth <= 760));
}

refreshContextBtn.addEventListener('click', async () => {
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

logoutBtn.addEventListener('click', () => {
  localStorage.removeItem('gg_auth');
  goToLogin('logged-out');
});

themeToggleBtn.addEventListener('click', () => {
  setTheme(theme === 'dark' ? 'light' : 'dark');
});

profileSelect.addEventListener('change', async () => {
  if (suppressSelectChange) return;
  const profileId = String(profileSelect.value || '').trim();
  if (!profileId) return;

  setBusy(true, 'Switching context', 'Updating role/kid profile...');
  try {
    const out = await postJson(api('/auth/profile/select'), { token: sessionToken, profileId });
    if (!out.ok) return setMessage(out.error || 'Switch failed', true);
    await loadContext();
    setMessage('Context switched successfully.');
  } catch (_err) {
    setMessage('Failed to switch context', true);
  } finally {
    setBusy(false);
  }
});

if (userAvatarBtn) {
  userAvatarBtn.addEventListener('click', () => {
    window.location.href = './personal_settings.html';
  });
}

navToggleBtn.addEventListener('click', () => {
  if (window.innerWidth <= 760) {
    setNavOpen(!navOpen);
    return;
  }
  setNavPinned(!navPinned);
});

mobileMenuBtn.addEventListener('click', () => setNavOpen(!navOpen));
navBackdrop.addEventListener('click', () => setNavOpen(false));

dashSidebar.addEventListener('mouseenter', () => {
  if (window.innerWidth > 760 && !navPinned) setNavOpen(true);
});

dashSidebar.addEventListener('mouseleave', () => {
  if (window.innerWidth > 760 && !navPinned) setNavOpen(false);
});

botLauncher.addEventListener('click', () => {
  hideBotNudge();
  const opening = botPanel.classList.contains('hidden');
  botPanel.classList.toggle('hidden', !opening);
  if (opening && botMessages.children.length === 0) {
    addBotMessage('bot', 'Hi, I am Guru Bot. Ask me anything about your school workflows.');
  }
  if (opening) botInput.focus();
});

botCloseBtn.addEventListener('click', () => {
  botPanel.classList.add('hidden');
});

if (botNudgeTryBtn) {
  botNudgeTryBtn.addEventListener('click', () => {
    hideBotNudge();
    botPanel.classList.remove('hidden');
    if (botMessages.children.length === 0) {
      addBotMessage('bot', 'Hi, I am Guru Bot. Ask me anything about your school workflows.');
    }
    botInput.focus();
  });
}

if (botNudgeCloseBtn) {
  botNudgeCloseBtn.addEventListener('click', hideBotNudge);
}

botForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const question = String(botInput.value || '').trim();
  if (!question) return;
  addBotMessage('user', question);
  botInput.value = '';
  addBotMessage('bot', 'Thinking...');
  const lastMsg = botMessages.lastElementChild;
  const reply = await askBot(question);
  if (lastMsg) lastMsg.textContent = reply;
});

window.addEventListener('resize', () => {
  if (window.innerWidth <= 760) setNavOpen(false);
  else if (navPinned) setNavOpen(true);
  else setNavOpen(false);
});

(async () => {
  setTheme(readThemePreference());
  try {
    setNavPinned(localStorage.getItem('gg_nav_pinned') === '1');
  } catch (_err) {
    setNavPinned(false);
  }

  if (window.innerWidth > 760 && !navPinned) setNavOpen(false);

  setBusy(true, 'Loading dashboard', 'Preparing your context...');
  try {
    await loadContext();
    setTimeout(maybeShowBotNudge, 700);
  } finally {
    setBusy(false);
  }
})();

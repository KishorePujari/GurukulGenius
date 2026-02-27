(function () {
  'use strict';

  const apiRoot = (window.GG_CONFIG && window.GG_CONFIG.API_V1_ROOT) || '/v1';

  const COMPANY_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const SOFTWARE_ADMIN_ROLES = new Set(['COMPANY_CEO', 'COMPANY_ASSOCIATE']);
  const INSTITUTION_ADMIN_ROLES = new Set(['CHAIRMAN_FOUNDER', 'SUPER_ADMIN', 'CAMPUS_ADMIN']);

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

  const el = {
    message: document.getElementById('message'),
    activeContextCard: document.getElementById('activeContextCard'),
    profileSelect: document.getElementById('profileSelect'),
    refreshContextBtn: document.getElementById('refreshContextBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    logoutBtn: document.getElementById('logoutBtn'),
    currentContextChip: document.getElementById('currentContextChip'),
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
    navInstitutionConfigBtn: document.getElementById('navInstitutionConfigBtn')
  };

  let state = {
    sessionToken: '',
    navPinned: false,
    suppressSelectChange: false,
    navOpen: false,
    theme: 'light',
    activeProfile: null,
    profiles: []
  };

  function api(path) {
    return `${apiRoot}${path}`;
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

  function currentRoleCode() {
    return String(state.activeProfile?.roleCode || '').trim().toUpperCase();
  }

  function setMessage(msg, isError) {
    if (!el.message) return;
    el.message.textContent = String(msg || '');
    el.message.style.color = isError ? '#b42318' : '#0f2f93';
  }

  function setBusy(isBusy, title, text) {
    if (!el.waitOverlay || !el.waitTitle || !el.waitText) return;
    el.waitTitle.textContent = title || 'Please wait';
    el.waitText.textContent = text || 'Processing your request...';
    el.waitOverlay.classList.toggle('hidden', !isBusy);
  }

  function goToLogin(reason) {
    const r = encodeURIComponent(reason || 'unauthorized');
    window.location.href = `./index.html?reason=${r}`;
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

  async function postJson(url, body) { return sendJson('POST', url, body); }
  async function putJson(url, body) { return sendJson('PUT', url, body); }
  async function patchJson(url, body) { return sendJson('PATCH', url, body); }

  async function getJson(url) {
    const res = await fetch(url);
    return await res.json();
  }

  function getInstitutionBrandingMap() {
    try {
      return JSON.parse(localStorage.getItem('gg_institution_branding') || '{}');
    } catch (_err) {
      return {};
    }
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
      : (String(branded.logoUrl || '').trim() || defaultLogo);

    el.sidebarBrandName.textContent = brandName;
    el.sidebarBrandName.title = brandName;
    el.sidebarLogoImg.src = brandLogo;
    el.sidebarLogoImg.alt = `${brandName} logo`;
  }

  function applyRoleGatedNav() {
    if (el.navCompanyConfigBtn) el.navCompanyConfigBtn.classList.toggle('hidden', !SOFTWARE_ADMIN_ROLES.has(currentRoleCode()));
    if (el.navInstitutionConfigBtn) el.navInstitutionConfigBtn.classList.toggle('hidden', !INSTITUTION_ADMIN_ROLES.has(currentRoleCode()));
  }

  function renderContext(activeProfile, profiles) {
    state.activeProfile = activeProfile || null;
    state.profiles = Array.isArray(profiles) ? profiles : [];

    const campusLabel = activeProfile?.campusName || activeProfile?.campusId || '-';
    const tenantLabel = activeProfile?.tenantName || activeProfile?.tenantId || '-';
    const roleDisplay = roleLabel(activeProfile);

    if (el.activeContextCard) {
      el.activeContextCard.innerHTML = `
        <strong>${activeProfile?.name || '-'} (${roleDisplay})</strong>
        <div class="context-meta">Institution: ${tenantLabel}</div>
        <div class="context-meta">Campus: ${campusLabel}</div>
      `;
    }

    if (el.currentContextChip) {
      el.currentContextChip.textContent = `${roleDisplay} • ${campusLabel}`;
    }

    applyBranding(activeProfile);
    applyRoleGatedNav();

    if (!el.profileSelect) return;
    const canSwitch = Array.isArray(profiles) && profiles.length > 1;
    el.profileSelect.classList.toggle('hidden', !canSwitch);
    state.suppressSelectChange = true;
    el.profileSelect.innerHTML = '';

    if (!canSwitch) {
      setMessage('Single profile linked. No switching required.');
      state.suppressSelectChange = false;
      return;
    }

    profiles.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.profileId;
      const campus = p.campusName || p.campusId || '-';
      opt.textContent = `${roleLabel(p)} • ${campus} • ${p.name}`;
      if (p.profileId === activeProfile.profileId) opt.selected = true;
      el.profileSelect.appendChild(opt);
    });

    state.suppressSelectChange = false;
  }

  async function loadContext() {
    const authRaw = localStorage.getItem('gg_auth');
    if (!authRaw) {
      goToLogin('unauthorized');
      return;
    }

    const auth = JSON.parse(authRaw);
    state.sessionToken = String(auth.token || '').trim();
    if (!state.sessionToken) {
      goToLogin('unauthorized');
      return;
    }

    const out = await getJson(api('/auth/me/context?token=' + encodeURIComponent(state.sessionToken)));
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
    state.navPinned = Boolean(next);
    if (el.navToggleBtn) {
      el.navToggleBtn.setAttribute('aria-pressed', state.navPinned ? 'true' : 'false');
      el.navToggleBtn.title = state.navPinned ? 'Unpin sidebar' : 'Pin sidebar';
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
    if (el.navBackdrop) el.navBackdrop.classList.toggle('hidden', !showBackdrop);
  }

  function bindBaseEvents() {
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
      el.logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('gg_auth');
        goToLogin('logged-out');
      });
    }

    if (el.themeToggleBtn) {
      el.themeToggleBtn.addEventListener('click', () => {
        setTheme(state.theme === 'dark' ? 'light' : 'dark');
      });
    }

    if (el.userAvatarBtn) {
      el.userAvatarBtn.addEventListener('click', () => {
        window.location.href = './personal_settings.html';
      });
    }

    if (el.profileSelect) {
      el.profileSelect.addEventListener('change', async () => {
        if (state.suppressSelectChange) return;
        const profileId = String(el.profileSelect.value || '').trim();
        if (!profileId) return;

        setBusy(true, 'Switching context', 'Updating role/kid profile...');
        try {
          const out = await postJson(api('/auth/profile/select'), { token: state.sessionToken, profileId });
          if (!out.ok) return setMessage(out.error || 'Switch failed', true);
          await loadContext();
          setMessage('Context switched successfully.');
          window.location.reload();
        } catch (_err) {
          setMessage('Failed to switch context', true);
        } finally {
          setBusy(false);
        }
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
    if (el.navBackdrop) el.navBackdrop.addEventListener('click', () => setNavOpen(false));

    if (el.dashSidebar) {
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
  }

  async function boot() {
    setTheme(readThemePreference());
    try {
      setNavPinned(localStorage.getItem('gg_nav_pinned') === '1');
    } catch (_err) {
      setNavPinned(false);
    }

    if (window.innerWidth > 760 && !state.navPinned) setNavOpen(false);

    bindBaseEvents();

    setBusy(true, 'Loading', 'Preparing your context...');
    try {
      await loadContext();
    } finally {
      setBusy(false);
    }
  }

  window.GGShell = {
    api,
    postJson,
    putJson,
    patchJson,
    getJson,
    getSessionToken: () => state.sessionToken,
    getActiveProfile: () => state.activeProfile,
    getRoleCode: currentRoleCode,
    loadContext,
    setMessage,
    setBusy,
    boot,
    toRoleDisplayName,
    roleLabel,
    policyModes: POLICY_MODES
  };
})();

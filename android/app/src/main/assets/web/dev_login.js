(function () {
  'use strict';

  var data = window.GG_DEV_TEST_USERS || null;
  var apiRoot = (window.GG_CONFIG && window.GG_CONFIG.API_V1_ROOT) || 'http://localhost:3000/v1';

  var aliasInput = document.getElementById('aliasInput');
  var scenarioSelect = document.getElementById('scenarioSelect');
  var applyScenarioBtn = document.getElementById('applyScenarioBtn');
  var reseedBtn = document.getElementById('reseedBtn');
  var dataVersionPill = document.getElementById('dataVersionPill');
  var roleSelect = document.getElementById('roleSelect');
  var mobileInput = document.getElementById('mobileInput');
  var passwordInput = document.getElementById('passwordInput');
  var fillBtn = document.getElementById('fillBtn');
  var copyBtn = document.getElementById('copyBtn');
  var loginBtn = document.getElementById('loginBtn');
  var openMainBtn = document.getElementById('openMainBtn');
  var usersBody = document.getElementById('usersBody');
  var message = document.getElementById('message');
  var institutionPill = document.getElementById('institutionPill');

  function setMessage(text, isError) {
    message.textContent = text || '';
    message.className = 'msg ' + (isError ? 'err' : 'ok');
  }

  function sanitize(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeAlias(value) {
    return String(value || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function isLocalDev() {
    var host = (window.location && window.location.hostname) || '';
    return window.location.protocol === 'file:' || host === 'localhost' || host === '127.0.0.1';
  }

  function findUserByAlias(alias) {
    var key = normalizeAlias(alias);
    if (!key || !data || !Array.isArray(data.users)) return null;
    return data.users.find(function (u) {
      var a = normalizeAlias(u.alias);
      var roleCode = normalizeAlias(u.roleCode);
      return a === key || roleCode === key;
    }) || null;
  }

  function findScenarioByCode(code) {
    if (!data || !Array.isArray(data.scenarios)) return null;
    var key = String(code || '').trim().toUpperCase();
    if (!key) return null;
    return data.scenarios.find(function (x) {
      return String(x.code || '').trim().toUpperCase() === key;
    }) || null;
  }

  function fillFromUser(user) {
    if (!user) return;
    aliasInput.value = user.alias || '';
    roleSelect.value = user.roleCode || '';
    mobileInput.value = user.mobile || '';
    passwordInput.value = user.password || '';
    setMessage('Credentials filled for ' + (user.roleCode || 'role') + '.', false);
  }

  function fillFromScenario(code) {
    var scenario = findScenarioByCode(code);
    if (!scenario || !Array.isArray(scenario.aliases) || !scenario.aliases.length) {
      setMessage('Scenario not configured.', true);
      return;
    }
    var user = findUserByAlias(scenario.aliases[0]);
    if (!user) {
      setMessage('Scenario user is missing in test data.', true);
      return;
    }
    fillFromUser(user);
    setMessage('Scenario loaded: ' + (scenario.title || scenario.code) + '.', false);
  }

  function persistAuth(payload) {
    var auth = {
      token: payload.token,
      refreshToken: payload.refreshToken,
      profiles: payload.profiles || [],
      activeProfile: payload.activeProfile || null,
      loggedInAt: new Date().toISOString()
    };
    localStorage.setItem('gg_auth', JSON.stringify(auth));
    try {
      if (window.GGNative && typeof window.GGNative.setSessionToken === 'function') {
        window.GGNative.setSessionToken(String(payload.token || ''));
      }
    } catch (_err) {
      // Ignore native bridge sync failures on plain web.
    }
  }

  async function loginNow() {
    var mobile = String(mobileInput.value || '').trim();
    var password = String(passwordInput.value || '');
    if (!mobile || !password) return setMessage('Please fill mobile and password first.', true);
    setMessage('Signing in...', false);

    try {
      var res = await fetch(apiRoot + '/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: mobile, password: password })
      });
      var out = await res.json();
      if (!out || !out.ok) {
        return setMessage((out && out.error) || 'Login failed', true);
      }
      persistAuth(out);
      setMessage('Login successful. Redirecting...', false);
      window.setTimeout(function () {
        window.location.href = './dashboard.html';
      }, 220);
    } catch (_err) {
      setMessage('Unable to reach API. Check if backend is running.', true);
    }
  }

  async function copyCredentials() {
    var mobile = String(mobileInput.value || '').trim();
    var password = String(passwordInput.value || '');
    if (!mobile || !password) return setMessage('Nothing to copy yet.', true);
    var role = roleSelect.value || '';
    var text = 'role=' + role + ' mobile=' + mobile + ' password=' + password;
    try {
      await navigator.clipboard.writeText(text);
      setMessage('Copied credentials to clipboard.', false);
    } catch (_err) {
      setMessage('Clipboard copy failed. Copy manually from table below.', true);
    }
  }

  function render() {
    if (!isLocalDev()) {
      setMessage('This helper is restricted to localhost/file for development.', true);
      fillBtn.disabled = true;
      copyBtn.disabled = true;
      loginBtn.disabled = true;
      return;
    }

    if (!data || !Array.isArray(data.users) || !data.users.length) {
      setMessage('No dev test users found. Run: cd api && npm run seed:dev:reset', true);
      return;
    }

    var institutionText = (data.institution && data.institution.name) || '-';
    if (data.institution && data.institution.code) institutionText += ' (' + data.institution.code + ')';
    institutionPill.textContent = institutionText;
    dataVersionPill.textContent = String((data.generatedAt || '-')).replace('T', ' ').replace('Z', ' UTC');

    scenarioSelect.innerHTML =
      '<option value=\"\">Select scenario</option>' +
      (Array.isArray(data.scenarios)
        ? data.scenarios
            .map(function (s) {
              return (
                '<option value=\"' +
                sanitize(s.code) +
                '\">' +
                sanitize((s.title || s.code) + (s.description ? ' \u2022 ' + s.description : '')) +
                '</option>'
              );
            })
            .join('')
        : '');

    roleSelect.innerHTML =
      '<option value="">Select role</option>' +
      data.users
        .map(function (u) {
          return '<option value="' + sanitize(u.roleCode) + '">' + sanitize(u.roleCode) + '</option>';
        })
        .join('');

    usersBody.innerHTML = data.users
      .map(function (u) {
        return (
          '<tr>' +
          '<td><code>' + sanitize(u.alias) + '</code></td>' +
          '<td>' + sanitize(u.roleCode) + '</td>' +
          '<td>' + sanitize(u.displayName) + '</td>' +
          '<td><code>' + sanitize(u.mobile) + '</code></td>' +
          '<td><code>' + sanitize(u.password) + '</code></td>' +
          '<td>' + sanitize((Array.isArray(u.scenarios) ? u.scenarios.join(', ') : '-')) + '</td>' +
          '</tr>'
        );
      })
      .join('');

    var defaultUser = data.users[0];
    fillFromUser(defaultUser);
  }

  fillBtn.addEventListener('click', function () {
    var alias = aliasInput.value || roleSelect.value || '';
    var user = findUserByAlias(alias);
    if (!user) return setMessage('Alias/role not found. Try teacher, parent, company_ceo etc.', true);
    fillFromUser(user);
  });

  roleSelect.addEventListener('change', function () {
    if (!roleSelect.value) return;
    var user = findUserByAlias(roleSelect.value);
    if (user) fillFromUser(user);
  });
  scenarioSelect.addEventListener('change', function () {
    if (!scenarioSelect.value) return;
    fillFromScenario(scenarioSelect.value);
  });
  applyScenarioBtn.addEventListener('click', function () {
    if (!scenarioSelect.value) return setMessage('Please select a scenario first.', true);
    fillFromScenario(scenarioSelect.value);
  });
  reseedBtn.addEventListener('click', function () {
    setMessage('Run in terminal: cd /Users/kp020987/Documents/Gurukul\\ Genius/api && npm run seed:dev:reset', false);
  });

  copyBtn.addEventListener('click', copyCredentials);
  loginBtn.addEventListener('click', loginNow);
  openMainBtn.addEventListener('click', function () {
    window.location.href = './index.html';
  });

  render();
})();

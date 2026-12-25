const loginForm = document.getElementById('loginForm');
const messageEl = document.getElementById('message');
const modeSwitch = document.getElementById('modeSwitch');
const modeToggle = document.getElementById('modeToggle');
const modePasswordText = document.getElementById('modePasswordText');
const modeOtpText = document.getElementById('modeOtpText');
const passwordField = document.getElementById('passwordField');
const otpField = document.getElementById('otpField');
const otpInput = document.getElementById('otp');
const otpStepHint = document.getElementById('otpStepHint');
const sendOtpBtn = document.getElementById('sendOtpBtn');
const loginSubmitBtn = document.getElementById('loginSubmitBtn');
const forgotPasswordLink = document.getElementById('forgotPasswordLink');
// DEV_ONLY
const demoModeLink = document.getElementById('demoModeLink');
// END_DEV_ONLY
const waitOverlay = document.getElementById('waitOverlay');
const waitTitle = document.getElementById('waitTitle');
const waitText = document.getElementById('waitText');
const apiRoot = (window.GG_CONFIG && window.GG_CONFIG.API_V1_ROOT) || '/v1';

let authMode = 'password';
let otpSwitchEnabled = true;
let otpDisabledReason = 'OTP via SMS is disabled by your institution';
let otpRequested = false;
let otpCooldownEndsAt = 0;
let otpCooldownTimer = null;

function setMessage(msg, isError = false) {
  messageEl.textContent = msg;
  messageEl.style.color = isError ? 'var(--message-error,#b42318)' : 'var(--message-info,#0f2f93)';
}

function friendlyAuthError(raw, fallback) {
  const text = String(raw || '').toLowerCase();
  if (!text) return fallback;
  if (text.includes('password')) return 'Password must be at least 6 characters.';
  if (text.includes('mobile')) return 'Enter a valid mobile number.';
  if (text.includes('otp')) return 'Enter a valid OTP.';
  if (text.includes('token')) return 'Session is invalid. Please login again.';
  return fallback;
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return { status: res.status, data: await res.json() };
}

function api(path) {
  return `${apiRoot}${path}`;
}

function setBusy(isBusy, title = 'Please wait', text = 'Processing your request...') {
  if (!waitOverlay) return;
  waitTitle.textContent = title;
  waitText.textContent = text;
  waitOverlay.classList.toggle('hidden', !isBusy);
}

function normalizeMobile(raw) {
  return String(raw || '').replace(/[^\d]/g, '').trim();
}

function setOtpSwitchVisibility(isVisible) {
  if (!modeSwitch) return;
  modeSwitch.classList.toggle('hidden', !isVisible);
}

function applyOtpSwitchState() {
  if (!modeSwitch || !modeToggle || !modeOtpText) return;
  const disabled = !otpSwitchEnabled;
  modeSwitch.classList.toggle('is-disabled', disabled);
  modeToggle.setAttribute('aria-disabled', disabled ? 'true' : 'false');
  modeToggle.setAttribute('title', disabled ? (otpDisabledReason || 'OTP Option is not enabled by your institution') : 'Toggle login mode');
  modeOtpText.setAttribute('title', disabled ? (otpDisabledReason || 'OTP Option is not enabled by your institution') : 'Use OTP login');
}

function remainingOtpCooldownSeconds() {
  if (!otpCooldownEndsAt) return 0;
  return Math.max(0, Math.ceil((otpCooldownEndsAt - Date.now()) / 1000));
}

function stopOtpCooldownTimer() {
  if (otpCooldownTimer) {
    clearInterval(otpCooldownTimer);
    otpCooldownTimer = null;
  }
}

function syncOtpFlowUi() {
  const cooldown = remainingOtpCooldownSeconds();
  if (authMode !== 'otp') return;

  if (otpInput) otpInput.disabled = !otpRequested;

  if (sendOtpBtn) {
    if (cooldown > 0) {
      sendOtpBtn.disabled = true;
      sendOtpBtn.textContent = `Resend in ${cooldown}s`;
    } else {
      sendOtpBtn.disabled = false;
      sendOtpBtn.textContent = otpRequested ? 'Resend OTP' : 'Send OTP';
    }
  }

  if (loginSubmitBtn) {
    loginSubmitBtn.disabled = !otpRequested;
  }

  if (otpStepHint) {
    if (!otpRequested) otpStepHint.textContent = 'Step 1: Click Send OTP';
    else if (cooldown > 0) otpStepHint.textContent = `Step 2: Enter OTP and verify (Resend in ${cooldown}s)`;
    else otpStepHint.textContent = 'Step 2: Enter OTP and verify';
  }
}

function startOtpCooldown(seconds = 30) {
  otpCooldownEndsAt = Date.now() + seconds * 1000;
  stopOtpCooldownTimer();
  syncOtpFlowUi();
  otpCooldownTimer = setInterval(() => {
    const remaining = remainingOtpCooldownSeconds();
    syncOtpFlowUi();
    if (remaining <= 0) stopOtpCooldownTimer();
  }, 250);
}

function resetOtpFlow() {
  otpRequested = false;
  otpCooldownEndsAt = 0;
  stopOtpCooldownTimer();
  if (otpInput) otpInput.value = '';
  syncOtpFlowUi();
}

function setAuthMode(mode) {
  if (mode === 'otp' && !otpSwitchEnabled) {
    setMessage(otpDisabledReason || 'OTP Option is not enabled by your institution', true);
    mode = 'password';
  }
  authMode = mode === 'otp' ? 'otp' : 'password';
  modeSwitch.classList.toggle('is-otp', authMode === 'otp');
  modeToggle.setAttribute('aria-checked', authMode === 'otp' ? 'true' : 'false');
  modeToggle.setAttribute('aria-label', authMode === 'otp' ? 'Use Password login' : 'Use OTP login');
  modePasswordText.classList.toggle('active', authMode === 'password');
  modeOtpText.classList.toggle('active', authMode === 'otp');
  passwordField.classList.toggle('hidden', authMode !== 'password');
  otpField.classList.toggle('hidden', authMode !== 'otp');
  if (loginSubmitBtn) {
    loginSubmitBtn.textContent = authMode === 'otp' ? 'Verify OTP and Login' : 'Login';
    loginSubmitBtn.disabled = false;
  }
  syncOtpFlowUi();
}

async function persistAuth(payload) {
  const auth = {
    token: payload.token,
    expiresAt: payload.expiresAt,
    refreshToken: payload.refreshToken,
    profiles: payload.profiles || [],
    activeProfile: payload.activeProfile || null,
    isDemo: Boolean(payload.isDemo),
    demoRoleCode: String(payload.demoRoleCode || ''),
    demoRoleName: String(payload.demoRoleName || ''),
    demoInstitutionCode: String(payload.demoInstitutionCode || ''),
    requiresPasswordChange: Boolean(payload.requiresPasswordChange),
    loggedInAt: new Date().toISOString()
  };
  if (window.GGSession) return window.GGSession.start(auth);
  localStorage.setItem('gg_auth', JSON.stringify(auth));
}

function goToDashboard() {
  window.location.href = './dashboard.html';
}

function goToFirstLoginPasswordChange() {
  window.location.href = './first_login_password_change.html';
}

function applyLoginNoticeFromQuery() {
  try {
    const params = new URLSearchParams(window.location.search || '');
    const reason = String(params.get('reason') || '').trim();
    if (!reason) return;
    const noticeMap = {
      'offline-expired': 'Offline access has ended. Connect and sign in with the same account to recover pending private drafts.',
      'session-expired': 'Your session expired. Sign in with the same account to resume pending drafts.',
      unauthorized: 'Please login to continue.',
      'logged-out': 'You have been logged out.'
    };
    const msg = noticeMap[reason] || 'Please login to continue.';
    setMessage(msg, false);
  } catch (_err) {
    // Ignore query parse errors
  }
}

async function postOrGetJson(url, method = 'GET', body) {
  const opts = method === 'GET'
    ? { method: 'GET' }
    : {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    };
  const res = await fetch(url, opts);
  return { status: res.status, data: await res.json() };
}

async function refreshOtpAvailability(options = { silent: false }) {
  if (window.GGSession && !navigator.onLine) {
    otpDisabledReason='Connect to the school server to use OTP.';
    return false;
  }
  const mobileRaw = document.getElementById('mobile').value;
  const mobile = normalizeMobile(mobileRaw);
  if (!mobile || mobile.length < 10) {
    otpSwitchEnabled = false;
    otpDisabledReason = 'Enter registered mobile number to use OTP.';
    setOtpSwitchVisibility(true);
    applyOtpSwitchState();
    setAuthMode('password');
    resetOtpFlow();
    return false;
  }

  try {
    const out = await postOrGetJson(`${api('/auth/login/options')}?mobile=${encodeURIComponent(mobile)}`, 'GET');
    if (!out.data.ok) {
      otpSwitchEnabled = false;
      otpDisabledReason = friendlyAuthError(out.data.error, 'OTP Option is not enabled by your institution');
      setOtpSwitchVisibility(true);
      applyOtpSwitchState();
      setAuthMode('password');
      resetOtpFlow();
      return false;
    }
    otpSwitchEnabled = Boolean(out.data.otpEnabled);
    otpDisabledReason = String(out.data.reason || 'OTP Option is not enabled by your institution');
    setOtpSwitchVisibility(true);
    applyOtpSwitchState();
    if (!otpSwitchEnabled) {
      setAuthMode('password');
      resetOtpFlow();
      return false;
    }
    return true;
  } catch (_err) {
    otpSwitchEnabled = false;
    otpDisabledReason = 'Unable to verify OTP availability right now.';
    setOtpSwitchVisibility(true);
    applyOtpSwitchState();
    setAuthMode('password');
    setOtpAvailabilityMessage(otpDisabledReason, true);
    resetOtpFlow();
    return false;
  }
}

async function handlePasswordLogin() {
  const mobile = normalizeMobile(document.getElementById('mobile').value);
  const password = document.getElementById('password').value;
  setBusy(true, 'Signing in', 'Validating credentials...');
  try {
    const out = await postJson(api('/auth/login'), { mobile, password });
    if (!out.data.ok) {
      const fallback = out.status === 401 ? 'Invalid mobile or password.' : 'Login failed.';
      return setMessage(friendlyAuthError(out.data.error, fallback), true);
    }
    await persistAuth(out.data);
    if (Boolean(out.data.requiresPasswordChange)) {
      setMessage('Password update required. Redirecting...');
      setTimeout(goToFirstLoginPasswordChange, 250);
      return;
    }
    setMessage('Login successful. Redirecting...');
    setTimeout(goToDashboard, 250);
  } catch (_err) {
    setMessage(window.GGSession && _err instanceof TypeError
      ? 'School server unavailable. Reconnect to sign in or resume your saved session if available.'
      : 'Login request failed', true);
  } finally {
    setBusy(false);
  }
}

async function handleOtpLogin() {
  const canUseOtp = await refreshOtpAvailability({ silent: true });
  if (!canUseOtp) {
    return setMessage(otpDisabledReason || 'Not enabled by your institution.', true);
  }
  const mobile = normalizeMobile(document.getElementById('mobile').value);
  const otp = otpInput.value.trim();
  if (!otp) return setMessage('Enter OTP or click Send OTP', true);

  setBusy(true, 'Verifying OTP', 'Checking OTP and creating session...');
  try {
    const out = await postJson(api('/auth/otp/verify'), { mobile, otp });
    if (!out.data.ok) {
      const fallback = out.status === 401 ? 'Invalid or expired OTP.' : 'OTP verification failed.';
      return setMessage(friendlyAuthError(out.data.error, fallback), true);
    }
    await persistAuth(out.data);
    if (Boolean(out.data.requiresPasswordChange)) {
      setMessage('Password update required. Redirecting...');
      setTimeout(goToFirstLoginPasswordChange, 250);
      return;
    }
    setMessage('OTP verified. Redirecting...');
    setTimeout(goToDashboard, 250);
  } catch (_err) {
    setMessage('OTP verification failed', true);
  } finally {
    setBusy(false);
  }
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if(window.GGSession && !navigator.onLine)return explainOfflineLogin();
  setMessage(authMode === 'password' ? 'Signing in...' : 'Verifying OTP...');
  if (authMode === 'password') return handlePasswordLogin();
  return handleOtpLogin();
});

sendOtpBtn.addEventListener('click', async () => {
  if(window.GGSession && !navigator.onLine)return explainOfflineLogin();
  if (remainingOtpCooldownSeconds() > 0) return;
  const canUseOtp = await refreshOtpAvailability({ silent: false });
  if (!canUseOtp) {
    return setMessage(otpDisabledReason || 'Not enabled by your institution.', true);
  }
  const mobile = normalizeMobile(document.getElementById('mobile').value);
  setBusy(true, 'Sending OTP', 'Requesting one-time password...');
  try {
    const out = await postJson(api('/auth/otp/request'), { mobile });
    if (!out.data.ok) {
      return setMessage(friendlyAuthError(out.data.error, 'Unable to send OTP.'), true);
    }
    otpRequested = true;
    if (otpInput) otpInput.disabled = false;
    startOtpCooldown(30);
    setMessage(out.data.hint || 'OTP sent.');
  } catch (_err) {
    setMessage('Failed to request OTP', true);
  } finally {
    syncOtpFlowUi();
    setBusy(false);
  }
});

document.getElementById('mobile').addEventListener('input', () => {
  resetOtpFlow();
});

document.getElementById('mobile').addEventListener('blur', () => {
  refreshOtpAvailability({ silent: false });
});

modeToggle.addEventListener('click', async () => {
  if (authMode === 'password') {
    const canUseOtp = await refreshOtpAvailability({ silent: false });
    if (!canUseOtp) {
      setMessage(otpDisabledReason || 'OTP Option is not enabled by your institution', true);
      return;
    }
  }
  setAuthMode(authMode === 'password' ? 'otp' : 'password');
});
modePasswordText.addEventListener('click', () => setAuthMode('password'));
modeOtpText.addEventListener('click', async () => {
  const canUseOtp = await refreshOtpAvailability({ silent: false });
  if (!canUseOtp) {
    setMessage(otpDisabledReason || 'OTP Option is not enabled by your institution', true);
    return;
  }
  setAuthMode('otp');
});

// DEV_ONLY
fetch(api('/auth/demo/roles'),{cache:'no-store'}).then(response=>response.ok?response.json():null)
  .then(result=>{ if(result?.ok && result.roles?.length) demoModeLink.style.removeProperty('display'); })
  .catch(()=>{ /* Demo is optional. */ });
demoModeLink.addEventListener('click', () => {
  window.location.href = './demo_login.html';
});
// END_DEV_ONLY

setAuthMode('password');
applyOtpSwitchState();
resetOtpFlow();
refreshOtpAvailability({ silent: true });
applyLoginNoticeFromQuery();

const resumeSession=document.getElementById('resumeSessionBtn');
function explainOfflineLogin(){
  setMessage(resumeSession && !resumeSession.hidden
    ? 'Offline. Resume your saved session to use downloaded work. Connect to sign in with another account.'
    : 'Connect to the school server to sign in. A new session cannot start offline.',true);
}
if (resumeSession && window.GGSync?.mobile) {
  const hint=document.getElementById('resumeHint');
  async function resume(){
    if(!window.GGSession){
      if(!navigator.onLine)return setMessage('Reconnect to verify your session. Saved work stays on this device.',true);
      if(window.GGSync.identity())goToDashboard();
      return;
    }
    try{
      const saved=await window.GGSession.read();
      if(!saved?.token || saved.isDemo || saved.requiresPasswordChange || !window.GGSync.identity()){
        resumeSession.hidden=hint.hidden=true;
        return setMessage('Connect and sign in again to verify your account.',true);
      }
      // Dashboard checks the server and falls back to scoped, unexpired copies.
      location.replace('./dashboard.html');
    }catch{
      setMessage('Unlock your device and try resuming again.',true);
    }
  }
  try {
    resumeSession.hidden=!window.GGSync.identity();
    hint.hidden=resumeSession.hidden;
    resumeSession.addEventListener('click',resume);
  } catch (_) { resumeSession.hidden=true; }
  if(window.GGSession){
    if(location.search==='?reason=offline-expired'){
      resumeSession.hidden=hint.hidden=true;
      void window.GGSession.read().then(saved=>{
        if(saved?.token)resumeSession.hidden=hint.hidden=false;
      }).catch(()=>{});
    }else if(!resumeSession.hidden && !location.search)void resume();
    else if(!navigator.onLine && !location.search)explainOfflineLogin();
    window.addEventListener('offline',explainOfflineLogin);
    window.addEventListener('online',()=>setMessage('Network available. Try again.'));
  }
}

const form = document.getElementById('forgotPasswordForm');
const msgEl = document.getElementById('forgotMessage');
const verifyBtn = document.getElementById('fpVerifyBtn');
const requestApprovalBtn = document.getElementById('fpRequestApprovalBtn');
const submitBtn = document.getElementById('fpSubmitBtn');

const recoveryPanel = document.getElementById('recoveryPanel');
const passwordPanel = document.getElementById('fpPasswordPanel');
const confirmPanel = document.getElementById('fpConfirmPanel');

const mobileInput = document.getElementById('fpMobile');
const identityTypeInput = document.getElementById('fpIdentityType');
const identityValueInput = document.getElementById('fpIdentityValue');
const dobInput = document.getElementById('fpDateOfBirth');
const reasonInput = document.getElementById('fpRecoveryReason');
const newPasswordInput = document.getElementById('fpNewPassword');
const confirmPasswordInput = document.getElementById('fpConfirmPassword');

const waitOverlay = document.getElementById('waitOverlay');
const waitTitle = document.getElementById('waitTitle');
const waitText = document.getElementById('waitText');
const apiRoot = (window.GG_CONFIG && window.GG_CONFIG.API_V1_ROOT) || '/v1';

let availability = { otpEnabled: false, reason: '', known: false };
let issuedResetToken = '';
let verifiedIdentity = false;

function api(path) {
  return `${apiRoot}${path}`;
}

function normalizeMobile(raw) {
  return String(raw || '').replace(/[^\d]/g, '').trim();
}

function setBusy(isBusy, title = 'Please wait', text = 'Processing your request...') {
  if (!waitOverlay) return;
  waitTitle.textContent = title;
  waitText.textContent = text;
  waitOverlay.classList.toggle('hidden', !isBusy);
}

function setMessage(msg, isError = false) {
  if (!msgEl) return;
  msgEl.textContent = msg;
  msgEl.style.color = isError ? 'var(--message-error,#b42318)' : 'var(--message-info,#0f2f93)';
}

function setStepUI(isVerified) {
  verifiedIdentity = Boolean(isVerified);
  passwordPanel?.classList.toggle('hidden', !verifiedIdentity);
  confirmPanel?.classList.toggle('hidden', !verifiedIdentity);
  submitBtn?.classList.toggle('hidden', !verifiedIdentity);
  if (!verifiedIdentity) {
    if (newPasswordInput) newPasswordInput.value = '';
    if (confirmPasswordInput) confirmPasswordInput.value = '';
    issuedResetToken = '';
  }
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  return { status: res.status, data: await res.json() };
}

async function getJson(url) {
  const res = await fetch(url);
  return { status: res.status, data: await res.json() };
}

async function checkOtpAvailability() {
  const mobile = normalizeMobile(mobileInput?.value);
  if (!mobile || mobile.length < 10) {
    return { otpEnabled: false, reason: 'Enter valid mobile first', known: false };
  }
  try {
    const out = await getJson(`${api('/auth/login/options')}?mobile=${encodeURIComponent(mobile)}`);
    if (!out.data?.ok) return { otpEnabled: false, reason: out.data?.error || 'Unable to verify OTP mode', known: true };
    return { otpEnabled: Boolean(out.data.otpEnabled), reason: String(out.data.reason || ''), known: true };
  } catch (_err) {
    return { otpEnabled: false, reason: 'Unable to verify OTP mode', known: true };
  }
}

function syncRecoveryUI() {
  const useRecovery = Boolean(availability.known && !availability.otpEnabled);
  recoveryPanel?.classList.toggle('hidden', !useRecovery);
  requestApprovalBtn?.classList.toggle('hidden', !useRecovery);
}

mobileInput?.addEventListener('blur', async () => {
  setStepUI(false);
  availability = await checkOtpAvailability();
  syncRecoveryUI();
});

verifyBtn?.addEventListener('click', async () => {
  const mobile = normalizeMobile(mobileInput?.value);
  if (!mobile || mobile.length < 10) return setMessage('Enter valid mobile number.', true);

  availability = await checkOtpAvailability();
  syncRecoveryUI();
  const useRecovery = !availability.otpEnabled;

  setBusy(true, 'Verifying account', useRecovery ? 'Checking your identity details...' : 'Preparing password reset...');
  try {
    if (useRecovery) {
      const identityType = String(identityTypeInput?.value || '').trim();
      const identityValue = String(identityValueInput?.value || '').trim();
      const dateOfBirth = String(dobInput?.value || '').trim();
      if (!identityType || !identityValue || !dateOfBirth) {
        return setMessage('Enter verification details to continue.', true);
      }
      const out = await postJson(api('/auth/password/reset/recovery'), {
        mobile,
        identityType,
        identityValue,
        dateOfBirth
      });
      if (!out.data?.ok) return setMessage(out.data?.error || 'Recovery verification failed.', true);
      issuedResetToken = String(out.data?.resetToken || '').trim();
      if (!issuedResetToken) {
        return setMessage('Recovery succeeded but reset session is missing. Please try again.', true);
      }
      setStepUI(true);
      setMessage(out.data?.hint || 'Identity verified. You can set a new password now.');
      return;
    }

    const out = await postJson(api('/auth/password/reset/request'), { mobile });
    if (!out.data?.ok) return setMessage(out.data?.error || 'Unable to start password reset.', true);
    setMessage('Reset instructions were sent. If you cannot access them, use institution support.', false);
  } catch (_err) {
    setMessage('Unable to verify account right now.', true);
  } finally {
    setBusy(false);
  }
});

requestApprovalBtn?.addEventListener('click', async () => {
  const mobile = normalizeMobile(mobileInput?.value);
  const identityType = String(identityTypeInput?.value || '').trim();
  const identityValue = String(identityValueInput?.value || '').trim();
  const dateOfBirth = String(dobInput?.value || '').trim();
  const reason = String(reasonInput?.value || '').trim();

  if (!mobile || mobile.length < 10) {
    return setMessage('Enter valid mobile number to raise approval request.', true);
  }

  setBusy(true, 'Submitting approval request', 'Sending request to institution admins...');
  try {
    const out = await postJson(api('/auth/password/reset/approval/request'), {
      mobile,
      identityType: identityType || undefined,
      identityValue: identityValue || undefined,
      dateOfBirth: dateOfBirth || undefined,
      reason: reason || undefined
    });
    if (!out.data?.ok) return setMessage(out.data?.error || 'Unable to submit approval request.', true);
    setMessage(out.data?.hint || 'Approval request submitted successfully.');
  } catch (_err) {
    setMessage('Unable to submit approval request.', true);
  } finally {
    setBusy(false);
  }
});

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const mobile = normalizeMobile(mobileInput?.value);
  const newPassword = String(newPasswordInput?.value || '');
  const confirmPassword = String(confirmPasswordInput?.value || '');

  if (!verifiedIdentity || !issuedResetToken) {
    return setMessage('Verify identity first before setting a new password.', true);
  }
  if (!mobile || !newPassword || !confirmPassword) {
    return setMessage('Enter all required fields.', true);
  }
  if (newPassword.length < 6) return setMessage('New password must be at least 6 characters.', true);
  if (newPassword !== confirmPassword) return setMessage('New password and confirm password do not match.', true);

  setBusy(true, 'Resetting password', 'Applying your new password...');
  try {
    const out = await postJson(api('/auth/password/reset/confirm'), {
      mobile,
      resetToken: issuedResetToken,
      newPassword
    });
    if (!out.data?.ok) return setMessage(out.data?.error || 'Password reset failed.', true);
    setMessage('Password reset complete. Login now and continue.');
    setTimeout(() => {
      window.location.href = './index.html';
    }, 1200);
  } catch (_err) {
    setMessage('Password reset request failed.', true);
  } finally {
    setBusy(false);
  }
});

(async () => {
  setStepUI(false);
  availability = await checkOtpAvailability();
  syncRecoveryUI();
})();

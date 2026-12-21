(function () {
  const form = document.getElementById('activation');
  const message = document.getElementById('message');
  const invitation = location.hash.slice(1);
  if (!/^[a-f0-9]{64}$/.test(invitation) || location.search) {
    message.textContent = 'Open the original invitation link.';
    return;
  }
  try { history.replaceState(null, '', location.href.split('#')[0]); } catch { /* Local file preview */ }
  const {mobile, existing, password, repeatPassword} = form.elements;
  form.hidden = false;
  existing.onchange = () => {
    document.getElementById('prompt').textContent = existing.checked ? 'Current password' : 'New password (12+ characters)';
    document.getElementById('repeat').hidden = repeatPassword.disabled = existing.checked;
    password.autocomplete = existing.checked ? 'current-password' : 'new-password';
    password.minLength = existing.checked ? 1 : 12;
    password.value = repeatPassword.value = '';
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (!existing.checked && password.value !== repeatPassword.value) {
      message.textContent = 'Passwords do not match.';
      return;
    }
    const button = form.querySelector('button');
    button.disabled = true;
    message.textContent = 'Activating...';
    try {
      const response = await fetch(window.GG_CONFIG.API_V1_ROOT + (form.dataset.user ? '/invitations/activate' : '/onboarding/activate'), {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({invitation,mobile:mobile.value,password:password.value,existing:existing.checked})
      });
      const result = await response.json();
      if (!result.ok) throw new Error(result.error || 'Please try again later.');
      form.reset();
      form.hidden = true;
      message.textContent = form.dataset.user ? 'Access activated. Sign in once your school is live. Use the profile menu to switch schools and the child selector to switch between children.' : 'Access activated. Sign in and select your institution.';
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
})();

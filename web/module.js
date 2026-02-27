(function () {
  'use strict';

  function moduleName() {
    try {
      const params = new URLSearchParams(window.location.search || '');
      return String(params.get('name') || 'Module').trim() || 'Module';
    } catch (_err) {
      return 'Module';
    }
  }

  const name = moduleName();
  document.getElementById('moduleTitle').textContent = name;
  document.getElementById('moduleSubtitle').textContent = `${name} screen scaffolded as dedicated route.`;

  (async () => {
    await window.GGShell.boot();
  })();
})();

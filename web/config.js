(function () {
  'use strict';

  function trimSlash(value) {
    return String(value || '').replace(/\/+$/, '');
  }

  function readApiRootFromQuery() {
    try {
      var params = new URLSearchParams(window.location.search || '');
      return trimSlash(params.get('apiRoot') || '');
    } catch (_err) {
      return '';
    }
  }

  function readApiRootFromStorage() {
    try {
      return trimSlash(localStorage.getItem('gg_api_root') || '');
    } catch (_err) {
      return '';
    }
  }

  function getDefaultApiRoot() {
    if (window.location.protocol === 'file:') {
      return 'http://localhost:3000';
    }
    return trimSlash(window.location.origin || 'http://localhost:3000');
  }

  var apiRoot =
    trimSlash(window.GG_API_ROOT || '') ||
    readApiRootFromQuery() ||
    readApiRootFromStorage() ||
    getDefaultApiRoot();

  window.GG_CONFIG = {
    API_ROOT: apiRoot,
    API_V1_ROOT: apiRoot + '/v1',
    BRAND_PRODUCT_URL: 'https://gurukulgenius.com',
    BRAND_COMPANY_URL: 'https://evervictus.com'
  };
})();

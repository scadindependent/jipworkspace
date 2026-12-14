/**
 * Penghubung GitHub Pages ke Google Apps Script API.
 * Jangan menambahkan header Content-Type agar permintaan tetap text/plain
 * dan tidak memicu preflight CORS.
 */
(function (global) {
  'use strict';

  function configuredApiUrl_() {
    const url = String(global.JIP_CONFIG && global.JIP_CONFIG.API_URL || '').trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec(?:\?.*)?$/i.test(url)) {
      throw new Error('API_URL belum diisi dengan URL deployment Apps Script yang berakhiran /exec.');
    }
    return url;
  }

  async function call(fn, args, token, timeoutMs) {
    const controller = new AbortController();
    const timer = global.setTimeout(function () { controller.abort(); }, timeoutMs || 60000);
    try {
      const response = await fetch(configuredApiUrl_(), {
        method: 'POST',
        body: JSON.stringify({ fn: fn, args: Array.isArray(args) ? args : [], t: token || '' }),
        credentials: 'omit',
        redirect: 'follow',
        signal: controller.signal
      });
      if (!response.ok) throw new Error('API tidak dapat dihubungi (HTTP ' + response.status + ').');
      const result = await response.json();
      if (!result || result.ok !== true) {
        const error = new Error(result && result.error ? result.error : 'Server tidak dapat memproses permintaan.');
        if (result && result.code) error.code = result.code;
        throw error;
      }
      return result.data;
    } catch (error) {
      if (error && error.name === 'AbortError') {
        throw new Error('Server belum merespons. Silakan coba kembali.');
      }
      throw error;
    } finally {
      global.clearTimeout(timer);
    }
  }

  global.JIP_API = Object.freeze({ call: call });
})(window);

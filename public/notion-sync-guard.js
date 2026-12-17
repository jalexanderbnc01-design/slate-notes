(function () {
  'use strict';
  const nativeFetch = window.fetch ? window.fetch.bind(window) : () => Promise.reject(new Error('fetch not available'));
  window.__slateNotesOptionalSyncRequests = [];
  const customFetch = function (input, init) {
    const requestUrl = typeof input === 'string' ? input : input && input.url || '';
    if (String(requestUrl).includes('/api/slate-notes/local/sync-notion')) {
      let payload = {};
      try { payload = JSON.parse(init && init.body || '{}'); } catch (_) {}
      const importUrl = String(payload.url || '').trim();
      window.__slateNotesOptionalSyncRequests.push(importUrl);
      if (!/^https?:\/\/(?:www\.)?notion\.so\/(?:[^\s/]+-)?[0-9a-f]{32}(?:[/?#]|$)/i.test(importUrl)) {
        return Promise.resolve(new Response(JSON.stringify({ status: 'NO_IMPORT_URL', article: null }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        }));
      }
    }
    return nativeFetch(input, init);
  };
  try {
    Object.defineProperty(window, 'fetch', {
      value: customFetch,
      writable: true,
      configurable: true
    });
  } catch (e) {
    try { window.fetch = customFetch; } catch (_) {}
  }
})();

// Content script for the user's own Quotely shortcuts (set with the pencils in the popup).
// It runs only after the user sets one and allows Quotely to read websites. It looks only at key
// presses held with Ctrl, Alt/Option or Command, compares them with the saved shortcuts, and
// reads nothing from the page. A match asks the extension to add the article, like Chrome's
// own shortcut would.
(() => {
  // When the extension reloads, a fresh copy replaces the old one instead of both running.
  if (typeof window.__quotelyKeysOff === 'function') window.__quotelyKeysOff();
  let keys = {};
  chrome.storage.sync.get('customKeys').then((s) => { keys = s.customKeys || {}; }).catch(() => {});
  const onStorage = (changes, area) => {
    if (area === 'sync' && changes.customKeys) keys = changes.customKeys.newValue || {};
  };
  chrome.storage.onChanged.addListener(onStorage);
  const onKey = (e) => {
    if (e.repeat || !(e.ctrlKey || e.altKey || e.metaKey)) return;
    for (const [section, k] of Object.entries(keys)) {
      if (k && k.code === e.code && !!k.ctrl === e.ctrlKey && !!k.alt === e.altKey &&
          !!k.shift === e.shiftKey && !!k.meta === e.metaKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        try {
          chrome.runtime.sendMessage({ type: 'shortcut', section }).catch(() => {});
        } catch {
          off(); // the extension was removed or reloaded
        }
        return;
      }
    }
  };
  const off = () => {
    window.removeEventListener('keydown', onKey, true);
    try { chrome.storage.onChanged.removeListener(onStorage); } catch { /* already gone */ }
  };
  window.addEventListener('keydown', onKey, true);
  window.__quotelyKeysOff = off;
})();

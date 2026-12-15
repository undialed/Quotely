// The user's own shortcuts, shared by the popup and the service worker. A saved shortcut looks like
// { code: 'KeyI', ctrl: false, alt: true, shift: true, meta: false }, using the physical key, so
// Option on a Mac (which types symbols like "¡") still matches.

export const SECTIONS = ['international', 'national', 'local'];
export const IS_MAC = /mac/i.test(navigator.userAgentData?.platform || navigator.platform || '');

/** "1" for Digit1, "A" for KeyA; null for keys a shortcut can't use. */
export function keyName(code) {
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  return null;
}

/** The shortcut a key press makes, or null if the main key isn't a letter or number. */
export function comboFromEvent(e) {
  if (!keyName(e.code)) return null;
  return { code: e.code, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey };
}

/** Chrome's own shortcut text ("⌥⇧1" on a Mac, "Alt+Shift+1" elsewhere) as a shortcut. */
export function comboFromChrome(text) {
  if (!text) return null;
  const parts = text.includes('+') ? text.split('+') : [...text];
  const key = parts.pop();
  const code = /^\d$/.test(key) ? 'Digit' + key : /^[a-z]$/i.test(key) ? 'Key' + key.toUpperCase() : null;
  if (!code) return null;
  const has = (...names) => parts.some((p) => names.includes(p));
  return {
    code,
    ctrl: IS_MAC ? has('⌃') : has('Ctrl'),
    alt: has('⌥', 'Alt'),
    shift: has('⇧', 'Shift'),
    meta: IS_MAC ? has('⌘') : false
  };
}

export function sameCombo(a, b) {
  return !!a && !!b && a.code === b.code && !!a.ctrl === !!b.ctrl && !!a.alt === !!b.alt &&
    !!a.shift === !!b.shift && !!a.meta === !!b.meta;
}

/** The keycaps for a shortcut, in the order Chrome shows them. */
export function comboKeys(c) {
  const k = keyName(c.code);
  return IS_MAC
    ? [c.ctrl && '⌃', c.alt && '⌥', c.shift && '⇧', c.meta && '⌘', k].filter(Boolean)
    : [c.ctrl && 'Ctrl', c.alt && 'Alt', c.shift && 'Shift', k].filter(Boolean);
}

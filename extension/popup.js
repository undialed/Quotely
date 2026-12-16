import { PALETTES } from './palettes.js';
import { SECTIONS, IS_MAC, keyName, comboFromEvent, comboFromChrome, sameCombo, comboKeys } from './keys-shared.js';

const LABELS = { international: 'International', national: 'National', local: 'Local' };
const COMMAND_FOR = { international: 'add-international', national: 'add-national', local: 'add-local' };
const $ = (id) => document.getElementById(id);
// TEMPORARY (Dec 15, 2026): the welcome tour opens every time, for trying it out.
// Set back to false before uploading to the Web Store.
const ALWAYS_SHOW_TOUR = false;

const state = {
  settings: { webAppUrl: '', classCode: '', palette: 'frenchblue' },
};

/* ---------- storage helpers (localStorage can throw in some profiles) ---------- */
function lsSet(key, value) { try { localStorage.setItem(key, value); } catch { /* ignore */ } }

/* ---------- theme and palette ---------- */
function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }

function applyPalette(name) {
  const p = PALETTES[name] || PALETTES.frenchblue;
  const root = document.documentElement;
  const vars = isDark() ? p.dark : p.light;
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty('--' + k, v));
  lsSet('nc-vars-light', JSON.stringify(p.light));
  lsSet('nc-vars-dark', JSON.stringify(p.dark));
  $('theme').setAttribute('aria-checked', String(isDark()));
}

// Changes of view and theme go through a view transition where the browser has one: the old look
// eases out as the new one comes in, instead of the whole popup changing in a single frame.
function transition(change, kind) {
  if (!document.startViewTransition) { change(); return; }
  document.documentElement.dataset.vt = kind;
  const t = document.startViewTransition(change);
  t.finished.finally(() => { delete document.documentElement.dataset.vt; });
}

function toggleTheme() {
  transition(() => {
    const next = isDark() ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    lsSet('nc-theme', next);
    applyPalette(state.settings.palette);
  }, 'theme');
}

/* ---------- views ---------- */
let currentView = '';
function show(view) {
  if (view !== 'main' && $('key-panel').classList.contains('open')) toggleKeyPanel(false);
  const from = currentView;
  currentView = view;
  const swap = () => {
    $('view-main').hidden = view !== 'main';
    $('view-setup').hidden = view !== 'setup';
  };
  // Settings slides in from the right, and back out to the right when you leave it.
  if (from && from !== view) transition(swap, view === 'setup' ? 'forward' : 'back');
  else swap();
  $('open-settings').setAttribute('aria-label', view === 'setup' ? 'Close settings' : 'Settings');
  // The demo plays only while it is on screen. It starts from here rather than with the autoplay
  // attribute, which Chrome pauses for a video that was hidden when the page loaded.
  const v = $('demo');
  if (view !== 'main') v.pause();
  else if (!reducedMotion()) requestAnimationFrame(() => v.play().catch(() => {}));
}

function setStatus(el, kind, text) {
  el.hidden = !text;
  el.textContent = text || '';
  el.className = 'status' + (kind ? ' ' + kind : '');
}

/* ---------- setup ---------- */
function renderPalettes() {
  const wrap = $('palettes');
  wrap.textContent = '';
  Object.entries(PALETTES).forEach(([key, p]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(key === state.settings.palette));
    b.setAttribute('aria-label', `${p.name}: ${p.blurb}`);
    const name = document.createElement('span');
    name.textContent = p.name;
    const sw = document.createElement('span');
    sw.className = 'swatches';
    ['canvas', 'slab', 'ink', 'highlight', 'signal-alert'].forEach((t) => {
      const dot = document.createElement('span');
      dot.className = 'swatch';
      dot.style.background = p.light[t];
      sw.append(dot);
    });
    b.append(name, sw);
    b.addEventListener('click', async () => {
      state.settings.palette = key;
      await chrome.storage.sync.set({ palette: key });
      applyPalette(key);
      renderPalettes();
    });
    wrap.append(b);
  });
}

// Chrome writes shortcuts as "⌥⇧1" on a Mac and "Alt+Shift+1" elsewhere; split either into keys.
const KEY_NAMES = { '⌘': 'Command', '⌥': 'Option', '⇧': 'Shift', '⌃': 'Control' };
function splitKeys(shortcut) {
  return shortcut.includes('+') ? shortcut.split('+') : [...shortcut];
}

// The keycaps for one shortcut (a list of keys), or "Not set".
function keycaps(keys) {
  const k = document.createElement(keys.length ? 'kbd' : 'span');
  if (keys.length) {
    k.className = 'combo';
    k.setAttribute('aria-label', keys.map((x) => KEY_NAMES[x] || x).join(' + '));
    keys.forEach((x) => {
      const cap = document.createElement('kbd');
      cap.className = x.length > 1 ? 'cap word' : 'cap'; // "Shift" on Windows needs less padding
      cap.setAttribute('aria-hidden', 'true');
      cap.textContent = x;
      k.append(cap);
    });
  } else {
    k.className = 'meta';
    k.textContent = 'Not set';
  }
  return k;
}

// A fountain-pen nib, tilted to write.
const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><g stroke-width="1.45" transform="rotate(45 12 12) translate(12 12) scale(1.22) translate(-12 -12.5)"><path d="M12 22 6.6 13.7a1.6 1.6 0 0 1 .2-2L9 9.2V3h6v6.2l2.2 2.5a1.6 1.6 0 0 1 .2 2Z"/><path d="M12 22v-7"/><circle cx="12" cy="13" r="1.4"/></g></svg>';
const NOTE = 'Click a pen, then press the new keys.';

// Each section's shortcut: the user's own keys if they set some, otherwise Chrome's.
let chromeKeys = {};
let customKeys = {};
async function loadShortcuts() {
  const commands = await chrome.commands.getAll();
  SECTIONS.forEach((s) => { chromeKeys[s] = commands.find((x) => x.name === COMMAND_FOR[s])?.shortcut || ''; });
  customKeys = (await chrome.storage.sync.get('customKeys')).customKeys || {};
}
function keysFor(section) {
  return customKeys[section] ? comboKeys(customKeys[section]) : (chromeKeys[section] ? splitKeys(chromeKeys[section]) : []);
}
function comboFor(section) {
  return customKeys[section] || comboFromChrome(chromeKeys[section]);
}

async function renderShortcuts() {
  await loadShortcuts();
  const list = $('shortcuts');
  const rows = $('key-rows');
  list.textContent = '';
  rows.textContent = '';
  SECTIONS.forEach((section) => {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = LABELS[section];
    li.append(keycaps(keysFor(section)), label);
    list.append(li);

    // The same shortcut in the Change shortcuts panel, with a pen to set new keys.
    const row = document.createElement('li');
    row.dataset.section = section;
    const name = document.createElement('span');
    name.className = 'key-label';
    name.textContent = LABELS[section];
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'pencil';
    edit.innerHTML = PENCIL;
    edit.setAttribute('aria-label', 'Change the ' + LABELS[section] + ' shortcut');
    edit.setAttribute('aria-pressed', 'false');
    edit.addEventListener('click', () => (recording === section ? stopRecording() : startRecording(section)));
    row.append(name, keycaps(keysFor(section)), edit);
    rows.append(row);
  });
}

/* ---------- setting new keys ---------- */
// The service worker ignores shortcuts while keys are being recorded, so pressing an existing
// shortcut here doesn't add the current page. The port closes by itself when the popup closes.
// If the service worker restarts or is out of date, the port drops; reconnect instead of failing, and
// never let this stop the recording itself.
let popupPort = null;
function tellWorker(recording) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (!popupPort) {
        popupPort = chrome.runtime.connect({ name: 'popup' });
        popupPort.onDisconnect.addListener(() => { void chrome.runtime.lastError; popupPort = null; });
      }
      popupPort.postMessage({ recording });
      return;
    } catch {
      popupPort = null;
    }
  }
}
tellWorker(false);
let recording = null; // the section whose new keys are being recorded

function setNote(text, kind) {
  const n = $('key-note');
  n.textContent = text || NOTE;
  n.classList.toggle('error', kind === 'error');
}

async function startRecording(section) {
  // Chrome only sends shortcuts to extensions it owns, so Quotely listens for the user's own keys
  // on web pages. That needs permission to read websites; Chrome asks once.
  let allowed = false;
  try { allowed = await chrome.permissions.request({ origins: PREVIEW_ORIGINS }); } catch { allowed = false; }
  if (!allowed) {
    setNote('Quotely needs permission to hear your keys on websites. Try again and choose Allow.', 'error');
    return;
  }
  renderPreviews();
  stopRecording(true);
  recording = section;
  tellWorker(true);
  const row = document.querySelector(`#key-rows li[data-section="${section}"]`);
  row.classList.add('recording');
  row.querySelector('.pencil').setAttribute('aria-pressed', 'true');
  const back = customKeys[section] && chromeKeys[section] ? ` Delete goes back to ${splitKeys(chromeKeys[section]).join(IS_MAC ? '' : '+')}.` : '';
  setNote('Press the new keys for ' + LABELS[section] + '. Esc cancels.' + back);
}

function stopRecording(quiet) {
  if (!recording) return;
  const row = document.querySelector(`#key-rows li[data-section="${recording}"]`);
  row?.classList.remove('recording');
  row?.querySelector('.pencil').setAttribute('aria-pressed', 'false');
  recording = null;
  tellWorker(false);
  if (!quiet) setNote();
}

const HOLD = IS_MAC ? 'Option, Control or Command' : 'Ctrl or Alt';
function problemWith(combo, section) {
  if (!combo || !(combo.ctrl || combo.alt || combo.meta)) return `Use a letter or number held with ${HOLD}.`;
  const k = keyName(combo.code);
  const main = IS_MAC ? combo.meta : combo.ctrl; // Command on a Mac, Ctrl elsewhere
  if (main && !combo.alt && (/^[1-9]$/.test(k) || 'TNWQLRH'.includes(k))) return `Chrome keeps that one for itself. Try adding ${IS_MAC ? 'Option' : 'Alt'}.`;
  if (main && !combo.alt && !combo.shift && 'ACVXZ'.includes(k)) return 'That one is for copy, paste or undo. Try another.';
  const taken = SECTIONS.find((s) => s !== section && sameCombo(comboFor(s), combo));
  if (taken) return `Already used for ${LABELS[taken]}.`;
  return '';
}

async function onRecordKey(e) {
  if (!recording) return;
  if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return; // wait for the full combination
  e.preventDefault();
  e.stopPropagation();
  const plain = !e.ctrlKey && !e.altKey && !e.metaKey;
  if (e.key === 'Escape' && plain) { stopRecording(); return; }
  const section = recording;
  if ((e.key === 'Backspace' || e.key === 'Delete') && plain && customKeys[section]) {
    // Back to Chrome's shortcut for this section.
    const next = { ...customKeys };
    delete next[section];
    if (Object.keys(next).length) await chrome.storage.sync.set({ customKeys: next });
    else await chrome.storage.sync.remove('customKeys');
    stopRecording(true);
    await renderShortcuts();
    setNote(`${LABELS[section]} is back to ${keysFor(section).join(IS_MAC ? '' : '+') || 'no shortcut'}.`);
    return;
  }
  const combo = comboFromEvent(e);
  const problem = problemWith(combo, section);
  if (problem) { setNote(problem, 'error'); return; }
  // Keys that match Chrome's own shortcut for this section need no saving.
  const next = { ...customKeys };
  if (sameCombo(combo, comboFromChrome(chromeKeys[section]))) delete next[section];
  else next[section] = combo;
  if (Object.keys(next).length) await chrome.storage.sync.set({ customKeys: next });
  else await chrome.storage.sync.remove('customKeys');
  stopRecording(true);
  await renderShortcuts();
  const row = document.querySelector(`#key-rows li[data-section="${section}"]`);
  row?.querySelector('.combo')?.classList.add('just-set');
  setNote(`${LABELS[section]} is now ${comboKeys(combo).join(IS_MAC ? '' : '+')}.`);
}

// Opens or closes the shortcut panel. The demo folds away while it is open; the popup
// and the card keep their size, so Chrome doesn't resize the window mid-animation.
function toggleKeyPanel(open = !$('key-panel').classList.contains('open')) {
  const panel = $('key-panel');
  const btn = $('change-keys');
  const card = panel.closest('.card');
  if (!open) stopRecording();
  if (open) card.style.minHeight = card.getBoundingClientRect().height + 'px';
  panel.classList.toggle('open', open);
  panel.inert = !open;
  $('demo-fold').classList.toggle('folded', open);
  btn.setAttribute('aria-expanded', String(open));
  btn.textContent = open ? 'Done' : 'Change shortcuts';
  const v = $('demo');
  if (open) v.pause();
  else {
    if (!reducedMotion()) v.play().catch(() => {});
    setTimeout(() => { if (!panel.classList.contains('open')) card.style.minHeight = ''; }, 400);
  }
}

const PREVIEW_ORIGINS = ['http://*/*', 'https://*/*'];

async function renderPreviews() {
  const on = await chrome.permissions.contains({ origins: PREVIEW_ORIGINS });
  $('previews').setAttribute('aria-checked', String(on));
  setStatus($('previews-status'), '', '');
}

async function togglePreviews() {
  const on = await chrome.permissions.contains({ origins: PREVIEW_ORIGINS });
  try {
    if (on) {
      await chrome.permissions.remove({ origins: PREVIEW_ORIGINS });
      // The user's own shortcuts need this permission, so Chrome's take over again.
      if (Object.keys(customKeys).length) {
        await chrome.storage.sync.remove('customKeys');
        await renderShortcuts();
        await renderPreviews();
        setStatus($('previews-status'), '', 'Off. Your own shortcuts went back to Chrome’s.');
        return;
      }
    }
    else if (!(await chrome.permissions.request({ origins: PREVIEW_ORIGINS }))) {
      setStatus($('previews-status'), 'error', 'Not turned on. Chrome needs your permission for this.');
      return;
    }
  } catch (e) {
    setStatus($('previews-status'), 'error', e.message);
    return;
  }
  await renderPreviews();
}

async function saveSettings() {
  const webAppUrl = $('web-app-url').value.trim();
  const classCode = $('class-code').value.trim();
  const out = $('setup-status');
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(webAppUrl)) {
    setStatus(out, 'error', 'The web app link should start with https://script.google.com/ and end with /exec.');
    return;
  }
  if (!classCode) {
    setStatus(out, 'error', 'Add the class code.');
    return;
  }
  const btn = $('save');
  btn.disabled = true;
  btn.textContent = 'Testing';
  const res = await chrome.runtime.sendMessage({ type: 'ping', settings: { webAppUrl, classCode } });
  btn.disabled = false;
  btn.textContent = 'Save and test';
  if (!res?.ok) {
    setStatus(out, 'error', res?.error || 'The test failed.');
    return;
  }
  state.settings.webAppUrl = webAppUrl;
  state.settings.classCode = classCode;
  await chrome.storage.sync.set({ webAppUrl, classCode });
  setStatus(out, 'ok', `Connected to ${res.docName}.`);
  $('back').hidden = false;
}

/* ---------- demo video ---------- */
function reducedMotion() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }

// With reduced motion on, the demo waits to be played instead of looping on its own.
function setupDemo() {
  if (!reducedMotion()) return;
  const v = $('demo');
  v.loop = false;
  v.pause();
  v.controls = true;
}

/* ---------- start ---------- */
async function init() {
  const s = await chrome.storage.sync.get(['webAppUrl', 'classCode', 'palette', 'tourSeen']);
  // First run: straight to the tour, which opens in its own window; this popup closes.
  if (!s.tourSeen || ALWAYS_SHOW_TOUR) { openTour(); return; }
  state.settings = { webAppUrl: s.webAppUrl || '', classCode: s.classCode || '', palette: s.palette || 'frenchblue' };
  applyPalette(state.settings.palette);
  const shortcuts = renderShortcuts();

  $('theme').addEventListener('click', toggleTheme);
  $('open-settings').addEventListener('click', () => show($('view-setup').hidden ? 'setup' : (state.settings.webAppUrl ? 'main' : 'setup')));
  $('back').addEventListener('click', () => show('main'));
  $('save').addEventListener('click', saveSettings);
  $('previews').addEventListener('click', togglePreviews);
  renderPreviews();
  $('change-keys').addEventListener('click', () => toggleKeyPanel());
  document.addEventListener('keydown', onRecordKey, true);

  $('web-app-url').value = state.settings.webAppUrl;
  $('class-code').value = state.settings.classCode;
  renderPalettes();

  setupDemo();

  $('replay-tour').addEventListener('click', openTour);

  const connected = state.settings.webAppUrl && state.settings.classCode;
  show(connected ? 'main' : 'setup');
  await shortcuts;
}

/* ---------- welcome tour ---------- */
// The tour is its own page, welcome.html, in a big window (or a tab, if the browser is in full
// screen). The background script opens it; the popup closes so it doesn't sit on top.
async function openTour() {
  try { await chrome.runtime.sendMessage({ type: 'open-tour' }); } catch { /* the window opens anyway on install */ }
  window.close();
}

init();

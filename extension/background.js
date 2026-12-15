// Service worker: handles the shortcuts and talks to the Apps Script web app.
import { extractArticle, showToast } from './page.js';
import { sourceFor, cleanTitle, cleanUrl, notArticleReason } from './sources.js';
import { PALETTES } from './palettes.js';
import { SECTIONS, comboFromChrome, sameCombo } from './keys-shared.js';

const SECTION_LABELS = { international: 'International', national: 'National', local: 'Local' };
const COMMANDS = { 'add-international': 'international', 'add-national': 'national', 'add-local': 'local' };
// Titles that mean the page is a bot check, an error or still loading, not an article.
const NOT_A_HEADLINE = /^(just a moment|attention required|access denied|are you a robot|verify you are human|403 forbidden|404 not found|page not found)\b|^(loading|please wait|sign in|subscribe|log in)\W*$/i;

// Link previews ("peeks" in Ardia and Arc) open an article in a hidden tab on top of the page the
// link was clicked on. Chrome sends the shortcut to the page underneath, so when that page is not an
// article (the class doc, Gmail, a search page), the extension looks for a preview opened from it.
// Reading the preview needs the optional "all sites" permission, which the user turns on in settings.
const PREVIEW_ORIGINS = ['http://*/*', 'https://*/*'];
const PREVIEW_HINT = 'If the article is open in a link preview, turn on Link previews in Quotely’s settings once, then press the shortcut again.';
let recentTabs = null; // newest first; kept in session storage because the service worker can restart
let recentWrite = Promise.resolve();

function rememberTab(id) {
  recentWrite = recentWrite.then(async () => {
    if (!recentTabs) recentTabs = (await chrome.storage.session.get('recentTabs')).recentTabs || [];
    recentTabs = [id, ...recentTabs.filter((x) => x !== id)].slice(0, 20);
    await chrome.storage.session.set({ recentTabs });
  }).catch(() => {});
  return recentWrite;
}
chrome.tabs.onCreated.addListener((tab) => rememberTab(tab.id));
chrome.tabs.onActivated.addListener((info) => rememberTab(info.tabId));
chrome.tabs.onUpdated.addListener((id, change) => { if (change.status === 'loading') rememberTab(id); });

/**
 * Finds a link preview showing on top of `host`: a tab opened from it, in the same window, that is
 * not the selected tab but is on screen. A link opened in a normal background tab is hidden, so it
 * is never picked. Returns { tab } when found, or { maybe: true } when a preview might exist but the
 * permission to read it is off.
 */
async function findPreview(host) {
  await recentWrite;
  const ids = recentTabs || (await chrome.storage.session.get('recentTabs')).recentTabs || [];
  const allowed = await chrome.permissions.contains({ origins: PREVIEW_ORIGINS });
  let maybe = false;
  for (const id of ids) {
    if (id === host.id) continue;
    let t;
    try { t = await chrome.tabs.get(id); } catch { continue; }
    if (t.openerTabId !== host.id || t.windowId !== host.windowId || t.active) continue;
    if (!allowed) { maybe = true; continue; }
    try {
      const [r] = await chrome.scripting.executeScript({
        target: { tabId: id },
        func: () => document.visibilityState === 'visible' || document.hasFocus()
      });
      if (r?.result) return { tab: t };
    } catch {
      // Not a web page, or the tab closed.
    }
  }
  return { maybe };
}

// Versions before 1.1 kept a list of recent additions for the popup. The popup no longer shows it.
chrome.runtime.onInstalled.addListener(() => chrome.storage.local.remove('history').catch(() => {}));

// The user's own shortcuts. Chrome doesn't let an extension change its shortcuts, so when the user
// sets their own keys with a pencil in the popup, a small content script (keys.js) listens for them
// on web pages. It needs the optional "all sites" permission, the same one Link previews uses.
// matchOriginAsFallback covers blank frames inside pages, such as the one Google Docs types into.
const KEY_SCRIPT = { id: 'quotely-keys', js: ['keys.js'], matches: PREVIEW_ORIGINS, allFrames: true, matchOriginAsFallback: true, runAt: 'document_start' };
let keySync = Promise.resolve();
let recordingKeys = false; // true while the popup is recording new keys, so they don't add anything

function syncKeyScript() {
  keySync = keySync.then(async () => {
    const { customKeys } = await chrome.storage.sync.get('customKeys');
    const want = !!customKeys && SECTIONS.some((s) => customKeys[s]) &&
      await chrome.permissions.contains({ origins: PREVIEW_ORIGINS });
    const have = (await chrome.scripting.getRegisteredContentScripts({ ids: [KEY_SCRIPT.id] })).length > 0;
    if (want && !have) {
      await chrome.scripting.registerContentScripts([KEY_SCRIPT]);
      // Pages that are already open only get it when they reload, so add it to them now.
      const tabs = await chrome.tabs.query({ url: PREVIEW_ORIGINS });
      await Promise.all(tabs.map((t) => chrome.scripting.executeScript({
        target: { tabId: t.id, allFrames: true }, files: ['keys.js']
      }).catch(() => {})));
    } else if (!want && have) {
      await chrome.scripting.unregisterContentScripts({ ids: [KEY_SCRIPT.id] });
    }
  }).catch(() => {});
  return keySync;
}
chrome.runtime.onStartup.addListener(syncKeyScript);
chrome.runtime.onInstalled.addListener(syncKeyScript);
chrome.permissions.onAdded.addListener(syncKeyScript);
chrome.permissions.onRemoved.addListener(async () => {
  // Without the permission the user's own keys can't work, so Chrome's shortcuts take over again.
  if (!(await chrome.permissions.contains({ origins: PREVIEW_ORIGINS }))) await chrome.storage.sync.remove('customKeys');
  syncKeyScript();
});
chrome.storage.onChanged.addListener((changes, area) => { if (area === 'sync' && changes.customKeys) syncKeyScript(); });

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'popup') return;
  port.onMessage.addListener((msg) => { recordingKeys = !!msg?.recording; });
  port.onDisconnect.addListener(() => { recordingKeys = false; });
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  const own = COMMANDS[command];
  if (!own || recordingKeys) return;
  const { customKeys = {} } = await chrome.storage.sync.get('customKeys');
  // Keys the user set themselves can match one of Chrome's shortcuts, which Chrome then keeps from
  // the page, so find the section by the keys pressed. A section with its own keys no longer
  // answers to its old Chrome shortcut.
  const cmd = (await chrome.commands.getAll()).find((c) => c.name === command);
  const pressed = comboFromChrome(cmd?.shortcut);
  const section = SECTIONS.find((s) => sameCombo(customKeys[s], pressed)) || (customKeys[own] ? null : own);
  if (section) addFromTab(tab, section);
});

// The welcome tour (welcome.html) opens in its own big window, with the demo video in the middle. It opens by itself right after Quotely is installed, and
// from the popup (the first time, or from Settings). Only one tour at a time.
// A browser window in full screen has its own Space on a Mac, and a new window would open in
// another one, so there the tour opens as a tab in that window instead.
// When the tour is over, the person goes back to the window (and tab) they came from, and Quotely's
// icon says Hi for a few seconds.
const TOUR_KEYS = ['tourWindowId', 'tourTabId', 'tourOrigin'];

// Where this browser keeps its extension icons. Browsers with a sidebar instead of a toolbar (Ardia,
// Arc) look exactly like Chrome to an extension, so tell them apart by shape: their page fills the
// window's full height but not its width, while Chrome-like browsers lose ~80px on top and nothing
// on the sides.
function browserLayout(win, tab) {
  if (!win?.width || !tab?.width) return 'toolbar';
  const top = win.height - tab.height, side = win.width - tab.width;
  return top < 40 && side > 120 ? 'sidebar' : 'toolbar';
}

async function openTourWindow() {
  const { tourWindowId, tourTabId } = await chrome.storage.session.get(TOUR_KEYS);
  try {
    if (tourWindowId) { await chrome.windows.update(tourWindowId, { focused: true }); return; }
    if (tourTabId) {
      const t = await chrome.tabs.update(tourTabId, { active: true });
      await chrome.windows.update(t.windowId, { focused: true });
      return;
    }
  } catch { /* it was closed */ }
  let around = null;
  try { around = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }); } catch { /* no browser window yet */ }
  const [prevTab] = around ? await chrome.tabs.query({ active: true, windowId: around.id }) : [];
  const origin = { windowId: around?.id ?? null, tabId: prevTab?.id ?? null, layout: browserLayout(around, prevTab) };
  // Saved before the tour opens, so the tour page can read it as soon as it loads.
  await chrome.storage.session.set({ tourOrigin: origin });
  const url = chrome.runtime.getURL('welcome.html');

  if (around?.state === 'fullscreen') {
    const tab = await chrome.tabs.create({ windowId: around.id, url, active: true });
    await chrome.storage.session.set({ tourTabId: tab.id });
    return;
  }
  // A big window over the browser: most of its size, centered on it.
  const bw = around?.width || 1280, bh = around?.height || 860;
  const width = Math.round(Math.min(1440, Math.max(760, bw * 0.86)));
  const height = Math.round(Math.min(940, Math.max(560, bh * 0.86)));
  const place = around?.width ? {
    left: Math.round(around.left + (around.width - width) / 2),
    top: Math.round(around.top + Math.max(0, (around.height - height) / 2)),
  } : {};
  const win = await chrome.windows.create({ url, type: 'popup', width, height, focused: true, ...place });
  await chrome.storage.session.set({ tourWindowId: win.id });
}

// Back to where the person was, then show them Quotely's icon. closedByUser: the tour window or
// tab is already gone (its close button), so there's nothing left to close.
let finishing = false;
async function finishTour(closedByUser) {
  if (finishing) return;
  finishing = true;
  try {
    const { tourWindowId, tourTabId, tourOrigin } = await chrome.storage.session.get(TOUR_KEYS);
    await chrome.storage.session.remove(TOUR_KEYS);
    if (!tourWindowId && !tourTabId) return;
    if (tourOrigin?.tabId) await chrome.tabs.update(tourOrigin.tabId, { active: true }).catch(() => {});
    if (tourOrigin?.windowId) await chrome.windows.update(tourOrigin.windowId, { focused: true }).catch(() => {});
    if (!closedByUser) {
      if (tourWindowId) await chrome.windows.remove(tourWindowId).catch(() => {});
      if (tourTabId) await chrome.tabs.remove(tourTabId).catch(() => {});
    }
    await showWhereQuotelyIs();
  } finally {
    finishing = false;
  }
}

// Light up Quotely's icon so it's easy to spot once the person is back in their window. (Opening
// the popup by itself with chrome.action.openPopup crashed Ardia in full screen, so the tour's last
// steps show where Quotely lives, and the badge marks the icon afterward.)
async function showWhereQuotelyIs() {
  try {
    await chrome.action.setBadgeBackgroundColor({ color: '#ef6a45' });
    await chrome.action.setBadgeText({ text: 'Hi' });
    setTimeout(() => chrome.action.setBadgeText({ text: '' }).catch(() => {}), 12_000);
  } catch {
    // The icon simply stays as it is.
  }
}

chrome.windows.onRemoved.addListener(async (id) => {
  const { tourWindowId } = await chrome.storage.session.get('tourWindowId');
  if (id === tourWindowId) finishTour(true);
});
chrome.tabs.onRemoved.addListener(async (id) => {
  const { tourTabId } = await chrome.storage.session.get('tourTabId');
  if (id === tourTabId) finishTour(true);
});
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') openTourWindow().catch(() => {});
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'tour-finished') {
    finishTour(false).then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
    return true;
  }
  if (msg?.type === 'open-tour') {
    openTourWindow().then(() => sendResponse({ ok: true }), (e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }
  if (msg?.type === 'shortcut') {
    // From keys.js: the user pressed one of their own shortcuts on this page.
    if (sender.id === chrome.runtime.id && sender.tab && SECTIONS.includes(msg.section) && !recordingKeys) {
      addFromTab(sender.tab, msg.section);
    }
    return false;
  }
  if (msg?.type === 'ping') {
    callWebApp({ action: 'ping' }, msg.settings)
      .then(sendResponse)
      .catch((e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }
  return false;
});

async function getSettings() {
  const s = await chrome.storage.sync.get(['webAppUrl', 'classCode', 'palette']);
  return { webAppUrl: (s.webAppUrl || '').trim(), classCode: (s.classCode || '').trim(), palette: s.palette || 'frenchblue' };
}

async function callWebApp(payload, override) {
  const s = override || await getSettings();
  if (!s.webAppUrl || !s.classCode) {
    throw new Error('Open the extension and add the web app link and class code first.');
  }
  let res;
  try {
    res = await fetch(s.webAppUrl, {
      method: 'POST',
      // text/plain keeps this a simple request; Apps Script reads the raw body.
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, code: s.classCode }),
      redirect: 'follow',
      credentials: 'omit' // the web app is open to anyone with the class code; no Google sign-in is sent
    });
  } catch {
    throw new Error('Could not reach the web app. Check your internet connection.');
  }
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    if (!res.ok) throw new Error(`The web app answered with error ${res.status}. Check the web app link.`);
    throw new Error('The web app link did not return data. Use the link that ends in /exec, deployed with access set to Anyone.');
  }
}

/**
 * Reads the article in a tab, or in a link preview on top of it. Falls back to the tab's title when
 * the page cannot be read. `tabId` in the answer is the tab the article was read from.
 */
async function readTab(tabId) {
  let tab = await chrome.tabs.get(tabId);
  let blocked = notArticleReason(tab.url || '');
  if (blocked) {
    const preview = await findPreview(tab);
    if (preview.tab) {
      tab = preview.tab;
      tabId = tab.id;
      blocked = notArticleReason(tab.url || '');
    } else if (preview.maybe) {
      return { ok: false, error: `${blocked} ${PREVIEW_HINT}` };
    }
  }
  if (blocked) return { ok: false, error: blocked };
  let page = null;
  try {
    const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: extractArticle });
    page = result?.result || null;
  } catch {
    page = null;
  }
  let url = cleanUrl(page?.url || tab.url);
  if (notArticleReason(url)) url = cleanUrl(tab.url);
  const siteName = page?.siteName || '';
  const title = cleanTitle(page?.title || tab.title || '', url, siteName);
  const host = (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  const titleOk = title.length >= 8 && !NOT_A_HEADLINE.test(title) && title.toLowerCase() !== host;
  return {
    ok: true,
    tabId,
    article: { title, url, source: sourceFor(url, siteName), text: page?.text || '', titleOk }
  };
}

// The note on the page is drawn in the page itself, so it gets the font file's bytes (fetched once).
let toastFont = null;
async function toastFontData() {
  if (toastFont === null) {
    try {
      const buf = new Uint8Array(await (await fetch(chrome.runtime.getURL('fonts/instrument-serif-latin.woff2'))).arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      toastFont = btoa(bin);
    } catch {
      toastFont = '';
    }
  }
  return toastFont;
}

async function toast(tabId, state, message) {
  const { palette } = await getSettings();
  const fontData = await toastFontData();
  const p = (PALETTES[palette] || PALETTES.frenchblue);
  const dot = state === 'done' ? p.dark['signal-success'] : state === 'error' ? p.dark['signal-alert'] : p.light.highlight;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: showToast,
      args: [state, message, { ink: p.light.ink, onInk: p.light['on-ink'], dot }, fontData]
    });
  } catch {
    // Some pages (the Chrome Web Store, PDFs) do not allow scripts. The badge still shows the result.
  }
}

async function badge(tabId, ok) {
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color: ok ? '#5D7044' : '#9B4632' });
    await chrome.action.setBadgeText({ tabId, text: ok ? 'OK' : '!' });
    setTimeout(() => chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {}), 4000);
  } catch {
    // The tab may have closed.
  }
}

async function addFromTab(tab, section) {
  if (!tab?.id) [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  const read = await readTab(tab.id);
  if (!read.ok) {
    await toast(tab.id, 'error', read.error);
    await badge(tab.id, false);
    return;
  }
  tab = { id: read.tabId }; // the preview, when the article was read from one
  if (!read.article.titleOk) {
    await toast(tab.id, 'error', 'Not added: this page has no headline yet. Wait for it to load, then press the shortcut again.');
    await badge(tab.id, false);
    return;
  }
  await toast(tab.id, 'busy', `Adding to ${SECTION_LABELS[section]}`);
  await addArticle(read.article, section, tab.id);
}

/** Adds the article to the doc, then asks for its summary. Returns the web app's answer. */
async function addArticle(article, section, tabId) {
  let result;
  try {
    result = await callWebApp({
      action: 'add',
      section,
      title: article.title,
      url: article.url,
      source: article.source
    });
  } catch (e) {
    result = { ok: false, error: e.message };
  }

  if (tabId) {
    if (!result.ok) {
      await toast(tabId, 'error', `Not added: ${result.error || 'something went wrong.'}`);
    } else if (result.duplicate) {
      await toast(tabId, 'done', `Already in ${result.dayLabel}`);
    } else {
      await toast(tabId, 'done', `Added to ${result.sectionLabel} · ${article.title}`);
    }
    await badge(tabId, !!result.ok);
  }

  if (result.ok && !result.duplicate) {
    // The summary takes a few seconds; the article is already in the doc. The web app saves it
    // for the class site.
    try {
      await callWebApp({
        action: 'summarize',
        url: article.url,
        title: article.title,
        source: article.source,
        text: article.text || ''
      });
    } catch {
      // Summaries are optional; the website can write it later.
    }
  }
  return result;
}

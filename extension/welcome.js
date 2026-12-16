// The welcome tour, in its own big window. "Welcome to Quotely" arrives on frosted glass; then a demo plays
// in the middle of the window, one part at a time, and a box says what just happened with a button
// to go on. The demo is drawn live (a browser, a news article, the keys, Quotely's message, the class
// doc), not a recording, so it stays sharp at any size. The same browser then shows where Quotely
// lives and how to pin it. Esc or Skip ends it at any point; the
// background script then takes the person back to their window and lights up Quotely's icon.
import { startCursor } from './cursor.js';
import { SECTIONS, comboFromChrome, comboKeys } from './keys-shared.js';

const $ = (id) => document.getElementById(id);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

const frame = $('frame'), mock = $('mock'), ring = $('ring');
const callout = $('callout'), inner = callout.querySelector('.co-inner'), head = $('co-head'), more = $('co-more');
const arrow = $('co-arrow'), menu = $('m-menu');
// The same curves as the stylesheet's, for motion started from script.
const SPRING = getComputedStyle(document.documentElement).getPropertyValue('--spring').trim() || 'ease-out';
const EASE = 'cubic-bezier(0.2, 0, 0, 1)';

/* ---------- what each browser calls its extensions menu ---------- */
const ICONS = {
  puzzle: '<svg viewBox="0 0 24 24"><path d="M19.439 7.85c-.049.322.059.648.289.878l1.568 1.568c.47.47.706 1.087.706 1.704s-.235 1.233-.706 1.704l-1.611 1.611a.98.98 0 0 1-.837.276c-.47-.07-.802-.48-.968-.925a2.501 2.501 0 1 0-3.214 3.214c.446.166.855.497.925.968a.979.979 0 0 1-.276.837l-1.61 1.61a2.404 2.404 0 0 1-1.705.707 2.402 2.402 0 0 1-1.704-.706l-1.568-1.568a1.026 1.026 0 0 0-.877-.29c-.493.074-.84.504-1.02.968a2.5 2.5 0 1 1-3.237-3.237c.464-.18.894-.527.967-1.02a1.026 1.026 0 0 0-.289-.877l-1.568-1.568A2.402 2.402 0 0 1 1.998 12c0-.617.236-1.234.706-1.704L4.23 8.77c.24-.24.581-.353.917-.303.515.077.877.528 1.073 1.01a2.5 2.5 0 1 0 3.259-3.259c-.482-.196-.933-.558-1.01-1.073-.05-.336.062-.676.303-.917l1.525-1.525A2.402 2.402 0 0 1 12 1.998c.617 0 1.234.236 1.704.706l1.568 1.568c.23.23.556.338.877.29.493-.074.84-.504 1.02-.968a2.5 2.5 0 1 1 3.237 3.237c-.464.18-.894.527-.967 1.02Z"/></svg>',
  cube: '<svg viewBox="0 0 24 24"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>',
};
function browserKind() {
  const brands = (navigator.userAgentData?.brands || []).map((b) => b.brand).join(' ');
  if (/Edge/.test(brands)) return { menu: 'puzzle', pin: 'eye', button: 'the Extensions button (the puzzle piece)', pinName: 'the eye' };
  if (/Opera/.test(brands)) return { menu: 'cube', pin: 'pin', button: 'the Extensions button (the cube)', pinName: 'the pin' };
  // Chrome, Brave, Arc, Ardia and most others.
  return { menu: 'puzzle', pin: 'pin', button: 'the Extensions button (the puzzle piece)', pinName: 'the pin' };
}
const KIND = browserKind();
$('m-ext').innerHTML = ICONS[KIND.menu];
$('m-pin').innerHTML = ICONS[KIND.pin];

async function isPinned() {
  try { return !!(await chrome.action.getUserSettings()).isOnToolbar; } catch { return false; }
}

/* ---------- where this browser keeps its icons ---------- */
// The background script measured the person's own window before the tour opened (browserLayout
// there): 'sidebar' for Ardia and Arc, whose address field and icons sit at the top of a sidebar;
// 'toolbar' for Chrome, Edge, Brave, Opera and the rest. The drawing and the words follow it.
let LAYOUT = 'toolbar';
const WHERE = {
  toolbar: 'next to your address bar',
  sidebar: 'at the right end of the address field, at the top of your sidebar',
};
const where = () => WHERE[LAYOUT];

async function readLayout() {
  try {
    const { tourOrigin } = await chrome.storage.session.get('tourOrigin');
    if (tourOrigin?.layout) return tourOrigin.layout;
  } catch { /* not opened by the background script */ }
  // Opened some other way: measure the browser window it's in, or the last one used.
  try {
    let win = await chrome.windows.getCurrent({ populate: true });
    if (win.type !== 'normal') win = await chrome.windows.getLastFocused({ populate: true, windowTypes: ['normal'] });
    const tab = win.tabs?.find((t) => t.active);
    if (win.width && tab?.width && win.height - tab.height < 40 && win.width - tab.width > 120) return 'sidebar';
  } catch { /* fall back to the common layout */ }
  return 'toolbar';
}

// A sidebar browser: lights and arrows on top, the address field with the extension icons at its
// right end, then the tabs. The toolbar's own pieces move in, so the steps still find them by id.
function useSidebar() {
  const side = $('m-side');
  side.innerHTML = `<div class="sb-top"></div><div class="sb-address"></div>
    <div class="sb-tabs"><div class="sb-tab on"></div>
      <div class="sb-tab"><b></b><span>Calendar</span></div>
      <div class="sb-tab"><b></b><span>Inbox</span></div></div>`;
  side.querySelector('.sb-top').append(mock.querySelector('.m-lights'), mock.querySelector('.m-nav'));
  side.querySelector('.sb-address').append($('m-address'), mock.querySelector('.m-icons'));
  side.querySelector('.sb-tab.on').append($('m-favicon'), $('m-tab-title'));
}

/* ---------- the steps ---------- */
// The demo, in four parts. scene: what the drawing does; target: what gets highlighted.
let shortcutsHtml = '';
const DEMO = [
  {
    scene: 'article', target: 'a-head', place: 'below',
    title: 'Open a news article',
    body: () => '<p>Any news site works, in its own tab or in a link preview.</p>',
  },
  {
    scene: 'keys', target: 's-keys', place: 'below',
    title: 'Press the shortcut for its section',
    body: () => `<p>Each section of the chronicle has its own. This article is local news.</p>${shortcutsHtml}`,
  },
  {
    scene: 'toast', target: 's-toast', place: 'above',
    title: 'Quotely adds it',
    body: () => '<p>A message at the bottom of the page confirms the headline went into the class doc.</p>',
  },
  {
    scene: 'doc', target: 'd-new', place: 'below',
    title: 'It’s in the class doc',
    body: () => '<p>The headline goes in as a link, under today’s date and its section, with the site’s name after it.</p>',
  },
].map((s) => ({ ...s, kind: 'demo' }));

let connected = false;
const connectLine = () => (connected ? '' : '<p>Click it now to connect to your class.</p>');
const FIND = {
  here: () => ({
    kind: 'find', scene: 'find', target: 'm-quotely', mock: ['pinned', 'hi'], place: 'below', next: 'Done',
    title: 'Quotely lives here',
    body: () => `<p>Its icon sits ${where()}. When you go back, it will say Hi. Click it any time to see your shortcuts or change settings.</p>${connectLine()}`,
  }),
  menu: () => ({
    kind: 'find', scene: 'find', target: 'm-ext', mock: [], place: 'below',
    title: 'Find Quotely in your extensions',
    body: () => `<p>${LAYOUT === 'sidebar' ? 'At the right end of the address field in your sidebar' : 'Next to your address bar'}, ${KIND.button} holds your extensions. Quotely is inside it.</p>`,
  }),
  pin: () => ({
    kind: 'find', scene: 'find', target: 'm-pin', mock: ['menu'], place: 'below', next: 'Done',
    title: 'Pin it to keep it in sight',
    body: () => `<p>Open ${KIND.button} and click ${KIND.pinName} next to Quotely. Its icon then stays ${where()}.</p><p>Try it now. This step will notice.</p>`,
  }),
  pinned: () => ({
    kind: 'find', scene: 'find', target: 'm-quotely', mock: ['pinned', 'hi'], place: 'below', next: 'Done', done: true,
    title: 'Pinned',
    body: () => `<p>Quotely’s icon now sits ${where()}. When you go back, it will say Hi.</p>${connectLine()}`,
  }),
};

let list = [];
let pinnedNow = false;
function buildList(pinned) {
  list = [...DEMO, ...(pinned ? [FIND.here()] : [FIND.menu(), FIND.pin()])];
  $('co-dots').innerHTML = list.map(() => '<i></i>').join('');
}

async function loadShortcuts(custom) {
  let commands = [];
  try { commands = await chrome.commands.getAll(); } catch { /* none to show */ }
  const names = { international: 'International', national: 'National', local: 'Local' };
  const rows = SECTIONS.map((s) => {
    const combo = custom[s] || comboFromChrome(commands.find((c) => c.name === `add-${s}`)?.shortcut);
    const caps = combo ? comboKeys(combo).map((k) => `<span class="cap">${k}</span>`).join('') : '<span class="name">not set</span>';
    const here = s === 'local' ? ' here' : '';
    return `<span class="name${here}">${names[s]}</span><span class="caps${here}">${caps}</span>`;
  });
  shortcutsHtml = `<div class="co-keys">${rows.join('')}</div>`;

  // The keys pressed in the demo: Local's, with the Mac key names under the symbols.
  const local = custom.local || comboFromChrome(commands.find((c) => c.name === 'add-local')?.shortcut)
    || { code: 'Digit3', alt: true, shift: true };
  const under = { '⌥': 'option', '⇧': 'shift', '⌃': 'control', '⌘': 'command' };
  $('s-keys').innerHTML = comboKeys(local)
    .map((k) => `<span class="s-key"><span>${k}${under[k] ? `<small>${under[k]}</small>` : ''}</span></span>`)
    .join('<span class="s-plus">+</span>') + '<span class="s-to">→ Local</span>';
}

/* ---------- small motions ---------- */
// Text that changes fades out and back in instead of snapping. If it changes again mid-fade, the
// fade already running picks up the newest text.
function swapText(el, text) {
  if ((el._next ?? el.textContent) === text) return;
  if (!el.textContent) { el.textContent = text; return; }
  const running = el._next !== undefined;
  el._next = text;
  if (running) return;
  el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: EASE, fill: 'forwards' }).finished.then((a) => {
    el.textContent = el._next;
    el._next = undefined;
    a.cancel();
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: EASE });
  }).catch(() => {});
}

// Where an element sits inside another, from layout alone: its resting place, not wherever a
// transition has it this frame.
function offsetIn(el, ancestor) {
  let x = 0, y = 0;
  for (let n = el; n && n !== ancestor; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
  return { left: x, top: y, width: el.offsetWidth, height: el.offsetHeight };
}

// The Extensions menu opens from its button: under it, and growing out of it.
function anchorMenu() {
  const fs = parseFloat(getComputedStyle(mock).fontSize) || 1;
  const b = offsetIn($('m-ext'), mock), w = menu.offsetWidth, W = mock.clientWidth, m = 0.6 * fs;
  const ideal = LAYOUT === 'sidebar' ? b.left - 0.9 * fs : b.left + b.width + 0.4 * fs - w;
  const left = Math.min(Math.max(ideal, m), W - w - m);
  menu.style.left = left / fs + 'em';
  menu.style.top = (b.top + b.height + 0.5 * fs) / fs + 'em';
  menu.style.transformOrigin = `${(b.left + b.width / 2 - left) / fs}em 0`;
}

/* ---------- the demo scenes ---------- */
let seq = 0; // bumps whenever a step starts, so an older step's animation stops early
const TITLE = 'City council approves protected bike lanes on four downtown streets';

function setPage(doc) {
  swapText($('m-tab-title'), doc ? 'Class chronicle' : 'Example Daily');
  swapText($('m-address'), doc ? 'docs.google.com/document/d/class-chronicle' : 'exampledaily.com/local/protected-bike-lanes');
}

// Quotely's message changes its words in place, and the pill eases to its new length with its
// highlight around it.
function setToast(state, text) {
  const toast = $('s-toast'), msg = $('s-msg');
  toast.classList.toggle('busy', state === 'busy');
  toast.classList.toggle('done', state === 'done');
  const w0 = toast.offsetWidth;
  msg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: EASE, fill: 'forwards' }).finished.then((a) => {
    msg.textContent = text;
    const w1 = toast.offsetWidth;
    a.cancel();
    // The highlight grows with the pill, on the same spring and clock, measured at the new size.
    if (cur && list[i]?.target === 's-toast') { cur.r = targetRect(list[i]); setRing(cur.r); relayout(); }
    if (!reducedMotion()) toast.animate([{ width: w0 + 'px' }, { width: w1 + 'px' }], { duration: 600, easing: SPRING });
    msg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, delay: reducedMotion() ? 0 : 160, easing: EASE, fill: 'backwards' });
  }).catch(() => {});
}
function resetToast() {
  const toast = $('s-toast');
  toast.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  toast.classList.add('busy');
  toast.classList.remove('done');
  $('s-msg').textContent = 'Adding to Local';
}

// The drawing for a step, set at once: which page, which overlays, the menu open or not.
function setScene(step) {
  const on = new Set(step.mock || []);
  if (pinnedNow) on.add('pinned');
  if (['keys', 'toast', 'doc'].includes(step.scene)) on.add(step.scene);
  setPage(step.scene === 'doc');
  if (step.scene === 'toast') resetToast();
  $('s-keys').querySelectorAll('.s-key').forEach((k) => k.classList.remove('down'));
  mock.className = ['mock', LAYOUT, ...on].join(' ');
  if (on.has('menu')) anchorMenu();
}

// Then the step's moment plays out: the keys going down, the message arriving, the new line
// landing in the doc.
async function playMoment(step, stale) {
  if (step.scene === 'keys') {
    await wait(520);
    const keys = $('s-keys').querySelectorAll('.s-key');
    for (const key of keys) {
      if (stale()) return;
      key.classList.add('down');
      await wait(190);
    }
    await wait(260);
    if (stale()) return;
    keys.forEach((k) => k.classList.remove('down'));
    await wait(200);
  } else if (step.scene === 'toast') {
    await wait(1300);
    if (stale()) return;
    setToast('done', `Added to Local / State · ${TITLE}`);
    await wait(800); // the words fade (140ms), then the pill grows (600ms); unfold once it has settled
  } else if (step.scene === 'doc') {
    await wait(700);
    if (stale()) return;
    mock.classList.add('doc-added');
    await wait(650);
  } else {
    await wait(step.scene === 'find' ? 620 : 460);
  }
}

/* ---------- the highlight and the step box ---------- */
function targetRect(step) {
  const el = $(step.target), pad = step.pad ?? 8;
  const b = offsetIn(el, frame);
  const rect = { left: b.left - pad, top: b.top - pad, width: b.width + pad * 2, height: b.height + pad * 2 };
  // The ring follows the shape it surrounds: round for the message's pill, softly square otherwise.
  const own = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  return { ...rect, radius: Math.min(rect.height / 2, Math.max(12, own + pad)) };
}

function setRing(r) {
  Object.assign(ring.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: r.radius + 'px' });
}
// The first time, the ring closes in on its target from a little wider, like a lens focusing.
// After that it glides from one target to the next.
function showRing(r, fresh) {
  if (fresh) {
    ring.style.transition = 'none';
    setRing({ left: r.left - 28, top: r.top - 28, width: r.width + 56, height: r.height + 56, radius: r.radius + 28 });
    void ring.offsetWidth;
    ring.style.transition = '';
  }
  setRing(r);
  ring.classList.add('on');
}

// The box. While a scene plays it is folded to its title; when the scene is over it unfolds to
// the explanation and buttons. Its height and place change together on the same spring, so a box
// above the highlight grows upward and its pointer stays put.
let expanded = false;
let cur = null; // the step on screen: its highlight and where its box goes
let side = '';
let arrowSeq = 0;

function setSide(next) {
  if (next === side) return;
  const prev = side;
  side = next;
  const apply = () => {
    callout.classList.toggle('above', next === 'above');
    callout.classList.toggle('side', next === 'side');
  };
  if (!prev || !callout.classList.contains('on') || reducedMotion()) { apply(); return; }
  // The pointer swaps edges while hidden: out, across, and back in once the box has moved.
  const t = ++arrowSeq;
  const out = arrow.animate([{ opacity: getComputedStyle(arrow).opacity }, { opacity: 0 }], { duration: 110, easing: EASE, fill: 'forwards' });
  out.finished.then(() => {
    if (t === arrowSeq) {
      apply();
      if (next !== 'side') arrow.animate([{ opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1 }], { duration: 420, delay: 160, easing: SPRING, fill: 'backwards' });
    }
    out.cancel();
  }).catch(() => {});
}

function layoutBox(r, place) {
  const cs = getComputedStyle(callout);
  const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const headH = head.offsetHeight, moreH = more.offsetHeight;
  const innerH = headH + (expanded ? moreH : 0);
  inner.style.height = innerH + 'px';
  const now = pad + innerH, full = pad + headH + moreH;
  const W = frame.clientWidth, H = frame.clientHeight, cw = callout.offsetWidth, gap = 18, m = 16;
  // The side is chosen for the unfolded box, so it doesn't jump sides when it unfolds.
  const below = r.top + r.height + gap;
  let s;
  if (place !== 'above' && below + full <= H - m) s = 'below';
  else if (r.top - gap - full >= m) s = 'above';
  else if (below + full <= H - m) s = 'below';
  else s = 'side';
  const top = s === 'below' ? below : s === 'above' ? r.top - gap - now : Math.max(m, H - full - m);
  const cx = r.left + r.width / 2;
  const left = Math.min(Math.max(cx - cw / 2, m), W - cw - m);
  callout.style.top = top + 'px';
  callout.style.left = left + 'px';
  callout.style.setProperty('--arrow-x', Math.min(Math.max(cx - left, 26), cw - 26) + 'px');
  setSide(s);
}
const relayout = () => { if (cur) layoutBox(cur.r, cur.place); };

// The first time, the box grows out of its pointer, at the highlight.
function appear() {
  callout.classList.add('fresh');
  relayout();
  void callout.offsetWidth;
  callout.classList.remove('fresh');
  requestAnimationFrame(() => { if (!ending) callout.classList.add('on'); });
}

function setHead(step, n) {
  $('co-count').textContent = `${n + 1} of ${list.length}`;
  $('co-title').textContent = step.title;
  $('co-title').classList.toggle('done', !!step.done);
}
// The title slides out the way you're going (dir 1 forward, -1 back) and the next one in from the
// other side, while the box carries on moving.
let headSeq = 0;
function swapHead(step, n, dir) {
  if (!callout.classList.contains('on') || reducedMotion()) { setHead(step, n); relayout(); return; }
  const t = ++headSeq, dx = dir * 12;
  const out = head.animate([{ opacity: getComputedStyle(head).opacity }, { opacity: 0, translate: `${-dx}px 0` }],
    { duration: 130, easing: EASE, fill: 'forwards' });
  out.finished.then(() => {
    if (t === headSeq) {
      setHead(step, n);
      relayout();
      head.animate([{ opacity: 0, translate: `${dx}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 460, easing: SPRING, fill: 'backwards' });
    }
    out.cancel();
  }).catch(() => {});
}

function setBody(step) {
  $('co-body').innerHTML = typeof step.body === 'function' ? step.body() : step.body;
  $('back').hidden = i === 0;
  $('next').textContent = step.next || 'Next';
}
function setDots() {
  $('co-dots').querySelectorAll('i').forEach((d, n) => d.classList.toggle('on', n === i));
}

/* ---------- moving between steps ---------- */
// Nothing waits for anything: Next, Back and the arrow keys work at any moment, and whatever is
// moving carries on from where it is to the new place.
let i = -1; // -1 is the welcome

async function goTo(n, dir) {
  if (ending) return;
  const token = ++seq;
  const stale = () => token !== seq || ending;
  const step = list[n];
  i = n;

  if (callout.classList.contains('on') && reducedMotion()) {
    // Reduced motion: the box and highlight fade out, and back in at the new place.
    callout.classList.remove('on');
    ring.classList.remove('on');
    await wait(200);
    if (stale()) return;
  }
  const gliding = callout.classList.contains('on');

  // The box folds to its title while the scene plays.
  expanded = false;
  callout.classList.add('collapsed');
  setDots();
  setScene(step);
  if (gliding) swapHead(step, n, dir);
  else { setHead(step, n); setBody(step); }
  await nextFrame();
  if (stale()) return;

  // The highlight moves to what this step is about, and the box goes along with it.
  cur = { r: targetRect(step), place: step.place };
  ring.classList.add('playing');
  showRing(cur.r, !gliding);
  if (gliding) relayout(); else appear();
  if (gliding) {
    // The old explanation has faded by now; the new one goes in, still folded away.
    await wait(140);
    if (stale()) return;
    setBody(step);
    relayout();
  }

  await playMoment(step, stale);
  if (stale()) return;

  // Then the box unfolds, and the rest of the page dims a little more.
  cur.r = targetRect(step);
  setRing(cur.r);
  expanded = true;
  callout.classList.remove('collapsed');
  ring.classList.remove('playing');
  relayout();
  callout.focus({ preventScroll: true });
}

function go(d) {
  if (ending || i < 0) return;
  const n = i + d;
  if (n < 0) return;
  if (n >= list.length) { finish(); return; }
  goTo(n, d);
}

// Pinning while the find steps are showing: the drawing pins too, and the tour says so.
let pinTimer = 0;
function watchPinning() {
  pinTimer = setInterval(async () => {
    if (ending || i < DEMO.length) return;
    if (!['m-ext', 'm-pin'].includes(list[i]?.target)) return;
    if (!(await isPinned())) return;
    clearInterval(pinTimer);
    pinnedNow = true;
    list = [...list.slice(0, i + 1), FIND.pinned()];
    $('co-dots').innerHTML = list.map(() => '<i></i>').join('');
    goTo(i + 1, 1);
  }, 800);
}

/* ---------- the welcome ---------- */
// "Quotely" arrives letter by letter: each one rises out of a soft blur while the word's spacing
// settles tighter; each letter carries a step of the icon's blue-to-orange and glows once it lands.
function buildTitle() {
  const word = $('title-word');
  const text = word.textContent;
  word.innerHTML = [...text].map((c, n) => `<span class="tl" style="--n:${n}">${c}</span>`).join('');
  // Buttons arrive as the last letter lands.
  return reducedMotion() ? 0 : 450 + (text.length - 1) * 60 + 500;
}

// Get started: the glass melts away while the demo behind it settles forward into place, and the
// first step comes in as it lands.
let ready = false, starting = false, stopCursor = () => {};
async function start() {
  if (!ready || starting || ending) return;
  starting = true;
  const glass = $('glass');
  glass.classList.add('leaving');
  stopCursor();
  document.body.classList.add('staged');
  await wait(reducedMotion() ? 120 : 360);
  goTo(0, 1);
  await wait(400);
  glass.hidden = true;
}

/* ---------- the end ---------- */
// Everything recedes together (the demo eases back and fades), then the window closes.
let ending = false;
async function finish() {
  if (ending) return;
  ending = true;
  seq++;
  clearInterval(pinTimer);
  chrome.storage.sync.set({ tourSeen: true }).catch(() => {});
  document.body.classList.add('out');
  $('glass').classList.add('leaving');
  await wait(420);
  // The background script closes this window (or tab) and takes the person back to theirs.
  chrome.runtime.sendMessage({ type: 'tour-finished' }).catch(() => {});
  setTimeout(() => window.close(), 1200); // in case it was opened some other way
}

/* ---------- keyboard and setup ---------- */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); finish(); return; }
  if (i < 0) {
    if (e.key === 'Enter' && document.activeElement === $('glass')) { e.preventDefault(); start(); }
    return;
  }
  if ((e.key === 'Enter' && document.activeElement === callout) || e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); go(-1); }
});
addEventListener('resize', () => {
  if (i < 0 || !cur) return;
  cur.r = targetRect(list[i]);
  setRing(cur.r);
  relayout();
});
$('start').addEventListener('click', start);
$('skip-welcome').addEventListener('click', finish);
$('skip').addEventListener('click', finish);
$('next').addEventListener('click', () => go(1));
$('back').addEventListener('click', () => go(-1));

(async function init() {
  // The title starts arriving straight away; the rest loads while it does.
  const glass = $('glass');
  const afterHello = buildTitle();
  glass.style.setProperty('--after-hello', afterHello + 'ms');
  // The sunset tilts with the pointer and the letters part for it; both settle back on Get started.
  stopCursor = startCursor({ letters: [...glass.querySelectorAll('.tl')], reduced: reducedMotion() });
  glass.focus({ preventScroll: true });
  requestAnimationFrame(() => glass.classList.add('in'));

  const [s, layout, pinned] = await Promise.all([
    chrome.storage.sync.get(['webAppUrl', 'classCode', 'customKeys']).catch(() => ({})),
    readLayout(),
    isPinned(),
  ]);
  LAYOUT = layout;
  if (LAYOUT === 'sidebar') useSidebar();
  connected = !!(s.webAppUrl && s.classCode);
  pinnedNow = pinned;
  await loadShortcuts(s.customKeys || {});
  buildList(pinnedNow);
  watchPinning();
  mock.className = ['mock', LAYOUT, ...(pinnedNow ? ['pinned'] : [])].join(' ');
  ready = true;
})();

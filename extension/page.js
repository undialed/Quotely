// Functions that run inside the article's tab via chrome.scripting.executeScript.
// Each one must be self-contained: Chrome copies only the function's source.

/** Reads the headline, link, site name and article text from the open page. */
export function extractArticle() {
  const meta = (...names) => {
    for (const n of names) {
      const el = document.querySelector(`meta[property="${n}"], meta[name="${n}"]`);
      const v = el && el.getAttribute('content');
      if (v && v.trim()) return v.trim();
    }
    return '';
  };
  let title = meta('og:title', 'twitter:title', 'parsely-title', 'sailthru.title');
  if (!title) {
    const h1 = document.querySelector('article h1, main h1, h1');
    title = h1 ? h1.innerText.trim() : '';
  }
  if (!title) title = document.title || '';

  const root = document.querySelector('article') || document.querySelector('main') || document.body;
  let text = '';
  if (root) {
    const paras = Array.from(root.querySelectorAll('p'))
      .map((p) => (p.innerText || '').trim())
      .filter((t) => t.length > 40);
    text = paras.join('\n');
    if (text.length < 600) text = (root.innerText || '').trim();
  }
  text = text.replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').slice(0, 20000);

  return {
    title: title.replace(/\s+/g, ' ').trim(),
    url: location.href,
    siteName: meta('og:site_name', 'application-name'),
    text
  };
}

/**
 * Shows a small pill at the bottom of the page. `state` is "busy", "done" or "error".
 * Runs in the page, so it uses a shadow root to stay clear of the site's CSS.
 */
export function showToast(state, message, colors, fontData) {
  const ID = 'news-chronicle-toast-host';
  const FONT = 'Quotely Instrument Serif'; // a name no site uses, so the page's own fonts are untouched
  if (fontData && ![...document.fonts].some((f) => f.family === FONT)) {
    try {
      const bytes = Uint8Array.from(atob(fontData), (c) => c.charCodeAt(0));
      const face = new FontFace(FONT, bytes.buffer);
      document.fonts.add(face);
      face.load().catch(() => {});
    } catch {
      // The page's security policy can block fonts; the note falls back to Georgia.
    }
  }
  let host = document.getElementById(ID);
  if (!host) {
    host = document.createElement('div');
    host.id = ID;
    host.style.cssText = 'all:initial;position:fixed;left:0;right:0;bottom:24px;z-index:2147483647;display:flex;justify-content:center;pointer-events:none;';
    host.attachShadow({ mode: 'open' });
    document.documentElement.appendChild(host);
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = host.shadowRoot;
  // If the pill is already up (for example "Adding…"), it stays put: only its words and dot change,
  // so it doesn't blink out and slide in again when the article lands.
  // A pill that is fading out turns around from wherever it is, instead of vanishing first.
  clearTimeout(window.__newsChronicleToastHide);
  let pill = root.querySelector('.pill');
  const fresh = !pill;
  if (fresh) {
    root.innerHTML = '';
    const style = document.createElement('style');
    style.textContent = `
      .pill { display:inline-flex; align-items:center; gap:10px; max-width:min(560px, calc(100vw - 40px));
        padding:12px 24px; border-radius:999px; background:var(--bg); color:var(--fg);
        font:400 17px/1.4 "${FONT}", "Instrument Serif", Georgia, serif; -webkit-text-stroke-width:0.01em;
        font-variant-numeric:tabular-nums; box-shadow:0 8px 24px rgb(17 17 17 / 0.06);
        transform:translateY(${reduce ? 0 : 8}px); opacity:0;
        transition:transform 220ms cubic-bezier(0.2,0,0,1), opacity 220ms cubic-bezier(0.2,0,0,1); }
      .pill.in { transform:none; opacity:1; }
      .pill:not(.in) { transition-duration:160ms; }
      .msg { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; transition:opacity 160ms cubic-bezier(0.2,0,0,1); }
      .msg.swap { opacity:0; }
      .dot { flex:none; position:relative; width:7px; height:7px; border-radius:50%; background:var(--dot);
        transition:background-color 200ms cubic-bezier(0.2,0,0,1); }
      /* While the article is being added, a thin ring spreads out from the still dot, like sonar. */
      ${reduce ? '' : `
      .busy .dot::after { content:''; position:absolute; inset:-1px; border-radius:50%; border:1.5px solid var(--dot);
        animation:sonar 2.2s cubic-bezier(0.1,0.5,0.3,1) infinite; }
      @keyframes sonar { 0% { transform:scale(1); opacity:0.9; } 80%, 100% { transform:scale(3.4); opacity:0; } }
      `}
    `;
    pill = document.createElement('div');
    pill.className = 'pill';
    const dot = document.createElement('span');
    dot.className = 'dot';
    const msg = document.createElement('span');
    msg.className = 'msg';
    pill.append(dot, msg);
    root.append(style, pill);
  }
  pill.style.setProperty('--bg', colors.ink);
  pill.style.setProperty('--fg', colors.onInk);
  pill.style.setProperty('--dot', colors.dot);
  pill.classList.toggle('busy', state === 'busy');
  pill.setAttribute('role', state === 'error' ? 'alert' : 'status');
  const msg = pill.querySelector('.msg');
  if (fresh || reduce) msg.textContent = message;
  else if (msg.textContent !== message) {
    // A quick fade swaps the words in place.
    msg.classList.add('swap');
    clearTimeout(window.__newsChronicleToastSwap);
    window.__newsChronicleToastSwap = setTimeout(() => { msg.textContent = message; msg.classList.remove('swap'); }, 160);
  }
  if (fresh) requestAnimationFrame(() => requestAnimationFrame(() => pill.classList.add('in')));
  else pill.classList.add('in');

  clearTimeout(window.__newsChronicleToastTimer);
  if (state !== 'busy') {
    window.__newsChronicleToastTimer = setTimeout(() => {
      pill.classList.remove('in');
      window.__newsChronicleToastHide = setTimeout(() => host.remove(), 180);
    }, state === 'error' ? 6000 : 3200);
  }
}

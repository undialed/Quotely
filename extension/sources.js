// Turns a link into the short source name the class uses in the chronicle, e.g. "(NYT)".

const SOURCES = [
  ['nytimes.com', 'NYT', 'The New York Times', 'New York Times'],
  ['apnews.com', 'AP', 'AP News', 'Associated Press'],
  ['bbc.com', 'BBC', 'BBC News'],
  ['bbc.co.uk', 'BBC', 'BBC News'],
  ['cnn.com', 'CNN'],
  ['reuters.com', 'Reuters'],
  ['theguardian.com', 'The Guardian', 'Guardian'],
  ['npr.org', 'NPR'],
  ['washingtonpost.com', 'The Washington Post', 'Washington Post'],
  ['wsj.com', 'WSJ', 'The Wall Street Journal', 'Wall Street Journal'],
  ['cbsnews.com', 'CBS', 'CBS News'],
  ['nbcnews.com', 'NBC News'],
  ['abcnews.go.com', 'ABC', 'ABC News'],
  ['foxnews.com', 'Fox News'],
  ['politico.com', 'Politico', 'POLITICO'],
  ['axios.com', 'Axios'],
  ['thehill.com', 'The Hill'],
  ['economist.com', 'The Economist'],
  ['ft.com', 'FT', 'Financial Times'],
  ['aljazeera.com', 'Al Jazeera'],
  ['dw.com', 'DW'],
  ['france24.com', 'France 24'],
  ['scmp.com', 'SCMP', 'South China Morning Post'],
  ['kyivpost.com', 'Kyiv Post'],
  ['nature.com', 'Nature'],
  ['scientificamerican.com', 'Sci Am', 'Scientific American'],
  ['latimes.com', 'LA Times', 'Los Angeles Times'],
  ['calmatters.org', 'CalMatters'],
  ['goodnewsnetwork.org', 'Good News Network'],
  ['positive.news', 'Positive News'],
  ['cnbc.com', 'CNBC'],
  ['bloomberg.com', 'Bloomberg'],
  ['usatoday.com', 'USA Today'],
  ['time.com', 'TIME', 'Time'],
  ['theatlantic.com', 'The Atlantic'],
  ['newyorker.com', 'The New Yorker'],
  ['vox.com', 'Vox'],
  ['pbs.org', 'PBS', 'PBS News'],
  ['msnbc.com', 'MSNBC'],
  ['ms.now', 'MSNBC', 'MS NOW'],
  ['laist.com', 'LAist'],
  ['independent.co.uk', 'The Independent'],
  ['lemonde.fr', 'Le Monde'],
  ['elpais.com', 'El País', 'EL PAÍS'],
  ['timesofindia.indiatimes.com', 'Times of India', 'The Times of India'],
  ['hindustantimes.com', 'Hindustan Times'],
  ['haaretz.com', 'Haaretz'],
  ['jpost.com', 'Jerusalem Post', 'The Jerusalem Post'],
  ['foreignpolicy.com', 'FP', 'Foreign Policy'],
  ['foreignaffairs.com', 'Foreign Affairs'],
  ['finance.yahoo.com', 'Yahoo Finance'],
  ['yahoo.com', 'Yahoo News'],
  ['news.sky.com', 'Sky News'],
  ['propublica.org', 'ProPublica'],
  ['semafor.com', 'Semafor'],
  ['thetimes.com', 'The Times'],
  ['telegraph.co.uk', 'The Telegraph'],
  ['euronews.com', 'Euronews'],
  ['japantimes.co.jp', 'The Japan Times'],
  ['abc.net.au', 'ABC (Aus)', 'ABC News'],
  ['cbc.ca', 'CBC', 'CBC News'],
  ['nasa.gov', 'NASA']
].sort((a, b) => b[0].length - a[0].length);

export function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function lookup(host) {
  return SOURCES.find(([domain]) => host === domain || host.endsWith('.' + domain));
}

export function sourceFor(url, siteName) {
  const host = hostOf(url);
  const hit = lookup(host);
  if (hit) return hit[1];
  const name = (siteName || '').replace(/\s+/g, ' ').trim();
  if (name && name.length <= 30) return name;
  return host;
}

const SEPARATORS = [' | ', ' - ', ' — ', ' – ', ' :: ', ' · '];

/** Drops a trailing " - The New York Times" style suffix when it names the site. */
export function cleanTitle(title, url, siteName) {
  let t = (title || '').replace(/\s+/g, ' ').trim();
  const host = hostOf(url);
  const hit = lookup(host);
  const names = new Set([siteName, ...(hit ? hit.slice(1) : [])]
    .filter(Boolean)
    .map((n) => n.toLowerCase().trim()));
  const hostWord = host.split('.').slice(-2, -1)[0] || '';
  for (let pass = 0; pass < 2; pass++) {
    let cut = -1;
    let sepLen = 0;
    for (const sep of SEPARATORS) {
      const i = t.lastIndexOf(sep);
      if (i > cut) { cut = i; sepLen = sep.length; }
    }
    if (cut < 1) break;
    const suffix = t.slice(cut + sepLen).trim().toLowerCase();
    const squashed = suffix.replace(/[^a-z0-9]/g, '');
    const namesSite = names.has(suffix) || (hostWord.length > 2 && squashed === hostWord.replace(/[^a-z0-9]/g, ''));
    if (!namesSite || suffix.length > 40) break;
    t = t.slice(0, cut).trim();
  }
  return t;
}

const TRACKING = /^(utm_|guce_|guccounter$|fbclid$|gclid$|mc_cid$|mc_eid$|smid$|campaign_id$|emc$|instance_id$|nl$|nlt$|regi_id$|segment_id$|user_id$|cmpid$|ocid$|taid$|ito$)/i;

/** Removes tracking parameters and the #fragment so the doc gets a clean link. */
export function cleanUrl(url) {
  try {
    const u = new URL(url);
    [...u.searchParams.keys()].forEach((k) => { if (TRACKING.test(k)) u.searchParams.delete(k); });
    u.hash = '';
    return u.toString();
  } catch {
    return url;
  }
}

// Pages that are never news articles. The shortcut acts on the tab in front, so pressing it
// while the chronicle doc is open would otherwise add the doc itself.
const GOOGLE_TOOLS = /^(docs|drive|sheets|slides|forms|script|sites|classroom|mail|calendar|accounts)\.google\.com$/;

/** Returns why a URL cannot be added, or '' when it looks like it could be an article. */
export function notArticleReason(url) {
  let u;
  try { u = new URL(url); } catch { return 'Open a news article first. This page cannot be added.'; }
  if (!/^https?:$/.test(u.protocol)) return 'Open a news article first. This page cannot be added.';
  const host = u.hostname.toLowerCase();
  if (GOOGLE_TOOLS.test(host) || host.endsWith('.googleusercontent.com')) {
    return 'This is a Google page, not an article. Click the article’s tab, then press the shortcut there.';
  }
  if (/^(www\.)?(google|bing)\.[a-z.]+$/.test(host) && /^\/(search|webhp)?$/.test(u.pathname)) {
    return 'This is a search page. Open the article first, then press the shortcut.';
  }
  return '';
}

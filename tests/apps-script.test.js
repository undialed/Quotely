// Runs the Apps Script files in Node with small fakes for the Google services.
//   node tests/apps-script.test.js            uses a built-in sample doc
//   DOC_JSON=path node tests/apps-script.test.js   also checks a real Docs API export
//     (a file shaped like {"revisionId": "...", "body": {"content": [...]}})
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..', 'apps-script');
let failures = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); } catch (e) { failures++; console.log('FAIL ' + name + '\n     ' + (e.stack || e)); }
}

/* ---------- a tiny Docs-shaped document builder ---------- */
const BLUE = { color: { rgbColor: { red: 0.06666667, green: 0.33333334, blue: 0.8 } } };
function buildDoc(lines) {
  // lines: strings, or arrays of runs [{text, bold, link}]
  const content = [{ endIndex: 1, sectionBreak: {} }];
  let i = 1;
  for (const line of lines) {
    const runs = typeof line === 'string' ? [{ text: line }] : line;
    const start = i;
    const elements = [];
    runs.forEach((r, k) => {
      const text = r.text + (k === runs.length - 1 ? '\n' : '');
      const style = {};
      if (r.bold) style.bold = true;
      if (r.link) { style.link = { url: r.link }; style.underline = true; style.foregroundColor = BLUE; }
      elements.push({ startIndex: i, endIndex: i + text.length, textRun: { content: text, textStyle: style } });
      i += text.length;
    });
    content.push({ startIndex: start, endIndex: i, paragraph: { elements, paragraphStyle: { namedStyleType: 'NORMAL_TEXT' } } });
  }
  return content;
}

const SAMPLE = buildDoc([
  [{ text: 'Example High School', bold: true }],
  [{ text: 'Instructions:', bold: true }, { text: ' see ' }, { text: 'guidelines', link: 'https://docs.google.com/x' }],
  '',
  [{ text: 'December', bold: true }],
  [{ text: 'Friday, December 11, 2026', bold: true }],
  '',
  [{ text: 'International:', bold: true }],
  [{ text: 'What happened in Israel?' }],
  [{ text: 'Gadi Eisenkot becomes prime minister', link: 'https://www.dw.com/en/a?utm_source=x' }, { text: ' (DW)' }],
  '',
  [{ text: 'National:', bold: true }],
  [{ text: 'Senate advances funding bill', link: 'https://www.theguardian.com/b' }, { text: ' (The Guardian)' }],
  '',
  [{ text: 'Local / State:', bold: true }],
  '',
  '',
  [{ text: 'Thursday, December 10, 2026', bold: true }],
  [{ text: 'International:', bold: true }],
  [{ text: 'Jaguar reserve in Brazil', link: 'https://www.reuters.com/c' }, { text: '(Reuters)' }]
]);


/* ---------- a fake DocumentApp backed by a paragraph model ---------- */
// Model: paragraphs [{ type, attrs, mark: {}, children: [{ type: 'TEXT', chars: [{ ch, st }] } | { type: 'RICH_LINK', url, title } | { type: 'INLINE_IMAGE' }] }]
const ET = { PARAGRAPH: 'PARAGRAPH', LIST_ITEM: 'LIST_ITEM', TEXT: 'TEXT', RICH_LINK: 'RICH_LINK', INLINE_IMAGE: 'INLINE_IMAGE', TABLE: 'TABLE', EQUATION: 'EQUATION' };
const ATTR = {};
['HEADING', 'HORIZONTAL_ALIGNMENT', 'LINE_SPACING', 'SPACING_BEFORE', 'SPACING_AFTER', 'INDENT_START', 'INDENT_END',
  'INDENT_FIRST_LINE', 'LEFT_TO_RIGHT', 'FONT_SIZE', 'BOLD', 'LINK_URL'].forEach((k) => { ATTR[k] = k; });
const hex = (fg) => { const c = fg && fg.color && fg.color.rgbColor; if (!c) return null;
  return '#' + [c.red, c.green, c.blue].map((v) => Math.round((v || 0) * 255).toString(16).padStart(2, '0')).join(''); };

function modelFromDocs(content) {
  const paras = [];
  for (const el of content) {
    if (!el.paragraph) continue;
    const children = [];
    let text = null;
    for (const pe of el.paragraph.elements) {
      if (pe.textRun) {
        const st = pe.textRun.textStyle || {};
        for (const ch of pe.textRun.content) {
          if (ch === '\n') continue;
          if (!text) { text = { type: ET.TEXT, chars: [] }; children.push(text); }
          text.chars.push({ ch, st: { bold: !!st.bold, link: (st.link && st.link.url) || null, underline: !!st.underline,
            color: hex(st.foregroundColor), size: (st.fontSize && st.fontSize.magnitude) || null, bg: null } });
        }
      } else {
        text = null;
        if (pe.richLink) children.push({ type: ET.RICH_LINK, url: pe.richLink.richLinkProperties.uri, title: pe.richLink.richLinkProperties.title });
        else children.push({ type: ET.INLINE_IMAGE });
      }
    }
    paras.push({ type: el.paragraph.bullet ? ET.LIST_ITEM : ET.PARAGRAPH, attrs: { LINE_SPACING: 1, HEADING: 'NORMAL' }, mark: {}, children });
  }
  return paras;
}

function fakeDocumentApp(model, log) {
  const plainStyle = () => ({ bold: false, link: null, underline: false, color: null, size: null, bg: null });
  function textApi(node) {
    const set = (key) => (a, b, v) => { assert.ok(a >= 0 && b < node.chars.length && a <= b, 'range ' + a + '-' + b); for (let i = a; i <= b; i++) node.chars[i].st[key] = v; };
    // Like the real doc: removing a link (or setting a null/black colour) leaves an empty colour
    // that the editor draws in blue. The code must never do either on new text.
    const setLink = (a, b, v) => { set('link')(a, b, v); if (v === null) set('color')(a, b, 'EMPTY'); };
    const setColor = (a, b, v) => set('color')(a, b, v === null || v === '#000000' ? 'EMPTY' : v);
    return {
      getType: () => ET.TEXT, asText() { return this },
      getText: () => node.chars.map((c) => c.ch).join(''),
      getTextAttributeIndices: () => node.chars.reduce((acc, c, i) => {
        if (i === 0 || JSON.stringify(c.st) !== JSON.stringify(node.chars[i - 1].st)) acc.push(i); return acc; }, []),
      isBold: (i) => node.chars[i].st.bold,
      getLinkUrl: (i) => node.chars[i].st.link,
      setFontSize: set('size'), setBold: set('bold'), setLinkUrl: setLink, setUnderline: set('underline'),
      setForegroundColor: setColor, setBackgroundColor: set('bg'), setItalic() {}, setStrikethrough() {}
    };
  }
  function paraApi(p) {
    return {
      _p: p,
      getType: () => p.type,
      getNumChildren: () => p.children.length,
      getChild: (j) => { const c = p.children[j];
        if (c.type === ET.TEXT) return textApi(c);
        if (c.type === ET.RICH_LINK) return { getType: () => ET.RICH_LINK, getUrl: () => c.url, getTitle: () => c.title };
        return { getType: () => c.type }; },
      getAttributes: () => ({ ...p.attrs, FONT_SIZE: null, BOLD: null }),
      setAttributes: (a) => { for (const k of Object.keys(a)) {
        if (k === 'FONT_SIZE') { p.mark.size = a[k]; p.children.forEach((c) => c.chars && c.chars.forEach((ch) => { ch.st.size = a[k]; })); }
        else { assert.ok(ATTR[k] && k !== 'BOLD' && k !== 'LINK_URL', 'unexpected attribute ' + k); p.attrs[k] = a[k]; } } },
      setLineSpacing: (v) => { p.attrs.LINE_SPACING = v; log.lineSpacing = (log.lineSpacing || 0) + 1; },
      setSpacingBefore: (v) => { p.attrs.SPACING_BEFORE = v; }, setSpacingAfter: (v) => { p.attrs.SPACING_AFTER = v; },
      editAsText: () => { let t = p.children.find((c) => c.type === ET.TEXT);
        if (!t) { t = { type: ET.TEXT, chars: [] }; p.children.push(t); } return textApi(t); }
    };
  }
  const body = {
    getNumChildren: () => model.length,
    getChild: (i) => paraApi(model[i]),
    getChildIndex: (el) => { const i = model.indexOf(el._p); assert.ok(i >= 0); return i; },
    insertParagraph: (i, text) => {
      const p = { type: ET.PARAGRAPH, attrs: {}, mark: {}, children: text ? [{ type: ET.TEXT, chars: [...text].map((ch) => ({ ch, st: plainStyle() })) }] : [] };
      model.splice(i, 0, p); log.inserted++; return paraApi(p);
    }
  };
  return {
    ElementType: ET, Attribute: ATTR,
    openById: (id) => { assert.strictEqual(id, 'DOC'); log.opened++; return { getName: () => 'TEST chronicle', getBody: () => body, saveAndClose: () => { log.saved++; } }; }
  };
}

const paraText = (p) => p.children.map((c) => (c.type === ET.TEXT ? c.chars.map((x) => x.ch).join('') : '￼')).join('');
const lineIndex = (model, prefix) => model.findIndex((p) => paraText(p).startsWith(prefix));
const runsOf = (p) => { const t = p.children.find((c) => c.type === ET.TEXT); const out = [];
  t.chars.forEach((c) => { const k = JSON.stringify(c.st); const last = out[out.length - 1];
    if (last && last.k === k) last.text += c.ch; else out.push({ k, text: c.ch, ...c.st }); });
  return out.map(({ k, bg, ...r }) => { assert.strictEqual(bg, null); return r; }); };

/* ---------- fake Google services ---------- */
function makeEnv(content, opts = {}) {
  const store = { props: { DOC_ID: 'DOC', CLASS_CODE: 'abc123', SHEET_ID: 'SHEET', ANTHROPIC_API_KEY: opts.noKey ? '' : 'k' }, fetches: [], cache: {},
    model: modelFromDocs(content), log: { opened: 0, saved: 0, inserted: 0 } };
  const sheets = {
    Articles: [['Key', 'URL', 'Title', 'Summary', 'Basis', 'Updated']],
    Days: [['Date', 'Hash', 'Summary', 'Updated']]
  };
  function sheet(name) {
    const rows = sheets[name];
    return {
      getLastRow: () => rows.length,
      getRange: (r, c, nr, nc) => ({
        getValues: () => rows.slice(r - 1, r - 1 + nr).map((row) => row.slice(c - 1, c - 1 + nc)),
        setValues: (vals) => { vals.forEach((v, k) => { rows[r - 1 + k] = v.slice(); }); }
      }),
      setFrozenRows() {}, setName() {}
    };
  }
  const tz = 'America/Los_Angeles';
  const sandbox = {
    console,
    Logger: { log: () => {} },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => store.props[k] || null,
      setProperty: (k, v) => { store.props[k] = v; },
      getProperties: () => ({ ...store.props })
    }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
    CacheService: { getScriptCache: () => ({
      get: (k) => store.cache[k] || null, put: (k, v) => { store.cache[k] = v; }, remove: (k) => { delete store.cache[k]; }
    }) },
    Session: { getActiveUser: () => ({ getEmail: () => 'owner@example.org' }), getEffectiveUser: () => ({ getEmail: () => 'owner@example.org' }) },
    Utilities: {
      formatDate: (d, zone, fmt) => {
        assert.strictEqual(zone, tz);
        const now = opts.now || d;
        const get = (o) => new Intl.DateTimeFormat('en-US', { timeZone: zone, ...o }).format(now);
        if (fmt === 'yyyy-MM-dd') {
          const p = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
          return p;
        }
        if (fmt === 'EEEE, MMMM d, yyyy') return get({ weekday: 'long' }) + ', ' + get({ month: 'long' }) + ' ' + get({ day: 'numeric' }) + ', ' + get({ year: 'numeric' });
        if (fmt === 'MMMM') return get({ month: 'long' });
        throw new Error('unexpected format ' + fmt);
      },
      getUuid: () => '1234-5678-9abc-def0'
    },
    // The Docs API is too slow on the real doc (20-40 s per read), so the code must not use it.
    Docs: new Proxy({}, { get: () => { throw new Error('Docs API should not be used'); } }),
    DocumentApp: fakeDocumentApp(store.model, store.log),
    SpreadsheetApp: { openById: () => ({ getSheetByName: (n) => sheet(n), getUrl: () => 'https://sheet', getId: () => 'SHEET' }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => ({ body: s }), body: s }) },
    HtmlService: { createHtmlOutputFromFile: () => ({ setTitle() { return this; }, addMetaTag() { return this; } }) },
    UrlFetchApp: { fetch: (url, o) => {
      store.fetches.push({ url, o });
      if (url.indexOf('api.anthropic.com') >= 0) {
        const body = JSON.parse(o.payload);
        assert.strictEqual(body.model, 'claude-opus-5-5');
        assert.strictEqual(o.headers['anthropic-version'], '2026-10-21');
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '  A short note.\nSecond line. ' }] }) };
      }
      const html = '<html><head><meta property="og:description" content="Desc &amp; more"></head><body>' +
        '<p>' + 'Paragraph text that is long enough to count. '.repeat(20) + '</p></body></html>';
      return { getResponseCode: () => 200, getHeaders: () => ({ 'Content-Type': 'text/html' }), getContentText: () => html };
    } }
  };
  vm.createContext(sandbox);
  for (const f of ['Core.js', 'Store.js', 'Claude.js', 'Code.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
  }
  return { sb: sandbox, store, sheets };
}

const post = (env, body) => JSON.parse(env.sb.doPost({ postData: { contents: JSON.stringify(body) } }).body);
const DEC11 = new Date('2026-12-11T17:00:00Z');
const DEC12 = new Date('2026-12-12T17:00:00Z');

/* ---------- tests ---------- */
test('wrong class code is refused', () => {
  const env = makeEnv(SAMPLE, { now: DEC11 });
  const r = post(env, { action: 'ping', code: 'nope' });
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /class code/i);
});

test('ping returns the doc name', () => {
  const env = makeEnv(SAMPLE, { now: DEC11 });
  assert.deepStrictEqual(post(env, { action: 'ping', code: 'abc123' }), { ok: true, docName: 'TEST chronicle' });
});

// Strips what DocumentApp does not report (underline, colour, size) so the reader's output
// can be compared with a Docs API export position by position.
function docsSkeleton(content, upTo) {
  return content.filter((el) => el.paragraph && el.startIndex < upTo).map((el) => ({
    startIndex: el.startIndex, endIndex: el.endIndex,
    text: el.paragraph.elements.map((pe) => (pe.textRun ? pe.textRun.content : '￼')).join(''),
    links: el.paragraph.elements.filter((pe) => (pe.textRun && pe.textRun.textStyle && pe.textRun.textStyle.link) || pe.richLink)
      .map((pe) => [pe.startIndex, pe.endIndex - (pe.textRun && pe.textRun.content.endsWith('\n') ? 1 : 0), pe.textRun ? pe.textRun.textStyle.link.url : pe.richLink.richLinkProperties.uri])
      .filter((x) => x[1] > x[0]),
    bold: el.paragraph.elements.filter((pe) => pe.textRun && pe.textRun.textStyle && pe.textRun.textStyle.bold && pe.textRun.content.trim())
      .map((pe) => [pe.startIndex, pe.endIndex - (pe.textRun.content.endsWith('\n') ? 1 : 0)])
  }));
}
function mergeRanges(r) { const out = []; for (const [a, b, u] of r) { const l = out[out.length - 1];
  if (l && l[1] === a && l[2] === u) l[1] = b; else out.push([a, b, u]); } return out; }
function checkReader(content, maxDays) {
  const env = makeEnv(content, { now: DEC11 });
  const read = env.sb.readDocContent_(maxDays);
  const got = docsSkeleton(read.content, Infinity);
  const want = docsSkeleton(content, read.content[read.content.length - 1].endIndex);
  assert.strictEqual(got.length, want.length);
  for (let i = 0; i < got.length; i++) {
    assert.deepStrictEqual([got[i].startIndex, got[i].endIndex, got[i].text], [want[i].startIndex, want[i].endIndex, want[i].text], 'paragraph ' + i);
    assert.deepStrictEqual(mergeRanges(got[i].links), mergeRanges(want[i].links), 'links in paragraph ' + i);
    assert.deepStrictEqual(mergeRanges(got[i].bold.map((x) => [...x, 1])), mergeRanges(want[i].bold.map((x) => [...x, 1])), 'bold in paragraph ' + i);
  }
  return { env, read };
}

test('DocumentApp reader gives the same positions, links and bold as the Docs API', () => {
  const { read } = checkReader(SAMPLE, 1);
  // Stops before the second day heading.
  assert.ok(read.content.every((el) => !el.paragraph || !el.paragraph.elements[0].textRun || !el.paragraph.elements[0].textRun.content.startsWith('Thursday')));
  checkReader(SAMPLE, 10);
});

test('reader matches Docs API quirks: soft line breaks and bare-domain links', () => {
  const content = buildDoc([
    [{ text: 'Friday, December 11, 2026', bold: true }],
    [{ text: 'International:', bold: true }],
    [{ text: 'One story', link: 'https://a.com/1' }, { text: ' (A)' }, { text: ' see ' }, { text: 'a.com', link: 'a.com' }],
    [{ text: 'Two' }, { text: 'Three', link: 'https://b.com/3' }]
  ]);
  const env = makeEnv(content, { now: DEC11 });
  // DocumentApp reports a soft line break as "\r".
  const two = env.store.model[3].children[0].chars;
  two.splice(3, 0, { ch: '\r', st: { ...two[0].st } });
  const read = env.sb.readDocContent_(1);
  const p3 = read.content[4].paragraph.elements.map((e) => e.textRun.content).join('');
  assert.strictEqual(p3, 'Two\u000bThree\n');
  const links = read.content[3].paragraph.elements.filter((e) => e.textRun.textStyle.link).map((e) => e.textRun.textStyle.link.url);
  assert.strictEqual(JSON.stringify(links), JSON.stringify(['https://a.com/1', 'http://a.com']));
  assert.strictEqual(env.sb.docsLinkUrl_('#heading=h.x'), '#heading=h.x');
  assert.strictEqual(env.sb.docsLinkUrl_('mailto:a@b.com'), 'mailto:a@b.com');
});

test('adding to an existing day puts a styled line after the section\'s last line', () => {
  const env = makeEnv(SAMPLE, { now: DEC11 });
  const r = post(env, { action: 'add', code: 'abc123', section: 'national', title: 'New story', url: 'https://apnews.com/z', source: 'AP' });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.strictEqual(r.sectionLabel, 'National');
  const m = env.store.model;
  const i = lineIndex(m, 'New story');
  assert.strictEqual(paraText(m[i - 1]), 'Senate advances funding bill (The Guardian)');
  assert.strictEqual(paraText(m[i]), 'New story (AP)');
  assert.deepStrictEqual(runsOf(m[i]), [
    { text: 'New story', bold: false, link: 'https://apnews.com/z', underline: true, color: '#1155cc', size: 12 },
    { text: ' (AP)', bold: false, link: null, underline: false, color: null, size: 12 }
  ]);
  assert.deepStrictEqual(m[i].attrs, { LINE_SPACING: 1, HEADING: 'NORMAL' }, 'paragraph style copied from the line above');
  assert.strictEqual(env.store.log.saved, 1);
  assert.strictEqual(m.length, SAMPLE.length - 1 + 1);
});

test('adding to an empty section goes right after its heading', () => {
  const env = makeEnv(SAMPLE, { now: DEC11 });
  post(env, { action: 'add', code: 'abc123', section: 'local', title: 'Town story', url: 'https://example.com/a', source: 'Example Daily' });
  const m = env.store.model;
  const i = lineIndex(m, 'Town story');
  assert.strictEqual(paraText(m[i - 1]), 'Local / State:');
  assert.strictEqual(paraText(m[i]), 'Town story (Example Daily)');
});

test('two adds in a row both land in the right place', () => {
  const env = makeEnv(SAMPLE, { now: DEC11 });
  post(env, { action: 'add', code: 'abc123', section: 'international', title: 'First', url: 'https://a.com/1', source: 'A' });
  post(env, { action: 'add', code: 'abc123', section: 'international', title: 'Second', url: 'https://a.com/2', source: 'B' });
  const m = env.store.model;
  const i = lineIndex(m, 'Gadi Eisenkot');
  assert.deepStrictEqual([paraText(m[i + 1]), paraText(m[i + 2]), paraText(m[i + 3])], ['First (A)', 'Second (B)', '']);
  assert.strictEqual(paraText(m[i + 4]), 'National:');
});

test('the same link twice in a day is not added again', () => {
  const env = makeEnv(SAMPLE, { now: DEC11 });
  const r = post(env, { action: 'add', code: 'abc123', section: 'international', title: 'x', url: 'https://dw.com/en/a/', source: '' });
  assert.strictEqual(r.duplicate, true);
  assert.strictEqual(env.store.log.inserted, 0);
  assert.strictEqual(env.store.log.saved, 0);
});

test('a new day creates its block above the newest day, under the month heading', () => {
  const env = makeEnv(SAMPLE, { now: DEC12 });
  const r = post(env, { action: 'add', code: 'abc123', section: 'international', title: 'Fresh', url: 'https://bbc.com/n', source: 'BBC' });
  assert.strictEqual(r.createdDay, true);
  assert.strictEqual(r.dayLabel, 'Saturday, December 12, 2026');
  const m = env.store.model;
  const i = lineIndex(m, 'Saturday');
  assert.strictEqual(paraText(m[i - 1]), 'December');
  assert.deepStrictEqual(m.slice(i, i + 11).map(paraText), ['Saturday, December 12, 2026', '', 'International:', 'Fresh (BBC)', '',
    'National:', '', 'Local / State:', '', '', 'Friday, December 11, 2026']);
  for (const k of [0, 2, 5, 7]) assert.deepStrictEqual(runsOf(m[i + k]).map((x) => [x.bold, x.size, x.color]), [[true, 12, null]], 'bold heading ' + paraText(m[i + k]));
  assert.deepStrictEqual(runsOf(m[i + 3])[0], { text: 'Fresh', bold: false, link: 'https://bbc.com/n', underline: true, color: '#1155cc', size: 12 });
  for (const k of [1, 4, 6, 8]) assert.strictEqual(m[i + k].mark.size, 12, 'blank line height');
  // The new day is now the newest one.
  env.store.cache = {};
  assert.strictEqual(env.sb.getChronicle().days[0].label, 'Saturday, December 12, 2026');
});

test('a new month gets its own month heading', () => {
  const env = makeEnv(SAMPLE, { now: new Date('2027-01-04T17:00:00Z') });
  post(env, { action: 'add', code: 'abc123', section: 'national', title: 'New year', url: 'https://a.com/ny', source: 'A' });
  const m = env.store.model;
  const i = lineIndex(m, 'January');
  assert.deepStrictEqual(m.slice(i, i + 3).map(paraText), ['January', 'Monday, January 4, 2027', '']);
  assert.ok(lineIndex(m, 'December') > i);
});

test('a date older than the newest day is refused, not written in the wrong place', () => {
  const env = makeEnv(SAMPLE, { now: new Date('2026-12-09T17:00:00Z') });
  const r = post(env, { action: 'add', code: 'abc123', section: 'local', title: 'x', url: 'https://a.com/x' });
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /later than today/);
  assert.strictEqual(env.store.log.inserted, 0);
});

test('bad input is refused', () => {
  const env = makeEnv(SAMPLE, { now: DEC11 });
  assert.match(post(env, { action: 'add', code: 'abc123', section: 'sports', title: 'x', url: 'https://a.com' }).error, /Unknown section/);
  assert.match(post(env, { action: 'add', code: 'abc123', section: 'local', title: '  ', url: 'https://a.com' }).error, /no title/);
  assert.match(post(env, { action: 'add', code: 'abc123', section: 'local', title: 't', url: 'javascript:alert(1)' }).error, /web links/);
  assert.strictEqual(env.store.log.inserted, 0);
});

test('summaries from the extension are written once and stored', () => {
  const env = makeEnv(SAMPLE, { now: DEC11 });
  const text = 'Article body. '.repeat(100);
  const r = post(env, { action: 'summarize', code: 'abc123', url: 'https://apnews.com/z', title: 'T', source: 'AP', text });
  assert.deepStrictEqual(r, { ok: true, summary: 'A short note. Second line.', basis: 'article' });
  assert.strictEqual(env.sheets.Articles.length, 2);
  post(env, { action: 'summarize', code: 'abc123', url: 'https://apnews.com/z?utm_source=q', title: 'T', text });
  assert.strictEqual(env.store.fetches.length, 1, 'second call should reuse the stored summary');
});

test('getChronicle lists recent days without student presentations', () => {
  const env = makeEnv(SAMPLE, { now: DEC11 });
  const c = env.sb.getChronicle();
  assert.strictEqual(c.days.length, 2);
  assert.strictEqual(c.days[0].entries.length, 2);
  assert.strictEqual(c.days[0].entries[0].source, 'DW');
  assert.strictEqual(c.today, '2026-12-11');
});

test('website summaries only run for links that are in the doc', () => {
  const env = makeEnv(SAMPLE, { now: DEC11 });
  assert.throws(() => env.sb.summarizeArticle('2026-12-11', 'https://evil.example/x'), /not in the chronicle/);
  const r = env.sb.summarizeArticle('2026-12-11', 'https://www.theguardian.com/b');
  assert.strictEqual(r.basis, 'article');
  const d = env.sb.summarizeDay('2026-12-11');
  assert.strictEqual(d.summary, 'A short note. Second line.');
  const again = env.sb.summarizeDay('2026-12-11');
  assert.strictEqual(again.summary, d.summary);
  const claudeCalls = env.store.fetches.filter((f) => f.url.indexOf('anthropic') >= 0).length;
  assert.strictEqual(claudeCalls, 2, 'day summary should be cached');
  assert.strictEqual(env.sb.getChronicle().days[0].daySummary, d.summary);
});

test('summaries say clearly when the API key is missing', () => {
  const env = makeEnv(SAMPLE, { now: DEC11, noKey: true });
  assert.throws(() => env.sb.summarizeArticle('2026-12-11', 'https://www.theguardian.com/b'), /ANTHROPIC_API_KEY/);
  assert.strictEqual(env.sb.getChronicle().summariesOn, false);
});

test('spreadsheet cells never start like a formula', () => {
  const env = makeEnv(SAMPLE, { now: DEC11 });
  env.sb.saveSummary_('https://a.com/x', '=HYPERLINK("x")', '-dash start', 'article');
  const row = env.sheets.Articles[1];
  assert.strictEqual(row[2], '\'=HYPERLINK("x")');
  assert.strictEqual(row[3], "'-dash start");
});

if (process.env.DOC_JSON) {
  const real = JSON.parse(fs.readFileSync(process.env.DOC_JSON, 'utf8'));
  test('real doc: DocumentApp reader matches the Docs API export exactly', () => {
    checkReader(real.body.content, 1);
    checkReader(real.body.content, 10);
  });
  test('real doc: adds to today and creates a new day', () => {
    const env = makeEnv(real.body.content, { now: DEC12 });
    const c = env.sb.getChronicle();
    assert.ok(c.days.length >= 5);
    const r = post(env, { action: 'add', code: 'abc123', section: 'national', title: 'Check', url: 'https://apnews.com/check', source: 'AP' });
    assert.strictEqual(r.ok, true, JSON.stringify(r));
    assert.strictEqual(r.createdDay, true);
    const r2 = post(env, { action: 'add', code: 'abc123', section: 'international', title: 'Check two', url: 'https://bbc.com/two', source: 'BBC' });
    assert.strictEqual(r2.createdDay, false, JSON.stringify(r2));
    const m = env.store.model;
    const sat = lineIndex(m, 'Saturday, December 12, 2026');
    assert.ok(sat > 0 && lineIndex(m, 'Check two (BBC)') > sat && lineIndex(m, 'Check (AP)') > lineIndex(m, 'Check two (BBC)'));
  });
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);

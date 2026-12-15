/**
 * Code.js: web app entry points.
 *
 * doPost  - called by the Chrome extension (needs the class code).
 * doGet   - serves the chronicle website (Index.html).
 * Public functions below doGet are called from the website with google.script.run.
 *
 * Script properties (Project Settings -> Script properties):
 *   DOC_ID             the chronicle Google Doc's ID (required)
 *   ANTHROPIC_API_KEY  Claude API key, used for summaries (required for summaries)
 *   CLASS_CODE         created by setup(); the extension sends it with every request
 *   SHEET_ID           created by setup(); a spreadsheet that stores summaries
 */

var TZ = 'America/Los_Angeles';
var DAYS_ON_SITE = 10;

function props_() { return PropertiesService.getScriptProperties(); }

function docId_() {
  var id = props_().getProperty('DOC_ID');
  if (!id) throw new Error('DOC_ID is not set. Add it under Project Settings > Script properties.');
  return id.trim();
}

function requireOwner_() {
  var active = Session.getActiveUser().getEmail();
  var owner = Session.getEffectiveUser().getEmail();
  if (!active || active !== owner) throw new Error('Only the owner can run this.');
}

/** Run once from the editor after setting DOC_ID and ANTHROPIC_API_KEY. */
function setup() {
  requireOwner_();
  var p = props_();
  var read = readDocContent_(3);
  Logger.log('Chronicle doc: ' + read.doc.getName());

  var content = read.content;
  var parsed = parseChronicle_(content, 3);
  if (!parsed.days.length) {
    Logger.log('Warning: no day headings like "Friday, December 11, 2026" were found in the doc.');
  } else {
    Logger.log('Newest day in the doc: ' + parsed.days[0].label);
  }

  if (!p.getProperty('CLASS_CODE')) {
    p.setProperty('CLASS_CODE', Utilities.getUuid().replace(/-/g, '').slice(0, 10));
  }
  ensureStore_();
  if (!p.getProperty('ANTHROPIC_API_KEY')) {
    Logger.log('Warning: ANTHROPIC_API_KEY is not set, so summaries are off until you add it.');
  }
  Logger.log('Class code for the extension: ' + p.getProperty('CLASS_CODE'));
  Logger.log('Summaries spreadsheet: ' + SpreadsheetApp.openById(p.getProperty('SHEET_ID')).getUrl());
}

/* ------------------------------------------------------------------ */
/* Extension API                                                       */
/* ------------------------------------------------------------------ */

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'The request was not valid JSON.' });
  }
  try {
    var code = props_().getProperty('CLASS_CODE');
    if (!code || String(body.code || '').trim() !== code) {
      return json_({ ok: false, error: 'Wrong class code. Check the extension settings.' });
    }
    switch (body.action) {
      case 'ping':
        return json_({ ok: true, docName: DocumentApp.openById(docId_()).getName() });
      case 'add':
        return json_(addArticle_(body));
      case 'summarize':
        return json_(summarizeFromPage_(body));
      default:
        return json_({ ok: false, error: 'Unknown action.' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Reads the top of the doc with DocumentApp and returns it in the Docs API shape that
 * Core.js works on: { content: [structural elements with startIndex/endIndex], ... }.
 *
 * The Docs API itself is not used for reading: on a doc this long, Docs.Documents.get
 * takes 20-40 seconds, while DocumentApp opens it in about 3. The doc is newest day
 * first, so only the paragraphs down to the (maxDays + 1)th day heading are read.
 *
 * Indices follow the Docs API rules: the body starts with a one-index section break,
 * each paragraph ends with a newline, text counts in UTF-16 units, and every inline
 * object (chip, image, footnote mark, ...) counts as one.
 */
function readDocContent_(maxDays) {
  var doc = DocumentApp.openById(docId_());
  var body = doc.getBody();
  var T = DocumentApp.ElementType;
  var content = [{ startIndex: 0, endIndex: 1, sectionBreak: {} }];
  var nodes = {};
  var index = 1;
  var daysSeen = 0;
  var n = body.getNumChildren();
  for (var i = 0; i < n; i++) {
    var el = body.getChild(i);
    var type = el.getType();
    if (type !== T.PARAGRAPH && type !== T.LIST_ITEM) {
      throw new Error('The doc has a ' + String(type).toLowerCase().replace(/_/g, ' ') +
        ' above the newest days, and this app can only read plain paragraphs there. ' +
        'Move it below the chronicle entries.');
    }
    var built = paragraphFromDocumentApp_(el, index, T);
    if (maxDays && dateFromHeading_(paragraphInfo_(built))) {
      daysSeen++;
      if (daysSeen > maxDays) break;
    }
    content.push(built);
    nodes[built.startIndex] = el;
    index = built.endIndex;
  }
  return { content: content, nodes: nodes, body: body, doc: doc };
}

/** One DocumentApp paragraph -> one Docs API paragraph element starting at `start`. */
function paragraphFromDocumentApp_(el, start, T) {
  var elements = [];
  var pos = start;
  var count = el.getNumChildren();
  for (var j = 0; j < count; j++) {
    var child = el.getChild(j);
    var ct = child.getType();
    if (ct === T.TEXT) {
      var tx = child.asText();
      // DocumentApp returns soft line breaks as "\r"; the Docs API uses "\u000b".
      var s = tx.getText().replace(/\r/g, '\u000b');
      if (!s.length) continue;
      var cuts = tx.getTextAttributeIndices();
      if (!cuts.length || cuts[0] !== 0) cuts = [0].concat(cuts);
      for (var k = 0; k < cuts.length; k++) {
        var a = cuts[k];
        var b = k + 1 < cuts.length ? cuts[k + 1] : s.length;
        if (b <= a) continue;
        var style = {};
        if (tx.isBold(a)) style.bold = true;
        var url = docsLinkUrl_(tx.getLinkUrl(a));
        if (url) style.link = { url: url };
        elements.push({ startIndex: pos + a, endIndex: pos + b, textRun: { content: s.slice(a, b), textStyle: style } });
      }
      pos += s.length;
    } else if (ct === T.RICH_LINK) {
      elements.push({ startIndex: pos, endIndex: pos + 1,
        richLink: { richLinkProperties: { title: child.getTitle(), uri: child.getUrl() } } });
      pos += 1;
    } else if (ct === T.EQUATION) {
      throw new Error('The doc has an equation above the newest days, which this app cannot read. ' +
        'Move it below the chronicle entries.');
    } else {
      elements.push({ startIndex: pos, endIndex: pos + 1, inlineObjectElement: {} });
      pos += 1;
    }
  }
  elements.push({ startIndex: pos, endIndex: pos + 1, textRun: { content: '\n', textStyle: {} } });
  return { startIndex: start, endIndex: pos + 1, paragraph: { elements: elements } };
}

/**
 * DocumentApp gives an auto-linked bare domain as "example.com"; the Docs API reports it
 * as "http://example.com". Match the Docs API so both readers see the same links.
 */
function docsLinkUrl_(url) {
  if (!url) return null;
  if (/^[a-z][a-z0-9+.\-]*:/i.test(url) || /^[#\/]/.test(url)) return url;
  if (/^[^\s\/?#]+\.[a-z]{2,}([\/?#]|$)/i.test(url)) return 'http://' + url;
  return url;
}

/** Paragraph-level attributes copied onto new lines, like pressing Enter in the doc does. */
var PARAGRAPH_ATTRS = ['HEADING', 'HORIZONTAL_ALIGNMENT', 'LINE_SPACING', 'SPACING_BEFORE',
  'SPACING_AFTER', 'INDENT_START', 'INDENT_END', 'INDENT_FIRST_LINE', 'LEFT_TO_RIGHT'];

function paragraphAttrs_(el) {
  var all = el.getAttributes();
  var out = {};
  for (var i = 0; i < PARAGRAPH_ATTRS.length; i++) {
    var key = DocumentApp.Attribute[PARAGRAPH_ATTRS[i]];
    if (all[key] !== null && all[key] !== undefined) out[key] = all[key];
  }
  return out;
}

function setParagraphStyle_(p, attrs) {
  p.setAttributes(attrs);
  var A = DocumentApp.Attribute;
  if (attrs[A.LINE_SPACING] != null) p.setLineSpacing(attrs[A.LINE_SPACING]);
  if (attrs[A.SPACING_BEFORE] != null) p.setSpacingBefore(attrs[A.SPACING_BEFORE]);
  if (attrs[A.SPACING_AFTER] != null) p.setSpacingAfter(attrs[A.SPACING_AFTER]);
}

function hexColor_(fg) {
  var c = fg && fg.color && fg.color.rgbColor;
  if (!c) return null;
  function h(v) { var x = Math.round((v || 0) * 255).toString(16); return x.length < 2 ? '0' + x : x; }
  return '#' + h(c.red) + h(c.green) + h(c.blue);
}

/**
 * Applies a plan from planAdd_ with DocumentApp instead of the Docs API.
 *
 * A plan is one insertText followed by updateTextStyle requests whose ranges all fall
 * inside the inserted text. The insert is either at the end of a paragraph ("\n" + lines,
 * new paragraphs after it) or at its start (lines + "\n", new paragraphs before it).
 * DocumentApp edits are made against the elements that were read, so the doc merges
 * them correctly even if a classmate is typing in it at the same moment.
 */
function applyPlan_(read, requests) {
  var ins = requests[0] && requests[0].insertText;
  if (!ins) throw new Error('Internal error: the plan has no insert.');
  var index = ins.location.index;
  var text = ins.text;
  var anchorEl = null;
  for (var i = 1; i < read.content.length; i++) {
    var c = read.content[i];
    if (c.startIndex <= index && index < c.endIndex) { anchorEl = c; break; }
  }
  if (!anchorEl) throw new Error('Internal error: the insert position is outside the part of the doc that was read.');
  var anchor = read.nodes[anchorEl.startIndex];

  var lines, insStart, after;
  if (index === anchorEl.endIndex - 1 && text.charAt(0) === '\n') {
    lines = text.slice(1).split('\n');
    insStart = index + 1;
    after = true;
  } else if (index === anchorEl.startIndex && text.charAt(text.length - 1) === '\n') {
    lines = text.slice(0, -1).split('\n');
    insStart = index;
    after = false;
  } else {
    throw new Error('Internal error: unexpected insert position.');
  }

  var body = read.body;
  var at = body.getChildIndex(anchor) + (after ? 1 : 0);
  var pAttrs = paragraphAttrs_(anchor);
  var isList = anchor.getType() === DocumentApp.ElementType.LIST_ITEM;
  var paras = [];
  var starts = [];
  var pos = insStart;
  for (var k = 0; k < lines.length; k++) {
    var np = isList ? body.insertListItem(at + k, lines[k]) : body.insertParagraph(at + k, lines[k]);
    if (isList) {
      np.setListId(anchor);
      np.setNestingLevel(anchor.getNestingLevel());
      np.setGlyphType(anchor.getGlyphType());
    }
    paras.push(np);
    starts.push(pos);
    pos += lines[k].length + 1;
  }
  // Paragraph style goes on after every line exists: set while lines were still being
  // inserted, the doc dropped the line spacing on some of them (1.15 instead of 1.0).
  for (var m = 0; m < paras.length; m++) setParagraphStyle_(paras[m], pAttrs);

  for (var r = 1; r < requests.length; r++) {
    var u = requests[r].updateTextStyle;
    if (!u) throw new Error('Internal error: unexpected request in the plan.');
    var s = u.range.startIndex;
    var e = u.range.endIndex;
    for (var q = 0; q < lines.length; q++) {
      var ls = starts[q];
      var le = ls + lines[q].length;
      var a = Math.max(s, ls);
      var b = Math.min(e, le);
      if (b > a) {
        styleText_(paras[q].editAsText(), a - ls, b - ls - 1, u);
      } else if (!lines[q].length && s <= ls && ls < e && u.textStyle.fontSize) {
        // An empty line: its newline sets the blank line's height.
        var attrs = {};
        attrs[DocumentApp.Attribute.FONT_SIZE] = u.textStyle.fontSize.magnitude;
        paras[q].setAttributes(attrs);
      }
    }
  }
}

/**
 * Applies one updateTextStyle to [from, toInclusive] of a new line's text.
 *
 * Only values are set. "Clear" requests for link, colour and highlight are skipped:
 * new lines start without them, and clearing a link that is not there makes the doc
 * store an empty colour, which the editor then draws in the link's blue.
 */
function styleText_(tx, from, to, u) {
  var st = u.textStyle || {};
  var fields = u.fields.split(',');
  for (var i = 0; i < fields.length; i++) {
    var f = fields[i];
    var has = st[f] !== undefined;
    if (f === 'fontSize') { if (has) tx.setFontSize(from, to, st.fontSize.magnitude); }
    else if (f === 'bold') tx.setBold(from, to, has ? !!st.bold : false);
    else if (f === 'italic') tx.setItalic(from, to, has ? !!st.italic : false);
    else if (f === 'underline') tx.setUnderline(from, to, has ? !!st.underline : false);
    else if (f === 'strikethrough') tx.setStrikethrough(from, to, has ? !!st.strikethrough : false);
    else if (f === 'link') { if (has && st.link) tx.setLinkUrl(from, to, st.link.url); }
    else if (f === 'foregroundColor') { if (has) tx.setForegroundColor(from, to, hexColor_(st.foregroundColor)); }
    else if (f === 'backgroundColor') { if (has) tx.setBackgroundColor(from, to, hexColor_(st.backgroundColor)); }
    // smallCaps, baselineOffset: new lines start without them.
  }
}

function todayInfo_() {
  var now = new Date();
  return {
    today: Utilities.formatDate(now, TZ, 'yyyy-MM-dd'),
    todayLabel: Utilities.formatDate(now, TZ, 'EEEE, MMMM d, yyyy'),
    monthName: Utilities.formatDate(now, TZ, 'MMMM')
  };
}

function addArticle_(b) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('The doc is busy. Try again in a few seconds.');
  try {
    var read = readDocContent_(1);
    var t = todayInfo_();
    var plan = planAdd_(read.content, {
      today: t.today,
      todayLabel: t.todayLabel,
      monthName: t.monthName,
      section: String(b.section || ''),
      title: String(b.title || ''),
      url: String(b.url || ''),
      source: String(b.source || '')
    });
    if (plan.duplicate) {
      return { ok: true, duplicate: true, dayLabel: plan.dayLabel };
    }
    applyPlan_(read, plan.requests);
    read.doc.saveAndClose(); // written before the lock is released, so the next add sees it
    CacheService.getScriptCache().remove('chronicle');
    return {
      ok: true,
      dayLabel: plan.dayLabel,
      sectionLabel: plan.sectionLabel,
      createdDay: plan.createdDay
    };
  } finally {
    lock.releaseLock();
  }
}

/** The extension sends the article text it read in the student's browser. */
function summarizeFromPage_(b) {
  var url = String(b.url || '');
  if (!/^https?:\/\//i.test(url)) throw new Error('Only web links can be summarized.');
  var existing = getSummary_(url);
  if (existing && existing.basis === 'article') return { ok: true, summary: existing.summary, basis: 'article' };
  var text = String(b.text || '').slice(0, 20000);
  var title = String(b.title || '').slice(0, 300);
  var basis = text.length >= 600 ? 'article' : 'headline';
  var summary = summarizeArticleText_(title, String(b.source || ''), url, text, basis);
  saveSummary_(url, title, summary, basis);
  return { ok: true, summary: summary, basis: basis };
}

/* ------------------------------------------------------------------ */
/* Website                                                             */
/* ------------------------------------------------------------------ */

function doGet(e) {
  if (e && e.parameter && e.parameter.page === 'privacy') {
    return HtmlService.createHtmlOutputFromFile('Privacy')
      .setTitle('Quotely: privacy policy')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Quotely')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** The newest days parsed from the doc, cached for two minutes. */
function recentDays_() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('chronicle');
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* fall through and re-read */ }
  }
  var days = parseChronicle_(readDocContent_(DAYS_ON_SITE).content, DAYS_ON_SITE).days;
  var parsed = days.map(function (d) {
    return {
      date: d.date,
      label: d.label,
      entries: uniqueEntries_(d.entries).filter(function (e) { return e.section !== 'presentations'; })
    };
  });
  var s = JSON.stringify(parsed);
  if (s.length < 90000) cache.put('chronicle', s, 120);
  return parsed;
}

/** Recent days with their articles and any summaries already written. */
function getChronicle() {
  var parsed = recentDays_();
  var summaries = getAllSummaries_();
  var daySummaries = getAllDaySummaries_();
  parsed.forEach(function (d) {
    d.entries.forEach(function (e) {
      var s = summaries[normalizeUrl_(e.url)];
      e.summary = s ? s.summary : '';
      e.basis = s ? s.basis : '';
    });
    var ds = daySummaries[d.date];
    var hash = dayHash_(d.entries);
    d.daySummary = ds && ds.hash === hash ? ds.summary : '';
    d.daySummaryStale = !!(ds && ds.hash !== hash);
    if (ds && ds.hash !== hash) d.daySummaryOld = ds.summary;
  });

  var docUrl = 'https://docs.google.com/document/d/' + docId_() + '/edit';
  return { docUrl: docUrl, today: todayInfo_().today, days: parsed, summariesOn: !!props_().getProperty('ANTHROPIC_API_KEY') };
}

function dayHash_(entries) {
  return listHash_(entries.map(function (e) { return normalizeUrl_(e.url); }).sort());
}

function findDay_(date) {
  var days = recentDays_();
  for (var i = 0; i < days.length; i++) if (days[i].date === date) return days[i];
  return null;
}

/** Summarizes one article that is in the doc. Called by the website. */
function summarizeArticle(date, url) {
  var day = findDay_(String(date));
  if (!day) throw new Error('That day is not in the recent chronicle.');
  var norm = normalizeUrl_(url);
  var entry = null;
  for (var i = 0; i < day.entries.length; i++) {
    if (normalizeUrl_(day.entries[i].url) === norm) entry = day.entries[i];
  }
  if (!entry) throw new Error('That link is not in the chronicle for ' + day.label + '.');
  var existing = getSummary_(entry.url);
  if (existing) return existing;

  var page = fetchArticle_(entry.url);
  var basis = page.text.length >= 600 ? 'article' : 'headline';
  var material = basis === 'article' ? page.text : page.description;
  var summary = summarizeArticleText_(entry.title, entry.source, entry.url, material, basis);
  saveSummary_(entry.url, entry.title, summary, basis);
  return { summary: summary, basis: basis };
}

/** Writes (or reuses) the summary of a whole day. Called by the website. */
function summarizeDay(date) {
  var day = findDay_(String(date));
  if (!day) throw new Error('That day is not in the recent chronicle.');
  if (!day.entries.length) return { summary: '' };
  var hash = dayHash_(day.entries);
  var existing = getAllDaySummaries_()[day.date];
  if (existing && existing.hash === hash) return { summary: existing.summary };
  var summary = summarizeDayText_(day);
  saveDaySummary_(day.date, hash, summary);
  return { summary: summary };
}

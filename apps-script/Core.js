/**
 * Core.js: pure logic for reading and writing the chronicle doc.
 *
 * Nothing in this file calls a Google service, so it can be tested in Node
 * against a real Docs API response (see tests/core.test.js). It works on the
 * Google Docs API document shape: body.content[] of structural elements.
 *
 * The chronicle doc is laid out newest day first:
 *
 *   December                         <- month heading (bold)
 *   Friday, December 11, 2026        <- day heading (bold)
 *   International:                   <- section heading (bold label + colon)
 *   Title of article (Source)        <- entry: linked title, plain " (Source)"
 *   ...
 *   National:
 *   Local / State:
 */

var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

var DATE_HEADING_RE = new RegExp(
  '(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\\W+(' +
  MONTH_NAMES.join('|') + ')\\s+(\\d{1,2}),?\\s+(\\d{4})', 'i');

/** The three sections the shortcuts write into. */
var SECTION_KEYS = ['international', 'national', 'local'];
var DEFAULT_SECTION_LABELS = {
  international: 'International',
  national: 'National',
  local: 'Local / State'
};

/** Same blue and size the class's existing links use. */
var LINK_COLOR = { color: { rgbColor: { red: 0.06666667, green: 0.33333334, blue: 0.8 } } };
var BODY_FONT_SIZE = { magnitude: 12, unit: 'PT' };
var RESET_FIELDS = 'bold,italic,underline,strikethrough,smallCaps,baselineOffset,' +
  'backgroundColor,foregroundColor,link,fontSize';

var OBJ = '\uFFFC'; // stands in for a chip or other one-index inline object

function pad2_(n) { return (n < 10 ? '0' : '') + n; }

/** Reads one structural element. Returns null for anything that is not a paragraph. */
function paragraphInfo_(el) {
  var p = el && el.paragraph;
  if (!p) return null;
  var text = '';
  var links = [];
  var firstBold = null;
  var els = p.elements || [];
  for (var i = 0; i < els.length; i++) {
    var pe = els[i];
    if (pe.textRun) {
      var c = pe.textRun.content || '';
      var st = pe.textRun.textStyle || {};
      if (firstBold === null && c.trim() !== '') firstBold = !!st.bold;
      var url = st.link && st.link.url;
      if (url) {
        var last = links[links.length - 1];
        if (last && last.url === url && last.end === text.length) {
          last.text += c;
          last.end += c.length;
        } else {
          links.push({ url: url, text: c, start: text.length, end: text.length + c.length });
        }
      }
      text += c;
    } else if (pe.richLink) {
      var rp = pe.richLink.richLinkProperties || {};
      if (firstBold === null) firstBold = false;
      if (rp.uri) {
        links.push({ url: rp.uri, text: rp.title || rp.uri, start: text.length, end: text.length + 1 });
      }
      text += OBJ;
    } else {
      text += OBJ;
    }
  }
  return {
    start: el.startIndex,
    end: el.endIndex,
    text: text,
    plain: text.split(OBJ).join('').trim(),
    links: links,
    firstBold: firstBold
  };
}

function isBlank_(info) {
  return info.text.replace(/\s/g, '') === '';
}

/** "Friday, December 11, 2026" -> "2026-12-11". Also accepts "Fantabulous Friday, ...". */
function dateFromHeading_(info) {
  if (info.links.length) return null;
  var t = info.plain;
  if (!t || t.length > 90) return null;
  var m = t.match(DATE_HEADING_RE);
  if (!m) return null;
  var month = -1;
  for (var i = 0; i < MONTH_NAMES.length; i++) {
    if (MONTH_NAMES[i].toLowerCase() === m[2].toLowerCase()) month = i;
  }
  var day = parseInt(m[3], 10);
  if (month < 0 || day < 1 || day > 31) return null;
  return m[4] + '-' + pad2_(month + 1) + '-' + pad2_(day);
}

function monthHeadingName_(info) {
  if (info.links.length) return null;
  for (var i = 0; i < MONTH_NAMES.length; i++) {
    if (MONTH_NAMES[i].toLowerCase() === info.plain.toLowerCase()) return MONTH_NAMES[i];
  }
  return null;
}

function sectionKeyFromLabel_(label) {
  var l = label.toLowerCase();
  if (/international|world|global/.test(l)) return 'international';
  if (/student|presentation/.test(l)) return 'presentations';
  if (/local|state/.test(l)) return 'local';
  if (/national|usa|u\.s\.|united states|domestic/.test(l)) return 'national';
  return 'other';
}

/** A section heading is a bold label ending in a colon, e.g. "International:". */
function sectionHeading_(info) {
  if (!info.firstBold) return null;
  var m = info.text.match(/^\s*([^:\n]{2,60}):/);
  if (!m) return null;
  var colonEnd = m[0].length;
  for (var i = 0; i < info.links.length; i++) {
    if (info.links[i].start < colonEnd) return null;
  }
  var label = m[1].split(OBJ).join('').trim();
  if (!label) return null;
  return { label: label, key: sectionKeyFromLabel_(label) };
}

/** Reads the "(CNN)" that follows a link, if there is one. */
function sourceAfter_(text, end) {
  var m = text.slice(end, end + 80).match(/^\s*\(([^()\n]{1,40})\)/);
  return m ? m[1].trim() : '';
}

/** Lower-cases host, drops www, tracking parameters, hash and trailing slash. */
function normalizeUrl_(url) {
  var s = String(url || '').trim();
  var m = s.match(/^https?:\/\/([^\/?#]+)([^?#]*)(\?[^#]*)?/i);
  if (!m) return s.toLowerCase();
  var host = m[1].toLowerCase().replace(/^www\./, '');
  var path = m[2].replace(/\/+$/, '');
  var query = '';
  if (m[3]) {
    var kept = m[3].slice(1).split('&').filter(function (kv) {
      var k = kv.split('=')[0].toLowerCase();
      return k && !/^(utm_|guce_|guccounter|fbclid|gclid|mc_cid|mc_eid|smid|campaign_id|emc|instance_id|nl|nlt|regi_id|segment_id|user_id|ref|cmpid)/.test(k);
    });
    if (kept.length) query = '?' + kept.sort().join('&');
  }
  return host + path + query;
}

/**
 * Parses the newest `maxDays` days of the chronicle (all days when maxDays is 0).
 * Returns { days: [...], firstMonthHeading } where each day is
 * { date, label, headingStart, lastContentEnd, sections: [...], entries: [...] }.
 */
function parseChronicle_(content, maxDays) {
  var days = [];
  var cur = null;
  var section = null;
  var pendingMonth = null; // month heading seen since the last day heading
  var firstMonthHeading = null;

  for (var i = 0; i < content.length; i++) {
    var info = paragraphInfo_(content[i]);
    if (!info) continue;

    var date = dateFromHeading_(info);
    if (date) {
      if (maxDays && days.length >= maxDays) break;
      cur = {
        date: date,
        label: info.plain,
        headingStart: info.start,
        lastContentEnd: info.end,
        monthHeading: pendingMonth,
        sections: [],
        entries: []
      };
      if (days.length === 0) firstMonthHeading = pendingMonth;
      days.push(cur);
      section = null;
      pendingMonth = null;
      continue;
    }

    var monthName = monthHeadingName_(info);
    if (monthName) {
      pendingMonth = { name: monthName, start: info.start, end: info.end };
      continue;
    }
    if (!cur) continue;
    if (isBlank_(info)) continue;

    cur.lastContentEnd = info.end;
    var heading = sectionHeading_(info);
    if (heading) {
      section = { key: heading.key, label: heading.label, start: info.start, lastContentEnd: info.end };
      cur.sections.push(section);
    } else if (section) {
      section.lastContentEnd = info.end;
    }

    for (var j = 0; j < info.links.length; j++) {
      var link = info.links[j];
      if (!/^https?:\/\//i.test(link.url)) continue;
      var title = link.text.split(OBJ).join('').replace(/\s+/g, ' ').trim();
      if (!title) continue;
      cur.entries.push({
        title: title,
        url: link.url,
        source: sourceAfter_(info.text, link.end),
        section: section ? section.key : 'other'
      });
    }
  }
  return { days: days, firstMonthHeading: firstMonthHeading };
}

/** Removes repeated links inside one day, keeping the first. */
function uniqueEntries_(entries) {
  var seen = {};
  return entries.filter(function (e) {
    var k = normalizeUrl_(e.url);
    if (seen[k]) return false;
    seen[k] = true;
    return true;
  });
}

function cleanLine_(s, maxLen) {
  var t = String(s || '').replace(/[\u0000-\u001F\u007F\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > maxLen ? t.slice(0, maxLen - 1).trim() + '\u2026' : t;
}

function entryText_(title, source) {
  return title + (source ? ' (' + source + ')' : '');
}

/** Requests that style one inserted entry line that starts at `start`. */
function entryStyleRequests_(start, title, source, url) {
  var text = entryText_(title, source);
  return [
    { updateTextStyle: {
      range: { startIndex: start, endIndex: start + text.length },
      textStyle: { fontSize: BODY_FONT_SIZE },
      fields: RESET_FIELDS } },
    { updateTextStyle: {
      range: { startIndex: start, endIndex: start + title.length },
      textStyle: { link: { url: url }, underline: true, foregroundColor: LINK_COLOR },
      fields: 'link,underline,foregroundColor' } }
  ];
}

function boldRequest_(start, end) {
  return { updateTextStyle: {
    range: { startIndex: start, endIndex: end },
    textStyle: { bold: true },
    fields: 'bold' } };
}

/**
 * Works out the Docs API requests that add one article.
 *
 * o = { today: 'yyyy-MM-dd', todayLabel: 'Saturday, December 12, 2026', monthName: 'December',
 *       section: 'international' | 'national' | 'local', title, url, source }
 *
 * Returns { duplicate: true, dayLabel } when today's block already has the link, otherwise
 * { requests, dayLabel, sectionLabel, createdDay, createdSection }.
 */
function planAdd_(content, o) {
  if (SECTION_KEYS.indexOf(o.section) < 0) throw new Error('Unknown section: ' + o.section);
  var title = cleanLine_(o.title, 300);
  var source = cleanLine_(o.source, 40).replace(/[()]/g, '');
  if (!title) throw new Error('The article has no title.');
  if (!/^https?:\/\//i.test(o.url || '')) throw new Error('Only web links can be added.');

  var parsed = parseChronicle_(content, 1);
  var latest = parsed.days[0];
  var text = entryText_(title, source);

  if (latest && latest.date === o.today) {
    var norm = normalizeUrl_(o.url);
    for (var i = 0; i < latest.entries.length; i++) {
      if (normalizeUrl_(latest.entries[i].url) === norm) {
        return { duplicate: true, dayLabel: latest.label };
      }
    }
    var sec = null;
    for (var s = 0; s < latest.sections.length; s++) {
      if (latest.sections[s].key === o.section) { sec = latest.sections[s]; break; }
    }
    if (sec) {
      // Split the newline that ends the section's last line: "\n" + entry.
      var at = sec.lastContentEnd - 1;
      return {
        requests: [{ insertText: { location: { index: at }, text: '\n' + text } }]
          .concat(entryStyleRequests_(at + 1, title, source, o.url)),
        dayLabel: latest.label,
        sectionLabel: sec.label,
        createdDay: false,
        createdSection: false
      };
    }
    // Today exists but this section does not: add it after the day's last line.
    var label = DEFAULT_SECTION_LABELS[o.section] + ':';
    var at2 = latest.lastContentEnd - 1;
    var headingStart = at2 + 2; // after "\n\n"
    var entryStart = headingStart + label.length + 1;
    return {
      requests: [{ insertText: { location: { index: at2 }, text: '\n\n' + label + '\n' + text } },
        { updateTextStyle: {
          range: { startIndex: at2 + 1, endIndex: entryStart },
          textStyle: { fontSize: BODY_FONT_SIZE },
          fields: RESET_FIELDS } },
        boldRequest_(headingStart, headingStart + label.length)]
        .concat(entryStyleRequests_(entryStart, title, source, o.url)),
      dayLabel: latest.label,
      sectionLabel: DEFAULT_SECTION_LABELS[o.section],
      createdDay: false,
      createdSection: true
    };
  }

  if (latest && latest.date > o.today) {
    throw new Error('The newest day in the doc (' + latest.label + ') is later than today. ' +
      'Check the date heading at the top of the chronicle.');
  }

  // Today's block does not exist yet: build it above the newest day, reusing that
  // day's section labels so the new block looks like the others.
  var labels = {};
  if (latest) {
    for (var k = 0; k < latest.sections.length; k++) {
      var ls = latest.sections[k];
      if (SECTION_KEYS.indexOf(ls.key) >= 0 && !labels[ls.key]) labels[ls.key] = ls.label;
    }
  }
  var lines = [];
  var marks = []; // { line, kind: 'bold' | 'entry' }
  var newMonth = !latest || !parsed.firstMonthHeading || parsed.firstMonthHeading.name !== o.monthName;
  if (newMonth && latest && parsed.firstMonthHeading) {
    marks.push({ line: lines.length, kind: 'bold' });
    lines.push(o.monthName);
  }
  marks.push({ line: lines.length, kind: 'bold' });
  lines.push(o.todayLabel);
  for (var q = 0; q < SECTION_KEYS.length; q++) {
    var key = SECTION_KEYS[q];
    lines.push('');
    marks.push({ line: lines.length, kind: 'bold' });
    lines.push((labels[key] || DEFAULT_SECTION_LABELS[key]) + ':');
    if (key === o.section) {
      marks.push({ line: lines.length, kind: 'entry' });
      lines.push(text);
    }
  }
  lines.push('');
  lines.push('');

  var at3;
  var insertText;
  if (latest) {
    at3 = (newMonth && parsed.firstMonthHeading) ? parsed.firstMonthHeading.start : latest.headingStart;
    insertText = lines.join('\n') + '\n';
  } else {
    // An empty chronicle: append at the very end of the body.
    var lastEl = content[content.length - 1];
    at3 = lastEl.endIndex - 1;
    insertText = '\n' + lines.join('\n');
  }

  var base = latest ? at3 : at3 + 1;
  var offsets = [];
  var pos = base;
  for (var r = 0; r < lines.length; r++) {
    offsets.push(pos);
    pos += lines[r].length + 1;
  }

  var requests = [
    { insertText: { location: { index: at3 }, text: insertText } },
    { updateTextStyle: {
      range: { startIndex: base, endIndex: base + lines.join('\n').length },
      textStyle: { fontSize: BODY_FONT_SIZE },
      fields: RESET_FIELDS } }
  ];
  for (var t = 0; t < marks.length; t++) {
    var mk = marks[t];
    var st = offsets[mk.line];
    if (mk.kind === 'bold') requests.push(boldRequest_(st, st + lines[mk.line].length));
    else requests = requests.concat(entryStyleRequests_(st, title, source, o.url));
  }
  return {
    requests: requests,
    dayLabel: o.todayLabel,
    sectionLabel: labels[o.section] || DEFAULT_SECTION_LABELS[o.section],
    createdDay: true,
    createdSection: true
  };
}

/** Short stable hash of a list of strings (for "has this day changed?"). */
function listHash_(items) {
  var h = 5381;
  var s = items.join('\n');
  for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + '-' + items.length;
}

if (typeof module !== 'undefined') {
  module.exports = {
    paragraphInfo_: paragraphInfo_, dateFromHeading_: dateFromHeading_,
    sectionHeading_: sectionHeading_, parseChronicle_: parseChronicle_,
    planAdd_: planAdd_, normalizeUrl_: normalizeUrl_, uniqueEntries_: uniqueEntries_,
    listHash_: listHash_, sourceAfter_: sourceAfter_
  };
}

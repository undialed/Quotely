/**
 * Store.js: summaries live in a spreadsheet that setup() creates, so they are
 * written once and reused by everyone. Two tabs:
 *   Articles  url key | url | title | summary | basis | updated
 *   Days      date | hash | summary | updated
 */

function ensureStore_() {
  var p = props_();
  var id = p.getProperty('SHEET_ID');
  var ss = null;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; }
  }
  if (!ss) {
    ss = SpreadsheetApp.create('Quotely summaries');
    p.setProperty('SHEET_ID', ss.getId());
  }
  var a = ss.getSheetByName('Articles');
  if (!a) {
    a = ss.getSheets()[0];
    a.setName('Articles');
    a.getRange(1, 1, 1, 6).setValues([['Key', 'URL', 'Title', 'Summary', 'Basis', 'Updated']]);
    a.setFrozenRows(1);
  }
  var d = ss.getSheetByName('Days');
  if (!d) {
    d = ss.insertSheet('Days');
    d.getRange(1, 1, 1, 4).setValues([['Date', 'Hash', 'Summary', 'Updated']]);
    d.setFrozenRows(1);
  }
  return ss;
}

function sheet_(name) {
  var id = props_().getProperty('SHEET_ID');
  var ss = id ? SpreadsheetApp.openById(id) : ensureStore_();
  return ss.getSheetByName(name) || ensureStore_().getSheetByName(name);
}

function rows_(sh, width) {
  var n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, width).getValues();
}

/** Stops Sheets from reading text that starts with = + - @ as a formula. */
function cell_(v) {
  var s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** Reads a cell back as text, without the apostrophe cell_ may have added. */
function text_(v) {
  return String(v == null ? '' : v).replace(/^'/, '');
}

function getAllSummaries_() {
  var out = {};
  rows_(sheet_('Articles'), 5).forEach(function (r) {
    if (r[0]) out[text_(r[0])] = { summary: text_(r[3]), basis: text_(r[4]) };
  });
  return out;
}

function getSummary_(url) {
  return getAllSummaries_()[normalizeUrl_(url)] || null;
}

function saveSummary_(url, title, summary, basis) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_('Articles');
    var key = normalizeUrl_(url);
    var rows = rows_(sh, 1);
    var values = [[cell_(key), cell_(url), cell_(title), cell_(summary), basis, new Date()]];
    for (var i = 0; i < rows.length; i++) {
      if (text_(rows[i][0]) === key) {
        sh.getRange(i + 2, 1, 1, 6).setValues(values);
        return;
      }
    }
    sh.getRange(sh.getLastRow() + 1, 1, 1, 6).setValues(values);
  } finally {
    lock.releaseLock();
  }
}

function getAllDaySummaries_() {
  var out = {};
  rows_(sheet_('Days'), 3).forEach(function (r) {
    var date = r[0] instanceof Date ? Utilities.formatDate(r[0], TZ, 'yyyy-MM-dd') : text_(r[0]);
    if (date) out[date] = { hash: text_(r[1]), summary: text_(r[2]) };
  });
  return out;
}

function saveDaySummary_(date, hash, summary) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_('Days');
    var rows = rows_(sh, 1);
    // A leading apostrophe stops Sheets from turning the date into a Date value.
    var values = [["'" + date, hash, cell_(summary), new Date()]];
    for (var i = 0; i < rows.length; i++) {
      var d = rows[i][0] instanceof Date ? Utilities.formatDate(rows[i][0], TZ, 'yyyy-MM-dd') : text_(rows[i][0]);
      if (d === date) {
        sh.getRange(i + 2, 1, 1, 4).setValues(values);
        return;
      }
    }
    sh.getRange(sh.getLastRow() + 1, 1, 1, 4).setValues(values);
  } finally {
    lock.releaseLock();
  }
}

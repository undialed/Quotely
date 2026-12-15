// node tests/sources.test.mjs
import assert from 'node:assert';
import { sourceFor, cleanTitle, cleanUrl, hostOf, notArticleReason } from '../extension/sources.js';

const cases = [
  () => assert.strictEqual(sourceFor('https://www.nytimes.com/2026/12/11/us/x.html'), 'NYT'),
  () => assert.strictEqual(sourceFor('https://apnews.com/article/x'), 'AP'),
  () => assert.strictEqual(sourceFor('https://www.bbc.co.uk/news/x'), 'BBC'),
  () => assert.strictEqual(sourceFor('https://finance.yahoo.com/news/x'), 'Yahoo Finance'),
  () => assert.strictEqual(sourceFor('https://news.yahoo.com/x'), 'Yahoo News'),
  () => assert.strictEqual(sourceFor('https://www.independent.co.uk/x'), 'The Independent'),
  () => assert.strictEqual(sourceFor('https://www.independent.com/x'), 'independent.com'),
  () => assert.strictEqual(sourceFor('https://edition.cnn.com/x'), 'CNN'),
  () => assert.strictEqual(sourceFor('https://notcnn.com/x'), 'notcnn.com'),
  () => assert.strictEqual(sourceFor('https://example.org/x', 'Example Daily'), 'Example Daily'),
  () => assert.strictEqual(cleanTitle('Minimum Wage Rises in Some States - The New York Times', 'https://www.nytimes.com/a'), 'Minimum Wage Rises in Some States'),
  () => assert.strictEqual(cleanTitle('Most of Wall Street drifts as defense companies rally | AP News', 'https://apnews.com/a'), 'Most of Wall Street drifts as defense companies rally'),
  () => assert.strictEqual(cleanTitle('Punch the monkey dies in Japan | Animals | The Guardian', 'https://www.theguardian.com/a'), 'Punch the monkey dies in Japan | Animals'),
  () => assert.strictEqual(cleanTitle('Iran - Israel talks resume', 'https://www.reuters.com/a'), 'Iran - Israel talks resume'),
  () => assert.strictEqual(cleanTitle('Big news - Reuters', 'https://www.reuters.com/a'), 'Big news'),
  () => assert.strictEqual(cleanTitle('Local story | LAist', 'https://laist.com/a'), 'Local story'),
  () => assert.strictEqual(cleanTitle('Story - Daily Planet', 'https://dailyplanet.com/a', 'Daily Planet'), 'Story'),
  () => assert.strictEqual(cleanUrl('https://www.cnbc.com/2026/01/07/x.html?utm_campaign=mb&utm_medium=newsletter&id=4#top'), 'https://www.cnbc.com/2026/01/07/x.html?id=4'),
  () => assert.strictEqual(cleanUrl('https://finance.yahoo.com/news/x.html?guccounter=1&guce_referrer=abc'), 'https://finance.yahoo.com/news/x.html'),
  () => assert.strictEqual(hostOf('not a url'), ''),
  () => assert.match(notArticleReason('https://docs.google.com/document/d/1pfb/edit?tab=t.0'), /Google page/),
  () => assert.match(notArticleReason('https://drive.google.com/drive/my-drive'), /Google page/),
  () => assert.match(notArticleReason('https://script.google.com/macros/s/x/exec'), /Google page/),
  () => assert.match(notArticleReason('https://www.google.com/search?q=news'), /search page/),
  () => assert.match(notArticleReason('chrome://extensions'), /cannot be added/),
  () => assert.strictEqual(notArticleReason('https://news.google.com/articles/abc'), ''),
  () => assert.strictEqual(notArticleReason('https://www.nytimes.com/2026/12/11/us/x.html'), ''),
  () => assert.strictEqual(notArticleReason('https://apnews.com/article/x'), '')
];
let fail = 0;
cases.forEach((c, i) => { try { c(); } catch (e) { fail++; console.log('FAIL case ' + i + ': ' + e.message); } });
console.log(fail ? fail + ' failed' : `all ${cases.length} passed`);
process.exit(fail ? 1 : 0);

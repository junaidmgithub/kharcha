'use strict';
var assert = require('assert');
var K = require('../www/logic.js');

var n = 0;
function t(name, fn) { fn(); n++; console.log('ok  ' + name); }
function at(y, m, d, h, mi) { return new Date(y, m - 1, d, h || 12, mi || 0).getTime(); }

t('fmt uses Indian grouping', function () {
  assert.strictEqual(K.fmt(0), '\u20B90');
  assert.strictEqual(K.fmt(999), '\u20B9999');
  assert.strictEqual(K.fmt(1000), '\u20B91,000');
  assert.strictEqual(K.fmt(123456), '\u20B91,23,456');
  assert.strictEqual(K.fmt(12345678), '\u20B91,23,45,678');
  assert.strictEqual(K.fmt(-2500), '-\u20B92,500');
});

t('cycle: payday 1', function () {
  var c = K.cycleBounds(new Date(2026, 11, 19), 1);
  assert.strictEqual(K.ymd(c.start), '2026-12-1');
  assert.strictEqual(K.ymd(c.end), '2027-1-1');
});
t('cycle: payday 25, before and after', function () {
  var a = K.cycleBounds(new Date(2026, 11, 19), 25);
  assert.strictEqual(K.ymd(a.start), '2026-11-25');
  assert.strictEqual(K.ymd(a.end), '2026-12-25');
  var b = K.cycleBounds(new Date(2026, 11, 25), 25);
  assert.strictEqual(K.ymd(b.start), '2026-12-25');
  assert.strictEqual(K.ymd(b.end), '2027-1-25');
});
t('cycle: payday 31 clamps in short months', function () {
  var c = K.cycleBounds(new Date(2027, 1, 10), 31); // 10 Feb 2027
  assert.strictEqual(K.ymd(c.start), '2027-1-31');
  assert.strictEqual(K.ymd(c.end), '2027-2-28');
  var d = K.cycleBounds(new Date(2027, 1, 28), 31);
  assert.strictEqual(K.ymd(d.start), '2027-2-28');
  assert.strictEqual(K.ymd(d.end), '2027-3-31');
});
t('cycle: year boundary, payday 1 in January', function () {
  var c = K.cycleBounds(new Date(2027, 0, 5), 1);
  assert.strictEqual(K.ymd(c.start), '2027-1-1');
  assert.strictEqual(K.ymd(c.end), '2027-2-1');
});

t('summary math', function () {
  var now = new Date(2026, 11, 19, 15, 0); // 19 Dec, payday 1 -> 13 days left (19..31)
  var st = { settings: { salary: 50000, fixed: 20000, payday: 1 }, spends: [
    { id: 'a', t: at(2026, 12, 3), a: 3000, c: 'food' },
    { id: 'b', t: at(2026, 12, 19, 9), a: 120, c: 'tea' },
    { id: 'c', t: at(2026, 11, 20), a: 9999, c: 'food' } // previous cycle, ignored
  ]};
  var s = K.summary(st, now);
  assert.strictEqual(s.spendable, 30000);
  assert.strictEqual(s.spentCycle, 3120);
  assert.strictEqual(s.spentToday, 120);
  assert.strictEqual(s.left, 26880);
  assert.strictEqual(s.daysLeft, 13);
  // budget at start of today = (26880 + 120) / 13
  assert.strictEqual(s.perDay, Math.floor(27000 / 13));
  assert.strictEqual(s.over, false);
});
t('summary: over plan stays calm (perDay never negative)', function () {
  var now = new Date(2026, 11, 19, 15, 0);
  var st = { settings: { salary: 10000, fixed: 5000, payday: 1 }, spends: [{ id: 'a', t: at(2026, 12, 5), a: 6000, c: 'other' }] };
  var s = K.summary(st, now);
  assert.strictEqual(s.left, -1000);
  assert.strictEqual(s.over, true);
  assert.strictEqual(s.perDay, 0);
});
t('summary: payday tomorrow means 1 day left', function () {
  var s = K.summary({ settings: { salary: 1000, fixed: 0, payday: 1 }, spends: [] }, new Date(2026, 11, 31, 10));
  assert.strictEqual(s.daysLeft, 1);
});

t('usualAmount picks the mode, else the latest', function () {
  var l = [20, 30, 20, 20, 50].map(function (a, i) { return { id: i, t: i, a: a, c: 'tea' }; });
  assert.strictEqual(K.usualAmount(l, 'tea'), 20);
  assert.strictEqual(K.usualAmount(l, 'food'), 0);
  assert.strictEqual(K.usualAmount([{ id: 1, t: 1, a: 77, c: 'food' }], 'food'), 77);
});

t('topAmounts pads with defaults and sorts ascending', function () {
  var now = new Date(2026, 11, 19, 12);
  var l = [];
  for (var i = 0; i < 3; i++) l.push({ id: 'x' + i, t: +now - i * 864e5, a: 120, c: 'tea' });
  var top = K.topAmounts(l, now, 4);
  assert.strictEqual(top.length, 4);
  assert.ok(top.indexOf(120) >= 0);
  assert.deepStrictEqual(top.slice().sort(function (a, b) { return a - b; }), top);
});

t('suggestCat follows time of day', function () {
  var now = new Date(2026, 11, 19, 21, 0).getTime();
  var spends = K.sampleSpends(now, 30, 3);
  assert.strictEqual(K.suggestCat(spends, now, 'tea'), 'food');
  var morning = new Date(2026, 11, 19, 8, 30).getTime();
  assert.strictEqual(K.suggestCat(spends.filter(function (s) { return s.t < morning; }), morning, 'tea'), 'travel');
  assert.strictEqual(K.suggestCat([], now, 'groceries'), 'groceries');
  assert.strictEqual(K.suggestCat([], now, null), 'tea');
});

t('yesterdayGap: only for people who normally log', function () {
  var now = new Date(2026, 11, 19, 10).getTime();
  var mk = function (d) { return { id: 'd' + d, t: +K.addDays(K.startOfDay(now), -d) + 3600e3 * 12, a: 50, c: 'tea' }; };
  assert.strictEqual(K.yesterdayGap([], now, {}), false);                 // brand new user
  assert.strictEqual(K.yesterdayGap([mk(3), mk(4)], now, {}), true);      // active, yesterday empty
  assert.strictEqual(K.yesterdayGap([mk(1), mk(3), mk(4)], now, {}), false);
  var y = K.ymd(K.addDays(K.startOfDay(now), -1)), dis = {}; dis[y] = 1;
  assert.strictEqual(K.yesterdayGap([mk(3), mk(4)], now, dis), false);    // "free day"
});

t('insight: top leak, comparison, timing, lever', function () {
  var now = new Date(2026, 11, 19, 12).getTime();
  var today = K.startOfDay(now), spends = [], i;
  // this week: 5 food orders after 8pm, 2 tea
  for (i = 0; i < 5; i++) spends.push({ id: 'f' + i, t: +K.addDays(today, -i) + 21 * 3600e3, a: 200, c: 'food' });
  for (i = 0; i < 2; i++) spends.push({ id: 't' + i, t: +K.addDays(today, -i) + 10 * 3600e3, a: 20, c: 'tea' });
  spends.push({ id: 'g', t: +K.addDays(today, -2) + 11 * 3600e3, a: 3000, c: 'groceries' }); // bigger, but essential
  // previous week: 2 food orders
  for (i = 8; i < 10; i++) spends.push({ id: 'p' + i, t: +K.addDays(today, -i) + 21 * 3600e3, a: 200, c: 'food' });
  var from = K.addDays(today, -6), to = K.addDays(today, 1);
  var r = K.insight(spends, from, to, { from: K.addDays(today, -13), to: from }, 'the week before');
  assert.strictEqual(r.top.cat.id, 'food', 'essentials must not be the top leak');
  assert.ok(/Food & delivery took \u20B91,000: 5 orders, about \u20B9200 each/.test(r.lines[0]), r.lines[0]);
  assert.ok(/Up \u20B9600 from the week before/.test(r.lines[1]), r.lines[1]);
  assert.ok(/5 of 5 happened after 8 pm/.test(r.lines[2]), r.lines[2]);
  assert.ok(/two fewer orders would keep about \u20B9400/.test(r.lines[3]), r.lines[3]);
});
t('insight: empty period', function () {
  var r = K.insight([], new Date(2026, 0, 1), new Date(2026, 0, 8), null, '');
  assert.strictEqual(r.count, 0);
  assert.strictEqual(r.lines.length, 1);
});
t('insight: all-essential spending falls back to the biggest category', function () {
  var now = new Date(2026, 11, 19, 12).getTime();
  var r = K.insight([{ id: 1, t: now - 1000, a: 500, c: 'groceries' }], K.addDays(K.startOfDay(now), -6), K.addDays(K.startOfDay(now), 1), null, '');
  assert.strictEqual(r.top.cat.id, 'groceries');
});

t('sample data is deterministic and sane', function () {
  var now = new Date(2026, 11, 19, 12).getTime();
  var a = K.sampleSpends(now, 40, 7), b = K.sampleSpends(now, 40, 7);
  assert.deepStrictEqual(a, b);
  assert.ok(a.length > 80 && a.length < 400, 'count ' + a.length);
  assert.ok(a.every(function (s) { return s.a > 0 && s.t <= now && K.CAT[s.c]; }));
});

console.log('\n' + n + ' tests passed');

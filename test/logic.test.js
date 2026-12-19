'use strict';
var assert = require('assert');
var SB = require('../www/logic.js');

var n = 0;
function t(name, fn) { fn(); n++; console.log('ok  ' + name); }
function D(y, m, d, h) { return new Date(y, m - 1, d, h || 0).getTime(); }
var NOW = D(2026, 12, 19, 12);

t('addMonths clamps to month end', function () {
  assert.strictEqual(SB.toISO(SB.addMonths(D(2027, 1, 31), 1)), '2027-02-28');
  assert.strictEqual(SB.toISO(SB.addMonths(D(2028, 1, 31), 1)), '2028-02-29');
  assert.strictEqual(SB.toISO(SB.addMonths(D(2026, 12, 19), 6)), '2027-06-19');
  assert.strictEqual(SB.toISO(SB.addMonths(D(2026, 11, 30), 3)), '2027-02-28');
});
t('ISO round trip and formatting', function () {
  assert.strictEqual(SB.toISO(SB.fromISO('2026-03-05')), '2026-03-05');
  assert.strictEqual(SB.fromISO('garbage'), null);
  assert.strictEqual(SB.fmtDate(D(2026, 3, 5)), '5 Mar 2026');
  assert.strictEqual(SB.fmtKm(123456), '1,23,456 km');
  assert.strictEqual(SB.fmtMoney(1850), '₹1,850');
});

t('expiry: overdue, today, soon, ok', function () {
  var item = { id: 'i' };
  function s(due) { return SB.status({ type: 'expiry', due: due }, item, NOW); }
  assert.strictEqual(s(D(2026, 12, 9)).state, 'overdue');
  assert.strictEqual(s(D(2026, 12, 9)).text, 'Expired 10 days ago');
  assert.strictEqual(s(D(2026, 12, 18)).text, 'Expired 1 day ago');
  assert.strictEqual(s(D(2026, 12, 19)).text, 'Expires today');
  assert.strictEqual(s(D(2026, 12, 19)).state, 'soon');
  assert.strictEqual(s(D(2027, 1, 18)).text, 'Expires in 30 days');
  assert.strictEqual(s(D(2027, 1, 18)).state, 'soon');
  assert.strictEqual(s(D(2027, 1, 19)).state, 'ok');
  assert.strictEqual(s(D(2027, 6, 1)).text, 'Expires 1 Jun 2027');
});

t('interval by months', function () {
  var item = { id: 'i' };
  var rem = { type: 'interval', months: 6, lastDate: D(2026, 6, 19) }; // due 19 Dec = today
  assert.strictEqual(SB.status(rem, item, NOW).text, 'Due today');
  rem.lastDate = D(2026, 6, 1); // due 1 Dec
  assert.strictEqual(SB.status(rem, item, NOW).state, 'overdue');
  assert.strictEqual(SB.status(rem, item, NOW).text, 'Overdue by 18 days');
});
t('interval by km, with odometer', function () {
  var item = { id: 'i', odo: 24200 };
  var rem = { type: 'interval', km: 5000, lastDate: D(2026, 12, 1), lastKm: 20000 }; // 800 left
  var s = SB.status(rem, item, NOW);
  assert.strictEqual(s.kmLeft, 800);
  assert.strictEqual(s.state, 'ok'); // soon threshold is 500 km (10%)
  item.odo = 24600; s = SB.status(rem, item, NOW);
  assert.strictEqual(s.state, 'soon'); assert.strictEqual(s.text, '400 km left');
  item.odo = 25300; s = SB.status(rem, item, NOW);
  assert.strictEqual(s.state, 'overdue'); assert.strictEqual(s.text, 'Overdue by 300 km');
});
t('interval with months AND km: worst wins, both shown', function () {
  var item = { id: 'i', odo: 24800 };
  var rem = { type: 'interval', months: 6, km: 5000, lastDate: D(2026, 10, 1), lastKm: 20000 };
  var s = SB.status(rem, item, NOW);
  assert.strictEqual(s.state, 'soon');
  assert.ok(/Next: 1 Apr 2027/.test(s.text) && /200 km left/.test(s.text), s.text);
});
t('monthly reminder is not always "soon"', function () {
  var rem = { type: 'interval', months: 1, lastDate: D(2026, 12, 10) }; // due 10 Jan = 22 days
  assert.strictEqual(SB.status(rem, { id: 'i' }, NOW).state, 'ok');
});
t('km reminder ignored when item has no odometer (appliance)', function () {
  var s = SB.status({ type: 'interval', km: 5000, lastKm: 0, lastDate: NOW }, { id: 'i' }, NOW);
  assert.strictEqual(s.kmLeft, null);
  assert.strictEqual(s.text, 'Not set up yet');
});

t('allStatuses sorts overdue first, then soon, then ok', function () {
  var state = {
    items: [{ id: 'a', name: 'Swift', kind: 'car', odo: 1000 }],
    rems: [
      { id: 'r1', itemId: 'a', label: 'Far', type: 'expiry', due: D(2027, 8, 1) },
      { id: 'r2', itemId: 'a', label: 'Late', type: 'expiry', due: D(2026, 12, 1) },
      { id: 'r3', itemId: 'a', label: 'Soon', type: 'expiry', due: D(2027, 1, 5) },
      { id: 'r4', itemId: 'gone', label: 'Orphan', type: 'expiry', due: D(2026, 1, 1) }
    ]
  };
  var l = SB.allStatuses(state, NOW).map(function (x) { return x.rem.label; });
  assert.deepStrictEqual(l, ['Late', 'Soon', 'Far']);
});

t('markDone resets the interval and keeps other fields', function () {
  var r = SB.markDone({ id: 'x', type: 'interval', months: 6, km: 5000, lastDate: D(2026, 1, 1), lastKm: 100 }, D(2026, 12, 19, 15), 9000);
  assert.strictEqual(SB.toISO(r.lastDate), '2026-12-19');
  assert.strictEqual(r.lastKm, 9000); assert.strictEqual(r.months, 6);
  assert.strictEqual(SB.markDone({ type: 'interval', lastKm: 5 }, NOW, null).lastKm, 5);
});

t('bestOdo takes the highest known reading', function () {
  var item = { id: 'a', odo: 1000 };
  assert.strictEqual(SB.bestOdo(item, [{ itemId: 'a', km: 1500 }, { itemId: 'b', km: 9999 }, { itemId: 'a', km: 1200 }]), 1500);
  assert.strictEqual(SB.bestOdo({ id: 'z' }, []), null);
});

t('notifPlan: future only, right offsets, 9am, stable ids', function () {
  var items = [{ id: 'a', name: 'Swift' }];
  var rems = [{ id: 'r1', itemId: 'a', label: 'Insurance', type: 'expiry', due: D(2027, 1, 10) }];
  var p = SB.notifPlan(rems, items, NOW);
  assert.strictEqual(p.length, 3);
  assert.strictEqual(SB.toISO(p[0].at), '2026-12-26'); // 15 days before
  assert.strictEqual(new Date(p[0].at).getHours(), 9);
  assert.strictEqual(p[0].title, 'Swift: Insurance');
  assert.strictEqual(p[0].body, 'Expires in 15 days (10 Jan 2027)');
  assert.strictEqual(p[2].body, 'Expires today');
  assert.deepStrictEqual(SB.notifPlan(rems, items, NOW).map(function (x) { return x.id; }), p.map(function (x) { return x.id; }));
  assert.strictEqual(new Set(p.map(function (x) { return x.id; })).size, 3);
  // already past: nothing
  assert.strictEqual(SB.notifPlan(rems, items, D(2027, 2, 1)).length, 0);
  // 2 days before expiry: only the "today" one is still ahead
  assert.strictEqual(SB.notifPlan(rems, items, D(2027, 1, 8, 12)).length, 1);
});
t('notifPlan: km-only reminders and orphans produce nothing; cap respected', function () {
  var items = [{ id: 'a', name: 'Swift' }];
  assert.strictEqual(SB.notifPlan([{ id: 'k', itemId: 'a', label: 'Oil', type: 'interval', km: 5000, lastKm: 0 }], items, NOW).length, 0);
  assert.strictEqual(SB.notifPlan([{ id: 'o', itemId: 'zz', label: 'x', type: 'expiry', due: D(2027, 5, 5) }], items, NOW).length, 0);
  var many = []; for (var i = 0; i < 40; i++) many.push({ id: 'm' + i, itemId: 'a', label: 'L' + i, type: 'expiry', due: D(2027, 5, 1) });
  assert.strictEqual(SB.notifPlan(many, items, NOW, 60).length, 60);
});

t('yearCost counts only this item, last 12 months', function () {
  var e = [
    { itemId: 'a', t: D(2026, 6, 1), cost: 1000 }, { itemId: 'a', t: D(2025, 1, 1), cost: 5000 },
    { itemId: 'b', t: D(2026, 6, 1), cost: 700 }, { itemId: 'a', t: D(2026, 7, 1) }
  ];
  assert.strictEqual(SB.yearCost(e, 'a', NOW), 1000);
});

t('kinds, entry types, doc categories', function () {
  assert.ok(SB.entryTypes('car').some(function (x) { return x.id === 'oil'; }));
  assert.ok(!SB.entryTypes('appliance').some(function (x) { return x.id === 'oil'; }));
  assert.ok(SB.docCats('bike').some(function (c) { return c.id === 'loan'; }));
  assert.ok(!SB.docCats('appliance').some(function (c) { return c.id === 'insurance'; }));
  assert.strictEqual(SB.entryType('car', 'nonsense').id, 'other');
  assert.ok(SB.presets('car').length >= 4 && SB.presets('appliance').length >= 3);
});

console.log('\n' + n + ' tests passed');

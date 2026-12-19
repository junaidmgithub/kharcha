/* Kharcha: pure logic. No DOM, no storage, so it is easy to test in node. */
(function (root) {
  'use strict';

  var DAY = 864e5;

  // leak:false = essentials, never called a "leak" unless nothing else exists
  var CATS = [
    { id: 'tea',       name: 'Tea & snacks',     icon: '\u2615',       leak: true,  one: 'stop',    many: 'stops' },
    { id: 'food',      name: 'Food & delivery',  icon: '\uD83C\uDF5B', leak: true,  one: 'order',   many: 'orders' },
    { id: 'travel',    name: 'Auto & travel',    icon: '\uD83D\uDEFA', leak: true,  one: 'ride',    many: 'rides' },
    { id: 'groceries', name: 'Groceries',        icon: '\uD83D\uDED2', leak: false, one: 'trip',    many: 'trips' },
    { id: 'bills',     name: 'Recharge & bills', icon: '\uD83D\uDCF1', leak: false, one: 'payment', many: 'payments' },
    { id: 'other',     name: 'Other',            icon: '\u2728',       leak: true,  one: 'spend',   many: 'spends' }
  ];
  var CAT = {};
  CATS.forEach(function (c) { CAT[c.id] = c; });

  /* ---------- formatting ---------- */
  function fmt(n) {
    n = Math.round(n);
    var neg = n < 0; if (neg) n = -n;
    var s = String(n), last3 = s.slice(-3), rest = s.slice(0, -3);
    if (rest) rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',';
    return (neg ? '-' : '') + '\u20B9' + rest + last3;
  }

  /* ---------- dates ---------- */
  function startOfDay(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d; }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function daysBetween(a, b) { return Math.round((b - a) / DAY); }
  function ymd(d) { d = new Date(d); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  // payday 29-31 is clamped to the last day of short months
  function paydayDate(y, m, payday) {
    var dim = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(payday, dim));
  }
  // cycle = [start, end): start is the latest payday on/before today, end the next one
  function cycleBounds(now, payday) {
    var today = startOfDay(now), y = today.getFullYear(), m = today.getMonth();
    var thisPd = paydayDate(y, m, payday);
    if (today >= thisPd) return { start: thisPd, end: paydayDate(y, m + 1, payday) };
    return { start: paydayDate(y, m - 1, payday), end: thisPd };
  }

  /* ---------- sums ---------- */
  function inRange(spends, from, to) {
    var a = +from, b = +to;
    return spends.filter(function (s) { return s.t >= a && s.t < b; });
  }
  function sum(list) { return list.reduce(function (t, s) { return t + s.a; }, 0); }

  /* Home numbers. perDay = what was available at the start of today / days left. */
  function summary(state, now) {
    var st = state.settings;
    var cb = cycleBounds(now, st.payday);
    var today = startOfDay(now);
    var spendable = st.salary - st.fixed;
    var spentCycle = sum(inRange(state.spends, cb.start, cb.end));
    var spentToday = sum(inRange(state.spends, today, addDays(today, 1)));
    var daysLeft = Math.max(1, daysBetween(today, cb.end));
    var left = spendable - spentCycle;
    var perDay = Math.max(0, Math.floor((left + spentToday) / daysLeft));
    return {
      cycle: cb, spendable: spendable, spentCycle: spentCycle, spentToday: spentToday,
      left: left, daysLeft: daysLeft, perDay: perDay, over: left < 0,
      daysElapsed: daysBetween(cb.start, today) + 1
    };
  }

  /* ---------- smart defaults ---------- */
  // usual amount for a category: most frequent of the last 30, ties go to the most recent
  function usualAmount(spends, cat) {
    var list = spends.filter(function (s) { return s.c === cat; }).slice(-30);
    if (!list.length) return 0;
    var cnt = {}, best = 0, bestN = 0;
    list.forEach(function (s) { cnt[s.a] = (cnt[s.a] || 0) + 1; });
    for (var i = list.length - 1; i >= 0; i--) {
      var a = list[i].a;
      if (cnt[a] > bestN) { best = a; bestN = cnt[a]; }
    }
    return bestN >= 2 ? best : list[list.length - 1].a;
  }

  // up to n amount chips: your most frequent amounts, padded with sensible defaults
  function topAmounts(spends, now, n) {
    var since = +now - 60 * DAY, cnt = {}, last = {};
    spends.forEach(function (s) {
      if (s.t >= since) { cnt[s.a] = (cnt[s.a] || 0) + 1; last[s.a] = s.t; }
    });
    var amts = Object.keys(cnt).map(Number).sort(function (x, y) {
      return (cnt[y] - cnt[x]) || (last[y] - last[x]);
    });
    amts = amts.filter(function (a) { return cnt[a] >= 2; }).slice(0, n);
    [20, 50, 100, 200, 500].forEach(function (d) {
      if (amts.length < n && amts.indexOf(d) < 0) amts.push(d);
    });
    return amts.slice(0, n).sort(function (x, y) { return x - y; });
  }

  // which category fits this time of day, based on your last 45 days
  function suggestCat(spends, now, lastCat) {
    var h = new Date(now).getHours(), score = {}, since = +now - 45 * DAY;
    spends.forEach(function (s) {
      if (s.t < since) return;
      var sh = new Date(s.t).getHours();
      var d = Math.min(Math.abs(sh - h), 24 - Math.abs(sh - h));
      if (d <= 1) {
        var age = (now - s.t) / DAY;
        score[s.c] = (score[s.c] || 0) + (d === 0 ? 1 : 0.6) / (1 + age / 14);
      }
    });
    var best = null, bs = 0;
    CATS.forEach(function (c) { if ((score[c.id] || 0) > bs) { bs = score[c.id]; best = c.id; } });
    return best || lastCat || 'tea';
  }

  // "Free day, or forgot?" shows only if you normally log but yesterday is empty
  function yesterdayGap(spends, now, dismissed) {
    var today = startOfDay(now), y = addDays(today, -1);
    if (dismissed && dismissed[ymd(y)]) return false;
    if (inRange(spends, y, today).length) return false;
    var active = 0;
    for (var i = 2; i <= 7; i++) {
      var d = addDays(today, -i);
      if (inRange(spends, d, addDays(d, 1)).length) active++;
    }
    return active >= 2;
  }

  /* ---------- insight in plain language ---------- */
  function daypart(h) {
    if (h >= 5 && h < 11) return 'in the morning';
    if (h >= 11 && h < 16) return 'in the afternoon';
    if (h >= 16 && h < 20) return 'in the evening';
    return 'after 8 pm';
  }
  function plural(n, c) { return n + ' ' + (n === 1 ? c.one : c.many); }

  // range = [from,to), prev = comparison range or null, prevLabel e.g. "the week before"
  function insight(spends, from, to, prev, prevLabel) {
    var list = inRange(spends, from, to), total = sum(list);
    var out = { total: total, count: list.length, rows: [], top: null, lines: [], small: null };
    if (!list.length) { out.lines.push('Nothing logged for this period yet.'); return out; }

    var by = {};
    list.forEach(function (s) {
      var r = by[s.c] || (by[s.c] = { cat: CAT[s.c], amt: 0, n: 0, items: [] });
      r.amt += s.a; r.n++; r.items.push(s);
    });
    out.rows = Object.keys(by).map(function (k) {
      var r = by[k]; r.share = r.amt / total; return r;
    }).sort(function (a, b) { return b.amt - a.amt; });

    var leaks = out.rows.filter(function (r) { return r.cat.leak; });
    var top = leaks[0] || out.rows[0];
    out.top = top;
    var avg = Math.round(top.amt / top.n);
    out.short = top.cat.name + ' ' + fmt(top.amt) + ' \u00B7 ' + plural(top.n, top.cat) + ' \u00B7 ' + Math.round(top.share * 100) + '%';

    out.lines.push(top.cat.name + ' took ' + fmt(top.amt) + ': ' + plural(top.n, top.cat) +
      ', about ' + fmt(avg) + ' each. That is ' + Math.round(top.share * 100) + '% of everything you spent.');

    if (prev) {
      var pamt = sum(inRange(spends, prev.from, prev.to).filter(function (s) { return s.c === top.cat.id; }));
      if (pamt > 0) {
        var diff = top.amt - pamt;
        if (Math.abs(diff) >= Math.max(20, pamt * 0.05)) {
          out.lines.push(diff > 0
            ? 'Up ' + fmt(diff) + ' from ' + prevLabel + '.'
            : 'Down ' + fmt(-diff) + ' from ' + prevLabel + '. Nice.');
        }
      }
    }

    if (top.n >= 4) {
      var parts = {};
      top.items.forEach(function (s) {
        var p = daypart(new Date(s.t).getHours());
        parts[p] = (parts[p] || 0) + 1;
      });
      var bp = Object.keys(parts).sort(function (a, b) { return parts[b] - parts[a]; })[0];
      if (parts[bp] / top.n >= 0.5 && parts[bp] >= 3) {
        out.lines.push(parts[bp] + ' of ' + top.n + ' happened ' + bp + '.');
      }
    }

    if (top.n >= 3) {
      out.lines.push('Even two fewer ' + top.cat.many + ' would keep about ' + fmt(avg * 2) + ' in your pocket.');
    }

    var small = list.filter(function (s) { return s.a < 100 && s.c !== 'bills'; });
    if (small.length >= 8) {
      out.small = small.length + ' small spends under ' + fmt(100) + ' added up to ' + fmt(sum(small)) + '.';
    }
    return out;
  }

  /* ---------- sample data (settings > try sample data) ---------- */
  function sampleSpends(now, days, seed) {
    var x = seed || 7;
    function rnd() { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }
    function pick(a) { return a[Math.floor(rnd() * a.length)]; }
    var out = [], today = startOfDay(now), id = 1;
    function add(d, h, m, a, c) {
      var t = +addDays(today, -d) + (h * 60 + m) * 60000;
      if (t <= +now) out.push({ id: 's' + (id++), t: t, a: a, c: c });
    }
    for (var d = days; d >= 0; d--) {
      var dow = addDays(today, -d).getDay(), wk = dow === 0 || dow === 6;
      if (!wk && rnd() < 0.85) add(d, 8, 40, pick([30, 50, 60]), 'travel');
      if (rnd() < 0.9) add(d, 10 + Math.floor(rnd() * 2), 15, pick([20, 20, 30]), 'tea');
      if (rnd() < 0.7) add(d, 17, 10, pick([20, 20, 120]), 'tea');
      if (rnd() < (wk ? 0.8 : 0.45)) add(d, 20 + Math.floor(rnd() * 3), 5, pick([149, 189, 229, 259]), 'food');
      if (rnd() < 0.12) add(d, 14, 0, pick([60, 120, 250]), 'other');
      if (dow === 6) add(d, 11, 30, pick([420, 560, 680]), 'groceries');
    }
    add(Math.min(days, 12), 9, 0, 299, 'bills');
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  var K = {
    CATS: CATS, CAT: CAT, fmt: fmt, startOfDay: startOfDay, addDays: addDays, daysBetween: daysBetween,
    ymd: ymd, cycleBounds: cycleBounds, inRange: inRange, sum: sum, summary: summary,
    usualAmount: usualAmount, topAmounts: topAmounts, suggestCat: suggestCat, yesterdayGap: yesterdayGap,
    insight: insight, sampleSpends: sampleSpends
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = K; else root.K = K;
})(this);

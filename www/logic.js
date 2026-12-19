/* ServiceBook: pure logic. No DOM, no storage, so node can test it. */
(function (root) {
  'use strict';

  var DAY = 864e5;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var KINDS = {
    car:       { name: 'Car',       icon: '🚗',  vehicle: true },
    bike:      { name: 'Bike',      icon: '🏍️', vehicle: true },
    appliance: { name: 'Appliance', icon: '🔌',  vehicle: false }
  };

  var ENTRY_TYPES = {
    vehicle: [
      { id: 'service', name: 'Service',      icon: '🔧' },
      { id: 'oil',     name: 'Oil change',   icon: '🛢️' },
      { id: 'tyre',    name: 'Tyres & air',  icon: '💨' },
      { id: 'repair',  name: 'Repair',       icon: '🛠️' },
      { id: 'other',   name: 'Other',        icon: '📝' }
    ],
    appliance: [
      { id: 'service', name: 'Service',       icon: '🔧' },
      { id: 'repair',  name: 'Repair',        icon: '🛠️' },
      { id: 'part',    name: 'Filter / part', icon: '🔩' },
      { id: 'other',   name: 'Other',         icon: '📝' }
    ]
  };

  // one-tap reminder templates
  var PRESETS = {
    vehicle: [
      { tid: 'insurance', label: 'Insurance',     type: 'expiry',   icon: '🛡️' },
      { tid: 'puc',       label: 'PUC',           type: 'expiry',   icon: '🌿' },
      { tid: 'oil',       label: 'Oil change',    type: 'interval', months: 6,  km: 5000,  icon: '🛢️' },
      { tid: 'service',   label: 'Service',       type: 'interval', months: 12, km: 10000, icon: '🔧' },
      { tid: 'tyre',      label: 'Tyre pressure', type: 'interval', months: 1,             icon: '💨' }
    ],
    appliance: [
      { tid: 'warranty',  label: 'Warranty ends', type: 'expiry',   icon: '🧾' },
      { tid: 'amc',       label: 'AMC expires',   type: 'expiry',   icon: '📅' },
      { tid: 'service',   label: 'Service',       type: 'interval', months: 12, icon: '🔧' },
      { tid: 'part',      label: 'Filter change', type: 'interval', months: 6,  icon: '🔩' }
    ]
  };

  // documents; remTid/remLabel = this document can carry an expiry date that becomes a reminder
  var DOC_CATS = [
    { id: 'rc',        name: 'RC book',              icon: '📘', only: 'vehicle', remTid: 'rc',        remLabel: 'RC validity' },
    { id: 'insurance', name: 'Insurance',            icon: '🛡️', only: 'vehicle', remTid: 'insurance', remLabel: 'Insurance' },
    { id: 'puc',       name: 'PUC',                  icon: '🌿', only: 'vehicle', remTid: 'puc',       remLabel: 'PUC' },
    { id: 'loan',      name: 'Loan / Hypothecation', icon: '🏦', only: 'vehicle' },
    { id: 'invoice',   name: 'Invoice / Warranty',   icon: '🧾',                 remTid: 'warranty',  remLabel: 'Warranty ends' },
    { id: 'other',     name: 'Other',                icon: '📎' }
  ];

  function groupOf(kind) { return KINDS[kind] && KINDS[kind].vehicle ? 'vehicle' : 'appliance'; }
  function entryTypes(kind) { return ENTRY_TYPES[groupOf(kind)]; }
  function presets(kind) { return PRESETS[groupOf(kind)]; }
  function docCats(kind) {
    var g = groupOf(kind);
    return DOC_CATS.filter(function (c) { return !c.only || c.only === g; });
  }
  function entryType(kind, id) {
    var l = entryTypes(kind);
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    return l[l.length - 1];
  }
  function docCat(id) {
    for (var i = 0; i < DOC_CATS.length; i++) if (DOC_CATS[i].id === id) return DOC_CATS[i];
    return DOC_CATS[DOC_CATS.length - 1];
  }

  /* ---------- dates ---------- */
  function startOfDay(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function addDays(t, n) { var d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); }
  function daysBetween(a, b) { return Math.round((b - a) / DAY); }
  // month arithmetic that clamps (31 Jan + 1 month = 28/29 Feb)
  function addMonths(t, n) {
    var d = new Date(t), day = d.getDate();
    var r = new Date(d.getFullYear(), d.getMonth() + n, 1);
    var dim = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
    r.setDate(Math.min(day, dim));
    return startOfDay(r);
  }
  function fmtDate(t) { var d = new Date(t); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
  function toISO(t) {
    var d = new Date(t), m = d.getMonth() + 1, dd = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd;
  }
  function fromISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null;
  }
  function indian(n) {
    var s = String(Math.round(Math.abs(n))), last3 = s.slice(-3), rest = s.slice(0, -3);
    if (rest) rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',';
    return rest + last3;
  }
  function fmtKm(n) { return indian(n) + ' km'; }
  function fmtMoney(n) { return '₹' + indian(n); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  /* ---------- odometer ---------- */
  function bestOdo(item, entries) {
    var best = item && item.odo != null ? item.odo : null;
    (entries || []).forEach(function (e) {
      if (e.itemId === item.id && e.km != null && (best == null || e.km > best)) best = e.km;
    });
    return best;
  }

  /* ---------- reminder status ---------- */
  // rem: {type:'expiry', due} or {type:'interval', months?, km?, lastDate, lastKm?}
  function nextDue(rem) {
    if (rem.type === 'expiry') return rem.due != null ? startOfDay(rem.due) : null;
    if (rem.months && rem.lastDate != null) return addMonths(rem.lastDate, rem.months);
    return null;
  }
  function soonDays(rem) {
    if (rem.type === 'expiry') return 30;
    return Math.min(30, Math.max(3, Math.round((rem.months || 12) * 30 * 0.15)));
  }

  function status(rem, item, now) {
    var today = startOfDay(now), out = { state: 'ok', parts: [], days: null, kmLeft: null, due: nextDue(rem), rank: 1e9 };
    var worst = 0; // 0 ok, 1 soon, 2 overdue
    function bump(s) { if (s > worst) worst = s; }
    var isExp = rem.type === 'expiry';

    if (out.due != null) {
      var d = daysBetween(today, out.due);
      out.days = d;
      out.rank = Math.min(out.rank, d);
      if (d < 0) {
        bump(2);
        out.parts.push((isExp ? 'Expired ' : 'Overdue by ') + (d === -1 ? '1 day' : -d + ' days') + (isExp ? ' ago' : ''));
      } else if (d === 0) {
        bump(1); out.parts.push(isExp ? 'Expires today' : 'Due today');
      } else if (d <= soonDays(rem)) {
        bump(1); out.parts.push((isExp ? 'Expires in ' : 'Due in ') + plural(d, 'day'));
      } else {
        out.parts.push((isExp ? 'Expires ' : 'Next: ') + fmtDate(out.due));
      }
    }

    if (rem.type === 'interval' && rem.km && rem.lastKm != null && item && item.odo != null) {
      var left = rem.lastKm + rem.km - item.odo;
      out.kmLeft = left;
      out.rank = Math.min(out.rank, left / 40); // rough 40 km a day, only used to sort
      var soonKm = Math.max(200, Math.round(rem.km * 0.1));
      if (left < 0) { bump(2); out.parts.push('Overdue by ' + fmtKm(-left)); }
      else if (left <= soonKm) { bump(1); out.parts.push(fmtKm(left) + ' left'); }
      else out.parts.push(fmtKm(left) + ' left');
    }

    out.state = worst === 2 ? 'overdue' : worst === 1 ? 'soon' : 'ok';
    if (!out.parts.length) out.parts.push(rem.type === 'interval' ? 'Not set up yet' : 'No date set');
    out.text = out.parts.join(' · ');
    return out;
  }

  var ORDER = { overdue: 0, soon: 1, ok: 2 };
  function sortByUrgency(list) {
    return list.slice().sort(function (a, b) {
      return (ORDER[a.st.state] - ORDER[b.st.state]) || (a.st.rank - b.st.rank);
    });
  }

  // every reminder with its status, most urgent first
  function allStatuses(state, now) {
    var byId = {};
    state.items.forEach(function (i) { byId[i.id] = i; });
    var list = [];
    state.rems.forEach(function (r) {
      var item = byId[r.itemId]; if (!item) return;
      list.push({ rem: r, item: item, st: status(r, item, now) });
    });
    return sortByUrgency(list);
  }

  function markDone(rem, date, km) {
    var r = {};
    for (var k in rem) r[k] = rem[k];
    r.lastDate = startOfDay(date);
    if (km != null) r.lastKm = km;
    return r;
  }

  /* ---------- notifications ---------- */
  function hash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (Math.abs(h) % 1000000000) + 1;
  }
  // 9:00 local on the day, a few days before the due date. Only future ones, nearest 60.
  function notifPlan(rems, items, now, cap) {
    var byId = {}; items.forEach(function (i) { byId[i.id] = i; });
    var out = [];
    rems.forEach(function (r) {
      var item = byId[r.itemId], due = nextDue(r);
      if (!item || due == null) return;
      (r.type === 'expiry' ? [15, 3, 0] : [7, 0]).forEach(function (off) {
        var at = addDays(due, -off) + 9 * 3600e3;
        if (at <= now) return;
        out.push({
          id: hash(r.id + ':' + off), at: at,
          title: item.name + ': ' + r.label,
          body: off === 0 ? (r.type === 'expiry' ? 'Expires today' : 'Due today')
            : (r.type === 'expiry' ? 'Expires in ' : 'Due in ') + plural(off, 'day') + ' (' + fmtDate(due) + ')'
        });
      });
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return out.slice(0, cap || 60);
  }

  /* ---------- spend ---------- */
  function yearCost(entries, itemId, now) {
    var since = addDays(startOfDay(now), -365);
    return entries.reduce(function (t, e) {
      return t + (e.itemId === itemId && e.t >= since && e.cost ? e.cost : 0);
    }, 0);
  }

  var SB = {
    KINDS: KINDS, groupOf: groupOf, entryTypes: entryTypes, entryType: entryType, presets: presets,
    docCats: docCats, docCat: docCat, DOC_CATS: DOC_CATS,
    startOfDay: startOfDay, addDays: addDays, addMonths: addMonths, daysBetween: daysBetween,
    fmtDate: fmtDate, toISO: toISO, fromISO: fromISO, fmtKm: fmtKm, fmtMoney: fmtMoney, plural: plural,
    bestOdo: bestOdo, nextDue: nextDue, status: status, sortByUrgency: sortByUrgency, allStatuses: allStatuses,
    markDone: markDone, notifPlan: notifPlan, hash: hash, yearCost: yearCost
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SB; else root.SB = SB;
})(this);

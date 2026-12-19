/* Kharcha UI. Vanilla JS, localStorage, no network. */
(function () {
  'use strict';

  var KEY = 'kharcha.v1';
  var S = load();
  var ui = { view: 'home', amt: '', day: 'today', tab: 'week', sheetMsg: '' };
  var app = document.getElementById('app');
  var toastEl = document.getElementById('toast');
  var toastTimer = null;

  /* ---------- storage ---------- */
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.spends)) { s.dismissed = s.dismissed || {}; return s; }
    } catch (e) {}
    return { settings: null, spends: [], lastCat: null, dismissed: {} };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function $(id) { return document.getElementById(id); }

  /* ---------- toast ---------- */
  function toast(msg, undoFn) {
    toastEl.innerHTML = '<span>' + msg + '</span>' + (undoFn ? '<button id="undo">Undo</button>' : '');
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 5000);
    if (undoFn) $('undo').onclick = function () { undoFn(); toastEl.classList.remove('show'); };
  }

  /* ---------- actions ---------- */
  function addSpend(cat) {
    var a = parseInt(ui.amt, 10) || K.usualAmount(S.spends, cat);
    if (!a) { var el = $('amt'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); return; }
    var now = Date.now();
    var rec = { id: uid(), t: ui.day === 'yesterday' ? now - 864e5 : now, a: a, c: cat };
    S.spends.push(rec); S.spends.sort(function (x, y) { return x.t - y.t; });
    S.lastCat = cat; save();
    ui.amt = ''; ui.day = 'today';
    render();
    toast(K.fmt(a) + ' \u00B7 ' + K.CAT[cat].name + ' added', function () { removeSpend(rec.id, true); });
  }
  function removeSpend(id, silent) {
    var rec = null;
    S.spends = S.spends.filter(function (s) { if (s.id === id) { rec = s; return false; } return true; });
    save(); render();
    if (rec && !silent) toast(K.fmt(rec.a) + ' removed', function () { S.spends.push(rec); S.spends.sort(function (x, y) { return x.t - y.t; }); save(); render(); });
  }
  function key(k) {
    if (k === 'b') ui.amt = ui.amt.slice(0, -1);
    else if (ui.amt.length < 7) ui.amt = (ui.amt + k).replace(/^0+/, '');
    var el = $('amt');
    if (el) el.innerHTML = amtHtml();
  }

  /* ---------- views ---------- */
  function amtHtml() {
    return ui.amt
      ? '<span class="cur">\u20B9</span><span class="num">' + Number(ui.amt).toLocaleString('en-IN') + '</span>'
      : '<span class="ph">Amount</span>';
  }

  function viewSetup() {
    var st = S.settings || {};
    return '<div class="screen">' +
      '<h1>Kharcha</h1><p class="lead">Three numbers and you are in. Everything stays on this phone.</p>' + settingsFields(st) +
      '<div class="err" id="err"></div><button class="btn" data-act="saveSetup">Start</button>' +
      '<p class="note">No login. No ads. Works offline.</p></div>';
  }
  function settingsFields(st) {
    return '<label class="field"><span>Monthly take-home salary</span><input id="f-salary" inputmode="numeric" placeholder="e.g. 45000" value="' + (st.salary || '') + '"></label>' +
      '<label class="field"><span>Fixed bills each month</span><input id="f-fixed" inputmode="numeric" placeholder="Rent, EMI, SIP together" value="' + (st.fixed != null ? st.fixed : '') + '"><small>Paid once a month, so they stay out of your daily number.</small></label>' +
      '<label class="field"><span>Payday (day of month)</span><input id="f-payday" inputmode="numeric" placeholder="1 to 31" value="' + (st.payday || '') + '"></label>';
  }
  function readSettings() {
    var salary = parseInt($('f-salary').value, 10), fixed = parseInt($('f-fixed').value, 10) || 0, payday = parseInt($('f-payday').value, 10);
    if (!(salary > 0)) return { err: 'Enter your monthly take-home salary.' };
    if (fixed < 0 || fixed >= salary) return { err: 'Fixed bills must be less than your salary.' };
    if (!(payday >= 1 && payday <= 31)) return { err: 'Payday should be a day from 1 to 31.' };
    return { ok: { salary: salary, fixed: fixed, payday: payday } };
  }

  function viewHome() {
    var now = new Date(), nowT = +now, s = K.summary(S, now);
    var sug = K.suggestCat(S.spends, nowT, S.lastCat);
    var amts = K.topAmounts(S.spends, nowT, 4);
    var pct = s.perDay > 0 ? Math.min(100, Math.round(s.spentToday / s.perDay * 100)) : (s.spentToday ? 100 : 0);
    var todayOver = s.spentToday > s.perDay && s.spentToday > 0;

    var big, sub;
    if (s.over) {
      big = '<div class="big num over">' + K.fmt(-s.left) + ' over</div>';
      sub = 'The plan is used up. ' + s.daysLeft + (s.daysLeft === 1 ? ' day' : ' days') + ' to payday, so only what matters now.';
    } else {
      big = '<div class="big num">' + K.fmt(s.left) + '</div>';
      sub = s.daysLeft === 1 ? 'Payday is tomorrow. About ' + K.fmt(s.perDay) + ' for today.'
        : 'About ' + K.fmt(s.perDay) + ' a day for ' + s.daysLeft + ' days to payday';
    }

    // leak card: cycle once there is a week of data, else the last 7 days
    var today = K.startOfDay(nowT), end = K.addDays(today, 1), useCycle = s.daysElapsed >= 7;
    var from = useCycle ? s.cycle.start : K.addDays(today, -6);
    var ins = K.insight(S.spends, from, end, null, '');
    var leakTxt = ins.count >= 3 ? ins.short : 'Log a few spends and your top leak shows up here';
    var leakIc = ins.count >= 3 && ins.top ? ins.top.cat.icon : '\uD83D\uDCA1';

    var gap = K.yesterdayGap(S.spends, nowT, S.dismissed);

    return '<div class="hero">' +
      '<div class="bar"><span class="brand">Kharcha</span><span class="acts"><button class="pill" data-act="insights">Insights</button><button class="pill" data-act="settings" aria-label="Settings">\u2699</button></span></div>' +
      '<div class="lbl">' + (s.over ? 'Over plan' : 'Left till payday') + '</div>' + big + '<div class="sub">' + sub + '</div>' +
      '<div class="today"><div class="row"><span>Today <b class="num">' + K.fmt(s.spentToday) + '</b></span><span class="num" style="opacity:.8">this cycle ' + K.fmt(s.spentCycle) + '</span></div>' +
      '<div class="meter"><i class="' + (todayOver ? 'over' : '') + '" style="width:' + pct + '%"></i></div></div></div>' +

      '<div class="stack">' +
      (gap ? '<div class="card gap"><p>Nothing logged yesterday. Free day, or forgot?</p><div class="btns"><button class="btn-s pri" data-act="fillYesterday">Add to yesterday</button><button class="btn-s" data-act="freeDay">Free day</button></div></div>' : '') +
      '<button class="card leak" data-act="insights"><span class="ic">' + leakIc + '</span><span class="t"><small>' + (useCycle ? 'This cycle' : 'Last 7 days') + '</small>' + leakTxt + '</span><span class="go">\u203A</span></button></div>' +

      '<div class="entry">' +
      '<div class="amtrow"><div class="amt" id="amt">' + amtHtml() + '</div><button class="day ' + (ui.day === 'yesterday' ? 'y' : '') + '" data-act="toggleDay">' + (ui.day === 'yesterday' ? 'Yesterday' : 'Today') + '</button></div>' +
      '<div class="chips">' + amts.map(function (a) { return '<button class="chip num" data-amt="' + a + '">' + K.fmt(a) + '</button>'; }).join('') + '</div>' +
      '<div class="cats">' + K.CATS.map(function (c) {
        var u = K.usualAmount(S.spends, c.id);
        return '<button class="cat ' + (c.id === sug ? 'sug' : '') + '" data-cat="' + c.id + '"><span class="e">' + c.icon + '</span><span class="n">' + c.name + '</span><span class="u num">' + (u ? 'usually ' + K.fmt(u) : '') + '</span></button>';
      }).join('') + '</div>' +
      '<div class="keys">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'b'].map(function (k) {
        return '<button class="key" data-key="' + k + '"' + (k === 'b' ? ' aria-label="Backspace"' : '') + '>' + (k === 'b' ? '\u232B' : k) + '</button>';
      }).join('') + '</div></div>';
  }

  function viewInsights() {
    var now = new Date(), nowT = +now, s = K.summary(S, now);
    var today = K.startOfDay(nowT), end = K.addDays(today, 1), from, prev, label;
    if (ui.tab === 'week') {
      from = K.addDays(today, -6); prev = { from: K.addDays(today, -13), to: from }; label = 'the week before';
    } else {
      from = s.cycle.start;
      var pstart = K.cycleBounds(K.addDays(from, -1), S.settings.payday).start;
      // compare like with like: the same number of days into the previous cycle
      var pto = new Date(Math.min(+from, +pstart + (end - from)));
      prev = { from: pstart, to: pto }; label = 'the same point last cycle';
    }
    var r = K.insight(S.spends, from, end, prev, label);
    var maxAmt = r.rows.length ? r.rows[0].amt : 1;

    var list = K.inRange(S.spends, from, end).slice().reverse().slice(0, 80), lastDay = '', listHtml = '';
    list.forEach(function (x) {
      var d = K.ymd(x.t);
      if (d !== lastDay) {
        lastDay = d;
        var dd = new Date(x.t), diff = K.daysBetween(K.startOfDay(x.t), today);
        listHtml += '<div class="d">' + (diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : dd.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })) + '</div>';
      }
      var c = K.CAT[x.c];
      listHtml += '<div class="e"><span>' + c.icon + '</span><span>' + c.name + '</span><b class="num">' + K.fmt(x.a) + '</b><button class="x" data-del="' + x.id + '" aria-label="Delete">\u2715</button></div>';
    });

    return '<div class="screen"><div class="top"><button class="back" data-act="back" aria-label="Back">\u2039</button><h1>Insights</h1></div>' +
      '<div class="tabs"><button class="' + (ui.tab === 'week' ? 'on' : '') + '" data-tab="week">Last 7 days</button><button class="' + (ui.tab === 'cycle' ? 'on' : '') + '" data-tab="cycle">This payday cycle</button></div>' +
      '<div class="card ins">' + r.lines.map(function (l, i) { return '<p>' + l + '</p>'; }).join('') + (r.small ? '<p class="sm">' + r.small + '</p>' : '') + '</div>' +
      (r.rows.length ? '<h2>Where it went \u00B7 ' + K.fmt(r.total) + '</h2><div class="card rows">' + r.rows.map(function (x) {
        return '<div class="r"><span>' + x.cat.icon + '</span><span class="nm">' + x.cat.name + ' <small>' + x.n + '\u00D7</small></span><b class="num">' + K.fmt(x.amt) + '</b><div class="bar2"><i style="width:' + Math.max(3, Math.round(x.amt / maxAmt * 100)) + '%"></i></div></div>';
      }).join('') + '</div>' : '') +
      (listHtml ? '<h2>Entries</h2><div class="card list">' + listHtml + '</div>' : '') + '</div>';
  }

  function viewSettings() {
    return '<div class="screen"><div class="top"><button class="back" data-act="back" aria-label="Back">\u2039</button><h1>Settings</h1></div>' +
      settingsFields(S.settings) + '<div class="err" id="err">' + ui.sheetMsg + '</div><button class="btn" data-act="saveSettings">Save</button>' +
      '<div class="sep"></div><h2>Backup</h2>' +
      '<button class="btn alt" data-act="copyBackup">Copy backup to clipboard</button>' +
      '<label class="field" style="margin-top:12px"><span>Restore: paste a backup here</span><textarea id="restore" placeholder="Paste backup text"></textarea></label>' +
      '<button class="btn alt" data-act="restore">Restore from pasted backup</button>' +
      '<div class="sep"></div><h2>Try it out</h2>' +
      '<button class="btn alt" data-act="sample">Fill with 6 weeks of sample spends</button>' +
      '<button class="btn warn" data-act="wipe" id="wipe">Erase all my data</button>' +
      '<p class="note">Your data lives only on this phone. Uninstalling the app erases it, so copy a backup now and then.</p></div>';
  }

  /* ---------- render + events ---------- */
  function render() {
    if (!S.settings) { ui.view = 'setup'; }
    else if (ui.view === 'setup') ui.view = 'home';
    app.innerHTML = ui.view === 'setup' ? viewSetup() : ui.view === 'insights' ? viewInsights() : ui.view === 'settings' ? viewSettings() : viewHome();
  }
  function go(v) {
    ui.view = v; ui.sheetMsg = '';
    if (v !== 'home') history.pushState({ v: v }, '');
    render();
  }
  window.addEventListener('popstate', function () { ui.view = 'home'; render(); });

  app.addEventListener('click', function (e) {
    var el = e.target.closest('button'); if (!el) return;
    var d = el.dataset;
    if (d.key !== undefined) return key(d.key);
    if (d.cat) return addSpend(d.cat);
    if (d.amt) { ui.amt = d.amt; var a = $('amt'); if (a) a.innerHTML = amtHtml(); return; }
    if (d.tab) { ui.tab = d.tab; return render(); }
    if (d.del) return removeSpend(d.del);
    switch (d.act) {
      case 'insights': return go('insights');
      case 'settings': return go('settings');
      case 'back': return history.back();
      case 'toggleDay': ui.day = ui.day === 'today' ? 'yesterday' : 'today'; return render();
      case 'fillYesterday': ui.day = 'yesterday'; return render();
      case 'freeDay':
        S.dismissed[K.ymd(K.addDays(K.startOfDay(Date.now()), -1))] = 1; save(); return render();
      case 'saveSetup':
        var r = readSettings(); if (r.err) { $('err').textContent = r.err; return; }
        S.settings = r.ok; save(); ui.view = 'home'; return render();
      case 'saveSettings':
        var r2 = readSettings(); if (r2.err) { $('err').textContent = r2.err; return; }
        S.settings = r2.ok; save(); ui.sheetMsg = ''; history.back(); return toast('Saved');
      case 'copyBackup':
        var txt = JSON.stringify(S);
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast('Backup copied. Paste it somewhere safe.'); }, function () { toast('Could not copy'); });
        else toast('Could not copy');
        return;
      case 'restore':
        try {
          var o = JSON.parse($('restore').value);
          if (!o || !Array.isArray(o.spends) || !o.settings) throw 0;
          S = { settings: o.settings, spends: o.spends.filter(function (s) { return s && s.a > 0 && s.t && K.CAT[s.c]; }), lastCat: o.lastCat || null, dismissed: o.dismissed || {} };
          save(); history.back(); toast('Restored ' + S.spends.length + ' entries');
        } catch (x) { $('err').textContent = 'That does not look like a Kharcha backup.'; }
        return;
      case 'sample':
        S.spends = K.sampleSpends(Date.now(), 42, 7); save(); history.back(); return toast('Sample data loaded');
      case 'wipe':
        if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = 'Tap again to erase everything'; return; }
        S = { settings: null, spends: [], lastCat: null, dismissed: {} }; save(); history.back(); return;
    }
  });

  if (history.state && history.state.v) history.replaceState(null, '');
  render();
})();

/* ServiceBook UI. Vanilla JS. Data: localStorage (records) + IndexedDB (document files). No network. */
(function () {
  'use strict';

  var KEY = 'servicebook.v1', DBNAME = 'servicebook-docs';
  var S = load();
  var ui = { layers: [], tab: 'timeline' };
  var appEl = document.getElementById('app'), layerEl = document.getElementById('layer'), toastEl = document.getElementById('toast');
  var toastTimer = null, scrollMem = {};

  /* ---------- small helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function num(v) { var n = parseInt(String(v).replace(/[^\d]/g, ''), 10); return isNaN(n) ? null : n; }
  function today() { return SB.startOfDay(Date.now()); }
  function plug(n) { var C = window.Capacitor; return C && C.Plugins && C.Plugins[n]; }
  function isVehicle(item) { return SB.KINDS[item.kind].vehicle; }

  /* ---------- storage ---------- */
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.items)) { s.entries = s.entries || []; s.rems = s.rems || []; s.docs = s.docs || []; return s; }
    } catch (e) {}
    return { items: [], entries: [], rems: [], docs: [] };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Could not save: storage is full'); } resched(); }

  function db() {
    return new Promise(function (res, rej) {
      if (db.p) return res(db.p);
      var r = indexedDB.open(DBNAME, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('docs'); };
      r.onsuccess = function () { db.p = r.result; res(db.p); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction('docs', mode), req = fn(t.objectStore('docs'));
        t.oncomplete = function () { res(req && req.result); };
        t.onerror = t.onabort = function () { rej(t.error); };
      });
    });
  }
  function putBlob(id, blob) { return tx('readwrite', function (s) { return s.put(blob, id); }); }
  function getBlob(id) { return tx('readonly', function (s) { return s.get(id); }); }
  function delBlob(id) { return tx('readwrite', function (s) { return s.delete(id); }); }
  function clearBlobs() { return tx('readwrite', function (s) { return s.clear(); }); }

  function toDataURL(blob) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(blob); });
  }
  function readText(file) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsText(file); });
  }
  function loadImage(blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); res(img); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('img')); };
      img.src = url;
    });
  }
  function scaled(img, max, q) {
    var sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * sc)); c.height = Math.max(1, Math.round(img.naturalHeight * sc));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return new Promise(function (res) { c.toBlob(res, 'image/jpeg', q); });
  }

  /* ---------- sharing / files ---------- */
  function safeName(n) { return String(n || 'file').replace(/[^\w.\- ]+/g, '_').slice(0, 60); }
  async function shareBlob(blob, name, title) {
    var FS = plug('Filesystem'), SH = plug('Share');
    if (FS && SH) {
      var b64 = (await toDataURL(blob)).split(',')[1];
      var r = await FS.writeFile({ path: safeName(name), data: b64, directory: 'CACHE' });
      await SH.share({ title: title || name, url: r.uri });
      return;
    }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = safeName(name);
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- notifications ---------- */
  function resched() {
    var LN = plug('LocalNotifications'); if (!LN) return;
    clearTimeout(resched.t);
    resched.t = setTimeout(async function () {
      try {
        var p = await LN.checkPermissions();
        if (p.display !== 'granted') return;
        var pend = await LN.getPending();
        if (pend.notifications && pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map(function (n) { return { id: n.id }; }) });
        var plan = SB.notifPlan(S.rems, S.items, Date.now());
        if (plan.length) await LN.schedule({ notifications: plan.map(function (n) { return { id: n.id, title: n.title, body: n.body, schedule: { at: new Date(n.at), allowWhileIdle: true } }; }) });
      } catch (e) {}
    }, 400);
  }
  async function askNotif() {
    var LN = plug('LocalNotifications'); if (!LN) return false;
    try {
      var p = await LN.checkPermissions();
      if (p.display !== 'granted') p = await LN.requestPermissions();
      resched();
      return p.display === 'granted';
    } catch (e) { return false; }
  }

  /* ---------- toast + navigation ---------- */
  function toast(msg, ms) {
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>';
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 3500);
  }
  function push(layer) { ui.layers.push(layer); history.pushState({ n: ui.layers.length }, ''); render(); }
  function replaceTop(layer) { ui.layers[ui.layers.length - 1] = layer; history.replaceState({ n: ui.layers.length }, ''); render(); }
  function back() { history.back(); }
  window.addEventListener('popstate', function (e) {
    var n = (e.state && e.state.n) || 0;
    ui.layers = ui.layers.slice(0, n);
    render();
  });

  /* ---------- hardware back button (Android) ----------
     Needs the @capacitor/app plugin; without it Android exits the app from every screen.
     Back closes the top layer (sheet / viewer / item page). On the home screen the first press
     asks to confirm and a second press within 2 seconds exits. */
  var exitArmed = false, exitTimer = null;
  function onHardBack() {
    if (ui.layers.length) { history.back(); return; }
    if (exitArmed) { var A = plug('App'); if (A && A.exitApp) A.exitApp(); return; }
    exitArmed = true; toast('Press back again to exit', 2000);
    clearTimeout(exitTimer); exitTimer = setTimeout(function () { exitArmed = false; }, 2000);
  }
  (function () { var A = plug('App'); if (A && A.addListener) A.addListener('backButton', onHardBack); })();

  /* ---------- views ---------- */
  function statusClass(st) { return st === 'overdue' ? 'overdue' : st === 'soon' ? 'soon' : 'ok'; }

  function viewHome() {
    var all = SB.allStatuses(S, Date.now());
    var need = all.filter(function (x) { return x.st.state !== 'ok'; });
    var over = need.filter(function (x) { return x.st.state === 'overdue'; }).length, soon = need.length - over;
    var big, cls = '', sub = SB.plural(S.items.length, 'item') + ' tracked';
    if (!S.items.length) { big = 'Welcome'; sub = 'Service, papers and expiry dates in one place'; }
    else if (over) { big = over + ' overdue'; cls = 'bad'; if (soon) sub = soon + ' more due soon'; }
    else if (soon) { big = soon + ' due soon'; cls = 'warn'; }
    else { big = 'All on track'; cls = 'ok'; }

    var html = '<div class="page"><div class="hero"><div class="bar"><span class="brand">ServiceBook</span><button class="pill" data-a="settings" aria-label="Settings">⚙ Settings</button></div>' +
      '<div class="big ' + cls + '">' + esc(big) + '</div><div class="sub">' + esc(sub) + '</div></div>';

    if (!S.items.length) {
      html += '<div class="card empty"><div class="em">🚗🏠</div><h2>Add your first vehicle or appliance</h2><p>Keep service history, RC and insurance papers, and get reminded before anything expires.</p><button class="bigbtn" data-a="add-item">+ Add</button></div>';
    } else {
      if (need.length) {
        html += '<div class="sec"><h2>Needs attention</h2>' + need.slice(0, 8).map(function (x) {
          var k = SB.KINDS[x.item.kind];
          return '<button class="row card ' + statusClass(x.st.state) + '" data-a="open-item" data-id="' + x.item.id + '" data-tab="reminders"><span class="ico">' + k.icon + '</span>' +
            '<span class="grow"><span class="t1">' + esc(x.rem.label) + '</span><span class="t2 ' + statusClass(x.st.state) + '" style="display:block">' + esc(x.item.name) + ' · ' + esc(x.st.text) + '</span></span><span class="chev">›</span></button>';
        }).join('') + '</div>';
      }
      html += '<div class="sec"><h2>Your things</h2>' + S.items.map(function (it) {
        var mine = all.filter(function (x) { return x.item.id === it.id; }), k = SB.KINDS[it.kind];
        var worst = mine.length ? mine[0].st.state : null;
        var line = mine.length ? mine[0].rem.label + ' · ' + mine[0].st.text : (it.sub || 'No reminders yet');
        return '<button class="row card ' + (worst ? statusClass(worst) : '') + '" data-a="open-item" data-id="' + it.id + '" data-tab="timeline"><span class="ico">' + k.icon + '</span>' +
          '<span class="grow"><span class="t1">' + esc(it.name) + '</span><span class="t2" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(line) + '</span></span>' +
          (worst && worst !== 'ok' ? '<span class="tag ' + worst + '">' + (worst === 'overdue' ? 'Overdue' : 'Due soon') + '</span>' : worst ? '<span class="tag ok">OK</span>' : '') + '</button>';
      }).join('') + '</div>';
      html += '<button class="fab" data-a="add-item">+ Add</button>';
    }
    return html + '</div>';
  }

  function viewItem(id) {
    var it = find(S.items, id); if (!it) return viewHome();
    var k = SB.KINDS[it.kind], odo = SB.bestOdo(it, S.entries), veh = isVehicle(it);
    var html = '<div class="page"><div class="hero"><div class="bar"><button class="back" data-a="back" aria-label="Back">‹</button><button class="pill" data-a="edit-item" data-id="' + it.id + '">Edit</button></div>' +
      '<div class="title">' + k.icon + ' ' + esc(it.name) + '</div>' +
      '<div class="chiprow">' + (it.sub ? '<span class="hchip">' + esc(it.sub) + '</span>' : '') +
      (veh ? '<button class="hchip" data-a="odo" data-id="' + it.id + '">' + (odo != null ? '🛣 ' + SB.fmtKm(odo) : '+ Add odometer') + '</button>' : '') + '</div></div>';

    html += '<div class="tabs">' + [['timeline', 'Timeline'], ['reminders', 'Reminders'], ['docs', 'Documents']].map(function (t) {
      return '<button class="' + (ui.tab === t[0] ? 'on' : '') + '" data-a="tab" data-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div><div class="sec">';

    var cta;
    if (ui.tab === 'timeline') {
      var es = S.entries.filter(function (e) { return e.itemId === it.id; }).sort(function (a, b) { return b.t - a.t || (b.km || 0) - (a.km || 0); });
      var spent = SB.yearCost(S.entries, it.id, Date.now());
      if (!es.length) html += '<div class="card empty" style="margin:0"><div class="em">🧰</div><h2>No history yet</h2><p>Add your last service so reminders start from the right point.</p></div>';
      else {
        if (spent) html += '<p class="note">Spent ' + SB.fmtMoney(spent) + ' in the last 12 months</p>';
        html += '<div class="tl">' + es.map(function (e) {
          var ty = SB.entryType(it.kind, e.type), meta = [SB.fmtDate(e.t)];
          if (e.km != null) meta.push(SB.fmtKm(e.km)); if (e.cost) meta.push(SB.fmtMoney(e.cost));
          return '<button class="e" data-a="edit-entry" data-id="' + e.id + '"><span class="ico">' + ty.icon + '</span><span class="body"><div class="t1">' + esc(e.title || ty.name) + '</div><div class="meta">' + esc(meta.join(' · ')) + '</div>' + (e.note ? '<div class="nt">' + esc(e.note) + '</div>' : '') + '</span></button>';
        }).join('') + '</div>';
      }
      cta = '<button class="bigbtn" data-a="add-entry">+ Log service</button>';
    } else if (ui.tab === 'reminders') {
      var mine = SB.allStatuses(S, Date.now()).filter(function (x) { return x.item.id === it.id; });
      var have = {}; mine.forEach(function (x) { if (x.rem.tid) have[x.rem.tid] = 1; });
      var ps = SB.presets(it.kind).filter(function (p) { return !have[p.tid]; });
      if (ps.length) html += '<h2>' + (mine.length ? 'Add another' : 'Add common reminders') + '</h2><div class="presets">' + ps.map(function (p) {
        return '<button class="preset" data-a="preset" data-tid="' + p.tid + '">' + p.icon + ' ' + esc(p.label) + '</button>';
      }).join('') + '</div>';
      html += mine.map(function (x) {
        var r = x.rem;
        return '<div class="row card ' + statusClass(x.st.state) + '" style="display:block"><button style="width:100%;display:block" data-a="edit-rem" data-id="' + r.id + '"><div class="t1">' + esc(r.label) + '</div><div class="t2 ' + statusClass(x.st.state) + '">' + esc(x.st.text) + '</div></button>' +
          '<div class="btns">' + (r.type === 'interval' ? '<button class="btn-s pri" data-a="done" data-id="' + r.id + '">Mark done</button>' : '<button class="btn-s pri" data-a="renew" data-id="' + r.id + '">Renewed</button>') + '</div></div>';
      }).join('');
      cta = '<button class="bigbtn" data-a="add-rem">+ Custom reminder</button>';
    } else {
      var ds = S.docs.filter(function (d) { return d.itemId === it.id; }).sort(function (a, b) { return b.added - a.added; });
      if (!ds.length) html += '<div class="card empty" style="margin:0"><div class="em">📂</div><h2>No documents yet</h2><p>Keep RC, insurance, PUC and loan papers as photos or PDFs, available offline.</p></div>';
      else html += '<div class="docs">' + ds.map(function (d) {
        var c = SB.docCat(d.cat), ex = '';
        if (d.expires) { var st = SB.status({ type: 'expiry', due: d.expires }, it, Date.now()); ex = '<div class="t2 ' + statusClass(st.state) + '">' + esc(st.text) + '</div>'; }
        return '<button class="doc" data-a="view-doc" data-id="' + d.id + '"><div class="th" style="' + (d.thumb ? 'background-image:url(' + d.thumb + ')' : '') + '">' + (d.thumb ? '' : c.icon) + (d.mime === 'application/pdf' ? '<b>PDF</b>' : '') + '</div><div class="in"><div class="t1">' + esc(d.name || c.name) + '</div><div class="t2">' + esc(c.name) + '</div>' + ex + '</div></button>';
      }).join('') + '</div>';
      cta = '<button class="bigbtn" data-a="add-doc">+ Add document</button>';
    }
    return html + '</div></div><div class="bar-bottom">' + cta + '</div>';
  }

  /* ---------- render ---------- */
  function currentItemLayer() {
    for (var i = ui.layers.length - 1; i >= 0; i--) if (ui.layers[i].t === 'item') return ui.layers[i];
    return null;
  }
  function render() {
    var old = $('.page', appEl), key = old ? appEl.getAttribute('data-key') : null;
    if (old && key) scrollMem[key] = old.scrollTop;
    var il = currentItemLayer(), item = il && find(S.items, il.id);
    var k = item ? 'item:' + item.id + ':' + ui.tab : 'home';
    appEl.setAttribute('data-key', k);
    appEl.innerHTML = item ? viewItem(item.id) : viewHome();
    var pg = $('.page', appEl); if (pg && scrollMem[k]) pg.scrollTop = scrollMem[k];

    layerEl.innerHTML = '';
    var top = ui.layers[ui.layers.length - 1];
    if (top && top.t === 'sheet') showSheet(top);
    else if (top && top.t === 'viewer') showViewer(top);
  }

  /* ---------- forms: shared bits ---------- */
  function opts(name, list, sel) {
    return '<div class="opts" data-opts="' + name + '">' + list.map(function (o) {
      return '<button type="button" class="opt ' + (o.id === sel ? 'on' : '') + '" data-v="' + o.id + '">' + (o.icon ? o.icon + ' ' : '') + esc(o.name) + '</button>';
    }).join('') + '</div>';
  }
  function bindOpts(root, name, cb) {
    var box = $('[data-opts="' + name + '"]', root);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('.opt'); if (!b) return;
      $$('.opt', box).forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); cb(b.getAttribute('data-v'));
    });
  }
  function field(label, inner, cls) { return '<label class="field ' + (cls || '') + '"><span>' + label + '</span>' + inner + '</label>'; }
  function openSheet(name, arg) { push({ t: 'sheet', name: name, arg: arg || {} }); }
  function sheetShell(title, body) {
    layerEl.innerHTML = '<div class="back-drop" data-a="back"></div><div class="sheet" role="dialog"><h1>' + esc(title) + '</h1>' + body + '</div>';
    return $('.sheet', layerEl);
  }
  function armDelete(btn, fn) {
    btn.addEventListener('click', function () {
      if (!btn.getAttribute('data-sure')) { btn.setAttribute('data-sure', 1); btn.textContent = 'Tap again to delete'; return; }
      fn();
    });
  }

  function showSheet(L) {
    ({ item: sheetItem, entry: sheetEntry, rem: sheetRem, done: sheetDone, renew: sheetRenew, doc: sheetDoc, odo: sheetOdo, settings: sheetSettings })[L.name](L.arg);
  }

  /* ---------- sheet: add / edit item ---------- */
  function sheetItem(a) {
    var ex = a.id ? find(S.items, a.id) : null, kind = ex ? ex.kind : 'car';
    var kinds = Object.keys(SB.KINDS).map(function (id) { return { id: id, name: SB.KINDS[id].name, icon: SB.KINDS[id].icon }; });
    var el = sheetShell(ex ? 'Edit' : 'What are you tracking?',
      (ex ? '' : opts('kind', kinds, kind)) +
      field('Name', '<input id="f-name" maxlength="40" placeholder="' + (ex ? '' : 'e.g. Swift, Activa, Kitchen RO') + '" value="' + esc(ex ? ex.name : '') + '">') +
      field('<span id="sublbl"></span>', '<input id="f-sub" maxlength="40" value="' + esc(ex ? ex.sub : '') + '">') +
      field('Odometer now (km), optional', '<input id="f-odo" inputmode="numeric" placeholder="e.g. 24500" value="' + (ex && ex.odo != null ? ex.odo : '') + '">', 'odo') +
      '<div class="err" id="err"></div><button class="btn" id="save">' + (ex ? 'Save' : 'Add') + '</button>' +
      (ex ? '<button class="btn danger" id="del">Delete this and all its history</button>' : ''));
    function sync() {
      var v = SB.KINDS[kind].vehicle;
      $('.odo', el).classList.toggle('hide', !v);
      $('#sublbl', el).textContent = v ? 'Registration number, optional' : 'Brand / model, optional';
    }
    sync();
    if (!ex) bindOpts(el, 'kind', function (v) { kind = v; sync(); });
    $('#save', el).onclick = function () {
      var name = $('#f-name', el).value.trim();
      if (!name) { $('#err', el).textContent = 'Give it a name.'; return; }
      var sub = $('#f-sub', el).value.trim(), odo = SB.KINDS[kind].vehicle ? num($('#f-odo', el).value) : null;
      if (ex) { ex.name = name; ex.sub = sub; ex.odo = odo; save(); back(); return; }
      var it = { id: uid(), kind: kind, name: name, sub: sub, odo: odo, created: Date.now() };
      S.items.push(it); save(); ui.tab = 'reminders';
      replaceTop({ t: 'item', id: it.id });
    };
    if (ex) armDelete($('#del', el), async function () {
      S.entries = S.entries.filter(function (e) { return e.itemId !== ex.id; });
      S.rems = S.rems.filter(function (r) { return r.itemId !== ex.id; });
      var gone = S.docs.filter(function (d) { return d.itemId === ex.id; });
      S.docs = S.docs.filter(function (d) { return d.itemId !== ex.id; });
      S.items = S.items.filter(function (i) { return i.id !== ex.id; });
      for (var i = 0; i < gone.length; i++) { try { await delBlob(gone[i].id); } catch (e) {} }
      save(); history.go(-2);
    });
  }

  /* ---------- sheet: log service entry ---------- */
  function sheetEntry(a) {
    var it = find(S.items, a.itemId), ex = a.id ? find(S.entries, a.id) : null, veh = isVehicle(it);
    var types = SB.entryTypes(it.kind), type = ex ? ex.type : types[0].id, odo = SB.bestOdo(it, S.entries);
    var el = sheetShell(ex ? 'Edit entry' : 'Log service',
      opts('type', types, type) +
      field('What was it?', '<input id="f-title" maxlength="40" placeholder="e.g. Battery replaced" value="' + esc(ex && ex.title && ex.type === 'other' ? ex.title : '') + '">', 'ttl') +
      '<div class="two">' + field('Date', '<input id="f-date" type="date" value="' + SB.toISO(ex ? ex.t : today()) + '">') +
      (veh ? field('Odometer (km)', '<input id="f-km" inputmode="numeric" placeholder="optional" value="' + (ex ? (ex.km != null ? ex.km : '') : (odo != null ? odo : '')) + '">') : '') + '</div>' +
      field('Cost (₹), optional', '<input id="f-cost" inputmode="numeric" value="' + (ex && ex.cost ? ex.cost : '') + '">') +
      field('Note, optional', '<textarea id="f-note" maxlength="300" placeholder="Garage name, parts, pressure…">' + esc(ex ? ex.note : '') + '</textarea>') +
      '<div class="err" id="err"></div><button class="btn" id="save">Save</button>' + (ex ? '<button class="btn danger" id="del">Delete entry</button>' : ''));
    function sync() { $('.ttl', el).classList.toggle('hide', type !== 'other'); }
    sync(); bindOpts(el, 'type', function (v) { type = v; sync(); });
    $('#save', el).onclick = function () {
      var t = SB.fromISO($('#f-date', el).value) || today(), km = veh ? num($('#f-km', el).value) : null, cost = num($('#f-cost', el).value);
      var title = type === 'other' ? $('#f-title', el).value.trim() : '', note = $('#f-note', el).value.trim();
      var rec = ex || { id: uid(), itemId: it.id };
      rec.type = type; rec.title = title; rec.t = t; rec.km = km; rec.cost = cost; rec.note = note;
      if (!ex) S.entries.push(rec);
      if (km != null && (it.odo == null || km > it.odo)) it.odo = km;
      var reset = [];
      if (!ex) S.rems.forEach(function (r, i) {
        if (r.itemId === it.id && r.type === 'interval' && r.tid === type) { S.rems[i] = SB.markDone(r, t, km != null ? km : (it.odo != null ? it.odo : null)); reset.push(r.label); }
      });
      save(); back();
      if (reset.length) toast(reset.join(', ') + ' reminder reset');
    };
    if (ex) armDelete($('#del', el), function () { S.entries = S.entries.filter(function (e) { return e.id !== ex.id; }); save(); back(); });
  }

  /* ---------- sheet: reminder (add / edit) ---------- */
  function sheetRem(a) {
    var it = find(S.items, a.itemId), ex = a.id ? find(S.rems, a.id) : null, veh = isVehicle(it);
    var pr = !ex && a.tid ? SB.presets(it.kind).filter(function (p) { return p.tid === a.tid; })[0] : null;
    var d = ex || pr || { type: 'expiry' };
    var type = d.type, odo = SB.bestOdo(it, S.entries), tid = ex ? ex.tid : (pr ? pr.tid : '');
    var el = sheetShell(ex ? 'Edit reminder' : 'New reminder',
      field('Name', '<input id="f-label" maxlength="40" placeholder="e.g. Insurance, Oil change" value="' + esc(d.label || '') + '">') +
      opts('type', [{ id: 'expiry', name: 'Expires on a date', icon: '📅' }, { id: 'interval', name: 'Repeats', icon: '🔁' }], type) +
      '<div class="m-expiry">' + field('Expiry date', '<input id="f-due" type="date" value="' + (ex && ex.due != null ? SB.toISO(ex.due) : '') + '">') + '</div>' +
      '<div class="m-interval"><div class="two">' + field('Every (months)', '<input id="f-months" inputmode="numeric" value="' + (d.months || '') + '">') +
      (veh ? field('Every (km)', '<input id="f-km" inputmode="numeric" value="' + (d.km || '') + '">') : '') + '</div>' +
      '<div class="two">' + field('Last done on', '<input id="f-last" type="date" value="' + SB.toISO(ex && ex.lastDate != null ? ex.lastDate : today()) + '">') +
      (veh ? field('Odometer then (km)', '<input id="f-lastkm" inputmode="numeric" value="' + (ex && ex.lastKm != null ? ex.lastKm : (odo != null ? odo : '')) + '">') : '') + '</div>' +
      '<p class="small" style="margin-bottom:12px">The next due date and km are counted from the last time it was done.</p></div>' +
      '<div class="err" id="err"></div><button class="btn" id="save">Save</button>' + (ex ? '<button class="btn danger" id="del">Delete reminder</button>' : ''));
    function sync() { $('.m-expiry', el).classList.toggle('hide', type !== 'expiry'); $('.m-interval', el).classList.toggle('hide', type !== 'interval'); }
    sync(); bindOpts(el, 'type', function (v) { type = v; sync(); });
    $('#save', el).onclick = function () {
      var label = $('#f-label', el).value.trim(), err = $('#err', el);
      if (!label) { err.textContent = 'Give the reminder a name.'; return; }
      var rec = { id: ex ? ex.id : uid(), itemId: it.id, label: label, tid: tid, type: type };
      if (type === 'expiry') {
        var due = SB.fromISO($('#f-due', el).value);
        if (due == null) { err.textContent = 'Pick the expiry date.'; return; }
        rec.due = due;
      } else {
        var months = num($('#f-months', el).value), km = veh ? num($('#f-km', el).value) : null;
        if (!months && !km) { err.textContent = 'Set how often: months, km, or both.'; return; }
        rec.months = months; rec.km = km;
        rec.lastDate = SB.fromISO($('#f-last', el).value) || today();
        if (km) {
          var lk = num($('#f-lastkm', el).value); if (lk == null) lk = odo;
          if (lk == null) { err.textContent = 'Enter the odometer reading at the last service.'; return; }
          rec.lastKm = lk;
          if (it.odo == null) it.odo = lk;
        }
      }
      if (ex) S.rems[S.rems.indexOf(ex)] = rec; else S.rems.push(rec);
      save(); back(); askNotif();
    };
    if (ex) armDelete($('#del', el), function () { S.rems = S.rems.filter(function (r) { return r.id !== ex.id; }); save(); back(); });
  }

  /* ---------- sheet: mark interval reminder done ---------- */
  function sheetDone(a) {
    var r = find(S.rems, a.id), it = find(S.items, r.itemId), veh = isVehicle(it), odo = SB.bestOdo(it, S.entries);
    var el = sheetShell(r.label + ' done',
      '<div class="two">' + field('Date', '<input id="f-date" type="date" value="' + SB.toISO(today()) + '">') +
      (veh ? field('Odometer (km)', '<input id="f-km" inputmode="numeric" value="' + (odo != null ? odo : '') + '">') : '') + '</div>' +
      field('Cost (₹), optional', '<input id="f-cost" inputmode="numeric">') +
      '<button class="btn" id="save">Save</button>');
    $('#save', el).onclick = function () {
      var t = SB.fromISO($('#f-date', el).value) || today(), km = veh ? num($('#f-km', el).value) : null, cost = num($('#f-cost', el).value);
      S.rems[S.rems.indexOf(r)] = SB.markDone(r, t, km);
      var valid = SB.entryTypes(it.kind).some(function (x) { return x.id === r.tid; });
      S.entries.push({ id: uid(), itemId: it.id, type: valid ? r.tid : 'other', title: valid ? '' : r.label, t: t, km: km, cost: cost, note: '' });
      if (km != null && (it.odo == null || km > it.odo)) it.odo = km;
      save(); back(); toast(r.label + ' logged. Next one is set.');
    };
  }

  /* ---------- sheet: renew expiry ---------- */
  function sheetRenew(a) {
    var r = find(S.rems, a.id), base = r.due != null && r.due > today() ? r.due : today();
    var el = sheetShell(r.label + ' renewed',
      field('New expiry date', '<input id="f-due" type="date" value="' + SB.toISO(SB.addMonths(base, 12)) + '">') +
      field('Cost (₹), optional', '<input id="f-cost" inputmode="numeric">') +
      '<div class="err" id="err"></div><button class="btn" id="save">Save</button>');
    $('#save', el).onclick = function () {
      var due = SB.fromISO($('#f-due', el).value);
      if (due == null) { $('#err', el).textContent = 'Pick the new expiry date.'; return; }
      r.due = due;
      S.entries.push({ id: uid(), itemId: r.itemId, type: 'other', title: 'Renewed ' + r.label, t: today(), km: null, cost: num($('#f-cost', el).value), note: '' });
      save(); back(); toast('Renewed until ' + SB.fmtDate(due));
    };
  }

  /* ---------- sheet: odometer ---------- */
  function sheetOdo(a) {
    var it = find(S.items, a.id), odo = SB.bestOdo(it, S.entries);
    var el = sheetShell('Odometer now', field('Kilometres', '<input id="f-km" inputmode="numeric" value="' + (odo != null ? odo : '') + '">') + '<button class="btn" id="save">Save</button>');
    setTimeout(function () { var i = $('#f-km', el); if (i) i.focus(); }, 250);
    $('#save', el).onclick = function () { var v = num($('#f-km', el).value); if (v != null) { it.odo = v; save(); } back(); };
  }

  /* ---------- sheet: add document ---------- */
  function sheetDoc(a) {
    var it = find(S.items, a.itemId), cats = SB.docCats(it.kind), cat = cats[0].id, file = null;
    var el = sheetShell('Add document',
      opts('cat', cats, cat) +
      '<input id="f-file" type="file" accept="image/*,application/pdf" class="hide">' +
      '<button type="button" class="filebtn" id="pick">📎 Choose photo or PDF</button>' +
      field('Name, optional', '<input id="f-name" maxlength="40" placeholder="e.g. HDFC policy 2026">') +
      field('Expires on, optional', '<input id="f-exp" type="date">', 'exp') +
      '<p class="small exp" style="margin-bottom:10px">Setting a date creates a reminder automatically.</p>' +
      '<div class="err" id="err"></div><button class="btn" id="save">Save</button>');
    function sync() { var c = SB.docCat(cat); $$('.exp', el).forEach(function (x) { x.classList.toggle('hide', !c.remTid); }); }
    sync(); bindOpts(el, 'cat', function (v) { cat = v; sync(); });
    $('#pick', el).onclick = function () { $('#f-file', el).click(); };
    $('#f-file', el).onchange = function (e) {
      file = e.target.files && e.target.files[0]; var b = $('#pick', el);
      if (file) { b.textContent = '✓ ' + file.name; b.classList.add('has'); }
    };
    $('#save', el).onclick = async function () {
      var err = $('#err', el), btn = $('#save', el);
      if (!file) { err.textContent = 'Choose a photo or PDF first.'; return; }
      var isImg = /^image\//.test(file.type), isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      if (!isImg && !isPdf) { err.textContent = 'Only photos and PDFs are supported.'; return; }
      if (isPdf && file.size > 15 * 1048576) { err.textContent = 'That PDF is over 15 MB.'; return; }
      btn.disabled = true; btn.textContent = 'Saving…';
      try {
        var blob = file, thumb = '', mime = 'application/pdf';
        if (isImg) {
          try { var img = await loadImage(file); blob = await scaled(img, 1800, 0.82); thumb = await toDataURL(await scaled(img, 220, 0.7)); mime = 'image/jpeg'; }
          catch (e) { blob = file; mime = file.type; }
        }
        var id = uid(), c = SB.docCat(cat), exp = c.remTid ? SB.fromISO($('#f-exp', el).value) : null;
        await putBlob(id, blob);
        S.docs.push({ id: id, itemId: it.id, cat: cat, name: $('#f-name', el).value.trim(), mime: mime, size: blob.size, added: Date.now(), thumb: thumb, expires: exp });
        if (exp != null) {
          var r = S.rems.filter(function (x) { return x.itemId === it.id && x.tid === c.remTid && x.type === 'expiry'; })[0];
          if (r) r.due = exp; else S.rems.push({ id: uid(), itemId: it.id, label: c.remLabel, tid: c.remTid, type: 'expiry', due: exp });
        }
        save(); back(); if (exp != null) askNotif();
      } catch (e) { btn.disabled = false; btn.textContent = 'Save'; err.textContent = 'Could not store the file. Is the phone storage full?'; }
    };
  }

  /* ---------- viewer ---------- */
  async function showViewer(L) {
    var d = find(S.docs, L.id); if (!d) { back(); return; }
    var c = SB.docCat(d.cat), name = d.name || c.name;
    layerEl.innerHTML = '<div class="viewer"><div class="vt"><button class="back" data-a="back" aria-label="Close">‹</button><span class="grow">' + esc(name) + '</span><button class="pill" id="share">Share</button><button class="pill" id="del">Delete</button></div><div class="vb" id="vb"><div class="msg">Loading…</div></div></div>';
    var vb = $('#vb', layerEl), blob = null;
    armDelete($('#del', layerEl), async function () {
      S.docs = S.docs.filter(function (x) { return x.id !== d.id; }); try { await delBlob(d.id); } catch (e) {} save(); back();
    });
    try { blob = await getBlob(d.id); } catch (e) {}
    if (!blob) { vb.innerHTML = '<div class="msg">This file could not be found.</div>'; return; }
    var ext = d.mime === 'application/pdf' ? '.pdf' : '.jpg';
    $('#share', layerEl).onclick = function () { shareBlob(blob, safeName(name) + ext, name).catch(function () { toast('Could not share'); }); };
    if (d.mime !== 'application/pdf') {
      var img = new Image(); img.src = URL.createObjectURL(blob); img.onclick = function () { img.classList.toggle('zoom'); };
      vb.innerHTML = ''; vb.appendChild(img); return;
    }
    if (!window.pdfjsLib) { vb.innerHTML = '<div class="msg">PDF preview is not available here.<br>Use Share to open it in another app.</div>'; return; }
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
      var pdf = await pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
      vb.innerHTML = '';
      var w = Math.min(window.innerWidth, 900) * (window.devicePixelRatio || 1);
      for (var p = 1; p <= Math.min(pdf.numPages, 20); p++) {
        var page = await pdf.getPage(p), vp0 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: w / vp0.width });
        var cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; vb.appendChild(cv);
        await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      }
    } catch (e) { vb.innerHTML = '<div class="msg">Could not show this PDF here.<br>Use Share to open it in another app.</div>'; }
  }

  /* ---------- settings + backup ---------- */
  function sheetSettings() {
    var LN = plug('LocalNotifications');
    var el = sheetShell('Settings',
      '<p class="small" style="margin-bottom:12px">Everything stays on this phone. No account, no ads, works offline.</p>' +
      (LN ? '<button class="btn alt" id="notif">🔔 Turn on reminder notifications</button>' : '') +
      '<div class="sep"></div><h3 style="font-size:15px;margin-bottom:4px">Backup</h3>' +
      '<p class="small">Your data lives only on this phone. Uninstalling the app erases it. Save a backup file to Drive or WhatsApp now and then.</p>' +
      '<button class="btn alt" id="bk">Share backup file</button>' +
      '<input id="rf" type="file" accept=".json,application/json" class="hide"><button class="btn alt" id="rs">Restore from a backup file</button>' +
      '<div class="err" id="err" style="margin-top:8px"></div>' +
      '<div class="sep"></div><button class="btn danger" id="wipe">Erase all my data</button>');
    if (LN) $('#notif', el).onclick = async function () { toast((await askNotif()) ? 'Reminders are on' : 'Notifications are blocked in phone settings'); };
    $('#bk', el).onclick = async function () {
      var b = $('#bk', el); b.textContent = 'Preparing…';
      try {
        var docs = [];
        for (var i = 0; i < S.docs.length; i++) { var bl = await getBlob(S.docs[i].id); if (bl) docs.push({ id: S.docs[i].id, data: await toDataURL(bl) }); }
        var out = new Blob([JSON.stringify({ app: 'servicebook', v: 1, state: S, docs: docs })], { type: 'application/json' });
        await shareBlob(out, 'servicebook-backup-' + SB.toISO(Date.now()) + '.json', 'ServiceBook backup');
      } catch (e) { $('#err', el).textContent = 'Could not create the backup.'; }
      b.textContent = 'Share backup file';
    };
    $('#rs', el).onclick = function () { $('#rf', el).click(); };
    var armed = false;
    $('#rf', el).onchange = async function (e) {
      var f = e.target.files && e.target.files[0], err = $('#err', el); if (!f) return;
      try {
        var o = JSON.parse(await readText(f));
        if (o.app !== 'servicebook' || !o.state || !Array.isArray(o.state.items)) throw 0;
        if (!armed) { armed = true; err.textContent = 'This replaces everything on this phone. Choose the file again to confirm.'; e.target.value = ''; return; }
        await clearBlobs();
        for (var i = 0; i < (o.docs || []).length; i++) { var bl = await (await fetch(o.docs[i].data)).blob(); await putBlob(o.docs[i].id, bl); }
        localStorage.setItem(KEY, JSON.stringify(o.state)); location.reload();
      } catch (x) { err.textContent = 'That is not a ServiceBook backup file.'; armed = false; }
    };
    armDelete($('#wipe', el), async function () { try { await clearBlobs(); } catch (e) {} localStorage.removeItem(KEY); location.reload(); });
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-a]'); if (!el) return;
    var a = el.getAttribute('data-a'), id = el.getAttribute('data-id'), il = currentItemLayer(), itemId = il && il.id;
    switch (a) {
      case 'back': return back();
      case 'settings': return openSheet('settings');
      case 'add-item': return openSheet('item');
      case 'edit-item': return openSheet('item', { id: id });
      case 'open-item': ui.tab = el.getAttribute('data-tab') || 'timeline'; return push({ t: 'item', id: id });
      case 'tab': ui.tab = el.getAttribute('data-tab'); return render();
      case 'odo': return openSheet('odo', { id: id });
      case 'add-entry': return openSheet('entry', { itemId: itemId });
      case 'edit-entry': return openSheet('entry', { itemId: itemId, id: id });
      case 'preset': return openSheet('rem', { itemId: itemId, tid: el.getAttribute('data-tid') });
      case 'add-rem': return openSheet('rem', { itemId: itemId });
      case 'edit-rem': return openSheet('rem', { itemId: itemId, id: id });
      case 'done': return openSheet('done', { id: id });
      case 'renew': return openSheet('renew', { id: id });
      case 'add-doc': return openSheet('doc', { itemId: itemId });
      case 'view-doc': return push({ t: 'viewer', id: id });
    }
  });

  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  history.replaceState({ n: 0 }, '');
  render();
  resched();
})();

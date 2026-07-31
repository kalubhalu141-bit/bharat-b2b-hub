/* b2b-hub.js — Marketplace Hub: Tradeshows | Tenders | BuyLeads | Articles | Countries
   TradeIndia/IndiaMART convergent. Uses /api/content/*. No keys. */
(function () {
  'use strict';
  var TABS = [
    ['tradeshows', '🎪 Tradeshows'],
    ['tenders', '📋 Tenders'],
    ['buyleads', '🛒 Buy Leads'],
    ['articles', '📰 Trade Articles'],
    ['countries', '🌍 Export Countries']
  ];
  var state = { tab: 'tradeshows', q: '', country: '' };

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function $(id) { return document.getElementById(id); }

  function tabsHTML() {
    return TABS.map(function (t) {
      return '<button class="hub-tab' + (state.tab === t[0] ? ' on' : '') + '" onclick="HUB.tab(\'' + t[0] + '\')">' + t[1] + '</button>';
    }).join('');
  }

  function searchHTML() {
    var ph = state.tab === 'buyleads' ? 'Search products…' : state.tab === 'tenders' ? 'Search tenders…' : state.tab === 'articles' ? 'Search articles…' : 'Search city / industry…';
    return '<input id="hubQ" class="hub-q" placeholder="' + ph + '" value="' + esc(state.q) + '" onkeyup="if(event.key===\'Enter\')HUB.search()">' +
      (state.tab === 'buyleads' ? '<select id="hubCountry" onchange="HUB.country(this.value)"><option value="">All countries</option><option>UAE</option><option>Bangladesh</option><option>Vietnam</option><option>Germany</option><option>United Kingdom</option><option>United States</option><option>Singapore</option><option>Saudi Arabia</option><option>Australia</option><option>Kenya</option><option>South Africa</option><option>Egypt</option><option>Indonesia</option><option>Sri Lanka</option><option>Oman</option></select>' : '') +
      '<button class="btn" onclick="HUB.search()">Search</button>';
  }

  function render() {
    var v = $('view-hub');
    if (!v) return;
    v.innerHTML = '<div class="hub-head"><h2>🌐 Marketplace Hub</h2><p>Trade shows, live tenders, global buy leads, trade intelligence — free.</p></div>' +
      '<div class="hub-tabs">' + tabsHTML() + '</div>' +
      '<div class="hub-bar">' + searchHTML() + '</div>' +
      '<div id="hubBody" class="hub-body"><div class="hub-load">Loading…</div></div>';
    load();
  }

  function load() {
    var body = $('hubBody');
    if (!body) return;
    body.innerHTML = '<div class="hub-load">Loading…</div>';
    var url = '/api/content/' + state.tab + '?q=' + encodeURIComponent(state.q) + (state.country ? '&country=' + encodeURIComponent(state.country) : '');
    fetch(url).then(function (r) { return r.json(); }).then(function (j) {
      body.innerHTML = renderTab(j);
    }).catch(function () { body.innerHTML = '<div class="hub-load">Failed to load — is the server running?</div>'; });
  }

  function domainUI() {
    return '<div class="hub-card" style="grid-column:1/-1"><div class="ts-name">🔎 Domain Finder (Book Domains)</div>' +
      '<div class="ts-meta">Check .in / .com / .io availability for your business — free RDAP registry lookup (TradeIndia charges for this).</div>' +
      '<div class="hub-bar" style="margin:10px 0 0"><input id="domQ" class="hub-q" placeholder="yourbusiness.in" onkeyup="if(event.key===\'Enter\')HUB.domain()">' +
      '<button class="btn" onclick="HUB.domain()">Check</button></div><div id="domRes" class="ts-meta" style="margin-top:8px;font-weight:600">—</div></div>';
  }

  function renderTab(j) {
    if (!j || !j.ok) return '<div class="hub-load">No data.</div>';
    if (state.tab === 'tradeshows') {
      return '<div class="hub-grid">' + (j.tradeshows || []).map(function (t) {
        return '<div class="hub-card ts"><div class="ts-name">' + esc(t.name) + '</div>' +
          '<div class="ts-meta">📍 ' + esc(t.city) + ', ' + esc(t.state) + '</div>' +
          '<div class="ts-meta">🏛 ' + esc(t.venue) + '</div>' +
          '<div class="ts-meta">🏭 ' + esc(t.industry) + '</div>' +
          '<div class="ts-meta">📅 ' + esc(t.dates) + ' · ' + esc(t.freq) + '</div>' +
          '<div class="ts-booth">Stall: ' + esc(t.booth) + '</div>' +
          '<button class="btn ghost sm" onclick="HUB.book(\'' + t.id + '\')">📌 Register Interest</button></div>';
      }).join('') + '</div>';
    }
    if (state.tab === 'tenders') {
      return '<div class="hub-list">' + (j.tenders || []).map(function (t) {
        return '<div class="hub-card tn"><div class="ts-name">' + esc(t.title) + '</div>' +
          '<div class="ts-meta">🏢 ' + esc(t.org) + '</div>' +
          '<div class="ts-meta">🔖 ' + esc(t.sector) + ' · ' + esc(t.state) + '</div>' +
          '<div class="ts-meta">💰 ' + esc(t.value) + ' · ⏳ Due ' + esc(t.due) + '</div>' +
          '<button class="btn ghost sm" onclick="HUB.book(\'' + t.id + '\')">🤝 Express Interest</button></div>';
      }).join('') + '</div>';
    }
    if (state.tab === 'buyleads') {
      return '<div class="hub-grid">' + (j.buyleads || []).map(function (b) {
        return '<div class="hub-card bl"><div class="ts-name">' + esc(b.product) + '</div>' +
          '<div class="ts-meta">📦 ' + esc(b.qty) + ' ' + esc(b.unit) + '</div>' +
          '<div class="ts-meta">🌍 ' + esc(b.city) + ', ' + esc(b.country) + ' · ' + esc(b.date) + '</div>' +
          '<button class="btn ghost sm" onclick="HUB.book(\'' + b.id + '\')">💬 Contact Buyer</button></div>';
      }).join('') + '</div>';
    }
    if (state.tab === 'articles') {
      return '<div class="hub-list">' + (j.articles || []).map(function (a) {
        return '<div class="hub-card ar"><div class="ts-name">📄 ' + esc(a.title) + '</div>' +
          '<div class="ts-meta">🏷 ' + esc(a.tag) + ' · ' + a.mins + ' min read · ' + esc(a.date) + '</div>' +
          '<button class="btn ghost sm" onclick="HUB.book(\'' + a.id + '\')">🔖 Save</button></div>';
      }).join('') + '</div>';
    }
    return '<div class="hub-grid">' + (j.countries || []).map(function (c) {
      return '<div class="hub-card co"><div class="ts-name">' + esc(c.name) + '</div>' +
        '<div class="ts-meta">📈 India exports: ' + esc(c.exports) + '</div>' +
        '<div class="ts-meta">Top: ' + esc(c.top) + '</div>' +
        '<div class="ts-meta opp">Opportunities: ' + (c.opportunities || []).map(esc).join(' · ') + '</div></div>';
    }).join('') + '</div>' + domainUI();
  }

  window.HUB = {
    tab: function (t) { state.tab = t; state.q = ''; render(); },
    search: function () { var q = $('hubQ'); state.q = q ? q.value : ''; load(); },
    country: function (c) { state.country = c; load(); },
    domain: function () {
      var q = $('domQ'); var v = q ? q.value.trim() : '';
      if (!v) return;
      $('domRes').textContent = 'Checking…';
      fetch('/api/content/domain?q=' + encodeURIComponent(v)).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.ok) { $('domRes').textContent = j.error || 'Invalid domain'; return; }
        $('domRes').innerHTML = (j.available === true ? '✅ AVAILABLE — ' : j.available === false ? '❌ Registered' : '⚠️ ') + '<b>' + j.name + '</b> · ' + j.note + (j.expiry ? ' · Expires ' + j.expiry : '') + (j.registrar && j.registrar !== 'unknown' ? ' · ' + j.registrar : '') + ' · from ' + j.priceHint;
      }).catch(function () { $('domRes').textContent = 'Lookup failed — try again'; });
    },
    book: function (id) {
      try { var b = JSON.parse(localStorage.getItem('b2b_hub_saved') || '[]'); if (b.indexOf(id) < 0) { b.push(id); localStorage.setItem('b2b_hub_saved', JSON.stringify(b)); } } catch (e) {}
      alert('Saved ✓ — ' + id + ' added to your hub list.');
    },
    render: render
  };

  window.gotoHub = function () { goto('hub'); setTimeout(render, 50); };
})();

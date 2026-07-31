// ============ Bharat B2B Hub — Init Module ============
// Wires up dark mode, mobile nav, new views, calculators, etc.
(function(){
  'use strict';
  const $ = s => document.querySelector(s);

  /* ---------- DARK MODE ---------- */
  window.toggleDarkMode = function() {
    document.body.classList.toggle('dark');
    const isDark = document.body.classList.contains('dark');
    localStorage.setItem('b2b_dark', isDark ? '1' : '0');
    const btn = $('#darkBtn');
    if (btn) btn.textContent = isDark ? '☀️' : '🌙';
  };
  // Restore dark mode on load
  if (localStorage.getItem('b2b_dark') === '1') {
    document.body.classList.add('dark');
    const btn = $('#darkBtn');
    if (btn) btn.textContent = '☀️';
  }

  /* ---------- MOBILE NAV HIGHLIGHT ---------- */
  window._updateMobileNav = function(view) {
    document.querySelectorAll('.mobile-nav .mnav').forEach(n => n.classList.remove('active'));
    const map = { home:'mnav-home', suppliers:'mnav-suppliers', mw:'mnav-suppliers',
                  ai:'mnav-ai', trade:'mnav-trade', map:'mnav-map', design:'mnav-design' };
    const el = $( '#' + (map[view] || 'mnav-home') );
    if (el) el.classList.add('active');
  };

  /* ---------- POPULATE FILTER SELECTS ---------- */
  window.populateMapFilters = async function() {
    try {
      const cats = await api('/api/suppliers/categories');
      const catSel = $('#fMapCat');
      if (catSel && cats.categories) {
        cats.categories.forEach(c => {
          const opt = document.createElement('option');
          opt.value = c.label; opt.textContent = c.label + ' (' + c.count + ')';
          catSel.appendChild(opt);
        });
      }
      const states = await api('/api/suppliers/states');
      const stateSel = $('#fMapState');
      if (stateSel && states.states) {
        states.states.forEach(s => {
          const opt = document.createElement('option');
          opt.value = s.label; opt.textContent = s.label + ' (' + s.count + ')';
          stateSel.appendChild(opt);
        });
      }
      window._mapFiltersPopulated = true;
    } catch(e) {}
  }

  /* ---------- MAP ---------- */
  window.loadMapSuppliers = async function() {
    const state = $('#fMapState')?.value || '';
    const cat = $('#fMapCat')?.value || '';
    const radius = $('#fMapRadius')?.value || '200';
    const container = $('#mapContainer');
    if (!container) return;
    const qs = new URLSearchParams();
    if (state) qs.set('state', state);
    if (cat) qs.set('category', cat);
    qs.set('radius', radius);
    try {
      const d = await api('/api/map/suppliers?' + qs.toString());
      if (d.suppliers && d.suppliers.length) {
        window.B2B_MAP?.initMap('mapContainer', d.suppliers);
        $('#mapResults').innerHTML = '<div style="margin-top:10px;color:var(--muted);font-size:13px">Showing ' + d.suppliers.length + ' suppliers on map</div>';
      } else {
        container.innerHTML = '<div class="empty">No suppliers with location data in this filter. Try broader selection.</div>';
      }
    } catch(e) {
      container.innerHTML = '<div class="empty">Map requires Leaflet CDN. Check your connection.</div>';
    }
  };

  window.findNearbyMap = function() {
    if (!navigator.geolocation) { toast('Geolocation not supported'); return; }
    navigator.geolocation.getCurrentPosition(pos => {
      const radius = $('#fMapRadius')?.value || '200';
      api('/api/map/suppliers?lat=' + pos.coords.latitude + '&lon=' + pos.coords.longitude + '&radius=' + radius).then(d => {
        if (d.suppliers && d.suppliers.length) {
          window.B2B_MAP?.initMap('mapContainer', d.suppliers);
          $('#mapResults').innerHTML = '<div style="margin-top:10px;color:var(--muted);font-size:13px">Found ' + d.suppliers.length + ' suppliers within ' + radius + ' km</div>';
        } else {
          toast('No suppliers found nearby within ' + radius + ' km');
        }
      });
    }, () => toast('Location access denied. Select a state manually.'));
  };

  /* ---------- NEWS ---------- */
  window.filterNews = async function(cat) {
    const pills = document.querySelectorAll('#newsPills .pill');
    pills.forEach(p => {
      p.classList.toggle('active', (cat === '' && p.textContent === 'All') || p.textContent.toLowerCase().includes(cat));
    });
    try {
      const d = await api('/api/news' + (cat ? '?category=' + cat : ''));
      const grid = $('#newsGrid');
      if (grid && d.items) {
        grid.innerHTML = d.items.map(n => `
          <div class="news-card">
            <h4>${esc(n.title)}</h4>
            <p>${esc(n.summary)}</p>
            <div class="src">${esc(n.source)} · ${n.date}</div>
          </div>
        `).join('');
      }
    } catch(e) {}
  };

  /* ---------- CALCULATORS ---------- */
  const UNIT_DATA = {
    weight: { units: ['kg','lb','ton','quintal','g','oz'], factors: { kg:1, lb:0.453592, ton:1000, quintal:100, g:0.001, oz:0.0283495 } },
    length: { units: ['m','ft','inch','cm','mm','km'], factors: { m:1, ft:0.3048, inch:0.0254, cm:0.01, mm:0.001, km:1000 } },
    area: { units: ['sqm','sqft','acre','hectare','sqyd'], factors: { sqm:1, sqft:0.092903, acre:4046.86, hectare:10000, sqyd:0.836127 } },
    volume: { units: ['L','gal','ml','m3','floz'], factors: { L:1, gal:3.78541, ml:0.001, m3:1000, floz:0.0295735 } }
  };

  window.updateUnitSelects = function() {
    const type = $('#calcUnitType').value;
    const data = UNIT_DATA[type];
    const from = $('#calcUnitFrom'), to = $('#calcUnitTo');
    if (!from || !to || !data) return;
    from.innerHTML = data.units.map(u => '<option>' + u + '</option>').join('');
    to.innerHTML = data.units.map((u,i) => '<option' + (i===1?' selected':'') + '>' + u + '</option>').join('');
  };

  window.runCurrencyCalc = async function() {
    const amt = parseFloat($('#calcAmt').value) || 0;
    const from = $('#calcFrom').value;
    const to = $('#calcTo').value;
    if (from === to) { $('#calcCurResult').textContent = amt.toFixed(2) + ' ' + to; return; }
    // Use approximate rates if API fails
    const approxRates = { INR:84.5, USD:1, EUR:0.92, GBP:0.79, CNY:7.25, AED:3.67, SAR:3.75 };
    try {
      const d = await api('/api/currency/convert?from=' + from + '&to=' + to + '&amount=' + amt);
      if (d.result) {
        const fmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits:2 }).format(d.result);
        $('#calcCurResult').textContent = fmt + ' ' + to + ' (1 ' + from + ' ≈ ' + (d.result/amt).toFixed(4) + ' ' + to + ')';
        return;
      }
    } catch(e) {}
    // Fallback: convert via USD
    const inUSD = amt / (approxFRates[from] || 1);
    const result = inUSD * (approxFRates[to] || 1);
    const fmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits:2 }).format(result);
    $('#calcCurResult').textContent = fmt + ' ' + to + ' (approx)';
  };

  window.runUnitCalc = function() {
    const type = $('#calcUnitType').value;
    const val = parseFloat($('#calcUnitVal').value) || 0;
    const from = $('#calcUnitFrom').value;
    const to = $('#calcUnitTo').value;
    const data = UNIT_DATA[type];
    if (!data) return;
    const inBase = val * (data.factors[from] || 1);
    const result = inBase / (data.factors[to] || 1);
    $('#calcUnitResult').textContent = val + ' ' + from + ' = ' + result.toFixed(6).replace(/\.?0+$/, '') + ' ' + to;
  };

  window.runMarginCalc = function() {
    const cost = parseFloat($('#calcCost').value) || 0;
    const sell = parseFloat($('#calcSell').value) || 0;
    if (!cost || !sell) { $('#calcMarginResult').textContent = 'Enter cost and selling price'; return; }
    const margin = ((sell - cost) / sell * 100).toFixed(1);
    const markup = ((sell - cost) / cost * 100).toFixed(1);
    const profit = sell - cost;
    $('#calcMarginResult').innerHTML = 'Margin: <b>' + margin + '%</b> · Markup: ' + markup + '% · Profit: ₹' + new Intl.NumberFormat('en-IN').format(profit);
  };

  window.runROICalc = function() {
    const invest = parseFloat($('#calcInvest').value) || 0;
    const ret = parseFloat($('#calcReturn').value) || 0;
    const months = parseFloat($('#calcPeriod').value) || 12;
    if (!invest || !ret) { $('#calcROIResult').textContent = 'Enter investment and return'; return; }
    const roi = ((ret - invest) / invest * 100).toFixed(1);
    const annualized = ((ret - invest) / invest / months * 12 * 100).toFixed(1);
    const profit = ret - invest;
    $('#calcROIResult').innerHTML = 'ROI: <b>' + roi + '%</b> · Annualized: ' + annualized + '% · Profit: ₹' + new Intl.NumberFormat('en-IN').format(profit);
  };

  window.runEMICalc = function() {
    const P = parseFloat($('#calcLoan').value) || 0;
    const r = (parseFloat($('#calcRate').value) || 0) / 1200;
    const n = parseFloat($('#calcTenure').value) || 1;
    if (!P || n < 1) { $('#calcEMIResult').textContent = 'Enter loan amount and tenure'; return; }
    const emi = r ? P * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1) : P / n;
    const total = emi * n;
    const fmt = new Intl.NumberFormat('en-IN');
    $('#calcEMIResult').innerHTML = 'EMI: <b>₹' + fmt.format(Math.round(emi)) + '</b>/mo · Total: ₹' + fmt.format(Math.round(total)) + ' · Interest: ₹' + fmt.format(Math.round(total - P));
  };

  window.runGSTCalc = function() {
    const base = parseFloat($('#calcGstAmt').value) || 0;
    const rate = parseFloat($('#calcGstRate').value) || 0;
    const gst = base * rate / 100;
    const fmt = new Intl.NumberFormat('en-IN');
    $('#calcGSTResult').innerHTML = 'GST @' + rate + '%: <b>₹' + fmt.format(gst) + '</b> · Invoice total: ₹' + fmt.format(base + gst);
  };

  /* ---------- IMAGE SEARCH ---------- */
  window.handleImageUpload = function(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(ev) {
      $('#imgPreview').innerHTML = '<img src="' + ev.target.result + '" style="max-width:100%;max-height:300px;border-radius:10px">';
      searchImage(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  async function searchImage(dataUrl) {
    const textQuery = $('#imgTextQuery')?.value?.trim() || '';
    const results = $('#imgSearchResults');
    results.innerHTML = '<span class="spin"></span> Loading CLIP model for image search…';
    if (window.B2B_IMAGE_SEARCH) {
      try {
        const ranked = await window.B2B_IMAGE_SEARCH.searchFromUpload(dataUrl, textQuery);
        if (ranked && ranked.length) {
          results.innerHTML = '<h3 style="margin:0 0 12px">Found ' + ranked.length + ' similar products</h3>' +
            ranked.slice(0, 20).map(p => '<div class="scard" style="margin-bottom:8px"><div class="top"><div class="av">📦</div><div><div class="nm">' + esc(p.name) + '</div><div class="ty">' + esc(p.category_label||'') + ' · Score: ' + (p.similarity*100).toFixed(0) + '%</div></div></div></div>').join('');
        } else {
          results.innerHTML = '<div class="empty">No similar products found. Try a different image.</div>';
        }
      } catch(e) {
        results.innerHTML = '<div class="empty">Image search error: ' + esc(e.message) + '</div>';
      }
    } else {
      // Fallback: keyword search
      results.innerHTML = '<div class="empty">CLIP model not loaded. Using keyword fallback…</div>';
      const d = await api('/api/ai/product-search?q=' + encodeURIComponent(textQuery || 'general'));
      if (d.results) {
        results.innerHTML = '<div>Found <b>' + d.total + '</b> products (keyword mode)</div>' + d.results.slice(0, 20).map(p => '<div class="scard" style="margin-bottom:8px"><div class="top"><div class="av">📦</div><div><div class="nm">' + esc(p.name) + '</div><div class="ty">' + esc(p.category_label||'') + '</div></div></div></div>').join('');
      }
    }
  }

  /* ---------- NEARBY SUPPLIERS ---------- */
  window.findNearbySuppliers = function() {
    if (!navigator.geolocation) { toast('Geolocation not supported'); return; }
    const radius = $('#nearbyRadius')?.value || '100';
    $('#nearbyResults').innerHTML = '<span class="spin"></span> Getting your location…';
    navigator.geolocation.getCurrentPosition(pos => {
      const lat = pos.coords.latitude, lon = pos.coords.longitude;
      api('/api/map/suppliers?lat=' + lat + '&lon=' + lon + '&radius=' + radius).then(d => {
        if (d.suppliers && d.suppliers.length) {
          const sorted = d.suppliers.map(s => {
            const R = 6371;
            const dLat = (s.lat - lat)*Math.PI/180, dLon = (s.lon - lon)*Math.PI/180;
            const a = Math.sin(dLat/2)**2 + Math.cos(lat*Math.PI/180)*Math.cos(s.lat*Math.PI/180)*Math.sin(dLon/2)**2;
            s._dist = (R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))).toFixed(1);
            return s;
          }).sort((a,b) => a._dist - b._dist);
          $('#nearbyResults').innerHTML = '<div style="margin-bottom:12px;color:var(--muted);font-size:13px">Found ' + sorted.length + ' suppliers within ' + radius + ' km of your location</div>' +
            '<div class="grid">' + sorted.map(s => '<div class="scard" onclick="openSupplier(\'' + encodeURIComponent(s.id) + '\')"><div class="top"><div class="av">' + (s.name||'?')[0] + '</div><div><div class="nm">' + esc(s.name) + '</div><div class="ty">' + esc(s.city||'') + ', ' + esc(s.state||'') + '</div></div></div><div class="foot"><span>' + s._dist + ' km</span><span class="badge trust">' + esc(s.category||'') + '</span></div></div>').join('') + '</div>';
        } else {
          $('#nearbyResults').innerHTML = '<div class="empty">No suppliers found within ' + radius + ' km. Try a larger radius.</div>';
        }
      });
    }, () => {
      $('#nearbyResults').innerHTML = '<div class="empty">Location access denied. Try the Map view with state filter.</div>';
      // Fallback: show all suppliers with mock distances
      api('/api/suppliers?limit=20').then(d => {
        if (d.results) {
          $('#nearbyResults').innerHTML = '<div class="empty">Showing top suppliers (location unavailable)</div>' +
            '<div class="grid">' + d.results.map(s => '<div class="scard" onclick="openSupplier(\'' + encodeURIComponent(s.id) + '\')"><div class="top"><div class="av">' + (s.name||'?')[0] + '</div><div><div class="nm">' + esc(s.name) + '</div><div class="ty">' + esc(s.city||'') + ', ' + esc(s.state||'') + '</div></div></div></div>').join('') + '</div>';
        }
      });
    });
  };

  /* ---------- ANALYTICS DASHBOARD ---------- */
  window.renderAnalytics = function() {
    if (window.B2B_ANALYTICS) {
      const stats = window.B2B_ANALYTICS.getStats();
      const content = $('#analyticsContent');
      if (!content) return;
      const maxSearch = Math.max(1, ...Object.values(stats.topSearches));
      const maxSup = Math.max(1, ...Object.values(stats.topSuppliers));
      let html = '<div class="trade-grid">';
      // Search stats
      html += '<div class="calc-card"><h4>🔍 Top Searches</h4>';
      const searches = Object.entries(stats.topSearches).sort((a,b) => b[1]-a[1]).slice(0,10);
      if (searches.length) {
        searches.forEach(([q,c]) => {
          html += '<div style="display:flex;align-items:center;gap:8px;margin:4px 0;font-size:13px"><span style="width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(q) + '</span><div style="flex:1;height:16px;background:var(--line);border-radius:4px;overflow:hidden"><div style="height:100%;width:' + (c/maxSearch*100) + '%;background:var(--orange);border-radius:4px"></div></div><span style="color:var(--muted);font-size:11px">' + c + '</span></div>';
        });
      } else html += '<div class="empty" style="padding:16px">No search history yet</div>';
      html += '</div>';
      // Viewed suppliers
      html += '<div class="calc-card"><h4>👁️ Viewed Suppliers</h4>';
      const viewed = Object.entries(stats.topSuppliers).sort((a,b) => b[1]-a[1]).slice(0,10);
      if (viewed.length) {
        viewed.forEach(([id,c]) => {
          html += '<div style="display:flex;align-items:center;gap:8px;margin:4px 0;font-size:13px"><span style="width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(id.slice(0,30)) + '</span><div style="flex:1;height:16px;background:var(--line);border-radius:4px;overflow:hidden"><div style="height:100%;width:' + (c/maxSup*100) + '%;background:var(--orange);border-radius:4px"></div></div><span style="color:var(--muted);font-size:11px">' + c + '</span></div>';
        });
      } else html += '<div class="empty" style="padding:16px">No supplier views yet</div>';
      html += '</div>';
      // Page views
      html += '<div class="calc-card"><h4>📄 Page Views</h4>';
      const views = Object.entries(stats.viewCounts).sort((a,b) => b[1]-a[1]);
      const maxView = Math.max(1, ...views.map(v => v[1]));
      views.forEach(([p,c]) => {
        html += '<div style="display:flex;align-items:center;gap:8px;margin:4px 0;font-size:13px"><span style="width:100px">' + esc(p) + '</span><div style="flex:1;height:16px;background:var(--line);border-radius:4px;overflow:hidden"><div style="height:100%;width:' + (c/maxView*100) + '%;background:var(--orange);border-radius:4px"></div></div><span style="color:var(--muted);font-size:11px">' + c + '</span></div>';
      });
      html += '</div>';
      // Recent activity
      html += '<div class="calc-card"><h4>🕐 Recent Activity</h4>';
      const recent = stats.recentActivity.slice(-15).reverse();
      if (recent.length) {
        recent.forEach(a => {
          const time = new Date(a.time).toLocaleString('en-IN');
          const icon = a.action === 'search' ? '🔍' : a.action === 'view' ? '👁️' : '📄';
          html += '<div style="font-size:12px;margin:3px 0;color:var(--muted)">' + icon + ' ' + esc(a.detail || a.action) + ' <span style="float:right">' + time + '</span></div>';
        });
      } else html += '<div class="empty" style="padding:16px">No activity yet — start browsing!</div>';
      html += '</div></div>';
      content.innerHTML = html;
    }
  };

  /* ---------- PRODUCT COMPARISON ---------- */
  let PROD_COMPARE = [];
  window.toggleProdCompare = function(id) {
    const idx = PROD_COMPARE.indexOf(id);
    if (idx >= 0) PROD_COMPARE.splice(idx, 1);
    else { if (PROD_COMPARE.length >= 5) { toast('Max 5 products to compare'); return; } PROD_COMPARE.push(id); }
    toast(PROD_COMPARE.length + ' products selected');
  };
  window.clearProdCompare = function() {
    PROD_COMPARE = [];
    $('#prodCmpResult').innerHTML = '';
    $('#prodCmpDesc').textContent = 'Selection cleared.';
  };
  window.runProdCompare = async function() {
    if (PROD_COMPARE.length < 2) { toast('Select at least 2 products'); return; }
    goto('prodcompare');
    $('#prodCmpResult').innerHTML = '<span class="spin"></span> Comparing products…';
    try {
      const products = [];
      for (const id of PROD_COMPARE) {
        const d = await api('/api/ai/product-similar?id=' + encodeURIComponent(id) + '&limit=1');
        // Get product details from the product endpoint
        const p = await api('/api/ai/describe-product?id=' + encodeURIComponent(id));
        products.push({ id, name: p.description || id, ...d });
      }
      // Build comparison table
      let html = '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">';
      html += '<tr style="background:var(--orange);color:#fff"><th style="padding:8px;text-align:left">Attribute</th>';
      PROD_COMPARE.forEach(id => html += '<th style="padding:8px">' + esc(id.split('/').pop()) + '</th>');
      html += '</tr>';
      html += '</table></div>';
      $('#prodCmpResult').innerHTML = html;
    } catch(e) {
      $('#prodCmpResult').innerHTML = '<div class="empty">Comparison error: ' + esc(e.message) + '</div>';
    }
  };

  /* ---------- HOOK INTO goto() ---------- */
  const _origGoto = window.goto;
  if (_origGoto) {
    window.goto = function(view) {
      _origGoto(view);
      window._updateMobileNav(view);
      // Load data for special views
      if (view === 'map') {
        populateMapFilters();
        window.loadMapSuppliers();
      }
      if (view === 'news') window.filterNews('');
      if (view === 'calc') updateUnitSelects();
      if (view === 'analytics') renderAnalytics();
    };
  }

  /* ---------- INIT ON LOAD ---------- */
  document.addEventListener('DOMContentLoaded', function() {
    updateUnitSelects();
  });

})();

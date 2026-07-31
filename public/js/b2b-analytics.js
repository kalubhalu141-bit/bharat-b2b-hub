/**
 * b2b-analytics.js — Client-side "My Activity" analytics dashboard
 * Exposes: window.B2B_ANALYTICS
 */
(function () {
  'use strict';

  var KEYS = {
    pages:    'b2b_ana_pages',
    searches: 'b2b_ana_searches',
    suppliers:'b2b_ana_suppliers',
    activity: 'b2b_ana_activity'
  };

  function _get(key) {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { return {}; }
  }
  function _set(key, obj) {
    try { localStorage.setItem(key, JSON.stringify(obj)); } catch (e) { /* quota */ }
  }
  function _getArr(key) {
    try { return JSON.parse(localStorage.getItem(key)) || []; } catch (e) { return []; }
  }
  function _setArr(key, arr) {
    try { localStorage.setItem(key, JSON.stringify(arr)); } catch (e) { /* quota */ }
  }

  /** Increment a counter map { key: count }. */
  function _inc(keyMap, name) {
    keyMap[name] = (keyMap[name] || 0) + 1;
    return keyMap;
  }

  /** Append to a capped activity log (keep last 100). */
  function _log(type, detail) {
    var log = _getArr(KEYS.activity);
    log.unshift({ type: type, detail: detail, ts: Date.now() });
    if (log.length > 100) log.length = 100;
    _setArr(KEYS.activity, log);
  }

  window.B2B_ANALYTICS = {
    trackPage: function (viewName) {
      if (!viewName) return;
      var pages = _get(KEYS.pages);
      _inc(pages, viewName);
      _set(KEYS.pages, pages);
      _log('page', viewName);
    },

    trackSearch: function (query) {
      if (!query) return;
      var searches = _get(KEYS.searches);
      _inc(searches, query.toLowerCase().trim());
      _set(KEYS.searches, searches);
      _log('search', query);
    },

    trackSupplierView: function (supplierId) {
      if (!supplierId) return;
      var suppliers = _get(KEYS.suppliers);
      _inc(suppliers, String(supplierId));
      _set(KEYS.suppliers, suppliers);
      _log('supplier', supplierId);
    },

    /** Return aggregated stats. */
    getStats: function () {
      var pages = _get(KEYS.pages);
      var searches = _get(KEYS.searches);
      var suppliers = _get(KEYS.suppliers);

      function topN(map, n) {
        return Object.keys(map).sort(function (a, b) { return map[b] - map[a]; })
          .slice(0, n || 10).map(function (k) { return { key: k, count: map[k] }; });
      }

      return {
        topSearches:    topN(searches, 10),
        topSuppliers:   topN(suppliers, 10),
        viewCounts:     topN(pages, 20),
        recentActivity: _getArr(KEYS.activity).slice(0, 20)
      };
    },

    /** Render a simple CSS bar-chart dashboard into a container element. */
    renderDashboard: function (container) {
      if (!container) return;
      var stats = this.getStats();
      var html = '<style>.b2b-bar{display:flex;align-items:center;margin:4px 0;font-size:13px}.b2b-bar-label{width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;padding-right:8px}.b2b-bar-fill{height:18px;background:#2563eb;border-radius:3px;min-width:4px;display:flex;align-items:center;padding:0 6px;color:#fff;font-size:11px}.b2b-sec-title{font-weight:700;margin:12px 0 4px;font-size:14px}</style>';

      function renderBars(title, items, maxVal) {
        if (!items.length) return '';
        maxVal = maxVal || items[0].count;
        var h = '<div class="b2b-sec-title">' + title + '</div>';
        items.forEach(function (it) {
          var pct = Math.max(4, Math.round(it.count / maxVal * 100));
          h += '<div class="b2b-bar"><span class="b2b-bar-label">' +
               it.key + '</span><div class="b2b-bar-fill" style="width:' + pct + '%">' +
               it.count + '</div></div>';
        });
        return h;
      }

      html += renderBars('Top Searches', stats.topSearches);
      html += renderBars('Most Viewed Suppliers', stats.topSuppliers);
      html += renderBars('Views by Page', stats.viewCounts);
      container.innerHTML = html;
    },

    /** Clear all analytics data. */
    clearAll: function () {
      Object.keys(KEYS).forEach(function (k) { localStorage.removeItem(KEYS[k]); });
    }
  };
})();

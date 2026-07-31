/**
 * b2b-notifications.js — In-app notification center
 * Exposes: window.B2B_NOTIFY
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'b2b_notifications';
  var MAX_NOTIFY = 50;

  function _load() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch (e) {
      return [];
    }
  }

  function _save(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_NOTIFY)));
    } catch (e) { /* quota exceeded — silently drop */ }
  }

  function _generateId() {
    return 'n_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
  }

  var TYPE_ICONS = { alert: '⚠️', info: 'ℹ️', success: '✅' };

  window.B2B_NOTIFY = {
    /** Return all saved notifications (newest first). */
    getNotifications: function () {
      return _load().sort(function (a, b) { return b.ts - a.ts; });
    },

    /**
     * Add a notification.
     * @param {Object} opts - { title, body, type?, icon? }
     * @returns {Object} the created notification
     */
    addNotification: function (opts) {
      if (!opts || !opts.title) return null;
      var n = {
        id: _generateId(),
        title: opts.title,
        body: opts.body || '',
        type: opts.type || 'info',
        icon: opts.icon || TYPE_ICONS[opts.type || 'info'] || 'ℹ️',
        read: false,
        ts: Date.now()
      };
      var list = _load();
      list.unshift(n);
      _save(list);
      return n;
    },

    /** Mark a single notification as read by id. */
    markRead: function (id) {
      var list = _load();
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) { list[i].read = true; break; }
      }
      _save(list);
    },

    /** Return count of unread notifications. */
    getUnreadCount: function () {
      return _load().filter(function (n) { return !n.read; }).length;
    },

    /** Remove all notifications. */
    clearAll: function () {
      _save([]);
    },

    /**
     * Auto-generate notifications when suppliers match saved alerts.
     * Call with a list of newly-arrived suppliers and the user's alert criteria.
     * @param {Array} suppliers - [{ id, name, city, state, category }]
     * @param {Array} alerts    - [{ category?, city?, state? }]
     */
    checkAlertMatches: function (suppliers, alerts) {
      if (!Array.isArray(suppliers) || !Array.isArray(alerts)) return [];
      var matched = [];
      alerts.forEach(function (alert) {
        suppliers.forEach(function (sup) {
          var catMatch = !alert.category || (sup.category || '').toLowerCase().indexOf(alert.category.toLowerCase()) !== -1;
          var cityMatch = !alert.city || (sup.city || '').toLowerCase() === alert.city.toLowerCase();
          var stateMatch = !alert.state || (sup.state || '').toLowerCase() === alert.state.toLowerCase();
          if (catMatch && cityMatch && stateMatch) {
            window.B2B_NOTIFY.addNotification({
              title: 'Trade Match: ' + (sup.name || 'New Supplier'),
              body: 'A new supplier in ' + (sup.city || 'your area') + ' matches your alert.',
              type: 'alert'
            });
            matched.push(sup);
          }
        });
      });
      return matched;
    }
  };
})();

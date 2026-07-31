/**
 * b2b-nearby.js — Find nearby suppliers via browser geolocation
 * Exposes: window.B2B_NEARBY
 */
(function () {
  'use strict';

  /** Haversine distance in km between two lat/lon points. */
  function haversine(lat1, lon1, lat2, lon2) {
    var R = 6371; // Earth radius in km
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLon = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /** Sort suppliers array by distance from (userLat, userLon). */
  function sortByDistance(suppliers, userLat, userLon) {
    if (!Array.isArray(suppliers)) return [];
    return suppliers.map(function (s) {
      var d = (s.lat != null && s.lon != null)
        ? haversine(userLat, userLon, s.lat, s.lon)
        : Infinity;
      return { supplier: s, distance: Math.round(d * 10) / 10 };
    }).sort(function (a, b) { return a.distance - b.distance; });
  }

  /** Try to show nearby results on Leaflet map if b2b-map.js is loaded. */
  function _showOnMap(items) {
    try {
      if (window.B2B_MAP && typeof window.B2B_MAP.showSuppliers === 'function') {
        var coords = items.filter(function (i) { return i.supplier.lat != null; })
          .map(function (i) { return [i.supplier.lat, i.supplier.lon]; });
        if (coords.length) window.B2B_MAP.showSuppliers(coords);
      }
    } catch (e) { /* map module optional */ }
  }

  /** Manual fallback: filter by city/state string match. */
  function _manualFilter(suppliers, cityOrState) {
    var term = (cityOrState || '').toLowerCase();
    return sortByDistance(suppliers.filter(function (s) {
      return (s.city || '').toLowerCase().indexOf(term) !== -1 ||
             (s.state || '').toLowerCase().indexOf(term) !== -1;
    }), 0, 0);
  }

  window.B2B_NEARBY = {
    haversine: haversine,
    sortByDistance: sortByDistance,

    /**
     * Find suppliers within radiusKm of the user.
     * Returns a Promise resolving to [{ supplier, distance }].
     * @param {Array}  suppliers - array with lat/lon (or city/state)
     * @param {Number} radiusKm - max distance in km
     * @returns {Promise}
     */
    findNearby: function (suppliers, radiusKm) {
      radiusKm = radiusKm || 50;
      return new Promise(function (resolve, reject) {
        if (!navigator.geolocation) {
          resolve(_manualPrompt(suppliers, radiusKm));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          function (pos) {
            var items = sortByDistance(suppliers, pos.coords.latitude, pos.coords.longitude)
              .filter(function (i) { return i.distance <= radiusKm; });
            _showOnMap(items);
            resolve(items);
          },
          function () {
            // Geolocation denied — fall back to manual selection
            resolve(_manualPrompt(suppliers, radiusKm));
          },
          { timeout: 8000, maximumAge: 300000 }
        );
      });
    },

    /** Manual filter by city or state name. */
    filterByCity: function (suppliers, cityOrState) {
      return _manualFilter(suppliers, cityOrState);
    }
  };

  function _manualPrompt(suppliers, radiusKm) {
    var city = prompt('Geolocation unavailable. Enter your city or state to find nearby suppliers:');
    return city ? _manualFilter(suppliers, city) : [];
  }
})();

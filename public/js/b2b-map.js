/**
 * b2b-map.js — Leaflet map view for suppliers with clustering
 * Exposes: window.B2B_MAP
 * Uses OpenStreetMap tiles (free), Leaflet.js + MarkerCluster from CDN.
 * Shows supplier cards on marker click.
 */
(function () {
  'use strict';

  let map = null;
  let markers = [];
  let markerGroup = null;

  /** Dynamically load Leaflet CSS and JS from CDN */
  function loadLeaflet(callback) {
    if (window.L) { callback(); return; }
    // CSS
    if (!document.querySelector('link[href*="leaflet"]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }
    // Core JS
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = () => {
      // Load MarkerCluster plugin
      const cs = document.createElement('link');
      cs.rel = 'stylesheet';
      cs.href = 'https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css';
      document.head.appendChild(cs);
      const cs2 = document.createElement('link');
      cs2.rel = 'stylesheet';
      cs2.href = 'https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css';
      document.head.appendChild(cs2);
      const ms = document.createElement('script');
      ms.src = 'https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js';
      ms.onload = callback;
      ms.onerror = callback; // proceed without cluster plugin
      document.head.appendChild(ms);
    };
    script.onerror = () => console.error('[B2B_MAP] Failed to load Leaflet');
    document.head.appendChild(script);
  }

  /** Create supplier card HTML for popup */
  function supplierCard(s) {
    const name = s.name || s.companyName || 'Supplier';
    const loc = [s.city, s.state, s.country].filter(Boolean).join(', ');
    const rating = s.rating ? '⭐'.repeat(Math.round(s.rating)) : '';
    const products = s.products ? s.products.slice(0, 3).join(', ') : '';
    return `<div style="min-width:200px;font-family:system-ui">
      <h4 style="margin:0 0 4px;color:#1a1a2e">${name}</h4>
      <p style="margin:0 0 4px;color:#666;font-size:13px">📍 ${loc}</p>
      ${rating ? `<p style="margin:0 0 4px;font-size:13px">${rating} ${s.rating}</p>` : ''}
      ${products ? `<p style="margin:0;color:#ff6a00;font-size:12px">${products}</p>` : ''}
      ${s.phone ? `<p style="margin:4px 0 0;font-size:12px">📞 ${s.phone}</p>` : ''}
    </div>`;
  }

  /**
   * Initialize map with suppliers
   * @param {string} containerId - DOM element ID for the map
   * @param {Array} suppliers - Array of supplier objects with lat/lon
   */
  function initMap(containerId, suppliers) {
    loadLeaflet(() => {
      const container = document.getElementById(containerId);
      if (!container) { console.error('[B2B_MAP] Container not found:', containerId); return; }
      // Set minimum height if not set
      if (!container.style.height) container.style.height = '400px';

      map = L.map(containerId).setView([20.5937, 78.9629], 5); // India default
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18
      }).addTo(map);

      markerGroup = L.markerClusterGroup();
      if (suppliers && suppliers.length) addMarkers(suppliers);

      // Fit bounds to markers if any
      if (markers.length) {
        const group = L.featureGroup(markers);
        map.fitBounds(group.getBounds().pad(0.1));
      }
      console.log('[B2B_MAP] Initialized with', markers.length, 'markers');
    });
    return { getMap: () => map };
  }

  /** Add supplier markers to the map (supports clustering if loaded) */
  function addMarkers(suppliers) {
    if (!map) { console.warn('[B2B_MAP] Map not initialized'); return; }
    suppliers.forEach(s => {
      const lat = parseFloat(s.lat || s.latitude);
      const lon = parseFloat(s.lon || s.longitude || s.lng);
      if (isNaN(lat) || isNaN(lon)) return; // skip suppliers without coordinates
      const marker = L.marker([lat, lon]);
      marker.bindPopup(supplierCard(s));
      marker.on('click', () => {
        // Dispatch event for other modules
        document.dispatchEvent(new CustomEvent('b2b:supplier-click', { detail: s }));
      });
      markers.push(marker);
      markerGroup ? markerGroup.addLayer(marker) : marker.addTo(map);
    });
    if (markerGroup && !map.hasLayer(markerGroup)) map.addLayer(markerGroup);
  }

  /** Return suppliers that fall within current map bounds */
  function filterByBounds(bounds) {
    if (!bounds || !map) return [];
    const b = bounds instanceof L.LatLngBounds ? bounds : map.getBounds();
    return markers
      .filter(m => b.contains(m.getLatLng()))
      .map((m, i) => ({ lat: m.getLatLng().lat, lon: m.getLatLng().lng, index: i }));
  }

  window.B2B_MAP = { initMap, addMarkers, filterByBounds, getMap: () => map };
  console.log('[B2B_MAP] Module loaded');
})();

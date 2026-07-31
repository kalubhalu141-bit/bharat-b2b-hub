/* b2b-shipment.js — FREE Logistics & Shipment tracker for Bharat B2B Hub
   India-specific courier tracking, DTDC/Delhivery/IndiaPost/BlueDart links,
   distance-based freight estimate, delivery time estimator */
(function(){
'use strict';

const SHIP_KEY = 'b2b_shipments';

function load() { try{return JSON.parse(localStorage.getItem(SHIP_KEY)||'[]')}catch(e){return[]} }
function save(s) { localStorage.setItem(SHIP_KEY, JSON.stringify(s)) }

// India courier tracking URL patterns
const COURIERS = {
  'dtdc': { name:'DTDC', url: id => `https://www.dtdc.in/tracking/tracking_results.asp?trno=${id}` },
  'delhivery': { name:'Delhivery', url: id => `https://www.delhivery.com/track/package/${id}` },
  'indiap post': { name:'India Post', url: id => `https://www.indiapost.gov.in/_layouts/15/DOP.Tracking/Track.aspx?ConsignmentNo=${id}` },
  'bluedart': { name:'Blue Dart', url: id => `https://www.bluedart.com/tracking?trackNo=${id}` },
  'fedex': { name:'FedEx', url: id => `https://www.fedex.com/fedextrack/?trknbr=${id}` },
  'dhl': { name:'DHL', url: id => `https://www.dhl.com/in-en/home/tracking/tracking-express.html?tracking-id=${id}` },
  'xpressbees': { name:'XpressBees', url: id => `https://ship.xpressbees.com/tracking?awb=${id}` },
  'ekart': { name:'Ekart', url: id => `https://ekartlogistics.com/track/${id}` },
  'shadowfax': { name:'Shadowfax', url: id => `https://shadowfax.in/track/${id}` },
};

function detectCourier(trackingId) {
  const id = (trackingId||'').toLowerCase();
  // Pattern matching
  if (/^\d{12,}$/.test(id)) return 'dtdc';
  if (/^\d{14}$/.test(id)) return 'delhivery';
  if (/^[A-Z]{2}\d{9,}IN$/.test(id)) return 'india post';
  if (/^\d{9,}$/.test(id)) return 'bluedart';
  return null;
}

// Distance-based freight estimate using haversine
function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2-lat1)*Math.PI/180, dLon = (lon2-lon1)*Math.PI/180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function estimateFreight(weightKg, distanceKm, transportMode) {
  if (transportMode === 'air') {
    const rate = weightKg < 5 ? 50 : weightKg < 20 ? 35 : 22;
    return Math.round(distanceKm * rate * weightKg / 100);
  }
  // Road (default for India)
  const rate = weightKg < 10 ? 8 : weightKg < 100 ? 5 : weightKg < 1000 ? 3 : 1.5;
  return Math.round(distanceKm * rate * weightKg / 100);
}

window.B2B_SHIPMENT = {
  estimate(supplier, buyerCity, weightKg, mode) {
    if (!supplier || !buyerCity) return { error:'Supplier and buyer city required' };
    const dist = supplier.lat && supplier.lon ? 
      haversine(supplier.lat, supplier.lon, buyerCity.lat||20.5937, buyerCity.lon||78.9629) : 500;
    const cost = estimateFreight(weightKg||10, dist, mode||'road');
    return {
      distanceKm: Math.round(dist),
      weightKg: weightKg||10,
      transportMode: mode||'road',
      estimatedCostINR: cost,
      estimatedDays: Math.max(2, Math.round(dist/300)),
      note: dist < 50 ? 'Local delivery' : dist < 500 ? 'Within state' : 'Inter-state'
    };
  },

  track(trackingId, courierName) {
    const courier = courierName ? COURIERS[courierName.toLowerCase()] : 
      (detectCourier(trackingId) ? COURIERS[detectCourier(trackingId)] : null);
    if (!courier) return { error:'Unknown courier. Try: DTDC, Delhivery, India Post, Blue Dart, FedEx, DHL' };
    return {
      courier: courier.name,
      trackingId,
      trackingUrl: courier.url(trackingId),
      note: 'Track on courier website'
    };
  },

  listCouriers() {
    return Object.entries(COURIERS).map(([k,v]) => ({ id:k, name:v.name }));
  },

  // Saved shipments
  getShipments() { return load(); },
  addShipment(s) { const all=load(); all.push({...s,id:'S'+Date.now().toString(36)}); save(all); return all; },
  removeShipment(id) { const all=load().filter(s=>s.id!==id); save(all); return all; }
};

})();

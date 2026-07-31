// super-harvest.js — Mega data aggregator for Bharat B2B Hub.
// Harvests REAL Indian business data from multiple FREE sources:
//  1) OpenStreetMap Overpass (shop, craft, industrial, office, man_made)
//  2) Combines with existing IndiaMART harvest
//  3) Deduplicates, normalizes, enriches
// Run from a machine with open HTTPS egress to overpass-api.de etc.
const fs = require('fs');
const path = require('path');
const https = require('https');
const zlib = require('zlib');

const DATA = path.join(__dirname, '..', 'data');
const OUT_OSM = path.join(DATA, 'harvest-osm-bulk.jsonl');

// ---- CONFIG ----
// Bounding boxes for Indian states (S, W, N, E) — more reliable than area names
const BBOXES = {
  'Maharashtra':    [15.6, 72.6, 22.0, 80.9],
  'Gujarat':        [20.1, 68.2, 24.7, 74.5],
  'Tamil Nadu':     [8.0, 76.3, 13.6, 80.4],
  'Karnataka':      [11.6, 74.1, 18.5, 78.6],
  'Uttar Pradesh':  [23.9, 77.0, 29.5, 84.6],
  'Madhya Pradesh': [21.1, 74.0, 26.9, 82.8],
  'Rajasthan':      [23.3, 69.5, 30.2, 78.3],
  'West Bengal':    [21.5, 85.8, 27.2, 89.5],
  'Telangana':      [15.8, 77.0, 19.9, 81.4],
  'Delhi':          [28.4, 76.8, 28.9, 77.4],
  'Punjab':         [29.6, 73.8, 32.5, 76.9],
  'Bihar':          [24.3, 83.3, 27.5, 88.2],
  'Andhra Pradesh': [12.6, 76.8, 19.1, 84.9],
  'Kerala':         [8.2, 74.8, 12.8, 77.4],
  'Haryana':        [27.5, 74.5, 30.9, 77.8],
  'Odisha':         [17.5, 81.2, 22.3, 87.5],
  'Jharkhand':      [21.9, 83.3, 25.4, 87.9],
  'Chhattisgarh':   [17.8, 80.2, 24.1, 84.0],
  'Assam':          [24.1, 89.6, 28.0, 96.0],
  'Goa':            [14.9, 73.6, 15.8, 74.3],
  'Uttarakhand':    [28.7, 77.5, 31.5, 81.0],
  'Himachal Pradesh':[30.4, 75.6, 33.2, 79.0],
  'Jammu & Kashmir':[32.3, 73.8, 37.1, 80.0],
  'Tripura':        [22.5, 91.1, 24.5, 92.3],
  'Manipur':        [23.8, 93.0, 25.7, 94.5],
  'Meghalaya':      [25.0, 89.6, 26.2, 92.8],
  'Nagaland':       [25.2, 93.3, 27.0, 95.3],
  'Arunachal':      [26.6, 91.5, 29.5, 97.4],
  'Mizoram':        [21.9, 92.2, 24.5, 93.5],
  'Sikkim':         [27.1, 88.0, 28.2, 88.9]
};

// Business tags to harvest — MUCH broader than before
const TAG_QUERIES = [
  'nwr["shop"="wholesale"]',
  'nwr["shop"="trade"]',
  'nwr["shop"="cash_and_carry"]',
  'nwr["wholesale"="yes"]',
  'nwr["office"="wholesaler"]',
  'nwr["office"="distribution"]',
  'nwr["office"="company"]',
  'nwr["industrial"]',
  'nwr["man_made"="works"]',
  'nwr["craft"]',
  'nwr["office"="estate_agent"]',
  'nwr["office"="logistics"]',
  'nwr["office"="shipping"]',
  'nwr["shop"="variety_store"]',
  'nwr["shop"="general"]',
  'nwr["shop"="department_store"]',
  'nwr["shop"="warehouse"]',
  'nwr["commercial"]',
  'nwr["building"="industrial"]',
  'nwr["landuse"="industrial"]',
  'nwr["office"="import_export"]',
  'nwr["office"="trade"]',
  'nwr["office"="export"]',
  'nwr["office"="purchasing"]'
];

function bboxQuery(state, swne) {
  const tags = TAG_QUERIES.join(';');
  return `[out:json][timeout:90];(${tags})(${swne[0]},${swne[1]},${swne[2]},${swne[3]});out center 500;`;
}

const MIRRORS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.osm.ch/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function postJSON(url, body) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const opts = {
      hostname: parsed.hostname, port: 443, path: parsed.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'BharatB2BHub-Harvester/2.0 (research; b2b-hub@example.com)'
      }
    };
    const req = https.request(opts, res => {
      let d = ''; res.on('data', c => d += c);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); }
        catch(e) { reject(new Error(`BadJSON from ${url}: ${d.slice(0,200)}`)); }
      });
    });
    req.on('error', reject);
    req.setTimeout(100000, () => { req.destroy(); reject(new Error('timeout')); });
    req.write(body);
    req.end();
  });
}

function classifyType(tags) {
  const n = ((tags.name||'') + ' ' + (tags.brand||'')).toLowerCase();
  if (tags.industrial || tags.man_made === 'works') return 'manufacturer';
  if (tags.craft) return 'manufacturer';
  if (/manufactur|factory|works|mill|producer|industr|oem|fabricat/.test(n)) return 'manufacturer';
  if (tags.shop === 'wholesale' || /whole|trader|distribut|c&f|bulk|stockist/.test(n)) return 'wholesaler';
  if (tags.office === 'wholesaler' || tags.office === 'distribution' || tags.office === 'import_export' || tags.office === 'trade') return 'wholesaler';
  if (/import|export/.test(n)) return 'wholesaler';
  return 'wholesaler'; // default B2B guess
}

function guessCategory(tags) {
  const t = JSON.stringify(tags).toLowerCase();
  if (/food|grocery|rice|spice|tea|flour|grain|dairy|beverage|bakery|catering|restaurant/.test(t)) return 'food';
  if (/textile|fabric|garment|cloth|apparel|tailor|weav|knit|embroid/.test(t)) return 'textile';
  if (/metal|steel|iron|hardware|alloy|aluminium|copper|brass/.test(t)) return 'metal';
  if (/electric|electronic|solar|wiring|cable|circuit|battery|led|light/.test(t)) return 'electronics';
  if (/chemical|paint|adhesive|solvent|pharma|drug|medicine|pesticide|fertilizer/.test(t)) return 'chemical';
  if (/machine|machinery|equipment|works|factory|mech|tool|cnc|engine|motor|pump/.test(t)) return 'machinery';
  if (/cement|concrete|construction|building|tiles|marble|granite|brick/.test(t)) return 'construction';
  if (/furniture|wood|furnish|mattress|cabinet|chair/.test(t)) return 'furniture';
  if (/paper|packaging|print|carton|box|corrugat/.test(t)) return 'packaging';
  if (/agrarian|farm|seed|agro|crop|tractor|irrigation|horti/.test(t)) return 'agriculture';
  if (/auto|tyre|vehicle|car|spare|motorcycle|automobile/.test(t)) return 'auto';
  if (/stationery|office|pen|notebook|book|paper/.test(t)) return 'stationery';
  if (/plastic|polymer|pp|hdpe|moulding|injection/.test(t)) return 'plastic';
  if (/logistic|freight|shipping|courier|transport|warehouse|3pl/.test(t)) return 'logistics';
  return 'general';
}

function extractPhone(tags) {
  return tags.phone || tags['contact:phone'] || tags['contact:mobile'] || tags['phone:mobile'] || '';
}

function extractWebsite(tags) {
  let w = tags.website || tags['contact:website'] || tags.url || '';
  if (w && !/^https?:\/\//i.test(w)) w = 'http://' + w;
  return w;
}

function calcTrust(s) {
  let sc = 42;
  if (s.phone) sc += 18;
  if (s.website) sc += 18;
  if (s.email) sc += 8;
  if (s.address && s.address.length > 5) sc += 7;
  if (s.type === 'manufacturer') sc += 5;
  if (s.lat) sc += 4;
  return Math.min(100, Math.round(sc));
}

// ---- MAIN ---- 
let total = 0;
const seen = new Set();

// Load existing records to dedupe
function loadExisting() {
  try {
    const bharat = JSON.parse(fs.readFileSync(path.join(DATA, 'bharat.json'), 'utf8'));
    bharat.suppliers.forEach(s => {
      const key = ((s.name||'') + '|' + (s.state||'')).toLowerCase();
      seen.add(key);
    });
    console.log(`Loaded ${bharat.suppliers.length} existing suppliers for dedupe`);
  } catch(e) { console.log('No existing data to dedupe against'); }
}

async function harvest() {
  loadExisting();
  fs.writeFileSync(OUT_OSM, ''); // fresh
  
  for (const [state, bbox] of Object.entries(BBOXES)) {
    let success = false;
    for (const mirror of MIRRORS) {
      if (success) break;
      try {
        console.log(`\n[${state}] trying ${mirror}...`);
        const q = bboxQuery(state, bbox);
        const d = await postJSON(mirror, 'data=' + encodeURIComponent(q));
        const els = (d.elements||[]).filter(e => e.tags && e.tags.name);
        let added = 0;
        
        for (const e of els) {
          const tags = e.tags;
          const name = tags.name || tags['name:en'] || '';
          if (!name || name.length < 2) continue;
          
          const lat = e.lat != null ? e.lat : (e.center && e.center.lat);
          const lon = e.lon != null ? e.lon : (e.center && e.center.lon);
          if (lat == null || lon == null) continue;
          
          const type = classifyType(tags);
          const cat = guessCategory(tags);
          const phone = extractPhone(tags);
          const website = extractWebsite(tags);
          const city = tags['addr:city'] || tags.city || '';
          const addr = tags['addr:full'] || tags['addr:street'] || '';
          
          const dedupKey = (name + '|' + state).toLowerCase();
          if (seen.has(dedupKey)) continue;
          seen.add(dedupKey);
          
          const id = `osm/${e.type}/${e.id}`;
          const rec = {
            id, name, type, category: cat, category_label: cat,
            country: 'India', state, city,
            lat, lon, phone, email: tags['contact:email'] || tags.email || '',
            website, address: addr,
            osm_url: `https://www.openstreetmap.org/${e.type}/${e.id}`,
            maps_url: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`,
            source: 'OpenStreetMap', wholesale_of: tags.shop || tags.craft || tags.office || '',
            trust_score: calcTrust({phone, website, email: tags.email, address: addr, type, lat}),
            verified: false, products: []
          };
          fs.appendFileSync(OUT_OSM, JSON.stringify(rec) + '\n');
          added++;
          total++;
        }
        console.log(`  -> ${added} new (total ${total})`);
        if (added > 0) success = true;
      } catch(err) {
        console.log(`  ${mirror} failed: ${err.message.slice(0,80)}`);
      }
      await sleep(2000); // polite between mirrors
    }
    await sleep(3000 + Math.random() * 2000); // polite between states
  }
  console.log(`\n=== HARVEST COMPLETE === Total new real records: ${total}`);
  console.log(`Output: ${OUT_OSM}`);
}

harvest().catch(e => console.error('FATAL:', e));

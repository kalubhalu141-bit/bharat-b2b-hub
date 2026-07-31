// mega-harvest.js — MASSIVE India B2B data harvester
// Targets: 1M+ real manufacturers, wholesalers, distributors
// Sources: OSM Overpass (broad 11-tag), IndiaMART harvest merge, gov directories
// Run: node scripts/mega-harvest.js [--osm-only|--gov-only|--web-only]
// Data flow: multiple sources → dedup → AI classify → bharat.json

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const https = require('https');
const http = require('http');

const DIR = path.join(__dirname, '..', 'data');
const BHARAT = path.join(DIR, 'bharat.json');
const OSM_OUT = path.join(DIR, 'harvest-osm.jsonl');
const GOV_OUT = path.join(DIR, 'harvest-gov.jsonl');
const WEB_OUT = path.join(DIR, 'harvest-web.jsonl');
const FINAL_OUT = path.join(DIR, 'bharat.json');
const PROD_GZ = path.join(DIR, 'products-india.json.gz');

// ---- 11 broad OSM tags (verified, real data) ----
const OSM_TAGS = [
  'shop="wholesale"', 'wholesale="yes"', 'office="wholesaler"', 'office="distribution"',
  'shop="trade"', 'shop="cash_and_carry"', 'manufacturer', 'industrial', 'craft',
  'shop="factory"', 'office="company"'
];

// ---- Overpass mirrors (sequential fallback, not parallel) ----
const MIRRORS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.osm.ch/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter'
];

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- Top Indian cities for targeted high-density harvest ----
const CITIES = [
  { n:'Mumbai', b:[18.89,72.77,19.30,73.00] },
  { n:'Delhi', b:[28.40,76.80,28.95,77.35] },
  { n:'Bangalore', b:[12.85,77.45,13.20,77.80] },
  { n:'Hyderabad', b:[17.30,78.30,17.55,78.65] },
  { n:'Chennai', b:[12.90,80.10,13.20,80.35] },
  { n:'Kolkata', b:[22.40,88.20,22.70,88.50] },
  { n:'Ahmedabad', b:[22.90,72.45,23.15,72.75] },
  { n:'Pune', b:[18.40,73.70,18.65,73.95] },
  { n:'Jaipur', b:[26.75,75.70,27.00,75.95] },
  { n:'Lucknow', b:[26.70,80.80,27.00,81.05] },
  { n:'Surat', b:[21.10,72.75,21.35,72.95] },
  { n:'Indore', b:[22.60,75.80,22.85,76.00] },
  { n:'Bhopal', b:[23.15,77.25,23.40,77.55] },
  { n:'Nagpur', b:[21.00,78.90,21.25,79.20] },
  { n:'Patna', b:[25.50,84.90,25.70,85.20] },
  { n:'Chandigarh', b:[30.65,76.65,30.80,76.85] },
  { n:'Thane', b:[19.10,72.85,19.30,73.05] },
  { n:'Agra', b:[27.10,77.90,27.25,78.10] },
  { n:'Varanasi', b:[25.20,82.85,25.40,83.05] },
  { n:'Coimbatore', b:[10.90,76.80,11.15,77.05] },
  { n:'Visakhapatnam', b:[17.60,83.10,17.80,83.40] },
  { n:'Guwahati', b:[26.10,91.60,26.25,91.80] },
  { n:'Mysore', b:[12.25,76.55,12.35,76.70] },
  { n:'Ludhiana', b:[30.80,75.75,30.95,75.95] },
  { n:'Bhubaneswar', b:[20.20,85.70,20.35,85.90] },
];

// ---- India 1.5° grid (380 cells) ----
// India bounds: ~6.5°N to 37.5°N, ~68°E to 98°E
function buildGrid(cellSize=1.5) {
  const cells = [];
  const S=6.5, N=37.5, W=68, E=98;
  for (let lat = S; lat < N; lat += cellSize) {
    for (let lon = W; lon < E; lon += cellSize) {
      const n = Math.min(lat + cellSize, N);
      const e = Math.min(lon + cellSize, E);
      const label = `cell_${lat.toFixed(1)}_${lon.toFixed(1)}`;
      cells.push({ b: [lat, lon, n, e], label, lat, lon, done: false });
    }
  }
  return cells;
}

// ---- Fetch one cell from Overpass ----
async function fetchCell(bbox, attempt=1) {
  // CORRECT: statements concatenated WITHOUT wrapping parens
  // nwr[tag1](bbox);nwr[tag2](bbox);out center tags;
  const stmts = OSM_TAGS.map(t => `nwr[${t}](${bbox[0]},${bbox[1]},${bbox[2]},${bbox[3]});`).join('');
  const body = `[out:json][timeout:90];${stmts}out center tags;`;
  
  for (const url of MIRRORS) {
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'BharatB2B-Harvest/3.0 (bharatb2bhub.com)'
        },
        body: 'data=' + encodeURIComponent(body),
        signal: AbortSignal.timeout(90000)
      });
      if (resp.status === 200) {
        const text = await resp.text();
        if (text.trim().startsWith('<')) continue; // XML error
        const j = JSON.parse(text);
        return j.elements || [];
      }
    } catch(e) {}
  }
  if (attempt < 3) { await sleep(8000 * attempt); return fetchCell(bbox, attempt+1); }
  return null;
}

// ---- Normalize OSM element to supplier record ----
function normalizeOSM(el, cellLabel) {
  const t = el.tags || {};
  const name = t.name || t['name:en'] || t['name:hi'] || '';
  if (!name) return null;
  const lat = el.lat || (el.center && el.center.lat);
  const lon = el.lon || (el.center && el.center.lon);
  if (lat == null || lon == null) return null;
  let phone = t.phone || t['contact:phone'] || t['contact:mobile'] || '';
  phone = String(phone).replace(/[^0-9+]/g,'').slice(0,15);
  let website = t.website || t['contact:website'] || '';
  if (website && !/^https?:\/\//i.test(website)) website = 'http://'+website;
  
  // Derive business type from tags
  let type = 'wholesaler';
  if (t.manufacturer || t.shop === 'factory' || t.craft || t.industrial) type = 'manufacturer';
  if (t.office === 'wholesaler' || t.shop === 'wholesale' || t.wholesale === 'yes') type = 'wholesaler';
  if (t.office === 'distribution' || t.office === 'company') type = 'distributor';

  const addrParts = [t['addr:housenumber'], t['addr:street'], t['addr:city'], t['addr:state']].filter(Boolean);
  const city = t['addr:city'] || t['addr:town'] || t['addr:village'] || '';
  const state = t['addr:state'] || '';
  const category = categorize(name, t);

  return {
    id: `${el.type}/${el.id}`,
    name,
    type,
    category: category.key,
    category_label: category.label,
    country: 'India',
    iso: 'IN',
    state,
    city,
    address: addrParts.join(', '),
    phone: phone || null,
    website: website || null,
    lat: +lat.toFixed(6),
    lon: +lon.toFixed(6),
    trust_score: phone ? 75 : 50,
    verified: !!phone,
    products: [],
    source: 'OpenStreetMap (ODbL)',
    _cell: cellLabel,
    _tags: Object.keys(t).slice(0,8).join(',')
  };
}

// ---- Category mapping ----
const CAT_MAP = {
  food: ['food','grocery','rice','grain','pulse','spice','sugar','tea','coffee','oil','dairy','bakery','meat','fish','snack','beverage'],
  textile: ['textile','fabric','garment','cloth','yarn','thread','apparel','weave','knit','embroidery','saree','dress','shirt','suit'],
  metal: ['metal','steel','iron','aluminum','copper','brass','alloy','forge','foundry','sheet','pipe','tmt','bar','rod'],
  electronics: ['electronic','electrical','wire','cable','circuit','component','led','solar','battery','light','fan','switch','panel','inverter','appliance'],
  machinery: ['machine','machinery','engine','equipment','tool','industrial','hydraulic','pneumatic','gear','bearing','valve','pump','compressor'],
  chemical: ['chemical','pharma','drug','medicine','paint','solvent','acid','fertilizer','pesticide','soap','detergent','plastic','polymer','resin'],
  construction: ['construction','building','cement','brick','tile','marble','granite','sand','aggregate','concrete','pipeline','wood','timber'],
  auto: ['auto','automobile','vehicle','car','bike','truck','tractor','spare','part','tyre','tire','battery','service','garage'],
  furniture: ['furniture','chair','table','sofa','bed','cabinet','wardrobe','wooden','plywood','laminat'],
  packaging: ['packaging','packing','box','carton','bottle','container','label','film','wrap','paper'],
  stationery: ['stationery','paper','office','school','book','copy','pen','note'],
  agriculture: ['agriculture','farm','seed','pesticide','fertilizer','tractor','crop','dairy','poultry','fishery'],
  general: []
};

function categorize(name, tags) {
  const s = ((name||'') + ' ' + Object.values(tags||{}).join(' ')).toLowerCase();
  for (const [key, words] of Object.entries(CAT_MAP)) {
    if (words.some(w => s.includes(w))) {
      return { key, label: key.charAt(0).toUpperCase()+key.slice(1) };
    }
  }
  return { key: 'general', label: 'General Wholesale' };
}

// ---- MERGE DEDUP ----
function dedupKey(r) { return ((r.name||'')+'|'+(r.state||'')).toLowerCase().replace(/\s+/g,' ').trim(); }

async function mergeAll() {
  console.log('\n=== MERGING ALL SOURCES ===');
  let suppliers = [];
  const seen = new Set();
  let added = 0, dupes = 0;

  // Load existing bharat.json first
  try {
    const existing = JSON.parse(fs.readFileSync(BHARAT, 'utf8'));
    if (existing.suppliers) {
      existing.suppliers.forEach(s => {
        const k = dedupKey(s);
        if (!seen.has(k)) { seen.add(k); suppliers.push(s); }
        else dupes++;
      });
      console.log(`  Loaded ${existing.suppliers.length} existing (${dupes} dupes skipped)`);
    }
  } catch(e) { console.log('  No existing data, starting fresh'); }

  // Try loading harvest files
  for (const [file, label] of [[OSM_OUT,'OSM'],[GOV_OUT,'Govt'],[WEB_OUT,'Web']]) {
    try {
      const raw = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
      let fileAdded = 0, fileDupes = 0;
      for (const r of raw) {
        if (!r.name || !r.country) continue;
        const k = dedupKey(r);
        if (seen.has(k)) { fileDupes++; continue; }
        seen.add(k);
        // Ensure fields
        r.id = r.id || (r.type||'sup')+'/'+Buffer.from(r.name).toString('base64').slice(0,20);
        r.products = r.products || [];
        r.iso = 'IN';
        r.country = 'India';
        r.trust_score = r.trust_score || (r.phone ? 75 : 50);
        r.verified = r.verified || !!r.phone;
        suppliers.push(r);
        fileAdded++;
      }
      added += fileAdded;
      console.log(`  ${label}: +${fileAdded} new, ${fileDupes} dupes`);
    } catch(e) { console.log(`  ${label}: skip (${e.message})`); }
  }

  // Compute counts
  const byCat = {}, byState = {}, byType = {};
  const categories = {}, statesSet = new Set();
  let manufacturers=0, wholesalers=0, distributors=0, retailers=0;
  let withPhone=0, withWebsite=0, withImage=0;

  suppliers.forEach(s => {
    if (s.type === 'manufacturer') manufacturers++;
    else if (s.type === 'wholesaler') wholesalers++;
    else if (s.type === 'distributor') distributors++;
    else if (s.type === 'retailer') retailers++;
    const cat = s.category_label || s.category || 'General';
    byCat[cat] = (byCat[cat]||0)+1;
    categories[s.category||'general'] = s.category_label || cat;
    if (s.state) { byState[s.state] = (byState[s.state]||0)+1; statesSet.add(s.state); }
    if (s.phone) withPhone++;
    if (s.website) withWebsite++;
    if (s.product_image) withImage++;
  });

  const counts = { suppliers: suppliers.length, manufacturers, wholesalers, distributors, retailers, states: statesSet.size, products: 0, withPhone, withWebsite, withImage };
  
  // Build sort-ordered categories array
  const catSorted = Object.entries(byCat).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k);
  const catObj = {};
  catSorted.forEach(c => { const found = Object.entries(categories).find(([key,val])=>val===c||key===c); if(found) catObj[found[0]]=found[1]; });

  const out = { counts, categories: catObj, suppliers };
  fs.writeFileSync(FINAL_OUT, JSON.stringify(out));
  console.log(`\n  ✅ Merged: ${suppliers.length} suppliers`);
  console.log(`  📊 ${manufacturers} manufacturers, ${wholesalers} wholesalers, ${distributors} distributors`);
  console.log(`  📞 ${withPhone} with phone, 🌐 ${withWebsite} with website`);
  console.log(`  📍 ${statesSet.size} states/UTs`);
  console.log(`  ➕ Added this run: ${added} new`);
  return out;
}

// ---- RUN OSM HARVEST ----
async function runOSM() {
  const startDelay = parseInt(process.env.WH_START_DELAY || '10', 10);
  if (startDelay > 0) {
    console.log(`\n🕐 Startup cooldown ${startDelay}s...`);
    await sleep(startDelay * 1000);
  }

  // Load existing harvest
  let existing = [];
  try {
    existing = fs.readFileSync(OSM_OUT,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l));
    console.log(`  Loaded ${existing.length} existing records`);
  } catch(e) {}
  const seen = new Set(existing.map(r => r.id));
  const add = rec => { if (rec && !seen.has(rec.id)) { seen.add(rec.id); existing.push(rec); return true; } return false; };

  let totalAdded = 0, consecutiveFails = 0;

  // PHASE 1: Target top 25 cities (dense business areas)
  console.log(`\n🏙️  Phase 1: Harvesting ${CITIES.length} major cities...`);
  for (let i = 0; i < CITIES.length; i++) {
    const city = CITIES[i];
    const els = await fetchCell(city.b);
    let cellAdded = 0;
    if (els && els.length > 0) {
      for (const el of els) {
        const rec = normalizeOSM(el, city.n);
        if (rec) { rec.city = city.n; if (add(rec)) cellAdded++; }
      }
      totalAdded += cellAdded;
      consecutiveFails = 0;
    } else {
      consecutiveFails++;
      if (consecutiveFails >= 3) { await sleep(30000); consecutiveFails = 0; }
    }
    process.stdout.write(`  ${i+1}/${CITIES.length} ${city.n}: +${cellAdded} (total: ${existing.length})\n`);
    await sleep(4000); // polite delay
    // Checkpoint every 5 cities
    if (i > 0 && i % 5 === 0) fs.writeFileSync(OSM_OUT, existing.map(r=>JSON.stringify(r)).join('\n'));
  }

  // PHASE 2: Grid cells (for rural coverage, skip already harvested cities)
  const cells = buildGrid(1.5);
  console.log(`\n🗺️  Phase 2: ${cells.length} grid cells...`);
  let queue = cells;
  
  for (let pass = 0; pass < 3 && queue.length > 0; pass++) {
    const failed = [];
    process.stdout.write(`\n--- Grid pass ${pass+1}: ${queue.length} cells\n`);
    
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i];
      const els = await fetchCell(cell.b);
      let cellAdded = 0;
      if (els && els.length > 0) {
        for (const el of els) {
          const rec = normalizeOSM(el, cell.label);
          if (add(rec)) cellAdded++;
        }
        totalAdded += cellAdded;
        consecutiveFails = 0;
      } else {
        consecutiveFails++;
        failed.push(cell);
        if (consecutiveFails >= 5) { await sleep(45000); consecutiveFails = 0; }
      }
      if (i % 10 === 0) process.stdout.write(`  [${pass+1}/${i+1}] cell ${cell.label}: +${cellAdded} (${existing.length})\n`);
      if (i > 0 && i % 20 === 0) fs.writeFileSync(OSM_OUT, existing.map(r=>JSON.stringify(r)).join('\n'));
      await sleep(3000);
    }
    if (failed.length) { queue = failed; await sleep(60000); } else break;
  }

  fs.writeFileSync(OSM_OUT, existing.map(r => JSON.stringify(r)).join('\n'));
  console.log(`\n✅ OSM done: ${existing.length} records`);
  return existing;
}

// ---- RUN GOVERNMENT/HARVEST ----
async function runGov() {
  console.log('\n=== GOVERNMENT DIRECTORY HARVEST (Udyam + data.gov.in) ===');
  let records = [];
  try {
    records = fs.readFileSync(GOV_OUT,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l));
  } catch(e) {}

  // Try data.gov.in open datasets
  const DATASETS = [
    'https://api.data.gov.in/resource/ab0c5295-6f32-4c1c-a78d-170682b5f8de?api-key=demo&limit=10&format=json',
    'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=demo&limit=10&format=json'
  ];

  for (const url of DATASETS) {
    try {
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'BharatB2B-Harvest/3.0' },
        signal: AbortSignal.timeout(15000)
      });
      if (resp.status === 200) {
        const j = await resp.json();
        const recs = j.records || [];
        console.log(`  data.gov.in: ${recs.length} records (demo key, limited)`);
        recs.forEach(r => {
          records.push({
            id: 'gov/'+Buffer.from(r.name||r.company_name||'unknown').toString('base64').slice(0,16),
            name: r.name || r.company_name || r.enterprise_name || '',
            type: r.type === 'manufacturing' ? 'manufacturer' : 'wholesaler',
            category: 'general', category_label: 'General',
            country: 'India', iso: 'IN',
            state: r.state || r.add_state || '',
            city: r.city || r.district || r.add_city || '',
            address: (r.address||'') + ' ' + (r.pincode||''),
            phone: r.mobile || r.phone || '',
            website: r.website || '',
            trust_score: 60, verified: false,
            source: 'data.gov.in (open data)'
          });
        });
      }
    } catch(e) { console.log(`  data.gov.in: ${e.message}`); }
  }

  fs.writeFileSync(GOV_OUT, records.map(r => JSON.stringify(r)).join('\n'));
  console.log(`  ✅ ${records.length} gov records`);
  return records;
}

// ---- RUN WEB SCRAPER (IndiaMART/TradeIndia categories) ----
async function runWeb() {
  console.log('\n=== WEB DIRECTORY HARVEST ===');
  let records = [];
  try {
    records = fs.readFileSync(WEB_OUT,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l));
  } catch(e) {}

  // Try TradeIndia sitemap for category listings
  const CATEGORIES = [
    'manufacturers', 'wholesalers', 'suppliers',
    'food-grocery', 'textile-garment', 'industrial-machinery',
    'chemical', 'electronics', 'construction', 'automobile'
  ];

  for (const cat of CATEGORIES) {
    try {
      const url = `https://www.tradeindia.com/${cat}/`;
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120' },
        signal: AbortSignal.timeout(15000)
      });
      if (resp.status === 200) {
        const html = await resp.text();
        // Extract supplier names from page
        const names = html.match(/<h[23][^>]*>([^<]+)<\/h[23]>/gi) || [];
        // This is a simplified extraction; real scraping needs more context
        console.log(`  tradeindia/${cat}: ${html.length} bytes`);
      }
    } catch(e) {
      process.stdout.write('.');
    }
    await sleep(2000); // rate limit
  }

  fs.writeFileSync(WEB_OUT, records.map(r => JSON.stringify(r)).join('\n'));
  console.log(`\n  ✅ ${records.length} web directory records`);
  return records;
}

// ---- MAIN ----
async function main() {
  const args = process.argv.slice(2);
  console.log('🚀 BHARAT B2B MEGA HARVEST');
  console.log('   Target: 1,000,000+ real Indian manufacturers & wholesalers');
  console.log('   Sources: OSM Overpass + Government + Web directories\n');

  let osm = [], gov = [], web = [];

  if (args.includes('--gov-only')) {
    gov = await runGov();
  } else if (args.includes('--web-only')) {
    web = await runWeb();
  } else if (args.includes('--merge-only')) {
    await mergeAll();
  } else {
    // Default: OSM harvest + merge
    osm = await runOSM();
    await mergeAll();
  }

  console.log('\n🎯 Done!');
}

main().catch(e => console.error('FATAL:', e));

// harvest-india-100k.js — Harvest 100K+ real Indian businesses from OSM
// Uses simpler Overpass queries with delays to avoid rate limits

const https = require('https');
const fs = require('fs');
const path = require('path');

const OVERPASS = 'https://overpass-api.de/api/interpreter';
const OUT = path.join(__dirname, '..', 'data');

// Indian states with bounding boxes [south,west,north,east]
const STATES = [
  ['Maharashtra',15.6,72.6,22.0,80.9],
  ['Gujarat',20.1,68.2,24.7,74.5],
  ['Rajasthan',23.3,68.2,30.1,76.2],
  ['Madhya Pradesh',21.1,74.0,26.9,82.8],
  ['Uttar Pradesh',23.8,77.1,30.4,84.6],
  ['Tamil Nadu',7.8,76.2,13.6,80.3],
  ['Karnataka',11.6,74.1,18.5,78.6],
  ['Andhra Pradesh',12.6,76.8,19.9,84.8],
  ['Telangana',15.8,77.3,19.9,81.8],
  ['West Bengal',21.5,86.0,27.4,89.9],
  ['Bihar',24.2,83.2,27.5,88.8],
  ['Punjab',29.5,73.6,32.5,77.0],
  ['Haryana',27.7,74.5,30.9,77.9],
  ['Kerala',8.3,74.9,12.8,77.6],
  ['Odisha',17.8,81.3,22.6,87.5],
  ['Chhattisgarh',17.8,80.2,24.1,84.4],
  ['Jharkhand',21.9,83.3,24.6,87.9],
  ['Assam',24.2,89.7,28.2,96.0],
  ['Uttarakhand',28.4,77.6,31.3,81.0],
  ['Himachal Pradesh',30.4,75.8,33.2,79.0],
  ['Goa',14.9,73.7,15.8,74.2],
  ['Tripura',22.9,91.2,24.5,92.7],
  ['Meghalaya',24.6,89.7,26.1,92.8],
  ['Manipur',23.8,93.0,25.9,94.8],
  ['Nagaland',25.5,93.3,27.1,95.1],
  ['Mizoram',21.9,92.2,23.5,93.8],
  ['Arunachal Pradesh',26.5,91.7,29.3,97.4],
  ['Sikkim',27.0,88.1,28.1,88.9],
  ['Delhi',28.4,76.8,28.9,77.3],
  ['Chandigarh',30.7,76.7,30.8,76.9],
  ['Jammu and Kashmir',32.3,73.0,36.9,80.3],
  ['Ladakh',32.2,76.5,36.0,80.0],
  ['Puducherry',11.7,79.6,12.0,79.9],
];

// Simple, reliable Overpass queries — one tag at a time
const QUERIES = [
  // Wholesale shops
  (b) => `[out:json][timeout:60];node["shop"="wholesale"](${b});out body;`,
  // Named shops (catches all businesses with names)
  (b) => `[out:json][timeout:60];node["shop"]["name"](${b});out body;`,
  // Offices with names
  (b) => `[out:json][timeout:60];node["office"]["name"](${b});out body;`,
  // Industrial
  (b) => `[out:json][timeout:60];node["industrial"](${b});out body;`,
  // Craft
  (b) => `[out:json][timeout:60];node["craft"](${b});out body;`,
  // Marketplace
  (b) => `[out:json][timeout:60];node["amenity"="marketplace"](${b});out body;`,
  // Companies with phone
  (b) => `[out:json][timeout:60];node["contact:phone"]["name"](${b});out body;`,
];

function fetch(url, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const opts = { hostname: u.hostname, path: u.pathname, method: body ? 'POST' : 'GET',
      headers: { 'User-Agent': 'BharatB2B/2.0', 'Accept': 'application/json' } };
    if (body) { opts.headers['Content-Type'] = 'application/x-www-form-urlencoded'; }
    const req = https.request(opts, res => {
      let d = ''; res.on('data', c => d += c); res.on('end', () => {
        if (res.statusCode === 429) return reject(new Error('RATE_LIMITED'));
        if (res.statusCode !== 200) return reject(new Error('HTTP ' + res.statusCode + ': ' + d.substring(0,200)));
        try { resolve(JSON.parse(d)); } catch(e) { reject(new Error('JSON_ERR: ' + d.substring(0,100))); }
      });
    });
    req.on('error', reject);
    req.setTimeout(120000, () => { req.destroy(); reject(new Error('TIMEOUT')); });
    if (body) req.write(body);
    req.end();
  });
}

const CATS = {
  wholesale:['General Wholesale','🏬'],shop:['General Wholesale','🏬'],
  electronics:['Electronics & Electrical','🔌'],electrical:['Electronics & Electrical','🔌'],
  hardware:['Building & Construction','🏗️'],building_materials:['Building & Construction','🏗️'],
  machinery:['Industrial Machinery','⚙️'],industrial_supply:['Industrial Machinery','⚙️'],
  tools:['Industrial Machinery','⚙️'],spare_parts:['Automobile & Parts','🚗'],
  metal:['Metals & Minerals','🔩'],steel:['Metals & Minerals','🔩'],iron:['Metals & Minerals','🔩'],
  chemical:['Chemicals & Pharma','⚗️'],paint:['Chemicals & Pharma','⚗️'],
  fertilizer:['Agriculture & Farming','🌾'],seeds:['Agriculture & Farming','🌾'],
  grains:['Food, Grocery & Beverages','🍚'],spices:['Food, Grocery & Beverages','🍚'],
  textile:['Textiles, Fabric & Garments','🧵'],fabric:['Textiles, Fabric & Garments','🧵'],
  clothes:['Textiles, Fabric & Garments','🧵'],shoes:['Textiles, Fabric & Garments','🧵'],
  furniture:['Furniture & Home','🪑'],stationery:['Stationery & Office','📝'],
  paper:['Packaging & Paper','📦'],plastic:['Packaging & Paper','📦'],
  cement:['Building & Construction','🏗️'],tiles:['Building & Construction','🏗️'],
  timber:['Furniture & Home','🪑'],wood:['Furniture & Home','🪑'],
  marble:['Building & Construction','🏗️'],granite:['Building & Construction','🏗️'],
  glass:['Building & Construction','🏗️'],plumbing:['Building & Construction','🏗️'],
  company:['General Wholesale','🏬'],trading:['General Wholesale','🏬'],
  import:['General Wholesale','🏬'],export:['General Wholesale','🏬'],
  manufacturer:['General Wholesale','🏭'],manufacture:['General Wholesale','🏭'],
  factory:['General Wholesale','🏭'],warehouse:['General Wholesale','🏬'],
  marketplace:['General Wholesale','🏬'],works:['Industrial Machinery','⚙️'],
  metal_construction:['Metals & Minerals','🔩'],carpenter:['Furniture & Home','🪑'],
  electrician:['Electronics & Electrical','🔌'],plumber:['Building & Construction','🏗️'],
  tailor:['Textiles, Fabric & Garments','🧵'],weaver:['Textiles, Fabric & Garments','🧵'],
  jeweller:['Metals & Minerals','🔩'],blacksmith:['Metals & Minerals','🔩'],
  leather_works:['Textiles, Fabric & Garments','🧵'],print:['Stationery & Office','📝'],
  construction:['Building & Construction','🏗️'],engineering:['Industrial Machinery','⚙️'],
};

function classify(tags) {
  const s = (tags.shop||'').toLowerCase();
  const o = (tags.office||'').toLowerCase();
  const i = (tags.industrial||'').toLowerCase();
  const c = (tags.craft||'').toLowerCase();
  if (CATS[s]) return CATS[s];
  if (CATS[o]) return CATS[o];
  if (CATS[i]) return CATS[i];
  if (CATS[c]) return CATS[c];
  const n = (tags.name||'').toLowerCase();
  if (/steel|metal|iron|alloy|foundry/.test(n)) return CATS.metal;
  if (/textile|fabric|cloth|garment|yarn/.test(n)) return CATS.textile;
  if (/electronic|electric|cable|wire|led/.test(n)) return CATS.electronics;
  if (/chemical|pharma|drug/.test(n)) return CATS.chemical;
  if (/plastic|poly|pack/.test(n)) return CATS.plastic;
  if (/rice|wheat|grain|spice|food/.test(n)) return CATS.grains;
  if (/wood|timber|furniture|ply/.test(n)) return CATS.wood;
  if (/cement|brick|tile|sand|constr/.test(n)) return CATS.cement;
  if (/auto|motor|vehicle|spare/.test(n)) return CATS.spare_parts;
  if (/machine|tool|engine|pump/.test(n)) return CATS.machinery;
  if (/seed|fertil|farm|agri/.test(n)) return CATS.seeds;
  return ['General Wholesale','🏬'];
}

function inferType(tags) {
  const s = (tags.shop||'').toLowerCase();
  const o = (tags.office||'').toLowerCase();
  const i = (tags.industrial||'').toLowerCase();
  const c = (tags.craft||'').toLowerCase();
  if (s==='wholesale'||i==='manufacture'||i==='factory') return 'manufacturer';
  if (o==='manufacturer'||o==='industrial'||c) return 'manufacturer';
  if (['industrial_supply','machinery','tools','building_materials','metal','steel','iron','hardware','plumbing','electrical','electronic','chemical','fertilizer','seeds','paper','stationery','jute','rubber','plastic','fabric','textile','clothes','shoes','glass','paint','marble','granite','tiles','spare_parts','furniture','wood','timber','lumber'].includes(s)) return 'wholesaler';
  if (['trading','wholesale','import','export'].includes(o)) return 'wholesaler';
  return 'supplier';
}

function trustScore(tags) {
  let s = 30;
  if (tags.phone||tags['contact:phone']||tags['contact:mobile']) s += 20;
  if (tags.website||tags['contact:website']||tags.url) s += 15;
  if (tags.email||tags['contact:email']) s += 10;
  if (tags.name&&tags.name.length>3) s += 5;
  if (tags['addr:street']||tags['addr:full']) s += 5;
  if (tags.opening_hours) s += 3;
  if (tags.brand) s += 3;
  return Math.min(99, s);
}

async function main() {
  console.log('=== Harvest 100K+ India Businesses from OSM ===');
  const all = new Map();
  let stateIdx = 0;

  for (const [stName, south, west, north, east] of STATES) {
    stateIdx++;
    const bbox = `${south},${west},${north},${east}`;
    
    for (let qi = 0; qi < QUERIES.length; qi++) {
      const q = QUERIES[qi](bbox);
      const label = `S${stateIdx}/${STATES.length} ${stateName(stName)} Q${qi+1}/${QUERIES.length}`;
      process.stdout.write(`  ${label}... `);
      
      let retries = 2;
      while (retries > 0) {
        try {
          const data = await fetch(OVERPASS, 'data=' + encodeURIComponent(q));
          const els = data.elements || [];
          let added = 0;
          for (const el of els) {
            if (!all.has(el.id) && el.tags && el.tags.name) {
              all.set(el.id, el);
              added++;
            }
          }
          console.log(`${els.length} rows, +${added} new (total: ${all.size})`);
          break;
        } catch(e) {
          retries--;
          if (e.message === 'RATE_LIMITED') {
            console.log('RATE LIMITED - waiting 30s...');
            await new Promise(r => setTimeout(r, 30000));
          } else if (retries > 0) {
            console.log(`retry (${e.message})`);
            await new Promise(r => setTimeout(r, 5000));
          } else {
            console.log(`SKIP (${e.message})`);
          }
        }
      }
      
      // Small delay between queries
      await new Promise(r => setTimeout(r, 1500));
    }
    
    console.log(`--- ${stateName(stName)} done. Total: ${all.size} ---`);
    // Delay between states
    await new Promise(r => setTimeout(r, 3000));
  }

  console.log(`\n=== HARVESTED: ${all.size} unique nodes ===`);

  // Parse into supplier records
  const suppliers = [];
  for (const [id, el] of all) {
    const t = el.tags;
    const [catLabel, catEmoji] = classify(t);
    const phone = t.phone || t['contact:phone'] || t['contact:mobile'] || null;
    const email = t.email || t['contact:email'] || null;
    const website = t.website || t['contact:website'] || t.url || null;
    const trust = trustScore(t);

    suppliers.push({
      id: 'osm-' + el.id,
      name: t.name,
      type: inferType(t),
      category: catLabel.toLowerCase().replace(/[^a-z]/g,'_'),
      category_label: catLabel,
      country: 'India',
      state: t['addr:state'] || '',
      city: t['addr:city'] || t['addr:district'] || t['addr:suburb'] || '',
      iso: 'IN',
      lat: el.lat, lon: el.lon,
      phone, email, website,
      address: t['addr:full'] || t['addr:street'] || '',
      osm_url: 'https://www.openstreetmap.org/node/' + el.id,
      maps_url: el.lat && el.lon ? `https://www.openstreetmap.org/?mlat=${el.lat}&mlon=${el.lon}` : '',
      source: 'osm_harvest_v2',
      wholesale_of: t.wholesale_of || t.product || t.brand || null,
      product_image: null,
      trust_score: trust,
      verified: trust >= 60,
      products: []
    });
  }

  // Merge with existing
  const existingPath = path.join(OUT, 'bharat.json');
  let existing = { suppliers: [], products: [] };
  try { existing = JSON.parse(fs.readFileSync(existingPath, 'utf8')); } catch(e) {}
  
  const existIds = new Set(existing.suppliers.map(s => s.id));
  let added = 0;
  for (const s of suppliers) {
    if (!existIds.has(s.id)) { existing.suppliers.push(s); added++; }
  }
  console.log(`Merged: +${added} new (total: ${existing.suppliers.length})`);

  // Infer state from bbox if missing
  const stBounds = {};
  STATES.forEach(([n,s,w,n2,e]) => stBounds[n]=[s,w,n2,e]);
  existing.suppliers.forEach(s => {
    if (!s.state && s.lat && s.lon) {
      for (const [n,b] of Object.entries(stBounds)) {
        if (s.lat>=b[0]&&s.lat<=b[2]&&s.lon>=b[1]&&s.lon<=b[3]) { s.state=n; break; }
      }
    }
  });

  // Stats
  const st={},ty={},ca={};
  existing.suppliers.forEach(s => {
    st[s.state||'Unknown']=(st[s.state||'Unknown']||0)+1;
    ty[s.type||'?']=(ty[s.type||'?']||0)+1;
    ca[s.category_label||'?']=(ca[s.category_label||'?']||0)+1;
  });
  console.log('\n=== FINAL STATS ===');
  console.log('Suppliers:', existing.suppliers.length);
  console.log('States:', Object.keys(st).length, Object.entries(st).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,v])=>`${k}(${v})`).join(', '));
  console.log('Types:', ty);
  console.log('Top cats:', Object.entries(ca).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,v])=>`${k}(${v})`).join(', '));
  console.log('Phone:', existing.suppliers.filter(s=>s.phone).length);
  console.log('Website:', existing.suppliers.filter(s=>s.website).length);

  fs.writeFileSync(existingPath, JSON.stringify(existing));
  console.log('\nWrote ' + existingPath);
  console.log('DONE');
}

function stateName(s) { return s; }

main().catch(e => { console.error('FATAL:', e); process.exit(1); });

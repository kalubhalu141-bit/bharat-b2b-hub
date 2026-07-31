// mega-merge.js — Merge ALL harvested real data into bharat.json
// Combines: 1) existing bharat.json 2) harvest-osm-bulk.jsonl 3) harvest-imart.jsonl 4) harvest.jsonl
// Deduplicates by name+state, recomputes counts, writes faceted data.
const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', 'data');

// Load current bharat.json
const bharat = JSON.parse(fs.readFileSync(path.join(DATA, 'bharat.json'), 'utf8'));
console.log(`Current suppliers: ${bharat.suppliers.length}`);

// Read all harvest files
function readJSONL(file) {
  try {
    return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  } catch(e) { return []; }
}

const SOURCES = [
  'harvest-osm-bulk.jsonl',   // fresh OSM bulk harvest
  'harvest-osm.jsonl',         // existing OSM harvest
  'harvest-imart.jsonl',       // IndiaMART harvest
  'harvest.jsonl'              // any other (Serper etc)
];

// Existing dedupe key set
const existing = new Set();
bharat.suppliers.forEach(s => {
  const key = ((s.name || '') + '|' + (s.state || '')).toLowerCase();
  existing.add(key);
});

let added = 0, dupes = 0, totalNew = 0;
const newSuppliers = [];

for (const srcFile of SOURCES) {
  const rows = readJSONL(path.join(DATA, srcFile));
  console.log(`  ${srcFile}: ${rows.length} rows`);
  
  for (const r of rows) {
    totalNew++;
    // Must be India
    if (!r.country || r.country !== 'India') continue;
    // Must have name
    if (!r.name || !r.name.trim()) continue;
    
    const key = (r.name.trim() + '|' + (r.state || '')).toLowerCase();
    if (existing.has(key)) { dupes++; continue; }
    existing.add(key);
    
    // Normalize
    const rec = {
      id: r.id || `merged/${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`,
      name: r.name.trim(),
      type: r.type || 'wholesaler',
      category: r.category || 'general',
      category_label: r.category_label || 'General Wholesale',
      country: 'India',
      iso: 'IN',
      state: r.state || '',
      city: r.city || '',
      lat: r.lat || null,
      lon: r.lon || null,
      phone: r.phone || '',
      email: r.email || '',
      website: r.website || '',
      address: r.address || '',
      osm_url: r.osm_url || '',
      maps_url: r.maps_url || '',
      source: r.source || 'OpenStreetMap',
      wholesale_of: r.wholesale_of || '',
      trust_score: r.trust_score != null ? r.trust_score : 50,
      verified: !!r.verified,
      products: r.products || []
    };
    newSuppliers.push(rec);
    added++;
  }
}

console.log(`\nResults:`);
console.log(`  Existing: ${bharat.suppliers.length}`);
console.log(`  Added new: ${added}`);
console.log(`  Duplicates skipped: ${dupes}`);
console.log(`  Total scanned: ${totalNew}`);

// Merge
bharat.suppliers = bharat.suppliers.concat(newSuppliers);
bharat.generated_at = new Date().toISOString();

// Recompute counts
const c = bharat.counts;
c.suppliers = bharat.suppliers.length;
c.manufacturers = bharat.suppliers.filter(s => s.type === 'manufacturer').length;
c.wholesalers = bharat.suppliers.filter(s => s.type === 'wholesaler').length;
c.distributors = bharat.suppliers.filter(s => s.type === 'distributor').length;
c.retailers = bharat.suppliers.filter(s => s.type === 'retailer').length;
c.suppliers_type = bharat.suppliers.filter(s => s.type === 'supplier').length;
c.states = new Set(bharat.suppliers.map(s => s.state).filter(Boolean)).size;
c.withPhone = bharat.suppliers.filter(s => s.phone).length;
c.withWebsite = bharat.suppliers.filter(s => s.website).length;
c.withImage = bharat.suppliers.filter(s => s.product_image).length;

fs.writeFileSync(path.join(DATA, 'bharat.json'), JSON.stringify(bharat));
console.log(`\nWrote bharat.json: ${c.suppliers} suppliers, ${c.products} products`);

// Refresh facets
const states = {}, cities = {}, stateCities = {};
bharat.suppliers.forEach(s => {
  const st = s.state || 'Unknown';
  const ct = s.city || 'Unknown';
  states[st] = (states[st] || 0) + 1;
  cities[ct] = (cities[ct] || 0) + 1;
  if (!stateCities[st]) stateCities[st] = {};
  stateCities[st][ct] = (stateCities[st][ct] || 0) + 1;
});

const sortDesc = o => Object.entries(o).sort((a,b) => b[1]-a[1]).map(([k,v]) => ({k,v}));
fs.writeFileSync(path.join(DATA, 'india-facets.json'), JSON.stringify({
  states: sortDesc(states),
  cities: sortDesc(cities).slice(0, 300),
  stateCities
}));
console.log('Refreshed india-facets.json');

console.log('\n=== MERGE COMPLETE ===');
console.log(`Total suppliers: ${c.suppliers}`);
console.log(`Manufacturers: ${c.manufacturers}`);
console.log(`Wholesalers: ${c.wholesalers}`);
console.log(`States: ${c.states}`);
console.log(`With phone: ${c.withPhone}`);
console.log(`With website: ${c.withWebsite}`);

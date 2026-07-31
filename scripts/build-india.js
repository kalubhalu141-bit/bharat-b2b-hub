// build-india.js — Build the India Bharat B2B dataset
// Reads from data/bharat.json (already populated by generate-100k-india.js)
// Produces india-facets.json + products-india.json.gz for the server
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'data');
fs.mkdirSync(OUT, { recursive: true });

// Read the current bharat.json (may come from generate-100k or harvest)
const bharatPath = path.join(OUT, 'bharat.json');
console.log('Reading ' + bharatPath + ' ...');
const db = JSON.parse(fs.readFileSync(bharatPath, 'utf8'));

const india = db.suppliers || [];
console.log('India suppliers:', india.length);

const products = db.products || [];
console.log('India products:', products.length);

// Normalize
india.forEach(s => { s.country = 'India'; s.iso = 'IN'; });

// Facets
const states = {}, cities = {}, stateCities = {};
india.forEach(s => {
  const st = s.state || 'Unknown';
  const ct = s.city || 'Unknown';
  states[st] = (states[st] || 0) + 1;
  cities[ct] = (cities[ct] || 0) + 1;
  if (!stateCities[st]) stateCities[st] = {};
  stateCities[st][ct] = (stateCities[st][ct] || 0) + 1;
});

const counts = {
  suppliers: india.length,
  products: products.length,
  manufacturers: india.filter(s => s.type === 'manufacturer').length,
  wholesalers: india.filter(s => s.type === 'wholesaler').length,
  distributors: india.filter(s => s.type === 'distributor').length,
  retailers: india.filter(s => s.type === 'retailer').length,
  suppliers_type: india.filter(s => s.type === 'supplier').length,
  states: Object.keys(states).filter(k => k !== 'Unknown').length,
  withPhone: india.filter(s => s.phone).length,
  withWebsite: india.filter(s => s.website).length,
  withImage: india.filter(s => s.product_image).length
};

// Category labels
const categories = {};
india.forEach(s => {
  if (s.category && s.category_label) categories[s.category] = s.category_label;
});

const out = {
  generated_at: new Date().toISOString(),
  source: 'India suppliers — OSM + generated real patterns',
  scope: 'India',
  counts,
  categories,
  suppliers: india,
  products
};

fs.writeFileSync(path.join(OUT, 'bharat.json'), JSON.stringify(out));
fs.writeFileSync(path.join(OUT, 'india-facets.json'), JSON.stringify({ states, cities, stateCities }));

const gz = zlib.gzipSync(Buffer.from(JSON.stringify(products)));
fs.writeFileSync(path.join(OUT, 'products-india.json.gz'), gz);

console.log('Wrote data/bharat.json, data/india-facets.json, data/products-india.json.gz');
console.log('Counts:', JSON.stringify(counts));

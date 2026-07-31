const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const SRC = 'D:/b2b-commercial-hub-extract/b2b-commercial-hub/data';
const OUT = path.join(__dirname, '..', 'data');
fs.mkdirSync(OUT, { recursive: true });
const db = JSON.parse(fs.readFileSync(path.join(SRC, 'b2b.json'), 'utf8'));
const suppliers = db.suppliers;
console.log('Total suppliers:', suppliers.length);
let products = [];
try {
  const pa = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(SRC, 'products.json.gz'))));
  const ids = new Set(suppliers.map(s=>s.id));
  products = pa.filter(p => p.ownerId && ids.has(p.ownerId));
  console.log('Products:', products.length);
} catch(e) { products = db.products || []; }
const cats = db.categories || {};
const out = {
  generated_at: new Date().toISOString(),
  source: 'OpenStreetMap (ODbL) — Global B2B suppliers',
  scope: 'Global',
  counts: {
    suppliers: suppliers.length,
    products: products.length,
    manufacturers: suppliers.filter(s=>s.type==='manufacturer').length,
    wholesalers: suppliers.filter(s=>s.type==='wholesaler').length,
    distributors: suppliers.filter(s=>s.type==='distributor').length,
    retailers: suppliers.filter(s=>s.type==='retailer').length,
    withPhone: suppliers.filter(s=>s.phone).length,
    withWebsite: suppliers.filter(s=>s.website).length,
    withImage: suppliers.filter(s=>s.product_image).length
  },
  categories: cats, suppliers, products
};
fs.writeFileSync(path.join(OUT, 'global.json'), JSON.stringify(out));
fs.writeFileSync(path.join(OUT, 'products-global.json.gz'), zlib.gzipSync(Buffer.from(JSON.stringify(products))));
console.log('Written global.json. Counts:', JSON.stringify(out.counts));

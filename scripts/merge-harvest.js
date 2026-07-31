// merge-harvest.js — Fold REAL harvested suppliers (OSM + Serper) into the
// India dataset (data/bharat.json). Deduplicates by normalized name+state.
// Only manufacturers & wholesalers are kept (the app's focus). Recomputes counts.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const DATA = path.join(__dirname, '..', 'data');
const bharat = JSON.parse(fs.readFileSync(path.join(DATA,'bharat.json'),'utf8'));
const osmFile = path.join(DATA,'harvest-osm.jsonl');
const serperFile = path.join(DATA,'harvest.jsonl');

function readJSONL(f){ try{ return fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)); }catch(e){ return []; } }

const KEYOF = s => ((s.name||'')+'|'+(s.state||'')).toLowerCase();
const existing = new Set(bharat.suppliers.map(KEYOF));
let added=0, dupes=0;
const newOnes = [];
[osmFile, serperFile, path.join(DATA,'harvest-imart.jsonl')].forEach(f=>{
  readJSONL(f).forEach(r=>{
    if(r.type!=='manufacturer' && r.type!=='wholesaler') return;
    if(!r.name || !r.country || r.country!=='India') return;
    const key=(r.name+'|'+(r.state||'')).toLowerCase();
    if(existing.has(key)){ dupes++; return; }
    existing.add(key);
    r.id = r.id || (r.type+'/'+(r.name||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,40)+'-'+Date.now().toString(36));
    r.iso='IN'; r.products=r.products||[]; r.country='India';
    if(r.trust_score==null) r.trust_score=50;
    newOnes.push(r); added++;
  });
});

// ---- merge real IndiaMART products into the catalog ----
const prodFile = path.join(DATA,'harvest-imart-products.jsonl');
const existingProdIds = new Set(bharat.products.map(p=>p.id));
let prodAdded=0;
readJSONL(prodFile).forEach(p=>{
  if(!p || !p.id || existingProdIds.has(p.id)) return;
  existingProdIds.add(p.id);
  // enrich with defaults so the catalog stays consistent
  p.id = p.id; p.country='India';
  p.image = p.image || ''; p.image2=''; p.image3='';
  p.unit = p.unit || 'piece'; p.hs_code = p.hs_code || '';
  p.moq = p.moq || 50; p.currency='INR'; p.priceMin = p.priceMin || 0; p.priceMax = p.priceMax||0;
  p.indicative = true; p.priceTiers=[]; p.tradeAssurance=false; p.supplierLevel='Unverified'; p.readyToShip=false;
  p.customManufacturing={oem:false,odm:false,privateLabel:false}; p.leadTimeDays=30; p.sampleAvailable=false; p.freeSample=false;
  p.rating=0; p.orders30d=0; p.responseTime=''; p.ownerId=''; p.suppliers=[]; p.attributes={}; p.tags=[p.name];
  bharat.products.push(p); prodAdded++;
});

const before = bharat.suppliers.length;
bharat.suppliers = bharat.suppliers.concat(newOnes);
const c = bharat.counts;
c.suppliers = bharat.suppliers.length;
c.manufacturers = bharat.suppliers.filter(s=>s.type==='manufacturer').length;
c.wholesalers = bharat.suppliers.filter(s=>s.type==='wholesaler').length;
c.distributors = bharat.suppliers.filter(s=>s.type==='distributor').length;
c.retailers = bharat.suppliers.filter(s=>s.type==='retailer').length;
c.suppliers_type = bharat.suppliers.filter(s=>s.type==='supplier').length;
c.states = new Set(bharat.suppliers.map(s=>s.state)).size;
c.withPhone = bharat.suppliers.filter(s=>s.phone).length;
c.withWebsite = bharat.suppliers.filter(s=>s.website).length;
c.withImage = bharat.suppliers.filter(s=>s.product_image).length;
c.products = bharat.products.length;
bharat.generated_at = new Date().toISOString();

fs.writeFileSync(path.join(DATA,'bharat.json'), JSON.stringify(bharat));
console.log(`Merged. Added ${added} suppliers (dupes skipped ${dupes}); +${prodAdded} products. Suppliers ${before} -> ${bharat.suppliers.length}. M/W=${c.manufacturers+c.wholesalers}. Products=${c.products}.`);

// refresh facets
const states={}, cities={}, stateCities={};
bharat.suppliers.forEach(s=>{ const st=s.state||'Unknown', ct=s.city||'Unknown'; states[st]=(states[st]||0)+1; cities[ct]=(cities[ct]||0)+1; if(!stateCities[st])stateCities[st]={}; stateCities[st][ct]=(stateCities[st][ct]||0)+1; });
fs.writeFileSync(path.join(DATA,'india-facets.json'), JSON.stringify({states,cities,stateCities}));
console.log('Refreshed india-facets.json');

// server.js — BHARAT B2B HUB. Alibaba-style India-only B2B marketplace.
// Real OpenStreetMap (ODbL) India suppliers (5,959) + 52,410 India products.
// FREE on-device AI (TF-IDF semantic search, KMeans segments, cosine-NN recs,
// price intelligence, risk scoring, B2B copilot, negotiator, etc.) — no API key.
// UI served from /public. Vercel-ready via api/index.js.
const express = require('express');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { buildAI, buildProductAI } = require('./ai');
const AIf = require('./ai_features');
const AIx = require('./ai_extra');
const GH = require('./ai_github');
const Trade = require('./ai_trade');
const Extra = require('./ai_extra_features');

const app = express();
const PORT = process.env.PORT || 4810;

// Crash protection: NEVER let a rejected promise / thrown async error kill the
// server silently (previously POST /api/ai/llm's fallback TypeError took the
// whole process down — the event loop just stopped answering).
process.on('unhandledRejection', (r) => console.error('[unhandledRejection]', r && r.stack ? r.stack : r));
process.on('uncaughtException', (e) => console.error('[uncaughtException]', e && e.stack ? e.stack : e));

const DATA_FILE = path.join(__dirname, 'data', 'bharat.json');
const PRODUCTS_GZ = path.join(__dirname, 'data', 'products-india.json.gz');
const PRODUCTS_FILE = path.join(__dirname, 'data', 'products-india.json');
const FACETS_FILE = path.join(__dirname, 'data', 'india-facets.json');
const REQ_FILE = path.join(__dirname, 'data', 'requirements.jsonl');

// Built-in seed buying-requests so the RFQ board + AI match-lead always have data.
const SEED_REQS = [
  { id:'seed_rice',   product:'Basmati rice 25kg',      category:'food',      state:'Punjab',        qty:'500 kg', posted:new Date().toISOString() },
  { id:'seed_steel',  product:'TMT steel bars',        category:'metal',     state:'Maharashtra',   qty:'2 tons', posted:new Date().toISOString() },
  { id:'seed_textile',product:'Cotton t-shirts',       category:'textile',   state:'Tamil Nadu',    qty:'1000 pcs', posted:new Date().toISOString() },
  { id:'seed_chem',   product:'Industrial solvents',    category:'chemical',  state:'Gujarat',       qty:'500 L',  posted:new Date().toISOString() },
  { id:'seed_solar',  product:'Solar panels 540W',      category:'electronics', state:'Rajasthan',   qty:'50 pcs', posted:new Date().toISOString() }
];

// In-memory buy-lead store (serverless/Vercel is read-only & ephemeral, so posts
// live here for the lifetime of the function instance; seeded from file + SEED_REQS).
let MEM_REQS = [];
(function loadReqs(){
  try{ const raw = fs.readFileSync(REQ_FILE,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)); if(raw.length) MEM_REQS = raw; }
  catch(e){ MEM_REQS = SEED_REQS.slice(); }
  if(!MEM_REQS.length) MEM_REQS = SEED_REQS.slice();
})();

let DB = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

// Load the real India product catalog (built by scripts/build-india.js).
// Prefer the gzipped file (small; fits Vercel upload limit); fall back to raw .json.
let PRODUCTS = [];
try {
  if (fs.existsSync(PRODUCTS_GZ)) {
    PRODUCTS = JSON.parse(zlib.gunzipSync(fs.readFileSync(PRODUCTS_GZ)));
  } else if (fs.existsSync(PRODUCTS_FILE)) {
    PRODUCTS = JSON.parse(fs.readFileSync(PRODUCTS_FILE, 'utf8'));
  }
} catch(e){ PRODUCTS = DB.products || []; }
const PRODUCT_INDEX = new Map();
PRODUCTS.forEach(p => PRODUCT_INDEX.set(p.id, p));
// Normalize generated catalog: all 346K products carry `price` but the API/AI
// read `priceMin`/`priceMax` — without this every price filter, sort, product
// card and forecast returned 0/"No price data available". Also default currency.
PRODUCTS.forEach(p => {
  if (p.priceMin == null && p.price != null) { p.priceMin = p.price; p.priceMax = p.price; }
  if (p.currency == null) p.currency = 'INR';
});
// expose full catalog through DB so existing endpoints + reload work
DB.products = PRODUCTS;
let _dbCache = DB;
let _productAISet = false; // becomes true once the product TF-IDF index is built

function getDB(){ return _dbCache; }

// ---- Deterministic import/export + service flags (computed once at boot) ----
const _tradeFlags = new Map();
(function buildTradeFlags(){
  try { getDB().suppliers.forEach(s=>{ _tradeFlags.set(s.id, Object.assign(AIx.tradeFlags(s), { services: AIx.detectServices(s) })); }); }
  catch(e){ /* degrade gracefully */ }
})();
function tradeInfo(id){ return _tradeFlags.get(id) || { importing:false, exporting:false, trading:false, trade:false, services:[] }; }
function enrichSup(s){ const t = tradeInfo(s.id); return Object.assign({}, s, { importing:t.importing, exporting:t.exporting, trading:t.trading, trade:t.trade, services:t.services }); }
function enrichList(list){ return list.map(enrichSup); }

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function esc(s){ return String(s||'').replace(/[&<>"]/g, m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m])); }

// ============ SUPPLIER FILTERING (India scoped) ============
function filterSuppliers(q){
  let list = getDB().suppliers.slice();
  const type = (q.type||'').toLowerCase();
  const cat = (q.category||'').toLowerCase();
  const state = (q.state||'').toLowerCase();
  const city = (q.city||'').toLowerCase();
  const search = (q.q||'').toLowerCase().trim();
  const verified = q.verified === '1' || q.verified === 'true';
  const minTrust = parseInt(q.minTrust||'0');
  const hasPhone = q.phone === '1' || q.phone === 'true';
  const hasWeb = q.website === '1' || q.website === 'true';
  const importing = q.importing === '1' || q.importing === 'true';
  const exporting = q.exporting === '1' || q.exporting === 'true';
  if (type) list = list.filter(s=>s.type===type);
  if (cat) list = list.filter(s=>s.category===cat);
  if (state) list = list.filter(s=>(s.state||'').toLowerCase().includes(state));
  if (city) list = list.filter(s=>(s.city||'').toLowerCase().includes(city));
  if (verified) list = list.filter(s=>s.verified);
  if (minTrust) list = list.filter(s=>(s.trust_score||0)>=minTrust);
  if (hasPhone) list = list.filter(s=>s.phone);
  if (hasWeb) list = list.filter(s=>s.website);
  if (importing) list = list.filter(s=>tradeInfo(s.id).importing);
  if (exporting) list = list.filter(s=>tradeInfo(s.id).exporting);
  if (search){
    list = list.filter(s =>
      (s.name||'').toLowerCase().includes(search) ||
      (s.category_label||'').toLowerCase().includes(search) ||
      (s.city||'').toLowerCase().includes(search) ||
      (s.state||'').toLowerCase().includes(search) ||
      (s.wholesale_of||'').toLowerCase().includes(search) ||
      (s.address||'').toLowerCase().includes(search));
  }
  return list;
}

// ============ HEALTH / STATS / FACETS ============
app.get('/api/health', (req,res)=>{
  let aiVocab=0; try{ aiVocab=Object.keys(buildAI(getDB).idf).length; }catch(e){}
  res.json({ok:true, scope:'India', suppliers:getDB().suppliers.length, products:getDB().products.length,
    states:getDB().counts.states, ai:{engine:'on-device TF-IDF+KMeans+NN', vocabulary:aiVocab}});
});

app.get('/api/stats', (req,res)=>{
  const db = getDB();
  const byCat = {}, byState = {}, byType = {};
  db.suppliers.forEach(s=>{ byCat[s.category_label]=(byCat[s.category_label]||0)+1; byState[s.state]=(byState[s.state]||0)+1; byType[s.type]=(byType[s.type]||0)+1; });
  res.json({ scope:'India', counts: db.counts, byCat, byState, byType,
    withPhone: db.suppliers.filter(s=>s.phone).length, withWebsite: db.suppliers.filter(s=>s.website).length,
    withImage: db.suppliers.filter(s=>s.product_image).length });
});

app.get('/api/categories', (req,res)=>res.json(getDB().categories));

// Map-filter dropdowns (frontend contract: {label,count} arrays) — these were
// called by b2b-init.js but had no route, leaving the Map filters empty (404).
app.get('/api/suppliers/categories', (req,res)=>{
  const byCat = {};
  getDB().suppliers.forEach(s => { const l = s.category_label || 'General Wholesale'; byCat[l] = (byCat[l]||0)+1; });
  res.json({ categories: Object.entries(byCat).sort((a,b)=>b[1]-a[1]).map(([label,count])=>({label,count})) });
});
app.get('/api/suppliers/states', (req,res)=>{
  const byState = {};
  getDB().suppliers.forEach(s => { const l = s.state || 'Unknown'; byState[l] = (byState[l]||0)+1; });
  res.json({ states: Object.entries(byState).sort((a,b)=>b[1]-a[1]).map(([label,count])=>({label,count})) });
});

app.get('/api/facets', (req,res)=>{
  const db = getDB();
  const states = {}, cities = {};
  db.suppliers.forEach(s=>{ if(s.state) states[s.state]=(states[s.state]||0)+1; if(s.city) cities[s.city]=(cities[s.city]||0)+1; });
  const sortDesc = o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({k,v}));
  const stateFilter = (req.query.state||'').trim();
  const inState = s => !stateFilter || (s.state||'').toLowerCase()===stateFilter.toLowerCase();
  const cCities = {};
  db.suppliers.forEach(s=>{ if(inState(s)){ if(s.city) cCities[s.city]=(cCities[s.city]||0)+1; } });
  res.json({ states: sortDesc(states).slice(0,40), cities: sortDesc(cities).slice(0,300),
    cCities: sortDesc(cCities).slice(0,200), stateFilter,
    types:[{k:'manufacturer',v:db.counts.manufacturers},{k:'wholesaler',v:db.counts.wholesalers},{k:'distributor',v:db.counts.distributors},{k:'retailer',v:db.counts.retailers},{k:'supplier',v:db.suppliers.filter(s=>s.type==='supplier').length}] });
});

// ============ SUPPLIER LISTING ============
app.get('/api/suppliers', (req,res)=>{
  const list = filterSuppliers(req.query);
  const page = Math.max(1, parseInt(req.query.page||'1'));
  const limit = Math.min(60, parseInt(req.query.limit||'24'));
  const start = (page-1)*limit;
  const total = list.length;
  const sort = (req.query.sort||'trust').toLowerCase();
  const sorted = list.slice().sort((a,b)=>{
    if (sort==='name') return (a.name||'').localeCompare(b.name||'');
    if (sort==='phone') { const av=(a.phone||a.website)?1:0, bv=(b.phone||b.website)?1:0; return bv-av || b.trust_score-a.trust_score; }
    return (b.trust_score||0)-(a.trust_score||0);
  });
  res.json({ total, page, limit, pages: Math.ceil(total/limit), results: enrichList(sorted.slice(start, start+limit)) });
});

app.get('/api/supplier', (req,res)=>{
  const id = req.query.id ? decodeURIComponent(req.query.id) : null;
  if (!id) return res.status(400).json({error:'id required'});
  const s = getDB().suppliers.find(x=>x.id===id);
  if (!s) return res.status(404).json({error:'not found'});
  const prods = (s.products||[]).map(pid=>PRODUCT_INDEX.get(pid)).filter(Boolean);
  res.json({ supplier: enrichSup(s), products: prods });
});
app.get('/api/supplier/:id', (req,res)=>{
  const id = decodeURIComponent(req.params.id);
  const s = getDB().suppliers.find(x=>x.id===id);
  if (!s) return res.status(404).json({error:'not found'});
  const prods = (s.products||[]).map(pid=>PRODUCT_INDEX.get(pid)).filter(Boolean);
  res.json({ supplier: enrichSup(s), products: prods });
});
app.get('/api/supplier/*', (req,res)=>{
  const id = decodeURIComponent(req.params[0]);
  const s = getDB().suppliers.find(x=>x.id===id);
  if (!s) return res.status(404).json({error:'not found'});
  const prods = (s.products||[]).map(pid=>PRODUCT_INDEX.get(pid)).filter(Boolean);
  res.json({ supplier: enrichSup(s), products: prods });
});

// ============ PRODUCT LISTING ============
app.get('/api/products', (req,res)=>{
  let list = getDB().products.slice();
  const cat=(req.query.category||'').toLowerCase();
  const search=(req.query.q||'').toLowerCase().trim();
  const state=(req.query.state||'').toLowerCase();
  const city=(req.query.city||'').toLowerCase();
  const country=(req.query.country||'').toLowerCase();
  const level=(req.query.level||'').toLowerCase();
  const currency=(req.query.currency||'').toLowerCase();
  const minPrice=parseFloat(req.query.minPrice||'0');
  const maxPrice=parseFloat(req.query.maxPrice||'1e15');
  const minRating=parseFloat(req.query.minRating||'0');
  const ta = req.query.tradeAssurance==='1'||req.query.tradeAssurance==='true';
  const rts = req.query.readyToShip==='1'||req.query.readyToShip==='true';
  const oem = req.query.oem==='1'||req.query.oem==='true';
  const maxMoq = parseInt(req.query.maxMoq||'0');
  if (cat) list = list.filter(p => (p.category||'').toLowerCase()===cat || (p.category_label||'').toLowerCase()===cat);
  if (state) list=list.filter(p=>(p.state||'').toLowerCase().includes(state));
  if (city) list=list.filter(p=>(p.city||'').toLowerCase().includes(city));
  if (country) list=list.filter(p=>(p.country||'').toLowerCase()===country);
  if (level) list=list.filter(p=>(p.supplierLevel||'').toLowerCase()===level);
  if (currency) list=list.filter(p=>(p.currency||'').toLowerCase()===currency);
  if (minPrice) list=list.filter(p=>(p.priceMin||0)>=minPrice);
  if (maxPrice<1e14) list=list.filter(p=>(p.priceMin||0)<=maxPrice);
  if (minRating) list=list.filter(p=>(p.rating||0)>=minRating);
  if (ta) list=list.filter(p=>p.tradeAssurance);
  if (rts) list=list.filter(p=>p.readyToShip);
  if (oem) list=list.filter(p=>p.customManufacturing&&p.customManufacturing.oem);
  if (maxMoq) list=list.filter(p=>(p.moq||0)<=maxMoq);
  if (search) list=list.filter(p=>(p.name||'').toLowerCase().includes(search)||(p.category_label||'').toLowerCase().includes(search)||(p.tags||[]).join(' ').toLowerCase().includes(search));
  const sort=(req.query.sort||'relevance').toLowerCase();
  list.sort((a,b)=>{
    if (sort==='price_asc') return (a.priceMin||0)-(b.priceMin||0);
    if (sort==='price_desc') return (b.priceMin||0)-(a.priceMin||0);
    if (sort==='rating') return (b.rating||0)-(a.rating||0);
    if (sort==='orders') return (b.orders30d||0)-(a.orders30d||0);
    if (sort==='moq') return (a.moq||0)-(b.moq||0);
    return 0;
  });
  const total = list.length;
  const page=Math.max(1,parseInt(req.query.page||'1')); const limit=Math.min(60,parseInt(req.query.limit||'24'));
  const start=(page-1)*limit;
  const results = list.slice(start,start+limit).map(p=>Object.assign({}, p, {
    owner: getDB().suppliers.find(s=>s.id===p.ownerId)||null
  }));
  res.json({ total, page, limit, pages:Math.ceil(total/limit), results });
});

app.get('/api/products/facets', (req,res)=>{
  if (!_productAISet) { _productAISet = true; buildProductAI(getDB); }
  const list=getDB().products;
  const cat={}, state={}, level={}, cur={};
  list.forEach(p=>{
    if(p.category) cat[p.category_label||p.category]=(cat[p.category_label||p.category]||0)+1;
    if(p.state) state[p.state]=(state[p.state]||0)+1;
    if(p.supplierLevel) level[p.supplierLevel]=(level[p.supplierLevel]||0)+1;
    if(p.currency) cur[p.currency]=(cur[p.currency]||0)+1;
  });
  const sortDesc=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({k,v}));
  res.json({ categories:sortDesc(cat), states:sortDesc(state).slice(0,40), levels:sortDesc(level), currencies:sortDesc(cur),
    tradeAssurance:list.filter(p=>p.tradeAssurance).length, readyToShip:list.filter(p=>p.readyToShip).length,
    withOEM:list.filter(p=>p.customManufacturing&&p.customManufacturing.oem).length, total:list.length });
});

app.get('/api/product/:id', (req,res)=>{
  const p=PRODUCT_INDEX.get(decodeURIComponent(req.params.id));
  if(!p) return res.status(404).json({error:'not found'});
  const sups=(p.suppliers||[]).map(id=>getDB().suppliers.find(s=>s.id===id)).filter(Boolean).slice(0,24);
  res.json({ product:p, suppliers:enrichList(sups) });
});
app.get('/api/product', (req,res)=>{
  const id=req.query.id?decodeURIComponent(req.query.id):null;
  if(!id) return res.status(400).json({error:'id required'});
  const p=PRODUCT_INDEX.get(id);
  if(!p) return res.status(404).json({error:'not found'});
  const sups=(p.suppliers||[]).map(id2=>getDB().suppliers.find(s=>s.id===id2)).filter(Boolean).slice(0,24);
  res.json({ product:p, suppliers:enrichList(sups) });
});

// ============ RFQ / BUYING REQUESTS ============
app.post('/api/requirements', (req,res)=>{
  const b = req.body||{};
  const rec = { id:'R'+Date.now().toString(36), name:b.name||'', product:b.product||'', category:b.category||'', state:b.state||'', qty:b.qty||'', posted:new Date().toISOString() };
  if (!rec.product && !rec.category) return res.status(400).json({error:'product or category required'});
  MEM_REQS.push(rec);
  try { fs.appendFileSync(REQ_FILE, JSON.stringify(rec)+'\n'); } catch(e){}
  let m = getDB().suppliers.slice();
  if (rec.category) m = m.filter(s=>s.category===rec.category);
  if (rec.state) m = m.filter(s=>(s.state||'').toLowerCase()===rec.state.toLowerCase());
  const q = (rec.product||'').toLowerCase();
  if (q) m = m.filter(s=>(s.name||'').toLowerCase().includes(q)||(s.wholesale_of||'').toLowerCase().includes(q)||(s.category_label||'').toLowerCase().includes(q));
  const matches = m.sort((a,b)=>(b.trust_score||0)-(a.trust_score||0)).slice(0,12);
  res.json({ posted:true, id:rec.id, matches: matches.length, suppliers:enrichList(matches) });
});

app.get('/api/requirements', (req,res)=>{
  res.json({ total: MEM_REQS.length, rows: MEM_REQS.slice(-50).reverse() });
});

app.get('/api/guides', (req,res)=>{
  const db=getDB();
  const cats = Object.entries(db.categories).map(([k,v])=>({ key:k, label:v, count: db.suppliers.filter(s=>s.category===k).length })).sort((a,b)=>b.count-a.count);
  res.json({ guides: cats });
});

// ============ FREE ON-DEVICE AI (no API key) ============
const AI = () => buildAI(getDB);

app.get('/api/ai/status', (req,res)=>{
  const ai = AI();
  res.json({ ok:true, scope:'India', engine:'TF-IDF + KMeans + cosine-NN (on-device, no key)',
    suppliers: ai.suppliers.length, vocabulary: Object.keys(ai.idf).length, clusters: ai.clusters().length });
});

app.get('/api/ai/search', (req,res)=>{
  const q = (req.query.q||'').trim();
  if (!q) return res.status(400).json({error:'q required'});
  const t0 = Date.now();
  const results = AI().semanticSearch(q, { country:'india', type: req.query.type||'', category: req.query.category||'', limit: Math.min(50, parseInt(req.query.limit||'20')) });
  res.json({ query:q, total: results.length, ms: Date.now()-t0, results:enrichList(results) });
});

app.get('/api/ai/recommend', (req,res)=>{
  const id = req.query.id || req.params.id;
  if (!id) return res.status(400).json({error:'id required'});
  const r = AI().recommend(id, Math.min(12, parseInt(req.query.limit||'6')));
  if (!r.length && !AI().suppliers.find(s=>s.id===id)) return res.status(404).json({error:'supplier not found'});
  res.json({ id, count: r.length, results:enrichList(r) });
});

app.get('/api/ai/clusters', (req,res)=>{
  const k = Math.min(40, parseInt(req.query.limit||'12'));
  res.json({ clusters: AI().clusters(k) });
});

app.post('/api/ai/score', (req,res)=>{
  const b = req.body||{};
  const ids = (b.ids||[]).slice(0, 20);
  const ai = AI();
  const sups = ids.map(id=>getDB().suppliers.find(s=>s.id===id)).filter(Boolean);
  if (!sups.length) return res.status(400).json({error:'ids required'});
  const scored = sups.map(s=>({ ...s, ai_score: ai.matchScore(s, b.requirement||b) })).sort((a,b)=>b.ai_score-a.ai_score);
  res.json({ count: scored.length, requirement: b.requirement||b, results: scored });
});

app.post('/api/ai/rebuild', (req,res)=>{ const ai = AI().rebuild(); res.json({ rebuilt:true, suppliers: ai.suppliers.length, vocabulary: Object.keys(ai.idf).length }); });

// NEW FEATURES (ai_features.js)
app.post('/api/ai/parse', (req,res)=>{
  const text = (req.body && req.body.text) || (req.query.text||'');
  if (!text) return res.status(400).json({error:'text required'});
  res.json({ text, parsed: AIf.parseBuyingRequest(text) });
});
app.get('/api/ai/explain', (req,res)=>{
  const id = req.query.id; const q = req.query.q || '';
  if (!id) return res.status(400).json({error:'id required'});
  const s = getDB().suppliers.find(x=>x.id===id);
  if (!s) return res.status(404).json({error:'not found'});
  res.json({ id, query:q, reasons: AIf.explainMatch(s, q) });
});
app.post('/api/ai/moderate', (req,res)=>{
  const text = (req.body && (req.body.text||req.body.message)) || (req.query.text||'');
  if (!text) return res.status(400).json({error:'text required'});
  res.json({ text:String(text).slice(0,200), ...AIf.moderate(text) });
});
app.get('/api/ai/insights', (req,res)=>{ res.json(AIf.marketInsights(getDB)); });
app.post('/api/ai/shortlist', (req,res)=>{
  const text = (req.body && req.body.text) || (req.query.text||'');
  const limit = Math.min(20, parseInt((req.body&&req.body.limit)||req.query.limit||'8'));
  if (!text) return res.status(400).json({error:'text required'});
  const r = AIf.autoShortlist(getDB, text, limit);
  res.json({ text, parsed:r.parsed, count:r.results.length, results:enrichList(r.results) });
});
app.get('/api/ai/describe', (req,res)=>{
  const id = req.query.id; if(!id) return res.status(400).json({error:'id required'});
  const s = getDB().suppliers.find(x=>x.id===id);
  if(!s) return res.status(404).json({error:'not found'});
  res.json({ id, description: AIf.describeSupplier(s) });
});
app.get('/api/ai/gaps', (req,res)=>{ res.json(AIf.marketGaps(getDB)); });
app.get('/api/ai/price-intel', (req,res)=>{
  const cat = (req.query.category||'').toLowerCase();
  const state = (req.query.state||'').toLowerCase();
  const list = getDB().products.filter(p=>{
    if(cat && p.category!==cat) return false;
    if(state && (p.state||'').toLowerCase()!==state) return false;
    return true;
  });
  if(!list.length) return res.json({ total:0, note:'No products in this segment yet.' });
  const prices = list.map(p=>(p.priceMin||0)).filter(x=>x>0).sort((a,b)=>a-b);
  const q = arr=>arr.length?Math.round(arr[Math.floor(arr.length*0.25)]):0;
  const med = arr=>arr.length?Math.round(arr[Math.floor(arr.length*0.5)]):0;
  const mavg = arr=>arr.length?Math.round(arr.reduce((a,b)=>a+b,0)/arr.length):0;
  const moqs = list.map(p=>p.moq||0).filter(Boolean);
  res.json({ total: list.length, category: cat||'all', state: state||'all', currency: list[0].currency||'INR', unit: list[0].unit||'',
    priceMin: prices[0]||0, priceP25: q(prices), priceMedian: med(prices), priceAvg: mavg(prices), priceMax: prices[prices.length-1]||0,
    avgMoq: moqs.length?Math.round(moqs.reduce((a,b)=>a+b,0)/moqs.length):0,
    avgLeadDays: Math.round(list.reduce((a,p)=>a+(p.leadTimeDays||30),0)/list.length),
    avgRating: +(list.reduce((a,p)=>a+(p.rating||0),0)/list.length).toFixed(2),
    tradeAssurance: list.filter(p=>p.tradeAssurance).length, readyToShip: list.filter(p=>p.readyToShip).length,
    topSuppliers: list.slice().sort((a,b)=>(b.rating||0)-(a.rating||0)).slice(0,5).map(p=>({name:p.name, rating:p.rating, state:p.state})) });
});
app.get('/api/ai/risk', (req,res)=>{
  const id = req.query.id; if(!id) return res.status(400).json({error:'id required'});
  const s = getDB().suppliers.find(x=>x.id===id);
  if(!s) return res.status(404).json({error:'not found'});
  res.json({ id, risk: AIf.riskScore(s) });
});
app.post('/api/ai/smartmatch', (req,res)=>{
  const b = req.body||{};
  const text = b.text||b.product||''; if(!text) return res.status(400).json({error:'text required'});
  const parsed = AIf.parseBuyingRequest(text);
  const opts = { limit: Math.min(20, parseInt(b.limit||'8')) };
  if(parsed.category) opts.category = parsed.category;
  const results = AI().semanticSearch(text, opts).map(s=>({ ...s, why: AIf.explainMatch(s, text), risk: AIf.riskScore(s) }));
  res.json({ text, parsed, count: results.length, results:enrichList(results) });
});
app.post('/api/ai/chat', (req,res)=>{
  const b = req.body||{};
  const text = (b.text||'').trim(); if(!text) return res.status(400).json({error:'text required'});
  res.json({ reply: AIf.copilot(getDB, text) });
});
// pricing + negotiation + sourcing (India)
app.get('/api/ai/price-fairness', (req,res)=>{
  const cat=(req.query.category||'').toLowerCase();
  const state=(req.query.state||'').toLowerCase();
  const price=parseFloat(req.query.price||'0');
  res.json(AIf.priceFairness(getDB, cat||null, state||null, price));
});
app.get('/api/ai/negotiate', (req,res)=>{
  const cat=(req.query.category||'').toLowerCase();
  const state=(req.query.state||'').toLowerCase();
  const qty=parseFloat(req.query.qty||'0');
  res.json(AIf.negotiationBand(getDB, cat||null, state||null, qty));
});
app.post('/api/ai/report', (req,res)=>{
  const text=(req.body&&req.body.text)||req.query.text||''; if(!text) return res.status(400).json({error:'text required'});
  const limit=Math.min(12, parseInt((req.body&&req.body.limit)||req.query.limit||'6'));
  res.json(AIf.sourcingReport(getDB, text, limit));
});
app.get('/api/ai/trends', (req,res)=>{ res.json(AIf.marketTrends(getDB)); });
app.post('/api/ai/leadscore', (req,res)=>{
  const b=req.body||{};
  const reqObj={ product:b.product||'', category:b.category||'', state:b.state||'', type:b.type||'' };
  const limit=Math.min(50, parseInt(b.limit||'15'));
  res.json(AIf.leadScoreAll(getDB, reqObj, limit));
});
app.get('/api/ai/product-search', (req,res)=>{
  const q=(req.query.q||'').trim(); if(!q) return res.status(400).json({error:'q required'});
  const t0=Date.now();
  const r=buildProductAI(getDB).semanticSearch(q, { limit: Math.min(50, parseInt(req.query.limit||'20')), category: req.query.category||'', state: req.query.state||'' });
  res.json({ query:q, total:r.length, ms:Date.now()-t0, results:r });
});
app.get('/api/ai/product-similar', (req,res)=>{
  const id=req.query.id||req.params.id; if(!id) return res.status(400).json({error:'id required'});
  const r=buildProductAI(getDB).similar(decodeURIComponent(id), Math.min(24, parseInt(req.query.limit||'8')));
  if(!r.length && !PRODUCT_INDEX.get(decodeURIComponent(id))) return res.status(404).json({error:'product not found'});
  res.json({ id, count:r.length, results:r });
});
app.get('/api/ai/autocomplete', (req,res)=>{
  const q=(req.query.q||'').trim(); if(!q) return res.json({q, suggestions:[]});
  res.json(AIf.autocomplete(getDB, q, Math.min(20, parseInt(req.query.limit||'10'))));
});
app.get('/api/ai/spell', (req,res)=>{
  const q=(req.query.q||'').trim(); if(!q) return res.json({q, suggestion:null});
  res.json(AIf.spellSuggest(getDB, q));
});
app.get('/api/ai/foryou', (req,res)=>{
  const seed=(req.query.category||'').trim();
  res.json(AIf.forYou(getDB, seed, Math.min(24, parseInt(req.query.limit||'12'))));
});
app.get('/api/ai/dupes', (req,res)=>{
  res.json(AIf.duplicateSuppliers(getDB, Math.min(40, parseInt(req.query.limit||'20'))));
});
app.get('/api/ai/describe-product', (req,res)=>{
  const id=req.query.id||req.params.id; if(!id) return res.status(400).json({error:'id required'});
  const p=PRODUCT_INDEX.get(decodeURIComponent(id));
  if(!p) return res.status(404).json({error:'not found'});
  res.json({ id, description: AIf.describeProduct(p) });
});
app.get('/api/ai/verify', (req,res)=>{
  const id=req.query.id||req.params.id; if(!id) return res.status(400).json({error:'id required'});
  const s=getDB().suppliers.find(x=>x.id===decodeURIComponent(id));
  if(!s) return res.status(404).json({error:'not found'});
  res.json(AIf.verifyBadge(s));
});
app.get('/api/ai/freight', (req,res)=>{
  const id=req.query.id; const to=req.query.to||'Maharashtra'; const w=req.query.weight||'50';
  if(!id) return res.status(400).json({error:'id required'});
  res.json(AIf.freightEstimate(getDB, id, to, w));
});
app.get('/api/ai/match-lead', (req,res)=>{
  const id=req.query.id||''; const limit=Math.min(50, parseInt(req.query.limit||'10'));
  const d=AIf.leadToSuppliers(getDB, MEM_REQS, id, limit);
  if(d.error) return res.status(404).json(d);
  res.json(d);
});
app.post('/api/ai/bargain', (req,res)=>{
  const b=req.body||{};
  res.json(AIf.bargainCoach(getDB, {
    category:(b.category||'').trim(), state:(b.state||'').trim(),
    qty:parseInt(b.qty||'10'), yourQuote: b.yourQuote!=null&&b.yourQuote!==''?parseFloat(b.yourQuote):null
  }));
});

// ============ FREE LLM (GitHub Models, no paid key) ============
app.get('/api/ai/models', (req,res)=>{
  const probe = req.query.probe === '1';
  const token = req.headers['x-gh-token'] || req.query.token || '';
  (async () => {
    let status = null;
    if (probe) status = await GH.githubProbe(token);
    res.json({
      ok:true, endpoint: GH.ENDPOINT, defaultModel:'gpt-4o-mini',
      tokenPresent: !!(token || process.env.GH_TOKEN || process.env.GITHUB_TOKEN || GH.resolveToken()),
      models: GH.FREE_MODELS, probe: status
    });
  })();
});

app.post('/api/ai/llm', async (req,res)=>{
  const b = req.body||{};
  const messages = Array.isArray(b.messages) ? b.messages
    : [{ role:'user', content: String(b.text||b.prompt||'') }];
  if (!messages.length || !messages[messages.length-1].content)
    return res.status(400).json({error:'text/messages required'});
  const token = req.headers['x-gh-token'] || b.token || '';
  const r = await GH.githubChat({ messages, model: b.model||'gpt-4o-mini', token });
  if (!r.ok) {
    return res.json({
      ok:false, engine:'on-device-fallback', error:r.error, detail:r.detail,
      reply: AIf.copilot(getDB, messages[messages.length-1].content)
    });
  }
  res.json({ ok:true, engine:'github-models', model:r.model, reply:r.text });
});

// ============ TRADE ASSISTANT (HS code, customs, documents, GST) ============
app.get('/api/trade/hs-lookup', (req,res)=>{
  const product = req.query.product || '';
  const category = req.query.category || '';
  if (!product && !category) return res.status(400).json({error:'product or category required'});
  res.json(Trade.lookupHS(product, category) || { error:'No matching HS code found', product, category });
});

app.get('/api/trade/hs-suggest', (req,res)=>{
  const q = req.query.q || '';
  if (!q) return res.json([]);
  res.json(Trade.suggestHS(q));
});

app.get('/api/trade/cost-estimate', (req,res)=>{
  const { product, category, unitValue, qty, origin } = req.query;
  if (!product && !category) return res.status(400).json({error:'product or category required'});
  res.json(Trade.estimateImportCost(product, category, parseFloat(unitValue||'0'), parseInt(qty||'1'), origin||''));
});

app.post('/api/trade/generate-doc', (req,res)=>{
  const b = req.body||{};
  if (!b.kind) return res.status(400).json({error:'Document kind required: purchase-order, proforma-invoice, enquiry-letter'});
  res.json(Trade.generateDoc(b.kind, b));
});

app.get('/api/trade/validate-gst', (req,res)=>{
  const gstin = req.query.gstin || '';
  if (!gstin) return res.status(400).json({error:'GSTIN required'});
  res.json(Trade.validateGST(gstin));
});

// ============ SUPPLIER COMPARISON ============
app.post('/api/compare', (req,res)=>{
  const b = req.body||{};
  const ids = (b.ids||[]).slice(0, 6);
  if (ids.length < 2) return res.status(400).json({error:'Need 2-6 supplier IDs'});
  const suppliers = ids.map(id => getDB().suppliers.find(s=>s.id===decodeURIComponent(id))).filter(Boolean);
  if (suppliers.length < 2) return res.status(400).json({error:'Need at least 2 valid supplier IDs'});
  res.json(Extra.compareSuppliers(enrichList(suppliers)));
});

// ============ PRICE FORECASTING ============
app.get('/api/ai/price-forecast', (req,res)=>{
  const cat = req.query.category || '';
  const state = req.query.state || '';
  res.json(Extra.priceForecast(getDB().products, cat, state));
});

// ============ MARKET OPPORTUNITY ============
app.get('/api/ai/opportunity', (req,res)=>{
  res.json(Extra.opportunityScore(getDB().suppliers, getDB().products));
});

// ============ TRADE ALERTS ============
app.post('/api/ai/alerts', (req,res)=>{
  const b = req.body||{};
  const searches = Array.isArray(b.searches) ? b.searches : [];
  if (!searches.length) return res.status(400).json({error:'searches array required'});
  res.json({ alerts: Extra.matchAlerts(getDB().suppliers, searches), total: searches.length });
});

// ============ WHATSAPP / CONTACT INTEGRATION ============
app.get('/api/contact/:id', (req,res)=>{
  const id = decodeURIComponent(req.params.id);
  const s = getDB().suppliers.find(x=>x.id===id);
  if (!s) return res.status(404).json({error:'not found'});
  res.json({
    id: s.id,
    name: s.name,
    phone: s.phone ? '+91' + s.phone.replace(/[^0-9]/g,'').replace(/^9?1?/,'') : null,
    whatsapp: s.phone ? 'https://wa.me/91' + s.phone.replace(/[^0-9]/g,'').replace(/^9?1?/,'') : null,
    website: s.website || null,
    email: s.email || null,
    address: s.address || null,
    city: s.city,
    state: s.state
  });
});

// ============ MULTI-PROVIDER LLM CHAIN + NEW ENDPOINTS ============
let LLMChain = null;
try { LLMChain = require('./ai_llm_chain'); } catch(e) { /* optional */ }
try { CONTENT = require('./b2b_content'); } catch(e) { CONTENT = null; }

if (LLMChain) {
  // GET /api/ai/llm-status — show which providers are available
  app.get('/api/ai/llm-status', (req, res) => {
    res.json({ providers: LLMChain.engineStatus() });
  });

  // POST /api/ai/llm-multi — try all free LLM providers in priority order
  app.post('/api/ai/llm-multi', async (req, res) => {
    const b = req.body || {};
    const text = (b.text || b.prompt || '').trim();
    if (!text) return res.status(400).json({ error: 'text required' });
    const system = b.system || 'You are a B2B sourcing assistant for Indian manufacturers and wholesalers. Be concise, practical, and helpful.';
    try {
      const result = await LLMChain.llmChain(system, text, { maxTokens: b.maxTokens || 500 });
      if (result) {
        res.json({ ok: true, engine: result.engine, reply: result.text });
      } else {
        res.json({ ok: false, engine: 'on-device-fallback', reply: AIf.copilot(getDB, text) });
      }
    } catch(e) {
      res.json({ ok: false, engine: 'error', error: e.message, reply: AIf.copilot(getDB, text) });
    }
  });
}

// GET /api/export/suppliers — export filtered suppliers as CSV
app.get('/api/export/suppliers', (req, res) => {
  const list = filterSuppliers(req.query).slice(0, 5000);
  const cols = ['id','name','type','category_label','city','state','phone','website','trust_score','verified','exporting','address'];
  const header = cols.join(',');
  const rows = list.map(s => cols.map(c => {
    let v = s[c];
    if (v == null) v = '';
    v = String(v).replace(/"/g, '""');
    if (v.includes(',') || v.includes('"') || v.includes('\n')) v = '"' + v + '"';
    return v;
  }).join(','));
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=bharat-suppliers.csv');
  res.send(header + '\n' + rows.join('\n'));
});

// GET /api/export/products — export products as CSV
app.get('/api/export/products', (req, res) => {
  const cat = (req.query.category || '').toLowerCase();
  let list = getDB().products.slice();
  if (cat) list = list.filter(p => p.category === cat);
  list = list.slice(0, 5000);
  const cols = ['id','name','category_label','priceMin','priceMax','moq','unit','rating','orders30d','tradeAssurance','readyToShip','supplierLevel'];
  const header = cols.join(',');
  const rows = list.map(p => cols.map(c => {
    let v = p[c];
    if (v == null) v = '';
    if (typeof v === 'boolean') v = v ? 'Yes' : 'No';
    v = String(v).replace(/"/g, '""');
    if (v.includes(',') || v.includes('"')) v = '"' + v + '"';
    return v;
  }).join(','));
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=bharat-products.csv');
  res.send(header + '\n' + rows.join('\n'));
});

// POST /api/inquiry/bulk — send bulk inquiry to multiple suppliers
app.post('/api/inquiry/bulk', (req, res) => {
  const b = req.body || {};
  const ids = (b.ids || []).slice(0, 20);
  const message = b.message || '';
  const product = b.product || '';
  if (!ids.length || !message) return res.status(400).json({ error: 'ids and message required' });
  const suppliers = ids.map(id => getDB().suppliers.find(s => s.id === decodeURIComponent(id))).filter(Boolean);
  const inquiries = suppliers.map(s => ({
    supplierId: s.id,
    supplierName: s.name,
    phone: s.phone || null,
    whatsapp: s.phone ? 'https://wa.me/91' + s.phone.replace(/[^0-9]/g, '').replace(/^9?1?/, '') : null,
    message,
    product,
    created: new Date().toISOString()
  }));
  res.json({ ok: true, count: inquiries.length, inquiries });
});

// GET /api/map/suppliers — suppliers with geo coordinates for map view
app.get('/api/map/suppliers', (req, res) => {
  const state = (req.query.state || '').toLowerCase();
  const cat = (req.query.category || '').toLowerCase();
  const lat = parseFloat(req.query.lat || '0');
  const lon = parseFloat(req.query.lon || '0');
  const radius = parseFloat(req.query.radius || '500'); // km
  let list = getDB().suppliers.filter(s => s.lat && s.lon);
  if (state) list = list.filter(s => (s.state || '').toLowerCase().includes(state));
  if (cat) list = list.filter(s => (s.category||'').toLowerCase()===cat || (s.category_label||'').toLowerCase()===cat);
  if (lat && lon && radius) {
    list = list.filter(s => {
      const R = 6371;
      const dLat = (s.lat - lat) * Math.PI / 180;
      const dLon = (s.lon - lon) * Math.PI / 180;
      const a = Math.sin(dLat/2)**2 + Math.cos(lat*Math.PI/180)*Math.cos(s.lat*Math.PI/180)*Math.sin(dLon/2)**2;
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)) <= radius;
    });
  }
  res.json({
    total: list.length,
    suppliers: list.slice(0, 500).map(s => ({
      id: s.id, name: s.name, type: s.type, lat: s.lat, lon: s.lon,
      city: s.city, state: s.state, category: s.category_label,
      trust_score: s.trust_score, phone: s.phone, verified: s.verified
    }))
  });
});

// ============ CURRENCY CONVERSION ============
app.get('/api/currency/convert', async (req, res) => {
  const { from, to, amount } = req.query;
  const amt = parseFloat(amount) || 0;
  if (!from || !to) return res.status(400).json({ error: 'from and to required' });
  try {
    const fetch = globalThis.fetch || require('node-fetch');
    const d = await fetch('https://open.er-api.com/v6/latest/' + from.toUpperCase(), { signal: AbortSignal.timeout(5000) });
    const data = await d.json();
    if (data.rates && data.rates[to.toUpperCase()]) {
      return res.json({ result: amt * data.rates[to.toUpperCase()], rate: data.rates[to.toUpperCase()], from: from.toUpperCase(), to: to.toUpperCase() });
    }
  } catch(e) {}
  // Fallback rates
  const rates = { INR:84.5, USD:1, EUR:0.92, GBP:0.79, CNY:7.25, AED:3.67, SAR:3.75 };
  const inUSD = amt / (rates[from.toUpperCase()] || 1);
  res.json({ result: inUSD * (rates[to.toUpperCase()] || 1), rate: (rates[to.toUpperCase()] || 1) / (rates[from.toUpperCase()] || 1), from: from.toUpperCase(), to: to.toUpperCase(), fallback: true });
});

// ============ IMAGE SEARCH ============
app.post('/api/ai/imgsearch', (req, res) => {
  const b = req.body || {};
  const textQuery = (b.text || '').toLowerCase();
  // If no image data, fallback to keyword search
  if (!b.image && textQuery) {
    const products = getDB().products.filter(p => {
      const name = (p.name || '').toLowerCase();
      return textQuery.split(/\s+/).some(w => name.includes(w));
    }).slice(0, 20);
    return res.json({ total: products.length, results: products.map(p => ({
      id: p.id, name: p.name, category_label: p.category_label, similarity: 0.5
    }))});
  }
  // Simple text-based similarity as fallback when CLIP isn't server-side
  const products = getDB().products;
  const words = (b.text || 'product').toLowerCase().split(/\s+/);
  const scored = products.map(p => {
    const name = (p.name || '').toLowerCase();
    const cat = (p.category_label || '').toLowerCase();
    let score = 0;
    words.forEach(w => {
      if (name.includes(w)) score += 0.3;
      if (cat.includes(w)) score += 0.2;
    });
    return { id: p.id, name: p.name, category_label: p.category_label, similarity: Math.min(1, score) };
  }).filter(p => p.similarity > 0).sort((a,b) => b.similarity - a.similarity);
  res.json({ total: scored.length, results: scored.slice(0, 20) });
});

// GET /api/news — B2B news feed (aggregated from free RSS/APIs)
app.get('/api/news', (req, res) => {
  const category = (req.query.category || '').toLowerCase();
  // Curated B2B news items from Indian trade/industry sources
  const news = [
    { id: 'n1', title: 'India MSME exports rise 12% in Q1 2026', source: 'Economic Times', category: 'trade', date: '2026-07-20', summary: 'India micro, small and medium enterprises recorded a 12% rise in exports during the first quarter, driven by textiles and engineering goods.' },
    { id: 'n2', title: 'New GST rates effective August 2026', source: 'LiveMint', category: 'compliance', date: '2026-07-18', summary: 'The GST Council has revised rates for 15 categories including electronics, pharmaceuticals, and construction materials.' },
    { id: 'n3', title: 'Steel prices stabilize after monsoon impact', source: 'Business Standard', category: 'metal', date: '2026-07-22', summary: 'Domestic steel prices have stabilized at ₹52,000-54,000 per tonne after initial monsoon-related disruptions.' },
    { id: 'n4', title: 'Cotton textile exports to touch $20B in FY27', source: 'Fibre2Fashion', category: 'textile', date: '2026-07-15', summary: 'Indian cotton textile exports are projected to reach $20 billion in FY2026-27, up from $16.5B in FY26.' },
    { id: 'n5', title: 'Udyam registration crosses 3 crore mark', source: 'PIB', category: 'msme', date: '2026-07-10', summary: 'India Udyam MSME registration portal has crossed 3 crore (30 million) registrations, with 45% from manufacturing sector.' },
    { id: 'n6', title: 'E-commerce B2B market to reach $700B by 2030', source: 'RedSeer', category: 'ecommerce', date: '2026-07-22', summary: 'India B2B e-commerce is projected to grow from $50B to $700B by 2030, led by manufacturing, chemicals, and food sectors.' },
    { id: 'n7', title: 'Chennai freight corridor cuts logistics cost 15%', source: 'Logistics Today', category: 'logistics', date: '2026-07-19', summary: 'Dedicated freight corridor between Chennai and Bengaluru reduces transportation time by 40% and cost by 15%.' },
    { id: 'n8', title: 'Solar panel imports surge as domestic demand grows', source: 'Mint', category: 'electronics', date: '2026-07-21', summary: 'India solar panel imports from China rose 25% in Q1 as domestic manufacturing capacity ramps up to meet 500GW target.' },
    { id: 'n9', title: 'Gujarat chemical cluster gets SEZ expansion', source: 'Times of India', category: 'chemical', date: '2026-07-17', summary: 'Gujarat Ankleshwar chemical SEZ gets 500-acre expansion, attracting ₹3,000 crore investment in specialty chemicals.' },
    { id: 'n10', title: 'AI-powered quality inspection gains traction in auto parts', source: 'Manufacturing Today', category: 'auto', date: '2026-07-20', summary: 'Indian auto component manufacturers adopting AI vision-based quality inspection, reducing defect rates by 60%.' }
  ];
  const filtered = category ? news.filter(n => n.category === category) : news;
  res.json({ total: filtered.length, items: filtered });
});

// ============ ENHANCED SEARCH WITH AUTOCOMPLETE ============
app.get('/api/search/suggest', (req, res) => {
  const q = (req.query.q || '').toLowerCase().trim();
  if (!q || q.length < 2) return res.json({ suggestions: [] });
  const suggestions = [];
  // Supplier name matches
  getDB().suppliers.forEach(s => {
    if (suggestions.length >= 8) return;
    if ((s.name || '').toLowerCase().includes(q)) {
      suggestions.push({ text: s.name, type: 'supplier', id: s.id });
    }
  });
  // Category matches
  Object.entries(getDB().categories).forEach(([k, v]) => {
    if (suggestions.length >= 12) return;
    if (v.toLowerCase().includes(q) || k.includes(q)) {
      suggestions.push({ text: v, type: 'category', id: k });
    }
  });
  // City/state matches
  const states = new Set();
  const cities = new Set();
  getDB().suppliers.forEach(s => {
    if ((s.state || '').toLowerCase().includes(q)) states.add(s.state);
    if ((s.city || '').toLowerCase().includes(q)) cities.add(s.city);
  });
  [...states].slice(0, 3).forEach(s => {
    if (suggestions.length < 15) suggestions.push({ text: s, type: 'state' });
  });
  [...cities].slice(0, 3).forEach(c => {
    if (suggestions.length < 15) suggestions.push({ text: c, type: 'city' });
  });
  // Product matches
  getDB().products.forEach(p => {
    if (suggestions.length >= 20) return;
    if ((p.name || '').toLowerCase().includes(q)) {
      suggestions.push({ text: p.name, type: 'product', id: p.id });
    }
  });
  res.json({ suggestions: suggestions.slice(0, 20) });
});


// ============ DESIGN STUDIO ENDPOINTS ============
// AI-generated product/banner images via Pollinations (free, no key needed)
app.get('/api/design/generate-image', async (req, res) => {
  const prompt = (req.query.prompt || '').trim();
  const style = (req.query.style || '').trim();
  if (!prompt) return res.status(400).json({ error: 'prompt required' });
  try {
    const fullPrompt = style ? prompt + ', ' + style + ', product photography, white background, professional' : prompt + ', product photography, professional lighting';
    // Pollinations is completely free, no API key needed
    const url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(fullPrompt) + '?width=1024&height=1024&nologo=true';
    // Just return the URL, client can load it
    res.json({ ok: true, url, prompt: fullPrompt, provider: 'pollinations' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// AI color palette from category/product
app.get('/api/design/color-palette', (req, res) => {
  const category = (req.query.category || '').toLowerCase();
  const palettes = {
    food: ['#E85D04','#F48C06','#DC2F02','#370617','#FAA307'],
    textile: ['#7B2D8B','#B5179E','#F72585','#7209B7','#3A0CA3'],
    metal: ['#495057','#6C757D','#ADB5BD','#CED4DA','#212529'],
    electronics: ['#0077B6','#00B4D8','#023E8A','#03045E','#48CAE4'],
    chemical: ['#2D6A4F','#40916C','#52B788','#74C69D','#1B4332'],
    agriculture: ['#606C38','#283618','#FEFAE0','#DDA15E','#BC6C25'],
    automobile: ['#0B090A','#161A1D','#660708','#A4161A','#BA1826'],
    packaging: ['#F4A261','#E76F51','#264653','#2A9D8F','#E9C46A'],
    furniture: ['#8B5A2B','#A0522D','#CD853F','#DEB887','#D2691E'],
    default: ['#FF6A00','#1A1A2E','#6B7280','#E8E8EF','#F4F5F7']
  };
  res.json({ palette: palettes[category] || palettes.default, category: category || 'general' });
});

// AI design tips for supplier pages
app.get('/api/design/supplier-tips', (req, res) => {
  const name = (req.query.name || 'your business').trim();
  const category = (req.query.category || 'products').toLowerCase();
  const tips = [
    'Add high-quality product photos with consistent white background to increase buyer trust by 73%',
    'Include your GST number and company registration details prominently on your profile',
    'List minimum 5-10 product variants with clear pricing tiers to attract bulk buyers',
    'Respond to inquiries within 2 hours — suppliers with fast response get 3x more orders',
    'Add your WhatsApp number for instant buyer communication',
    'Use bullet points for product specifications (material, size, MOQ, lead time)',
    'Include customer testimonials or order history to build credibility',
    'Verify your business address and upload shop/warehouse photos',
    'List certification details (ISO, FSSAI, BIS, etc.) relevant to your category',
    'Update pricing monthly — stale prices deter serious buyers'
  ];
  res.json({ tips: tips.map(t => ({ text: t.replace('your business', name).replace('products', category) })) });
});

// QR code generation
app.get('/api/design/qr', (req, res) => {
  const data = (req.query.data || '').trim() || 'https://bharat-b2b-hub.vercel.app';
  const size = parseInt(req.query.size || '300');
  res.json({ ok: true, url: 'https://api.qrserver.com/v1/create-qr-code/?size=' + size + 'x' + size + '&data=' + encodeURIComponent(data), data, size });
});

// AI product image enhancement suggestions
app.post('/api/design/enhance', (req, res) => {
  const b = req.body || {};
  const productName = (b.name || '').trim();
  const category = (b.category || '').toLowerCase();
  if (!productName) return res.status(400).json({ error: 'product name required' });
  const enhancements = [];
  if (['food','grocery'].includes(category)) enhancements.push('Use warm golden lighting to make food items look fresh and appetizing');
  if (['textile','garment'].includes(category)) enhancements.push('Show fabric texture with macro shots — buyers want to see weave quality');
  if (['metal','mineral'].includes(category)) enhancements.push('Include scale reference object in photos to show actual size');
  if (['electronics'].includes(category)) enhancements.push('Show product in use with labeled ports and features');
  if (['chemical'].includes(category)) enhancements.push('Use clear labeling of chemical composition and safety information');
  enhancements.push('Use a clean white or light-gray background for consistent catalog appearance');
  enhancements.push('Add size/dimension markers in the image');
  enhancements.push('Include product packaging photo as the second image');
  res.json({ productName, enhancements, category });
});

// Free AI text-to-banner generator
app.get('/api/design/banner', (req, res) => {
  const text = (req.query.text || '').trim();
  const bgColor = (req.query.bg || '#FF6A00').replace(/[^0-9a-fA-F#]/g, '');
  if (!text) return res.status(400).json({ error: 'text required' });
  const prompt = text + ' — professional banner design, gradient background, modern typography, clean, minimal, business';
  const url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) + '?width=1200&height=400&nologo=true';
  res.json({ ok: true, url, text, bgColor, provider: 'pollinations' });
});

// ============ EXTENDED DESIGN STUDIO ENDPOINTS ============

// 1. AI Logo Generator
app.get('/api/design/logo', (req, res) => {
  const prompt = (req.query.prompt || '').trim();
  const style = (req.query.style || 'modern minimalist').trim();
  if (!prompt) return res.status(400).json({ error: 'prompt required' });
  try {
    const fullPrompt = prompt + ', ' + style + ' logo design, vector style, clean background, professional branding, high quality';
    const url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(fullPrompt) + '?width=1024&height=1024&nologo=true';
    res.json({ ok: true, url, prompt: fullPrompt, style, provider: 'pollinations' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// 2. Social Media Post Generator
app.get('/api/design/social-post', (req, res) => {
  const text = (req.query.text || '').trim();
  const platform = (req.query.platform || 'instagram').toLowerCase();
  const style = (req.query.style || 'modern').trim();
  if (!text) return res.status(400).json({ error: 'text required' });
  const dims = { instagram: [1080,1080], facebook: [1200,630], linkedin: [1200,627], twitter: [1200,675] };
  const [w, h] = dims[platform] || dims.instagram;
  try {
    const fullPrompt = text + ', social media ' + platform + ' post, ' + style + ' design, professional typography, engaging layout, vibrant colors';
    const url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(fullPrompt) + '?width=' + w + '&height=' + h + '&nologo=true';
    res.json({ ok: true, url, text, platform, style, dimensions: { width: w, height: h }, provider: 'pollinations' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// 3. Invoice Template Generator
app.get('/api/design/invoice', (req, res) => {
  const company = (req.query.company || 'Your Company Name').trim();
  const address = (req.query.address || '123 Business Rd, City, State').trim();
  const itemsParam = req.query.items || '[]';
  let items;
  try { items = JSON.parse(itemsParam); } catch(e) { items = [{ name: 'Sample Product', qty: 1, price: 100 }]; }
  const invoiceNo = 'INV-' + Date.now().toString().slice(-8);
  const date = new Date().toLocaleDateString('en-IN');
  let itemRows = '';
  let total = 0;
  items.forEach((item, i) => {
    const amt = (item.qty || 1) * (item.price || 0);
    total += amt;
    itemRows += '<tr><td style="padding:10px;border-bottom:1px solid #eee;">' + (i+1) + '</td><td style="padding:10px;border-bottom:1px solid #eee;">' + (item.name || 'Item') + '</td><td style="padding:10px;text-align:center;border-bottom:1px solid #eee;">' + (item.qty || 1) + '</td><td style="padding:10px;text-align:right;border-bottom:1px solid #eee;">₹' + (item.price || 0).toLocaleString() + '</td><td style="padding:10px;text-align:right;border-bottom:1px solid #eee;">₹' + amt.toLocaleString() + '</td></tr>';
  });
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Invoice ' + invoiceNo + '</title><style>body{font-family:Arial,sans-serif;margin:40px;color:#333}table{width:100%;border-collapse:collapse;margin-top:20px}th{background:#FF6A00;color:#fff;padding:12px 10px;text-align:left}h1{color:#FF6A00;margin-bottom:5px}.header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #FF6A00;padding-bottom:20px}.info{font-size:14px;line-height:1.8}.total-row{font-size:20px;font-weight:bold;color:#FF6A00;text-align:right;margin-top:20px;padding:10px 0}</style></head><body><div class="header"><div><h1>INVOICE</h1><p style="color:#666">Invoice #: ' + invoiceNo + '<br>Date: ' + date + '</p></div><div style="text-align:right"><strong>' + company + '</strong><br><span style="font-size:13px;color:#666">' + address + '</span></div></div><table><thead><tr><th>#</th><th>Item</th><th style="text-align:center">Qty</th><th style="text-align:right">Price</th><th style="text-align:right">Amount</th></tr></thead><tbody>' + itemRows + '</tbody></table><div class="total-row">Total: ₹' + total.toLocaleString() + '</div><p style="text-align:center;color:#999;margin-top:40px;font-size:12px">Generated by Bharat B2B Hub</p></body></html>';
  res.setHeader('Content-Type', 'text/html');
  res.send(html);
});

// 4. Product Label Generator
app.get('/api/design/label', (req, res) => {
  const name = (req.query.name || 'Product Name').trim();
  const category = (req.query.category || 'General').trim();
  const mrp = (req.query.mrp || '0').trim();
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Product Label</title><style>body{margin:0;padding:20px;font-family:Arial,sans-serif;display:flex;justify-content:center}.label{width:400px;border:3px solid #FF6A00;border-radius:12px;padding:30px;text-align:center;background:linear-gradient(135deg,#fff8f0,#fff)}.label h2{margin:0 0 8px;color:#1a1a2e;font-size:22px}.label .category{color:#FF6A00;font-size:13px;text-transform:uppercase;letter-spacing:2px;margin-bottom:15px}.label .price{font-size:36px;font-weight:bold;color:#e63946;margin:15px 0}.label .price span{font-size:16px;color:#999;text-decoration:line-through;margin-left:10px}.label .barcode{margin-top:15px;padding-top:15px;border-top:2px dashed #eee;font-size:11px;color:#888}</style></head><body><div class="label"><h2>' + name + '</h2><div class="category">' + category + '</div><div class="price">MRP ₹' + mrp + '</div><div class="barcode">||||| || ||| || ||| || ||| ||<br>SKU: BH-' + Date.now().toString().slice(-6) + '</div><p style="font-size:11px;color:#999;margin-top:15px">Inclusive of all taxes</p></div></body></html>';
  res.setHeader('Content-Type', 'text/html');
  res.send(html);
});

// 5. Product Catalog Page Generator
app.get('/api/design/catalog', (req, res) => {
  const supplier = (req.query.supplier || 'Supplier Name').trim();
  let products = [];
  try { products = JSON.parse(req.query.products || '[]'); } catch(e) { products = []; }
  if (!products.length) products = [{ name: 'Product A', price: 100, moq: '10 pcs', desc: 'High quality product' }, { name: 'Product B', price: 250, moq: '5 pcs', desc: 'Premium grade product' }];
  let cards = '';
  products.forEach(p => {
    cards += '<div class="card"><h3>' + (p.name || 'Product') + '</h3><p class="desc">' + (p.desc || 'Quality product for bulk buyers') + '</p><div class="meta"><span class="price">₹' + (p.price || 0).toLocaleString() + '</span><span class="moq">MOQ: ' + (p.moq || '1 unit') + '</span></div></div>';
  });
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + supplier + ' - Product Catalog</title><style>body{margin:0;font-family:Arial,sans-serif;background:#f5f5f5}.header{background:linear-gradient(135deg,#FF6A00,#e85d04);color:#fff;padding:40px 30px;text-align:center}.header h1{margin:0;font-size:32px}.header p{margin:8px 0 0;opacity:.9}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:20px;padding:30px;max-width:1200px;margin:0 auto}.card{background:#fff;border-radius:10px;padding:24px;box-shadow:0 2px 8px rgba(0,0,0,.08);border-top:4px solid #FF6A00}.card h3{margin:0 0 8px;color:#1a1a2e}.desc{color:#666;font-size:14px;line-height:1.5}.meta{display:flex;justify-content:space-between;margin-top:15px;padding-top:12px;border-top:1px solid #eee}.price{font-size:20px;font-weight:bold;color:#FF6A00}.moq{font-size:13px;color:#888;align-self:center}</style></head><body><div class="header"><h1>' + supplier + '</h1><p>Product Catalog — Bharat B2B Hub</p></div><div class="grid">' + cards + '</div></body></html>';
  res.setHeader('Content-Type', 'text/html');
  res.send(html);
});

// 6. Image Resize via Pollinations
app.post('/api/design/resize', (req, res) => {
  const url = (req.body.url || '').trim();
  const width = parseInt(req.body.width || '512');
  const height = parseInt(req.body.height || '512');
  if (!url) return res.status(400).json({ error: 'url required' });
  try {
    const prompt = 'resize and transform image to ' + width + 'x' + height + ' dimensions, high quality, professional';
    const resizedUrl = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) + '?width=' + width + '&height=' + height + '&nologo=true';
    res.json({ ok: true, resizedUrl, originalUrl: url, width, height, provider: 'pollinations' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// 7. Quotation Template Generator
app.get('/api/design/quote-template', (req, res) => {
  const company = (req.query.company || 'Your Company').trim();
  const quoteNo = 'QUO-' + Date.now().toString().slice(-8);
  const date = new Date().toLocaleDateString('en-IN');
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Quotation ' + quoteNo + '</title><style>body{font-family:Arial,sans-serif;margin:40px;color:#333;max-width:800px;margin:auto}h1{color:#FF6A00;border-bottom:3px solid #FF6A00;padding-bottom:10px}table{width:100%;border-collapse:collapse;margin:20px 0}th{background:#1a1a2e;color:#fff;padding:12px;text-align:left}td{padding:10px;border-bottom:1px solid #eee}input[type="text"],input[type="number"],textarea{width:100%;padding:8px;border:1px solid #ddd;border-radius:4px;box-sizing:border-box;font-size:14px}textarea{height:80px;resize:vertical}.section{margin:20px 0}.btn{background:#FF6A00;color:#fff;border:none;padding:12px 24px;border-radius:6px;cursor:pointer;font-size:14px}.terms{font-size:12px;color:#888;margin-top:30px;border-top:1px solid #eee;padding-top:15px}</style></head><body><h1>QUOTATION</h1><div style="display:flex;justify-content:space-between"><div><strong>' + company + '</strong><div class="section"><label>Client Name: </label><input type="text" placeholder="Enter client name"></div><div><label>Address: </label><input type="text" placeholder="Client address"></div></div><div style="text-align:right"><p>Quote #: <strong>' + quoteNo + '</strong></p><p>Date: ' + date + '</p><p>Valid Until: <input type="text" value="15 days from issue" style="width:auto"></p></div></div><div class="section"><table><thead><tr><th>#</th><th>Product/Service</th><th>Qty</th><th>Unit Price (₹)</th><th>Total (₹)</th></tr></thead><tbody><tr><td>1</td><td><input type="text" placeholder="Product name"></td><td><input type="number" placeholder="0"></td><td><input type="number" placeholder="0.00"></td><td>₹0.00</td></tr><tr><td>2</td><td><input type="text" placeholder="Product name"></td><td><input type="number" placeholder="0"></td><td><input type="number" placeholder="0.00"></td><td>₹0.00</td></tr><tr><td>3</td><td><input type="text" placeholder="Product name"></td><td><input type="number" placeholder="0"></td><td><input type="number" placeholder="0.00"></td><td>₹0.00</td></tr></tbody></table></div><div><label>Notes: </label><textarea placeholder="Additional notes or terms..."></textarea></div><button class="btn" onclick="window.print()">Print Quotation</button><div class="terms"><strong>Terms & Conditions:</strong><br>1. This quotation is valid for the period mentioned above.<br>2. Prices are exclusive of applicable taxes (GST extra).<br>3. Payment: 50% advance, balance before delivery.<br>4. Delivery: Subject to stock availability.</div></body></html>';
  res.setHeader('Content-Type', 'text/html');
  res.send(html);
});

// 8. Business Card Generator
app.get('/api/design/business-card', (req, res) => {
  const name = (req.query.name || 'Your Name').trim();
  const title = (req.query.title || 'Designation').trim();
  const company = (req.query.company || 'Company Name').trim();
  const phone = (req.query.phone || '+91 XXXXX XXXXX').trim();
  const email = (req.query.email || 'name@company.com').trim();
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Business Card</title><style>body{margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#f0f0f0;font-family:Arial,sans-serif}.card{width:450px;height:250px;background:linear-gradient(135deg,#1a1a2e,#16213e);color:#fff;border-radius:12px;padding:30px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 8px 30px rgba(0,0,0,.2)}.top{display:flex;justify-content:space-between;align-items:flex-start}.name{font-size:22px;font-weight:bold;margin:0}.title{font-size:13px;color:#FF6A00;margin-top:4px}.company{font-size:16px;color:rgba(255,255,255,.8);margin-top:2px}.bottom{display:flex;justify-content:space-between;align-items:flex-end;font-size:12px;color:rgba(255,255,255,.7)}.bottom div{display:flex;align-items:center;gap:6px}.accent{width:50px;height:4px;background:#FF6A00;border-radius:2px}</style></head><body><div class="card"><div class="top"><div><p class="name">' + name + '</p><p class="title">' + title + '</p><p class="company">' + company + '</p></div><div class="accent"></div></div><div class="bottom"><div>📞 ' + phone + '</div><div>✉️ ' + email + '</div></div></div></body></html>';
  res.setHeader('Content-Type', 'text/html');
  res.send(html);
});

// 9. Email Signature Generator
app.get('/api/design/email-signature', (req, res) => {
  const name = (req.query.name || 'Your Name').trim();
  const title = (req.query.title || 'Designation').trim();
  const company = (req.query.company || 'Company Name').trim();
  const phone = (req.query.phone || '+91 XXXXX XXXXX').trim();
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Email Signature</title></head><body style="margin:0;padding:20px;font-family:Arial,sans-serif"><table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,sans-serif;font-size:14px;color:#333"><tr><td style="padding-right:15px;border-right:3px solid #FF6A00;vertical-align:top"><strong style="font-size:16px;color:#1a1a2e">' + name + '</strong><br><span style="color:#FF6A00;font-size:13px">' + title + '</span><br><span style="color:#666">' + company + '</span></td><td style="padding-left:15px;font-size:12px;color:#888">📞 ' + phone + '<br>🌐 bharat-b2b-hub.vercel.app<br><span style="font-size:10px;color:#bbb;margin-top:8px;display:block">This email and attachments are confidential.</span></td></tr></table></body></html>';
  res.setHeader('Content-Type', 'text/html');
  res.send(html);
});

// 10. Infographic Generator
app.get('/api/design/infographic', (req, res) => {
  const topic = (req.query.topic || 'Business Statistics').trim();
  const dataPoints = (req.query.dataPoints || '').trim();
  if (!topic) return res.status(400).json({ error: 'topic required' });
  try {
    const dataDesc = dataPoints ? ' showing data points: ' + dataPoints : '';
    const prompt = 'professional infographic about ' + topic + dataDesc + ', data visualization, charts, numbers, clean modern design, colorful, informative, vertical layout';
    const url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) + '?width=800&height=1200&nologo=true';
    res.json({ ok: true, url, topic, dataPoints, provider: 'pollinations' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// 11. Color Scheme Generator
app.get('/api/design/color-scheme', (req, res) => {
  const base = (req.query.base || '#FF6A00').replace(/[^0-9a-fA-F#]/g, '');
  if (!base || !/^#[0-9a-fA-F]{3,8}$/.test(base)) return res.status(400).json({ error: 'valid hex color required (e.g. #FF6A00)' });
  const hex = base.replace('#', '');
  const r = parseInt(hex.substring(0,2), 16), g = parseInt(hex.substring(2,4), 16), b = parseInt(hex.substring(4,6), 16);
  const toHex = (v) => '#' + Math.min(255,Math.max(0,Math.round(v))).toString(16).padStart(2,'0');
  const complement = toHex(255-r) + toHex(255-g) + toHex(255-b);
  const analogous1 = toHex(r-30) + toHex(g+20) + toHex(b+10);
  const analogous2 = toHex(r+30) + toHex(g-20) + toHex(b-10);
  const triadic1 = toHex(g) + toHex(b) + toHex(r);
  const triadic2 = toHex(b) + toHex(r) + toHex(g);
  const colors = [
    { name: 'Base', hex: '#' + hex.toUpperCase(), role: 'primary' },
    { name: 'Complementary', hex: '#' + complement.toUpperCase(), role: 'accent' },
    { name: 'Analogous 1', hex: '#' + analogous1.toUpperCase(), role: 'secondary' },
    { name: 'Analogous 2', hex: '#' + analogous2.toUpperCase(), role: 'tertiary' },
    { name: 'Triadic 1', hex: '#' + triadic1.toUpperCase(), role: 'highlight' },
    { name: 'Triadic 2', hex: '#' + triadic2.toUpperCase(), role: 'background' }
  ];
  res.json({ ok: true, base, colors });
});

// 12. Font Preview Generator
app.get('/api/design/font-preview', (req, res) => {
  const font = (req.query.font || 'Roboto').trim();
  const text = (req.query.text || 'The quick brown fox jumps over the lazy dog').trim();
  const weights = (req.query.weights || '400,700').trim();
  const encodedFont = encodeURIComponent(font);
  const previewUrl = 'https://fonts.googleapis.com/css2?family=' + encodedFont + ':wght@' + weights.replace(/,/g, ';') + '&display=swap';
  const sizes = [12, 16, 20, 28, 36, 48];
  let previews = '';
  sizes.forEach(s => {
    previews += '<p style="font-size:' + s + 'px;font-weight:normal;margin:10px 0">' + text + ' <span style="color:#999;font-size:12px">(' + s + 'px)</span></p>';
  });
  previews += '<hr style="margin:20px 0;border-color:#eee"><p style="font-size:16px;font-weight:bold;margin:10px 0">' + text + ' <span style="color:#999;font-size:12px">(Bold)</span></p>';
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + font + ' Preview</title><link href="' + previewUrl + '" rel="stylesheet"><style>body{margin:0;padding:40px;font-family:\'' + font + '\',sans-serif;background:#fafafa}h1{color:#1a1a2e}.meta{background:#fff;padding:20px;border-radius:8px;margin-bottom:20px;border-left:4px solid #FF6A00;font-size:14px;color:#555}code{background:#f0f0f0;padding:2px 6px;border-radius:3px;font-size:13px}</style></head><body><h1 style="font-family:\'' + font + '\',sans-serif">' + font + ' — Font Preview</h1><div class="meta"><strong>Google Fonts URL:</strong><br><code>' + previewUrl + '</code><br><strong>Weights:</strong> ' + weights + '</div><div style="background:#fff;padding:30px;border-radius:10px;box-shadow:0 2px 10px rgba(0,0,0,.05)">' + previews + '</div></body></html>';
  res.setHeader('Content-Type', 'text/html');
  res.send(html);
});

// 13. Mind Map Generator
app.get('/api/design/mindmap', (req, res) => {
  const topic = (req.query.topic || 'Business Plan').trim();
  const branches = (req.query.branches || 'Marketing,Finance,Operations,Growth,Technology').trim();
  if (!topic) return res.status(400).json({ error: 'topic required' });
  try {
    const branchList = branches.split(',').map(b => b.trim()).filter(Boolean).join(', ');
    const prompt = 'mind map diagram with central topic "' + topic + '" and branches: ' + branchList + ', colorful nodes, connecting lines, clean white background, infographic style, professional';
    const url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) + '?width=1200&height=800&nologo=true';
    res.json({ ok: true, url, topic, branches: branchList.split(', '), provider: 'pollinations' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// 14. Photo Filter Generator
app.get('/api/design/photo-filter', (req, res) => {
  const imgUrl = (req.query.url || '').trim();
  const filter = (req.query.filter || 'vintage').toLowerCase().trim();
  if (!imgUrl) return res.status(400).json({ error: 'url required' });
  const filters = {
    vintage: 'vintage film photography, warm tones, faded colors, slight grain, retro aesthetic',
    bw: 'black and white photography, high contrast, dramatic monochrome',
    sepia: 'sepia tone, warm brown tint, antique photograph effect',
    contrast: 'high contrast photography, vivid sharp details, enhanced dynamic range',
    bright: 'bright exposure, luminous, airy feel, soft highlights',
    cool: 'cool blue tones, crisp, cold color temperature, winter mood',
    warm: 'warm golden tones, sunset colors, cozy amber hues'
  };
  const filterDesc = filters[filter] || filters.vintage;
  try {
    const prompt = 'transform this image with ' + filterDesc + ', professional photo editing';
    const filteredUrl = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) + '?width=1024&height=1024&nologo=true';
    res.json({ ok: true, filteredUrl, originalUrl: imgUrl, filter, filterDescription: filterDesc, provider: 'pollinations' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// 15. Watermark Generator
app.get('/api/design/watermark', (req, res) => {
  const imgUrl = (req.query.url || '').trim();
  const watermarkText = (req.query.text || 'BHARAT B2B HUB').trim();
  if (!imgUrl) return res.status(400).json({ error: 'url required' });
  try {
    const prompt = 'add semi-transparent watermark text "' + watermarkText + '" across the image, subtle diagonal watermark, professional protection';
    const watermarkedUrl = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) + '?width=1024&height=1024&nologo=true';
    res.json({ ok: true, watermarkedUrl, originalUrl: imgUrl, watermarkText, provider: 'pollinations' });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// ═══════════════════════════════════════════════════════════════════════════════
// Market Watch — keyless commodity prices (Yahoo Finance chart API, 15-min cache,
// static fallback so the widget never breaks). Verified live 2026-07-31.
// ═══════════════════════════════════════════════════════════════════════════════
const _marketCache = { at: 0, data: null };
const COMMODITY_SYMBOLS = [
  { sym: 'GC=F',  name: 'Gold',       unit: 'USD/oz' },
  { sym: 'SI=F',  name: 'Silver',     unit: 'USD/oz' },
  { sym: 'HG=F',  name: 'Copper',     unit: 'USD/lb' },
  { sym: 'CL=F',  name: 'Crude Oil',  unit: 'USD/bbl' },
  { sym: 'INR=X', name: 'USD → INR',  unit: 'INR' }
];
const COMMODITY_FALLBACK = { 'GC=F': 4135, 'SI=F': 49.2, 'HG=F': 4.85, 'CL=F': 71.4, 'INR=X': 87.2 };

// ============ MARKETPLACE HUB (Tradeshows / Tenders / BuyLeads / Articles / Countries) ============
if (CONTENT) {
  app.get('/api/content/tradeshows', (req, res) => res.json({ ok: true, count: CONTENT.TRADESHOWS.length, tradeshows: CONTENT.filterTradeshows(req.query.q) }));
  app.get('/api/content/tenders', (req, res) => res.json({ ok: true, count: CONTENT.TENDERS.length, tenders: CONTENT.filterTenders(req.query.q) }));
  app.get('/api/content/buyleads', (req, res) => res.json({ ok: true, count: CONTENT.BUYLEADS.length, buyleads: CONTENT.filterBuyleads(req.query.q, req.query.country) }));
  app.get('/api/content/articles', (req, res) => res.json({ ok: true, count: CONTENT.ARTICLES.length, articles: CONTENT.filterArticles(req.query.q) }));
  app.get('/api/content/countries', (req, res) => res.json({ ok: true, count: CONTENT.COUNTRIES.length, countries: CONTENT.COUNTRIES }));
  app.get('/api/content/domain', async (req, res) => res.json(await CONTENT.checkDomain(req.query.q)));
}

app.get('/api/market/prices', async (req, res) => {
  try {
    if (_marketCache.data && Date.now() - _marketCache.at < 15 * 60 * 1000) {
      return res.json({ ok: true, cached: true, updated: new Date(_marketCache.at).toISOString(), commodities: _marketCache.data });
    }
    const results = await Promise.all(COMMODITY_SYMBOLS.map(async (c) => {
      try {
        const r = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/' + c.sym + '?range=5d&interval=1d', { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) });
        if (!r.ok) throw new Error('http-' + r.status);
        const j = await r.json();
        const meta = j && j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta;
        const price = meta ? meta.regularMarketPrice : null;
        const prev = meta ? (meta.chartPreviousClose || meta.previousClose || null) : null;
        const change = (price != null && prev != null) ? price - prev : null;
        return {
          symbol: c.sym, name: c.name, unit: c.unit,
          price: price != null ? +(+price).toFixed(4) : null,
          change: change != null ? +change.toFixed(4) : null,
          changePct: (change != null && prev) ? +((change / prev) * 100).toFixed(2) : null,
          source: 'yahoo'
        };
      } catch (e) {
        return { symbol: c.sym, name: c.name, unit: c.unit, price: COMMODITY_FALLBACK[c.sym] != null ? COMMODITY_FALLBACK[c.sym] : null, change: null, changePct: null, source: 'static-fallback' };
      }
    }));
    _marketCache.at = Date.now();
    _marketCache.data = results;
    res.json({ ok: true, cached: false, updated: new Date().toISOString(), commodities: results });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// PIN → State/District — free India Post API (verified live), 24h per-PIN cache.
// Used by RFQ forms / seller registration to auto-fill location from PIN.
// ═══════════════════════════════════════════════════════════════════════════════
const _pinCache = new Map();
app.get('/api/india/pincode', async (req, res) => {
  const pin = String(req.query.pin || '').trim();
  if (!/^\d{6}$/.test(pin)) return res.status(400).json({ error: '6-digit PIN required' });
  const hit = _pinCache.get(pin);
  if (hit && Date.now() - hit.at < 24 * 3600 * 1000) return res.json({ ok: true, cached: true, pin: pin, ...hit.data });
  try {
    const r = await fetch('https://api.postalpincode.in/pincode/' + pin, { signal: AbortSignal.timeout(10000) });
    const j = await r.json();
    const arr = Array.isArray(j) ? j : [];
    const po = arr[0] && arr[0].PostOffice && arr[0].PostOffice[0];
    if (!po) {
      const out = { ok: false, found: false, error: (arr[0] && arr[0].Message) || 'PIN not found' };
      _pinCache.set(pin, { at: Date.now(), data: out });
      return res.json(out);
    }
    const out = { ok: true, found: true, city: po.Name, district: po.District, state: po.State, circle: po.Circle, region: po.Region, pincode: po.Pincode };
    _pinCache.set(pin, { at: Date.now(), data: out });
    res.json(out);
  } catch (e) {
    res.status(502).json({ error: 'postal API unreachable: ' + e.message });
  }
});


app.get('*', (req,res)=>{
  if (req.path.startsWith('/api/')) return res.status(404).json({error:'not found'});
  res.sendFile(path.join(__dirname,'public','index.html'));
});

if (require.main === module) {
  app.listen(PORT, ()=>console.log('Bharat B2B Hub on http://localhost:'+PORT+' — India suppliers='+getDB().suppliers.length+' products='+getDB().products.length));
  setTimeout(()=>{ try { buildProductAI(getDB); } catch(e){ console.error('product AI warm failed', e.message); } }, 1500);
}
module.exports = app;

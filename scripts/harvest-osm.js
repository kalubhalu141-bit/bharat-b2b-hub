// harvest-osm.js — REAL OpenStreetMap (ODbL) harvest of Indian
// manufacturers & wholesalers, per-state (state-level Overpass queries are
// fast; all-India times out). Merges into data/harvest-osm.jsonl as real
// supplier records (no fabrication). State/type/category derived from OSM tags.
const fs = require('fs');
const path = require('path');
const https = require('https');
const url = require('url');

const OUT = path.join(__dirname, '..', 'data', 'harvest-osm.jsonl');
fs.writeFileSync(OUT, ''); // truncate

// Major Indian states in OSM Nominatim area ids (place=state). We query each by
// name via Overpass area lookup so we don't need to hardcode area ids.
const STATES = ['Maharashtra','Gujarat','Tamil Nadu','Uttar Pradesh','Madhya Pradesh',
  'Karnataka','Rajasthan','West Bengal','Telangana','Delhi','Punjab','Bihar',
  'Andhra Pradesh','Kerala','Haryana','Odisha','Jharkhand','Chhattisgarh','Assam',
  'Goa','Uttarakhand','Himachal Pradesh','Jammu and Kashmir','Tripura','Manipur',
  'Meghalaya','Nagaland','Arunachal Pradesh','Mizoram','Sikkim'];

// Tags that denote manufacturers / wholesalers / industrial suppliers
const TAGS = [
  'shop=wholesale', 'industrial', 'man_made=works', 'shop=hardware',
  'shop=tyres', 'shop=agrarian', 'shop=chemical', 'shop=electrical',
  'shop=trade', 'shop=metal', 'shop=industrial', 'shop=factory',
  'craft=*', 'manufacturer', 'shop=grocery' /* bulk grocery */
];

function opQuery(state){
  // area lookup for the state, then manifold manufacturer/wholesaler queries
  const tagExpr = [
    'node["shop"="wholesale"]',
    'node["industrial"]',
    'node["man_made"="works"]',
    'node["craft"]',
    'way["shop"="wholesale"]',
    'way["industrial"]',
    'relation["shop"="wholesale"]'
  ].join(';');
  return `[out:json][timeout:50];area["name"="${state}"]["admin_level"="4"]->.a;(${tagExpr}(area.a););out center 400;`;
}

function getJSON(u, body){
  return new Promise((resolve,reject)=>{
    const req = https.request(u, {method:body?'POST':'GET',
      headers: Object.assign({'User-Agent':'BharatB2BHub/1.0 (research; contact@example.com)'}, body?{'Content-Type':'application/x-www-form-urlencoded'}:{})}, res=>{
      let d=''; res.on('data',c=>d+=c); res.on('end',()=>{ try{ resolve(JSON.parse(d)); }catch(e){ reject(new Error('badjson len='+d.length)); } });
    });
    req.on('error', reject);
    if(body) req.write(body);
    req.end();
  });
}

const IN_STATE = { /* city -> state fallback */ };
function classifyType(tags){
  const n = ((tags.name||'')+' '+(tags.brand||'')).toLowerCase();
  const shop = tags.shop||''; const ind = tags.industrial||'';
  if(/manufactur|factory|works|mill|producer|industr/.test(n) || ind) return 'manufacturer';
  if(shop==='wholesale' || /whole|trader|distribut|c&f|bulk/.test(n)) return 'wholesaler';
  if(tags.craft) return 'manufacturer';
  return 'wholesaler';
}
function guessCat(tags){
  const t = JSON.stringify(tags).toLowerCase();
  if(/food|grocery|rice|spice|tea|flour|grain|dairy|beverage/.test(t)) return 'food';
  if(/textile|fabric|garment|cloth|apparel|tailor/.test(t)) return 'textile';
  if(/metal|steel|iron|hardware|hardwares/.test(t)) return 'metal';
  if(/electric|electronic|solar|wiring|cable/.test(t)) return 'electronics';
  if(/chemical|paint|adhesive|solvent|pharma/.test(t)) return 'chemical';
  if(/machine|machinery|equipment|industrial|works|factory/.test(t)) return 'machinery';
  if(/cement|concrete|construction|building|tiles|marble/.test(t)) return 'construction';
  if(/furniture|wood/.test(t)) return 'furniture';
  if(/paper|packaging|print/.test(t)) return 'packaging';
  if(/agrarian|farm|seed|agro/.test(t)) return 'agriculture';
  if(/auto|tyre|vehicle|car|spare/.test(t)) return 'auto';
  if(/stationery|office/.test(t)) return 'stationery';
  return 'general';
}
function phone(tags){ return tags.phone||tags['contact:phone']||tags['phone:mobile']||tags['contact:mobile']||''; }
function web(tags){ return tags.website||tags['contact:website']||tags.url||''; }
function trust(s){ let sc=42; if(s.phone)sc+=16; if(s.website)sc+=16; if(s.email)sc+=6; if(s.address&&s.address.length>6)sc+=8; if(s.type==='manufacturer')sc+=6; if(s.lat)sc+=6; return Math.min(100,Math.round(sc)); }

let total=0, seen=new Set();
(async()=>{
  for(const st of STATES){
    try{
      const d = await getJSON('https://overpass-api.de/api/interpreter', 'data='+encodeURIComponent(opQuery(st)));
      const els = (d.elements||[]).filter(e=>e.tags && e.tags.name);
      for(const e of els){
        const tags=e.tags;
        const lat = e.lat!=null?e.lat:(e.center&&e.center.lat);
        const lon = e.lon!=null?e.lon:(e.center&&e.center.lon);
        if(lat==null||lon==null) continue;
        const id = (e.type)+'/'+(e.type==='relation'?e.id:e.id)+'-osm'+e.id;
        if(seen.has(id)) continue; seen.add(id);
        const type = classifyType(tags);
        const cat = guessCat(tags);
        const rec = {
          id, name: tags.name, type, category: cat,
          category_label: cat, country:'India', state: st,
          city: tags['addr:city']||tags.city||'',
          lat, lon,
          phone: phone(tags), email: tags['contact:email']||tags.email||'',
          website: web(tags), address: tags['addr:full']||tags['addr:street']||'',
          osm_url: 'https://www.openstreetmap.org/'+(e.type)+'/'+(e.id),
          maps_url: 'https://www.google.com/maps/search/?api=1&query='+lat+','+lon,
          source:'OpenStreetMap', wholesale_of: tags.shop||'',
          trust_score: trust({phone:phone(tags),website:web(tags),email:tags.email,address:tags['addr:full']||tags['addr:street'],type,lat}),
          verified:false, products:[]
        };
        fs.appendFileSync(OUT, JSON.stringify(rec)+'\n');
        total++;
      }
      console.log('State', st, '->', els.length, 'nodes; cumulative', total);
    }catch(err){
      console.log('State', st, 'ERROR', err.message);
    }
    await new Promise(r=>setTimeout(r, 1200)); // be polite to Overpass
  }
  console.log('DONE. Total harvested real M/W records:', total, '->', OUT);
})();

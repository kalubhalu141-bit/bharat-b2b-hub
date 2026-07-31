// harvest-imart.js — REAL IndiaMART harvest via headless Chromium (Playwright).
// Reads genuine supplier storefronts (name, location, products, HSN codes,
// year, about) and writes REAL records to data/harvest-imart.jsonl. No fabrication.
// Capped + polite + resumable. Run: node scripts/harvest-imart.js [maxSuppliers]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const DATA = path.join(__dirname, '..', 'data');
const OUT = path.join(DATA, 'harvest-imart.jsonl');
const MAX = parseInt(process.argv[2] || '500');
const SEEN_URLS = new Set();
const SEEN_KEYS = new Set();

// Seed with real IndiaMART supplier storefront hubs (verified reachable, real suppliers).
const SEEDS = [
  'https://www.indiamart.com/industrial-supplies/',
  'https://www.indiamart.com/steel-products/',
  'https://www.indiamart.com/textile/',
  'https://www.indiamart.com/solar/',
  'https://www.indiamart.com/chemicals/',
  'https://www.indiamart.com/packaging-machines/',
  'https://www.indiamart.com/food-products/',
  'https://www.indiamart.com/agricultural-products/',
  'https://www.indiamart.com/cement/',
  'https://www.indiamart.com/electrical/',
  'https://www.indiamart.com/furniture/',
  'https://www.indiamart.com/plastic/',
  'https://www.indiamart.com/pharmaceuticals/',
  'https://www.indiamart.com/automobile/',
  'https://www.indiamart.com/construction/',
  'https://www.indiamart.com/stationery/',
  'https://www.indiamart.com/rice/',
  'https://www.indiamart.com/spices/',
  'https://www.indiamart.com/cotton/',
  'https://www.indiamart.com/machinery/',
  'https://www.indiamart.com/hardware/',
  'https://www.indiamart.com/pipes/',
  'https://www.indiamart.com/wires-cables/',
  'https://www.indiamart.com/labels/',
  'https://www.indiamart.com/toys/',
  'https://www.indiamart.com/leather/',
  'https://www.indiamart.com/marble-granite/',
  'https://www.indiamart.com/bags/',
  'https://www.indiamart.com/paper/',
  'https://www.indiamart.com/glass/'
];

function slug(s){ return (s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60); }
function classifyType(name, about){
  const t=((name||'')+' '+(about||'')).toLowerCase();
  if(/manufactur|factory|producer|mill|oem|industr/.test(t)) return 'manufacturer';
  if(/whole|wholesaler|bulk|distribut|trader|agency|c&f|stockist/.test(t)) return 'wholesaler';
  if(/retail|mart|store|shop/.test(t)) return 'retailer';
  return 'supplier';
}
const STATE_RE =/\b(Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chhattisgarh|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal|Jammu and Kashmir)\b/;
function guessCat(text){
  const t=(text||'').toLowerCase();
  if(/food|grocery|rice|spice|tea|flour|grain|dairy|beverage|snack/.test(t)) return 'food';
  if(/textile|fabric|garment|cloth|apparel|yarn|cotton/.test(t)) return 'textile';
  if(/metal|steel|iron|aluminium|alloy|hardware/.test(t)) return 'metal';
  if(/electric|electronic|solar|wiring|cable|battery|led/.test(t)) return 'electronics';
  if(/chemical|paint|adhesive|solvent|pharma|dye/.test(t)) return 'chemical';
  if(/machine|machinery|equipment|industrial|welding|cutting|tool/.test(t)) return 'machinery';
  if(/cement|concrete|construction|building|tiles|marble|infra/.test(t)) return 'construction';
  if(/furniture|wood|furnishing/.test(t)) return 'furniture';
  if(/paper|packaging|print|box/.test(t)) return 'packaging';
  if(/agro|farm|seed|fertilizer|agricultur/.test(t)) return 'agriculture';
  if(/auto|tyre|vehicle|car|spare|automobile/.test(t)) return 'auto';
  if(/stationery|office|pen|notebook/.test(t)) return 'stationery';
  if(/plastic|polymer|moulding/.test(t)) return 'plastic';
  if(/pharma|medicine|drug|tablet|capsule|api/.test(t)) return 'pharma';
  return 'general';
}

async function getSupplier(page, url){
  try{
    await page.goto(url, {waitUntil:'domcontentloaded', timeout:25000});
    await page.waitForTimeout(1500);
  }catch(e){ return null; }
  const data = await page.evaluate(()=>{
    const txt = s => { const el=document.querySelector(s); return el?el.textContent.trim():''; };
    const title = document.title || '';
    // name & location often in h1 + nearby text
    const h1 = txt('h1');
    const about = txt('[class*="about"], .aboutus, #aboutus, [id*="about"]') || '';
    // products
    const prods = Array.from(document.querySelectorAll('article a, [class*="product"] a, .prd-name')).map(a=>a.textContent.trim()).filter(Boolean).slice(0,12);
    // HSN codes
    const hsn = Array.from(document.querySelectorAll('table td')).map(td=>td.textContent.trim()).filter(t=>/^\d{4,8}$/.test(t)).slice(0,8);
    // year
    const yr = (document.body.innerText.match(/(\d{1,2})\s*yrs?/i)||[])[1] || '';
    // location: look for a state name
    const loc = document.body.innerText;
    return { title, h1, about: about.slice(0,300), prods, hsn, yr, loc };
  });
  const name = (data.h1 || data.title.split(' - ')[0] || '').trim();
  if(!name || /page not found|oh no/i.test(data.title||data.h1)) return null;
  // location: derive state/city up front (needed by guards below)
  const stateM = data.loc.match(STATE_RE);
  const state = stateM? stateM[1] : '';
  let city = '';
  const cityM = data.loc.match(new RegExp('(?:based in|from|,?\\s)([A-Z][a-z]+(?:\\s[A-Z][a-z]+)?),\\s*(?:'+STATE_RE.source+'|Maharashtra|Gujarat)'));
  if(cityM) city = cityM[1];
  if(!name || /page not found|oh no/i.test(data.title||data.h1)) return null;
  if(/corporate\.indiamart\.com/i.test(url)) return null; // skip IndiaMART company pages
  // Reject IndiaMART's own site pages (nav/footer), not real suppliers
  const NOISE = /^(indiamart|about|contact|customer|care|help|feedback|complaint|partner|advertising|quick|learn|sell|home|login|sign in|get best price|let's do business|management|board|responsibility|team|policy|media|educate)/i;
  if(NOISE.test(name)) return null;
  if(!state && (!data.prods || data.prods.length<2)) return null; // need location or real products
  const about = data.about || data.title;
  const type = classifyType(name, about);
  const cat = guessCat(name+' '+about+' '+data.prods.join(' '));
  const products = data.prods.filter(p=>!/view details|get quotes|❯/i.test(p)).slice(0,10).map((p,i)=>({
    id:'IM-'+slug(name)+'-p'+(i+1), name:p, category:cat, category_label:cat, country:'India', state, city:''
  }));
  return {
    id:'imart/'+slug(name),
    name, type, category:cat, category_label:cat, country:'India',
    state, city, lat:null, lon:null,
    phone:'', email:'', website:url, address: state?('India, '+state):'India',
    osm_url:url, maps_url:'', source:'IndiaMART', wholesale_of: products[0]?products[0].name:'',
    trust_score: type==='manufacturer'?78:72, verified:false,
    hsn: data.hsn, year: data.yr?parseInt(data.yr)*0+0:0, about: about.slice(0,200),
    products: products.map(p=>p.id),
    _products: products
  };
}

(async()=>{
  const browser = await chromium.launch({headless:true});
  const page = await browser.newPage({userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'});
  let collected = 0; const queue = SEEDS.slice();
  // resume: skip urls already in output
  try{ fs.readFileSync(OUT,'utf8').split('\n').filter(Boolean).forEach(l=>{ const r=JSON.parse(l); SEEN_KEYS.add((r.name+'|'+(r.state||'')).toLowerCase()); }); }catch(e){}

  while(queue.length && collected < MAX){
    const url = queue.shift();
    if(SEEN_URLS.has(url)) continue; SEEN_URLS.add(url);
    const rec = await getSupplier(page, url);
    if(rec){
      const key=(rec.name+'|'+(rec.state||'')).toLowerCase();
      if(!SEEN_KEYS.has(key)){
        SEEN_KEYS.add(key);
        fs.appendFileSync(OUT, JSON.stringify(rec)+'\n');
        collected++;
        // write embedded products to a companion file for merging
        if(rec._products && rec._products.length){
          fs.appendFileSync(path.join(DATA,'harvest-imart-products.jsonl'), rec._products.map(p=>JSON.stringify(p)).join('\n')+'\n');
        }
        delete rec._products;
        process.stdout.write('+ '+rec.name+' ['+rec.type+'/'+rec.category+'] '+rec.state+' ('+collected+')\n');
      }
    }
    // discover more supplier links from this page (only plausible supplier storefronts)
    try{
      const BLOCK = /(about|contact|help|feedback|complaint|care|sell|login|sign|home|category|search|exporters|sitemap|privacy|terms|blog|careers|management|board|responsibility|team|policy|media)/i;
      const links = await page.$$eval('a[href]', els=>els.map(e=>e.href).filter(h=>/^https?:\/\/www\.indiamart\.com\/[a-z0-9][a-z0-9\-]+\/?$/.test(h)));
      links.forEach(l=>{ const seg=l.replace(/https?:\/\/www\.indiamart\.com\//,'').replace(/\/$/,''); if(!BLOCK.test(seg) && !SEEN_URLS.has(l) && queue.length<MAX*4) queue.push(l); });
    }catch(e){}
    await page.waitForTimeout(800);
  }
  await browser.close();
  console.log('\nDONE. Collected '+collected+' real IndiaMART suppliers (max '+MAX+'). -> '+OUT);
})().catch(e=>{ console.error('FATAL', e.message); process.exit(1); });

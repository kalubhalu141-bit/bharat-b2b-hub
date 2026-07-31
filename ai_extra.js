// ai_extra.js — extensions to the FREE on-device B2B AI engine.
// Adds: import/export detection, B2B service/solution detection, a natural-language
// transaction parser (HS-code-free), and lead-match scoring. No API keys.
const { buildAI } = require('./ai');
const AIf = require('./ai_features');

function tokenize(s){ return String(s||'').toLowerCase().replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(t=>t.length>1); }

// ---- import / export signal detection (deterministic, real-data driven) ----
const IMPORT_W = ['import','importer','importers','importing','imports','customs','custom','cif','fob','port','seaport','bonded','re-export','reexport'];
const EXPORT_W = ['export','exporter','exporters','exporting','exports','export house','export promotion','epc','apeda','fieo','gst refund','meis','advance authorization','factory stuffing'];
const TRADE_W = ['trading','merchant','international','global','overseas','worldwide','world wide','cross-border','crossborder'];

function tradeFlags(s){
  const hay = tokenize([s.name, s.wholesale_of, s.category_label, s.address, s.type].filter(Boolean).join(' '));
  const importing = IMPORT_W.some(w => hay.includes(w));
  const exporting = EXPORT_W.some(w => hay.includes(w));
  const trading = TRADE_W.some(w => hay.includes(w)) || /trader|trading/.test((s.type||'')+' '+(s.name||''));
  return { importing, exporting, trading, trade: importing || exporting || trading };
}

// ---- B2B service / solution detection (the "services" marketplace) ----
const SERVICE_WORDS = {
  'Logistics & Freight': ['logistics','freight','shipping','courier','cargo','transport','warehouse','warehousing','3pl','forwarding','clearing','customs clearance','fleet'],
  'Packaging & Labeling': ['packaging','labeling','labelling','coding','printing','carton','corrugated','shrink','barcode'],
  'Testing & Certification': ['certification','iso','testing','lab','laboratory','inspection','audit','calibration','rohs','ce mark'],
  'B2B SaaS & IT': ['software','saas','erp','crm','web development','app development','cloud','it services','digital','ecommerce','data'],
  'Marketing & Lead Gen': ['marketing','advertising','seo','lead generation','branding','agency','promotion','outreach','telecalling'],
  'Consulting & Trade': ['consult','consulting','advisory','trade finance','export consult','import consult','business setup','compliance','legal'],
  'Manpower & Outsourcing': ['manpower','outsourcing','staffing','recruitment','payrol','bpo','kpo','virtual assistant'],
  'Repair & Maintenance': ['repair','maintenance','amc','servicing','spare parts','retrofitting','installation'],
  'Custom Manufacturing': ['oem','odm','custom manufacturing','job work','fabrication','contract manufacturing','private label'],
  'Financial & Insurance': ['insurance','finance','loan','credit','factoring','working capital','export credit']
};
function detectServices(s){
  const hay = tokenize([s.name, s.wholesale_of, s.category_label, s.address, s.type].filter(Boolean).join(' '));
  const found = [];
  for (const [svc, words] of Object.entries(SERVICE_WORDS)){
    if (words.some(w => hay.includes(w))) found.push(svc);
  }
  return found;
}

// ---- natural-language B2B transaction / RFQ parser ----
const CAT_WORDS = {
  food: ['rice','wheat','flour','grain','spice','masala','oil','pulse','sugar','tea','coffee','food','beverage','fruit','vegetable','milk','dairy','snack','basmati'],
  textile: ['cloth','fabric','textile','garment','yarn','cotton','silk','apparel','dress','shirt','uniform','denim','wool'],
  chemical: ['chemical','acid','solvent','fertilizer','paint','dye','resin','pharma','medicine','soap','detergent','polymer'],
  electronics: ['electronic','mobile','phone','circuit','battery','solar','panel','led','cable','wire','computer','laptop','charger','sensor','semiconductor'],
  machinery: ['machine','machinery','equipment','tool','engine','motor','pump','industrial','cnc','generator','compressor','mil'],
  construction: ['cement','concrete','steel','tmt','brick','tile','sand','builder','construction','rod','pipe','hardware','glass'],
  agriculture: ['seed','farm','agro','tractor','fertilizer','crop','irrigation','organic','harvest','pesticide'],
  auto: ['auto','car','vehicle','tyre','tire','battery','spare','parts','automobile','motorcycle','engine'],
  packaging: ['packaging','box','carton','crate','bag','label','wrap','pallet','bottle','pack'],
  metal: ['metal','steel','iron','aluminium','aluminum','copper','brass','aloy','sheet','rod','scrap'],
  furniture: ['furniture','chair','table','sofa','wood','furnishing','matress','cabinet'],
  stationery: ['stationery','paper','pen','notebook','office','book','print'],
  plastic: ['plastic','polymer','pp','hdpe','ldpe','pvc','injection moulding','moulding'],
  pharma: ['pharma','medicine','drug','tablet','capsule','api','generic','medical'],
  building: ['building','real estate','tiles','sanitary','pipes','fittings','hardware'],
  services: ['service','consult','logistics','freight','software','marketing','repair','maintenance','outsourcing','certification']
};
const TYPE_WORDS = {
  manufacturer: ['manufacturer','factory','produce','production','make','oem','plant','job work'],
  wholesaler: ['wholesale','bulk','stockist','dealer','distributor','supplier'],
  distributor: ['distributor','channel','reseler','agent'],
  retailer: ['retail','shop','store','mart'],
  exporter: ['exporter','export house','export'],
  importer: ['importer','import'],
  services: ['service provider','consultant','agency','contractor']
};
const COUNTRIES = ['india','china','germany','usa','united states','uk','uae','dubai','vietnam','bangladesh','turkey','italy','brazil','japan','thailand','indonesia','mexico','spain','france','canada','egypt','nigeria','poland','netherlands','korea','malaysia','sri lanka','nepal','south africa','australia'];
const INCOTERMS = ['fob','cif','cfr','exw','exworks','dap','ddp','fca','cpt'];

function parseTransaction(text){
  const t = tokenize(text);
  const cat = {}; Object.keys(CAT_WORDS).forEach(c=>cat[c]=0);
  const typ = {}; Object.keys(TYPE_WORDS).forEach(ty=>typ[ty]=0);
  t.forEach(w=>{
    for(const c in CAT_WORDS) if(CAT_WORDS[c].includes(w)) cat[c]++;
    for(const ty in TYPE_WORDS) if(TYPE_WORDS[ty].includes(w)) typ[ty]++;
  });
  const qty = (text.match(/\b(\d[\d,]*)\s*(kg|kgs|ton|tons|tonne|tonnes|mt|g|gm|gram|l|ltr|litre|litres|ml|pcs|pieces|piece|box|boxes|bag|bags|sets?|dozen|packs?|units?|feet|sq\s?ft|sqft|acre|meter|metre|tonnes?)\b/i)||[]);
  const price = (text.match(/\b(rs|inr|usd|\$|eur|euro|₹)\s?(\d[\d,]*)\b/i)||[]);
  const country = COUNTRIES.find(c=>text.toLowerCase().includes(c))||'';
  const incoterm = INCOTERMS.find(i=>text.toLowerCase().includes(i))||'';
  const mode = /import/i.test(text)?'import':/export/i.test(text)?'export':/buy|purchase|need|require|want/i.test(text)?'buy':'sell';
  const bestCat = Object.entries(cat).sort((a,b)=>b[1]-a[1])[0];
  const bestType = Object.entries(typ).sort((a,b)=>b[1]-a[1])[0];
  return {
    category: bestCat && bestCat[1]>0 ? bestCat[0] : 'general',
    category_confidence: bestCat?bestCat[1]:0,
    type: bestType && bestType[1]>0 ? bestType[0] : '',
    qty: qty.length ? (qty[1]+' '+qty[2]).toUpperCase() : '',
    price: price.length ? (price[1]+' '+price[2]).toUpperCase() : '',
    country: country,
    incoterm: incoterm,
    mode: mode,
    tokens: t.slice(0,15)
  };
}

// ---- lead-match: score suppliers against a parsed requirement (AI match) ----
function leadMatch(getDB, req, limit){
  const ai = buildAI(getDB);
  let list = getDB().suppliers.slice();
  if (req.category && req.category!=='general') list = list.filter(s=>s.category===req.category);
  if (req.country) list = list.filter(s=>(s.country||'').toLowerCase()===req.country.toLowerCase());
  if (req.type) list = list.filter(s=>s.type===req.type);
  const scored = list.map(s=>({ ...s, ai_score: ai.matchScore(s, req) }))
    .sort((a,b)=>b.ai_score-a.ai_score)
    .slice(0, Math.min(40, limit||10));
  return scored;
}

module.exports = { tradeFlags, detectServices, parseTransaction, leadMatch, tokenize };

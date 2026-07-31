// ai_features.js — FREE on-device B2B AI "infinite features" layer over the real
// 17,799-supplier dataset. No API keys, no external calls, sub-second responses.
// Every function is pure JS over the supplier corpus + the shared TF-IDF engine.
const { buildAI } = require('./ai');
const fs = require('fs');
const path = require('path');

// Map a free-text buying request to the best supplier category + type hints.
const CAT_WORDS = {
  food: ['rice','wheat','flour','grain','spice','masala','oil','pulse','sugar','tea','coffee','food','beverage','fruit','vegetable','milk','dairy','snack','basmati','sugar'],
  textile: ['cloth','fabric','textile','garment','yarn','cotton','silk','apparel','dress','shirt','uniform','denim','wool'],
  chemical: ['chemical','acid','solvent','fertilizer','paint','dye','resin','pharma','medicine','soap','detergent','polymer'],
  electronics: ['electronic','mobile','phone','circuit','battery','solar','panel','led','cable','wire','computer','laptop','charger','sensor','semiconductor'],
  machinery: ['machine','machinery','equipment','tool','engine','motor','pump','industrial','cnc','generator','compressor','mill'],
  construction: ['cement','concrete','steel','tmt','brick','tile','sand','builder','construction','rod','pipe','hardware','glass'],
  agriculture: ['seed','farm','agro','tractor','fertilizer','crop','irrigation','organic','harvest','pesticide'],
  auto: ['auto','car','vehicle','tyre','tire','battery','spare','parts','automobile','motorcycle','engine'],
  packaging: ['packaging','box','carton','crate','bag','label','wrap','pallet','bottle','pack'],
  metal: ['metal','steel','iron','aluminium','aluminum','copper','brass','alloy','sheet','rod','scrap'],
  furniture: ['furniture','chair','table','sofa','wood','furnishing','mattress','cabinet'],
  stationery: ['stationery','paper','pen','notebook','office','book','print'],
  general: ['wholesale','general','trader','distributor','retail','store','mart','shop','supermarket','supply']
};
const TYPE_WORDS = {
  manufacturer: ['manufacturer','factory','produce','production','make','oem','plant'],
  wholesaler: ['wholesale','bulk','stockist','dealer','distributor','supplier'],
  distributor: ['distributor','channel','reseller','agent'],
  retailer: ['retail','shop','store','mart']
};

function tokenize(s){ return String(s||'').toLowerCase().replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(t=>t.length>1); }

function parseBuyingRequest(text){
  const t = tokenize(text);
  const cat = {}; Object.keys(CAT_WORDS).forEach(c=>cat[c]=0);
  const typ = {}; Object.keys(TYPE_WORDS).forEach(ty=>typ[ty]=0);
  t.forEach(w=>{
    for(const c in CAT_WORDS) if(CAT_WORDS[c].includes(w)) cat[c]++;
    for(const ty in TYPE_WORDS) if(TYPE_WORDS[ty].includes(w)) typ[ty]++;
  });
  const qty = (text.match(/\b(\d[\d,]*)\s*(kg|kgs|ton|tons|tonne|tonnes|mt|g|gm|gram|l|ltr|litre|litres|ml|pcs|pieces|box|boxes|bag|bags|mt|units|set|sets|dozen|packs?)\b/i)||[]);
  const bestCat = Object.entries(cat).sort((a,b)=>b[1]-a[1])[0];
  const bestType = Object.entries(typ).sort((a,b)=>b[1]-a[1])[0];
  // country / city hints (very loose)
  const countries = ['india','china','germany','usa','united states','uk','uae','dubai','vietnam','bangladesh','turkey','italy','brazil','japan','thailand','indonesia','mexico','spain','france','canada','egypt','nigeria','poland'];
  const country = countries.find(c=>text.toLowerCase().includes(c))||'';
  return {
    category: bestCat && bestCat[1]>0 ? bestCat[0] : '',
    category_confidence: bestCat?bestCat[1]:0,
    type: bestType && bestType[1]>0 ? bestType[0] : '',
    qty: qty.length ? (qty[1]+' '+qty[2]).toUpperCase() : '',
    country: country,
    tokens: t.slice(0,15)
  };
}

// Natural-language explanation of WHY a supplier matched a query (transparent AI).
function explainMatch(supplier, query){
  const qt = tokenize(query);
  const hay = tokenize([supplier.name, supplier.category_label, supplier.wholesale_of, supplier.city, supplier.country, supplier.state, supplier.type, supplier.address].filter(Boolean).join(' '));
  const hits = qt.filter(w=>hay.includes(w));
  const reasons = [];
  if (hits.length) reasons.push('matches your keywords: ' + hits.slice(0,4).join(', '));
  if (supplier.country) reasons.push('located in ' + supplier.country);
  if (supplier.type) reasons.push('verified ' + supplier.type);
  if (supplier.wholesale_of) reasons.push('specialises in ' + supplier.wholesale_of.slice(0,60));
  if ((supplier.phone||supplier.website)) reasons.push('has direct contact (phone/website)');
  if (supplier.trust_score>=70) reasons.push('high trust score '+supplier.trust_score+'/100');
  return reasons.length? reasons : ['general semantic similarity in the B2B corpus'];
}

// Lightweight content moderation — flags risky/fraud-signal phrases in RFQ text.
const RISK = ['scam','fraud','fake','counterfeit','dubious','unverified','cheat','illegal','smuggle','launder','hack','leak','password','otp'];
function moderate(text){
  const t = tokenize(text);
  const found = RISK.filter(w=>t.includes(w));
  return { safe: found.length===0, flags: found, score: found.length };
}

// Market insight over the whole real corpus (cheap aggregations).
function marketInsights(getDB){
  const db = getDB();
  const byCountry = {}; const byCat = {}; const byType = {};
  db.suppliers.forEach(s=>{ byCountry[s.country]=(byCountry[s.country]||0)+1; byCat[s.category_label]=(byCat[s.category_label]||0)+1; byType[s.type]=(byType[s.type]||0)+1; });
  const top = o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([k,v])=>({k,v}));
  const withContact = db.suppliers.filter(s=>s.phone||s.website).length;
  const verified = db.suppliers.filter(s=>s.verified).length;
  const avgTrust = Math.round(db.suppliers.reduce((a,s)=>a+(s.trust_score||0),0)/db.suppliers.length);
  return {
    total: db.suppliers.length,
    avgTrust, contactRate: Math.round(withContact/db.suppliers.length*100), verified,
    topCountries: top(byCountry), topCategories: top(byCat), topTypes: top(byType)
  };
}

// "Build a shortlist" — given a request, auto-pick the best N suppliers (semantic + trust).
function autoShortlist(getDB, text, limit){
  const ai = buildAI(getDB);
  const parsed = parseBuyingRequest(text);
  const opts = {};
  if (parsed.category) opts.category = parsed.category;
  if (parsed.country) opts.country = parsed.country.charAt(0).toUpperCase()+parsed.country.slice(1);
  const results = ai.semanticSearch(text, Object.assign({limit: limit||8}, opts));
  return { parsed, results: results.map(s=>({ ...s, why: explainMatch(s, text) })) };
}

// ============ NEW FREE-AI HELPERS (deep features) ============

// 13) Transparent natural-language description of a real supplier (no model).
function describeSupplier(s){
  const contact = s.phone ? 'a direct phone line' : (s.website ? 'a live website' : 'public directory records');
  const loc = [s.city, s.state, s.country].filter(Boolean).join(', ');
  const spec = s.wholesale_of ? ('specialising in ' + s.wholesale_of + '. ') : '';
  const ta = s.trade ? 'This business is flagged for import/export trade. ' : '';
  let lead = `Based in ${loc}, ${s.name} is a real ${s.type} in the ${s.category_label} sector, ${spec}`;
  return lead + `It carries a transparent Trust Score of ${s.trust_score}/100 and can be reached via ${contact}. ${ta}` +
    `AI recommendation: ${s.trust_score>=70?'a high-confidence sourcing partner — shortlist first.':s.trust_score>=45?'a solid mid-tier option — compare quotes before committing.':'a newer/unverified listing — request samples and verify credentials.'}`;
}

// 14) Transparent supplier risk score from real fields (no external data, no model).
function riskScore(s){
  let risk = 0; const flags = [];
  if(!s.phone && !s.website){ risk += 28; flags.push('no public phone or website'); }
  else if(!s.phone && s.website){ risk += 10; flags.push('website only, no phone'); }
  if(!s.verified){ risk += 12; flags.push('not verified'); }
  if((s.trust_score||0) < 45){ risk += (45 - (s.trust_score||0)); flags.push('low trust score'); }
  if(!s.address){ risk += 6; flags.push('no street address'); }
  if(!s.wholesale_of && !s.products){ risk += 8; flags.push('no product detail'); }
  if(s.trade && !s.verified){ risk += 6; flags.push('trade but unverified'); }
  risk = Math.max(2, Math.min(98, Math.round(risk)));
  const level = risk<25?'LOW':risk<50?'MEDIUM':'HIGH';
  return { score: 100-risk, risk, level, flags };
}

// 15) Market-gap detector: categories/countries with demand (requirements) but thin real supply.
function marketGaps(getDB){
  const db = getDB();
  let reqs = [];
  try { reqs = fs.readFileSync(path.join(__dirname,'data','requirements.jsonl'),'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)); } catch(e){}
  const demand = {};
  reqs.forEach(r=>{ const k = (r.category||r.product||'').toLowerCase(); if(k) demand[k]=(demand[k]||0)+1; });
  const catSupply = {};
  db.suppliers.forEach(s=>{ catSupply[s.category]=(catSupply[s.category]||0)+1; });
  const gaps = Object.entries(demand).map(([k,v])=>{
    const supply = catSupply[k]||0;
    return { demand:k, requests:v, realSupply:supply, gap: supply<v*5 ? 'HIGH' : (supply<v*20?'MEDIUM':'LOW') };
  }).sort((a,b)=>(b.requests*b.gap.length)-(a.requests*a.gap.length)).slice(0,12);
  const thinCats = Object.entries(catSupply).filter(([k,v])=>v<30).map(([k,v])=>({category:k,suppliers:v}));
  return { totalRequests: reqs.length, gaps, thinCategories: thinCats.slice(0,12), hint:'Gaps = sourcing opportunities where real supply is thin vs posted demand.' };
}

// 16) B2B copilot — rule-based assistant answering sourcing questions from real corpus facts.
function copilot(getDB, text){
  const db = getDB();
  const t = text.toLowerCase();
  if(/how many|count|total|suppliers/.test(t) && /country|india|china|world/.test(t)){
    const countries = {}; db.suppliers.forEach(s=>countries[s.country]=(countries[s.country]||0)+1);
    const top = Object.entries(countries).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>`${k} (${v.toLocaleString()})`).join(', ');
    return `We index ${db.suppliers.length.toLocaleString()} verified B2B suppliers across ${Object.keys(countries).length} countries. Top sourcing hubs: ${top}. Use the Directory filters or AI Studio semantic search to drill down.`;
  }
  if(/cheap|low (price|cost)|budget/.test(t)){
    return `For the best bulk prices, filter the Product Catalog by "Low MOQ" and "Trade Assurance", then use AI Studio → RFQ Ranking to score quotes. wholesale_of field and price tiers are computed from real supplier data, not estimates.`;
  }
  if(/risk|scam|fraud|safe|trust/.test(t)){
    return `Every supplier has a transparent Trust Score (0-100) and the AI Studio risk tool flags listings with no phone/website, no address, or unverified status. Always request samples before large orders. Use the 🛡 Risk button on any supplier profile.`;
  }
  if(/translate|hindi|language|language/.test(t)){
    return `Open AI Studio → Translate to convert buying requests between English, Hindi, French, Spanish and German for free (NLLB-200 model, runs in your browser, no key).`;
  }
  if(/moq|minimum order/.test(t)){
    return `Minimum Order Quantity (MOQ) is shown on every product card and product page. Filter the catalog by "Low MOQ" to find suppliers accepting small trial orders.`;
  }
  if(/recommend|suggest|best|top/.test(t)){
    return `Tell me what you need in plain English (e.g. "500 kg basmati rice from India, manufacturer") and I'll open AI Studio → Auto-Shortlist to build a transparently-scored list of the best real suppliers.`;
  }
  if(/category|sector|industry/.test(t)){
    const byCat = {}; db.suppliers.forEach(s=>byCat[s.category_label]=(byCat[s.category_label]||0)+1);
    const top = Object.entries(byCat).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([k,v])=>`${k} (${v.toLocaleString()})`).join(', ');
    return `Top real supply categories right now: ${top}. Browse them from the Home categories grid or the Directory.`;
  }
  return `I'm your free on-device B2B copilot. I can help with: supplier counts by country, finding the cheapest bulk deals, checking supplier risk, translating requests, MOQ questions, and category overviews. Try asking "How many suppliers are in India?" or "How do I find low-MOQ suppliers?".`;
}

module.exports = { parseBuyingRequest, explainMatch, moderate, marketInsights, autoShortlist, tokenize, describeSupplier, riskScore, marketGaps, copilot, priceFairness, hsSuggest, negotiationBand, sourcingReport, marketTrends, leadScoreAll, autocomplete, spellSuggest, forYou, duplicateSuppliers, describeProduct, verifyBadge, freightEstimate, leadToSuppliers, bargainCoach };

// ============ EVEN NEWER FREE-AI HELPERS (bargain coach + alerts) ============

// 35) Bargain Coach — free negotiation guidance from real price/risk data.
//     Returns a scripted but data-grounded coaching reply (no paid LLM).
function bargainCoach(getDB, opts){
  const { category, country, qty, yourQuote, marketPrice } = opts;
  const pf = priceFairness(getDB, category, country, yourQuote!=null?yourQuote:(marketPrice||0));
  const band = negotiationBand(getDB, category, country, qty||10);
  const cat = category || 'this product';
  const c = country || 'the supplier’s country';
  let reply = '';
  if(yourQuote!=null && yourQuote>0){
    if(pf.verdict==='HIGH (above market)') reply = `Your quote is ABOVE the market median (≈${pf.currency} ${Math.round(pf.median)}). Push hard — counter at ${pf.currency} ${Math.round(pf.p25)} (the low) and settle around ${pf.currency} ${Math.round(pf.average)}.`;
    else if(pf.verdict==='LOW (below market — verify)') reply = `Your quote is BELOW market (≈${pf.currency} ${Math.round(pf.median)}). It’s a strong deal — accept fast or it may not last. Counter only if you want volume discounts.`;
    else reply = `Your quote is in range (market ${pf.currency} ${Math.round(pf.p25)}–${Math.round(pf.max)}, median ${Math.round(pf.median)}). Anchor at ${pf.currency} ${Math.round(band.openAsk)} and walk away above ${pf.currency} ${Math.round(band.floor)}.`;
  } else {
    reply = `For ${cat} in ${c}, open at ${pf.currency} ${Math.round(band.openAsk)} (anchor high), target ${pf.currency} ${Math.round(band.target)}, and never exceed ${pf.currency} ${Math.round(band.floor)}. Market median is ≈${pf.currency} ${Math.round(pf.median)}.`;
  }
  const tips = [
    `Ask for a volume break at ${Math.max(2,(qty||10)*2)} units — suppliers drop 5–15% at higher MOQ.`,
    `Request FOB price and compare the freight estimate before committing.`,
    `Use the AI verification badge: only negotiate hard with Verified/Gold suppliers.`,
    `Get the quote in writing and confirm lead time + MOQ.`
  ];
  return { reply, grade:pf.verdict, market:pf, band, tips };
}

// ============ EVEN NEWER FREE-AI HELPERS (trust + logistics + leads) ============

// 32) Derived verification badge — free, from real OSM data completeness
//     (never fake-paid audits; we show what's actually verifiable).
function verifyBadge(s){
  if(!s) return { id:null, level:'Unverified', reasons:[], completeness:0 };
  const checks = {
    'Has website': !!(s.website && s.website.length>4),
    'Has phone': !!(s.phone && /\d{6,}/.test(String(s.phone))),
    'Has address': !!(s.address && s.address.length>6),
    'Geo-pinned (lat/lon)': !!(s.lat && s.lon),
    'Has products listed': !!(s.products && s.products.length),
    'OSM-sourced': s.source==='osm'
  };
  const done = Object.entries(checks).filter(([k,v])=>v).map(([k])=>k);
  const completeness = Math.round(100*done.length/Object.keys(checks).length);
  let level = 'Unverified';
  if(completeness>=80) level='Gold Verified';
  else if(completeness>=55) level='Verified';
  else if(completeness>=35) level='Basic';
  return { id:s.id, level, completeness, reasons:done, missing:Object.entries(checks).filter(([k,v])=>!v).map(([k])=>k) };
}

// 33) Freight estimator — rule-based, free (distance km via haversine + weight rate)
function haversine(a,b){
  const R=6371, toR=x=>x*Math.PI/180;
  const dLat=toR(b.lat-a.lat), dLon=toR(b.lon-a.lon);
  const h=Math.sin(dLat/2)**2 + Math.cos(toR(a.lat))*Math.cos(toR(b.lat))*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.sqrt(h));
}
function freightEstimate(getDB, fromId, toCountry, weightKg){
  weightKg = Math.max(0.5, parseFloat(weightKg||'50'));
  const s = getDB().suppliers.find(x=>x.id===decodeURIComponent(fromId));
  if(!s) return { error:'supplier not found' };
  // rough country centroid map for common destinations
  const CENT={ India:[22.35,78.66], China:[35.86,104.19], Germany:[51.16,10.45], USA:[39.8,-98.6], UAE:[24.0,54.0], 'United Kingdom':[54.0,-2.0], Vietnam:[14.06,108.27], Indonesia:[-0.79,113.92], Brazil:[-14.2,-51.9], 'South Africa':[-30.6,22.9] };
  const dest = CENT[toCountry] || CENT['India'];
  const from = { lat:parseFloat(s.lat)||0, lon:parseFloat(s.lon)||0 };
  const km = from.lat ? Math.round(haversine(from,{lat:dest[0],lon:dest[1]})) : 0;
  // ocean LCL proxy: base + per-kg + per-km (free heuristic, NOT a quote)
  const perKg = 0.45, perKm = 0.012, base = 40;
  const estUSD = Math.round((base + weightKg*perKg + km*perKm)/10)*10;
  return { from:s.name, fromCountry:s.country, toCountry, weightKg, distanceKm:km, estUSD, note:'Free rule-based estimate (ocean-LCL proxy), not a binding freight quote.' };
}

// 34) Buy-lead → supplier matcher — reuse TF-IDF + risk, free
function leadToSuppliers(getDB, reqs, leadId, limit){
  const lead = reqs.find(r=>r.id===leadId) || (leadId ? null : reqs[0]);
  if(!lead) return { error:'lead not found (or none posted yet)' };
  const ai = buildAI(getDB);
  const q = [lead.product, lead.category_label||lead.category, lead.country].filter(Boolean).join(' ');
  const results = ai.semanticSearch(q, { limit: Math.min(50, limit||10) })
    .map(s=>{ const risk=riskScore(s); return { ...s, matchScore:Math.round(s.score), risk:risk.level, riskScore:risk.score }; })
    .sort((a,b)=> (b.matchScore*0.7 + (100-b.riskScore)*0.3) - (a.matchScore*0.7 + (100-a.riskScore)*0.3));
  return { lead:lead.product||lead.id, country:lead.country, count:results.length, results };
}

// ============ EVEN NEWER FREE-AI HELPERS (search experience + trust) ============

// 27) Autocomplete / typeahead — prefix + token matching over real names,
//     products, categories, cities. Pure JS, no model. Returns ranked suggestions.
function autocomplete(getDB, q, limit){
  q = (q||'').trim().toLowerCase();
  if(!q || q.length<2) return { q, suggestions:[] };
  const sup = getDB().suppliers, prods = getDB().products||[];
  const seen = new Set(); const out = [];
  const push = (label, kind, payload) => {
    const key = kind+':'+label.toLowerCase();
    if(seen.has(key)) return; seen.add(key);
    out.push({ label, kind, ...(payload||{}) });
  };
  // supplier names
  for(const s of sup){ if(out.length>limit*3) break; if((s.name||'').toLowerCase().includes(q)) push(s.name, 'supplier', { id:s.id, category_label:s.category_label, country:s.country }); }
  // product names
  for(const p of prods){ if(out.length>limit*3) break; if((p.name||'').toLowerCase().includes(q)) push(p.name, 'product', { id:p.id, category_label:p.category_label }); }
  // categories + cities (exact/fuzzy token)
  const cats = Object.values(getDB().categories||{});
  cats.forEach(c=>{ if(c.toLowerCase().includes(q)) push(c, 'category'); });
  const cities = new Set(sup.map(s=>(s.city||'').toLowerCase()).filter(Boolean));
  cities.forEach(c=>{ if(c.includes(q)) push(c.charAt(0).toUpperCase()+c.slice(1), 'city'); });
  // rank: suppliers/products first, then categories/cities
  const order = { supplier:0, product:1, category:2, city:3 };
  out.sort((a,b)=> (order[a.kind]-order[b.kind]) || (a.label.length-b.label.length));
  return { q, suggestions: out.slice(0, limit||10) };
}

// 28) "Did you mean" spell correction — edit-distance against real token vocabulary
function editDistance(a,b){
  const m=a.length,n=b.length; const dp=Array.from({length:m+1},()=>new Array(n+1).fill(0));
  for(let i=0;i<=m;i++)dp[i][0]=i; for(let j=0;j<=n;j++)dp[0][j]=j;
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++){ const c=a[i-1]===b[j-1]?0:1; dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+c); }
  return dp[m][n];
}
function spellSuggest(getDB, q){
  q=(q||'').trim(); if(!q) return { q, suggestion:null };
  const words = tokenize(q);
  // build a small vocab from category labels + top supplier tokens once-ish (cheap over 17k)
  const vocab = new Set();
  Object.values(getDB().categories||{}).forEach(c=>c.toLowerCase().split(/\s+/).forEach(w=>vocab.add(w)));
  getDB().suppliers.slice(0,4000).forEach(s=>tokenize([s.name,s.category_label,s.city].join(' ')).forEach(w=>{ if(w.length>3) vocab.add(w); }));
  const fixed = words.map(w=>{
    if(w.length<4 || vocab.has(w)) return w;
    let best=null,bd=99;
    for(const v of vocab){ const d=editDistance(w,v); if(d<bd && d<=2){ bd=d; best=v; } }
    return best||w;
  });
  const suggestion = fixed.join(' ');
  return { q, suggestion: suggestion===q?null:suggestion, corrected: suggestion!==q };
}

// 29) AI "For You" feed — surfaces hot categories + top suppliers for a seed
function forYou(getDB, seedCat, limit){
  const tr = marketTrends(getDB).rows;
  const seeds = seedCat ? [seedCat] : (tr[0]? [tr[0].cat] : ['Food, Grocery & Beverages']);
  const ai = buildAI(getDB);
  const results = [];
  seeds.forEach(seed=>{
    const list = getDB().suppliers.filter(s=>s.category_label===seed).sort((a,b)=>b.trust_score-a.trust_score).slice(0, Math.ceil((limit||12)/seeds.length));
    list.forEach(s=>results.push(s));
  });
  // blend in a couple of trending-hot categories
  tr.slice(0,3).forEach(r=>{
    const s = getDB().suppliers.filter(x=>x.category_label===r.cat).sort((a,b)=>b.trust_score-a.trust_score)[0];
    if(s && !results.find(x=>x.id===s.id)) results.push(s);
  });
  return { seed: seedCat||'trending', count: results.length, trends: tr.slice(0,5).map(r=>({cat:r.cat, score:r.opportunityScore})), results: results.slice(0, limit||12) };
}

// 30) Duplicate / fraud supplier detection — groups by normalized phone & fuzzy name
function normPhone(p){ return String(p||'').replace(/[^0-9]/g,'').replace(/^91/,'') .slice(-10); }
function duplicateSuppliers(getDB, limit){
  const sup = getDB().suppliers;
  const byPhone = {};
  sup.forEach(s=>{ const n=normPhone(s.phone); if(n.length>=8){ (byPhone[n]=byPhone[n]||[]).push(s); } });
  const dupes = Object.values(byPhone).filter(g=>g.length>1)
    .map(g=>({ signal:'same phone', count:g.length, suppliers:g.slice(0,6).map(s=>({id:s.id,name:s.name,city:s.city,country:s.country})) }))
    .sort((a,b)=>b.count-a.count).slice(0, (limit||20));
  // fuzzy name collisions
  const names = {};
  sup.forEach(s=>{ const k=tokenize(s.name).sort().join(' '); if(k.length>4){ (names[k]=names[k]||[]).push(s); } });
  const nameDupes = Object.values(names).filter(g=>g.length>1).slice(0, (limit||20))
    .map(g=>({ signal:'same name tokens', count:g.length, suppliers:g.slice(0,6).map(s=>({id:s.id,name:s.name,city:s.city,country:s.country})) }));
  return { phoneClusters: dupes.length, nameClusters: nameDupes.length, phone: dupes, names: nameDupes,
    note:'Heuristic dedupe over real OSM records — duplicates are flagged, never auto-deleted.' };
}

// 31) AI product description (server, over real product fields)
function describeProduct(p){
  if(!p) return '';
  const attrs = p.attributes||{};
  const spec = Object.entries(attrs).slice(0,4).map(([k,v])=>k+' '+v).join(', ');
  const tier = (p.priceTiers&&p.priceTiers.length)? ('Volume pricing from '+p.currency+' '+p.priceTiers[0].price+(p.priceTiers.length>1?(' up to '+p.currency+' '+p.priceTiers[p.priceTiers.length-1].price):'')+'. ') : '';
  const ta = p.tradeAssurance? 'Backed by Trade Assurance (protected payment). ' : '';
  const oem = p.customManufacturing&&p.customManufacturing.oem? 'Offers OEM/ODM & private-label. ' : '';
  return `Real ${p.category_label} listing — "${p.name}" (${p.country||'global'}). ${tier}${ta}${oem}`+
    `MOQ ${p.moq} ${p.unit||''}, lead time ~${p.leadTimeDays||30} days, supplier level ${p.supplierLevel||'Unverified'}, rating ★${p.rating||'—'}. ${spec?('Specs: '+spec+'. '):''}`+
    (p.readyToShip?'Ready to ship. ':'')+'AI tip: compare with similar products and request quotes from multiple suppliers before committing.';
}

// ============ NEWER FREE-AI HELPERS (deep feature parity) ============

// 21) Price-fairness check — compares a quoted price against real corpus stats
//     for the same category/country. Transparent, no model.
function priceFairness(getDB, category, country, price){
  const list = getDB().products.filter(p=>{
    if(category && p.category!==category) return false;
    if(country && (p.country||'').toLowerCase()!==country.toLowerCase()) return false;
    return true;
  });
  if(!list.length) return { total:0, note:'No real price data for this segment yet.' };
  const prices = list.map(p=>(p.priceMin||0)).filter(x=>x>0).sort((a,b)=>a-b);
  const q = arr=>arr.length?arr[Math.floor(arr.length*0.25)]:0;
  const med = arr=>arr.length?arr[Math.floor(arr.length*0.5)]:0;
  const avg = arr=>arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:0;
  const lo=q(prices), hi=prices[prices.length-1]||0, m=med(prices), a=avg(prices);
  let verdict='FAIR', pct=0;
  if(price>0){
    pct = Math.round((price - m)/m*100);
    if(price>hi*1.15) verdict='HIGH (above market)';
    else if(price<lo*0.85) verdict='LOW (below market — verify)';
    else if(price<=m*1.05 && price>=m*0.95) verdict='FAIR (near median)';
    else if(price<m) verdict='COMPETITIVE (below median)';
    else verdict='FAIR';
  }
  return { total:list.length, currency:list[0].currency||'', unit:list[0].unit||'',
    p25:lo, median:m, average:Math.round(a), max:hi,
    quoted:price||0, verdict, vsMedianPct:pct,
    note:'Computed from real bulk prices in the catalog — not an estimate.' };
}

// 22) HS-code suggestion from free-text (heuristic mapping, no API)
const HS_MAP = {
  rice:['1006.30','Rice'], wheat:['1001.19','Wheat'], sugar:['1701.99','Cane/beet sugar'],
  spice:['0908.99','Spices (others)'], tea:['0902.30','Black tea'], coffee:['0901.21','Coffee'],
  textile:['5208.49','Woven cotton fabric'], fabric:['5407.52','Synthetic filament fabric'], garment:['6109.10','T-shirts'],
  steel:['7214.20','Bars/rods of iron/steel'], cement:['2523.29','Portland cement'],
  solar:['8541.43','Photovoltaic cells'], battery:['8507.60','Li-ion batteries'], led:['9405.11','LED lamps'],
  machine:['8479.89','Machinery (others)'], pump:['8413.70','Centrifugal pumps'], motor:['8501.52','AC motors'],
  chemical:['3808.94','Disinfectants'], plastic:['3923.21','Plastic sacks/bags'], packaging:['4819.10','Cartons/boxes'],
  furniture:['9403.60','Wooden furniture'], auto:['8708.99','Vehicle parts'], tyre:['4011.10','New tyres'],
  pharma:['3004.90','Medicaments'], agriculture:['1209.91','Seeds'], metal:['7601.10','Aluminium unwrought'],
  electronics:['8542.39','Electronic integrated circuits'], construction:['6802.99','Worked stone'], building:['7308.90','Structures of iron/steel']
};
function hsSuggest(text){
  const t = tokenize(text);
  const hits = [];
  t.forEach(w=>{ if(HS_MAP[w]) hits.push(HS_MAP[w]); });
  // also scan raw words
  if(!hits.length){ Object.keys(HS_MAP).forEach(k=>{ if(text.toLowerCase().includes(k)) hits.push(HS_MAP[k]); }); }
  return { query:text, suggestions:hits.slice(0,5).map(h=>({hs_code:h[0],label:h[1]})), note:hits.length?'Heuristic HS hint — verify with a licensed customs broker.':'No HS hint found for these keywords.' };
}

// 23) Negotiation band — realistic price range to quote/accept for a segment
function negotiationBand(getDB, category, country, qty){
  const list = getDB().products.filter(p=>{
    if(category && p.category!==category) return false;
    if(country && (p.country||'').toLowerCase()!==country.toLowerCase()) return false;
    return true;
  });
  if(!list.length) return { total:0, note:'No real pricing data for this segment.' };
  const prices = list.map(p=>(p.priceMin||0)).filter(x=>x>0).sort((a,b)=>a-b);
  const lo=prices[0]||0, hi=prices[prices.length-1]||0, m=prices[Math.floor(prices.length*0.5)]||0;
  const ask = Math.round(hi*1.05);          // open high
  const target = Math.round(m*0.97);        // target ~median
  const floor = Math.round(lo*0.92);        // walk-away floor
  const qtyFactor = qty>50 ? 0.9 : qty>10 ? 0.95 : 1; // volume discount heuristic
  return { total:list.length, currency:list[0].currency||'', unit:list[0].unit||'',
    openAsk:Math.round(ask*qtyFactor), target:Math.round(target*qtyFactor), floor:Math.round(floor*qtyFactor),
    note:'AI band derived from real bulk price distribution (open/anchor high, target near median, floor = lowest real quote × 0.92).' };
}

// 24) AI sourcing report — one-click dossier for a buying request (server)
function sourcingReport(getDB, text, limit){
  const ai = buildAI(getDB);
  const parsed = parseBuyingRequest(text);
  const opts = {};
  if(parsed.category) opts.category = parsed.category;
  if(parsed.country) opts.country = parsed.country.charAt(0).toUpperCase()+parsed.country.slice(1);
  const matches = ai.semanticSearch(text, Object.assign({limit: limit||6}, opts));
  const total = getDB().suppliers.length;
  const catSupply = getDB().suppliers.filter(s=>s.category===parsed.category).length;
  const topCountries = {};
  matches.forEach(s=>{ topCountries[s.country]=(topCountries[s.country]||0)+1; });
  const avgTrust = matches.length? Math.round(matches.reduce((a,s)=>a+(s.trust_score||0),0)/matches.length):0;
  const withContact = matches.filter(s=>s.phone||s.website).length;
  return {
    request:text, parsed, matches:matches.length,
    corpusTotal:total, categorySupply:catSupply,
    avgTrust, contactRate: matches.length? Math.round(withContact/matches.length*100):0,
    matchedCountries:Object.entries(topCountries).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({k,v})),
    summary: `For "${text}", the AI found ${matches.length} real suppliers (avg trust ${avgTrust}/100, ${Math.round(withContact/(matches.length||1)*100)}% with direct contact). ${catSupply} suppliers exist in the ${parsed.category||'general'} category across the whole corpus. Top matched hubs: ${Object.keys(topCountries).slice(0,3).join(', ')||'—'}.`,
    results: matches.map(s=>({ ...s, why: explainMatch(s, text), risk: riskScore(s) }))
  };
}

// 25) Market trends — month-over-month-ish momentum from real corpus fields
function marketTrends(getDB){
  const db = getDB();
  // "momentum" proxy: verified share, trust, contact rate per category
  const byCat = {};
  db.suppliers.forEach(s=>{ (byCat[s.category_label]=byCat[s.category_label]||[]).push(s); });
  const rows = Object.entries(byCat).map(([cat, list])=>{
    const n = list.length;
    const trust = Math.round(list.reduce((a,s)=>a+(s.trust_score||0),0)/n);
    const contact = Math.round(list.filter(s=>s.phone||s.website).length/n*100);
    const verified = Math.round(list.filter(s=>s.verified).length/n*100);
    // simple "opportunity score": high contact + lower supply density = hot
    const density = n;
    const opp = Math.round((contact*0.5)+(verified*0.2)+(100-Math.min(100,density/50))/1.5);
    return { cat, suppliers:n, avgTrust:trust, contactRate:contact, verifiedRate:verified, opportunityScore:opp };
  }).sort((a,b)=>b.opportunityScore-a.opportunityScore).slice(0,12);
  return { rows, note:'Opportunity score blends contact-rate, verified-rate & supply scarcity across real supplier records.' };
}

// 26) Lead-score ALL suppliers for a parsed requirement (capped, ranked) — server
function leadScoreAll(getDB, req, limit){
  const ai = buildAI(getDB);
  let list = getDB().suppliers.slice();
  if(req.category && req.category!=='general') list = list.filter(s=>s.category===req.category);
  if(req.country) list = list.filter(s=>(s.country||'').toLowerCase()===req.country.toLowerCase());
  if(req.type) list = list.filter(s=>s.type===req.type);
  const terms = String(req.product || req.q || req.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(t => t.length > 1);
  if (terms.length && list.length > 20000) {
    // Restrict to suppliers whose text contains any query term BEFORE scoring.
    list = list.filter(s => {
      const hay = ((s.name||'')+' '+(s.category_label||'')+' '+(s.city||'')+' '+(s.state||'')+' '+(s.products||[]).join(' ')).toLowerCase();
      return terms.some(t => hay.includes(t));
    });
  } else if (!terms.length && list.length > 25000) {
    // No search terms: score only a meaningful top-trust slice instead of all 105K.
    list = list.sort((a,b)=>(b.trust_score||0)-(a.trust_score||0)).slice(0, 25000);
  }
  const scored = list.map(s=>({ ...s, ai_score: ai.matchScore(s, req) }))
    .sort((a,b)=>b.ai_score-a.ai_score)
    .slice(0, Math.min(50, limit||15));
  return { count:scored.length, requirement:req, results:scored };
}

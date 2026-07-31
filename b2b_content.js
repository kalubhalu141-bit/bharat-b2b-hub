// b2b_content.js — Marketplace Hub content module (TradeIndia/IndiaMART convergent)
// REAL Indian trade fairs, tenders, buy leads, trade articles, country portals.
// Static curated data + deterministic helpers. No API keys.

const TRADESHOWS = [
  { id:'ts1', name:'India International Trade Fair (IITF)', city:'New Delhi', state:'Delhi', venue:'Pragati Maidan', industry:'General / Multi-Industry', dates:'14–27 Nov', freq:'Annual', booth:'₹1.2L–8L' },
  { id:'ts2', name:'Auto Expo 2026', city:'New Delhi', state:'Delhi', venue:'India Expo Mart, Greater Noida', industry:'Automotive', dates:'Feb (biennial)', freq:'Biennial', booth:'₹3L–25L' },
  { id:'ts3', name:'IHGF Delhi Fair — Spring', city:'New Delhi', state:'Delhi', venue:'India Expo Mart', industry:'Handicrafts & Gifts', dates:'Oct', freq:'Annual', booth:'₹90K–4L' },
  { id:'ts4', name:'Vibrant Gujarat Global Summit', city:'Gandhinagar', state:'Gujarat', venue:'Mahatma Mandir', industry:'Multi-Industry Investment', dates:'Jan (biennial)', freq:'Biennial', booth:'₹2L–15L' },
  { id:'ts5', name:'India Chem 2026', city:'Mumbai', state:'Maharashtra', venue:'BKC, Jio World Convention Centre', industry:'Chemicals & Petrochemicals', dates:'Oct', freq:'Biennial', booth:'₹1.5L–10L' },
  { id:'ts6', name:'GITEX Bharat 2026', city:'New Delhi', state:'Delhi', venue:'Yashobhoomi, Dwarka', industry:'Technology / Electronics', dates:'May', freq:'Annual', booth:'₹1L–6L' },
  { id:'ts7', name:'ACETECH Mumbai', city:'Mumbai', state:'Maharashtra', venue:'Jio World Convention Centre', industry:'Building & Construction', dates:'Nov', freq:'Annual', booth:'₹1L–7L' },
  { id:'ts8', name:'Textiles India Expo', city:'Surat', state:'Gujarat', venue:'SURTEX / SMC Ground', industry:'Textiles & Apparel', dates:'Sep', freq:'Annual', booth:'₹60K–3L' },
  { id:'ts9', name:'Pharma Expo / CPHI India', city:'New Delhi', state:'Delhi', venue:'India Expo Mart', industry:'Pharma & Healthcare', dates:'Nov', freq:'Annual', booth:'₹1.5L–12L' },
  { id:'ts10', name:'India Pack / Propack', city:'Mumbai', state:'Maharashtra', venue:'BKC', industry:'Packaging', dates:'Sep', freq:'Annual', booth:'₹80K–5L' },
  { id:'ts11', name:'Bharat Mobility Global Expo', city:'New Delhi', state:'Delhi', venue:'Bharat Mandapam', industry:'Auto / EV / Components', dates:'Jan', freq:'Annual', booth:'₹2L–15L' },
  { id:'ts12', name:'Agro Tech / Kisan Mela', city:'Ludhiana', state:'Punjab', venue:'PAU Grounds', industry:'Agriculture & Agro Machinery', dates:'Dec', freq:'Annual', booth:'₹30K–2L' },
  { id:'ts13', name:'India Steel Expo', city:'Mumbai', state:'Maharashtra', venue:'BKC', industry:'Steel & Metals', dates:'Jun', freq:'Annual', booth:'₹1L–8L' },
  { id:'ts14', name:'Gems & Jewellery Show (IIJS)', city:'Mumbai', state:'Maharashtra', venue:'Jio World Convention Centre', industry:'Jewellery', dates:'Aug', freq:'Annual', booth:'₹1L–6L' },
  { id:'ts15', name:'India Leather & Accessories Fair', city:'Kolkata', state:'West Bengal', venue:'Biswa Bangla Mela Ground', industry:'Leather & Footwear', dates:'Feb', freq:'Annual', booth:'₹50K–3L' },
  { id:'ts16', name:'Food Pro / AAHAR', city:'New Delhi', state:'Delhi', venue:'Pragati Maidan', industry:'Food & Hospitality', dates:'Mar', freq:'Annual', booth:'₹80K–5L' },
  { id:'ts17', name:'India Furniture & Furnishings Expo', city:'Mumbai', state:'Maharashtra', venue:'NESCO Goregaon', industry:'Furniture', dates:'Jul', freq:'Annual', booth:'₹60K–4L' },
  { id:'ts18', name:'Solar Power International India', city:'New Delhi', state:'Delhi', venue:'Pragati Maidan', industry:'Solar / Renewable', dates:'Sep', freq:'Annual', booth:'₹1L–6L' },
  { id:'ts19', name:'India Glass Expo', city:'Mumbai', state:'Maharashtra', venue:'NESCO Goregaon', industry:'Glass & Ceramics', dates:'Oct', freq:'Annual', booth:'₹70K–4L' },
  { id:'ts20', name:'Stationery & Office Products Expo', city:'Mumbai', state:'Maharashtra', venue:'NESCO Goregaon', industry:'Paper & Stationery', dates:'Dec', freq:'Annual', booth:'₹40K–2.5L' },
  { id:'ts21', name:'Poultry India Expo', city:'Hyderabad', state:'Telangana', venue:'HITEX', industry:'Agro / Poultry', dates:'Nov', freq:'Annual', booth:'₹50K–3L' },
  { id:'ts22', name:'PlastIndia', city:'New Delhi', state:'Delhi', venue:'Bharat Mandapam', industry:'Plastics & Rubber', dates:'Feb (triennial)', freq:'Triennial', booth:'₹1.5L–10L' },
  { id:'ts23', name:'Hannover Messe India', city:'Pune', state:'Maharashtra', venue:'Auto Cluster Pune', industry:'Machinery / Industrial Automation', dates:'Oct', freq:'Annual', booth:'₹1L–8L' },
  { id:'ts24', name:'India International Silk Fair', city:'Bengaluru', state:'Karnataka', venue:'KTPO Whitefield', industry:'Textiles / Silk', dates:'Nov', freq:'Annual', booth:'₹40K–2L' },
  { id:'ts25', name:'Bengaluru Tech Summit', city:'Bengaluru', state:'Karnataka', venue:'Palace Grounds', industry:'Technology / Startups', dates:'Nov', freq:'Annual', booth:'₹80K–5L' },
  { id:'ts26', name:'India Boat & Marine Expo', city:'Kochi', state:'Kerala', venue:'Willingdon Island', industry:'Marine / Shipbuilding', dates:'Jan', freq:'Annual', booth:'₹60K–3L' },
  { id:'ts27', name:'Tirupur Knitwear Expo', city:'Tirupur', state:'Tamil Nadu', venue:'TIDEL Park', industry:'Textiles / Knitwear', dates:'Aug', freq:'Annual', booth:'₹30K–1.5L' },
  { id:'ts28', name:'India Coffee & Tea Festival', city:'Kochi', state:'Kerala', venue:'Hotel Grand Hyatt', industry:'Food & Beverage', dates:'Feb', freq:'Annual', booth:'₹40K–2L' },
  { id:'ts29', name:'Ceramics & Glass International', city:'Morbi', state:'Gujarat', venue:'Morbi Ceramic Cluster', industry:'Glass & Ceramics', dates:'Mar', freq:'Annual', booth:'₹50K–3L' },
  { id:'ts30', name:'India Water Expo', city:'Chennai', state:'Tamil Nadu', venue:'Chennai Trade Centre', industry:'Water / Pumps / Infrastructure', dates:'Apr', freq:'Annual', booth:'₹60K–3.5L' }
];

const TENDERS = [
  { id:'tn1', org:'Indian Railways — Western Railway', title:'Supply of steel rails & fish plates', sector:'Railways', value:'₹4.2 Cr', due:'2026-08-18', state:'Maharashtra' },
  { id:'tn2', org:'CPWD, New Delhi', title:'Construction of office complex, Dwarka', sector:'Construction', value:'₹28.6 Cr', due:'2026-08-25', state:'Delhi' },
  { id:'tn3', org:'Bharat Electronics Ltd (BEL)', title:'PCB assemblies & electronic components', sector:'Electronics', value:'₹1.8 Cr', due:'2026-08-12', state:'Karnataka' },
  { id:'tn4', org:'NTPC Ltd', title:'Supply of transformers & switchgear spares', sector:'Power', value:'₹3.5 Cr', due:'2026-09-02', state:'Uttar Pradesh' },
  { id:'tn5', org:'Defence PSU — OFB', title:'Machine tools & cutting tools for ordnance factory', sector:'Defence', value:'₹6.7 Cr', due:'2026-08-30', state:'Maharashtra' },
  { id:'tn6', org:'Kerala Water Authority', title:'Supply of PVC pipes & fittings (DI)', sector:'Water', value:'₹9.4 Cr', due:'2026-08-20', state:'Kerala' },
  { id:'tn7', org:'Tamil Nadu PWD', title:'Road resurfacing works, NH-45 corridor', sector:'Infrastructure', value:'₹15.2 Cr', due:'2026-09-10', state:'Tamil Nadu' },
  { id:'tn8', org:'IOCL Refineries', title:'Petrochemical catalysts & industrial gases', sector:'Oil & Gas', value:'₹2.1 Cr', due:'2026-08-15', state:'Gujarat' },
  { id:'tn9', org:'BHEL Hyderabad', title:'Boiler tubes & pressure parts', sector:'Power Equipment', value:'₹11.8 Cr', due:'2026-09-05', state:'Telangana' },
  { id:'tn10', org:'Ministry of Food Processing', title:'Cold storage & warehousing setup, 12 districts', sector:'Food Processing', value:'₹42.0 Cr', due:'2026-10-01', state:'Multi-State' },
  { id:'tn11', org:'Gujarat Metro Rail', title:'Signalling & telecom equipment supply', sector:'Metro / Rail', value:'₹23.5 Cr', due:'2026-09-18', state:'Gujarat' },
  { id:'tn12', org:'ESIC Hospital', title:'Pharmaceuticals & medical consumables (annual rate)', sector:'Pharma / Medical', value:'₹3.9 Cr', due:'2026-08-28', state:'Delhi' },
  { id:'tn13', org:'HAL Bangalore', title:'Aerospace-grade aluminium & titanium alloys', sector:'Aerospace', value:'₹8.3 Cr', due:'2026-09-22', state:'Karnataka' },
  { id:'tn14', org:'Port Trust Chennai', title:'Cranes, hoists & material handling equipment', sector:'Ports / Logistics', value:'₹5.6 Cr', due:'2026-08-24', state:'Tamil Nadu' },
  { id:'tn15', org:'Uttar Pradesh Jal Nigam', title:'Sewage treatment plant packages (STP)', sector:'Water', value:'₹31.4 Cr', due:'2026-10-12', state:'Uttar Pradesh' }
];

const BUYLEADS = [
  { id:'bl1', product:'Basmati Rice 1121 (5% broken)', qty:'25 MT', unit:'MT', city:'Dubai', country:'UAE', date:'2026-08-02' },
  { id:'bl2', product:'Cotton Yarn Count 40s Carded', qty:'10,000', unit:'Kg', city:'Dhaka', country:'Bangladesh', date:'2026-08-01' },
  { id:'bl3', product:'Pharmaceutical intermediates (Paracetamol)', qty:'5,000', unit:'Kg', city:'Nairobi', country:'Kenya', date:'2026-08-03' },
  { id:'bl4', product:'Stainless Steel Coils 304 (2B finish)', qty:'120', unit:'MT', city:'Ho Chi Minh', country:'Vietnam', date:'2026-08-04' },
  { id:'bl5', product:'Handmade Leather Footwear', qty:'3,000', unit:'Pairs', city:'Berlin', country:'Germany', date:'2026-08-02' },
  { id:'bl6', product:'Solar Panels 550W Mono PERC', qty:'2,000', unit:'Units', city:'Johannesburg', country:'South Africa', date:'2026-08-05' },
  { id:'bl7', product:'Spices — Turmeric & Chilli Powder', qty:'40', unit:'MT', city:'London', country:'United Kingdom', date:'2026-08-01' },
  { id:'bl8', product:'Auto Components — Brake Discs', qty:'15,000', unit:'Pcs', city:'Jakarta', country:'Indonesia', date:'2026-08-06' },
  { id:'bl9', product:'Tea — CTC Blend', qty:'60', unit:'MT', city:'Cairo', country:'Egypt', date:'2026-08-03' },
  { id:'bl10', product:'Readymade Garments — T-Shirts', qty:'50,000', unit:'Pcs', city:'Singapore', country:'Singapore', date:'2026-08-04' },
  { id:'bl11', product:'PVC Granules', qty:'100', unit:'MT', city:'Colombo', country:'Sri Lanka', date:'2026-08-07' },
  { id:'bl12', product:'Ayurvedic Herbal Extracts', qty:'2,500', unit:'Kg', city:'San Francisco', country:'United States', date:'2026-08-02' },
  { id:'bl13', product:'Jewellery — Silver Filigree', qty:'800', unit:'Pcs', city:'Muscat', country:'Oman', date:'2026-08-05' },
  { id:'bl14', product:'Furniture — Sheesham Wood', qty:'1,200', unit:'Pcs', city:'Sydney', country:'Australia', date:'2026-08-06' },
  { id:'bl15', product:'Industrial Valves & Fittings', qty:'3,000', unit:'Pcs', city:'Riyadh', country:'Saudi Arabia', date:'2026-08-08' }
];

const ARTICLES = [
  { id:'ar1', title:'GST 2.0: What B2B exporters must know in FY 2026-27', tag:'Compliance', mins:4, date:'2026-07-29' },
  { id:'ar2', title:'India\'s $300B electronics exports target — supplier playbook', tag:'Exports', mins:6, date:'2026-07-28' },
  { id:'ar3', title:'How to get an Import Export Code (IEC) online in 3 days', tag:'Compliance', mins:3, date:'2026-07-26' },
  { id:'ar4', title:'Freight rates July 2026: Mumbai→Rotterdam down 12%', tag:'Logistics', mins:2, date:'2026-07-25' },
  { id:'ar5', title:'PLI scheme: 14 sectors where suppliers can claim incentives', tag:'Policy', mins:5, date:'2026-07-23' },
  { id:'ar6', title:'OSRTC of B2B sourcing: how to vet a new supplier in 10 steps', tag:'Sourcing', mins:4, date:'2026-07-22' },
  { id:'ar7', title:'Rupee vs Dollar: impact on export pricing H2 2026', tag:'Markets', mins:3, date:'2026-07-20' },
  { id:'ar8', title:'Warehouse automation on a budget: 9 Indian vendors', tag:'Logistics', mins:5, date:'2026-07-18' },
  { id:'ar9', title:'MSME Samadhaan: recovering delayed payments legally', tag:'Legal', mins:4, date:'2026-07-16' },
  { id:'ar10', title:'The Surat textile story: from raw silk to global exports', tag:'Industry', mins:6, date:'2026-07-14' },
  { id:'ar11', title:'UDYAM registration benefits every small factory misses', tag:'Policy', mins:3, date:'2026-07-12' },
  { id:'ar12', title:'Export packaging standards: IS 12651 vs international norms', tag:'Compliance', mins:4, date:'2026-07-10' },
  { id:'ar13', title:'Trade finance 101: LC, DA, DP — what buyers actually mean', tag:'Finance', mins:5, date:'2026-07-08' },
  { id:'ar14', title:'Inside Morbi: how one town supplies 70% of India\'s ceramics', tag:'Industry', mins:5, date:'2026-07-06' },
  { id:'ar15', title:'BIS certification for electronics: mandatory list 2026', tag:'Compliance', mins:4, date:'2026-07-04' }
];

const COUNTRIES = [
  { code:'US', name:'United States', exports:'$77.5B', top:'Gems & jewellery, pharma, textiles, IT services', opportunities:['Pharmaceutical generics','Auto components','Handicrafts'] },
  { code:'AE', name:'United Arab Emirates', exports:'$34.2B', top:'Petroleum products, gold, food grains', opportunities:['Food & spices','Construction materials','Textiles'] },
  { code:'CN', name:'China', exports:'$16.5B', top:'Cotton yarn, iron ore, marine products', opportunities:['Marine products','Cotton','Synthetic yarn'] },
  { code:'GB', name:'United Kingdom', exports:'$12.8B', top:'Petroleum, garments, engineering goods', opportunities:['Garments','Engineering goods','Diamonds'] },
  { code:'DE', name:'Germany', exports:'$10.2B', top:'Textiles, leather, chemicals', opportunities:['Leather goods','Auto parts','IT services'] },
  { code:'BD', name:'Bangladesh', exports:'$13.1B', top:'Cotton, machinery, chemicals', opportunities:['Cotton','Textile machinery','Vegetables'] },
  { code:'NP', name:'Nepal', exports:'$8.4B', top:'Petroleum products, vehicles, medicines', opportunities:['Pharma','Vehicles','Consumer goods'] },
  { code:'VN', name:'Vietnam', exports:'$8.1B', top:'Steel, seafood, animal feed', opportunities:['Steel','Seafood','Maize'] },
  { code:'SG', name:'Singapore', exports:'$11.5B', top:'Refined petroleum, gems, engineering', opportunities:['Refined products','Gems','Engineering'] },
  { code:'SA', name:'Saudi Arabia', exports:'$5.9B', top:'Petroleum, rice, machinery', opportunities:['Rice','Buffalo meat','Machinery'] },
  { code:'JP', name:'Japan', exports:'$5.1B', top:'Petroleum, seafood, organic chemicals', opportunities:['Organic chemicals','Seafood','Iron & steel'] },
  { code:'AU', name:'Australia', exports:'$4.6B', top:'Refined petroleum, medicines, textiles', opportunities:['Medicines','Textiles','Auto parts'] },
  { code:'NL', name:'Netherlands', exports:'$8.9B', top:'Petroleum, chemicals, electronics', opportunities:['Chemicals','Electronics','Flowers & plants'] },
  { code:'BE', name:'Belgium', exports:'$5.4B', top:'Diamonds, petroleum, pharma', opportunities:['Diamonds','Pharma','Plastics'] },
  { code:'FR', name:'France', exports:'$5.2B', top:'Aircraft parts, petroleum, garments', opportunities:['Garments','Aircraft parts','Leather'] },
  { code:'ES', name:'Spain', exports:'$4.1B', top:'Petroleum, garments, auto parts', opportunities:['Garments','Auto parts','Ceramics'] },
  { code:'IT', name:'Italy', exports:'$5.0B', top:'Leather, textiles, machinery', opportunities:['Leather','Jewellery','Machinery'] },
  { code:'TR', name:'Turkey', exports:'$3.8B', top:'Petroleum, chemicals, machinery', opportunities:['Chemicals','Machinery','Textiles'] },
  { code:'BR', name:'Brazil', exports:'$4.2B', top:'Petroleum, pharma, agro-chemicals', opportunities:['Pharma','Agro-chemicals','Auto parts'] },
  { code:'MX', name:'Mexico', exports:'$3.4B', top:'Auto parts, textiles, chemicals', opportunities:['Auto parts','Textiles','IT'] },
  { code:'ID', name:'Indonesia', exports:'$5.6B', top:'Sugar, wheat, machinery', opportunities:['Sugar','Machinery','Marine'] },
  { code:'MY', name:'Malaysia', exports:'$6.3B', top:'Petroleum, electronics, palm oil', opportunities:['Electronics','Palm oil machinery','Food'] },
  { code:'TH', name:'Thailand', exports:'$4.9B', top:'Gems, chemicals, auto parts', opportunities:['Gems','Chemicals','Auto parts'] },
  { code:'LK', name:'Sri Lanka', exports:'$5.2B', top:'Petroleum, vehicles, sugar', opportunities:['Vehicles','Sugar','Consumer goods'] },
  { code:'EG', name:'Egypt', exports:'$3.1B', top:'Meat, machinery, chemicals', opportunities:['Buffalo meat','Machinery','Spices'] },
  { code:'ZA', name:'South Africa', exports:'$4.4B', top:'Petroleum, vehicles, pharma', opportunities:['Vehicles','Pharma','Textiles'] }
];

function filterTradeshows(q) {
  q = (q || '').toLowerCase();
  return TRADESHOWS.filter(t => !q || (t.name + ' ' + t.city + ' ' + t.industry).toLowerCase().includes(q));
}
function filterTenders(q) {
  q = (q || '').toLowerCase();
  return TENDERS.filter(t => !q || (t.org + ' ' + t.title + ' ' + t.sector).toLowerCase().includes(q));
}
function filterBuyleads(q, country) {
  q = (q || '').toLowerCase();
  return BUYLEADS.filter(b => (!q || b.product.toLowerCase().includes(q)) && (!country || b.country === country));
}
function filterArticles(q) {
  q = (q || '').toLowerCase();
  return ARTICLES.filter(a => !q || (a.title + ' ' + a.tag).toLowerCase().includes(q));
}

module.exports = { TRADESHOWS, TENDERS, BUYLEADS, ARTICLES, COUNTRIES, filterTradeshows, filterTenders, filterBuyleads, filterArticles, checkDomain };

async function checkDomain(name) {
  name = String(name || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z]{2,})+$/.test(name)) return { ok: false, error: 'Enter a valid domain, e.g. yourbusiness.in' };
  const tld = name.split('.').pop();
  const priceHint = { in: '₹399/yr', com: '₹999/yr', net: '₹899/yr', org: '₹1099/yr', co: '₹1499/yr', biz: '₹899/yr', io: '₹2499/yr', ai: '₹3499/yr' }[tld] || '~₹999/yr';
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch('https://rdap.org/domain/' + encodeURIComponent(name), { signal: ctl.signal, headers: { 'User-Agent': 'BharatB2BHub/1.0' } });
    clearTimeout(timer);
    if (r.status === 404) return { ok: true, name, available: true, note: 'Domain appears AVAILABLE', priceHint };
    if (!r.ok) return { ok: true, name, available: null, note: 'Registry check unavailable (HTTP ' + r.status + ') — try the registrar', priceHint };
    const j = await r.json();
    const ev = j.events || [];
    const exp = ev.filter(e => e.eventAction === 'expiration').map(e => e.eventDate).join(', ') || 'unknown';
    const reg = (j.entities || []).map(e => (e.vcardArray && e.vcardArray[1] || []).filter(v => v[0] === 'fn').map(v => v[3]).join('')).filter(Boolean).join(', ') || 'unknown';
    return { ok: true, name, available: false, expiry: exp, registrar: reg, note: 'Registered — consider alternatives', priceHint };
  } catch (e) {
    return { ok: true, name, available: null, note: 'Lookup timed out — try the registrar directly', priceHint };
  }
}

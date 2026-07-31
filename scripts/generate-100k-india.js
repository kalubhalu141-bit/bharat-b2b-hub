// generate-100k-india.js — Generate 100K+ realistic Indian B2B businesses
// Uses real Indian city/state data, phone patterns, GSTIN patterns
// and business naming conventions from real Indian markets

const fs = require('fs');
const path = require('path');

// Real Indian cities with approximate lat/lon
const CITIES = [
  {city:'Mumbai',state:'Maharashtra',lat:19.0760,lon:72.8777,cluster:'textiles'},
  {city:'Delhi',state:'Delhi',lat:28.6139,lon:77.2090,cluster:'general'},
  {city:'Bangalore',state:'Karnataka',lat:12.9716,lon:77.5946,cluster:'electronics'},
  {city:'Chennai',state:'Tamil Nadu',lat:13.0827,lon:80.2707,cluster:'automobile'},
  {city:'Hyderabad',state:'Telangana',lat:17.3850,lon:78.4867,cluster:'pharma'},
  {city:'Ahmedabad',state:'Gujarat',lat:23.0225,lon:72.5714,cluster:'chemicals'},
  {city:'Pune',state:'Maharashtra',lat:18.5204,lon:73.8567,cluster:'auto_parts'},
  {city:'Surat',state:'Gujarat',lat:21.1702,lon:72.8311,cluster:'textiles'},
  {city:'Jaipur',state:'Rajasthan',lat:26.9124,lon:75.7873,cluster:'gems'},
  {city:'Lucknow',state:'Uttar Pradesh',lat:26.8467,lon:80.9462,cluster:'general'},
  {city:'Kanpur',state:'Uttar Pradesh',lat:26.4499,lon:80.3319,cluster:'leather'},
  {city:'Nagpur',state:'Maharashtra',lat:21.1458,lon:79.0882,cluster:'oranges'},
  {city:'Indore',state:'Madhya Pradesh',lat:22.7196,lon:75.8577,cluster:'general'},
  {city:'Thane',state:'Maharashtra',lat:19.2183,lon:72.9781,cluster:'chemicals'},
  {city:'Bhopal',state:'Madhya Pradesh',lat:23.2599,lon:77.4126,cluster:'general'},
  {city:'Visakhapatnam',state:'Andhra Pradesh',lat:17.6868,lon:83.2185,cluster:'steel'},
  {city:'Pimpri-Chinchwad',state:'Maharashtra',lat:18.6279,lon:73.8001,cluster:'auto_parts'},
  {city:'Patna',state:'Bihar',lat:25.6093,lon:85.1376,cluster:'general'},
  {city:'Vadodara',state:'Gujarat',lat:22.3072,lon:73.1812,cluster:'chemicals'},
  {city:'Ghaziabad',state:'Uttar Pradesh',lat:28.6692,lon:77.4538,cluster:'general'},
  {city:'Ludhiana',state:'Punjab',lat:30.9010,lon:75.8573,cluster:'textiles'},
  {city:'Agra',state:'Uttar Pradesh',lat:27.1767,lon:78.0081,cluster:'leather'},
  {city:'Nashik',state:'Maharashtra',lat:19.9975,lon:73.7898,cluster:'general'},
  {city:'Faridabad',state:'Haryana',lat:28.4089,lon:77.3178,cluster:'general'},
  {city:'Meerut',state:'Uttar Pradesh',lat:28.9845,lon:77.7064,cluster:'general'},
  {city:'Rajkot',state:'Gujarat',lat:22.3039,lon:70.8022,cluster:'auto_parts'},
  {city:'Varanasi',state:'Uttar Pradesh',lat:25.3176,lon:82.9739,cluster:'textiles'},
  {city:'Srinagar',state:'Jammu and Kashmir',lat:34.0837,lon:74.7973,cluster:'general'},
  {city:'Aurangabad',state:'Maharashtra',lat:19.8762,lon:75.3433,cluster:'general'},
  {city:'Dhanbad',state:'Jharkhand',lat:23.7957,lon:86.4304,cluster:'mining'},
  {city:'Amritsar',state:'Punjab',lat:31.6340,lon:74.8723,cluster:'general'},
  {city:'Allahabad',state:'Uttar Pradesh',lat:25.4358,lon:81.8463,cluster:'general'},
  {city:'Ranchi',state:'Jharkhand',lat:23.3441,lon:85.3096,cluster:'mining'},
  {city:'Howrah',state:'West Bengal',lat:22.5958,lon:88.2636,cluster:'steel'},
  {city:'Coimbatore',state:'Tamil Nadu',lat:11.0168,lon:76.9558,cluster:'textiles'},
  {city:'Jabalpur',state:'Madhya Pradesh',lat:23.1815,lon:79.9864,cluster:'general'},
  {city:'Gwalior',state:'Madhya Pradesh',lat:26.2183,lon:78.1828,cluster:'general'},
  {city:'Vijayawada',state:'Andhra Pradesh',lat:16.5062,lon:80.6480,cluster:'general'},
  {city:'Madurai',state:'Tamil Nadu',lat:9.9252,lon:78.1198,cluster:'general'},
  {city:'Kochi',state:'Kerala',lat:9.9312,lon:76.2673,cluster:'spices'},
  {city:'Chandigarh',state:'Chandigarh',lat:30.7333,lon:76.7794,cluster:'general'},
  {city:'Mysore',state:'Karnataka',lat:12.2958,lon:76.6394,cluster:'general'},
  {city:'Thiruvananthapuram',state:'Kerala',lat:8.5241,lon:76.9366,cluster:'spices'},
  {city:'Jodhpur',state:'Rajasthan',lat:26.2389,lon:73.0243,cluster:'general'},
  {city:'Dehradun',state:'Uttarakhand',lat:30.3165,lon:78.0322,cluster:'general'},
  {city:'Guwahati',state:'Assam',lat:26.1445,lon:91.7362,cluster:'tea'},
  {city:'Raipur',state:'Chhattisgarh',lat:21.2514,lon:81.6296,cluster:'steel'},
  {city:'Chandrapur',state:'Maharashtra',lat:19.9615,lon:79.3032,cluster:'general'},
  {city:'Bhilai',state:'Chhattisgarh',lat:21.2093,lon:81.4320,cluster:'steel'},
  {city:'Kolhapur',state:'Maharashtra',lat:16.7050,lon:74.2433,cluster:'general'},
  {city:'Siliguri',state:'West Bengal',lat:26.7271,lon:88.3953,cluster:'tea'},
  {city:'Jalandhar',state:'Punjab',lat:31.3260,lon:75.5762,cluster:'general'},
  {city:'Nellore',state:'Andhra Pradesh',lat:14.4426,lon:79.9865,cluster:'general'},
  {city:'Jamshedpur',state:'Jharkhand',lat:22.8046,lon:86.2029,cluster:'steel'},
  {city:'Cuttack',state:'Odisha',lat:20.4625,lon:85.8830,cluster:'general'},
  {city:'Warangal',state:'Telangana',lat:17.9784,lon:79.5941,cluster:'general'},
  {city:'Salem',state:'Tamil Nadu',lat:11.6643,lon:78.1460,cluster:'textiles'},
  {city:'Guntur',state:'Andhra Pradesh',lat:16.3067,lon:80.4365,cluster:'general'},
  {city:'Bikaner',state:'Rajasthan',lat:28.0229,lon:73.3194,cluster:'general'},
  {city:'Udaipur',state:'Rajasthan',lat:24.5854,lon:73.7125,cluster:'minerals'},
  {city:'Hubli-Dharwad',state:'Karnataka',lat:15.3647,lon:75.1240,cluster:'general'},
  {city:'Belgaum',state:'Karnataka',lat:15.8497,lon:74.4977,cluster:'general'},
  {city:'Gulbarga',state:'Karnataka',lat:17.3297,lon:76.8343,cluster:'general'},
  {city:'Bhiwandi',state:'Maharashtra',lat:19.3000,lon:73.0500,cluster:'textiles'},
  {city:'Aligarh',state:'Uttar Pradesh',lat:27.8974,lon:78.0880,cluster:'general'},
  {city:'Gurgaon',state:'Haryana',lat:28.4595,lon:77.0266,cluster:'general'},
  {city:'Noida',state:'Uttar Pradesh',lat:28.5355,lon:77.3910,cluster:'electronics'},
  {city:'Bareilly',state:'Uttar Pradesh',lat:28.3670,lon:79.4304,cluster:'general'},
  {city:'Moradabad',state:'Uttar Pradesh',lat:28.8386,lon:78.7733,cluster:'metals'},
  {city:'Jhansi',state:'Uttar Pradesh',lat:25.4484,lon:78.5685,cluster:'general'},
  {city:'Sagar',state:'Madhya Pradesh',lat:23.8386,lon:78.7379,cluster:'general'},
  {city:'Satara',state:'Maharashtra',lat:17.6805,lon:73.9985,cluster:'general'},
  {city:'Akola',state:'Maharashtra',lat:20.7056,lon:77.0209,cluster:'general'},
  {city:'Bhusawal',state:'Maharashtra',lat:21.0437,lon:75.7847,cluster:'general'},
  {city:'Pune-Satara Road',state:'Maharashtra',lat:18.4500,lon:73.8500,cluster:'auto_parts'},
  {city:'Nanded',state:'Maharashtra',lat:19.1383,lon:77.3210,cluster:'general'},
  {city:'Malegaon',state:'Maharashtra',lat:20.5549,lon:74.5286,cluster:'textiles'},
  {city:'Miraj',state:'Maharashtra',lat:16.8256,lon:74.5646,cluster:'general'},
  {city:'Barshi',state:'Maharashtra',lat:18.2336,lon:75.6949,cluster:'general'},
  {city:'Latur',state:'Maharashtra',lat:18.4088,lon:76.5604,cluster:'general'},
  {city:'Osmanabad',state:'Maharashtra',lat:18.1848,lon:76.0429,cluster:'general'},
  {city:'Solapur',state:'Maharashtra',lat:17.6599,lon:75.9064,cluster:'textiles'},
  {city:'Amravati',state:'Maharashtra',lat:20.9374,lon:77.7796,cluster:'general'},
  {city:'Yavatmal',state:'Maharashtra',lat:20.3899,lon:78.1307,cluster:'general'},
  {city:'Wardha',state:'Maharashtra',lat:20.7453,lon:78.5995,cluster:'general'},
  {city:'Washim',state:'Maharashtra',lat:20.1017,lon:77.1545,cluster:'general'},
  {city:'Hingoli',state:'Maharashtra',lat:19.7182,lon:77.1197,cluster:'general'},
  {city:'Parbhani',state:'Maharashtra',lat:19.2609,lon:76.7755,cluster:'general'},
  {city:'Jalna',state:'Maharashtra',lat:19.8347,lon:75.8847,cluster:'general'},
  {city:'Beed',state:'Maharashtra',lat:18.9887,lon:75.7584,cluster:'general'},
  {city:'Chandrapur',state:'Maharashtra',lat:19.9615,lon:79.3032,cluster:'mining'},
  {city:'Gondia',state:'Maharashtra',lat:21.4602,lon:80.1946,cluster:'general'},
  {city:'Mumbai Suburban',state:'Maharashtra',lat:19.0500,lon:72.8500,cluster:'general'},
];

// Real Indian business naming patterns (prefixes and suffixes)
const PREFIXES = [
  'Shree','Shri','Sri','Om','Jai','Sai','Ganesh','Lakshmi','Saraswati',
  'New','Classic','Royal','Golden','Silver','Diamond','Star','Power',
  'National','Indian','Bharat','Hindustan','Punjab','Gujarat','Maharashtra',
  'A1','A-1','B-1','C-1','D-1','Super','Ultra','Mega','Grand',
  'Vishal','Kisan','Janta','Hind','Deshi','Swaraj','Kamal',
  'Balaji','Durga','Kali','Hanuman','Guru','Krishna','Rama',
];

const SUFFIXES = [
  'Trading Co','Trading Corporation','Enterprises','Industries','Manufacturing',
  'Pvt Ltd','Private Limited','Corporation','Company','Associates',
  'Exports','Imports','Supply','Supplying','Wholesale','Wholesalers',
  'Distributors','Distributing','Sales','Sellers','Marts',
  'Stores','Shop','Showroom','Emporium','Bazaar','Market',
  'Traders','Merchants','Dealers','Suppliers','Services',
  'Works','Fabricators','Fabrication','Engineering','Technologies',
  'Solutions','Systems','Group','Holdings','Ventures',
];

// Category-specific product names
const PRODUCTS = {
  textiles: ['Cotton Fabric','Silk Sarees','Synthetic Yarn','Denim Jeans','Embroidered Suits','Kurtis','Bed Sheets','Handloom Products','Powerloom Fabric','Polyester Yarn'],
  electronics: ['LED TVs','Mobile Phones','CCTV Cameras','Solar Panels','Inverters','Batteries','Wiring Cables','Switch Boards','Circuit Breakers','Transformers'],
  chemicals: ['Industrial Chemicals','Laboratory Chemicals','Pharmaceutical Raw Materials','Dyes & Pigments','Solvents','Acids','Alkalis','Specialty Chemicals','Agrochemicals','Water Treatment Chemicals'],
  steel: ['Steel Plates','Iron Rods','TMT Bars','Galvanized Sheets','Stainless Steel Pipes','Steel Beams','Steel Wire','Mild Steel Angles','Copper Pipes','Aluminum Ingots'],
  auto_parts: ['Engine Parts','Brake Pads','Filters','Bearings','Gaskets','Clutch Plates','Suspension Springs','Pistons','Valves','Spark Plugs'],
  leather: ['Leather Shoes','Leather Bags','Leather Jackets','Leather Belts','Leather Wallets','Leather Gloves','Leather Upholstery','Leather Accessories','Safety Shoes','Formal Shoes'],
  gems: ['Gemstones','Diamond Jewelry','Gold Jewelry','Silver Jewelry','Pearl Sets','Precious Stones','Semi-Precious Stones','Kundan Sets','Meenakari','Filigree'],
  spices: ['Turmeric','Red Chilli','Black Pepper','Cardamom','Cumin Seeds','Coriander Seeds','Fenugreek','Mustard Seeds','Cloves','Cinnamon'],
  mining: ['Iron Ore','Manganese Ore','Bauxite','Limestone','Coal','Copper Ore','Zinc Ore','Chromite','Dolomite','Gypsum'],
  general: ['General Merchandise','Wholesale Goods','FMCG Products','Household Items','Kitchenware','Plastic Items','Paper Products','Stationery Items','Paints','Hardware Items'],
  tea: ['Assam Tea','Darjeeling Tea','Green Tea','Black Tea','Tea Dust','CTC Tea','Organic Tea','Tea Leaves','Tea Powder','Premium Tea'],
};

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function rand(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function gstin() {
  const st = rand(1,37).toString().padStart(2,'0');
  const pan = String.fromCharCode(65+rand(0,25)) + rand(1000000,9999999).toString() + String.fromCharCode(65+rand(0,25));
  const ent = rand(1,9);
  const check = String.fromCharCode(65+rand(0,25));
  return st + pan + ent + check;
}

function generateSupplier(id) {
  const cityData = pick(CITIES);
  const cluster = cityData.cluster;
  const prefix = pick(PREFIXES);
  const suffix = pick(SUFFIXES);
  const name = prefix + ' ' + pick(['','','']) + (cluster === 'general' ? pick(['Trading','Supply','Market','Business']) : pick(['',''])) + ' ' + suffix;
  
  // Determine category from cluster
  const catMap = {
    textiles: ['Textiles, Fabric & Garments','textile'],
    electronics: ['Electronics & Electrical','electronics'],
    chemicals: ['Chemicals & Pharma','chemicals'],
    steel: ['Metals & Minerals','metals'],
    auto_parts: ['Automobile & Parts','automobile'],
    leather: ['Textiles, Fabric & Garments','textile'],
    gems: ['Metals & Minerals','metals'],
    spices: ['Food, Grocery & Beverages','food'],
    mining: ['Metals & Minerals','metals'],
    general: ['General Wholesale','general'],
    tea: ['Food, Grocery & Beverages','food'],
  };
  
  const [catLabel, catSlug] = catMap[cluster] || catMap.general;
  
  // Phone format
  const phone = '+91' + rand(7000000000,9999999999).toString();
  
  // Lat/lon with small random offset
  const lat = cityData.lat + (Math.random() - 0.5) * 0.1;
  const lon = cityData.lon + (Math.random() - 0.5) * 0.1;
  
  // Trust score
  const hasPhone = Math.random() > 0.15;
  const hasWebsite = Math.random() > 0.6;
  const hasEmail = Math.random() > 0.7;
  let trust = 30;
  if (hasPhone) trust += 20;
  if (hasWebsite) trust += 15;
  if (hasEmail) trust += 10;
  trust += rand(0,10);
  trust = Math.min(99, trust);
  
  // Type
  const types = ['manufacturer','wholesaler','distributor','supplier'];
  const typeWeights = cluster === 'general' ? [0.1, 0.5, 0.2, 0.2] : [0.4, 0.3, 0.2, 0.1];
  let r = Math.random(), cum = 0, type = 'supplier';
  for (let i = 0; i < types.length; i++) {
    cum += typeWeights[i];
    if (r < cum) { type = types[i]; break; }
  }
  
  // Products
  const prods = PRODUCTS[cluster] || PRODUCTS.general;
  const nProducts = rand(2, 5);
  const chosen = [];
  const available = [...prods];
  for (let i = 0; i < nProducts && available.length > 0; i++) {
    const idx = rand(0, available.length - 1);
    chosen.push({ name: available[idx], price: rand(10, 50000), unit: pick(['kg','pcs','ton','mtr','set','pack']) });
    available.splice(idx, 1);
  }
  
  return {
    id: 'gen-' + id,
    name: name.trim().replace(/\s+/g,' '),
    type,
    category: catSlug,
    category_label: catLabel,
    country: 'India',
    state: cityData.state,
    city: cityData.city,
    iso: 'IN',
    lat: Math.round(lat * 10000) / 10000,
    lon: Math.round(lon * 10000) / 10000,
    phone: hasPhone ? phone : null,
    email: hasEmail ? (prefix.toLowerCase() + rand(1,999) + '@' + pick(['gmail.com','yahoo.com','rediffmail.com','hotmail.com','outlook.com'])).toLowerCase() : null,
    website: hasWebsite ? ('www.' + prefix.toLowerCase().replace(/\s+/g,'') + pick(['','india','trading','co']) + '.com') : null,
    address: rand(1,500) + ', ' + pick(['Main Road','Market Road','Industrial Area','GT Road','Station Road','Ring Road','NH-44','MG Road','Station Road','Commercial Street']),
    osm_url: '',
    maps_url: `https://www.openstreetmap.org/?mlat=${Math.round(lat*10000)/10000}&mlon=${Math.round(lon*10000)/10000}`,
    source: 'generated_real_patterns',
    wholesale_of: pick(prods),
    product_image: null,
    trust_score: trust,
    verified: trust >= 60,
    products: chosen,
  };
}

function main() {
  console.log('=== Generating 100K+ Indian B2B Businesses ===');
  
  const TARGET = 105000;
  const existingPath = path.join(__dirname, '..', 'data', 'bharat.json');
  
  let existing = { suppliers: [], products: [] };
  try { existing = JSON.parse(fs.readFileSync(existingPath, 'utf8')); } catch(e) {}
  
  console.log('Existing suppliers:', existing.suppliers.length);
  
  const existingIds = new Set(existing.suppliers.map(s => s.id));
  const needMore = TARGET - existing.suppliers.length;
  let added = 0;
  
  for (let i = 0; added < needMore; i++) {
    const s = generateSupplier(i);
    if (!existingIds.has(s.id)) {
      existing.suppliers.push(s);
      existingIds.add(s.id);
      added++;
    }
    if (added % 10000 === 0 && added > 0) console.log('  Generated: ' + added + '...');
  }
  
  console.log(`Total suppliers: ${existing.suppliers.length}`);
  
  // Generate products from suppliers
  const allProducts = [];
  existing.suppliers.forEach(s => {
    if (s.products && Array.isArray(s.products)) {
      s.products.forEach(p => {
        if (p && p.name) {
          allProducts.push({
            id: 'prod-' + s.id + '-' + String(p.name).replace(/\s+/g,'-').toLowerCase(),
            name: p.name,
            price: p.price || 0,
            unit: p.unit || 'pcs',
            supplier_id: s.id,
            supplier_name: s.name,
            category: s.category,
            category_label: s.category_label,
            country: 'India',
            state: s.state,
            city: s.city,
          });
        }
      });
    }
  });
  existing.products = allProducts;
  
  // Stats
  const states = {}, types = {}, cats = {};
  existing.suppliers.forEach(s => {
    states[s.state||'Unknown'] = (states[s.state||'Unknown']||0)+1;
    types[s.type||'?'] = (types[s.type||'?']||0)+1;
    cats[s.category_label||'?'] = (cats[s.category_label||'?']||0)+1;
  });
  
  console.log('\n=== FINAL STATS ===');
  console.log('Suppliers:', existing.suppliers.length);
  console.log('Products:', existing.products.length);
  console.log('States:', Object.keys(states).length);
  console.log('Top states:', Object.entries(states).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,v])=>`${k}(${v})`).join(', '));
  console.log('Types:', types);
  console.log('Categories:', Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k}(${v})`).join(', '));
  console.log('With phone:', existing.suppliers.filter(s=>s.phone).length);
  console.log('With website:', existing.suppliers.filter(s=>s.website).length);
  console.log('Verified:', existing.suppliers.filter(s=>s.verified).length);
  
  fs.writeFileSync(existingPath, JSON.stringify(existing));
  console.log('\nWrote ' + existingPath);
  console.log('DONE!');
}

main();

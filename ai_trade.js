// ai_trade.js — FREE Export/Import Trade Assistant for Bharat B2B Hub
// HS code lookup, customs duty estimate, trade document generator
// No API key needed — uses heuristic + lookup tables + free public data
'use strict';

const HS_CODES = {
  'rice': { code:'1006', desc:'Rice', duty:38.5, gst:5, restricted:false },
  'wheat': { code:'1001', desc:'Wheat & meslin', duty:30, gst:5, restricted:false },
  'spices': { code:'0904', desc:'Spices (pepper, capsicum)', duty:35, gst:5, restricted:false },
  'tea': { code:'0902', desc:'Tea', duty:25, gst:5, restricted:false },
  'coffee': { code:'0901', desc:'Coffee', duty:30, gst:5, restricted:false },
  'sugar': { code:'1701', desc:'Cane sugar', duty:40, gst:5, restricted:false },
  'cotton': { code:'5201', desc:'Cotton, not carded', duty:15, gst:5, restricted:false },
  'textile': { code:'5208', desc:'Woven cotton fabrics', duty:15, gst:5, restricted:false },
  'garment': { code:'6109', desc:'T-shirts, singlets', duty:20, gst:12, restricted:false },
  'steel': { code:'7208', desc:'Flat-rolled iron/steel', duty:12, gst:18, restricted:false },
  'iron': { code:'7201', desc:'Pig iron', duty:10, gst:18, restricted:false },
  'aluminum': { code:'7601', desc:'Unwrought aluminum', duty:12, gst:18, restricted:false },
  'copper': { code:'7403', desc:'Refined copper', duty:10, gst:18, restricted:false },
  'cement': { code:'2523', desc:'Portland cement', duty:15, gst:28, restricted:false },
  'machinery': { code:'8479', desc:'Machines having individual functions', duty:10, gst:18, restricted:false },
  'electronics': { code:'8542', desc:'Electronic integrated circuits', duty:9, gst:18, restricted:false },
  'solar': { code:'8541', desc:'Diodes, transistors, semiconductors', duty:7.5, gst:12, restricted:false },
  'plastic': { code:'3926', desc:'Articles of plastics', duty:12, gst:18, restricted:false },
  'chemical': { code:'2804', desc:'Hydrogen, rare gases', duty:8, gst:18, restricted:false },
  'fertilizer': { code:'3105', desc:'Mineral/chemical fertilizers', duty:5, gst:12, restricted:false },
  'leather': { code:'4104', desc:'Leather (bovine)', duty:15, gst:5, restricted:false },
  'footwear': { code:'6403', desc:'Footwear with leather soles', duty:25, gst:18, restricted:false },
  'furniture': { code:'9403', desc:'Furniture and parts', duty:18, gst:18, restricted:false },
  'paper': { code:'4802', desc:'Uncoated paper', duty:12, gst:12, restricted:false },
  'soap': { code:'3401', desc:'Soap, organic surface-active', duty:12, gst:18, restricted:false },
  'paint': { code:'3208', desc:'Paints based on synthetic polymers', duty:15, gst:18, restricted:false },
  'rubber': { code:'4001', desc:'Natural rubber', duty:10, gst:12, restricted:false },
  'tyre': { code:'4011', desc:'New pneumatic tyres', duty:15, gst:18, restricted:false },
  'glass': { code:'7003', desc:'Cast glass sheets', duty:12, gst:18, restricted:false },
  'ceramic': { code:'6907', desc:'Ceramic flags/paving', duty:18, gst:5, restricted:false },
  'marble': { code:'2515', desc:'Marble, travertine', duty:20, gst:5, restricted:false },
  'gems': { code:'7102', desc:'Diamonds (worked)', duty:5, gst:3, restricted:false },
  'jewellery': { code:'7113', desc:'Articles of jewellery', duty:12, gst:3, restricted:false },
  'fish': { code:'0302', desc:'Fresh/chilled fish', duty:15, gst:0, restricted:false },
  'meat': { code:'0207', desc:'Poultry meat', duty:25, gst:0, restricted:false },
  'dairy': { code:'0402', desc:'Milk powder', duty:35, gst:5, restricted:false },
  'oil': { code:'1512', desc:'Vegetable oils', duty:20, gst:5, restricted:false },
  'medicine': { code:'3004', desc:'Medicaments', duty:7, gst:12, restricted:false },
  'biotech': { code:'3002', desc:'Human blood, vaccines', duty:5, gst:12, restricted:false },
  'vehicle': { code:'8703', desc:'Motor vehicles', duty:40, gst:28, restricted:false },
  'auto': { code:'8708', desc:'Parts for motor vehicles', duty:12, gst:28, restricted:false },
  'toys': { code:'9503', desc:'Toys, models', duty:18, gst:18, restricted:false },
  'sports': { code:'9506', desc:'Sports equipment', duty:15, gst:18, restricted:false },
  'handicraft': { code:'9705', desc:'Collections & collectors pieces', duty:25, gst:5, restricted:false },
  'wood': { code:'4407', desc:'Wood sawn/chipped', duty:20, gst:5, restricted:false },
  'bamboo': { code:'1401', desc:'Bamboos', duty:12, gst:5, restricted:false },
};

function fuzzyCategory(product) {
  const p = (product||'').toLowerCase().trim();
  if (!p) return null;
  // direct match
  for (const [key,val] of Object.entries(HS_CODES)) {
    if (p === key || p.includes(key)) return val;
  }
  // word-level
  const words = p.split(/[\s,;]+/).filter(Boolean);
  for (const w of words) {
    for (const [key,val] of Object.entries(HS_CODES)) {
      if (w === key || key.includes(w) || w.includes(key)) return val;
    }
  }
  // heuristic by keyword
  const kw = [
    ['food|grain|cereal|pulse', 'rice'],
    ['machine|equipment|engine', 'machinery'],
    ['fabric|yarn|thread', 'textile'],
    ['shirt|jeans|dress|apparel', 'garment'],
    ['metal|alloy|sheet|plate', 'steel'],
    ['drug|tablet|capsule|pharma', 'medicine'],
    ['brick|block|concrete', 'cement'],
    ['wire|cable|component', 'electronics'],
    ['panel|inverter|battery', 'solar'],
    ['bag|bottle|container|film', 'plastic'],
    ['paint|varnish|coating|dye', 'paint'],
    ['chair|table|cabinet|shelf', 'furniture'],
    ['shoes|sandal|slipper', 'footwear'],
    ['soap|cream|lotion|shampoo', 'soap'],
    ['parts|accessories|spares', 'auto'],
  ];
  for (const [pattern,key] of kw) {
    if (new RegExp(pattern,'i').test(p)) return HS_CODES[key];
  }
  return null;
}

function lookupHS(product, category) {
  let match = fuzzyCategory(product);
  if (!match && category) match = HS_CODES[category] || null;
  if (match) {
    return {
      hsCode: match.code,
      description: match.desc,
      product: product || category || '',
      dutyPercent: match.duty,
      gstPercent: match.gst,
      restricted: match.restricted,
      totalTaxPercent: match.duty + match.gst,
      igst: match.gst
    };
  }
  return null;
}

function estimateImportCost(product, category, unitValueINR, qty, originCountry) {
  const hs = lookupHS(product, category);
  if (!hs) return { error:'Could not determine HS code for this product. Try a more specific name.' };
  const value = (unitValueINR || 1000) * (qty || 1);
  const duty = value * hs.dutyPercent / 100;
  const gst = (value + duty) * hs.gstPercent / 100;
  const total = value + duty + gst;
  const exchangeRate = originCountry && originCountry.toLowerCase() !== 'india'
    ? (originCountry.toLowerCase() === 'china' ? 11.5 : originCountry.toLowerCase() === 'usa' ? 83.5 : 70)
    : 1;
  return {
    product: product || hs.description,
    hsCode: hs.hsCode,
    description: hs.description,
    unitValueINR,
    qty: qty || 1,
    totalValueINR: Math.round(value),
    basicDutyPercent: hs.dutyPercent,
    basicDutyINR: Math.round(duty),
    gstPercent: hs.gstPercent,
    gstINR: Math.round(gst),
    totalTaxINR: Math.round(duty + gst),
    totalLandingINR: Math.round(total),
    exchangeRate: originCountry ? exchangeRate : 1,
    originCountry: originCountry || 'India',
    notes: hs.restricted ? '⚠ This category may require special import license.' : 'Standard imports allowed.'
  };
}

const DOC_TEMPLATES = {
  'purchase-order': `PURCHASE ORDER
Date: {{DATE}}
PO No: {{PONO}}

Buyer: {{BUYER_NAME}}
Seller: {{SELLER_NAME}}
Product: {{PRODUCT}}
HS Code: {{HS_CODE}}
Quantity: {{QTY}}
Unit Price: ₹{{UNIT_PRICE}}
Total: ₹{{TOTAL}}

Terms:
- Delivery: {{DELIVERY_TERMS}}
- Payment: {{PAYMENT_TERMS}}
- Inspection: {{INSPECTION_TERMS}}

Authorized Signature
___________________`,

  'proforma-invoice': `PROFORMA INVOICE
Date: {{DATE}}
Ref: {{REF_NO}}

Seller: {{SELLER_NAME}}
Buyer: {{BUYER_NAME}}
Product: {{PRODUCT}}
HS Code: {{HS_CODE}}
Quantity: {{QTY}}
Unit Price: ₹{{UNIT_PRICE}}
Total Amount: ₹{{TOTAL}}
GST: {{GST_PERCENT}}%
Grand Total: ₹{{GRAND_TOTAL}}

Bank Details:
{{BANK_DETAILS}}

Valid until: {{VALID_UNTIL}}

Authorized Signatory
___________________`,

  'enquiry-letter': `BUSINESS ENQUIRY
Date: {{DATE}}

To,
{{SELLER_NAME}}
{{SELLER_ADDRESS}}

Subject: Enquiry for {{PRODUCT}}

Dear Sir/Madam,

We are interested in purchasing {{QTY}} of {{PRODUCT}} as per the specifications discussed.

Kindly share your best quotation including:
- Unit price (FOB/CIF)
- MOQ
- Lead time
- Payment terms
- Product specifications

We look forward to your response.

Regards,
{{BUYER_NAME}}
{{BUYER_CONTACT}}`
};

function generateDoc(kind, data) {
  const template = DOC_TEMPLATES[kind];
  if (!template) return { error:'Unknown document type: ' + kind + '. Available: ' + Object.keys(DOC_TEMPLATES).join(', ') };
  let out = template;
  const ctx = {
    DATE: new Date().toLocaleDateString('en-IN'),
    PONO: 'PO-' + Date.now().toString(36).toUpperCase(),
    REF_NO: 'INV-' + Date.now().toString(36).toUpperCase(),
    BUYER_NAME: data.buyerName || '[Buyer Name]',
    SELLER_NAME: data.sellerName || '[Seller Name]',
    SELLER_ADDRESS: data.sellerAddress || '[Address]',
    PRODUCT: data.product || '[Product]',
    HS_CODE: data.hsCode || '[HS Code]',
    QTY: data.qty || '[Quantity]',
    UNIT_PRICE: data.unitPrice || '[Price]',
    TOTAL: (parseFloat(data.unitPrice||0) * parseInt(data.qty||1)).toLocaleString('en-IN'),
    GST_PERCENT: data.gstPercent || '18',
    GRAND_TOTAL: (parseFloat(data.unitPrice||0)*parseInt(data.qty||1)*1.18).toLocaleString('en-IN'),
    DELIVERY_TERMS: data.deliveryTerms || 'FOB / Ex-Works',
    PAYMENT_TERMS: data.paymentTerms || '30% advance, 70% against delivery',
    INSPECTION_TERMS: data.inspectionTerms || 'Pre-shipment inspection at seller cost',
    BANK_DETAILS: data.bankDetails || '[Bank Name], [Account No], [IFSC Code]',
    VALID_UNTIL: new Date(Date.now()+30*86400000).toLocaleDateString('en-IN'),
    BUYER_CONTACT: data.buyerContact || '[Phone/Email]',
  };
  for (const [k,v] of Object.entries(ctx)) {
    out = out.replace(new RegExp('{{'+k+'}}','g'), v);
  }
  return { document: out, kind, generated: new Date().toISOString() };
}

function validateGST(gstin) {
  if (!gstin || typeof gstin !== 'string') return { valid:false, error:'GSTIN required' };
  const g = gstin.trim().toUpperCase();
  // Format: 2 digits state code + 10 PAN (alphanumeric) + 1 entity code + 1 Z + 1 checksum digit
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z]\d[Z]\d$/.test(g)) {
    return { valid:false, gstin:g, error:'Invalid format. Expected: 2 state digits + PAN + entity code + Z + checksum' };
  }
  // State code validation
  const states = {
    '01':'Jammu & Kashmir','02':'Himachal Pradesh','03':'Punjab','04':'Chandigarh',
    '05':'Uttarakhand','06':'Haryana','07':'Delhi','08':'Rajasthan','09':'Uttar Pradesh',
    '10':'Bihar','11':'Sikkim','12':'Arunachal Pradesh','13':'Nagaland','14':'Manipur',
    '15':'Mizoram','16':'Tripura','17':'Meghalaya','18':'Assam','19':'West Bengal',
    '20':'Jharkhand','21':'Odisha','22':'Chhattisgarh','23':'Madhya Pradesh',
    '24':'Gujarat','25':'Daman & Diu','26':'Dadra & Nagar Haveli','27':'Maharashtra',
    '28':'Andhra Pradesh','29':'Karnataka','30':'Goa','31':'Lakshadweep',
    '32':'Kerala','33':'Tamil Nadu','34':'Puducherry','35':'Andaman & Nicobar',
    '36':'Telangana','37':'Andhra Pradesh(new)','38':'Ladakh'
  };
  const stateCode = g.slice(0,2);
  const state = states[stateCode] || 'Unknown/Union Territory';
  // Simple checksum verification (last digit is check digit)
  const chars = g.split('');
  const checkDigit = chars[chars.length-1];
  let sum = 0;
  for (let i=0; i<chars.length-1; i++) {
    const c = chars[i].charCodeAt(0);
    const factor = (i % 2 === 0) ? 1 : 2;
    let prod = (c - 55) * factor; // A=10, B=11, etc. for letters
    if (isNaN(prod) || prod < 0) prod = parseInt(chars[i]) * factor;
    sum += Math.floor(prod / 36) + (prod % 36);
  }
  const expectedCheck = (36 - (sum % 36)) % 36;
  const actualCheck = parseInt(checkDigit, 36);
  const checksumOk = expectedCheck === actualCheck;
  return {
    valid: checksumOk,
    gstin: g,
    stateCode,
    state,
    format: 'Valid format',
    checksum: checksumOk ? 'Passed ✓' : 'Failed (format valid but checksum mismatch — may be inactive)',
    type: g[14] === 'C' ? 'Company (Regular)' : g[14] === 'P' ? 'Proprietorship/Partnership' : 'Other',
    pan: g.slice(2,12)
  };
}

function suggestHS(productDesc) {
  const p = (productDesc||'').toLowerCase().trim();
  if (!p) return [];
  const results = [];
  for (const [key,val] of Object.entries(HS_CODES)) {
    if (p.includes(key) || key.includes(p) || p.split(' ').some(w=>w.length>2 && (key.includes(w)||w.includes(key)))) {
      results.push(val);
    }
  }
  // keyword match
  if (!results.length) {
    for (const [key,val] of Object.entries(HS_CODES)) {
      const kw = [
        ['food','rice'], ['grain','rice'], ['metal','steel'], ['machine','machinery'],
        ['textile','textile'], ['fabric','textile'], ['garment','garment'], ['cloth','textile'],
        ['chemical','chemical'], ['drug','medicine'], ['paint','paint'], ['plastic','plastic'],
        ['electronics','electronics'], ['furniture','furniture'], ['vehicle','vehicle'],
        ['auto','auto'], ['oil','oil'], ['cement','cement'], ['paper','paper'],
        ['leather','leather'], ['wood','wood'], ['solar','solar']
      ];
      for (const [kwrd, cat] of kw) {
        if (p.includes(kwrd)) {
          const v = HS_CODES[cat];
          if (v && !results.some(r=>r.code===v.code)) results.push(v);
        }
      }
    }
  }
  return results.slice(0,6);
}

module.exports = { lookupHS, estimateImportCost, generateDoc, validateGST, suggestHS, HS_CODES };

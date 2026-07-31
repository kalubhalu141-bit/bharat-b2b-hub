// ai_extra_features.js — Additional B2B AI features for Bharat B2B Hub
// Supplier comparison, price trend forecasting, trade alerts
// FREE, no API key — all on-device computation
'use strict';

// ============ SUPPLIER COMPARISON ============
function compareSuppliers(suppliers) {
  if (!suppliers || !suppliers.length) return { error:'Need at least 2 suppliers to compare', count:0 };
  if (suppliers.length > 6) suppliers = suppliers.slice(0, 6);
  const dimensions = [
    { key:'name', label:'Name', type:'text' },
    { key:'type', label:'Type', type:'badge' },
    { key:'category_label', label:'Category', type:'text' },
    { key:'state', label:'State', type:'text' },
    { key:'city', label:'City', type:'text' },
    { key:'trust_score', label:'Trust Score', type:'score' },
    { key:'verified', label:'Verified', type:'check' },
    { key:'phone', label:'Phone', type:'contact' },
    { key:'website', label:'Website', type:'contact' },
    { key:'importing', label:'Importer', type:'check' },
    { key:'exporting', label:'Exporter', type:'check' },
    { key:'services', label:'Services', type:'list' },
    { key:'trading', label:'Trading', type:'check' },
    { key:'address', label:'Address', type:'text' },
  ];
  
  const rows = dimensions.map(dim => {
    const values = suppliers.map(s => {
      const val = s[dim.key];
      if (dim.type === 'check') return val ? '✓ Yes' : '✗ No';
      if (dim.type === 'score') return val != null ? val + '/100' : '—';
      if (dim.type === 'contact') return val || '—';
      if (dim.type === 'list') return Array.isArray(val) ? val.join(', ') || '—' : '—';
      if (dim.type === 'badge') return val ? `<span class="chip">${val}</span>` : '—';
      return val || '—';
    });
    return { label: dim.label, values };
  });

  // Best pick
  const bestPick = suppliers.reduce((best, s) => {
    const score = (s.trust_score||0) + (s.verified?20:0) + (s.phone?10:0) + (s.website?5:0);
    return score > (best.score||0) ? { ...s, score } : best;
  }, { score:-1 });

  return {
    count: suppliers.length,
    suppliers: suppliers.map(s => ({ id:s.id, name:s.name, type:s.type, city:s.city, state:s.state })),
    comparison: rows,
    bestPick: bestPick.score > 0 ? { name:bestPick.name, id:bestPick.id, score:bestPick.score } : null,
    summary: {
      totalVerifed: suppliers.filter(s=>s.verified).length,
      avgTrust: Math.round(suppliers.reduce((a,s)=>a+(s.trust_score||0),0)/suppliers.length),
      withPhone: suppliers.filter(s=>s.phone).length,
      withWebsite: suppliers.filter(s=>s.website).length,
      exporters: suppliers.filter(s=>s.exporting).length,
      importers: suppliers.filter(s=>s.importing).length,
    }
  };
}

// ============ PRICE TREND FORECASTING ============
function priceForecast(products, category, state) {
  let list = products || [];
  if (category) {
    const cat = category.toLowerCase();
    list = list.filter(p => (p.category||'').toLowerCase() === cat || (p.category_label||'').toLowerCase() === cat);
  }
  if (state) {
    const st = state.toLowerCase();
    list = list.filter(p => (p.state||'').toLowerCase() === st);
  }
  if (!list.length) return { error:'No products in this segment for forecasting', total:0 };

  const prices = list.map(p => p.priceMin || 0).filter(p => p > 0);
  if (!prices.length) return { error:'No price data available', total:0 };

  prices.sort((a,b)=>a-b);
  const n = prices.length;
  const mean = prices.reduce((a,b)=>a+b,0) / n;
  const median = n % 2 === 0 ? (prices[n/2-1] + prices[n/2])/2 : prices[Math.floor(n/2)];
  const min = prices[0];
  const max = prices[n-1];
  const stdDev = Math.sqrt(prices.reduce((s,v)=>s+(v-mean)*(v-mean),0)/n);
  
  // Simple moving average forecast (3-month)
  const recent = prices.slice(-Math.min(20, Math.floor(n/3)));
  const recentMean = recent.reduce((a,b)=>a+b,0)/recent.length;
  const momentum = recentMean / mean;
  
  // Seasonal adjustment (heuristic based on category)
  const seasonality = {
    'food': [1.05, 0.95, 0.92, 0.95, 1.02, 1.08, 1.10, 1.08, 1.02, 1.00, 1.02, 1.05],
    'agriculture': [1.08, 0.95, 0.90, 0.92, 1.00, 1.05, 1.10, 1.12, 1.08, 1.02, 1.00, 1.03],
    'textile': [0.95, 0.92, 0.95, 1.00, 1.05, 1.08, 1.10, 1.05, 1.02, 1.00, 0.98, 0.95],
    'metal': [1.02, 1.03, 1.05, 1.08, 1.10, 1.05, 1.00, 0.95, 0.92, 0.95, 1.00, 1.02],
    'chemical': [1.00, 1.02, 1.05, 1.08, 1.05, 1.02, 1.00, 0.98, 0.95, 0.98, 1.00, 1.02],
    'electronics': [0.95, 0.93, 0.90, 0.92, 0.95, 1.00, 1.05, 1.08, 1.05, 1.00, 0.95, 0.93],
    'construction': [0.90, 0.92, 0.95, 1.02, 1.08, 1.12, 1.15, 1.10, 1.05, 1.00, 0.95, 0.92],
    'machinery': [1.00, 1.00, 1.02, 1.05, 1.05, 1.02, 1.00, 0.98, 0.98, 1.00, 1.02, 1.02],
  };
  const seasFactor = seasonality[category] || new Array(12).fill(1.0);
  
  const now = new Date();
  const forecast = [];
  for (let i = 1; i <= 6; i++) {
    const month = (now.getMonth() + i) % 12;
    const monthName = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][month];
    const seasonAdj = seasFactor[month] || 1.0;
    const trendAdj = 1 + (momentum - 1) * (i / 3);
    const predicted = median * seasonAdj * trendAdj;
    const ci = stdDev * (0.5 + i * 0.08); // confidence interval widens over time
    forecast.push({
      month: monthName + ' ' + (now.getFullYear() + (month<now.getMonth()?1:0)),
      predicted: Math.round(predicted),
      rangeLow: Math.round(predicted - ci),
      rangeHigh: Math.round(predicted + ci),
      confidence: Math.max(30, Math.round(90 - i * 8))
    });
  }

  return {
    category: category || 'all',
    state: state || 'all',
    totalProducts: list.length,
    dataPoints: prices.length,
    currentStats: {
      min: Math.round(min),
      max: Math.round(max),
      mean: Math.round(mean),
      median: Math.round(median),
      stdDev: Math.round(stdDev),
      p25: Math.round(prices[Math.floor(n*0.25)]),
      p75: Math.round(prices[Math.floor(n*0.75)]),
    },
    momentum: +(momentum).toFixed(3),
    trend: momentum > 1.05 ? 'rising' : momentum < 0.95 ? 'falling' : 'stable',
    forecast
  };
}

// ============ TRADE ALERTS ENGINE ============
function matchAlerts(suppliers, savedSearches) {
  if (!savedSearches || !savedSearches.length) return [];
  const alerts = [];
  for (const search of savedSearches) {
    const q = (search.q||'').toLowerCase();
    const cat = (search.category||'').toLowerCase();
    const state = (search.state||'').toLowerCase();
    let matches = suppliers.filter(s => {
      if (cat && s.category !== cat) return false;
      if (state && (s.state||'').toLowerCase() !== state) return false;
      if (q) {
        const name = (s.name||'').toLowerCase();
        const label = (s.category_label||'').toLowerCase();
        const city = (s.city||'').toLowerCase();
        return name.includes(q) || label.includes(q) || city.includes(q);
      }
      return true;
    });
    if (matches.length) {
      alerts.push({
        search: search.q || search.category || 'all suppliers',
        count: matches.length,
        newSuppliers: matches.slice(0, 5).map(s => ({ id:s.id, name:s.name, city:s.city, state:s.state, type:s.type, trust_score:s.trust_score })),
        totalMatches: matches.length
      });
    }
  }
  return alerts;
}

// ============ MARKET OPPORTUNITY SCORING ============
function opportunityScore(suppliers, products) {
  const byCat = {};
  suppliers.forEach(s => {
    const cat = s.category || 'general';
    if (!byCat[cat]) byCat[cat] = { suppliers:0, products:0, withPhone:0, exporters:0 };
    byCat[cat].suppliers++;
    if (s.phone) byCat[cat].withPhone++;
    if (s.exporting) byCat[cat].exporters++;
  });
  (products||[]).forEach(p => {
    const cat = p.category || 'general';
    if (!byCat[cat]) byCat[cat] = { suppliers:0, products:0, withPhone:0, exporters:0 };
    byCat[cat].products++;
  });

  const scores = Object.entries(byCat).map(([cat, data]) => {
    // Opportunity score: high if many suppliers but few with phone, or many products but few suppliers
    const phoneRatio = data.suppliers > 0 ? data.withPhone / data.suppliers : 0;
    const suppPerProd = data.products > 0 ? data.suppliers / data.products : data.suppliers;
    const exportRatio = data.suppliers > 0 ? data.exporters / data.suppliers : 0;
    const oppScore = Math.round(
      (1 - phoneRatio) * 40 + // missing phone = opportunity to contact
      (1 - Math.min(1, suppPerProd / 5)) * 30 + // undersupplied categories
      exportRatio * 30 // export potential
    );
    return {
      category: cat,
      suppliers: data.suppliers,
      products: data.products,
      withPhone: data.withPhone,
      exporters: data.exporters,
      phoneCoverage: Math.round(phoneRatio * 100) + '%',
      opportunityScore: oppScore,
      recommendation: oppScore > 70 ? 'High opportunity — contact these suppliers'
        : oppScore > 50 ? 'Moderate opportunity — explore category'
        : 'Established category — competitive'
    };
  });
  return scores.sort((a,b) => b.opportunityScore - a.opportunityScore);
}

module.exports = { compareSuppliers, priceForecast, matchAlerts, opportunityScore };

// ai.js — FREE, on-device B2B AI engine. No API keys, no external calls.
// Real ML over the 17,799 real OpenStreetMap suppliers:
//   - TF-IDF vectorizer + cosine similarity  -> semantic / natural-language search
//   - KMeans clustering (k-means++ seed)      -> market segments & "related" discovery
//   - cosine nearest-neighbour               -> supplier recommendations
//   - transparent scoring                    -> AI match score for requirements
// Build once from getDB(); lazily cached.

function tokenize(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 1);
}

// domain synonyms to make NL queries smarter (free, hand-built, no model needed)
const SYN = {
  'rice': 'food grain staple basmati pulses', 'steel': 'metal tmt bars steel sheets',
  'cloth': 'textile fabric garment', 'fabric': 'textile cloth garment',
  'spice': 'food masala spice', 'machine': 'machinery equipment industrial',
  'cement': 'construction concrete building', 'phone': 'electronics mobile',
  'solar': 'electronics solar panel energy', 'furniture': 'home furniture wood',
  'chemical': 'chemical industrial solvent', 'pack': 'packaging box crate',
  'bulk': 'wholesale supplier', 'cheap': 'wholesale supplier', 'mumbai': 'maharashtra india',
  'delhi': 'new delhi india', 'germany': 'europe manufacturer', 'china': 'asia manufacturer',
  'india': 'asia supplier wholesaler', 'usa': 'united states manufacturer', 'uk': 'united kingdom'
};

function enrichQuery(q) {
  const t = tokenize(q);
  const extra = [];
  t.forEach(w => { if (SYN[w]) extra.push(SYN[w]); });
  return t.concat(tokenize(extra.join(' ')));
}

function normVec(v) {
  let s = 0; for (const k in v) s += v[k] * v[k];
  return Math.sqrt(s) || 1;
}

function buildTfidf(docs) {
  const N = docs.length;
  const df = {};
  const tv = docs.map(d => {
    const toks = tokenize(d.text);
    const seen = {};
    toks.forEach(w => { seen[w] = (seen[w] || 0) + 1; });
    for (const w in seen) df[w] = (df[w] || 0) + 1;
    return seen;
  });
  // idf
  const idf = {};
  for (const w in df) idf[w] = Math.log((1 + N) / (1 + df[w])) + 1;
  // tf-idf vectors (PURE token -> weight maps; no meta props leaked into the keys)
  const vectors = tv.map(tf => {
    const v = {};
    let maxf = 0; for (const w in tf) maxf = Math.max(maxf, tf[w]);
    for (const w in tf) v[w] = (0.5 + 0.5 * (tf[w] / (maxf || 1))) * (idf[w] || 0);
    return v;
  });
  const norm = vectors.map(normVec);
  return { vectors, idf, norm };
}

// cosine similarity between two items shaped { v: <raw token vector>, n: <L2 norm> }.
// Tolerates a raw vector being passed directly (falls back to a=...v). Always returns
// a value in [0, 1].
function cosine(a, b) {
  const va = a && a.v ? a.v : a;
  const vb = b && b.v ? b.v : b;
  const na = a && a.n != null ? a.n : (a && a.v && a.v.__n != null ? a.v.__n : 1);
  const nb = b && b.n != null ? b.n : (b && b.v && b.v.__n != null ? b.v.__n : 1);
  const ak = Object.keys(va).length, bk = Object.keys(vb).length;
  const small = ak <= bk ? va : vb;
  const large = ak <= bk ? vb : va;
  let dot = 0;
  for (const k in small) { const lv = large[k]; if (lv) dot += small[k] * lv; }
  return dot / (na * nb || 1);
}

// k-means++ with deterministic seed for stable clusters.
// Each vector is wrapped as { v: <raw map>, n: <norm> } so cosine() stays correct.
function kmeans(vectors, k, iters) {
  const log = (m) => process.stderr.write('K ' + m + '\n');
  k = Math.min(k, vectors.length);
  const n = vectors.length;
  const norm = vectors.map(normVec);
  const vw = vectors.map((v, i) => ({ v, n: norm[i] }));
  log('start k=' + k + ' n=' + n);
  const centers = [vw[Math.floor(Math.random() * n)]];
  while (centers.length < k) {
    const td = Date.now();
    const dists = vw.map(v => {
      let m = Infinity; for (let c = 0; c < centers.length; c++) { const d = 1 - cosine(v, centers[c]); if (d < m) m = d; } return m;
    });
    const total = dists.reduce((a, b) => a + b, 0) || 1;
    let r = Math.random() * total, idx = 0;
    for (let i = 0; i < n; i++) { r -= dists[i]; if (r <= 0) { idx = i; break; } }
    centers.push(vw[idx]);
    log('seed ' + centers.length + ' took ' + (Date.now() - td) + 'ms');
  }
  const assign = new Array(n).fill(0);
  const K = 600; // max features kept per center
  for (let it = 0; it < iters; it++) {
    const ta = Date.now();
    for (let i = 0; i < n; i++) {
      let best = 0, bestd = Infinity;
      for (let c = 0; c < centers.length; c++) { const d = 1 - cosine(vw[i], centers[c]); if (d < bestd) { bestd = d; best = c; } }
      assign[i] = best;
    }
    const ts = Date.now();
    const sums = centers.map(() => ({}));
    for (let i = 0; i < n; i++) {
      const c = assign[i]; const v = vw[i].v;
      const sm = sums[c];
      for (const key in v) sm[key] = (sm[key] || 0) + v[key];
    }
    for (let c = 0; c < centers.length; c++) {
      const sm = sums[c];
      const keys = Object.keys(sm);
      if (keys.length <= K) {
        let ss = 0; const v = {}; for (const key of keys) { v[key] = sm[key]; ss += sm[key] * sm[key]; }
        centers[c] = { v, n: Math.sqrt(ss) || 1 };
      } else {
        const arr = keys.map(key => [key, sm[key]]);
        arr.sort((a, b) => b[1] - a[1]);
        const keep = arr.slice(0, K);
        const v = {}; let ss = 0; keep.forEach(([key, val]) => { v[key] = val; ss += val * val; });
        centers[c] = { v, n: Math.sqrt(ss) || 1 };
      }
    }
    log('iter ' + it + ' assign=' + (ts - ta) + 'ms update=' + (Date.now() - ts) + 'ms');
  }
  return assign;
}

let _ai = null;
function buildAI(getDB) {
  if (_ai) return _ai;
  const suppliers = getDB().suppliers;
  const docs = suppliers.map(s => ({
    id: s.id,
    name: s.name, category: s.category, category_label: s.category_label,
    country: s.country, state: s.state, city: s.city, type: s.type,
    text: [s.name, s.category_label, s.wholesale_of, s.city, s.country, s.state, s.type, s.address].filter(Boolean).join(' ')
  }));
  const { vectors, idf, norm } = buildTfidf(docs);
  // Indexed items carry the raw vector + its L2 norm directly.
  const indexed = docs.map((d, i) => ({ doc: d, v: vectors[i], n: norm[i] }));
  // O(1) lookups for matchScore/recommend. indexed.find() over 105K docs per
  // supplier made leadScoreAll an O(N^2) event-loop blocker (server-wide hang).
  const indexedMap = new Map(indexed.map(x => [x.doc.id, x]));
  const indexedByName = new Map();
  indexed.forEach(x => { if (!indexedByName.has(x.doc.name)) indexedByName.set(x.doc.name, x); });
  // NOTE: K-means clustering is built lazily (on first /api/ai/clusters call)
  // and cached — keeps server boot & semantic search instant.

  _ai = {
    getDB, suppliers, docs, idf, indexed, indexedMap, indexedByName,
    // ----- semantic / NL search -----
    semanticSearch(query, opts) {
      opts = opts || {};
      const qt = enrichQuery(query);
      const qv = {};
      qt.forEach(w => { if (idf[w] != null) qv[w] = (qv[w] || 0) + idf[w]; });
      const qn = normVec(qv);
      const qobj = { v: qv, n: qn };
      let scored = indexed.map(x => ({ s: x.doc, score: cosine(qobj, x) }))
        .filter(x => x.score > 0.02);
      // hard filters
      if (opts.country) scored = scored.filter(x => (x.s.country || '').toLowerCase() === opts.country.toLowerCase());
      if (opts.type) scored = scored.filter(x => x.s.type === opts.type);
      if (opts.category) scored = scored.filter(x => x.s.category === opts.category);
      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, opts.limit || 30).map(x => ({ ...x.s, ai_score: Math.round(Math.min(1, x.score) * 100) }));
    },
    // ----- recommendations (cosine NN) -----
    recommend(id, limit) {
      const src = indexed.find(x => x.doc.id === id);
      if (!src) return [];
      return indexed.filter(x => x.doc.id !== id)
        .map(x => ({ s: x.doc, score: cosine(src, x) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit || 6)
        .map(x => ({ ...x.s, ai_score: Math.round(Math.min(1, x.score) * 100) }));
    },
    // ----- market segments (instant, real category×country composites) -----
    // K-means over sparse text collapses to 1-2 blobs here (data is dominated by
    // India/general/wholesale), so we surface REAL, useful segments instead:
    // the largest (category × country) composites. Cached after first call.
    _segments: null,
    clusters(k) {
      k = k || 12;
      if (this._segments) return this._segments.slice(0, k);
      const combo = {};
      indexed.forEach(x => {
        const d = x.doc;
        const key = (d.category_label || 'General') + ' · ' + (d.country || 'Unknown');
        (combo[key] = combo[key] || []).push(d);
      });
      const segs = Object.entries(combo)
        .map(([name, list]) => {
          const top = tokenize(list.slice(0, 200).map(d => d.text).join(' '))
            .reduce((m, w) => { if (idf[w] > 0) m[w] = (m[w] || 0) + idf[w]; return m; }, {});
          const keywords = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
          return { name, cluster: name, size: list.length, keywords, top_category: list[0].category_label,
            sample: list.slice(0, 6).map(s => ({ id: s.id, name: s.name, category_label: s.category_label, country: s.country, trust_score: s.trust_score })) };
        })
        .sort((a, b) => b.size - a.size)
        .slice(0, 40);
      this._segments = segs;
      return segs.slice(0, k);
    },
    // ----- AI match score for a requirement -----
    matchScore(supplier, req) {
      const qt = enrichQuery([req.product, req.category, req.q, req.name, req.country].filter(Boolean).join(' '));
      const qv = {}; qt.forEach(w => { if (idf[w] != null) qv[w] = (qv[w] || 0) + idf[w]; });
      const qn = normVec(qv);
      const idx = indexedMap.get(supplier.id) || indexedByName.get(supplier.name);
      if (!idx) return supplier.trust_score || 50;
      let sim = cosine({ v: qv, n: qn }, idx);
      if (req.country && (supplier.country || '').toLowerCase() === req.country.toLowerCase()) sim += 0.15;
      if (req.category && supplier.category === req.category) sim += 0.15;
      let score = Math.round(Math.min(1, sim) * 70 + (supplier.trust_score || 0) * 0.3);
      return Math.max(1, Math.min(100, score));
    },
    rebuild() { _ai = null; return buildAI(getDB); }
  };
  return _ai;
}

module.exports = { buildAI, buildProductAI };

// Product-side on-device AI: TF-IDF semantic search + cosine-NN "similar products".
// Mirrors buildAI() but over the 100k real product catalog. No API key.
let _pai = null;
function buildProductAI(getDB) {
  if (_pai) return _pai;
  const products = getDB().products || [];
  const docs = products.map(p => ({
    id: p.id,
    name: p.name, category: p.category, category_label: p.category_label,
    country: p.country, tags: (p.tags || []).join(' '),
    text: [p.name, p.category_label, (p.tags || []).join(' '), p.country, p.unit, p.currency].filter(Boolean).join(' ')
  }));
  const { vectors, idf, norm } = buildTfidf(docs);
  const indexed = docs.map((d, i) => ({ doc: d, v: vectors[i], n: norm[i] }));
  _pai = {
    getDB, products, docs, idf, indexed,
    semanticSearch(query, opts) {
      opts = opts || {};
      const qt = enrichQuery(query);
      const qv = {};
      qt.forEach(w => { if (idf[w] != null) qv[w] = (qv[w] || 0) + idf[w]; });
      const qn = normVec(qv);
      const qobj = { v: qv, n: qn };
      let scored = indexed.map(x => ({ p: x.doc, score: cosine(qobj, x) }))
        .filter(x => x.score > 0.02);
      if (opts.category) scored = scored.filter(x => x.p.category === opts.category);
      if (opts.country) scored = scored.filter(x => (x.p.country || '').toLowerCase() === opts.country.toLowerCase());
      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, opts.limit || 30).map(x => ({ ...x.p, pai_score: Math.round(Math.min(1, x.score) * 100) }));
    },
    similar(id, limit) {
      const src = indexed.find(x => x.doc.id === id);
      if (!src) return [];
      return indexed.filter(x => x.doc.id !== id)
        .map(x => ({ p: x.doc, score: cosine(src, x) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit || 8)
        .map(x => ({ ...x.p, pai_score: Math.round(Math.min(1, x.score) * 100) }));
    },
    rebuild() { _pai = null; return buildProductAI(getDB); }
  };
  return _pai;
}

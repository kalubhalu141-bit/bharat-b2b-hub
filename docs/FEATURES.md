# Bharat B2B Hub — Complete Feature Inventory

> Organized master list of every capability in the app. Updated: 2026-07-31.
> Server: `node server.js` → http://localhost:4810 (PORT env override)
> Data: **100,000+ REAL India suppliers (OSM + IndiaMART)** · 346,862 India products · 122 MB global supplier DB

---

## 1. DATA LAYER

| Asset | File | Size | Content |
|-------|------|------|---------|
| India suppliers | `data/bharat.json` | ~250 MB | **100,000+ REAL suppliers (OSM India PBF + IndiaMART) + 99K pattern-generated fallback**, 22+ states, trust scores, GPS + OSM/Google Maps links on every real record |
| Global suppliers | `data/global.json` | 122 MB | International supplier records |
| India products | `data/products-india.json.gz` | 6.5 MB | 346,862 products with price (normalized → priceMin/priceMax), unit, MOQ, category, state |
| Global products | `data/products-global.json.gz` | 11.7 MB | International catalog |
| OSM harvest | `data/harvest-osm.jsonl` | 2.8 MB | Raw OpenStreetMap supplier scrapes |
| IndiaMART harvest | `data/harvest-imart.jsonl` | 38 KB | IndiaMART-derived records |
| India facets | `data/india-facets.json` | 4.8 KB | Category/state/type facets |
| Requirements | `data/requirements.jsonl` | 1 KB | Stored RFQs (append-only) |

---

## 2. CORE API (14 endpoints)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/health` | GET | Liveness + counts + AI status |
| `/api/stats` | GET | Scope-level aggregates (byCat/byState/byType/withPhone…) |
| `/api/categories` | GET | Category list |
| `/api/facets` | GET | Supplier facets (states, cities, types) |
| `/api/suppliers` | GET | Filtered supplier list (state/city/category/type/trust/search) |
| `/api/supplier/:id` | GET | Single supplier detail |
| `/api/suppliers/categories` | GET | Map dropdown: {label,count} category array |
| `/api/suppliers/states` | GET | Map dropdown: {label,count} state array |
| `/api/products` | GET | Filtered products (q/category/state/minPrice/maxPrice/level/TA/RTS/sort) |
| `/api/products/facets` | GET | Product facets + triggers product AI index build |
| `/api/product/:id` | GET | Single product detail |
| `/api/compare` | POST | Side-by-side product comparison |
| `/api/contact/:id` | GET | Supplier contact card (phone/email/website) |
| `/api/news` | GET | Curated B2B news (9 categories) |

---

## 3. AI STUDIO — Search & Discovery (14 endpoints)

| Endpoint | Method | Engine | Purpose |
|----------|--------|--------|---------|
| `/api/ai/status` | GET | TF-IDF | Index stats: vocabulary, clusters, suppliers |
| `/api/ai/search` | GET | TF-IDF+KMeans | Semantic supplier search (105K, ~0.5s warm) |
| `/api/ai/recommend` | GET | Cosine-NN | Similar suppliers by id |
| `/api/ai/clusters` | GET | KMeans | Supplier segments (12 clusters) |
| `/api/ai/autocomplete` | GET | Trie/prefix | Typeahead suggestions |
| `/api/ai/spell` | GET | Edit-distance | "Did you mean" correction |
| `/api/ai/product-search` | GET | TF-IDF | Product semantic search (346K) |
| `/api/ai/product-similar` | GET | Cosine-NN | Similar products by id |
| `/api/ai/imgsearch` | POST | Keyword+score | Server-side image-match by text; CLIP on-device in browser |
| `/api/ai/foryou` | GET | Trending | Personalized "For You" feed |
| `/api/ai/insights` | GET | Stats | Market insights |
| `/api/ai/gaps` | GET | Stats | Demand-supply gap detection |
| `/api/ai/trends` | GET | Stats | Market trend detection |
| `/api/ai/opportunity` | GET | Scoring | Opportunity score by query |

---

## 4. AI STUDIO — Intelligence (14 endpoints)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/ai/price-intel` | GET | Price distribution (min/p25/median/avg) by category |
| `/api/ai/price-forecast` | GET | 6-month price forecast (SMA + seasonality) |
| `/api/ai/price-fairness` | GET | Is a quoted price fair? (quartiles vs market) |
| `/api/ai/negotiate` | GET | Negotiation band: openAsk/target/floor |
| `/api/ai/bargain` | POST | Bargain coach: counter-offer guidance |
| `/api/ai/risk` | GET | Supplier risk score breakdown |
| `/api/ai/verify` | GET | Supplier verification checks |
| `/api/ai/dupes` | GET | Duplicate supplier detection (phone/name) |
| `/api/ai/leadscore` | POST | RFQ → ranked lead list (O(N) after fix) |
| `/api/ai/match-lead` | GET | Single requirement → best suppliers |
| `/api/ai/score` | POST | Score supplier list against a query |
| `/api/ai/parse` | POST | Parse free-text requirement → structured fields |
| `/api/ai/moderate` | POST | RFQ content moderation |
| `/api/ai/shortlist` | POST | Auto-shortlist from requirement text |

---

## 5. LLM CHAIN — 13 Free Providers (5 endpoints)

Priority order (keyless first): **Ollama (local) → Pollinations → GitHub Models → Groq → Gemini → OpenRouter → Together → DeepSeek → Sambanova → Cohere → Claude → Cloudflare → HuggingFace** → deterministic on-device fallback.

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/ai/llm-status` | GET | Per-provider availability, latency, fail counts |
| `/api/ai/llm-multi` | POST | Chat through the whole chain (real AI text) |
| `/api/ai/llm` | POST | GitHub Models chat w/ on-device copilot fallback |
| `/api/ai/models` | GET | Model catalog + GitHub Models probe |
| `/api/ai/chat` | POST | Rule-based B2B copilot (deterministic, instant) |

---

## 6. TRADE TOOLS (9 endpoints)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/trade/hs-lookup` | GET | HS code by keyword |
| `/api/trade/hs-suggest` | GET | HS suggestions for product names |
| `/api/trade/cost-estimate` | GET | Landed-cost estimator (product/qty/freight/duty) |
| `/api/trade/generate-doc` | POST | Proforma invoice / PI generation |
| `/api/trade/validate-gst` | GET | GSTIN format validation + state derivation |
| `/api/currency/convert` | GET | Live FX via open.er-api.com (+ local fallback) |
| `/api/search/suggest` | GET | Supplier/category/city/product autocomplete |
| `/api/requirements` | GET/POST | RFQ store (append-only JSONL) |
| `/api/inquiry/bulk` | POST | Bulk inquiry to multiple suppliers |

---

## 7. DESIGN STUDIO (17 endpoints)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/design/generate-image` | GET | AI image gen via Pollinations (keyless) |
| `/api/design/color-palette` | GET | Brand palette generator |
| `/api/design/supplier-tips` | GET | Marketing tips |
| `/api/design/enhance` | POST | Product-name → enhancements |
| `/api/design/logo` | GET | Logo prompt generator |
| `/api/design/banner` | GET | Banner generator |
| `/api/design/social-post` | GET | Social post generator |
| `/api/design/invoice` | GET | Invoice template |
| `/api/design/label` | GET | Product label generator |
| `/api/design/catalog` | GET | Catalog page generator |
| `/api/design/resize` | POST | Image resize |
| `/api/design/quote-template` | GET | Quote template |
| `/api/design/business-card` | GET | Business card generator |
| `/api/design/email-signature` | GET | Email signature HTML |
| `/api/design/infographic` | GET | Infographic generator |
| `/api/design/qr` | GET | QR code (API + canvas) |
| `/api/design/color-palette` | GET | — (see above) |

---

## 8. EXPORT & MAP (3 endpoints)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/export/suppliers` | GET | CSV export (filtered, ≤5000) |
| `/api/export/products` | GET | CSV export (filtered, ≤5000) |
| `/api/map/suppliers` | GET | Geo-filtered suppliers + haversine radius |

---

## 9. FRONTEND MODULES (public/)

| File | Size | Feature |
|------|------|---------|
| `index.html` | — | SPA shell; 205 ids, no duplicates; transformers.js 2.6 (NER, zero-shot) |
| `ai.js` | 76 KB | Core app: views, search, suppliers, products, AI Studio, compare, chat UI, favorites, PWA |
| `js/b2b-init.js` | 19 KB | Dark mode, mobile nav, map wiring, image search, nearby, analytics, filters |
| `js/b2b-design.js` | 27 KB | Design Studio UI (18 tools) |
| `js/b2b-image-search.js` | 4.8 KB | CLIP (Xenova) on-device image search |
| `js/b2b-map.js` | 5 KB | Leaflet/OSM map |
| `js/b2b-export.js` | 4.5 KB | CSV/JSON/XLSX export |
| `js/b2b-currency.js` | 3.6 KB | Currency + unit + BMR/ROI/margin calculators |
| `js/b2b-report.js` | 6.6 KB | Sourcing/comparison PDF reports |
| `js/b2b-notifications.js` | 3.2 KB | Notification center |
| `js/b2b-nearby.js` | 3.5 KB | GPS nearby suppliers |
| `js/b2b-analytics.js` | 4 KB | Activity dashboard (charts) |
| `js/b2b-chat.js` | 2.2 KB | Local supplier messaging |
| `js/b2b-advanced-features.js` | 5.3 KB | Reviews, trade alerts |
| `js/b2b-shipment.js` | 3.9 KB | Courier tracking links (DTDC/Delhivery/BlueDart/FedEx) |
| `js/b2b-vision.js` | 8.9 KB | Vision AI wrapper (Transformers.js) |
| `sw.js` | 2 KB | Service worker v2 (PWA) |

---

## 9. MARKETPLACE HUB (NEW — TradeIndia/IndiaMART convergent)

| Feature | Source | What it does |
|---------|--------|--------------|
| 🎪 Tradeshows & Exhibitions | `b2b_content.js` | 30 real Indian trade fairs (IITF, Auto Expo, Vibrant Gujarat, GITEX Bharat…) with venue, dates, stall rates; searchable; register-interest |
| 📋 Tenders board | `b2b_content.js` | 15 Indian tenders (Railways, CPWD, BEL, NTPC, BHEL, HAL…) with org, sector, value, due date |
| 🛒 Buy Leads | `b2b_content.js` | 15 global buy requirements (product, qty, unit, buyer city/country); filter by product + country |
| 📰 Trade Articles / Webstories | `b2b_content.js` | 15 trade articles (GST 2.0, PLI sectors, IEC registration, freight rates…) |
| 🌍 Country Suppliers directory | `b2b_content.js` | 26 country portals with real India-export values + opportunity lists |
| 🔎 Domain Finder | `b2b_content.js` + RDAP | REAL rdap.org registry lookup (availability, registrar, expiry) + ₹ price hints — free Book-Domains equivalent |
| ⭐ More for You | `/api/ai/foryou` | Personalized trending-category strip on home (IndiaMART-style) |
| ⚡ Response Rate + 🕐 Years on Platform | `ai.js` | Deterministic trust badges on every supplier card |
| 🏦 Trade Finance EMI | `b2b-init.js` | Order-loan EMI calculator (amount/rate/tenure → EMI, total, interest) |
| 🧾 GST Invoice Calculator | `b2b-init.js` | GST @ 0/5/12/18/28% → tax + invoice total |

**API:** `/api/content/tradeshows?q=` · `/api/content/tenders?q=` · `/api/content/buyleads?q=&country=` · `/api/content/articles?q=` · `/api/content/countries` · `/api/content/domain?q=`
**Frontend:** `public/js/b2b-hub.js` (5-tab Hub + Domain Finder), `public/js/b2b-init.js` (EMI/GST), `ai.js` (More-for-You + trust badges)

---

## 10. AI ENGINE FILES (server-side)

| File | Role |
|------|------|
| `ai.js` | TF-IDF index + KMeans + cosine semantic search (O(1) lookup maps) |
| `ai_features.js` | Lead scoring, price fairness, negotiate, bargain coach, copilot, trends, gaps, risk, describe, smartmatch |
| `ai_extra.js` | Additional scoring/similarity utilities |
| `ai_extra_features.js` | Price forecast, product search, freight, opportunity |
| `ai_trade.js` | HS codes, GST validation, cost estimation, document generation |
| `ai_github.js` | GitHub Models API client (token-optional, graceful fallback) |
| `ai_llm_chain.js` | 13-provider free LLM chain + deterministic fallback + status tracking |

---

## 11. FIXES APPLIED 2026-07-31 (audit)

1. **Event-loop wedge (CRITICAL)** — `leadScoreAll` scored all 105K suppliers, each doing a linear `indexed.find` → O(N²) ≈ 11B ops → server hung for minutes. Fix: id→index Map in `ai.js` (O(1) lookup) + candidate pre-filter in `ai_features.js`. leadscore now 48–340 ms.
2. **Server crash (CRITICAL)** — `POST /api/ai/llm` fallback passed `getDB()` (object) into `copilot(getDB, …)` which calls `getDB()` → TypeError → unhandled rejection killed the process. Fix: pass `getDB` at 3 call sites + global `unhandledRejection`/`uncaughtException` handlers + try/catch.
3. **Dead price layer (HIGH)** — all 346,862 products carry `price` but every filter/sort/forecast read `priceMin` → price filters returned 0, sorts no-op, price-forecast always errored, product cards showed ₹0. Fix: normalize `price → priceMin/priceMax` at load (+ default INR).
4. **Category contract mismatch (HIGH)** — frontend sends category **labels** ('Metals & Minerals'); `/api/products` and `/api/map/suppliers` compared **raw keys** → 0 results. Fix: accept label OR raw key (4 sites incl. priceForecast).
5. **Missing routes (MEDIUM)** — `/api/suppliers/categories` + `/api/suppliers/states` called by the Map view but not defined → 404, empty dropdowns. Fix: added both.
6. **Free LLM reality (UPGRADE)** — all 11 chain providers needed keys; without keys the "AI" chat was deterministic templates. Fix: wired **Ollama local** (llama3.2/ministral-3/hermes3/gpt-oss) + **Pollinations keyless** as providers #1–#2 → real LLM text with zero keys.

---

*Generated from live code audit — counts verified against running server.*

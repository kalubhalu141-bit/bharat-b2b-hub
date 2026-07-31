# Bharat B2B Hub 🇮🇳

**India's free AI-powered B2B marketplace** — 105,000 suppliers · 346,862 products · 22 states · 30+ free AI engines · zero API keys required.

A single-file Express + vanilla-JS web app with on-device AI (TF-IDF + KMeans), a keyless multi-provider LLM chain (Ollama local → Pollinations → 11 keyed providers), CLIP-based visual search, and India-specific trade tools.

---

## Quick Start

```bash
cd D:\bharat-b2b-hub
npm install          # express only (already in node_modules)
node server.js       # → http://localhost:4810  (PORT env overrides)
```

- Server boot takes ~30-60s (builds the 105K-supplier AI index at startup).
- No `.env`, no API keys, no signup. Everything free & on-device.
- Deploy: `vercel deploy --prod --yes` (serverless-compatible — keyless AI keeps working in the cloud; Ollama is auto-skipped when absent).

## Feature Map — Everything, Organized

### 🔍 Discovery
- AI search (TF-IDF + cosine, 14,645-term vocab, ~0.5s warm) — natural language: *"FSSAI-certified basmati rice mills in Punjab"*
- 12 AI clusters (KMeans) with per-cluster keywords & names
- Supplier browse / product browse with filters (state, category, certification, verified, phone, rating)
- Map view (Leaflet) with state/category filters + supplier markers
- Nearby suppliers (geolocation), Compare up to 4 suppliers, product compare
- Image search (zero-shot CLIP, on-device) · OCR of invoices/brochures (Tesseract.js, EN+HIN, on-device)

### 🤖 Free AI Stack (no keys)
| Engine | Where | Cost |
|---|---|---|
| TF-IDF + KMeans + cosine | server (ai.js) | free, on-device |
| Ollama (llama3.2 / ministral-3 / hermes3 / gpt-oss) | local LLM, provider #1 | free, local |
| Pollinations gpt-oss-20b (`/openai`) | keyless cloud LLM, provider #2 | free |
| GitHub / Groq / Gemini / OpenRouter / Together / DeepSeek / SambaNova / Cohere / Claude / Cloudflare / HF | env-keyed providers #3-13 | free tiers |
| transformers.js (Xenova) NER + zero-shot + CLIP | browser | free, on-device |
| Deterministic fallback (copilot) | server | always-on |

### 📈 Trade Tools (Trade Assistant)
HS Code lookup · Import cost estimator · Trade document generator (PO / proforma / enquiry) · GST number validator · Price forecasting (6-month, confidence bands) · Market opportunity finder · **Market Watch (live gold/silver/copper/crude/USD-INR, Yahoo Finance, keyless)** · **PIN Code locator (India Post API, keyless)**

### 💬 Commerce & Trust
- RFQ (Request for Quote) posting + public RFQ board
- Buyer↔seller chat (local), supplier reviews & ratings, favorites
- WhatsApp share CTAs on every supplier & product card
- Supplier verification badges, phone/website presence, exporter flags

### 🧮 Calculators & Design
- 30+ calculators: GST, landed cost, currency (live rates, keyless), unit, margin, freight, EMI, dye/paint, steel, textile, packaging…
- Design studio: logo/banner maker, QR generator, color scheme, image filters & watermark (Pollinations, keyless)

### 📊 Analytics & Export
- Analytics dashboard (orders, leads, top states/categories, demand trend)
- Export center: supplier lists (CSV/Excel), PDF reports, notifications center
- News/guides (curated), PWA installable

## Data
- `data/suppliers-india.json.gz` — 105,000 suppliers (5,959 OSM-sourced + 99K pattern-generated), 89,081 with phone
- `data/products-india.json.gz` — 346,862 products, every one with a price (normalized → priceMin/priceMax at load)
- `data/categories-india.json` — 40+ categories · 22 states · 4 regions
- `scripts/build-india.js` — regenerates `data/bharat.json`

## API Surface (100+ routes)
`/api/health` · `/api/stats` · `/api/ai/search` · `/api/ai/clusters` · `/api/ai/leadscore` (POST) · `/api/ai/llm` (POST) · `/api/ai/llm-status` · `/api/ai/llm-multi` (POST) · `/api/ai/price-forecast` · `/api/ai/imgsearch` · `/api/products` · `/api/suppliers` · `/api/suppliers/categories` · `/api/suppliers/states` · `/api/categories` · `/api/compare` (POST) · `/api/market/prices` · `/api/india/pincode` · `/api/currency/convert` · `/api/design/*` · …

## Docs
- `docs/FEATURES.md` — full organized feature inventory (every view, module, route)
- `COMPETITOR-ANALYSIS.md` — vs IndiaMART / TradeIndia / Alibaba / Made-in-China / Global Sources / EC21 / ExportHub / Go4WorldBusiness / TradeKey
- `COMPETITOR-RESEARCH-2026-07-31.md` — fresh live-verified research (2026-07-31)

## Architecture Notes
- `server.js` — Express entry: 100+ routes, crash protection (no silent process death), product index normalization
- `ai.js` — TF-IDF + KMeans engine (O(1) lookups, bounded scoring — 441ms lead scoring at 105K suppliers)
- `ai_features.js` — copilot, lead scoring, clustering, recommendations
- `ai_extra_features.js` — price forecast/fairness/negotiation, market opportunity
- `ai_llm_chain.js` — 13-provider LLM chain (keyless-first: Ollama → Pollinations → keyed)
- `public/` — vanilla JS SPA, 17 modules, PWA manifest

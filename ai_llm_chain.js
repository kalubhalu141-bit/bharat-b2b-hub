// ai_llm_chain.js — Multi-provider FREE LLM priority chain for Bharat B2B Hub
// Tries 11 providers in order, falling back to a deterministic on-device generator.
// Each provider is env-optional: skipped if its API key is absent.
//
// Providers (priority order):
//   1. GitHub Models   (GITHUB_TOKEN)
//   2. Groq            (GROQ_API_KEY)
//   3. Gemini          (GEMINI_API_KEY)
//   4. OpenRouter      (OPENROUTER_API_KEY)
//   5. Together AI     (TOGETHER_API_KEY)
//   6. DeepSeek        (DEEPSEEK_API_KEY)
//   7. Sambanova       (SAMBANOVA_API_KEY)
//   8. Cohere          (COHERE_API_KEY)
//   9. Claude/Anthropic (ANTHROPIC_API_KEY)
//  10. Cloudflare Workers AI (CF_API_TOKEN + CF_ACCOUNT_ID)
//  11. HuggingFace     (HF_API_KEY)
//
// ─────────────────────────────────────────────────────────────────────────────
// .env.example — add any/all of these; leave blank to skip that provider
// ─────────────────────────────────────────────────────────────────────────────
// GITHUB_TOKEN=ghp_xxx              # GitHub PAT with model scope
// GROQ_API_KEY=gsk_xxx              # Groq console key (free tier)
// GEMINI_API_KEY=AIzaSy_xxx         # Google AI Studio key
// OPENROUTER_API_KEY=sk-or-xxx      # OpenRouter key (free models available)
// TOGETHER_API_KEY=xxx              # Together AI key
// DEEPSEEK_API_KEY=sk-xxx           # DeepSeek key
// SAMBANOVA_API_KEY=xxx             # Sambanova key
// COHERE_API_KEY=xxx                # Cohere key
// ANTHROPIC_API_KEY=sk-ant-xxx      # Anthropic key
// CF_API_TOKEN=xxx                  # Cloudflare API token (Workers AI)
// CF_ACCOUNT_ID=xxx                 # Cloudflare account ID (Workers AI)
// HF_API_KEY=hf_xxx                 # HuggingFace token
// LLM_CHAIN_TIMEOUT_MS=8000         # Per-provider timeout (default 8000)
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

const https = require('https');
const http  = require('http');

const TIMEOUT_MS = parseInt(process.env.LLM_CHAIN_TIMEOUT_MS, 10) || 8000;
const UA = 'BharatB2BHub/LLM-Chain/1.0';

// ═══════════════════════════════════════════════════════════════════════════════
// Free model catalogues per provider
// ═══════════════════════════════════════════════════════════════════════════════

const MODELS = {
  ollama: [
    'llama3.2', 'ministral-3', 'hermes3', 'gpt-oss'
  ],
  pollinations: [
    'openai', 'mistral', 'llama'
  ],
  github: [
    'gpt-4o-mini', 'gpt-4.1-mini', 'Phi-3.5-mini-instruct',
    'Meta-Llama-3.1-8B-Instruct', 'Meta-Llama-3.1-70B-Instruct',
    'Mistral-Nemo', 'Cohere-command-r', 'DeepSeek-V3'
  ],
  groq: [
    'llama-3.3-70b-versatile', 'llama-3.1-8b-instant',
    'gemma2-9b-it', 'mixtral-8x7b-32768',
    'meta-llama/llama-4-scout-17b-16e-instruct'
  ],
  gemini: [
    'gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro',
    'gemini-2.0-flash-lite'
  ],
  openrouter: [
    'meta-llama/llama-4-scout-17b-16e-instruct:free',
    'qwen/qwen3-235b-a22b:free',
    'google/gemma-3-27b-it:free',
    'microsoft/phi-4-reasoning-plus:free',
    'deepseek/deepseek-r1:free'
  ],
  together: [
    'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo',
    'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
    'mistralai/Mixtral-8x7B-Instruct-v0.1',
    'Qwen/Qwen2.5-72B-Instruct-Turbo'
  ],
  deepseek: [
    'deepseek-chat', 'deepseek-reasoner'
  ],
  sambanova: [
    'Meta-Llama-3.1-8B-Instruct', 'DeepSeek-V3-0324',
    'QwQ-32B', 'Qwen2.5-72B-Instruct'
  ],
  cohere: [
    'command-r-plus-08-2024', 'command-r-08-2024',
    'command-light'
  ],
  claude: [
    'claude-3-5-haiku-20241022',
    'claude-3-haiku-20240307'
  ],
  cloudflare: [
    '@cf/meta/llama-3.3-70b-instruct-fp16',
    '@cf/meta/llama-3.1-8b-instruct-fp16',
    '@cf/qwen/qwen1.5-14b-chat-awq',
    '@cf/mistral/mistral-7b-instruct-v0.2'
  ],
  huggingface: [
    'meta-llama/Meta-Llama-3.1-8B-Instruct',
    'Qwen/Qwen2.5-72B-Instruct',
    'mistralai/Mistral-7B-Instruct-v0.3',
    'google/gemma-2-9b-it'
  ]
};

// ═══════════════════════════════════════════════════════════════════════════════
// postJSON — lightweight HTTPS/HTTP POST with timeout
// ═══════════════════════════════════════════════════════════════════════════════

function postJSON(url, body, headers, timeoutMs) {
  timeoutMs = timeoutMs || TIMEOUT_MS;
  const payload = JSON.stringify(body);
  return new Promise((resolve, reject) => {
    try {
      const parsed = new URL(url);
      const mod = parsed.protocol === 'https:' ? https : http;
      const hdrs = Object.assign({ 'Content-Type': 'application/json' }, headers || {});
      const reqOpts = {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: parsed.pathname + (parsed.search || ''),
        method: 'POST',
        headers: hdrs,
        timeout: timeoutMs
      };
      const req = mod.request(reqOpts, res => {
        let d = '';
        res.on('data', c => { d += c; });
        res.on('end', () => {
          try {
            const j = JSON.parse(d);
            resolve({ status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300, data: j, raw: d.slice(0, 500) });
          } catch (e) {
            resolve({ status: res.statusCode, ok: false, error: 'bad-json', raw: d.slice(0, 300) });
          }
        });
      });
      req.on('error', e => reject(e));
      req.on('timeout', () => { req.destroy(); reject(new Error('timeout-' + timeoutMs + 'ms')); });
      req.write(payload);
      req.end();
    } catch (e) {
      reject(e);
    }
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// Provider adapters — each returns {text, model} or throws
// ═══════════════════════════════════════════════════════════════════════════════

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// --- 0. Ollama (LOCAL — free, keyless, private; runs on the user's machine) ---
// First call per model can cold-load weights (10-30s), so use a long timeout.
// Connection refused (Ollama off / Vercel serverless) throws → chain continues.
async function callOllama(system, user) {
  let lastErr = null;
  for (const model of MODELS.ollama) {
    try {
      const res = await postJSON(
        'http://127.0.0.1:11434/api/chat',
        { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], stream: false, options: { temperature: 0.4, num_predict: 400 } },
        { 'Content-Type': 'application/json' },
        120000
      );
      if (res.ok && res.data && res.data.message && res.data.message.content && res.data.message.content.trim()) {
        return { text: res.data.message.content.trim(), model };
      }
      lastErr = new Error('http-' + res.status + ' model-' + model);
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('no-ollama-model');
}

// --- 0b. Pollinations (KEYLESS — no API key, free OpenAI-compatible endpoint) ---
// Free tier is generous but slow on cold start (10-45s) — use a longer timeout.
// Transient 402s happen on the anonymous tier — retry once before giving up.
async function callPollinations(system, user) {
  const model = pick(MODELS.pollinations);
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await postJSON(
        'https://text.pollinations.ai/openai',
        { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.4, max_tokens: 400 },
        { 'User-Agent': UA },
        60000
      );
      if (res.ok) {
        const text = (res.data.choices && res.data.choices[0] && res.data.choices[0].message && res.data.choices[0].message.content) || '';
        if (text.trim()) return { text: text.trim(), model };
      }
      lastErr = new Error('http-' + res.status);
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('empty');
}

// --- 1. GitHub Models (OpenAI-compatible) ---
async function callGitHub(system, user) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('no-key');
  const model = pick(MODELS.github);
  const res = await postJSON(
    'https://models.inference.ai.azure.com/chat/completions',
    { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.4, max_tokens: 800 },
    { 'Authorization': 'Bearer ' + token, 'User-Agent': UA }
  );
  if (!res.ok) throw new Error('http-' + res.status);
  const text = (res.data.choices && res.data.choices[0] && res.data.choices[0].message && res.data.choices[0].message.content) || '';
  if (!text.trim()) throw new Error('empty');
  return { text: text.trim(), model };
}

// --- 2. Groq (OpenAI-compatible) ---
async function callGroq(system, user) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('no-key');
  const model = pick(MODELS.groq);
  const res = await postJSON(
    'https://api.groq.com/openai/v1/chat/completions',
    { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.4, max_tokens: 800 },
    { 'Authorization': 'Bearer ' + key, 'User-Agent': UA }
  );
  if (!res.ok) throw new Error('http-' + res.status);
  const text = (res.data.choices && res.data.choices[0] && res.data.choices[0].message && res.data.choices[0].message.content) || '';
  if (!text.trim()) throw new Error('empty');
  return { text: text.trim(), model };
}

// --- 3. Gemini (Google AI format) ---
async function callGemini(system, user) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('no-key');
  const model = pick(MODELS.gemini);
  const contents = [
    { role: 'user', parts: [{ text: system + '\n\n' + user }] }
  ];
  const res = await postJSON(
    'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + key,
    {
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 800 }
    },
    { 'User-Agent': UA }
  );
  if (!res.ok) throw new Error('http-' + res.status);
  const candidates = res.data.candidates || [];
  const parts = (candidates[0] && candidates[0].content && candidates[0].content.parts) || [];
  const text = parts.map(p => p.text || '').join('').trim();
  if (!text) throw new Error('empty');
  return { text, model };
}

// --- 4. OpenRouter (OpenAI-compatible) ---
async function callOpenRouter(system, user) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error('no-key');
  const model = pick(MODELS.openrouter);
  const res = await postJSON(
    'https://openrouter.ai/api/v1/chat/completions',
    { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.4, max_tokens: 800 },
    { 'Authorization': 'Bearer ' + key, 'HTTP-Referer': 'https://bharat-b2b-hub.vercel.app', 'User-Agent': UA }
  );
  if (!res.ok) throw new Error('http-' + res.status);
  const text = (res.data.choices && res.data.choices[0] && res.data.choices[0].message && res.data.choices[0].message.content) || '';
  if (!text.trim()) throw new Error('empty');
  return { text: text.trim(), model };
}

// --- 5. Together AI (OpenAI-compatible) ---
async function callTogether(system, user) {
  const key = process.env.TOGETHER_API_KEY;
  if (!key) throw new Error('no-key');
  const model = pick(MODELS.together);
  const res = await postJSON(
    'https://api.together.xyz/v1/chat/completions',
    { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.4, max_tokens: 800 },
    { 'Authorization': 'Bearer ' + key, 'User-Agent': UA }
  );
  if (!res.ok) throw new Error('http-' + res.status);
  const text = (res.data.choices && res.data.choices[0] && res.data.choices[0].message && res.data.choices[0].message.content) || '';
  if (!text.trim()) throw new Error('empty');
  return { text: text.trim(), model };
}

// --- 6. DeepSeek (OpenAI-compatible) ---
async function callDeepSeek(system, user) {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error('no-key');
  const model = pick(MODELS.deepseek);
  const res = await postJSON(
    'https://api.deepseek.com/v1/chat/completions',
    { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.4, max_tokens: 800 },
    { 'Authorization': 'Bearer ' + key, 'User-Agent': UA }
  );
  if (!res.ok) throw new Error('http-' + res.status);
  const text = (res.data.choices && res.data.choices[0] && res.data.choices[0].message && res.data.choices[0].message.content) || '';
  if (!text.trim()) throw new Error('empty');
  return { text: text.trim(), model };
}

// --- 7. Sambanova (OpenAI-compatible) ---
async function callSambanova(system, user) {
  const key = process.env.SAMBANOVA_API_KEY;
  if (!key) throw new Error('no-key');
  const model = pick(MODELS.sambanova);
  const res = await postJSON(
    'https://api.sambanova.ai/v1/chat/completions',
    { model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.4, max_tokens: 800 },
    { 'Authorization': 'Bearer ' + key, 'User-Agent': UA }
  );
  if (!res.ok) throw new Error('http-' + res.status);
  const text = (res.data.choices && res.data.choices[0] && res.data.choices[0].message && res.data.choices[0].message.content) || '';
  if (!text.trim()) throw new Error('empty');
  return { text: text.trim(), model };
}

// --- 8. Cohere (chat endpoint, own format) ---
async function callCohere(system, user) {
  const key = process.env.COHERE_API_KEY;
  if (!key) throw new Error('no-key');
  const model = pick(MODELS.cohere);
  const res = await postJSON(
    'https://api.cohere.com/v1/chat',
    {
      model,
      messages: [
        { role: 'System', message: system },
        { role: 'User', message: user }
      ],
      temperature: 0.4,
      max_tokens: 800
    },
    { 'Authorization': 'Bearer ' + key, 'User-Agent': UA }
  );
  if (!res.ok) throw new Error('http-' + res.status);
  const text = (res.data.message && res.data.message.content && res.data.message.content[0] && res.data.message.content[0].text)
    || res.data.text || '';
  if (!text.trim()) throw new Error('empty');
  return { text: text.trim(), model };
}

// --- 9. Claude / Anthropic (messages format) ---
async function callClaude(system, user) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('no-key');
  const model = pick(MODELS.claude);
  const res = await postJSON(
    'https://api.anthropic.com/v1/messages',
    {
      model,
      max_tokens: 800,
      system: system,
      messages: [{ role: 'user', content: user }]
    },
    { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'User-Agent': UA }
  );
  if (!res.ok) throw new Error('http-' + res.status);
  const content = res.data.content || [];
  const text = content.map(c => c.text || '').join('').trim();
  if (!text) throw new Error('empty');
  return { text, model };
}

// --- 10. Cloudflare Workers AI (run endpoint) ---
async function callCloudflare(system, user) {
  const token = process.env.CF_API_TOKEN;
  const accountId = process.env.CF_ACCOUNT_ID;
  if (!token || !accountId) throw new Error('no-key');
  const model = pick(MODELS.cloudflare);
  const res = await postJSON(
    'https://api.cloudflare.com/client/v4/accounts/' + accountId + '/ai/run/' + model,
    {
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ],
      max_tokens: 800,
      temperature: 0.4
    },
    { 'Authorization': 'Bearer ' + token, 'User-Agent': UA }
  );
  if (!res.ok) throw new Error('http-' + res.status);
  // Cloudflare wraps result in { success, result: { response } }
  const text = (res.data.result && res.data.result.response)
    || (res.data.choices && res.data.choices[0] && res.data.choices[0].message && res.data.choices[0].message.content)
    || '';
  if (!text.trim()) throw new Error('empty');
  return { text: text.trim(), model };
}

// --- 11. HuggingFace Inference API ---
async function callHuggingFace(system, user) {
  const key = process.env.HF_API_KEY;
  if (!key) throw new Error('no-key');
  const model = pick(MODELS.huggingface);
  const prompt = '<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n' + system + '\n<|start_header_id|>user<|end_header_id|>\n' + user + '\n<|start_header_id|>assistant<|end_header_id|>\n';
  const res = await postJSON(
    'https://api-inference.huggingface.co/models/' + model,
    {
      inputs: prompt,
      parameters: {
        max_new_tokens: 500,
        temperature: 0.4,
        return_full_text: false
      }
    },
    { 'Authorization': 'Bearer ' + key, 'User-Agent': UA }
  );
  if (!res.ok) throw new Error('http-' + res.status);
  // HF inference API returns array of {generated_text} or an object with error
  let text = '';
  if (Array.isArray(res.data)) {
    text = res.data.map(r => r.generated_text || '').join('').trim();
  } else if (res.data.generated_text) {
    text = res.data.generated_text.trim();
  } else if (res.data.choices && res.data.choices[0]) {
    text = (res.data.choices[0].message && res.data.choices[0].message.content) || '';
  }
  if (!text) throw new Error('empty');
  return { text: text.trim(), model };
}

// ═══════════════════════════════════════════════════════════════════════════════
// Provider registry — ordered by priority
// ═══════════════════════════════════════════════════════════════════════════════

const PROVIDERS = [
  { id: 'ollama',       name: 'Ollama (local, keyless)', call: callOllama,       keyEnv: '' },
  { id: 'pollinations', name: 'Pollinations (keyless)', call: callPollinations, keyEnv: '' },
  { id: 'github',      name: 'GitHub Models',       call: callGitHub,      keyEnv: 'GITHUB_TOKEN' },
  { id: 'groq',        name: 'Groq',                call: callGroq,        keyEnv: 'GROQ_API_KEY' },
  { id: 'gemini',      name: 'Google Gemini',       call: callGemini,      keyEnv: 'GEMINI_API_KEY' },
  { id: 'openrouter',  name: 'OpenRouter',           call: callOpenRouter,  keyEnv: 'OPENROUTER_API_KEY' },
  { id: 'together',    name: 'Together AI',          call: callTogether,    keyEnv: 'TOGETHER_API_KEY' },
  { id: 'deepseek',    name: 'DeepSeek',             call: callDeepSeek,    keyEnv: 'DEEPSEEK_API_KEY' },
  { id: 'sambanova',   name: 'Sambanova',            call: callSambanova,   keyEnv: 'SAMBANOVA_API_KEY' },
  { id: 'cohere',      name: 'Cohere',               call: callCohere,      keyEnv: 'COHERE_API_KEY' },
  { id: 'claude',      name: 'Anthropic Claude',     call: callClaude,      keyEnv: 'ANTHROPIC_API_KEY' },
  { id: 'cloudflare',  name: 'Cloudflare Workers AI', call: callCloudflare,  keyEnv: 'CF_API_TOKEN' },
  { id: 'huggingface', name: 'HuggingFace',          call: callHuggingFace, keyEnv: 'HF_API_KEY' }
];

// ═══════════════════════════════════════════════════════════════════════════════
// Deterministic fallback — on-device B2B content generator (no API key needed)
// ═══════════════════════════════════════════════════════════════════════════════

const B2B_TEMPLATES = {
  greeting: [
    'Welcome to Bharat B2B Hub — India\'s fastest-growing B2B marketplace connecting buyers with {n}+ verified suppliers across {sectors} sectors.',
    'Bharat B2B Hub is your trusted partner for sourcing from India. Browse {n}+ verified manufacturers, wholesalers, and exporters.',
    'Discover quality Indian suppliers on Bharat B2B Hub. Our AI-powered platform matches you with the right partners across {sectors} industries.'
  ],
  sourcing: [
    'For sourcing {product} in India, look for suppliers in {region} — the hub of {industry} manufacturing. Key factors: FSSAI/ISO certifications, MOQ flexibility, and export documentation readiness.',
    '{product} sourcing tip: Request samples before bulk orders. Check supplier trust scores on Bharat B2B Hub, verify GST registration, and confirm payment terms via escrow for first-time transactions.',
    'India is the world\'s largest producer of {product}. Top sourcing regions include {region}. Use Bharat B2B Hub to compare prices, minimums, and lead times across verified suppliers.'
  ],
  compliance: [
    'B2B trade compliance checklist for India: (1) GST registration verification, (2) IEC code for exporters, (3) FSSAI license for food products, (4) BIS certification for electronics, (5) phytosanitary certificates for agricultural goods.',
    'Export compliance essentials: Ensure your supplier has an Import Export Code (IEC), valid GST registration, and sector-specific certifications. Bharat B2B Hub flags certified suppliers with trust scores.',
    'India B2B import regulations: Verify HS codes, check BIS mandatory registration for electronics, confirm FSSAI compliance for food items, and maintain proper documentation for customs clearance.'
  ],
  manufacturing: [
    'India\'s manufacturing sector is projected to reach $1 trillion by 2025-26 under Make in India. Key clusters: Tamil Nadu (automotive), Gujarat (chemicals/textiles), Maharashtra (engineering), Karnataka (electronics).',
    'Choose Indian manufacturers on Bharat B2B Hub by checking: production capacity, quality certifications (ISO 9001, ISO 14001), export track record, and response time on the platform.',
    'India offers competitive manufacturing across textiles, pharmaceuticals, automotive parts, and IT hardware. Use our platform to find certified factories with verified production capabilities.'
  ],
  logistics: [
    'Indian B2B logistics: Major ports (JNPT, Mundra, Chennai) handle 95% of trade. Average ocean freight to US/EU: 18-25 days. Rail and road networks connect 600+ industrial clusters.',
    'Cost optimization for B2B shipping from India: Consolidate orders, use ICD (Inland Container Depots), negotiate annual contracts, and leverage free trade agreements with ASEAN and UAE.',
    'Last-mile delivery in India: Major 3PLs include Delhivery, Blue Dart, and Rivigo. For heavy industrial shipments, use rail freight (40% cheaper than road) via Indian Railways cargo services.'
  ],
  negotiation: [
    'B2B negotiation tips for Indian suppliers: Start with 15-20% below quoted price, offer volume commitments for better rates, and use Letter of Credit (LC) for high-value orders to build trust.',
    'Building supplier relationships in India: Visit trade fairs (IITF Delhi, IHGF Delhi), use video calls for factory verification, maintain consistent order volumes, and pay on time to unlock priority pricing.',
    'Price benchmarking for Indian B2B: Compare FOB vs CIF pricing, check raw material index (CMIE data), factor in GST input credits, and use Bharat B2B Hub\'s price intelligence tools.'
  ]
};

function deterministicFallback(system, user) {
  // Pick a template category based on keywords in the user prompt
  const combined = ((system || '') + ' ' + (user || '')).toLowerCase();
  let category = 'sourcing';

  if (combined.match(/\bhello\b|\bhi\b|\bhey\b|\bwelcome\b|\bgreet/)) category = 'greeting';
  else if (combined.match(/compliance|regulat|certif|license|legal|fssai|gst|iec/)) category = 'compliance';
  else if (combined.match(/manufactur|factory|produc|make|plant|capacity/)) category = 'manufacturing';
  else if (combined.match(/ship|logist|freight|deliver|port|customs|transport/)) category = 'logistics';
  else if (combined.match(/negoti|pric|bargain|discount|deal|rate|cost/)) category = 'negotiation';

  // Deterministic pick based on input hash (consistent for same input)
  const templates = B2B_TEMPLATES[category];
  let hash = 0;
  for (let i = 0; i < combined.length; i++) {
    hash = ((hash << 5) - hash + combined.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % templates.length;

  // Fill in template variables with contextually relevant values
  const regions = ['Surat, Gujarat', 'Ludhiana, Punjab', 'Coimbatore, Tamil Nadu', 'Moradabad, UP', 'Jaipur, Rajasthan'];
  const industries = ['textiles', 'pharmaceuticals', 'auto components', 'IT hardware', 'chemicals'];
  const products = combined.match(/rice|steel|spice|textile|fabric|cotton|tea|pharma|chemical|leather|rubber|plastic|wood|furniture|solar|electronics/) || ['goods'];
  const product = products[0];

  const filled = templates[idx]
    .replace('{n}', '17,799')
    .replace('{sectors}', '50+')
    .replace('{product}', product.charAt(0).toUpperCase() + product.slice(1))
    .replace('{region}', regions[Math.abs(hash >> 3) % regions.length])
    .replace('{industry}', industries[Math.abs(hash >> 6) % industries.length]);

  return {
    text: filled,
    engine: 'fallback-deterministic',
    model: 'b2b-template-v1'
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// Provider status tracking
// ═══════════════════════════════════════════════════════════════════════════════

const _status = {};
PROVIDERS.forEach(p => {
  _status[p.id] = {
    id: p.id,
    name: p.name,
    keyPresent: !p.keyEnv || !!(process.env[p.keyEnv] && process.env[p.keyEnv].trim()),
    keyEnv: p.keyEnv,
    available: false,
    lastOk: 0,
    lastFail: 0,
    failCount: 0,
    avgMs: 0,
    _times: []
  };
});

function updateStatus(id, ok, ms) {
  const s = _status[id];
  if (!s) return;
  const now = Date.now();
  if (ok) {
    s.lastOk = now;
    s.failCount = 0;
    s._times.push(ms);
    if (s._times.length > 20) s._times.shift();
    s.avgMs = Math.round(s._times.reduce((a, b) => a + b, 0) / s._times.length);
  } else {
    s.lastFail = now;
    s.failCount++;
  }
  s.available = ok;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Public API
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * llmChain — Try each provider in priority order; fall back to deterministic generator.
 *
 * @param {string} system - System prompt
 * @param {string} user - User message
 * @param {object} [opts] - Options: { maxProviders, preferEngine, timeout }
 * @returns {Promise<{text: string, engine: string, model?: string} | null>}
 */
async function llmChain(system, user, opts) {
  opts = opts || {};
  const maxProviders = opts.maxProviders || PROVIDERS.length;
  const timeout = opts.timeout || TIMEOUT_MS;
  const prefer = opts.preferEngine || '';

  // Sort providers: preferred first, then original order
  let order = PROVIDERS.slice();
  if (prefer) {
    const idx = order.findIndex(p => p.id === prefer);
    if (idx > 0) {
      const [pref] = order.splice(idx, 1);
      order.unshift(pref);
    }
  }

  const limit = Math.min(maxProviders, order.length);

  for (let i = 0; i < limit; i++) {
    const p = order[i];

    // Skip if provider needs an env key and it's absent (keyless providers run)
    if (p.keyEnv && (!process.env[p.keyEnv] || !process.env[p.keyEnv].trim())) {
      updateStatus(p.id, false, 0);
      continue;
    }

    const t0 = Date.now();
    try {
      const result = await p.call(system, user);
      const elapsed = Date.now() - t0;
      updateStatus(p.id, true, elapsed);
      if (result && result.text && result.text.trim()) {
        return {
          text: result.text.trim(),
          engine: p.id,
          model: result.model || MODELS[p.id][0]
        };
      }
      updateStatus(p.id, false, elapsed);
    } catch (e) {
      const elapsed = Date.now() - t0;
      updateStatus(p.id, false, elapsed);
      // Log but continue to next provider
      if (process.env.DEBUG_LLM) {
        process.stderr.write('[llm-chain] ' + p.id + ' failed: ' + (e.message || e) + ' (' + elapsed + 'ms)\n');
      }
    }
  }

  // All providers exhausted — use deterministic fallback
  return deterministicFallback(system, user);
}

/**
 * engineStatus — Return status array for all providers.
 *
 * @returns {Array<{id, name, keyPresent, keyEnv, available, lastOk, lastFail, failCount, avgMs}>}
 */
function engineStatus() {
  return PROVIDERS.map(p => {
    const s = Object.assign({}, _status[p.id]);
    delete s._times; // internal field
    return s;
  });
}

/**
 * getModels — Return the free model catalogue for a specific provider.
 *
 * @param {string} providerId
 * @returns {string[]}
 */
function getModels(providerId) {
  return MODELS[providerId] ? MODELS[providerId].slice() : [];
}

/**
 * getAllModels — Return full model catalogue for all providers.
 *
 * @returns {object}
 */
function getAllModels() {
  const result = {};
  for (const k in MODELS) {
    result[k] = MODELS[k].slice();
  }
  return result;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Exports
// ═══════════════════════════════════════════════════════════════════════════════

module.exports = {
  llmChain,
  engineStatus,
  deterministicFallback,
  getModels,
  getAllModels,
  PROVIDERS,
  MODELS,
  postJSON   // exposed for testing / external use
};

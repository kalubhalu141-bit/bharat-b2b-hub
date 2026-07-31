// ai_github.js — FREE GitHub Models LLM integration for Bharat B2B Hub
// Uses GitHub's free OpenAI-compatible endpoint. No paid key required.
// Falls back gracefully when no token is available.
const https = require('https');
const http = require('http');

const ENDPOINT = 'https://models.inference.ai.azure.com/chat/completions';

const FREE_MODELS = [
  { id:'gpt-4o-mini', name:'GPT-4o Mini', free:true, desc:'Fast, lightweight' },
  { id:'gpt-4.1-mini', name:'GPT-4.1 Mini', free:true, desc:'Latest mini' },
  { id:'Phi-3.5-mini-instruct', name:'Phi-3.5 Mini', free:true, desc:'Microsoft SLM' },
  { id:'Phi-3.5-MoE-instruct', name:'Phi-3.5 MoE', free:true, desc:'Mixture of Experts' },
  { id:'Meta-Llama-3.1-8B-Instruct', name:'Llama 3.1 8B', free:true, desc:'Meta AI' },
  { id:'Meta-Llama-3.1-70B-Instruct', name:'Llama 3.1 70B', free:true, desc:'Meta AI large' },
  { id:'Mistral-Nemo', name:'Mistral Nemo', free:true, desc:'Mistral 12B' },
  { id:'Ministral-3B', name:'Ministral 3B', free:true, desc:'Mistral tiny' },
  { id:'AI21-Jamba-1.5-Mini', name:'Jamba 1.5 Mini', free:true, desc:'AI21' },
  { id:'Cohere-command-r', name:'Command R', free:true, desc:'Cohere' },
  { id:'DeepSeek-V3', name:'DeepSeek V3', free:true, desc:'DeepSeek' },
  { id:'DeepSeek-R1', name:'DeepSeek R1', free:true, desc:'Reasoning model' }
];

function resolveToken(explicit) {
  if (explicit && String(explicit).trim()) return String(explicit).trim();
  if (process.env.GH_TOKEN && process.env.GH_TOKEN.trim()) return process.env.GH_TOKEN.trim();
  if (process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim()) return process.env.GITHUB_TOKEN.trim();
  try {
    const fs = require('fs');
    const home = process.env.HOME || process.env.USERPROFILE || 'C:/Users/drnik';
    const paths = [
      'C:/Users/drnik/.gh_token',
      home + '/.gh_token',
      home + '/.github-token'
    ];
    for (const p of paths) {
      if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8').trim();
    }
  } catch(e) {}
  return '';
}

function postJSON(url, data, token) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const opts = {
      hostname: parsed.hostname,
      port: 443,
      path: parsed.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token,
        'User-Agent': 'BharatB2BHub/2.0'
      },
      timeout: 45000
    };
    const req = https.request(opts, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(d);
          resolve({ status: res.statusCode, ok: res.statusCode === 200, data: j, raw: d.slice(0, 500) });
        } catch(e) {
          reject(new Error('BadJSON: ' + d.slice(0, 200)));
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.write(JSON.stringify(data));
    req.end();
  });
}

async function githubChat(opts) {
  const { messages, model = 'gpt-4o-mini', token, temperature = 0.4, max_tokens = 700 } = opts || {};
  const tk = resolveToken(token);
  if (!tk) return { ok: false, error: 'no-token', engine: 'github-models', model };
  if (!messages || !Array.isArray(messages) || !messages.length) {
    return { ok: false, error: 'empty-messages' };
  }
  
  try {
    const result = await postJSON(ENDPOINT, {
      model,
      messages,
      temperature,
      max_tokens: Math.min(1600, max_tokens)
    }, tk);
    
    if (!result.ok) {
      return {
        ok: false,
        error: 'http-' + result.status,
        detail: result.data && result.data.error ? result.data.error.message : (result.raw || ''),
        engine: 'github-models',
        model
      };
    }
    
    const text = (result.data.choices && result.data.choices[0] && 
                  result.data.choices[0].message && result.data.choices[0].message.content) || '';
    return { ok: true, text: text.trim(), model, engine: 'github-models' };
  } catch (e) {
    return { ok: false, error: 'fetch-failed: ' + (e && e.message || e), engine: 'github-models', model };
  }
}

async function githubProbe(token) {
  const tk = resolveToken(token);
  if (!tk) return { ok: false, error: 'no-token' };
  const r = await githubChat({
    model: 'gpt-4o-mini',
    token: tk,
    max_tokens: 4,
    messages: [{ role: 'user', content: 'reply with the single word: ok' }]
  });
  return r.ok ? { ok: true, model: r.model } : { ok: false, error: r.error, detail: r.detail };
}

module.exports = { ENDPOINT, FREE_MODELS, resolveToken, githubChat, githubProbe };

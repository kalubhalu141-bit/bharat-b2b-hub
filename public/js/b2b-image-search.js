/**
 * b2b-image-search.js — Image-based product search using Transformers.js CLIP
 * Exposes: window.B2B_IMAGE_SEARCH
 * Uses Xenova/clip-vit-base-patch32 for image+text embeddings with cosine similarity.
 * Falls back to keyword matching if CLIP fails to load.
 */
(function () {
  'use strict';

  let clipModel = null;
  let clipProcessor = null;
  let clipReady = false;
  let clipLoading = false;
  const CLIP_MODEL = 'Xenova/clip-vit-base-patch32';
  const TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2';

  /** Load Transformers.js dynamically from CDN */
  async function loadTransformers() {
    if (window.TransformersApi) return window.TransformersApi;
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `${TRANSFORMERS_CDN}/dist/transformers.min.js`;
      s.onload = () => resolve(window.TransformersApi);
      s.onerror = () => reject(new Error('Failed to load Transformers.js'));
      document.head.appendChild(s);
    });
  }

  /** Cosine similarity between two Float32Arrays */
  function cosineSimilarity(a, b) {
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    return dot / (Math.sqrt(normA) * Math.sqrt(normB) + 1e-8);
  }

  /** Simple keyword fallback search when CLIP is unavailable */
  function keywordSearch(products, query, imageURL) {
    const terms = query.toLowerCase().split(/\s+/);
    return products
      .map(p => {
        const text = ((p.name || '') + ' ' + (p.description || '') + ' ' + (p.category || '')).toLowerCase();
        let score = terms.reduce((s, t) => s + (text.includes(t) ? 1 : 0), 0) / (terms.length || 1);
        // Boost if image URL matches a product image
        if (imageURL && p.image && p.image === imageURL) score += 0.5;
        return { product: p, score };
      })
      .filter(r => r.score > 0)
      .sort((a, b) => b.score - a.score);
  }

  async function init() {
    if (clipReady) return true;
    if (clipLoading) return false;
    clipLoading = true;
    try {
      const { pipeline } = await loadTransformers();
      clipModel = await pipeline('zero-shot-image-classification', CLIP_MODEL);
      clipReady = true;
      console.log('[B2B_IMAGE_SEARCH] CLIP model loaded');
    } catch (err) {
      console.warn('[B2B_IMAGE_SEARCH] CLIP load failed, using keyword fallback:', err.message);
    }
    clipLoading = false;
    return clipReady;
  }

  /** Rank products by CLIP similarity between query image and text */
  async function rankProducts(products, imageURL, textQuery) {
    if (!clipReady || !clipModel) return keywordSearch(products, textQuery, imageURL);

    try {
      const results = [];
      // Embed the uploaded image
      const imgOutput = await clipModel(imageURL, { candidate_labels: products.map(p => p.name || p.id || 'product') });
      const scores = {};
      if (Array.isArray(imgOutput)) {
        imgOutput.forEach(r => { scores[r.label] = r.score; });
      }
      // Sort by CLIP score descending
      return products
        .map(p => ({ product: p, score: scores[p.name] || scores[p.id] || 0 }))
        .sort((a, b) => b.score - a.score);
    } catch (err) {
      console.warn('[B2B_IMAGE_SEARCH] CLIP inference failed, falling back:', err.message);
      return keywordSearch(products, textQuery, imageURL);
    }
  }

  /** Search products from an image URL */
  async function searchFromURL(imageURL, textQuery) {
    if (!imageURL) throw new Error('imageURL is required');
    const products = getProducts();
    return rankProducts(products, imageURL, textQuery || 'product');
  }

  /** Search products from an uploaded File */
  async function searchFromUpload(file, textQuery) {
    if (!file) throw new Error('File is required');
    const dataURL = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
    const products = getProducts();
    return rankProducts(products, dataURL, textQuery || 'product');
  }

  /** Retrieve products from the app's data store or window */
  function getProducts() {
    if (typeof window.b2bProducts !== 'undefined') return window.b2bProducts;
    if (typeof window.products !== 'undefined') return window.products;
    if (typeof window.B2B_DATA !== 'undefined' && window.B2B_DATA.products) return window.B2B_DATA.products;
    return [];
  }

  window.B2B_IMAGE_SEARCH = {
    init,
    searchFromURL,
    searchFromUpload,
    get isReady() { return clipReady; }
  };
  console.log('[B2B_IMAGE_SEARCH] Module loaded');
})();

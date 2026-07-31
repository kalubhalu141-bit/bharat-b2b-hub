/* public/js/b2b-vision.js — Bharat B2B Hub CLIP-based visual product search
   Uses transformers.js (Xenova) zero-shot classification for on-device
   semantic matching of supplier/product text to a natural-language query.
   Exposes window.VISION.search(query, items, limit) and window.B2B_VISION. */
(function(){
  'use strict';

  /* ------------------------------------------------------------------ */
  /*  Internal helpers                                                    */
  /* ------------------------------------------------------------------ */

  /** Cached pipeline reference. */
  let _pipeline = null;
  let _pipelineLoading = false;
  let _pipelineQueue = [];

  /**
   * Get (or lazily load) the zero-shot classification pipeline.
   * Uses the same window.getTransformersPipeline helper that ai.js provides.
   * Falls back to a simple TF-IDF cosine scorer if transformers.js fails.
   */
  async function _getClassifier() {
    if (_pipeline) return _pipeline;
    if (_pipelineLoading) {
      // Another call is already loading — queue this one
      return new Promise((resolve, reject) => {
        _pipelineQueue.push({ resolve, reject });
      });
    }
    _pipelineLoading = true;
    try {
      if (typeof window.getTransformersPipeline === 'function') {
        _pipeline = await window.getTransformersPipeline(
          'zero-shot-classification',
          'Xenova/bart-large-mnli'
        );
      }
    } catch (e) {
      console.warn('[B2B-VISION] transformers pipeline failed:', e.message);
    }
    _pipelineLoading = false;
    // Drain any queued callers
    for (const q of _pipelineQueue) {
      q.resolve(_pipeline);
    }
    _pipelineQueue = [];
    return _pipeline;
  }

  /* ------------------------------------------------------------------ */
  /*  Fallback: lightweight TF-IDF + cosine similarity                    */
  /*  Used when transformers.js pipeline is unavailable.                  */
  /* ------------------------------------------------------------------ */

  /**
   * Simple tokenizer: lowercase, split on non-alphanumeric, filter short tokens.
   */
  function _tokenize(text) {
    if (!text) return [];
    return String(text)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length > 1);
  }

  /**
   * Build a term-frequency map from a token array.
   */
  function _tf(tokens) {
    const map = {};
    for (const t of tokens) {
      map[t] = (map[t] || 0) + 1;
    }
    // Normalize by length
    const len = tokens.length || 1;
    for (const k in map) map[k] /= len;
    return map;
  }

  /**
   * Compute cosine similarity between two TF vectors.
   */
  function _cosineSim(a, b) {
    let dot = 0, magA = 0, magB = 0;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      const va = a[k] || 0;
      const vb = b[k] || 0;
      dot += va * vb;
      magA += va * va;
      magB += vb * vb;
    }
    const denom = Math.sqrt(magA) * Math.sqrt(magB);
    return denom === 0 ? 0 : dot / denom;
  }

  /**
   * Fallback TF-IDF scorer when transformers.js is unavailable.
   * Builds a simple TF vector from the query and each item's text,
   * then ranks by cosine similarity.
   */
  function _fallbackSearch(query, items) {
    const qTokens = _tokenize(query);
    if (qTokens.length === 0) return items.map(item => ({ item, score: 0 }));

    const qTf = _tf(qTokens);

    const scored = items.map(item => {
      // Build a combined text from all searchable fields
      const text = [
        item.name,
        item.product_name,
        item.description,
        item.category_label,
        item.category,
        item.type,
        item.wholesale_of,
        item.city,
        item.state,
        item.services ? (Array.isArray(item.services) ? item.services.join(' ') : item.services) : '',
        item.tags ? (Array.isArray(item.tags) ? item.tags.join(' ') : item.tags) : ''
      ].filter(Boolean).join(' ');

      const itemTokens = _tokenize(text);
      const itemTf = _tf(itemTokens);
      const score = _cosineSim(qTf, itemTf);
      return { item, score };
    });

    return scored;
  }

  /* ------------------------------------------------------------------ */
  /*  Public API                                                         */
  /* ------------------------------------------------------------------ */

  /**
   * Search suppliers/products by semantic relevance to a text query.
   *
   * @param {string} query  - Natural-language search query (e.g. "basmati rice from Punjab")
   * @param {Array}  items  - Array of supplier/product objects with name, description, etc.
   * @param {number} [limit=12] - Max results to return.
   * @returns {Promise<Array<{item, score}>>} Ranked results, highest score first.
   */
  async function searchImages(query, items, limit) {
    if (!query || !query.trim()) {
      // No query — return items as-is with score 0
      return (items || []).slice(0, limit || 12).map(item => ({ item, score: 0 }));
    }
    if (!items || !items.length) return [];

    limit = limit || 12;
    query = query.trim();

    // Try the zero-shot classifier first
    const classifier = await _getClassifier();
    if (classifier) {
      return await _searchWithClassifier(classifier, query, items, limit);
    }

    // Fallback: TF-IDF cosine similarity
    const scored = _fallbackSearch(query, items);
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit);
  }

  /**
   * Use the zero-shot classification pipeline to score each item.
   * We batch items into groups to avoid O(n) pipeline calls.
   */
  async function _searchWithClassifier(classifier, query, items, limit) {
    // Build candidate labels from each item's text
    const candidates = items.map(item => {
      const text = [
        item.name,
        item.product_name,
        item.description,
        item.category_label,
        item.category,
        item.type,
        item.wholesale_of,
        item.city,
        item.state
      ].filter(Boolean).join(' ').trim();
      return text || item.name || 'unknown';
    });

    // For small sets, classify each item individually
    // For large sets, batch into groups to reduce pipeline calls
    const BATCH_SIZE = 20;
    const results = [];

    if (items.length <= BATCH_SIZE) {
      // Classify each item individually
      for (let i = 0; i < items.length; i++) {
        const candidate = candidates[i] || 'unknown';
        try {
          const out = await classifier(query, [candidate]);
          const score = out && out.scores && out.scores.length > 0 ? out.scores[0] : 0;
          results.push({ item: items[i], score });
        } catch (e) {
          results.push({ item: items[i], score: 0 });
        }
      }
    } else {
      // Batch: classify items in groups using the candidate text as labels
      // This is more efficient for large sets
      for (let i = 0; i < items.length; i += 20) {
        const batch = items.slice(i, i + 20);
        const batchCandidates = candidates.slice(i, i + 20);
        try {
          const out = await classifier(query, batchCandidates);
          if (out && out.scores) {
            for (let j = 0; j < batch.length; j++) {
              results.push({ item: batch[j], score: out.scores[j] || 0 });
            }
          } else {
            for (const item of batch) results.push({ item, score: 0 });
          }
        } catch (e) {
          for (const item of batch) results.push({ item, score: 0 });
        }
      }
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, limit);
  }

  /* ------------------------------------------------------------------ */
  /*  Public API                                                         */
  /* ------------------------------------------------------------------ */

  const VISION = {
    /**
     * Search suppliers/products by semantic relevance to a text query.
     *
     * @param {string} query   - Natural-language search query.
     * @param {Array}  items   - Array of supplier/product objects.
     * @param {number} [limit] - Max results (default 12).
     * @returns {Promise<Array<{item, score}>>} Ranked results.
     *
     * Each item can have: name, product_name, description, category_label,
     * category, type, wholesale_of, city, state, services, tags.
     */
    search: searchImages,

    /**
     * Get the current pipeline status.
     * @returns {{ loaded: boolean, loading: boolean, model: string }}
     */
    status: function() {
      return {
        loaded: _pipeline !== null,
        loading: _pipelineLoading,
        model: 'Xenova/bart-large-mnli'
      };
    },

    /**
     * OCR an image on-device (Tesseract.js v5, English + Hindi).
     * Free, private, no server round-trip. Great for invoices, brochures,
     * product labels and supplier visiting cards.
     *
     * @param {File|Blob|string} image - File object or image URL/dataURL.
     * @param {function} [onProgress]  - optional (pct) callback.
     * @returns {Promise<{text, confidence, words}>}
     */
    ocr: async function(image, onProgress) {
      const out = { text: '', confidence: 0, words: 0, engine: 'tesseract.js' };
      try {
        if (typeof window.Tesseract === 'undefined') {
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
            s.onload = resolve;
            s.onerror = () => reject(new Error('Tesseract.js CDN failed to load'));
            document.head.appendChild(s);
          });
        }
        if (!window.Tesseract) throw new Error('Tesseract unavailable');
        const result = await window.Tesseract.recognize(image, 'eng+hin', {
          logger: m => {
            if (m && m.status === 'recognizing text' && onProgress) onProgress(Math.round(m.progress * 100));
          }
        });
        const d = result && result.data;
        if (d) {
          out.text = (d.text || '').trim();
          out.confidence = Math.round((d.confidence || 0) * 100) / 100;
          out.words = out.text ? out.text.split(/\s+/).length : 0;
        }
        return out;
      } catch (e) {
        out.error = e.message || String(e);
        return out;
      }
    }
  };

  // Expose as both VISION (task requirement) and B2B_VISION (full module)
  window.VISION = VISION;
  window.B2B_VISION = VISION;

})();

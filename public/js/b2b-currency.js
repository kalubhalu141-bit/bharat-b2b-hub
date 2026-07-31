/**
 * b2b-currency.js — Currency converter + unit converter + B2B calculators
 * Exposes: window.B2B_CALC
 * Currency rates cached for 1 hour. Unit conversion covers weight, length, area, volume.
 * Includes BMR, ROI, and profit margin calculators.
 */
(function () {
  'use strict';

  /** ---- Currency Conversion ---- */
  let rateCache = { rates: null, timestamp: 0 };
  const CACHE_TTL = 3600000; // 1 hour
  const API_URL = 'https://open.er-api.com/v6/latest/{from}';
  const FALLBACK_RATES = { USD: 1, INR: 83.5, EUR: 0.92, GBP: 0.79, CNY: 7.24, AED: 3.67 };

  async function fetchRates(from) {
    const now = Date.now();
    if (rateCache.rates && rateCache.timestamp > now - CACHE_TTL && rateCache.base === from) {
      return rateCache.rates;
    }
    try {
      const resp = await fetch(API_URL.replace('{from}', from.toUpperCase()));
      const data = await resp.json();
      if (data && data.rates) {
        rateCache = { rates: data.rates, timestamp: now, base: from.toUpperCase() };
        return data.rates;
      }
    } catch (err) {
      console.warn('[B2B_CALC] Currency API failed, using fallback rates:', err.message);
    }
    // Fallback: derive approximate rates
    if (from.toUpperCase() === 'INR') {
      const inv = {};
      Object.entries(FALLBACK_RATES).forEach(([k, v]) => { inv[k] = 1 / v * FALLBACK_RATES.INR; });
      inv.INR = 1;
      return inv;
    }
    return FALLBACK_RATES;
  }

  /**
   * Convert amount from one currency to another
   * @param {number} amount
   * @param {string} from - Source currency code (e.g. 'USD')
   * @param {string} to - Target currency code (e.g. 'INR')
   * @returns {Promise<number>} converted amount
   */
  async function convertCurrency(amount, from, to) {
    const rates = await fetchRates(from);
    const rate = rates[to.toUpperCase()];
    if (!rate) throw new Error(`Unknown currency: ${to}`);
    return amount * rate;
  }

  /** ---- Unit Conversion ---- */
  const UNITS = {
    // Weight: everything relative to kg
    kg: 1, lb: 0.453592, ton: 1000, quintal: 100,
    g: 0.001, oz: 0.0283495,
    // Length: everything relative to m
    m: 1, ft: 0.3048, inch: 0.0254, cm: 0.01, mm: 0.001, km: 1000,
    // Area: everything relative to sqm
    sqm: 1, sqft: 0.092903, acre: 4046.86, hectare: 10000, sqcm: 0.0001,
    // Volume: everything relative to litre
    l: 1, L: 1, gal: 3.78541, ml: 0.001, gallon: 3.78541,
  };

  /**
   * Convert a value between units (same dimension required)
   * @param {number} value
   * @param {string} fromUnit
   * @param {string} toUnit
   * @returns {number}
   */
  function convertUnit(value, fromUnit, toUnit) {
    const from = UNITS[fromUnit.toLowerCase()];
    const to = UNITS[toUnit.toLowerCase()];
    if (from === undefined || to === undefined) throw new Error(`Unknown unit: ${fromUnit} or ${toUnit}`);
    return value * (from / to);
  }

  /** ---- Calculators ---- */

  /** Basal Metabolic Rate (Mifflin-St Jeor) — for wellness section */
  function calcBMR(weightKg, heightCm, age, gender) {
    if (gender === 'female') return 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
    return 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
  }

  /** ROI = (gain - cost) / cost * 100 */
  function calcROI(cost, gain) {
    if (!cost) return 0;
    return ((gain - cost) / cost) * 100;
  }

  /** Profit margin = ((revenue - cost) / revenue) * 100 */
  function calcProfitMargin(revenue, cost) {
    if (!revenue) return 0;
    return ((revenue - cost) / revenue) * 100;
  }

  window.B2B_CALC = { convertCurrency, convertUnit, calcBMR, calcROI, calcProfitMargin };
  console.log('[B2B_CALC] Module loaded');
})();

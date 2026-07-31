/**
 * b2b-export.js — CSV / JSON / Excel export utilities
 * Exposes: window.B2B_EXPORT
 * Generates CSV, JSON downloads, and XLSX via SheetJS (loaded from CDN on demand).
 */
(function () {
  'use strict';

  /**
   * Convert an array of objects to a CSV string
   * @param {Array} data - Row data
   * @param {Array<string>} columns - Column keys to include (optional, uses all keys)
   * @returns {string} CSV content
   */
  function toCSV(data, columns) {
    if (!data || !data.length) return '';
    const cols = columns || Object.keys(data[0]);
    const escape = v => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const header = cols.map(escape).join(',');
    const rows = data.map(row => cols.map(c => escape(row[c])).join(','));
    return [header, ...rows].join('\r\n');
  }

  /**
   * Format data as JSON and trigger a browser download
   * @param {any} data - The data to serialize
   * @param {string} filename - Download filename (default: export.json)
   */
  function toJSON(data, filename) {
    const content = JSON.stringify(data, null, 2);
    downloadFile(content, filename || 'export.json', 'application/json');
  }

  /**
   * Trigger a browser file download
   * @param {string} content - File content
   * @param {string} filename - Filename with extension
   * @param {string} mimeType - MIME type
   */
  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'download';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  /** Load SheetJS (xlsx) from CDN on demand */
  function loadSheetJS() {
    return new Promise((resolve, reject) => {
      if (window.XLSX) { resolve(window.XLSX); return; }
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      s.onload = () => resolve(window.XLSX);
      s.onerror = () => reject(new Error('SheetJS failed to load'));
      document.head.appendChild(s);
    });
  }

  /**
   * Export data as .xlsx Excel file
   * @param {Object} sheets - { sheetName: [{...}] } multi-sheet support
   * @param {string} filename - Download filename
   */
  async function toExcel(sheets, filename) {
    try {
      const XLSX = await loadSheetJS();
      const wb = XLSX.utils.book_new();
      Object.entries(sheets).forEach(([name, data]) => {
        const ws = XLSX.utils.json_to_sheet(data);
        XLSX.utils.book_append_sheet(wb, ws, name);
      });
      XLSX.writeFile(wb, filename || 'export.xlsx');
    } catch (err) {
      console.error('[B2B_EXPORT] Excel export failed:', err);
      // Fallback to CSV
      const firstSheet = Object.values(sheets)[0];
      if (firstSheet) {
        downloadFile(toCSV(firstSheet), (filename || 'export') + '.csv', 'text/csv');
      }
    }
  }

  /** Convenience: export suppliers as XLSX */
  async function exportSuppliers(suppliers) {
    const data = (suppliers || []).map(s => ({
      Name: s.name || s.companyName || '',
      City: s.city || '',
      State: s.state || '',
      Country: s.country || 'India',
      Phone: s.phone || '',
      Rating: s.rating || '',
      Products: (s.products || []).join(', ')
    }));
    await toExcel({ Suppliers: data }, 'suppliers.xlsx');
  }

  /** Convenience: export products as XLSX */
  async function exportProducts(products) {
    const data = (products || []).map(p => ({
      Name: p.name || '',
      Category: p.category || '',
      Price: p.price || '',
      MOQ: p.moq || '',
      Unit: p.unit || '',
      Supplier: p.supplierName || ''
    }));
    await toExcel({ Products: data }, 'products.xlsx');
  }

  /** Convenience: export RFQs as XLSX */
  async function exportRFQs(rfqs) {
    const data = (rfqs || []).map(r => ({
      ID: r.id || '',
      Product: r.product || '',
      Quantity: r.quantity || '',
      Status: r.status || 'Pending',
      Date: r.date || '',
      Supplier: r.supplierName || ''
    }));
    await toExcel({ RFQs: data }, 'rfqs.xlsx');
  }

  window.B2B_EXPORT = { toCSV, toJSON, downloadFile, toExcel, exportSuppliers, exportProducts, exportRFQs };
  console.log('[B2B_EXPORT] Module loaded');
})();

/**
 * b2b-report.js — PDF / sourcing report generator
 * Exposes: window.B2B_REPORT
 * Generates formatted HTML reports that can be printed as PDF via window.print().
 * Uses @media print CSS for clean output. Includes sourcing and comparison reports.
 */
(function () {
  'use strict';

  const BRAND = {
    orange: '#ff6a00',
    deep: '#1a1a2e',
    line: '#e8e8ef',
    bg: '#f4f5f7',
    card: '#fff'
  };

  /** Base HTML template with print-friendly CSS */
  function wrapHTML(title, body) {
    return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${title}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; color: ${BRAND.deep}; background: ${BRAND.bg}; padding: 24px; line-height: 1.6; }
  .header { border-bottom: 3px solid ${BRAND.orange}; padding-bottom: 12px; margin-bottom: 24px; }
  .header h1 { font-size: 22px; color: ${BRAND.deep}; }
  .header .subtitle { color: #666; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px; }
  th, td { padding: 8px 12px; text-align: left; border-bottom: 1px solid ${BRAND.line}; }
  th { background: ${BRAND.deep}; color: #fff; font-weight: 600; }
  tr:nth-child(even) { background: #f9f9fc; }
  .metric { display: inline-block; background: ${BRAND.card}; border: 1px solid ${BRAND.line}; border-radius: 8px; padding: 12px 16px; margin: 4px 8px 4px 0; min-width: 140px; }
  .metric .label { font-size: 11px; color: #666; text-transform: uppercase; }
  .metric .value { font-size: 20px; font-weight: 700; color: ${BRAND.orange}; }
  .section { margin: 20px 0; }
  .section h2 { font-size: 16px; color: ${BRAND.deep}; border-left: 4px solid ${BRAND.orange}; padding-left: 8px; margin-bottom: 8px; }
  .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid ${BRAND.line}; font-size: 11px; color: #999; text-align: center; }
  .btn-print { display: inline-block; background: ${BRAND.orange}; color: #fff; border: none; padding: 10px 24px; border-radius: 6px; cursor: pointer; font-size: 14px; margin: 8px 4px; }
  .btn-print:hover { opacity: 0.9; }
  .comparison { display: flex; gap: 16px; flex-wrap: wrap; }
  .comparison .card { flex: 1; min-width: 280px; background: ${BRAND.card}; border: 1px solid ${BRAND.line}; border-radius: 8px; padding: 16px; }
  @media print {
    body { background: #fff; padding: 0; font-size: 12px; }
    .btn-print { display: none !important; }
    .no-print { display: none !important; }
    .header { border-bottom-width: 2px; }
    .metric { border: 1px solid #ccc; }
    table { page-break-inside: avoid; }
  }
</style></head><body>
<div class="no-print" style="margin-bottom:16px;text-align:right">
  <button class="btn-print" onclick="window.print()">🖨️ Print / Save as PDF</button>
</div>
${body}
<div class="footer Bharat B2B Hub Report — Generated ${new Date().toLocaleDateString('en-IN')}</div>
</body></html>`;
  }

  /** Render a metrics bar from key-value pairs */
  function metricsBar(metrics) {
    return metrics.map(m =>
      `<div class="metric"><div class="label">${m.label}</div><div class="value">${m.value}</div></div>`
    ).join('');
  }

  /** Generate sourcing report HTML and open in new window for printing */
  function generateSourcingReport(supplierData, analysisData) {
    const suppliers = Array.isArray(supplierData) ? supplierData : [supplierData];
    const analysis = analysisData || {};

    const metrics = [
      { label: 'Suppliers Found', value: suppliers.length },
      { label: 'Avg Rating', value: analysis.avgRating || '—' },
      { label: 'Best Price', value: analysis.bestPrice || '—' },
      { label: 'Est. Savings', value: analysis.savings || '—' },
    ];

    const rows = suppliers.map(s => `<tr>
      <td><strong>${s.name || s.companyName || 'N/A'}</strong></td>
      <td>${[s.city, s.state, s.country].filter(Boolean).join(', ')}</td>
      <td>${s.rating || '—'}</td>
      <td>${s.price || s.minOrder || '—'}</td>
      <td>${(s.products || []).slice(0, 3).join(', ')}</td>
    </tr>`).join('');

    const body = `
      <div class="header">
        <h1>📦 Sourcing Report</h1>
        <div class="subtitle">Product sourcing analysis — Bharat B2B Hub</div>
      </div>
      <div class="section">${metricsBar(metrics)}</div>
      <div class="section">
        <h2>Supplier Details</h2>
        <table><thead><tr>
          <th>Supplier</th><th>Location</th><th>Rating</th><th>Price / MOQ</th><th>Products</th>
        </tr></thead><tbody>${rows || '<tr><td colspan="5">No supplier data</td></tr>'}</tbody></table>
      </div>
      ${analysis.notes ? `<div class="section"><h2>Analysis Notes</h2><p>${analysis.notes}</p></div>` : ''}
    `;

    const win = window.open('', '_blank');
    if (win) {
      win.document.write(wrapHTML('Sourcing Report — Bharat B2B Hub', body));
      win.document.close();
    }
  }

  /** Side-by-side comparison report */
  function generateComparisonReport(comparisonData) {
    const items = Array.isArray(comparisonData) ? comparisonData : Object.values(comparisonData);
    if (!items.length) return;

    const cards = items.map(item => {
      const fields = Object.entries(item)
        .map(([k, v]) => `<p><strong>${k}:</strong> ${Array.isArray(v) ? v.join(', ') : v}</p>`)
        .join('');
      return `<div class="card">${fields}</div>`;
    }).join('');

    const body = `
      <div class="header">
        <h1>📊 Supplier Comparison</h1>
        <div class="subtitle">Side-by-side comparison — Bharat B2B Hub</div>
      </div>
      <div class="section"><div class="comparison">${cards}</div></div>
    `;

    const win = window.open('', '_blank');
    if (win) {
      win.document.write(wrapHTML('Comparison Report — Bharat B2B Hub', body));
      win.document.close();
    }
  }

  /** Export raw HTML content as a downloadable .html file */
  function exportAsHTML(content, title) {
    const full = typeof content === 'string' && content.startsWith('<!DOCTYPE')
      ? content
      : wrapHTML(title || 'Report', content || '<p>No content</p>');
    const blob = new Blob([full], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (title || 'report').replace(/[^a-z0-9]/gi, '_') + '.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  window.B2B_REPORT = { generateSourcingReport, generateComparisonReport, exportAsHTML };
  console.log('[B2B_REPORT] Module loaded');
})();

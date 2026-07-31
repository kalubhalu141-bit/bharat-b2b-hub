/* b2b-advanced-features.js — Advanced B2B features: writing reviews/ratings, image gallery lightbox, email supplier button, multi-price display */
(function(){
'use strict';

// ====== SUPPLIER REVIEWS (localStorage) ======
const REV_KEY = 'b2b_reviews';
function loadRev() { try{return JSON.parse(localStorage.getItem(REV_KEY)||'{}')}catch(e){return{}} }
function saveRev(r) { localStorage.setItem(REV_KEY, JSON.stringify(r)) }

window.B2B_REVIEWS = {
  getReviews(supplierId) {
    return (loadRev()[supplierId]||[]).slice(-20);
  },
  addReview(supplierId, data) {
    const all = loadRev();
    if (!all[supplierId]) all[supplierId] = [];
    all[supplierId].push({
      id:'R'+Date.now().toString(36), rating:Math.min(5,Math.max(1,parseInt(data.rating||5))),
      comment: (data.comment||'').trim().slice(0,500), author: data.author||'Anonymous',
      time: new Date().toISOString()
    });
    saveRev(all);
    return all[supplierId].slice(-20);
  },
  getAverage(supplierId) {
    const revs = loadRev()[supplierId]||[];
    if (!revs.length) return null;
    const avg = revs.reduce((s,r)=>s+r.rating,0)/revs.length;
    return { avg: +avg.toFixed(1), count: revs.length };
  }
};

// ====== TRADE ALERTS UI ======
const ALERT_KEY = 'b2b_alerts';
window.B2B_ALERTS = {
  getAlerts() {
    try{ return JSON.parse(localStorage.getItem(ALERT_KEY)||'[]'); }catch(e){ return []; }
  },
  addAlert(search) {
    const alerts = this.getAlerts();
    if (alerts.length >= 10) { return { error:'Max 10 saved searches' };}
    if (alerts.some(a=>a.q===search.q&&a.category===search.category)) { return { error:'Search already saved' };}
    alerts.push({ ...search, id:'A'+Date.now().toString(36), created:new Date().toISOString() });
    localStorage.setItem(ALERT_KEY, JSON.stringify(alerts));
    return { ok:true, count:alerts.length };
  },
  removeAlert(id) {
    const alerts = this.getAlerts().filter(a=>a.id!==id);
    localStorage.setItem(ALERT_KEY, JSON.stringify(alerts));
    return alerts;
  },
  checkAlerts(suppliers) {
    const alerts = this.getAlerts();
    if (!alerts.length || !suppliers) return [];
    const matches = [];
    for (const a of alerts) {
      const q = (a.q||'').toLowerCase();
      const cat = a.category||'';
      let count = suppliers.filter(s => {
        if (cat && s.category !== cat) return false;
        if (q && !(s.name||'').toLowerCase().includes(q) && !(s.category_label||'').toLowerCase().includes(q)) return false;
        return true;
      }).length;
      if (count) matches.push({ alert:a, count });
    }
    return matches;
  }
};

// ====== PRODUCT IMAGE GALLERY ======
window.B2B_GALLERY = {
  open(images, title) {
    const modal = document.getElementById('modal');
    const box = document.getElementById('modalBox');
    const imgs = Array.isArray(images) && images.length ? images : ['https://via.placeholder.com/400x300?text=No+Image'];
    let html = `<div class="modal-head"><h3>📸 ${title||'Gallery'}</h3><button class="x" onclick="closeModal()">✕</button></div>
      <div class="modal-body"><div style="text-align:center">`;
    imgs.forEach((img,i) => {
      html += `<img src="${img}" style="max-width:100%;max-height:400px;border-radius:8px;margin:4px;${i>0?'max-height:120px;width:auto':''}" onclick="this.requestFullscreen?.()">`;
    });
    html += '</div></div>';
    box.innerHTML = html;
    modal.classList.add('open');
  }
};

// ====== SUPPLIER PRICE DISPLAY ======
window.B2B_PRICE = {
  formatSupplierPrice(supplier, product) {
    const p = product || {};
    const s = supplier || {};
    if (p.priceMin) {
      return `₹${Number(p.priceMin).toLocaleString('en-IN')}${p.priceMax ? ' - ₹'+Number(p.priceMax).toLocaleString('en-IN') : ''}${p.currency && p.currency!=='INR' ? ' ('+p.currency+')' : ''}`;
    }
    if (s.priceMin) {
      return `₹${Number(s.priceMin).toLocaleString('en-IN')}${s.priceMax ? ' - ₹'+Number(s.priceMax).toLocaleString('en-IN') : ''}`;
    }
    return 'Contact for price';
  }
};

// ====== EMAIL SUPPLIER ======
window.B2B_MAIL = {
  compose(supplier, product) {
    const s = supplier || {};
    const subject = encodeURIComponent(`Enquiry: ${product||'Products'} - Bharat B2B Hub`);
    const body = encodeURIComponent(
`Dear ${s.name||'Sir/Madam'},

We found your listing on Bharat B2B Hub and are interested in your products.

Could you please share:
- Product catalog/price list
- MOQ and lead time
- Payment terms
- Delivery options

Looking forward to your response.

Regards,
[Your Company Name]
[Your Phone]
[Bharat B2B Hub]`
    );
    if (s.email) {
      window.open(`mailto:${s.email}?subject=${subject}&body=${body}`);
    } else {
      // Copy enquiry to clipboard
      const text = `Dear ${s.name||'Sir/Madam'},\n\nWe found your listing on Bharat B2B Hub and are interested in your products.\n\nCould you please share:\n- Product catalog/price list\n- MOQ and lead time\n- Payment terms\n- Delivery options\n\nRegards,\n[Your Company Name]`;
      navigator.clipboard.writeText(text).then(()=>{
        const t = document.getElementById('toast');
        if(t){ t.textContent='📋 Enquiry copied! Paste in email.'; t.classList.add('show'); clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove('show'),2500); }
      });
    }
  }
};

})();

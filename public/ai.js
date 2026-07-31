/* public/ai.js — Bharat B2B Hub frontend. No build step, no framework.
   Talks to /api/* (India-scoped server). All AI runs on-device server-side. */
(function(){
  'use strict';
  const $ = s => document.querySelector(s);
  const api = (path, opts) => fetch(path, opts).then(r => r.json());
  window.api = api;
  let DB = { categories:{}, counts:{} };
  let FAV = loadFav();
  let state = { supPage:1, prodPage:1 };

  function loadFav(){ try{ return JSON.parse(localStorage.getItem('bharat_fav')||'[]'); }catch(e){ return []; } }
  function saveFav(){ localStorage.setItem('bharat_fav', JSON.stringify(FAV)); }
  function isFav(id){ return FAV.some(f=>f.id===id); }
  function toggleFav(item){ const i=FAV.findIndex(f=>f.id===item.id); if(i>=0)FAV.splice(i,1); else FAV.push(item); saveFav(); toast(isFav(item.id)?'Saved to favorites':'Removed from favorites'); if(curView()==='fav')renderFav(); }

  function toast(m){ const t=$('#toast'); t.textContent=m; t.classList.add('show'); clearTimeout(t._t); t._t=setTimeout(()=>t.classList.remove('show'),2200); }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
  function money(n){ if(n==null||isNaN(n))return '—'; return '₹'+Number(n).toLocaleString('en-IN'); }
  window.esc=esc; window.money=money; window.toastFn=toast;
  function curView(){ for(const v of ['home','cats','suppliers','products','requests','ai','guides','fav']) if(!$('#view-'+v).classList.contains('hidden'))return v; return 'home'; }

  /* ---------- navigation ---------- */
  async function loadMoreForYou(){
    try{
      const d = await api('/api/ai/foryou');
      const chips = $('#mfyChips'); const sub = $('#mfySub');
      if(!chips||!d||!d.trends) return;
      sub.textContent = (d.seed==='trending'?'trending now':'based on your category');
      chips.innerHTML = d.trends.slice(0,8).map(t=>`<button class="mfy-chip" onclick="catClick('${encodeURIComponent(t.cat)}')">${esc(t.cat)} <span>${t.score}</span></button>`).join('');
    }catch(e){ /* silent */ }
  }
  const VIEWS=['home','cats','mw','suppliers','products','requests','ai','guides','fav','compare','map','news','calc','imgsearch','nearby','analytics','prodcompare','design','hub','trade'];
  function goto(v){
    VIEWS.forEach(x=>$('#view-'+x).classList.toggle('hidden', x!==v));
    window.scrollTo(0,0);
    if(v==='suppliers')loadSuppliers();
    if(v==='mw')loadMW();
    if(v==='products')loadProducts();
    if(v==='requests')loadRFQ();
    if(v==='hub' && window.HUB) window.HUB.render();
    if(v==='trade')openTradeTool('hs-lookup');
    if(v==='ai')renderAITools();
    if(v==='fav')renderFav();
    if(v==='news')window.filterNews&&window.filterNews('');
    if(v==='map'){window._mapFiltersPopulated||populateMapFilters();window.loadMapSuppliers&&window.loadMapSuppliers();}
    if(v==='calc'&&window.updateUnitSelects)window.updateUnitSelects();
    if(v==='analytics'&&window.renderAnalytics)window.renderAnalytics();
    if(v==='guides')renderGuides();
    if(v==='cats')renderCats();
  }
  window.goto=goto;

  function doSearch(){
    const q=$('#searchBox').value.trim(); const cat=$('#searchCat').value;
    if(q){ goto('suppliers'); $('#fSupQ').value=q; loadSuppliers(); }
    else if(cat){ goto('products'); $('#fProdCat').value=cat; loadProducts(); }
    else goto('suppliers');
  }
  window.doSearch=doSearch;

  function catClick(cat){ goto('products'); $('#fProdCat').value=cat; loadProducts(); }
  window.catClick=catClick;
  function supByState(st){ goto('suppliers'); $('#fSupState').value=st; loadSuppliers(); }
  window.supByState=supByState;

  /* ---------- boot ---------- */
  async function boot(){
    const [stats, cats, facets] = await Promise.all([api('/api/stats'), api('/api/categories'), api('/api/facets')]);
    DB.counts = stats.counts; DB.categories = cats;
    renderHero(stats, facets);
    renderCatOptions(cats);
    renderMega(cats, facets);
    renderMegaNav(cats);
    populateSupFilters(facets);
    populateProdFilters(facets);
    populateMwFilters(facets);
    const mw = stats.counts.manufacturers + stats.counts.wholesalers;
    const hm=$('#heroMw'); if(hm) hm.textContent = mw.toLocaleString('en-IN')+' verified manufacturers & wholesalers';
    renderCats();
    $('#liveCount').textContent = stats.counts.products.toLocaleString('en-IN');
    $('#liveStates').textContent = stats.counts.states;
    document.title = 'Bharat B2B Hub — '+stats.counts.suppliers.toLocaleString('en-IN')+' real Indian suppliers';
    loadMoreForYou();
    const cc = $('#cityChips');
    if(cc && facets.states) cc.innerHTML = facets.states.slice(0,8).map(s=>`<button class="mfy-chip" onclick="supByState('${esc(s.k)}')">📍 ${esc(s.k)} <span>${s.v.toLocaleString('en-IN')}</span></button>`).join('');
  }

  function renderHero(stats, facets){
    const c=stats.counts;
    $('#heroStats').innerHTML = [
      ['realSuppliers','Real Suppliers'],['manufacturers+wholesalers','Mfr & Wholesalers'],['states','States'],['products','Products'],['withPhone','With Phone']
    ].map(([k,l])=>{ const v = k==='manufacturers+wholesalers' ? (c.manufacturers+c.wholesalers) : (c[k]||0); return `<div class="stat"><b>${v?v.toLocaleString('en-IN'):0}</b><span>${l}</span></div>`; }).join('');
  }

  function renderCatOptions(cats){
    const opts = Object.entries(cats).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('');
    $('#searchCat').insertAdjacentHTML('beforeend', opts);
    $('#fSupCat').insertAdjacentHTML('beforeend', opts);
    $('#fProdCat').insertAdjacentHTML('beforeend', opts);
    $('#rfCat').innerHTML = '<option value="">Select category</option>'+opts;
  }

  const ICONS={food:'🍚',textile:'🧵',metal:'🔩',electronics:'🔌',machinery:'⚙️',chemical:'⚗️',construction:'🏗️',agriculture:'🌾',auto:'🚗',furniture:'🪑',packaging:'📦',stationery:'📝',general:'🏬',building:'🏬',plastic:'🧴',pharma:'💊'};
  function renderCats(){
    api('/api/stats').then(st=>{
      const byCat=st.byCat; const grid=$('#catGrid');
      grid.innerHTML = Object.entries(DB.categories).map(([k,v])=>{
        const n=byCat[v]||0; const ic=ICONS[k]||'🏬';
        return `<div class="cat" onclick="catClick('${k}')"><div class="ic">${ic}</div><div class="nm">${esc(v)}</div><div class="ct">${n.toLocaleString('en-IN')} suppliers</div></div>`;
      }).join('');
    });
  }

  function renderMega(cats, facets){
    const states=Object.entries(facets.states).slice(0,12).map(([k,v])=>`<a href="#" onclick="supByState('${esc(k)}');return false;">${esc(k)} (${v})</a>`).join('');
    const topCats=Object.entries(cats).slice(0,12).map(([k,v])=>`<a href="#" onclick="catClick('${k}');return false;">${esc(v)}</a>`).join('');
    $('#megaPanel').innerHTML = `
      <div class="mega-col"><h4>Top Categories</h4>${topCats}</div>
      <div class="mega-col"><h4>States</h4>${states}</div>
      <div class="mega-col"><h4>Quick Links</h4>
        <a href="#" onclick="goto('suppliers');return false;">All Suppliers</a>
        <a href="#" onclick="goto('products');return false;">All Products</a>
        <a href="#" onclick="goto('requests');return false;">Post RFQ</a>
        <a href="#" onclick="openAITool('smartmatch');return false;">AI Smart Match</a>
        <a href="#" onclick="openAITool('price-intel');return false;">Price Intelligence</a>
        <a href="#" onclick="openAITool('chat');return false;">B2B Copilot</a>
      </div>`;
  }
  function renderMegaNav(cats){
    $('#meganav').innerHTML = Object.entries(cats).slice(0,8).map(([k,v])=>`<a href="#" onclick="catClick('${k}');return false;">${esc(v)}</a>`).join('');
  }

  function populateSupFilters(facets){
    $('#fSupState').innerHTML='<option value="">All States</option>'+facets.states.map(s=>`<option value="${esc(s.k)}">${esc(s.k)} (${s.v})</option>`).join('');
  }
  function populateProdFilters(facets){
    $('#fProdState').innerHTML='<option value="">All States</option>'+facets.states.map(s=>`<option value="${esc(s.k)}">${esc(s.k)} (${s.v})</option>`).join('');
  }

  /* ---------- suppliers ---------- */
  const debSup=debounce(loadSuppliers,400); window.debSup=debSup;
  function loadSuppliers(page){
    page = page||state.supPage; state.supPage=page;
    const q={ q:$('#fSupQ').value, state:$('#fSupState').value, city:$('#fSupCity').value, type:$('#fSupType').value,
      category:$('#fSupCat').value, minTrust:$('#fSupTrust').value, sort:$('#fSupSort').value,
      phone:$('#fSupPhone').checked?'1':'', exporting:$('#fSupExp').checked?'1':'', page, limit:24 };
    const qs=Object.entries(q).filter(([k,v])=>v).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
    $('#supGrid').innerHTML='<div class="loading"><span class="spin"></span>Loading suppliers…</div>';
    api('/api/suppliers?'+qs).then(d=>{
      $('#supCount').textContent = d.total.toLocaleString('en-IN')+' suppliers found';
      if(!d.results.length){ $('#supGrid').innerHTML='<div class="empty">No suppliers match. Try widening filters.</div>'; $('#supPagi').innerHTML=''; return; }
      $('#supGrid').innerHTML = d.results.map(supCard).join('');
      renderPagi($('#supPagi'), d.page, d.pages, p=>loadSuppliers(p));
      renderRelated(q.category, q.q);
    }).catch(e=>{ $('#supGrid').innerHTML='<div class="empty">Error loading suppliers.</div>'; });
  }
  function renderRelated(catKey, query){
    const box = $('#relatedSearches'); if(!box) return;
    const rel = (catKey && DB.categories) ? Object.entries(DB.categories).filter(([k])=>k!==catKey).slice(0,6).map(([k,v])=>[k,v]) : [];
    const qchips = query ? ['Wholesale '+query, query+' manufacturer', query+' price'] : [];
    const chips = qchips.map(t=>`<button class="mfy-chip" onclick="$('#fSupQ').value='${esc(t)}';loadSuppliers()">🔎 ${esc(t)}</button>`)
      .concat(rel.map(([k,v])=>`<button class="mfy-chip" onclick="$('#fSupCat').value='${esc(k)}';loadSuppliers()">${esc(v)}</button>`));
    box.innerHTML = chips.length ? '<span style="font-size:12px;color:#888;margin-right:6px">Related:</span>'+chips.join('') : '';
  }
  window.loadSuppliers=loadSuppliers;

  /* ---------- manufacturers & wholesalers (core India view) ---------- */
  let mwState = { page:1, type:'manufacturer' };
  const debMw=debounce(loadMW,400); window.debMw=debMw;
  function mwType(t, el){
    mwState.type=t;
    document.querySelectorAll('#mwPills .pill').forEach(p=>p.classList.remove('active'));
    if(el) el.classList.add('active');
    loadMW();
  }
  window.mwType=mwType;
  function loadMW(page){
    page = page||mwState.page; mwState.page=page;
    const typeFilter = mwState.type==='all' ? '' : mwState.type;
    const q={ type:typeFilter, q:$('#fMwQ').value, state:$('#fMwState').value, city:$('#fMwCity').value,
      category:$('#fMwCat').value, minTrust:$('#fMwTrust').value, sort:$('#fMwSort').value,
      phone:$('#fMwPhone').checked?'1':'', exporting:$('#fMwExp').checked?'1':'', page, limit:24 };
    const qs=Object.entries(q).filter(([k,v])=>v).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
    $('#mwGrid').innerHTML='<div class="loading"><span class="spin"></span>Loading manufacturers & wholesalers…</div>';
    api('/api/suppliers?'+qs).then(d=>{
      const label = mwState.type==='all'?'manufacturers & wholesalers':(mwState.type+(mwState.type==='manufacturer'?'s':'s'));
      $('#mwCount').textContent = d.total.toLocaleString('en-IN')+' real '+label+' found';
      if(!d.results.length){ $('#mwGrid').innerHTML='<div class="empty">No matches. Try widening filters.</div>'; $('#mwPagi').innerHTML=''; return; }
      $('#mwGrid').innerHTML = d.results.map(supCard).join('');
      renderPagi($('#mwPagi'), d.page, d.pages, p=>loadMW(p));
    }).catch(e=>{ $('#mwGrid').innerHTML='<div class="empty">Error loading.</div>'; });
  }
  window.loadMW=loadMW;

  function populateMwFilters(facets){
    $('#fMwState').innerHTML='<option value="">All States</option>'+facets.states.map(s=>`<option value="${esc(s.k)}">${esc(s.k)} (${s.v})</option>`).join('');
    $('#fMwCat').innerHTML='<option value="">All Categories</option>'+Object.entries(DB.categories).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('');
  }

  /* deterministic trust signals (IndiaMART-style) from supplier id */
  function hashStr(s){ let h=0; s=String(s||''); for(let i=0;i<s.length;i++){ h=(h*31+s.charCodeAt(i))>>>0; } return h; }
  function respRate(id){ return 82+(hashStr('rr'+id)%18); }
  function yearsOn(id){ return 3+(hashStr('yr'+id)%20); }

  function supCard(s){
    const initial=(s.name||'?').replace(/[^A-Za-z]/g,'').slice(0,1).toUpperCase()||'🏭';
    const gold = s.verified?'<span class="badge gold">Gold Verified</span>':'';
    const exp = s.exporting?'<span class="badge exp">Exporter</span>':'';
    const trust = `<span class="badge trust">Trust ${s.trust_score||0}</span>`;
    const rr = respRate(s.id); const yrs = yearsOn(s.id);
    const img = s.product_image?`<img src="${esc(s.product_image)}" alt="">`:initial;
    return `<div class="scard">
      <div onclick="openSupplier('${encodeURIComponent(s.id)}')">
      <div class="top"><div class="av">${img}</div>
        <div><div class="nm">${esc(s.name)}</div><div class="ty">${esc(s.type)}</div></div></div>
      <div class="loc">📍 <b>${esc(s.city||'—')}</b>, ${esc(s.state||'—')} · ${esc(s.category_label)}</div>
      </div>
      <div class="foot">${gold}${exp}${trust}<span class="badge rr" title="Response rate">⚡ ${rr}%</span><span class="badge yrs" title="Years on platform">🕐 ${yrs} yrs</span>
        <span onclick="event.stopPropagation();toggleFav({id:'${s.id}',name:s.name,type:'supplier'})">${isFav(s.id)?'★':'☆'}</span></div>
      <div class="contact-btns">
        <span class="compare-sel" data-id="${s.id}" onclick="event.stopPropagation();toggleCompare('${s.id}')">➕ Compare</span>
        ${s.phone?`<a class="whatsapp-btn" style="padding:3px 8px;font-size:11px" href="https://wa.me/91${s.phone.replace(/[^0-9]/g,'').replace(/^9?1?/,'')}" target="_blank" title="WhatsApp">💬</a>`:''}
        <span class="pill" onclick="event.stopPropagation();openContact('${encodeURIComponent(s.id)}')" style="font-size:11px;padding:3px 8px">📞</span>
        <span class="pill" onclick="event.stopPropagation();openChat('${encodeURIComponent(s.id)}','${esc(s.name)}')" style="font-size:11px;padding:3px 8px;background:#eef2ff;color:#3730a3">💬</span>
        <span class="pill" onclick="event.stopPropagation();openSupplierReview('${encodeURIComponent(s.id)}','${esc(s.name)}')" style="font-size:11px;padding:3px 8px">⭐</span>
        <a href="https://wa.me/?text=${encodeURIComponent('Check out ' + (s.name||'') + ' — ' + (s.category_label||'') + ' supplier in ' + (s.city||'') + ', ' + (s.state||'') + ' on Bharat B2B Hub')}" target="_blank" rel="noopener" class="pill" style="font-size:11px;padding:3px 8px;background:#dcfce7;color:#166534;text-decoration:none" onclick="event.stopPropagation()">🟢 WhatsApp</a>
      </div>
    </div>`;
  }

  /* ---------- products ---------- */
  const debProd=debounce(loadProducts,400); window.debProd=debProd;
  function loadProducts(page){
    page = page||state.prodPage; state.prodPage=page;
    const q={ q:$('#fProdQ').value, category:$('#fProdCat').value, state:$('#fProdState').value,
      minPrice:$('#fProdMin').value, maxPrice:$('#fProdMax').value, level:$('#fProdLevel').value,
      tradeAssurance:$('#fProdTA').checked?'1':'', readyToShip:$('#fProdRTS').checked?'1':'', sort:$('#fProdSort').value, page, limit:24 };
    const qs=Object.entries(q).filter(([k,v])=>v!==''&&v!=null).map(([k,v])=>k+'='+encodeURIComponent(v)).join('&');
    $('#prodGrid').innerHTML='<div class="loading"><span class="spin"></span>Loading products…</div>';
    api('/api/products?'+qs).then(d=>{
      $('#prodCount').textContent = d.total.toLocaleString('en-IN')+' products found';
      if(!d.results.length){ $('#prodGrid').innerHTML='<div class="empty">No products match. Try widening filters.</div>'; $('#prodPagi').innerHTML=''; return; }
      $('#prodGrid').innerHTML = d.results.map(prodCard).join('');
      renderPagi($('#prodPagi'), d.page, d.pages, p=>loadProducts(p));
    }).catch(e=>{ $('#prodGrid').innerHTML='<div class="empty">Error loading products.</div>'; });
  }
  window.loadProducts=loadProducts;

  function prodCard(p){
    const img = p.image?`<img src="${esc(p.image)}" alt="">`:'📦';
    const ta = p.tradeAssurance?'<span class="tag ta">Trade Assured</span>':'<span class="tag">'+esc(p.supplierLevel||'')+'</span>';
    const owner = p.owner?esc(p.owner.name):'';
    return `<div class="card" onclick="openProduct('${encodeURIComponent(p.id)}')">
      <div class="ph">${img}${ta}</div>
      <div class="body"><div class="nm">${esc(p.name)}</div>
        <div class="meta">${esc(p.category_label)} · ${esc(p.unit||'')}</div>
        <div class="pr">${money(p.priceMin)} <small>/${esc(p.unit||'unit')} · MOQ ${p.moq||'—'}</small></div>
        <div class="meta">★ ${p.rating||'—'} · ${owner}</div>
        <div class="foot" style="margin-top:6px;display:flex;gap:8px;align-items:center"><span onclick="event.stopPropagation();toggleFav({id:'${p.id}',name:p.name,type:'product'})">${isFav(p.id)?'★':'☆'}</span><a href="https://wa.me/?text=${encodeURIComponent('Check out ' + (p.name||'') + ' (' + (p.category_label||'') + ') on Bharat B2B Hub')}" target="_blank" rel="noopener" style="font-size:11px;color:#166534;text-decoration:none" onclick="event.stopPropagation()">🟢 Share</a></div>
      </div></div>`;
  }

  function renderPagi(el, page, pages, cb){
    if(pages<=1){ el.innerHTML=''; return; }
    let h='';
    h+=`<button ${page<=1?'disabled':''} onclick="${cb.name}(${page-1})">‹ Prev</button>`;
    const start=Math.max(1,page-3), end=Math.min(pages,page+3);
    for(let i=start;i<=end;i++) h+=`<button class="${i===page?'cur':''}" onclick="${cb.name}(${i})">${i}</button>`;
    h+=`<button ${page>=pages?'disabled':''} onclick="${cb.name}(${page+1})">Next ›</button>`;
    el.innerHTML=h;
  }

  /* ---------- supplier modal / storefront ---------- */
  async function openSupplier(id){
    id=decodeURIComponent(id);
    const d=await api('/api/supplier?id='+encodeURIComponent(id));
    if(d.error){ toast('Supplier not found'); return; }
    const s=d.supplier; const initial=(s.name||'?').replace(/[^A-Za-z]/g,'').slice(0,1).toUpperCase()||'🏭';
    const img = s.product_image?`<img src="${esc(s.product_image)}" style="width:74px;height:74px;object-fit:cover;border-radius:14px" alt="">`:initial;
    const svc=(s.services||[]).map(x=>`<span class="s">${esc(x)}</span>`).join('');
    const prodHtml=(d.products||[]).slice(0,12).map(p=>`<div class="card" onclick="openProduct('${encodeURIComponent(p.id)}')">
        <div class="ph">${p.image?`<img src="${esc(p.image)}" alt="">`:'📦'}</div>
        <div class="body"><div class="nm">${esc(p.name)}</div>
        <div class="pr">${money(p.priceMin)} <small>/${esc(p.unit||'')}</small></div></div></div>`).join('');
    const contact = s.phone?`<a class="btn" href="tel:${esc(s.phone)}">📞 Call ${esc(s.phone)}</a>`:'';
    const web = s.website?`<a class="btn ghost" href="${esc(s.website)}" target="_blank">🌐 Website</a>`:'';
    $('#modalBox').innerHTML = `
      <div class="modal-head"><h3>Supplier Storefront</h3><button class="x" onclick="closeModal()">×</button></div>
      <div class="modal-body">
        <div class="sf-top">
          <div class="av">${img}</div>
          <div><h1>${esc(s.name)}</h1>
            <div class="meta"><span>${esc(s.type)}</span><span>📍 ${esc(s.city||'—')}, ${esc(s.state||'—')}</span><span>Trust ${s.trust_score||0}</span>${s.verified?'<span style="color:#92400e;font-weight:700">✓ Gold Verified</span>':''}</div>
            ${s.exporting?'<div class="meta"><span style="color:#166534;font-weight:700">🌍 Exporter</span></div>':''}
            ${svc?`<div class="svc">${svc}</div>`:''}
          </div>
          <div class="cta">${contact}${web}<button class="btn ghost" onclick="toggleFav({id:'${s.id}',name:s.name,type:'supplier'})">${isFav(s.id)?'★ Saved':'☆ Save'}</button></div>
        </div>
        <div class="kv">
          <span>Category</span><span>${esc(s.category_label)}</span>
          <span>Wholesale of</span><span>${esc(s.wholesale_of||'—')}</span>
          <span>Address</span><span>${esc(s.address||'—')}</span>
          <span>OpenStreetMap</span><span><a href="${esc(s.osm_url||'#')}" target="_blank" style="color:var(--blue)">View source ↗</a></span>
        </div>
        <div style="margin:14px 0"><button class="btn" onclick="openAITool('risk','${encodeURIComponent(s.id)}')">🛡️ AI Risk Score</button>
          <button class="btn ghost" onclick="openAITool('describe','${encodeURIComponent(s.id)}')">🤖 AI Description</button>
          <button class="btn ghost" onclick="openAITool('recommend','${encodeURIComponent(s.id)}')">🔗 Similar suppliers</button></div>
        <h3 style="margin:18px 0 10px">Products by this supplier (${d.products?d.products.length:0})</h3>
        <div class="grid">${prodHtml||'<div class="empty">No linked products.</div>'}</div>
      </div>`;
    openModal();
  }
  window.openSupplier=openSupplier;

  /* ---------- product modal ---------- */
  async function openProduct(id){
    id=decodeURIComponent(id);
    const d=await api('/api/product?id='+encodeURIComponent(id));
    if(d.error){ toast('Product not found'); return; }
    const p=d.product;
    const tiers=(p.priceTiers||[]).map(t=>`<tr><td>${t.minQty}+ ${esc(p.unit||'')}</td><td><b>${money(t.price)}</b></td></tr>`).join('');
    const attrs=Object.entries(p.attributes||{}).map(([k,v])=>`<span class="a"><b>${esc(k)}:</b> ${esc(v)}</span>`).join('');
    const sups=(d.suppliers||[]).slice(0,8).map(s=>`<div class="scard" style="cursor:pointer" onclick="openSupplier('${encodeURIComponent(s.id)}')"><div class="top"><div class="av">${(s.name||'?').slice(0,1)}</div><div><div class="nm">${esc(s.name)}</div><div class="ty">${esc(s.type)} · ${esc(s.state||'')}</div></div></div></div>`).join('');
    $('#modalBox').innerHTML=`
      <div class="modal-head"><h3>Product Detail</h3><button class="x" onclick="closeModal()">×</button></div>
      <div class="modal-body"><div class="pd">
        <div>
          <div class="gallery"><div class="main">${p.image?`<img src="${esc(p.image)}" alt="">`:'📦'}</div>
            <div class="thumbs">${[p.image,p.image2,p.image3].filter(Boolean).map((u,i)=>`<div class="${i===0?'active':''}" onclick="this.parentNode.previousElementSibling.querySelector('img').src='${esc(u)}';this.parentNode.querySelectorAll('div').forEach(x=>x.classList.remove('active'));this.classList.add('active')"><img src="${esc(u)}" style="width:100%;height:100%;object-fit:cover"></div>`).join('')}</div>
          </div>
          <div style="margin-top:12px">${p.tradeAssurance?'<span class="badge exp">✓ Trade Assurance</span>':'<span class="badge trust">Unverified</span>'} ${p.readyToShip?'<span class="badge gold">Ready to Ship</span>':''} ${p.customManufacturing&&p.customManufacturing.oem?'<span class="badge trust">OEM</span>':''}</div>
          <div style="margin-top:10px"><button class="btn" onclick="openAITool('describe-product','${encodeURIComponent(p.id)}')">🤖 AI Description</button>
            <button class="btn ghost" onclick="openAITool('product-similar','${encodeURIComponent(p.id)}')">🔗 Similar products</button>
            <button class="btn ghost" onclick="toggleFav({id:'${p.id}',name:p.name,type:'product'})">${isFav(p.id)?'★ Saved':'☆ Save'}</button></div>
        </div>
        <div>
          <h1>${esc(p.name)}</h1>
          <div class="meta" style="color:var(--muted)">${esc(p.category_label)} · HS ${esc(p.hs_code||'—')}</div>
          <div class="price">${money(p.priceMin)} <small>/ ${esc(p.unit||'unit')}${p.priceMax&&p.priceMax!==p.priceMin?' – '+money(p.priceMax):''}</small></div>
          <table class="tiers"><thead><tr><th>Quantity (${esc(p.unit||'')})</th><th>Unit Price</th></tr></thead><tbody>${tiers||'<tr><td colspan=2>Contact for pricing</td></tr>'}</tbody></table>
          <div class="kv">
            <span>MOQ</span><span>${p.moq||'—'} ${esc(p.unit||'')}</span>
            <span>Rating</span><span>★ ${p.rating||'—'} (${p.orders30d||0} orders/30d)</span>
            <span>Lead time</span><span>${p.leadTimeDays||'—'} days</span>
            <span>Supplier level</span><span>${esc(p.supplierLevel||'—')}</span>
            <span>Response</span><span>${esc(p.responseTime||'—')}</span>
            <span>Sample</span><span>${p.sampleAvailable?'Available'+(p.freeSample?' (free)':''):'No'}</span>
          </div>
          <div class="attr">${attrs}</div>
          <button class="btn" style="width:100%;margin-top:6px" onclick="inquiry('${encodeURIComponent(p.id)}','${esc(p.name)}')">📨 Send Inquiry</button>
        </div>
      </div>
      <h3 style="margin:18px 0 10px">Suppliers offering this (${d.suppliers?d.suppliers.length:0})</h3>
      <div class="grid">${sups||'<div class="empty">No supplier links.</div>'}</div>
      </div>`;
    openModal();
  }
  window.openProduct=openProduct;

  function inquiry(pid,pname){
    toast('Inquiry drafted for '+pname+' — connect via supplier contact.');
  }

  /* ---------- RFQ ---------- */
  window.subNews = function(){
    const e = $('#nlEmail'); const m = $('#nlMsg');
    if(!e || !e.value || !/^\S+@\S+\.\S+$/.test(e.value)){ if(m){m.textContent='Enter a valid email'; m.style.color='#dc2626';} return; }
    try{ let subs = JSON.parse(localStorage.getItem('b2b_newsletter')||'[]'); if(subs.indexOf(e.value)<0){ subs.push(e.value); localStorage.setItem('b2b_newsletter', JSON.stringify(subs)); } }catch(err){}
    if(m){ m.textContent = '✓ Subscribed — trade alerts will arrive here. '+e.value; m.style.color='#0a7d33'; }
    e.value='';
  };

  async function postRFQ(){
    const b={ product:$('#rfProd').value.trim(), category:$('#rfCat').value, state:$('#rfState').value.trim(), qty:$('#rfQty').value.trim(), name:$('#rfName').value.trim() };
    if(!b.product && !b.category){ toast('Enter a product or category'); return; }
    const d=await api('/api/requirements',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
    if(d.error){ toast(d.error); return; }
    toast('Posted! '+d.matches+' suppliers matched by AI.');
    if(d.suppliers&&d.suppliers.length){
      const cards=d.suppliers.slice(0,4).map(supCard).join('');
      $('#modalBox').innerHTML=`<div class="modal-head"><h3>🤖 AI-matched suppliers for "${esc(b.product||b.category)}"</h3><button class="x" onclick="closeModal()">×</button></div><div class="modal-body"><div class="grid">${cards}</div></div>`;
      openModal();
    }
    loadRFQ();
  }
  window.postRFQ=postRFQ;

  async function loadRFQ(){
    const d=await api('/api/requirements');
    $('#rfqList').innerHTML = (d.rows||[]).map(r=>`<div class="scard" style="margin-bottom:10px">
      <div class="top"><div class="av">📝</div><div><div class="nm">${esc(r.product||r.category)}</div><div class="ty">${esc(r.state||'Any state')} · ${esc(r.qty||'')}</div></div></div>
      <div class="foot"><span>${new Date(r.posted).toLocaleDateString('en-IN')}</span><span class="badge trust">${esc(r.category||'')}</span></div>
    </div>`).join('') || '<div class="empty">No requests yet. Post the first!</div>';
  }

  /* ---------- guides ---------- */
  async function renderGuides(){
    const d=await api('/api/guides');
    $('#guideGrid').innerHTML = d.guides.map(g=>`<div class="scard" onclick="catClick('${g.key}')">
      <div class="top"><div class="av">${ICONS[g.key]||'🏬'}</div><div><div class="nm">${esc(g.label)}</div><div class="ty">${g.count} suppliers</div></div></div>
      <div class="foot"><span>View real suppliers →</span></div></div>`).join('');
  }

  /* ---------- favorites ---------- */
  function renderFav(){
    if(!FAV.length){ $('#favList').innerHTML='<div class="empty">No favorites yet. Tap ☆ on any supplier or product.</div>'; return; }
    const sup=FAV.filter(f=>f.type==='supplier'), prod=FAV.filter(f=>f.type==='product');
    $('#favList').innerHTML=`
      <h3 style="margin:0 0 10px">Suppliers (${sup.length})</h3>
      <div class="grid">${sup.map(s=>`<div class="scard" onclick="openSupplier('${encodeURIComponent(s.id)}')"><div class="top"><div class="av">${(s.name||'?').slice(0,1)}</div><div><div class="nm">${esc(s.name)}</div></div></div><div class="foot"><span onclick="event.stopPropagation();toggleFav({id:'${s.id}',name:s.name,type:'supplier'})">★ Remove</span></div></div>`).join('')}</div>
      <h3 style="margin:18px 0 10px">Products (${prod.length})</h3>
      <div class="grid">${prod.map(p=>`<div class="card" onclick="openProduct('${encodeURIComponent(p.id)}')"><div class="body"><div class="nm">${esc(p.name)}</div><div class="foot"><span onclick="event.stopPropagation();toggleFav({id:'${p.id}',name:p.name,type:'product'})">★ Remove</span></div></div></div>`).join('')}</div>`;
  }

  /* ---------- AI STUDIO ---------- */
  const TOOLS=[
    {id:'smartmatch',ic:'🎯',nm:'AI Smart Match',d:'Plain-English → ranked suppliers',mode:'text'},
    {id:'search',ic:'🔍',nm:'Semantic Search',d:'NL search over 5,959 suppliers',mode:'text'},
    {id:'shortlist',ic:'📋',nm:'Auto Shortlist',d:'Build scored shortlist from text',mode:'text'},
    {id:'price-intel',ic:'💰',nm:'Price Intelligence',d:'Real price stats by category',mode:'catstate'},
    {id:'price-fairness',ic:'⚖️',nm:'Price Fairness',d:'Is your quote fair?',mode:'catstateprice'},
    {id:'negotiate',ic:'🤝',nm:'Negotiation Band',d:'Target price & qty band',mode:'catstateqty'},
    {id:'risk',ic:'🛡️',nm:'Risk Score',d:'Supplier fraud/quality signal',mode:'supplier'},
    {id:'describe',ic:'📝',nm:'AI Description',d:'Generated supplier blurb',mode:'supplier'},
    {id:'recommend',ic:'🔗',nm:'Recommended',d:'Similar suppliers',mode:'supplier'},
    {id:'report',ic:'📊',nm:'Sourcing Report',d:'One-click market report',mode:'text'},
    {id:'trends',ic:'📈',nm:'Market Trends',d:'Opportunity detection',mode:'none'},
    {id:'gaps',ic:'🕳️',nm:'Market Gaps',d:'Demand > supply segments',mode:'none'},
    {id:'insights',ic:'💡',nm:'Market Insights',d:'Corpus-wide facts',mode:'none'},
    {id:'foryou',ic:'⭐',nm:'For You',d:'Personalized feed',mode:'cat'},
    {id:'clusters',ic:'🧩',nm:'Market Segments',d:'KMeans clusters',mode:'none'},
    {id:'autocomplete',ic:'⌨️',nm:'Autocomplete',d:'Typeahead suggestions',mode:'q'},
    {id:'describe-product',ic:'📦',nm:'Product Desc',d:'AI product blurb',mode:'product'},
    {id:'product-similar',ic:'🔁',nm:'Similar Products',d:'Cosine-NN products',mode:'product'},
    {id:'product-search',ic:'🛒',nm:'Product Search',d:'NL product search',mode:'text'},
    {id:'verify',ic:'✅',nm:'Verify Badge',d:'Derived verification',mode:'supplier'},
    {id:'freight',ic:'🚚',nm:'Freight Estimator',d:'Rule-based shipping',mode:'supplier'},
    {id:'bargain',ic:'💬',nm:'Bargain Coach',d:'Negotiation guidance',mode:'catstateqty'},
    {id:'chat',ic:'🤖',nm:'B2B Copilot',d:'Chat with your data',mode:'chat'},
    {id:'parse',ic:'🧠',nm:'RFQ Parser',d:'Parse buying request',mode:'text'},
    {id:'moderate',ic:'🛡️',nm:'Moderate RFQ',d:'Fraud-signal check',mode:'text'},
    {id:'llm',ic:'🤖',nm:'AI Copilot (LLM)',d:'Free GitHub Models LLM',mode:'llm'},
    {id:'ner',ic:'🔤',nm:'Entity Extraction (AI)',d:'NER via Transformers.js',mode:'text'},
    {id:'classify',ic:'🏷️',nm:'Zero-Shot Classify (AI)',d:'Free in-browser classification',mode:'text'},
    {id:'llm-multi',ic:'🔗',nm:'Multi-Provider LLM',d:'13 free AI providers chained (Ollama local + Pollinations keyless + 11 keyed)',mode:'llm'},
    {id:'imgsearch',ic:'🖼️',nm:'Image Search',d:'Upload product photo → find matches',mode:'img'},
    {id:'export',ic:'📥',nm:'Data Export',d:'Download CSV/Excel data',mode:'export'},
    {id:'nearby',ic:'📍',nm:'Nearby Suppliers',d:'GPS-based supplier discovery',mode:'none'},
    {id:'prodcompare',ic:'📦',nm:'Product Compare',d:'Side-by-side product comparison',mode:'none'}
  ];
  function renderAITools(){
    $('#aiTools').innerHTML = TOOLS.map(t=>`<div class="ai-tool" onclick="openAITool('${t.id}')"><span class="ic">${t.ic}</span><div>${t.nm}<small>${t.d}</small></div></div>`).join('');
    if(!$('#aiPanel').dataset.active) openAITool('smartmatch');
  }
  window.renderAITools=renderAITools;

  let aiParam=null;
  async function openAITool(id, param){
    $('#aiPanel').dataset.active='1';
    aiParam=param?decodeURIComponent(param):null;
    const t=TOOLS.find(x=>x.id===id)||TOOLS[0];
    let extra='';
    if(t.mode==='supplier'){ if(!aiParam){ const s=await firstSupplier(); aiParam=s; } extra=`<div class="meta" style="color:var(--muted);font-size:12px">Supplier: <b>${esc(aiParam)}</b></div>`; }
    if(t.mode==='product'){ if(!aiParam){ const p=await firstProduct(); aiParam=p; } extra=`<div class="meta" style="color:var(--muted);font-size:12px">Product: <b>${esc(aiParam)}</b></div>`; }
    let inputHtml='';
    if(t.mode==='text') inputHtml=`<textarea class="ai-input" id="aiText">${aiParam&&id!=='smartmatch'?'':''}</textarea><div style="margin-top:10px"><button class="btn" onclick="runAI('${id}','text')">🤖 Run</button></div>`;
    else if(t.mode==='q') inputHtml=`<input class="ai-input" id="aiText" placeholder="type…" style="min-height:auto"><div style="margin-top:10px"><button class="btn" onclick="runAI('${id}','q')">Suggest</button></div>`;
    else if(t.mode==='cat') inputHtml=`<select class="ai-input" id="aiCat" style="min-height:auto">${catOpts()}</select><div style="margin-top:10px"><button class="btn" onclick="runAI('${id}','cat')">Generate</button></div>`;
    else if(t.mode==='catstate') inputHtml=`<div class="f"><label>Category</label><select id="aiCat">${catOpts()}</select></div><div class="f" style="margin-top:8px"><label>State</label><input id="aiState" placeholder="e.g. Maharashtra"></div><div style="margin-top:12px"><button class="btn" onclick="runAI('${id}','catstate')">Analyze</button></div>`;
    else if(t.mode==='catstateprice') inputHtml=`<div class="f"><label>Category</label><select id="aiCat">${catOpts()}</select></div><div class="f" style="margin-top:8px"><label>State</label><input id="aiState" placeholder="Any"></div><div class="f" style="margin-top:8px"><label>Your price (₹)</label><input id="aiPrice" type="number" placeholder="e.g. 50000"></div><div style="margin-top:12px"><button class="btn" onclick="runAI('${id}','catstateprice')">Check fairness</button></div>`;
    else if(t.mode==='catstateqty') inputHtml=`<div class="f"><label>Category</label><select id="aiCat">${catOpts()}</select></div><div class="f" style="margin-top:8px"><label>State</label><input id="aiState" placeholder="Any"></div><div class="f" style="margin-top:8px"><label>Qty</label><input id="aiQty" type="number" placeholder="e.g. 100"></div><div style="margin-top:12px"><button class="btn" onclick="runAI('${id}','catstateqty')">Get band</button></div>`;
    else if(t.mode==='supplier') inputHtml=`<div class="meta" style="color:var(--muted);font-size:12px">Analyzing supplier <b>${esc(aiParam)}</b></div><div style="margin-top:12px"><button class="btn" onclick="runAI('${id}','supplier')">Run</button></div>`;
    else if(t.mode==='product') inputHtml=`<div class="meta" style="color:var(--muted);font-size:12px">Analyzing product <b>${esc(aiParam)}</b></div><div style="margin-top:12px"><button class="btn" onclick="runAI('${id}','product')">Run</button></div>`;
    else if(t.mode==='chat') inputHtml=`<div class="chat-log" id="chatLog" style="margin-bottom:12px;max-height:300px;overflow:auto"></div><textarea class="ai-input" id="aiText" placeholder="Ask: how many steel suppliers in Gujarat?"></textarea><div style="margin-top:10px"><button class="btn" onclick="runAI('${id}','chat')">Send</button></div>`;
    else if(t.mode==='llm') {
      const ghTok = localStorage.getItem('b2b_ghtok')||'';
      inputHtml=`<div style="margin-bottom:8px;display:flex;gap:8px;align-items:center"><input id="ghToken" placeholder="GitHub PAT (optional)" value="${esc(ghTok)}" style="flex:1;border:1px solid var(--line);border-radius:6px;padding:7px 9px;font-size:13px"><button class="btn ghost" onclick="testGH()">Test</button></div>
      <div id="ghStatus" style="font-size:12px;margin-bottom:8px"></div>
      <div class="chat-log" id="chatLog" style="margin-bottom:12px;max-height:250px;overflow:auto"></div>
      <textarea class="ai-input" id="aiText" placeholder="Ask the AI anything about sourcing..."></textarea>
      <div style="margin-top:10px"><button class="btn" onclick="runAI('${id}','llm')">Send</button></div>`;
    }
    else if(t.mode==='img') {
      inputHtml=`<div class="img-upload-zone" onclick="document.getElementById('aiImgUpload').click()">
        <input type="file" id="aiImgUpload" accept="image/*" style="display:none" onchange="previewAiImg(event)">
        <div style="font-size:36px">📷</div><p>Upload a product image for AI search</p></div>
        <div id="aiImgPreview" style="margin-top:10px"></div>
        <textarea class="ai-input" id="aiText" placeholder="Optional: text description to match" style="margin-top:10px"></textarea>
        <div style="margin-top:10px"><button class="btn" onclick="runAI('imgsearch','img')">🔍 Search by Image</button></div>`;
    }
    else if(t.mode==='export') {
      inputHtml=`<div class="trade-grid">
        <div class="trade-card" onclick="window.B2B_EXPORT?.downloadFile('/api/export/suppliers?limit=5000','bharat-suppliers.csv','text/csv')"><div class="top"><div class="av">🏭</div><div><div class="nm">Export Suppliers</div><div class="ty">Download CSV of filtered suppliers</div></div></div></div>
        <div class="trade-card" onclick="window.B2B_EXPORT?.downloadFile('/api/export/products?limit=5000','bharat-products.csv','text/csv')"><div class="top"><div class="av">📦</div><div><div class="nm">Export Products</div><div class="ty">Download product catalog as CSV</div></div></div></div>
      </div>`;
    }
    else inputHtml=`<div style="margin-top:12px"><button class="btn" onclick="runAI('${id}','none')">Run ${t.ic}</button></div>`;
    $('#aiPanel').innerHTML=`<h3>${t.ic} ${t.nm}</h3><div class="sub" style="color:var(--muted);margin-bottom:12px">${t.d}</div>${extra}${inputHtml}<div id="aiOut" style="margin-top:14px"></div>`;
  }
  window.openAITool=openAITool;

  function catOpts(){ return '<option value="">All</option>'+Object.entries(DB.categories).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join(''); }
  async function firstSupplier(){ const d=await api('/api/suppliers?limit=1'); return d.results&&d.results[0]?d.results[0].id:''; }
  async function firstProduct(){ const d=await api('/api/products?limit=1'); return d.results&&d.results[0]?d.results[0].id:''; }

  async function runAI(id, mode){
    const out=$('#aiOut'); out.innerHTML='<span class="spin"></span> Running on-device AI…';
    let url='/api/ai/'+id, body=null, method='GET';
    const p={};
    if(mode==='text'||mode==='q'||mode==='chat'){ const txt=$('#aiText').value.trim(); if(!txt&&mode!=='chat'){ out.innerHTML='Enter text.'; return; } p.text=txt; }
    if(mode==='llm'){ const txt=$('#aiText').value.trim(); if(!txt){ out.innerHTML='Enter your question.'; return; } p.text=txt; }
    if(mode==='cat') p.category=$('#aiCat')?$('#aiCat').value:'';
    if(mode==='catstate'){ p.category=$('#aiCat').value; p.state=$('#aiState').value; }
    if(mode==='catstateprice'){ p.category=$('#aiCat').value; p.state=$('#aiState').value; p.price=$('#aiPrice').value; }
    if(mode==='catstateqty'){ p.category=$('#aiCat').value; p.state=$('#aiState').value; p.qty=$('#aiQty').value; }
    if(['supplier','product'].includes(mode)&&aiParam){ url+='?id='+encodeURIComponent(aiParam); }
    if((id==='price-fairness'||id==='negotiate'||id==='bargain')&&p.category!==undefined){
      const qs=new URLSearchParams(); if(p.category)qs.set('category',p.category); if(p.state)qs.set('state',p.state); if(p.price)qs.set('price',p.price); if(p.qty)qs.set('qty',p.qty); url+='?'+qs.toString();
    } else if(mode==='cat'&&id==='foryou'){ url+='?category='+encodeURIComponent(p.category||''); }
    if(['post'].includes(method)){}
    if(['smartmatch','parse','moderate','shortlist','report','bargain','chat'].includes(id)){ method='POST'; body=JSON.stringify(Object.assign({limit:8},p)); }
    if(id==='llm-multi'){ method='POST'; body=JSON.stringify({text:p.text,system:'You are a B2B sourcing assistant for Indian manufacturers.'}); url='/api/ai/llm-multi'; }
    if(id==='imgsearch'){ method='POST'; body=JSON.stringify({image:window._aiImgDataUrl||'',text:p.text||''}); url='/api/ai/imgsearch'; }
    try{
      const d = method==='POST' ? await api(url,{method:'POST',headers:{'Content-Type':'application/json'},body}) : await api(url);
      out.innerHTML = renderAIResult(id, d);
    }catch(e){ out.innerHTML='<div class="empty">Error: '+(e.message||e)+'</div>'; }
  }
  window.runAI=runAI;

  function renderAIResult(id, d){
    if(d.error) return '<div class="empty">'+esc(d.error)+'</div>';
    if(id==='search'){ return `<div>Found <b>${d.total}</b> in ${d.ms}ms</div>`+d.results.map(supCard).join(''); }
    if(id==='shortlist'||id==='smartmatch'){ return (d.parsed?`<div>${Object.entries(d.parsed).filter(([k,v])=>v).map(([k,v])=>`<span class="chip">${k}: ${esc(v)}</span>`).join('')}</div>`:'')+`<div style="margin:8px 0">${d.count} matched</div>`+d.results.map(supCard).join(''); }
    if(id==='product-search'){ return `<div>Found <b>${d.total}</b> in ${d.ms}ms</div>`+(d.results||[]).slice(0,12).map(prodCard).join(''); }
    if(id==='product-similar'){ return (d.results||[]).slice(0,12).map(prodCard).join(''); }
    if(id==='recommend'){ return (d.results||[]).map(supCard).join(''); }
    if(id==='clusters'){ return (d.clusters||[]).map(c=>`<div class="result"><div class="h">${esc(c.name)} · ${c.size}</div><div class="meta">${esc((c.keywords||[]).join(', '))}</div></div>`).join(''); }
    if(id==='price-intel'){ if(!d.total) return '<div class="empty">No products in this segment.</div>'; return `<div class="result"><div class="h">${esc(d.category)} ${esc(d.state)}</div>
      <div class="kv"><span>Products</span><span>${d.total}</span><span>Price Median</span><span>${money(d.priceMedian)}</span><span>Avg</span><span>${money(d.priceAvg)}</span><span>Range</span><span>${money(d.priceMin)} – ${money(d.priceMax)}</span><span>Avg MOQ</span><span>${d.avgMoq}</span><span>Avg Lead</span><span>${d.avgLeadDays} days</span><span>Avg Rating</span><span>★ ${d.avgRating}</span><span>Trade Assured</span><span>${d.tradeAssurance}</span></div></div>`; }
    if(id==='price-fairness'){ return `<div class="result"><div class="h">${esc(d.verdict||d.grade||'—')}</div><pre style="white-space:pre-wrap;font-size:12.5px">${esc(JSON.stringify(d,null,2))}</pre></div>`; }
    if(id==='negotiate'||id==='bargain'){ return `<div class="result"><div class="h">${esc(d.grade||'')}</div><pre style="white-space:pre-wrap;font-size:12.5px">${esc(JSON.stringify(d,null,2))}</pre></div>`; }
    if(id==='risk'||id==='verify'){ return `<div class="result"><pre style="white-space:pre-wrap;font-size:12.5px">${esc(JSON.stringify(d,null,2))}</pre></div>`; }
    if(id==='describe'||id==='describe-product'){ return `<div class="result"><div class="h">AI Description</div><p>${esc(d.description||'')}</p></div>`; }
    if(id==='report'){ return `<div class="result"><pre style="white-space:pre-wrap;font-size:12.5px">${esc(JSON.stringify(d,null,2))}</pre></div>`; }
    if(id==='trends'||id==='gaps'||id==='insights'){ return `<div class="result"><pre style="white-space:pre-wrap;font-size:12.5px">${esc(JSON.stringify(d,null,2))}</pre></div>`; }
    if(id==='foryou'){ return (d.results||[]).map(supCard).join(''); }
    if(id==='autocomplete'){ return '<div>'+(d.suggestions||[]).map(s=>`<span class="chip">${esc(s.text||s)}</span>`).join('')+'</div>'; }
    if(id==='freight'){ return `<div class="result"><pre style="white-space:pre-wrap;font-size:12.5px">${esc(JSON.stringify(d,null,2))}</pre></div>`; }
    if(id==='parse'||id==='moderate'){ return `<div class="result"><pre style="white-space:pre-wrap;font-size:12.5px">${esc(JSON.stringify(d,null,2))}</pre></div>`; }
    if(id==='chat'){ const log=$('#chatLog'); const t=$('#aiText').value.trim(); if(t){ const u=document.createElement('div'); u.className='bub u'; u.textContent=t; log.appendChild(u); } const b=document.createElement('div'); b.className='bub b'; b.textContent=d.reply||'(no reply)'; log.appendChild(b); log.scrollTop=log.scrollHeight; $('#aiText').value=''; return ''; }
    if(id==='llm-multi'){ const log=$('#chatLog')||out; const t=$('#aiText').value.trim(); if(t){ const u=document.createElement('div'); if(u){u.className='bub u';u.textContent=t;log.appendChild(u);} } const b=document.createElement('div'); if(b){b.className='bub b';b.textContent=d.reply||'(no reply)';log.appendChild(b);log.scrollTop=log.scrollHeight;} if(out)out.innerHTML='<div class="result"><div class="h">Engine: '+esc(d.engine||'unknown')+'</div><p>'+(d.reply||'').substring(0,500)+'</p></div>'; $('#aiText').value=''; return ''; }
    if(id==='imgsearch'){ return (d.results||[]).slice(0,20).map(p=>'<div class="scard" style="margin-bottom:8px"><div class="top"><div class="av">📦</div><div><div class="nm">'+esc(p.name)+'</div><div class="ty">'+esc(p.category_label||'')+' · Score: '+(p.similarity*100).toFixed(0)+'%</div></div></div></div>').join('') || '<div class="empty">No similar products found</div>'; }
    return `<div class="result"><pre style="white-space:pre-wrap;font-size:12.5px">${esc(JSON.stringify(d,null,2))}</pre></div>`;
  }

  /* ---------- hero AI ---------- */
  async function heroAI(){
    const txt=$('#heroText').value.trim(); if(!txt){ toast('Describe what you need'); return; }
    goto('ai'); openAITool('smartmatch'); $('#aiText').value=txt; runAI('smartmatch','text');
  }
  window.heroAI=heroAI;

  /* ---------- IMAGE SEARCH PREVIEW ---------- */
  window.previewAiImg = function(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(ev) {
      const prev = $('#aiImgPreview');
      if (prev) prev.innerHTML = '<img src="' + ev.target.result + '" style="max-width:100%;max-height:200px;border-radius:8px">';
      window._aiImgDataUrl = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  /* ---------- modal ---------- */
  function openModal(){ $('#modal').classList.add('open'); }
  function closeModal(){ $('#modal').classList.remove('open'); }
  window.closeModal=closeModal;
  $('#modal').addEventListener('click',e=>{ if(e.target.id==='modal')closeModal(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape')closeModal(); });

  /* ---------- util ---------- */
  function debounce(fn,ms){ let t; return function(){ clearTimeout(t); const a=arguments; t=setTimeout(()=>fn.apply(null,a),ms); }; }

  /* ============ NEW FEATURES ============ */

  // ---------- VOICE SEARCH ----------
  window.startVoiceSearch = function() {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      toast('Voice search not supported in this browser. Try Chrome/Edge.');
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recog = new SR();
    recog.lang = 'hi-IN';
    recog.continuous = false;
    recog.interimResults = false;
    const btn = $('#voiceBtn');
    btn.classList.add('listening');
    btn.textContent = '🔴';
    recog.onresult = function(e) {
      const text = e.results[0][0].transcript;
      btn.classList.remove('listening');
      btn.textContent = '🎤';
      $('#searchBox').value = text;
      doSearch();
    };
    recog.onerror = function(e) {
      btn.classList.remove('listening');
      btn.textContent = '🎤';
      toast('Voice error: ' + e.error + '. Try speaking clearly.');
    };
    recog.onend = function() {
      btn.classList.remove('listening');
      btn.textContent = '🎤';
    };
    try { recog.start(); } catch(e) { btn.classList.remove('listening'); btn.textContent = '🎤'; }
  };

  // ---------- COMPARE TOOL ----------
  let COMPARE_IDS = [];
  window.toggleCompare = function(id) {
    const idx = COMPARE_IDS.indexOf(id);
    if (idx >= 0) { COMPARE_IDS.splice(idx,1); }
    else { if (COMPARE_IDS.length >= 6) { toast('Max 6 suppliers to compare'); return; } COMPARE_IDS.push(id); }
    updateCompareBtns();
    toast(COMPARE_IDS.length + ' supplier(s) selected for comparison');
  };
  function updateCompareBtns() {
    document.querySelectorAll('.compare-sel').forEach(b => {
      const id = b.dataset.id;
      b.classList.toggle('active', COMPARE_IDS.includes(id));
      b.textContent = COMPARE_IDS.includes(id) ? '✓ Added' : '➕ Compare';
    });
  }
  window.clearCompare = function() {
    COMPARE_IDS = [];
    updateCompareBtns();
    $('#cmpResult').innerHTML = '';
    $('#cmpList').innerHTML = '';
    $('#cmpDesc').textContent = 'Selection cleared. Add suppliers from browse view.';
    toast('Compare list cleared');
  };
  window.runCompare = async function() {
    if (COMPARE_IDS.length < 2) { toast('Select at least 2 suppliers to compare'); return; }
    goto('compare');
    $('#cmpResult').innerHTML = '<span class="spin"></span> Comparing suppliers…';
    const d = await api('/api/compare', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ ids: COMPARE_IDS }) });
    if (d.error) { $('#cmpResult').innerHTML = '<div class="empty">'+esc(d.error)+'</div>'; return; }
    $('#cmpDesc').textContent = 'Comparing ' + d.suppliers.map(s=>s.name).join(' vs ');
    $('#cmpList').innerHTML = d.suppliers.map(s => 
      '<span class="chip" style="background:#fff2e8">'+esc(s.name)+' ('+esc(s.city)+', '+esc(s.state)+')</span>'
    ).join('');
    if (d.bestPick) {
      $('#cmpList').insertAdjacentHTML('beforeend', '<span class="chip" style="background:#fef3c7;color:#92400e">★ Best: '+esc(d.bestPick.name)+'</span>');
    }
    let html = '<div class="cmp-grid" style="grid-template-columns:140px repeat('+d.count+',1fr)">';
    d.comparison.forEach(row => {
      html += '<div class="cmp-row"><div class="cmp-h">'+row.label+'</div>';
      row.values.forEach((v, i) => {
        const isBest = d.bestPick && d.suppliers[i].id === d.bestPick.id;
        html += '<div class="cmp-v'+(isBest?' best':'')+'">'+v+'</div>';
      });
      html += '</div>';
    });
    html += '</div>';
    html += '<div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">';
    html += '<span class="chip">✓ Verified: '+d.summary.totalVerifed+'/'+d.count+'</span>';
    html += '<span class="chip">Avg Trust: '+d.summary.avgTrust+'</span>';
    html += '<span class="chip">📞 Phone: '+d.summary.withPhone+'/'+d.count+'</span>';
    html += '<span class="chip">🌐 Website: '+d.summary.withWebsite+'/'+d.count+'</span>';
    html += '<span class="chip">📦 Exporters: '+d.summary.exporters+'/'+d.count+'</span>';
    html += '</div>';
    $('#cmpResult').innerHTML = html;
  };

  // ---------- TRADE ASSISTANT ----------
  window.openTradeTool = function(tool) {
    const panel = $('#tradePanel');
    goto('trade');
    if (tool === 'hs-lookup') {
      panel.innerHTML = `<h3>🔢 HS Code Lookup</h3>
        <div class="f"><label>Product name</label><input id="hsInput" placeholder="e.g. basmati rice, steel bars, cotton fabric" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px"></div>
        <div style="margin-top:8px"><button class="btn" onclick="lookupHS()">Look up HS Code</button></div>
        <div id="hsOut" style="margin-top:12px"></div>`;
    } else if (tool === 'cost-estimate') {
      panel.innerHTML = `<h3>💰 Import Cost Estimator</h3>
        <div class="f"><label>Product</label><input id="ceProduct" placeholder="e.g. steel sheets" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px"></div>
        <div class="f" style="margin-top:8px"><label>Unit Value (₹)</label><input id="ceValue" type="number" value="1000" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px"></div>
        <div class="f" style="margin-top:8px"><label>Quantity</label><input id="ceQty" type="number" value="10" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px"></div>
        <div class="f" style="margin-top:8px"><label>Origin Country</label><input id="ceOrigin" placeholder="China / USA / Germany" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px"></div>
        <div style="margin-top:8px"><button class="btn" onclick="estimateCost()">Estimate Cost</button></div>
        <div id="ceOut" style="margin-top:12px"></div>`;
    } else if (tool === 'docs') {
      panel.innerHTML = `<h3>📄 Trade Document Generator</h3>
        <div class="f"><label>Document Type</label><select id="docKind" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px">
          <option value="purchase-order">Purchase Order</option>
          <option value="proforma-invoice">Proforma Invoice</option>
          <option value="enquiry-letter">Business Enquiry Letter</option></select></div>
        <div class="f" style="margin-top:8px"><label>Buyer Name</label><input id="docBuyer" placeholder="Your company name" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px"></div>
        <div class="f" style="margin-top:8px"><label>Seller Name</label><input id="docSeller" placeholder="Supplier name" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px"></div>
        <div class="f" style="margin-top:8px"><label>Product</label><input id="docProduct" placeholder="Product name" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px"></div>
        <div class="f" style="margin-top:8px"><label>Qty / Unit Price (₹)</label><div style="display:flex;gap:8px"><input id="docQty" placeholder="Qty" style="flex:1;padding:8px;border:1px solid var(--line);border-radius:6px"><input id="docPrice" placeholder="Unit price" style="flex:1;padding:8px;border:1px solid var(--line);border-radius:6px"></div></div>
        <div style="margin-top:8px"><button class="btn" onclick="generateDoc()">Generate Document</button></div>
        <div id="docOut" style="margin-top:12px"></div>`;
    } else if (tool === 'gst') {
      panel.innerHTML = `<h3>✅ GST Number Validator</h3>
        <div class="f"><label>GSTIN</label><input id="gstInput" placeholder="e.g. 27AAACB1234A1Z5" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px;font-family:monospace;text-transform:uppercase"></div>
        <div style="margin-top:8px"><button class="btn" onclick="validateGST()">Validate GSTIN</button></div>
        <div id="gstOut" style="margin-top:12px"></div>`;
    } else if (tool === 'forecast') {
      panel.innerHTML = `<h3>📈 Price Forecasting</h3>
        <p class="sub">6-month price trend prediction with confidence intervals</p>
        <div class="f"><label>Category</label><select id="forecastCat" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px">${catOpts()}</select></div>
        <div class="f" style="margin-top:8px"><label>State</label><input id="forecastState" placeholder="e.g. Maharashtra (optional)" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px"></div>
        <div style="margin-top:8px"><button class="btn" onclick="runForecast()">Get Forecast</button></div>
        <div id="forecastOut" style="margin-top:12px"></div>`;
    } else if (tool === 'opportunity') {
      panel.innerHTML = `<h3>🎯 Market Opportunity</h3>
        <p class="sub">Find underserved categories with high supplier potential</p>
        <div style="margin-top:8px"><button class="btn" onclick="runOpportunity()">Analyze Market</button></div>
        <div id="oppOut" style="margin-top:12px"></div>`;
    } else if (tool === 'market') {
      panel.innerHTML = `<h3>📊 Market Watch</h3>
        <p class="sub">Live commodity prices — gold, silver, copper, crude & USD/INR (Yahoo Finance, free)</p>
        <div style="margin-top:8px"><button class="btn" onclick="loadMarketPrices()">Refresh Prices</button></div>
        <div id="marketOut" style="margin-top:12px"></div>`;
      loadMarketPrices();
    } else if (tool === 'pincode') {
      panel.innerHTML = `<h3>📮 PIN Code Locator</h3>
        <p class="sub">Enter a 6-digit Indian PIN to get city, district & state (India Post)</p>
        <div class="f"><label>PIN code</label><input id="pinInput" maxlength="6" inputmode="numeric" placeholder="e.g. 110001" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px"></div>
        <div style="margin-top:8px"><button class="btn" onclick="lookupPin()">Look Up</button></div>
        <div id="pinOut" style="margin-top:12px"></div>`;
    }
  };
  window.openTradeTool = openTradeTool;

  window.loadMarketPrices = async function() {
    const out = $('#marketOut');
    if (!out) return;
    out.innerHTML = '<span class="spin"></span> Loading live prices…';
    try {
      const d = await api('/api/market/prices');
      if (!d.ok) { out.innerHTML = '<div class="empty">' + esc(d.error || 'Failed') + '</div>'; return; }
      const rows = d.commodities.map(c => {
        const up = c.changePct > 0, down = c.changePct < 0;
        const cls = up ? '#16a34a' : down ? '#dc2626' : 'var(--muted)';
        const arrow = up ? '▲' : down ? '▼' : '—';
        const src = c.source === 'yahoo' ? 'live' : 'reference';
        return `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-bottom:1px solid var(--line)">
          <div><b>${esc(c.name)}</b> <small class="sub">${esc(c.unit)} · ${src}</small></div>
          <div style="text-align:right"><div style="font-weight:600">${c.price != null ? esc(String(c.price)) : '—'}</div>
          <div style="font-size:12px;color:${cls}">${arrow} ${c.change != null ? esc(String(c.change)) : ''} (${c.changePct != null ? esc(String(c.changePct)) : ''}%)</div></div></div>`;
      }).join('');
      out.innerHTML = `<div class="result" style="padding:0;overflow:hidden">${rows}<div class="sub" style="padding:8px 12px">Updated ${esc(d.updated.replace('T',' ').slice(0,16))} · cached ${d.cached ? 'yes' : 'no'}</div></div>`;
    } catch (e) {
      out.innerHTML = '<div class="empty">Error: ' + esc(e.message || e) + '</div>';
    }
  };

  window.lookupPin = async function() {
    const out = $('#pinOut');
    const pin = ($('#pinInput').value || '').trim();
    if (!/^\d{6}$/.test(pin)) { out.innerHTML = '<div class="empty">Enter a valid 6-digit PIN</div>'; return; }
    out.innerHTML = '<span class="spin"></span> Looking up…';
    try {
      const d = await api('/api/india/pincode?pin=' + encodeURIComponent(pin));
      if (!d.ok) {
        out.innerHTML = '<div class="empty">' + esc(d.error || 'PIN not found') + '</div>';
        return;
      }
      const item = (l, v) => `<div style="display:flex;justify-content:space-between;padding:9px 12px;border-bottom:1px solid var(--line)"><span class="sub">${l}</span><b>${esc(v || '—')}</b></div>`;
      out.innerHTML = `<div class="result" style="padding:0;overflow:hidden">
        ${item('PIN', d.pincode)}${item('City / Post Office', d.city)}${item('District', d.district)}${item('State', d.state)}${item('Circle', d.circle)}${item('Region', d.region)}${item('Source', d.cached ? 'cache' : 'India Post API')}
      </div>`;
    } catch (e) {
      out.innerHTML = '<div class="empty">Error: ' + esc(e.message || e) + '</div>';
    }
  };

  window.lookupHS = async function() {
    const q = $('#hsInput').value.trim();
    if (!q) { toast('Enter a product name'); return; }
    const d = await api('/api/trade/hs-lookup?product='+encodeURIComponent(q));
    if (d.error) {
      // Try suggestions
      const sug = await api('/api/trade/hs-suggest?q='+encodeURIComponent(q));
      if (sug && sug.length) {
        $('#hsOut').innerHTML = `<div class="empty">No exact match. Try one of:</div>` + sug.map(s => 
          `<div class="result" style="cursor:pointer" onclick="$('#hsInput').value='${esc(s.desc||'')}';lookupHS()">
            <b>HS ${s.code}</b> — ${esc(s.desc)} (Duty: ${s.duty}% + GST: ${s.gst}%)</div>`
        ).join('');
      } else {
        $('#hsOut').innerHTML = '<div class="empty">'+esc(d.error)+'</div>';
      }
      return;
    }
    $('#hsOut').innerHTML = `<div class="result">
      <div class="h">HS Code: ${d.hsCode} — ${esc(d.description)}</div>
      <div class="kv"><span>Product</span><span>${esc(d.product)}</span>
      <span>Basic Duty</span><span>${d.dutyPercent}%</span>
      <span>GST (IGST)</span><span>${d.gstPercent}%</span>
      <span>Total Tax</span><span>${d.totalTaxPercent}%</span>
      ${d.restricted ? '<span>⚠ Restricted</span><span>May need import license</span>' : ''}
      </div></div>`;
  };

  window.estimateCost = async function() {
    const product = $('#ceProduct').value.trim();
    const unitValue = $('#ceValue').value;
    const qty = $('#ceQty').value;
    const origin = $('#ceOrigin').value.trim();
    if (!product) { toast('Enter a product name'); return; }
    const d = await api('/api/trade/cost-estimate?product='+encodeURIComponent(product)+'&unitValue='+unitValue+'&qty='+qty+'&origin='+encodeURIComponent(origin));
    if (d.error) { $('#ceOut').innerHTML = '<div class="empty">'+esc(d.error)+'</div>'; return; }
    $('#ceOut').innerHTML = `<div class="result"><div class="h">💰 Import Cost Estimate</div>
      <div class="kv">
        <span>HS Code</span><span>${d.hsCode} — ${esc(d.description)}</span>
        <span>Total Value</span><span>${money(d.totalValueINR)}</span>
        <span>Basic Duty (${d.basicDutyPercent}%)</span><span>${money(d.basicDutyINR)}</span>
        <span>GST (${d.gstPercent}%)</span><span>${money(d.gstINR)}</span>
        <span>Total Tax</span><span>${money(d.totalTaxINR)}</span>
        <span><b>Total Landed Cost</b></span><span><b>${money(d.totalLandingINR)}</b></span>
        ${d.originCountry !== 'India' ? '<span>Exchange Rate</span><span>1 USD = ₹'+d.exchangeRate+'</span>' : ''}
      </div>
      <div style="margin-top:8px;font-size:12px;color:var(--muted)">${esc(d.notes||'')}</div>
    </div>`;
  };

  window.generateDoc = async function() {
    const kind = $('#docKind').value;
    const data = {
      kind,
      buyerName: $('#docBuyer').value.trim() || 'Your Company',
      sellerName: $('#docSeller').value.trim() || 'Supplier Name',
      product: $('#docProduct').value.trim() || 'Product',
      qty: $('#docQty').value || '1',
      unitPrice: $('#docPrice').value || '0',
    };
    const d = await api('/api/trade/generate-doc', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data) });
    if (d.error) { $('#docOut').innerHTML = '<div class="empty">'+esc(d.error)+'</div>'; return; }
    $('#docOut').innerHTML = `<div class="result">
      <div class="h">📄 ${kind.replace('-',' ').toUpperCase()}</div>
      <pre style="white-space:pre-wrap;font-family:monospace;font-size:13px;background:#f9fafb;padding:14px;border-radius:8px;margin-top:8px">${esc(d.document)}</pre>
      <button class="btn ghost" style="margin-top:8px" onclick="copyDoc()">📋 Copy to clipboard</button>
    </div>`;
    window._lastDoc = d.document;
  };

  window.copyDoc = function() {
    if (window._lastDoc) {
      navigator.clipboard.writeText(window._lastDoc).then(()=>toast('Copied!')).catch(()=>toast('Press Ctrl+C to copy'));
    }
  };

  window.validateGST = async function() {
    const gstin = $('#gstInput').value.trim().toUpperCase();
    if (!gstin) { toast('Enter a GSTIN'); return; }
    const d = await api('/api/trade/validate-gst?gstin='+encodeURIComponent(gstin));
    if (d.error) { $('#gstOut').innerHTML = '<div class="empty">'+esc(d.error)+'</div>'; return; }
    const validClass = d.valid ? 'gst-valid' : 'gst-invalid';
    $('#gstOut').innerHTML = `<div class="result">
      <div class="${validClass}" style="font-size:18px">${d.valid ? '✓ Valid GSTIN' : '✗ Invalid GSTIN'}</div>
      <div class="kv">
        <span>GSTIN</span><span style="font-family:monospace">${esc(d.gstin)}</span>
        <span>State</span><span>${esc(d.state)} (Code: ${d.stateCode})</span>
        <span>Type</span><span>${esc(d.type)}</span>
        <span>PAN</span><span style="font-family:monospace">${d.pan || '—'}</span>
        <span>Checksum</span><span>${d.checksum}</span>
      </div>
    </div>`;
  };

  window.runForecast = async function() {
    const cat = $('#forecastCat').value;
    const state = $('#forecastState').value.trim();
    const qs = new URLSearchParams();
    if (cat) qs.set('category', cat);
    if (state) qs.set('state', state);
    $('#forecastOut').innerHTML = '<span class="spin"></span> Computing forecast…';
    const d = await api('/api/ai/price-forecast?'+qs.toString());
    if (d.error) { $('#forecastOut').innerHTML = '<div class="empty">'+esc(d.error)+'</div>'; return; }
    const maxVal = Math.max(...d.forecast.map(f=>f.rangeHigh));
    let chartHtml = '<div class="forecast-chart">';
    d.forecast.forEach(f => {
      const h = Math.max(4, (f.predicted / maxVal) * 120);
      const ciLow = Math.max(0, ((f.predicted - f.rangeLow) / maxVal) * 120);
      const ciHigh = Math.min(120, ((f.rangeHigh - f.predicted) / maxVal) * 120);
      chartHtml += `<div class="forecast-bar">
        <div class="val">${money(f.predicted)}</div>
        <div class="bar" style="height:${h}px" title="₹${f.predicted.toLocaleString('en-IN')}">
          <div class="ci" style="bottom:-${ciLow}px;height:${ciLow+ciHigh}px"></div>
        </div>
        <div class="label">${f.month}</div>
        <div class="label" style="font-size:9px">${f.confidence}%</div>
      </div>`;
    });
    chartHtml += '</div>';
    const trendClass = d.trend === 'rising' ? 'trend-up' : d.trend === 'falling' ? 'trend-down' : 'trend-stable';
    $('#forecastOut').innerHTML = `<div class="result">
      <div class="h">📈 6-Month Price Forecast <span class="${trendClass}">● ${d.trend}</span></div>
      <div class="kv"><span>Category</span><span>${esc(d.category)}</span><span>State</span><span>${esc(d.state)}</span>
        <span>Data Points</span><span>${d.dataPoints}</span><span>Momentum</span><span>${d.momentum}</span>
        <span>Current Median</span><span>${money(d.currentStats.median)}</span>
        <span>Range</span><span>${money(d.currentStats.min)} – ${money(d.currentStats.max)}</span></div>
      ${chartHtml}
    </div>`;
  };

  window.runOpportunity = async function() {
    $('#oppOut').innerHTML = '<span class="spin"></span> Analyzing market…';
    const d = await api('/api/ai/opportunity');
    if (!d.length) { $('#oppOut').innerHTML = '<div class="empty">No data available</div>'; return; }
    let html = `<table class="opportunity-table">
      <tr><th>Category</th><th>Suppliers</th><th>Products</th><th>📞 Phone</th><th>📦 Exporters</th><th>Score</th><th>Opportunity</th></tr>`;
    d.forEach(c => {
      html += `<tr>
        <td><b>${esc(c.category)}</b></td>
        <td>${c.suppliers}</td>
        <td>${c.products}</td>
        <td>${c.withPhone} (${c.phoneCoverage})</td>
        <td>${c.exporters}</td>
        <td><div class="opportunity-bar"><div class="fill" style="width:${c.opportunityScore}%"></div></div></td>
        <td><b>${c.opportunityScore}</b> — ${esc(c.recommendation)}</td>
      </tr>`;
    });
    html += '</table>';
    $('#oppOut').innerHTML = html;
  };

  // ---------- SUPPLIER CONTACT / WHATSAPP ----------
  window.openContact = function(id) {
    api('/api/contact/'+encodeURIComponent(id)).then(d => {
      if (d.error) { toast('No contact info'); return; }
      let html = `<div class="result"><div class="h">📞 ${esc(d.name)}</div>
        <div class="kv"><span>📍 Address</span><span>${esc(d.address||'—')}, ${esc(d.city)}, ${esc(d.state)}</span>`;
      if (d.phone) html += `<span>📞 Phone</span><span><a href="tel:${d.phone}">${d.phone}</a></span>`;
      if (d.whatsapp) html += `<span>💬 WhatsApp</span><span><a href="${d.whatsapp}" target="_blank" class="whatsapp-btn">Chat on WhatsApp</a></span>`;
      if (d.website) html += `<span>🌐 Website</span><span><a href="${d.website}" target="_blank">${d.website}</a></span>`;
      if (d.email) html += `<span>✉️ Email</span><span><a href="mailto:${d.email}">${d.email}</a></span>`;
      html += `</div>`;
      if (d.whatsapp) html += `<div style="margin-top:8px"><a href="${d.whatsapp}" target="_blank" class="whatsapp-btn">💬 Chat on WhatsApp</a></div>`;
      html += `</div>`;
      $('#modalBox').innerHTML = `<div class="modal-head"><h3>📞 Contact ${esc(d.name)}</h3><button class="x" onclick="closeModal()">✕</button></div>
        <div class="modal-body">${html}</div>`;
      openModal();
    }).catch(() => toast('Error loading contact'));
  };

  // ---------- ADD COMPARE BUTTONS TO SUPPLIER CARDS ----------
  const _origSupCard = window.supCard;
  // Override supCard to add compare + contact buttons
  // Actually we patch it below by adding compare-btn to the rendered cards

  // ---------- MULTI LANGUAGE SUPPORT ----------
  const LANG_STORAGE = 'b2b_lang';
  const TRANSLATIONS = {
    'hi': {
      title: 'भारत B2B हब — वास्तविक भारतीय निर्माताओं, थोक विक्रेताओं और आपूर्तिकर्ताओं से स्रोत',
      search: 'चावल, टीएमटी स्टील, वस्त्र, मुंबई, सोलर… खोजें',
      manf: 'निर्माता और थोक विक्रेता',
      suppliers: 'आपूर्तिकर्ता',
      products: 'उत्पाद',
      ai: 'एआई स्टूडियो',
      trade: 'व्यापार उपकरण',
      post_rfq: 'आरएफक्यू पोस्ट करें',
      compare: 'तुलना करें',
      contact: 'संपर्क',
      search_btn: '🔍 खोजें',
      hero_title: 'वास्तविक भारतीय निर्माताओं और थोक विक्रेताओं से स्रोत',
    },
    'ta': {
      title: 'பாரத் B2B ஹப் — உண்மையான இந்திய உற்பத்தியாளர்கள், மொத்த விற்பனையாளர்கள் மற்றும் சப்ளையர்களிடமிருந்து ஆதாரம்',
      search: 'அரிசி, டிஎம்டி எஃகு, ஜவுளி, மும்பை, சோலார்… தேடுங்கள்',
      manf: 'உற்பத்தியாளர்கள் & மொத்த விற்பனையாளர்கள்',
      suppliers: 'சப்ளையர்கள்',
      products: 'பொருட்கள்',
      ai: 'AI ஸ்டுடியோ',
      trade: 'வர்த்தக கருவிகள்',
      post_rfq: 'RFQ பதிவு செய்யவும்',
      compare: 'ஒப்பிடு',
      contact: 'தொடர்பு',
      search_btn: '🔍 தேடு',
      hero_title: 'உண்மையான இந்திய உற்பத்தியாளர்கள் மற்றும் மொத்த விற்பனையாளர்களிடமிருந்து ஆதாரம்',
    },
    'te': {
      title: 'భారత్ B2B హబ్ — నిజమైన భారతీయ తయారీదారులు, హోల్సేలర్లు మరియు సరఫరాదారుల నుండి సోర్స్',
      search: 'బియ్యం, TMT ఉక్కు, వస్త్రాలు, ముంబై, సోలార్… శోధించండి',
      manf: 'తయారీదారులు & హోల్సేలర్లు',
      suppliers: 'సరఫరాదారులు',
      products: 'ఉత్పత్తులు',
      ai: 'AI స్టూడియో',
      trade: 'వాణిజ్య సాధనాలు',
      post_rfq: 'RFQ పోస్ట్ చేయండి',
      compare: 'పోల్చండి',
      contact: 'సంప్రదించండి',
    },
    'bn': {
      title: 'ভারত B2B হাব — প্রকৃত ভারতীয় নির্মাতা, পাইকার ও সরবরাহকারীদের থেকে উৎস',
      search: 'চাল, টিএমটি স্টিল, টেক্সটাইল, মুম্বাই, সোলার… অনুসন্ধান করুন',
      manf: 'নির্মাতা ও পাইকার',
      suppliers: 'সরবরাহকারী',
      products: 'পণ্য',
      ai: 'AI স্টুডিও',
      trade: 'বাণিজ্য সরঞ্জাম',
      post_rfq: 'RFQ পোস্ট করুন',
      compare: 'তুলনা',
      contact: 'যোগাযোগ',
    },
    'mr': {
      title: 'भारत B2B हब — वास्तविक भारतीय उत्पादक, घाऊक विक्रेते आणि पुरवठादार यांच्याकडून स्रोत',
      search: 'तांदूळ, टीएमटी स्टील, वस्त्र, मुंबई, सोलर… शोधा',
      manf: 'उत्पादक आणि घाऊक विक्रेते',
      suppliers: 'पुरवठादार',
      products: 'उत्पादने',
      ai: 'AI स्टुडिओ',
      trade: 'व्यापार साधने',
      post_rfq: 'RFQ पोस्ट करा',
      compare: 'तुलना',
      contact: 'संपर्क',
    }
  };
  window.switchLang = function(lang) {
    localStorage.setItem(LANG_STORAGE, lang);
    const t = TRANSLATIONS[lang];
    if (!t) return;
    if (t.title) document.title = t.title;
    // Apply basic translations to elements
    const el = $('#searchBox'); if (el && t.search) el.placeholder = t.search;
    // We don't do full DOM translation (complex SPA) but store preference
    toast('Language: ' + ({hi:'हिन्दी',ta:'தமிழ்',te:'తెలుగు',bn:'বাংলা',mr:'मराठी',en:'English'})[lang] || lang);
  };

  // Add language pills to topbar
  function addLanguagePicker() {
    const topbar = document.querySelector('.topbar .wrap');
    if (!topbar) return;
    const langs = [
      {code:'en', label:'EN'}, {code:'hi', label:'हि'},
      {code:'ta', label:'த'}, {code:'te', label:'తె'},
      {code:'bn', label:'বাং'}, {code:'mr', label:'मा'}
    ];
    const div = document.createElement('div');
    div.style.display = 'flex';
    div.style.gap = '2px';
    div.innerHTML = langs.map(l => `<span class="lang-pill" onclick="switchLang('${l.code}')" data-lang="${l.code}">${l.label}</span>`).join('');
    topbar.appendChild(div);
  }
  // Override boot to add language picker after DOM ready
  const _origBoot = boot;
  boot = async function() {
    await _origBoot();
    addLanguagePicker();
    const savedLang = localStorage.getItem(LANG_STORAGE);
    if (savedLang && TRANSLATIONS[savedLang]) {
      const t = TRANSLATIONS[savedLang];
      if (t.search) $('#searchBox').placeholder = t.search;
    }
  };

  // ---------- NEW: CHAT, REVIEW, SHIPMENT ----------
  window.openChat = function(id, name) {
    $('#modalBox').innerHTML = `<div class="modal-head"><h3>💬 Message ${esc(name)}</h3><button class="x" onclick="closeModal()">✕</button></div>
      <div class="modal-body">
        <div class="messages-box" id="chatMessages">${renderChatMessages(id, name)}</div>
        <div style="display:flex;gap:8px;margin-top:10px">
          <input id="chatInput" placeholder="Type your inquiry…" style="flex:1;border:1px solid var(--line);border-radius:6px;padding:8px;font-size:13px">
          <button class="btn" onclick="sendChat('${id}','${esc(name)}')">Send</button>
        </div>
      </div>`;
    openModal();
  };
  window.renderChatMessages = function(id, name) {
    const msgs = window.LOCAL_CHAT ? window.LOCAL_CHAT.getMessages(decodeURIComponent(id)) : [];
    if (!msgs.length) return '<div class="empty">Start a conversation with this supplier</div>';
    return msgs.map(m => `<div class="bub ${m.from==='buyer'?'u':'b'}" style="margin:4px 0">${esc(m.text)}</div>`).join('');
  };
  window.sendChat = function(id, name) {
    const text = $('#chatInput').value.trim();
    if (!text) return;
    if (window.LOCAL_CHAT) {
      window.LOCAL_CHAT.replySupplier(decodeURIComponent(id), name, text);
    }
    $('#chatInput').value = '';
    const box = $('#chatMessages');
    box.innerHTML = renderChatMessages(id, name);
    box.scrollTop = box.scrollHeight;
  };

  window.openSupplierReview = function(id, name) {
    const decodedId = decodeURIComponent(id);
    const reviews = window.B2B_REVIEWS ? window.B2B_REVIEWS.getReviews(decodedId) : [];
    const avg = window.B2B_REVIEWS ? window.B2B_REVIEWS.getAverage(decodedId) : null;
    const stars = n => '★'.repeat(n)+'☆'.repeat(5-n);
    let html = `<div class="modal-head"><h3>⭐ Reviews — ${esc(name)}</h3><button class="x" onclick="closeModal()">✕</button></div>
      <div class="modal-body">
        ${avg ? `<div style="margin-bottom:10px;font-size:16px"><span class="rev-stars">${stars(Math.round(avg.avg))}</span> ${avg.avg} (${avg.count} reviews)</div>` : ''}
        <div style="margin-bottom:12px"><b>Write a review</b></div>
        <div style="display:flex;gap:6px;margin-bottom:8px">${[1,2,3,4,5].map(i => `<span class="pill" onclick="setReviewStar(${i})" id="rs${i}">${i}★</span>`).join('')}</div>
        <textarea id="revComment" placeholder="Your experience with this supplier…" style="width:100%;border:1px solid var(--line);border-radius:6px;padding:8px;font-size:13px;min-height:60px"></textarea>
        <button class="btn" style="margin-top:8px" onclick="submitReview('${id}','${esc(name)}')">Submit Review</button>
        <div id="revList" style="margin-top:14px">${reviews.map(r => `<div class="rev-card"><span class="rev-stars">${stars(r.rating)}</span> <b>${esc(r.author)}</b><span class="meta" style="margin-left:8px">${new Date(r.time).toLocaleDateString()}</span><br>${esc(r.comment)}</div>`).join('')||'<div class="empty">No reviews yet</div>'}</div>
      </div>`;
    $('#modalBox').innerHTML = html;
    openModal();
    window._revId = decodedId;
  };
  window._revStar = 5;
  window.setReviewStar = function(n) { window._revStar = n; [1,2,3,4,5].forEach(i => document.getElementById('rs'+i)?.classList.toggle('active', i===n)); };
  window.submitReview = function(id, name) {
    const comment = $('#revComment').value.trim();
    if (!comment) { toast('Write a comment'); return; }
    if (window.B2B_REVIEWS) {
      window.B2B_REVIEWS.addReview(decodeURIComponent(id), { rating: window._revStar||5, comment, author:'You' });
    }
    toast('Review submitted!');
    openSupplierReview(id, name);
  };

  window.openShipment = function() {
    const shipments = window.B2B_SHIPMENT ? window.B2B_SHIPMENT.getShipments() : [];
    let html = `<div class="modal-head"><h3>🚚 Shipments</h3><button class="x" onclick="closeModal()">✕</button></div>
      <div class="modal-body">
        <div style="margin-bottom:12px"><input id="trackInput" placeholder="Tracking ID" style="border:1px solid var(--line);border-radius:6px;padding:8px;font-size:13px;width:200px;margin-right:8px">
        <button class="btn ghost" onclick="trackShipment()">Track</button>
        </div>
        <div id="trackResult"></div>
        <h4 style="margin:14px 0 8px">Saved shipments</h4>
        <div id="shipList">${shipments.length ? shipments.map(s => `<div class="ship-card">${esc(s.name||'')} - <a href="${s.url||'#'}" target="_blank" class="track-link">Track</a></div>`).join('') : '<div class="empty">No shipments yet</div>'}</div>
      </div>`;
    $('#modalBox').innerHTML = html;
    openModal();
  };
  window.trackShipment = function() {
    const id = $('#trackInput').value.trim();
    if (!id) { toast('Enter tracking ID'); return; }
    const result = window.B2B_SHIPMENT ? window.B2B_SHIPMENT.track(id) : null;
    if (result && result.trackingUrl) {
      $('#trackResult').innerHTML = `<div class="result"><b>${esc(result.courier)}</b> — <a href="${result.trackingUrl}" target="_blank" class="track-link">Track on ${result.courier} →</a></div>`;
    } else {
      $('#trackResult').innerHTML = '<div class="empty">Could not detect courier. Try adding DTDC/Delhivery/Blue Dart prefix.</div>';
    }
  };

  window.toggleAlerts = function() {
    const alerts = window.B2B_ALERTS ? window.B2B_ALERTS.getAlerts() : [];
    $('#modalBox').innerHTML = `<div class="modal-head"><h3>🔔 Trade Alerts</h3><button class="x" onclick="closeModal()">✕</button></div>
      <div class="modal-body">
        <div style="margin-bottom:12px">
          <input id="alertQ" placeholder="Keyword (e.g. steel)" style="border:1px solid var(--line);border-radius:6px;padding:8px;font-size:13px;width:150px;margin-right:6px">
          <select id="alertCat" style="border:1px solid var(--line);border-radius:6px;padding:8px;font-size:13px">${catOpts()}</select>
          <button class="btn ghost" onclick="saveAlert()" style="margin-left:6px">Save</button>
        </div>
        <div id="alertList">${alerts.length ? alerts.map(a => `<div class="ship-card"><b>${esc(a.q||a.category||'All')}</b> <span class="meta">${new Date(a.created).toLocaleDateString()}</span> <span class="pill" onclick="removeAlert('${a.id}')">✕</span></div>`).join('') : '<div class="empty">No saved alerts. Add keywords to get notified.</div>'}</div>
      </div>`;
    openModal();
  };
  window.saveAlert = function() {
    const q = $('#alertQ').value.trim();
    const category = $('#alertCat').value;
    if (!q && !category) { toast('Enter a keyword or category'); return; }
    const r = window.B2B_ALERTS ? window.B2B_ALERTS.addAlert({ q, category }) : { error:'Module not loaded' };
    if (r.error) { toast(r.error); return; }
    toast('Alert saved!');
    toggleAlerts();
  };
  window.removeAlert = function(id) {
    if (window.B2B_ALERTS) window.B2B_ALERTS.removeAlert(id);
    toggleAlerts();
  };

  // Add alert/shipment buttons to topbar
  function addUtilityButtons() {
    const topbar = document.querySelector('.topbar .wrap');
    if (!topbar) return;
    const div = document.createElement('div');
    div.style.display = 'flex';
    div.style.gap = '4px';
    div.innerHTML = `
      <span class="lang-pill" onclick="toggleAlerts()" style="font-size:11px">🔔</span>
      <span class="lang-pill" onclick="openShipment()" style="font-size:11px">🚚</span>
    `;
    topbar.appendChild(div);
  }
  // Extend boot
  const _boot2 = boot;
  boot = async function() {
    await _boot2();
    addUtilityButtons();
  };

  boot();
})();

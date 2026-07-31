(function(){
  'use strict';
  const $=s=>document.querySelector(s);
  const api=window.api||(p=>fetch(p).then(r=>r.json()));
  const esc=window.esc||function(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');};
  const LOADING='<div style="text-align:center;padding:20px"><i class="fas fa-spinner fa-spin" style="font-size:24px;color:var(--orange)"></i><br><small style="color:var(--muted)">Generating...</small></div>';

  function show(id,html){const el=$(id)||document.getElementById(id);if(el)el.innerHTML=html;}
  function notify(msg){try{window.toastFn(msg)}catch(e){}}

  function isLight(hex){var c=hex.replace('#','');var r=parseInt(c.substr(0,2),16),g=parseInt(c.substr(2,2),16),b=parseInt(c.substr(4,2),16);return(r*299+g*587+b*114)/1000>155;}

  /* ====== IMAGE GENERATION (Pollinations free AI) ====== */
  function generateImage(prompt,style){
    var el=$('#aiImgResult');if(el)el.innerHTML=LOADING;
    var p=style?prompt+', '+style+', product photography, white background, professional':prompt+', product photography, professional lighting';
    var url='https://image.pollinations.ai/prompt/'+encodeURIComponent(p)+'?width=1024&height=1024&nologo=true';
    var img=new Image();img.crossOrigin='anonymous';
    img.onload=function(){show('#aiImgResult','<img src="'+url+'" style="max-width:100%;border-radius:12px;box-shadow:var(--shadow);animation:fadeIn .5s" alt="AI Generated">');};
    img.onerror=function(){show('#aiImgResult','<div style="padding:12px;color:var(--muted)">Image generating... <a href="'+url+'" target="_blank">Open in new tab</a></div>');};
    img.src=url;
  }

  function generateBanner(text){
    var el=$('#bannerResult');if(el)el.innerHTML=LOADING;
    var dims=($('#bannerStyle')&&$('#bannerStyle').value)||'1200x400';
    var parts=dims.split('x');
    var url='https://image.pollinations.ai/prompt/'+encodeURIComponent(text+' - professional banner design, gradient background, modern typography, clean, minimal, business')+'?width='+parts[0]+'&height='+parts[1]+'&nologo=true';
    var img=new Image();img.crossOrigin='anonymous';
    img.onload=function(){show('#bannerResult','<img src="'+url+'" style="width:100%;border-radius:12px;box-shadow:var(--shadow)" alt="Banner">');};
    img.onerror=function(){show('#bannerResult','<a href="'+url+'" target="_blank">Open banner</a>');};
    img.src=url;
  }

  function generateLogo(name,style){
    show('#logoResult',LOADING);
    var url='https://image.pollinations.ai/prompt/'+encodeURIComponent(name+' logo, '+style+', flat design, vector style, clean background, professional brand identity')+'?width=1024&height=1024&nologo=true';
    var img=new Image();img.crossOrigin='anonymous';
    img.onload=function(){show('#logoResult','<img src="'+url+'" style="max-width:100%;border-radius:12px;box-shadow:var(--shadow)" alt="Logo">');};
    img.onerror=function(){show('#logoResult','<a href="'+url+'" target="_blank">Open logo</a>');};
    img.src=url;
  }

  function generateSocialPost(text,platform){
    show('#socialResult',LOADING);
    var dims={instagram:'1080x1080',facebook:'1200x630',linkedin:'1200x627',twitter:'1200x675'};
    var d=dims[platform]||'1080x1080';var parts=d.split('x');
    var url='https://image.pollinations.ai/prompt/'+encodeURIComponent(text+', '+platform+' post design, modern, professional, gradient background')+'?width='+parts[0]+'&height='+parts[1]+'&nologo=true';
    var img=new Image();img.crossOrigin='anonymous';
    img.onload=function(){show('#socialResult','<div style="text-align:center"><img src="'+url+'" style="max-width:100%;border-radius:12px;box-shadow:var(--shadow)" alt="Social Post"><p style="font-size:12px;color:var(--muted);margin-top:8px">'+platform.toUpperCase()+' ('+d+')</p></div>');};
    img.onerror=function(){show('#socialResult','<a href="'+url+'" target="_blank">Open image</a>');};
    img.src=url;
  }

  function generateInfographic(topic){
    show('#infoResult',LOADING);
    var url='https://image.pollinations.ai/prompt/'+encodeURIComponent(topic+' infographic, data visualization, charts, statistics, professional, colorful')+'?width=1080&height=1920&nologo=true';
    var img=new Image();img.crossOrigin='anonymous';
    img.onload=function(){show('#infoResult','<img src="'+url+'" style="max-width:100%;border-radius:12px;box-shadow:var(--shadow)" alt="Infographic">');};
    img.onerror=function(){show('#infoResult','<a href="'+url+'" target="_blank">Open infographic</a>');};
    img.src=url;
  }

  function generateMindMap(topic){
    show('#mindResult',LOADING);
    var url='https://image.pollinations.ai/prompt/'+encodeURIComponent(topic+' mind map diagram, branches, nodes, colorful, professional, white background')+'?width=1200&height=900&nologo=true';
    var img=new Image();img.crossOrigin='anonymous';
    img.onload=function(){show('#mindResult','<img src="'+url+'" style="max-width:100%;border-radius:12px;box-shadow:var(--shadow)" alt="Mind Map">');};
    img.onerror=function(){show('#mindResult','<a href="'+url+'" target="_blank">Open mind map</a>');};
    img.src=url;
  }

  function applyPhotoFilter(filter){
    var url=$('#filterImg')&&$('#filterImg').value;if(!url){notify('Enter an image URL');return;}
    show('#filterResult',LOADING);
    var prompts={vintage:'vintage retro film photography style',bw:'black and white monochrome',sepia:'warm sepia tone vintage',warm:'warm golden tones',cool:'cool blue tones',bright:'bright enhanced exposure'};
    var prompt=prompts[filter]||filter;
    var furl='https://image.pollinations.ai/prompt/'+encodeURIComponent('apply '+prompt+' filter to this photo, keep same composition')+'?width=1024&height=768&nologo=true';
    show('#filterResult','<img src="'+furl+'" style="max-width:100%;border-radius:12px;box-shadow:var(--shadow)" onerror="this.parentElement.innerHTML=\'Filter failed\'" alt="Filtered"><p style="font-size:11px;color:var(--muted);margin-top:4px">Filter: '+prompt+'</p>');
  }

  function addWatermark(){
    var url=$('#wmImg')&&$('#wmImg').value;
    var txt=$('#wmText')&&$('#wmText').value;
    if(!url||!txt){notify('Enter image URL and watermark text');return;}
    show('#wmResult',LOADING);
    var furl='https://image.pollinations.ai/prompt/'+encodeURIComponent('add watermark text: '+txt+' overlaid on this image, semi-transparent, diagonal')+'?width=1024&height=768&nologo=true';
    show('#wmResult','<img src="'+furl+'" style="max-width:100%;border-radius:12px;box-shadow:var(--shadow)" onerror="this.parentElement.innerHTML=\'Failed\'" alt="Watermarked"><p style="font-size:11px;color:var(--muted)">Watermark: '+esc(txt)+'</p>');
  }

  /* ====== COLOR TOOLS ====== */
  async function getPalette(category){
    show('#paletteResult',LOADING);
    var d=await api('/api/design/color-palette?category='+(category||''));
    if(d.palette){
      var swatches=d.palette.map(function(c){
        var txt=isLight(c)?'#000':'#fff';
        return '<div style="display:inline-block;text-align:center;margin:4px"><div style="width:60px;height:60px;border-radius:10px;background:'+c+';border:2px solid #eee;box-shadow:0 2px 8px rgba(0,0,0,.1)"></div><code style="font-size:10px;cursor:pointer" onclick="navigator.clipboard.writeText(\''+c+'\');B2B_DESIGN.toast(\''+c+' copied\')">'+c+'</code></div>';
      }).join('');
      show('#paletteResult','<div style="display:flex;flex-wrap:wrap;align-items:center">'+swatches+'</div><p style="font-size:11px;color:var(--muted);margin-top:6px">Click hex code to copy</p>');
    }
  }

  function generateColorScheme(base){
    if(!base)return;
    var hex=base.replace('#','');
    var r=parseInt(hex.substr(0,2),16),g=parseInt(hex.substr(2,2),16),b=parseInt(hex.substr(4,2),16);
    function hsl2rgb(h,s,l){var a=s*Math.min(l,1-l);var f=function(n){var k=(n+h/30)%12;return l-a*Math.max(Math.min(k-3,9-k,1),-1);};return[Math.round(f(0)*255),Math.round(f(8)*255),Math.round(f(4)*255)];}
    function rgb2hex(r,g,b){return '#'+[r,g,b].map(function(x){return x.toString(16).padStart(2,'0');}).join('');}
    function rgb2hsl(r,g,b){r/=255;g/=255;b/=255;var max=Math.max(r,g,b),min=Math.min(r,g,b),h,s,l=(max+min)/2;if(max===min)h=s=0;else{var d=max-min;s=l>0.5?d/(2-max-min):d/(max+min);if(max===r)h=((g-b)/d+(g<b?6:0))*60;else if(max===g)h=((b-r)/d+2)*60;else h=((r-g)/d+4)*60;}return[h,s,l];}
    var hsl=rgb2hsl(r,g,b);
    var schemes=[];
    var types=['Complementary','Analogous','Triadic','Split-Complementary','Shades'];
    schemes.push(rgb2hex.apply(null,hsl2rgb((hsl[0]+180)%360,hsl[1],hsl[2])));
    schemes.push(rgb2hex.apply(null,hsl2rgb((hsl[0]+30)%360,hsl[1],hsl[2])));
    schemes.push(rgb2hex.apply(null,hsl2rgb((hsl[0]+120)%360,hsl[1],hsl[2])));
    schemes.push(rgb2hex.apply(null,hsl2rgb((hsl[0]+210)%360,hsl[1],hsl[2])));
    schemes.push(rgb2hex.apply(null,hsl2rgb(hsl[0],hsl[1],Math.min(1,hsl[2]+0.2))));
    var all=[base].concat(schemes);
    var html='<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">';
    all.forEach(function(c){var txt=isLight(c)?'#000':'#fff';
      html+='<div style="text-align:center"><div style="width:64px;height:64px;border-radius:10px;background:'+c+';border:2px solid #eee;box-shadow:0 2px 8px rgba(0,0,0,.1);cursor:pointer" onclick="navigator.clipboard.writeText(\''+c+'\')"></div><code style="font-size:10px">'+c+'</code></div>';
    });
    html+='</div><p style="font-size:11px;color:var(--muted);margin-top:8px">Complementary | Analogous | Triadic | Split | Shade — click to copy</p>';
    show('#colorSchemeResult',html);
  }

  function previewFont(font){
    var link=document.createElement('link');link.rel='stylesheet';link.href='https://fonts.googleapis.com/css2?family='+encodeURIComponent(font)+':wght@400;700&display=swap';
    document.head.appendChild(link);
    var preview=$('#fontPreview');if(preview){preview.style.fontFamily="'"+font+"', sans-serif";}
    show('#fontResult','<p style="font-size:13px">Font <b>'+esc(font)+'</b> loaded! Preview above.</p>');
  }

  /* ====== BUSINESS DOCUMENTS ====== */
  function showInvoice(){
    var co=$('#invCompany')&&$('#invCompany').value||'My Company';
    var addr=$('#invAddress')&&$('#invAddress').value||'Mumbai, India';
    var itemsRaw=$('#invItems')&&$('#invItems').value||'Product A-100, Product B-50';
    var items=itemsRaw.split(',').map(function(i){var p=i.trim().split('-');return{name:(p[0]||'Item').trim(),qty:parseInt(p[1])||1,price:Math.floor(Math.random()*900)+100};});
    var total=items.reduce(function(s,i){return s+i.qty*i.price;},0);
    var html='<div style="background:#fff;padding:24px;border:2px solid var(--line);border-radius:12px;font-size:13px" id="invoiceExport">';
    html+='<div style="display:flex;justify-content:space-between;border-bottom:3px solid var(--orange);padding-bottom:12px;margin-bottom:16px">';
    html+='<div><h3 style="margin:0;color:var(--orange)">INVOICE</h3><p style="margin:4px 0;color:var(--muted)">GST Invoice</p></div>';
    html+='<div style="text-align:right"><b>'+esc(co)+'</b><br><span style="color:var(--muted)">'+esc(addr)+'</span><br>Date: '+new Date().toLocaleDateString()+'</div></div>';
    html+='<table style="width:100%;border-collapse:collapse;margin:12px 0"><tr style="background:var(--bg)"><th style="padding:8px;text-align:left;border:1px solid var(--line)">#</th><th style="padding:8px;text-align:left;border:1px solid var(--line)">Item</th><th style="padding:8px;text-align:right;border:1px solid var(--line)">Qty</th><th style="padding:8px;text-align:right;border:1px solid var(--line)">Price</th><th style="padding:8px;text-align:right;border:1px solid var(--line)">Amount</th></tr>';
    items.forEach(function(item,i){html+='<tr><td style="padding:8px;border:1px solid var(--line)">'+(i+1)+'</td><td style="padding:8px;border:1px solid var(--line)">'+esc(item.name)+'</td><td style="padding:8px;text-align:right;border:1px solid var(--line)">'+item.qty+'</td><td style="padding:8px;text-align:right;border:1px solid var(--line)">₹'+item.price+'</td><td style="padding:8px;text-align:right;border:1px solid var(--line)">₹'+(item.qty*item.price).toLocaleString()+'</td></tr>';});
    html+='<tr><td colspan="4" style="padding:8px;text-align:right;border:1px solid var(--line);font-weight:700">TOTAL</td><td style="padding:8px;text-align:right;border:1px solid var(--line);font-weight:700;color:var(--orange)">₹'+total.toLocaleString()+'</td></tr></table>';
    html+='<p style="color:var(--muted);font-size:11px;margin-top:12px">Generated by Bharat B2B Hub Design Studio</p></div>';
    show('#invoiceResult',html);
  }

  function generateQuote(){
    var co=$('#quoteCompany')&&$('#quoteCompany').value||'My Company';
    var client=$('#quoteClient')&&$('#quoteClient').value||'Client Name';
    var itemsRaw=$('#quoteItems')&&$('#quoteItems').value||'Product A-100pcs, Service B-1';
    var items=itemsRaw.split(',').map(function(i){var p=i.trim().split('-');return{name:(p[0]||'Item').trim(),qty:(p[1]||'1').trim(),price:Math.floor(Math.random()*900)+100};});
    var total=items.reduce(function(s,i){return s+(parseInt(i.qty)||1)*i.price;},0);
    var html='<div style="background:#fff;padding:24px;border:2px solid var(--line);border-radius:12px;font-size:13px" id="quoteExport">';
    html+='<div style="display:flex;justify-content:space-between;border-bottom:3px solid var(--blue);padding-bottom:12px;margin-bottom:16px">';
    html+='<div><h3 style="margin:0;color:var(--blue)">QUOTATION</h3><p style="margin:4px 0;color:var(--muted)">Quote #Q-'+Date.now().toString(36).toUpperCase()+'</p></div>';
    html+='<div style="text-align:right"><b>'+esc(co)+'</b><br>To: <b>'+esc(client)+'</b><br>Date: '+new Date().toLocaleDateString()+'</div></div>';
    html+='<table style="width:100%;border-collapse:collapse;margin:12px 0"><tr style="background:var(--bg)"><th style="padding:8px;text-align:left;border:1px solid var(--line)">Item</th><th style="padding:8px;text-align:right;border:1px solid var(--line)">Qty</th><th style="padding:8px;text-align:right;border:1px solid var(--line)">Rate</th><th style="padding:8px;text-align:right;border:1px solid var(--line)">Amount</th></tr>';
    items.forEach(function(item){html+='<tr><td style="padding:8px;border:1px solid var(--line)">'+esc(item.name)+'</td><td style="padding:8px;text-align:right;border:1px solid var(--line)">'+item.qty+'</td><td style="padding:8px;text-align:right;border:1px solid var(--line)">₹'+item.price+'</td><td style="padding:8px;text-align:right;border:1px solid var(--line)">₹'+((parseInt(item.qty)||1)*item.price).toLocaleString()+'</td></tr>';});
    html+='<tr><td colspan="3" style="padding:8px;text-align:right;border:1px solid var(--line);font-weight:700">TOTAL</td><td style="padding:8px;text-align:right;border:1px solid var(--line);font-weight:700;color:var(--blue)">₹'+total.toLocaleString()+'</td></tr></table>';
    html+='<p style="color:var(--muted);font-size:11px">Valid for 30 days. Prices exclusive of applicable taxes.</p></div>';
    show('#quoteResult',html);
  }

  function generateBusinessCard(){
    var n=$('#cardName')&&$('#cardName').value||'Rajesh Kumar';
    var t=$('#cardTitle')&&$('#cardTitle').value||'Sales Director';
    var c=$('#cardCompany')&&$('#cardCompany').value||'Bharat Steel Pvt Ltd';
    var ph=$('#cardPhone')&&$('#cardPhone').value||'+91 98765 43210';
    var em=$('#cardEmail')&&$('#cardEmail').value||'rajesh@bharatsteel.com';
    var html='<div style="width:350px;padding:28px;background:linear-gradient(135deg,var(--deep),#16213e);color:#fff;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.25);margin:0 auto" id="cardExport">';
    html+='<h3 style="margin:0;font-size:20px;color:var(--orange)">'+esc(n)+'</h3>';
    html+='<p style="margin:2px 0 12px;font-size:12px;color:#aaa">'+esc(t)+'</p>';
    html+='<div style="border-top:1px solid rgba(255,255,255,.15);padding-top:12px">';
    html+='<p style="margin:2px 0;font-size:12px"><i class="fas fa-building" style="width:16px;color:var(--orange)"></i> '+esc(c)+'</p>';
    html+='<p style="margin:2px 0;font-size:12px"><i class="fas fa-phone" style="width:16px;color:var(--orange)"></i> '+esc(ph)+'</p>';
    html+='<p style="margin:2px 0;font-size:12px"><i class="fas fa-envelope" style="width:16px;color:var(--orange)"></i> '+esc(em)+'</p>';
    html+='</div></div>';
    show('#cardResult',html);
  }

  function generateEmailSig(){
    var n=$('#sigName')&&$('#sigName').value||'Rajesh Kumar';
    var t=$('#sigTitle')&&$('#sigTitle').value||'Sales Director';
    var c=$('#sigCompany')&&$('#sigCompany').value||'Bharat Steel';
    var ph=$('#sigPhone')&&$('#sigPhone').value||'+91 98765 43210';
    var html='<div style="font-family:Arial,sans-serif;font-size:13px;color:#333;border-top:3px solid #ff6a00;padding-top:12px" id="sigExport">';
    html+='<b style="font-size:15px;color:#ff6a00">'+esc(n)+'</b><br>';
    html+='<span style="color:#666">'+esc(t)+' | '+esc(c)+'</span><br>';
    html+='<span style="color:#666">📞 '+esc(ph)+' | ✉️ info@'+esc(c.toLowerCase().replace(/\s+/g,''))+'.com</span>';
    html+='</div>';
    show('#sigResult',html);
    html+='<div style="margin-top:8px"><button class="btn ghost" onclick="navigator.clipboard.writeText(document.getElementById(\'sigExport\').outerHTML);B2B_DESIGN.toast(\'Signature copied!\')" style="font-size:11px"><i class="fas fa-copy"></i> Copy HTML</button></div>';
  }

  function generateLabel(){
    var name=$('#labelName')&&$('#labelName').value;
    var cat=$('#labelCategory')&&$('#labelCategory').value;
    var mrp=$('#labelMRP')&&$('#labelMRP').value;
    if(!name){notify('Enter product name');return;}
    var html='<div style="width:280px;padding:16px;background:#fff;border:2px solid var(--orange);border-radius:12px;margin:0 auto;text-align:center" id="labelExport">';
    html+='<div style="background:var(--orange);color:#fff;padding:8px;border-radius:8px;margin-bottom:10px"><b style="font-size:14px">'+esc(name)+'</b></div>';
    if(cat)html+='<p style="font-size:12px;color:var(--muted);margin:4px 0">Category: '+esc(cat)+'</p>';
    if(mrp)html+='<p style="font-size:18px;font-weight:800;color:var(--deep);margin:8px 0">MRP ₹'+esc(mrp)+'</p>';
    html+='<p style="font-size:10px;color:var(--muted);margin-top:8px">Inclusive of all taxes | Mfg: Bharat B2B Hub</p>';
    html+='</div>';
    show('#labelResult',html);
  }

  function generateCatalog(){
    var sup=$('#catalogSupplier')&&$('#catalogSupplier').value||'My Supplier';
    var prodsRaw=$('#catalogProducts')&&$('#catalogProducts').value||'Rice-50/kg,Wheat-40/kg';
    var prods=prodsRaw.split(',').map(function(p){var parts=p.trim().split('-');return{name:(parts[0]||'Item').trim(),price:(parts[1]||'TBD').trim()};});
    var html='<div style="background:#fff;padding:24px;border:2px solid var(--line);border-radius:12px" id="catalogExport">';
    html+='<div style="text-align:center;border-bottom:3px solid var(--orange);padding-bottom:12px;margin-bottom:16px">';
    html+='<h3 style="margin:0;color:var(--orange)">Product Catalog</h3>';
    html+='<p style="margin:4px 0;color:var(--muted)">'+esc(sup)+' | '+new Date().toLocaleDateString()+'</p></div>';
    html+='<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">';
    prods.forEach(function(p){
      html+='<div style="background:var(--bg);padding:12px;border-radius:8px;border:1px solid var(--line)">';
      html+='<b style="color:var(--deep)">'+esc(p.name)+'</b><br>';
      html+='<span style="color:var(--orange);font-weight:700">₹'+esc(p.price)+'</span>';
      html+='</div>';
    });
    html+='</div></div>';
    show('#catalogResult',html);
  }

  /* ====== IMAGE EDITOR (Fabric.js) ====== */
  var _canvas=null;
  function initEditor(){
    if(_canvas)return _canvas;
    if(typeof fabric==='undefined'){notify('Fabric.js still loading...');return null;}
    _canvas=new fabric.Canvas('designCanvas',{isDrawingMode:false});
    return _canvas;
  }
  function editorTool(tool){
    var c=initEditor();if(!c)return;
    c.isDrawingMode=(tool==='freehand');
    if(tool==='freehand')c.freeDrawingBrush.width=3;
    if(tool==='rect')c.add(new fabric.Rect({left:100,top:100,width:120,height:80,fill:'rgba(255,106,0,0.3)',stroke:'#ff6a00',strokeWidth:2}));
    if(tool==='circle')c.add(new fabric.Circle({left:200,top:150,radius:50,fill:'rgba(26,26,46,0.3)',stroke:'#1a1a2e',strokeWidth:2}));
    if(tool==='text')c.add(new fabric.IText('Text',{left:50,top:50,fontSize:24,fill:'#1a1a2e'}));
    if(tool==='line')c.add(new fabric.Line([50,200,350,200],{stroke:'#ff6a00',strokeWidth:2}));
    if(tool==='erase'){var sel=c.getActiveObject();if(sel)c.remove(sel);}
    if(tool==='clear')c.clear();
    c.renderAll();
  }
  function loadCanvasImage(){
    var c=initEditor();if(!c)return;
    var input=document.createElement('input');input.type='file';input.accept='image/*';
    input.onchange=function(e){
      var reader=new FileReader();reader.onload=function(ev){
        fabric.Image.fromURL(ev.target.result,function(img){
          img.scaleToWidth(480);c.add(img);c.renderAll();
        });
      };reader.readAsDataURL(e.target.files[0]);
    };input.click();
  }
  function exportCanvas(){
    var c=initEditor();if(!c)return;
    var dataUrl=c.toDataURL({format:'png'});
    var a=document.createElement('a');a.href=dataUrl;a.download='design-canvas.png';a.click();
  }

  /* ====== IMAGE CROPPER ====== */
  function initCropper(input){
    if(!input||!input.files||!input.files[0])return;
    var reader=new FileReader();
    reader.onload=function(e){
      var container=document.getElementById('cropperResult');
      container.innerHTML='<div><img id="cropperImg" src="'+e.target.result+'" style="max-width:100%;max-height:400px;border-radius:8px"><div style="margin-top:8px;display:flex;gap:6px"><button class="btn" onclick="B2B_DESIGN.cropImage()">✂️ Crop</button><button class="btn ghost" onclick="document.getElementById(\'cropperResult\').innerHTML=\'\'">Cancel</button></div></div>';
      var img=document.getElementById('cropperImg');
      if(typeof Cropper!=='undefined'){
        if(window._cropper)window._cropper.destroy();
        window._cropper=new Cropper(img,{aspectRatio:NaN,viewMode:1});
      }
    };
    reader.readAsDataURL(input.files[0]);
  }
  function cropImage(){
    if(!window._cropper){notify('Cropper not ready');return;}
    var dataUrl=window._cropper.getCroppedCanvas().toDataURL('image/png');
    var a=document.createElement('a');a.href=dataUrl;a.download='cropped-image.png';a.click();
    notify('Image cropped and downloaded!');
  }

  /* ====== EXPORTS ====== */
  async function exportAsPDF(elementId){
    var el=document.getElementById(elementId);
    if(!el){notify('Nothing to export');return;}
    if(typeof html2canvas==='undefined'){notify('Loading html2canvas...');return;}
    try{
      var canvas=await html2canvas(el);
      var imgData=canvas.toDataURL('image/png');
      var pdf=new jspdf.jsPDF('p','mm','a4');
      var w=pdf.internal.pageSize.getWidth();
      var h=(canvas.height*w)/canvas.width;
      pdf.addImage(imgData,'PNG',0,0,w,h);
      pdf.save(elementId+'-export.pdf');
      notify('PDF exported!');
    }catch(e){notify('PDF export failed: '+e.message);}
  }
  async function exportAsImage(elementId){
    var el=document.getElementById(elementId);
    if(!el){notify('Nothing to export');return;}
    if(typeof html2canvas==='undefined'){notify('Loading html2canvas...');return;}
    try{
      var canvas=await html2canvas(el);
      var a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download=elementId+'.png';a.click();
      notify('Image exported!');
    }catch(e){notify('Image export failed: '+e.message);}
  }

  /* ====== CREATIVE TOOLS ====== */
  function toast(msg){notify(msg);}

  function renderMd(){
    var text=$('#mdInput')&&$('#mdInput').value;
    if(!text){notify('Enter some markdown');return;}
    var html='';
    if(typeof marked!=='undefined')html=marked.parse(text);
    else html='<pre>'+esc(text)+'</pre>';
    if(typeof DOMPurify!=='undefined')html=DOMPurify.sanitize(html);
    show('#mdResult','<div style="padding:12px;background:var(--card);border:1px solid var(--line);border-radius:8px">'+html+'</div><div style="margin-top:8px"><button class="btn ghost" onclick="navigator.clipboard.writeText(document.getElementById(\'mdResult\').querySelector(\'div\').innerHTML);B2B_DESIGN.toast(\'HTML copied!\')" style="font-size:11px"><i class="fas fa-copy"></i> Copy HTML</button></div>');
  }

  /* ====== TIPS & ENHANCE (reuse existing endpoints) ====== */
  async function getTips(name,cat){
    show('#tipsResult',LOADING);
    var d=await api('/api/design/supplier-tips?name='+encodeURIComponent(name||'')+'&category='+encodeURIComponent(cat||''));
    if(d.tips){
      show('#tipsResult','<ul style="list-style:none;padding:0">'+d.tips.map(function(t){return '<li style="padding:8px 12px;margin:4px 0;background:var(--card);border:1px solid var(--line);border-radius:8px;font-size:12px">💡 '+esc(t.text)+'</li>';}).join('')+'</ul>');
    }
  }

  async function enhanceImage(){
    var name=$('#enhanceName')&&$('#enhanceName').value;
    var cat=$('#enhanceCat')&&$('#enhanceCat').value;
    if(!name){notify('Enter a product name');return;}
    show('#enhanceResult',LOADING);
    try{
      var resp=await fetch('/api/design/enhance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:name,category:cat||''})}).then(function(r){return r.json();});
      if(resp.enhancements){
        show('#enhanceResult','<h4 style="margin:0 0 8px;font-size:13px">📸 Enhancements for: '+esc(resp.productName)+'</h4>'+resp.enhancements.map(function(e,i){return '<div style="padding:6px 10px;margin:4px 0;background:var(--card);border:1px solid var(--line);border-radius:6px;font-size:12px">'+(i+1)+'. '+esc(e)+'</div>';}).join(''));
      }
    }catch(e){show('#enhanceResult','<p style="color:red">Error: '+e.message+'</p>');}
  }

  /* ====== QR CODE ====== */
  async function generateQR(data){
    show('#qrResult',LOADING);
    try{
      var d=await api('/api/design/qr?data='+encodeURIComponent(data||'https://bharat-b2b-hub.vercel.app')+'&size=300');
      if(d.url){
        show('#qrResult','<div style="text-align:center"><img src="'+d.url+'" style="border-radius:8px" alt="QR Code"><p style="font-size:11px;color:var(--muted);margin-top:6px">Data: '+esc(d.data)+'</p><button class="btn ghost" onclick="var a=document.createElement(\'a\');a.href=\''+d.url+'\';a.download=\'qr.png\';a.click()" style="font-size:11px">⬇ Download</button></div>');
      }
    }catch(e){show('#qrResult','<p style="color:red">'+e.message+'</p>');}
  }

  /* ====== CONFETTI ====== */
  function celebrate(){if(typeof confetti!=='undefined')confetti({particleCount:100,spread:70,origin:{y:0.6}});}

  /* ====== EXPOSE ====== */
  window.B2B_DESIGN={
    generateImage:generateImage,generateBanner:generateBanner,generateLogo:generateLogo,
    generateSocialPost:generateSocialPost,generateInfographic:generateInfographic,generateMindMap:generateMindMap,
    applyPhotoFilter:applyPhotoFilter,addWatermark:addWatermark,
    getPalette:getPalette,generateColorScheme:generateColorScheme,previewFont:previewFont,
    showInvoice:showInvoice,generateQuote:generateQuote,generateBusinessCard:generateBusinessCard,
    generateEmailSig:generateEmailSig,generateLabel:generateLabel,generateCatalog:generateCatalog,
    generateQR:generateQR,enhanceImage:enhanceImage,getTips:getTips,
    editorTool:editorTool,loadCanvasImage:loadCanvasImage,exportCanvas:exportCanvas,
    initCropper:initCropper,cropImage:cropImage,
    exportAsPDF:exportAsPDF,exportAsImage:exportAsImage,
    renderMd:renderMd,celebrate:celebrate,toast:toast
  };
})();

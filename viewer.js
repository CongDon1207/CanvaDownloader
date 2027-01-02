globalThis.CanvaView = (() => {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const raf = () => new Promise(resolve => requestAnimationFrame(resolve));
  const viewport = () => [innerWidth, innerHeight, devicePixelRatio, visualViewport?.scale].join('/');
  const nav = () => document.querySelector('footer [role="navigation"],footer nav');
  function position() {
    const slider = document.querySelector('footer [role="slider"][aria-valuenow][aria-valuemax]');
    const match = nav()?.textContent.match(/(\d+)\s*\/\s*(\d+)/);
    const page = Number(slider?.getAttribute('aria-valuenow') ?? match?.[1]);
    const total = Number(slider?.getAttribute('aria-valuemax') ?? match?.[2]);
    if (Number.isInteger(page) && Number.isInteger(total) && page >= 1 && page <= total && total <= 10000)
      return {page,total,known:true};
    return {page:1,total:1,known:false};
  }
  function frame() {
    // Prefer the viewer's slide wrapper, not thumbnails or a random canvas.
    // Rank by visible design size; centering is a tie-breaker, not a rule.
    const main = document.querySelector('main');
    if (!main) return null;
    const area = main.getBoundingClientRect();
    function best(nodes) {
      let winner, bestArea = 0, bestDistance = Infinity;
      for (const node of nodes) {
        if (node.closest('aside,footer,nav,[role="complementary"],[role="navigation"],[role="dialog"],[hidden],[inert],[aria-hidden="true"]')) continue;
        const r = node.getBoundingClientRect();
        if (r.width < 64 || r.height < 64 || r.left < -1 || r.top < -1 ||
            r.right > innerWidth + 1 || r.bottom > innerHeight + 1) continue;
        const style = getComputedStyle(node);
        if (style.visibility !== 'visible' || Number(style.opacity) === 0) continue;
        const surface = r.width * r.height;
        const distance = Math.hypot(r.x + r.width/2 - (area.x + area.width/2),
                                    r.y + r.height/2 - (area.y + area.height/2));
        if (surface > bestArea || (surface === bestArea && distance < bestDistance)) {
          winner = {x:r.x, y:r.y, width:r.width, height:r.height, node};
          bestArea = surface;
          bestDistance = distance;
        }
      }
      return winner || null;
    }
    return best(main.querySelectorAll('[style*="touch-action"] > div[style*="width"]')) ||
      best([...main.querySelectorAll('[style*="transform"][style*="width"][style*="height"]')]
        .filter(node => node.style.transform.includes('scale(')));
  }
  async function waitUntil(test, check, timeout) {
    const end = performance.now() + timeout;
    do {
      check();
      if (test()) return true;
      await sleep(80);
    } while (performance.now() < end);
    return false;
  }
  async function go(target, check, onStep) {
    let before = position();
    if (before.page === target) return;
    const jump = nav()?.querySelectorAll('button');
    if (Math.abs(target-before.page) > 1 && jump?.length === 3 &&
        /\d+\s*\/\s*\d+/.test(jump[1].textContent)) {
      jump[1].click();
      const field = () => nav()?.querySelector('input[type="number"],input[role="spinbutton"]');
      if (await waitUntil(field, check, 800)) {
        const input = field();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,String(target));
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.dispatchEvent(new Event('change',{bubbles:true}));
        input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',keyCode:13,bubbles:true}));
        input.blur();
        await waitUntil(() => position().page === target, check, 1800);
      }
      before = position();
    }
    // Compact layouts only expose previous/next. Verify every step.
    const count = Math.abs(target-before.page);
    for (let i=0; i<count; ++i) {
      check();
      before = position();
      if (!before.known) throw new Error('Mất bộ đếm trang Canva.');
      if (before.page === target) break;
      const step = Math.sign(target-before.page);
      const buttons = nav()?.querySelectorAll('button');
      const control = buttons?.[step>0 ? buttons.length-1 : 0];
      if (!control || control.disabled || buttons.length < 2 || buttons.length > 3)
        throw new Error('Không tìm thấy nút chuyển trang. Hãy thử chế độ Trang này.');
      onStep(before.page+step);
      control.click();
      if (!await waitUntil(() => position().page !== before.page, check, 4200) ||
          position().page !== before.page+step)
        throw new Error('Canva chưa chuyển đúng trang. Thử lại khi trang đã tải xong.');
      if (before.page+step !== target) await sleep(400);
    }
    if (position().page !== target) throw new Error('Không đến được trang ' + target + '.');
  }

  function hideToolbar() {
    const undo = [];
    for (const el of document.querySelectorAll('header,footer,[role="tooltip"]')) {
      for (const [name,value] of [['transition','none'],['opacity','0'],['pointer-events','none']]) {
        const old = el.style.getPropertyValue(name), priority = el.style.getPropertyPriority(name);
        el.style.setProperty(name,value,'important');
        undo.push(() => el.style.setProperty(name,old,priority));
      }
    }
    return () => undo.reverse().forEach(fn => fn());
  }
  function visibleImagePending(node, box) {
    return [...node.querySelectorAll('img')].some(img => {
      if (img.complete || !img.currentSrc && !img.src) return false;
      const r = img.getBoundingClientRect();
      return r.width>1 && r.height>1 && r.right>box.x && r.bottom>box.y &&
        r.x<box.x+box.width && r.y<box.y+box.height;
    });
  }
  async function settle(manual, check, delay, watchImages=false) {
    await sleep(delay);
    let previous, readySince;
    let images=[];
    const ready = await waitUntil(() => {
      const slide = frame();
      const box = manual || slide;
      if (!box) throw new Error('Chưa nhận diện được khung trang. Hãy chọn vùng bằng chuột.');
      const rect = [box.x,box.y,box.width,box.height].join();
      let changed=false;
      if (watchImages && slide) {
        const current=[...slide.node.querySelectorAll('img')].filter(img=>img.getClientRects().length);
        changed=current.length!==images.length || current.some((img,i)=>
          img!==images[i].node || img.currentSrc!==images[i].src);
        images=current.map(node=>({node,src:node.currentSrc}));
      }
      if (document.fonts.status === 'loading' || (slide && visibleImagePending(slide.node,box)) ||
          changed || previous !== rect) {
        previous = rect;
        readySince = performance.now();
        return false;
      }
      return performance.now()-readySince >= (watchImages ? 600 : 220);
    },check,10000);
    if (!ready) throw new Error('Trang chưa tải xong. Kiểm tra mạng rồi thử lại.');
    if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]'))
      throw new Error('Hãy đóng hộp thoại đang che trang Canva.');
  }

  async function captureImage(check) {
    // Give Chrome time to paint the current part of the slide, including text.
    await raf();
    await raf();
    await sleep(110);
    check();
    const response = await chrome.runtime.sendMessage({type:'capture'});
    check();
    if (!response?.data) throw new Error(response?.error || 'Chrome không trả về ảnh.');
    const img = new Image();
    img.src = response.data;
    await img.decode();
    check();
    return img;
  }

  function createCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d',{alpha:false});
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }

  async function screenCapture(box, check) {
    const img = await captureImage(check);
    const sx = img.naturalWidth/innerWidth, sy = img.naturalHeight/innerHeight;
    const x = Math.max(0,Math.round(box.x*sx)), y = Math.max(0,Math.round(box.y*sy));
    const width = Math.min(img.naturalWidth,Math.round((box.x+box.width)*sx))-x;
    const height = Math.min(img.naturalHeight,Math.round((box.y+box.height)*sy))-y;
    const ctx = createCanvas(width,height);
    ctx.drawImage(img,x,y,width,height,0,0,width,height);
    return ctx.canvas;
  }

  function pauseMedia(node) {
    const undo = [];
    const playing = node.getAnimations({subtree:true}).filter(a=>a.playState==='running');
    for (const a of playing) {
      a.pause();
      undo.push(()=>{ if (a.playState==='paused') a.play(); });
    }
    for (const video of node.querySelectorAll('video')) {
      if (!video.paused) {
        video.pause();
        undo.push(()=>video.play().catch(()=>{}));
      }
    }
    return () => undo.reverse().forEach(fn => fn());
  }

  async function decodeVisibleImages(node, box) {
    const imgs = [...node.querySelectorAll('img')].filter(img => {
      if (!img.complete || !img.naturalWidth) return false;
      const r = img.getBoundingClientRect();
      return r.width>1 && r.height>1 && r.right>box.x && r.bottom>box.y &&
        r.x<box.x+box.width && r.y<box.y+box.height;
    });
    if (!imgs.length) return;
    await Promise.race([
      Promise.allSettled(imgs.map(img => img.decode())),
      sleep(2500)
    ]);
  }

  async function beginSession(emulation, check) {
    const response = await chrome.runtime.sendMessage({type: 'debuggerBegin', emulation});
    if (!response?.ok) throw new Error(response?.error || 'Chrome chưa xác nhận phiên gỡ lỗi.');
    try {
      await raf();
      await raf();
      await sleep(280);
      check();
    } catch (err) {
      await endSession();
      throw err;
    }
  }

  async function endSession() {
    await chrome.runtime.sendMessage({type: 'debuggerEnd'}).catch(() => {});
  }

  function isolateForPrint(node) {
    const ancestors = [];
    node.setAttribute('data-cd-print-target', '1');
    for (let p = node.parentElement; p; p = p.parentElement) {
      p.setAttribute('data-cd-print-ancestor', '1');
      ancestors.push(p);
    }
    const style = document.createElement('style');
    style.id = 'cd-print-style';
    style.textContent = [
      'html, body { background: transparent !important; overflow: hidden !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }',
      '[data-cd-print-ancestor] { background: transparent !important; box-shadow: none !important; }',
      ':not([data-cd-print-ancestor]):not([data-cd-print-target]):not([data-cd-print-target] *) { visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; }',
      '[data-cd-print-target] { visibility: visible !important; overflow: hidden !important; }'
    ].join('\n');
    document.head.appendChild(style);

    const oldTranslate = node.style.getPropertyValue('translate');
    const oldTranslatePriority = node.style.getPropertyPriority('translate');
    let r = node.getBoundingClientRect();
    if (Math.abs(r.left) > 0.25 || Math.abs(r.top) > 0.25) {
      node.style.setProperty('translate', (-r.left) + 'px ' + (-r.top) + 'px', 'important');
      r = node.getBoundingClientRect();
    }

    const toInches = px =>
      Math.abs(px - Math.round(px)) < 0.01 ? Math.round(px) / 96 : Math.floor(px * 100) / 9600;
    const paperWidth = toInches(r.width);
    const paperHeight = toInches(r.height);

    function restore() {
      style.remove();
      node.style.setProperty('translate', oldTranslate, oldTranslatePriority);
      node.removeAttribute('data-cd-print-target');
      for (const p of ancestors) p.removeAttribute('data-cd-print-ancestor');
    }
    return {r, paperWidth, paperHeight, restore};
  }

  async function printPdfSlide(host, check, withThumb = false) {
    const box = frame();
    if (!box) throw new Error('Không xác định được khung trang.');
    await decodeVisibleImages(box.node, box);
    check();
    const restoreMedia = pauseMedia(box.node);
    host.hidden = true;
    const iso = isolateForPrint(box.node);
    try {
      await raf();
      await raf();
      await sleep(70);
      check();
      const res = await chrome.runtime.sendMessage({
        type: 'printPdf',
        paperWidth: iso.paperWidth,
        paperHeight: iso.paperHeight
      });
      if (!res?.data) throw new Error(res?.error || 'Chrome không xuất được PDF.');
      check();
      const files = globalThis.CanvaFiles;
      const bytes = files.base64ToBytes(res.data);
      let thumbBlob = null;
      if (withThumb) {
        const scale = Math.min(1, 640 / (iso.r.width * devicePixelRatio));
        const t = await chrome.runtime.sendMessage({
          type: 'cdpShot',
          format: 'png',
          clip: {x: 0, y: 0, width: iso.r.width, height: iso.r.height, scale}
        });
        if (t?.data) {
          thumbBlob = new Blob([files.base64ToBytes(t.data)], {type: 'image/png'});
        }
      }
      return {bytes, width: Math.round(iso.r.width), height: Math.round(iso.r.height), thumbBlob};
    } finally {
      iso.restore();
      restoreMedia();
      host.hidden = false;
    }
  }

  // Flatten each stacking context separately so an inner z-index cannot
  // escape its parent's layer. Equal priorities keep document order.
  function layerOrder(slide) {
    const order=new Map();
    function collect(parent,layers,positioned) {
      const flexOrGrid=/flex|grid/.test(getComputedStyle(parent).display);
      for (const node of parent.children) {
        const s=getComputedStyle(node);
        if (s.display==='none') continue;
        const placed=s.position!=='static';
        const indexed=s.zIndex!=='auto' && (placed || flexOrGrid);
        const z=indexed ? Number(s.zIndex) : 0;
        const context=indexed || s.position==='fixed' || s.position==='sticky' ||
          s.opacity!=='1' || s.transform!=='none' || s.filter!=='none' ||
          s.rotate!=='none' || s.scale!=='none' || s.translate!=='none' ||
          s.isolation==='isolate' || s.mixBlendMode!=='normal' || s.clipPath!=='none' ||
          s.maskImage!=='none' || s.willChange.includes('transform');
        const children=context ? [] : layers;
        const foreground=positioned || placed || context;
        layers.push({node,z,foreground,children:context ? children : null});
        if (node.childElementCount && node.tagName!=='svg') collect(node,children,foreground && !context);
      }
    }
    function assign(layers) {
      layers.sort((a,b)=>a.z-b.z || Number(a.foreground)-Number(b.foreground));
      for (const layer of layers) {
        order.set(layer.node,order.size);
        if (layer.children) assign(layer.children);
      }
    }
    const layers=[];
    collect(slide,layers,false);
    assign(layers);
    return order;
  }

  // Carry borders, masks and shadows painted by a dedicated picture wrapper.
  // Stop before a container shared with text or another graphic.
  function pictureRoot(image, slide) {
    let root = image;
    for (let parent=image.parentElement; parent && parent!==slide; parent=parent.parentElement) {
      if (parent.childElementCount!==1 || [...parent.childNodes].some(n=>n.nodeType===3 && n.data.trim())) break;
      const style = getComputedStyle(parent);
      if (style.boxShadow!=='none' || style.borderStyle!=='none' || style.filter!=='none' ||
          style.outlineStyle!=='none') root=parent;
    }
    return root;
  }

  function effectPadding(node) {
    const style=getComputedStyle(node);
    const shadows=[style.boxShadow,style.filter].join(' ');
    const lengths=shadows.match(/-?[\d.]+px/g) || [];
    const spread=lengths.reduce((sum,value)=>sum+Math.abs(parseFloat(value)),0);
    const outline=style.outlineStyle==='none' ? 0 :
      parseFloat(style.outlineWidth)+Math.abs(parseFloat(style.outlineOffset));
    if (!spread && !outline) return 0;
    const r=node.getBoundingClientRect();
    const scale=Math.max(1,r.width/(node.offsetWidth || r.width),r.height/(node.offsetHeight || r.height));
    return Math.ceil((spread*2+outline)*scale)+2;
  }

  function objectCandidates(box) {
    const candidates = [];
    for (const image of box.node.querySelectorAll('img,svg')) {
      if (image.closest('button,aside,nav,[hidden],[inert]') || image.parentElement.closest('svg')) continue;
      if (!image.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) continue;
      if (image.tagName==='IMG' && !image.naturalWidth) continue;
      const node=pictureRoot(image,box.node);
      const bounds=node.getBoundingClientRect();
      if (!bounds.width || !bounds.height) continue;
      const pad=effectPadding(node);
      const x=Math.max(0,box.x,bounds.left-pad);
      const y=Math.max(0,box.y,bounds.top-pad);
      const width=Math.min(innerWidth,box.x+box.width,bounds.right+pad)-x;
      const height=Math.min(innerHeight,box.y+box.height,bounds.bottom+pad)-y;
      if (width<1 || height<1) continue;
      if (bounds.left<=box.x+0.5 && bounds.top<=box.y+0.5 &&
          bounds.right>=box.x+box.width-0.5 && bounds.bottom>=box.y+box.height-0.5) continue;
      candidates.push({node,image,src:image.currentSrc,r:{x,y,width,height}});
    }
    return candidates;
  }

  // Use the rendered alpha channel so rounded and irregular masks are respected.
  async function visibleObject(blob,r,box) {
    const bitmap=await createImageBitmap(blob);
    const {width,height}=bitmap;
    const canvas=new OffscreenCanvas(width,height);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    try {
      ctx.drawImage(bitmap,0,0);
      const pixels=ctx.getImageData(0,0,width,height).data;
      let left=width,top=height,right=-1,bottom=-1;
      for (let y=0; y<height; y++) {
        const row=y*width*4+3;
        let first=0,last=width-1;
        while (first<width && !pixels[row+first*4]) first++;
        if (first===width) continue;
        while (last>first && !pixels[row+last*4]) last--;
        left=Math.min(left,first);
        right=Math.max(right,last);
        top=Math.min(top,y);
        bottom=y;
      }
      if (right<0) return null;
      const w=right-left+1,h=bottom-top+1;
      if (w!==width || h!==height) {
        canvas.width=w;
        canvas.height=h;
        ctx.drawImage(bitmap,-left,-top);
        blob=await canvas.convertToBlob({type:'image/png'});
      }
      return {blob,x:(r.x-box.x+left*r.width/width)/box.width,
        y:(r.y-box.y+top*r.height/height)/box.height,
        width:w*r.width/width/box.width,height:h*r.height/height/box.height};
    } finally {
      bitmap.close();
      canvas.width=0;
    }
  }

  class LayerChanged extends Error {}

  async function captureObjects(host,box,target,check,capture,order=layerOrder(box.node)) {
    await decodeVisibleImages(box.node,box);
    check();
    const candidates = objectCandidates(box);
    const objects = [];
    if (!candidates.length) return {...await capture(),objects};
    function verifyImages() {
      check();
      if (candidates.some(({image,src})=>!box.node.contains(image) || image.currentSrc!==src)) {
        throw new LayerChanged('Ảnh đã thay đổi khi chụp. Hãy thử lại hoặc chọn Chỉ tách chữ.');
      }
    }
    const restoreMedia = pauseMedia(box.node);
    const sheet = new CSSStyleSheet();
    const marker = 'data-cd-layer-'+Math.floor(performance.now()*1000);
    const scale = target.width / (box.width * devicePixelRatio);
    document.adoptedStyleSheets.push(sheet);
    // The extension's shadow host lives outside body, beyond the isolation CSS.
    const wasHidden = host.hidden;
    host.hidden = true;
    try {
      for (const [index,{node,r}] of candidates.entries()) {
        verifyImages();
        node.setAttribute(marker,String(index));
        const selector = `[${marker}="${index}"]`;
        sheet.replaceSync(`
          html,body,body *:has(${selector}) {
            background:transparent!important;box-shadow:none!important;border-color:transparent!important;
            outline-color:transparent!important;transition:none!important
          }
          body *:not(${selector},${selector} *):not(:has(${selector})),
          body *:has(${selector})::before,body *:has(${selector})::after {
            opacity:0!important;transition:none!important
          }
        `);
        await raf();
        await raf();
        check();
        const res = await chrome.runtime.sendMessage({
          type:'cdpShot',format:'png',transparent:true,
          clip:{x:r.x,y:r.y,width:r.width,height:r.height,scale}
        });
        if (!res?.data) throw new Error(res?.error || 'Không chụp được đối tượng.');
        check();
        const blob = new Blob([globalThis.CanvaFiles.base64ToBytes(res.data)],{type:'image/png'});
        const object=await visibleObject(blob,r,box);
        if (object) objects.push({...object,order:order.get(node)});
        else node.removeAttribute(marker);
      }
      sheet.replaceSync(`[${marker}] {opacity:0!important;transition:none!important}`);
      const item = await capture();
      verifyImages();
      if (candidates.some(({node})=>node.hasAttribute(marker) && getComputedStyle(node).opacity!=='0')) {
        throw new Error('Ảnh đã thay đổi khi chụp. Hãy thử lại hoặc chọn Chỉ tách chữ.');
      }
      objects.sort((a,b)=>a.order-b.order);
      return {...item,objects};
    } finally {
      host.hidden = wasHidden;
      const index = document.adoptedStyleSheets.indexOf(sheet);
      if (index>=0) document.adoptedStyleSheets.splice(index,1);
      for (const {node} of candidates) node.removeAttribute(marker);
      restoreMedia();
    }
  }

  async function cdpShotSlide(host, type, quality, target, check) {
    const box = frame();
    if (!box) throw new Error('Không xác định được khung trang.');
    await decodeVisibleImages(box.node, box);
    check();
    const restoreMedia = pauseMedia(box.node);
    const restoreBar = hideToolbar();
    host.hidden = true;
    try {
      await raf();
      await raf();
      await sleep(80);
      check();
      const r = box.node.getBoundingClientRect();
      const clipScale = target.width / (r.width * devicePixelRatio);
      const shotFormat = type === 'image/jpeg' ? 'jpeg' : 'png';
      const res = await chrome.runtime.sendMessage({
        type: 'cdpShot',
        format: shotFormat,
        quality: Math.round(quality * 100),
        clip: {x: r.left, y: r.top, width: r.width, height: r.height, scale: clipScale}
      });
      if (!res?.data) throw new Error(res?.error || 'Chrome không trả về ảnh.');
      check();
      const files = globalThis.CanvaFiles;
      const bytes = files.base64ToBytes(res.data);

      if (type === 'application/pdf') {
        const url = URL.createObjectURL(new Blob([bytes], {type: 'image/png'}));
        let canvas;
        try {
          const img = new Image();
          img.src = url;
          await img.decode();
          check();
          const ctx = createCanvas(img.naturalWidth, img.naturalHeight);
          canvas = ctx.canvas;
          ctx.drawImage(img, 0, 0);
          return {
            width: img.naturalWidth,
            height: img.naturalHeight,
            pageWidth: Math.round(r.width * 0.75 * 100) / 100,
            pageHeight: Math.round(r.height * 0.75 * 100) / 100,
            blob: await files.lossless(canvas)
          };
        } finally {
          URL.revokeObjectURL(url);
          if (canvas) canvas.width = 0;
        }
      }

      const blob = new Blob([bytes], {type});
      if (shotFormat === 'png') {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        return {width: view.getUint32(16, false), height: view.getUint32(20, false), blob};
      }
      const url = URL.createObjectURL(blob);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return {width: img.naturalWidth, height: img.naturalHeight, blob};
      } finally {
        URL.revokeObjectURL(url);
      }
    } finally {
      restoreMedia();
      restoreBar();
      host.hidden = false;
    }
  }

  // Screen-sized export, manual crop, and panel thumbnail only. Higher
  // resolutions use cdpShotSlide / printPdfSlide in the caller.
  async function shot(host, manual, type, quality, check) {
    const box = manual || frame();
    if (!box) throw new Error('Không xác định được khung trang.');
    const files=globalThis.CanvaFiles;
    const restore = hideToolbar();
    host.hidden = true;
    let canvas;
    try {
      canvas=await screenCapture(box,check);
    } finally {
      restore();
      host.hidden = false;
    }
    const {width,height}=canvas;
    try {
      check();
      if (type==='application/pdf') return {width,height,blob:await files.lossless(canvas)};
      const blob = await new Promise(resolve => canvas.toBlob(resolve,type,quality));
      if (!blob || blob.type !== type) throw new Error('Không tạo được ảnh. Hãy kiểm tra kích thước.');
      return {width,height,blob};
    } finally {
      canvas.width=0;
    }
  }
  return {position,frame,go,settle,shot,beginSession,endSession,printPdfSlide,cdpShotSlide,layerOrder,captureObjects,LayerChanged,sleep,viewport};
})();

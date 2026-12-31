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
    const nodes = [...document.querySelectorAll('main [style*="touch-action"] > div[style*="width"]')];
    // A second way to locate the centered design if Canva changes the outer wrapper.
    const center = document.elementsFromPoint(innerWidth/2,innerHeight/2);
    nodes.push(...center.filter(el => el.closest('main') && el.style.width &&
      el.style.height && el.style.transform.includes('scale(')));
    for (const node of nodes) {
      const r = node.getBoundingClientRect();
      if (r.width<64 || r.height<64 || Math.abs(r.x+r.width/2-innerWidth/2)>4 ||
          Math.abs(r.y+r.height/2-innerHeight/2)>4 || r.left < -1 || r.top < -1) continue;
      return {x:r.x, y:r.y, width:r.width, height:r.height, node};
    }
    return null;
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
  async function settle(manual, check, delay) {
    await sleep(delay);
    let previous, readySince;
    const ready = await waitUntil(() => {
      const slide = frame();
      const box = manual || slide;
      if (!box) throw new Error('Chưa nhận diện được khung trang. Hãy chọn vùng bằng chuột.');
      const rect = [box.x,box.y,box.width,box.height].join();
      if (document.fonts.status === 'loading' || (slide && visibleImagePending(slide.node,box)) ||
          previous !== rect) {
        previous = rect;
        readySince = performance.now();
        return false;
      }
      return performance.now()-readySince >= 220;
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
    if (response?.error) throw new Error(response.error);
    await raf();
    await raf();
    await sleep(280);
    check();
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

  // Render live text and shapes at the target scale before Chrome takes a screenshot.
  // All offsets and tile boundaries are integers in physical pixels.
  async function renderSlide(box, target, check) {
    const {width,height} = target;
    const {node} = box;
    const dpr = devicePixelRatio;
    const pad = 6;
    const stepX = Math.floor(innerWidth*dpr)-2*pad;
    const stepY = Math.floor(innerHeight*dpr)-2*pad;
    if (stepX < 100 || stepY < 100 || Math.ceil(width/stepX)*Math.ceil(height/stepY)>36)
      throw new Error('Hãy phóng lớn cửa sổ Chrome hoặc chọn kích thước theo màn hình.');
    const ctx = createCanvas(width,height);
    const undo = [];
    function set(el, key, value) {
      const old=el.style.getPropertyValue(key), priority=el.style.getPropertyPriority(key);
      undo.push(()=>el.style.setProperty(key,old,priority));
      el.style.setProperty(key,value,'important');
    }
    const restoreMedia = pauseMedia(node);
    undo.push(restoreMedia);
    try {
      set(node,'transition','none');
      set(node,'transform-origin','0 0');
      set(node,'transform','none');
      set(node,'pointer-events','none');
      if (node.parentElement.getBoundingClientRect().width >= innerWidth-1 &&
          node.parentElement.getBoundingClientRect().height >= innerHeight-1)
        set(node.parentElement,'overflow','clip');
      const base=node.getBoundingClientRect();
      const sx=width/(dpr*base.width), sy=height/(dpr*base.height);
      for (let y=0; y<height; y+=stepY) {
        for (let x=0; x<width; x+=stepX) {
          check();
          const tx=(pad-x)/dpr-base.x, ty=(pad-y)/dpr-base.y;
          node.style.setProperty('transform','translate('+tx+'px,'+ty+'px) scale('+sx+','+sy+')','important');
          const assertPosition = () => {
            check();
            const r=node.getBoundingClientRect();
            if (!node.isConnected || Math.abs(r.left*dpr+x-pad)>.45 || Math.abs(r.top*dpr+y-pad)>.45 ||
                Math.abs(r.width*dpr-width)>.45 || Math.abs(r.height*dpr-height)>.45)
              throw new Error('Khung Canva đã thay đổi. Đặt lại thu phóng của Canva hoặc chọn Theo màn hình.');
          };
          const img=await captureImage(assertPosition);
          const w=Math.min(stepX,width-x), h=Math.min(stepY,height-y);
          if (img.naturalWidth<pad+w || img.naturalHeight<pad+h ||
              Math.abs(img.naturalWidth-innerWidth*dpr)>2 || Math.abs(img.naturalHeight-innerHeight*dpr)>2)
            throw new Error('Tỷ lệ ảnh Chrome không khớp. Thử Ctrl + 0 hoặc chọn Theo màn hình.');
          // One source pixel per destination pixel. No resampling of screenshots.
          ctx.drawImage(img,pad,pad,w,h,x,y,w,h);
          img.removeAttribute('src');
        }
      }
      return ctx.canvas;
    } finally {
      for (const restore of undo.reverse()) restore();
    }
  }

  async function shot(host, manual, type, quality, check, mode, customWidth) {
    const box = manual || frame();
    if (!box) throw new Error('Không xác định được khung trang.');
    const files=globalThis.CanvaFiles;
    const target=files.target(box,mode,customWidth);
    const restore = hideToolbar();
    host.hidden = true;
    let canvas;
    try {
      canvas=target ? await renderSlide(box,target,check) : await screenCapture(box,check);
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
  return {position,frame,go,settle,shot,beginSession,endSession,printPdfSlide,cdpShotSlide,sleep,viewport};
})();

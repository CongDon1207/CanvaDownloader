(() => {
  if (globalThis.canvaPanel?.isConnected) return;
  const F = globalThis.CanvaFiles, V = globalThis.CanvaView;
  const host = document.createElement('div');
  globalThis.canvaPanel = host;
  const root = host.attachShadow({mode:'closed'});
  root.innerHTML = `
  <style>
  :host{all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;
    display:block!important;pointer-events:none!important;color-scheme:light!important}
  :host([hidden]){display:none!important}
  *{box-sizing:border-box} [hidden]{display:none!important}
  section,aside,#select{font:14px/1.45 "Segoe UI",Arial,sans-serif;color:#162d37;pointer-events:auto}
  section,aside{position:absolute;background:#fff;border:1px solid #dee7e8;
    border-radius:20px;box-shadow:0 16px 55px #06193244,0 2px 6px #0619321a}
  section{right:16px;top:16px;width:min(356px,calc(100vw - 32px));padding:18px;
    max-height:calc(100vh - 32px);overflow:auto;overscroll-behavior:contain}
  .line,.group,aside{display:flex;align-items:center;gap:8px}
  .line{justify-content:space-between}h1{font-size:17px;margin:0;letter-spacing:-.4px}
  .mark{color:white;background:#006957;border-radius:11px;padding:7px;display:grid}
  button,select,input{font:inherit;color:inherit;border-radius:10px;border:1px solid #d6e1e2;
    background:white;padding:8px 10px;min-width:0;outline-offset:2px}
  button,select{cursor:pointer}button{font-weight:600;white-space:nowrap}
  button:hover{background:#eff6f5}button:disabled,select:disabled{opacity:.5;cursor:default}
  .plain{border:none;background:none;padding:5px;color:#006957;font-size:13px}
  #close,#cancelDraw{font:22px/1 Arial;color:#536971;width:30px;height:30px;padding:0}
  .meta{background:#eff7f5;padding:12px;border-radius:12px;margin-top:15px}
  #title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
  #info{font-size:13px;color:#006957;margin-top:3px}
  h2{font-size:13px;margin:15px 0 7px}small,#hint{color:#526b75;font-size:12px}
  .tabs{display:flex;border-radius:11px;background:#eef2f4;padding:4px;gap:3px}
  .tabs button{background:none;flex:1;border:1px solid transparent;padding:6px 3px;font-size:13px;border-radius:8px}
  .tabs button[aria-pressed=true]{color:#006957;background:#fff;border-color:#d7e3e1;box-shadow:0 1px 3px #14333312}
  #hint{margin:5px 0 0}#pages{margin-top:7px;width:100%}
  #cropLine{margin:10px 0 7px;font-size:13px}
  #thumb{display:block;max-height:145px;max-width:100%;margin:5px auto;border-radius:5px;object-fit:contain}
  #dims{display:block;text-align:center}
  details{font-size:13px;padding:6px 0 10px}summary{cursor:pointer;color:#486169}
  details .line{margin-top:7px}select{padding:5px;max-width:62%}
  .primary{background:#006957;border-color:#006957;color:#fff;flex:1;padding:10px}
  .primary:hover{background:#005647}#preview{padding:10px}
  #status{font-size:13px;margin:10px 0 0;color:#006957;overflow-wrap:anywhere}
  #status:empty{display:none}#status.error{color:#ad362c}#note{display:block;margin-top:10px}
  aside,#drawHelp{top:14px;left:50%;transform:translateX(-50%);width:max-content;max-width:95vw;padding:10px 14px;flex-wrap:wrap}
  aside.emulated{left:14px;transform:none}
  aside>div{flex:1;min-width:160px}aside button{padding:6px 10px;font-size:13px}
  #progressText{font-size:13px;font-weight:600}progress{display:block;width:100%;accent-color:#007966;height:7px;margin-top:4px}
  #select{position:absolute;inset:0;cursor:crosshair;background:#06193244;touch-action:none}
  #drawHelp{position:absolute;background:white;border-radius:12px;cursor:auto}
  #rect{position:absolute;border:2px solid #31edc0;box-shadow:0 0 0 9999px #04272c66;pointer-events:none}
  </style>
  <section lang="vi" aria-label="Canva Downloader">
    <div class="line">
      <div class="group"><span class="mark"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg></span><h1>Canva Downloader</h1></div>
      <button id="close" class="plain" aria-label="Đóng">×</button>
    </div>
    <div class="meta"><b id="title"></b><div id="info"></div></div>
    <h2>Định dạng</h2>
    <div class="tabs" id="format"><button data-v="pdf">PDF</button><button data-v="png">PNG</button><button data-v="jpg">JPG</button></div>
    <p id="hint"></p>
    <h2>Phạm vi</h2>
    <div class="tabs" id="scope"><button data-v="all">Tất cả</button><button data-v="current">Trang này</button><button data-v="range">Tùy chọn</button></div>
    <input id="pages" aria-label="Phạm vi trang" placeholder="Ví dụ 1-5, 8, 10-12" hidden>
    <div class="line" id="cropLine"><span id="region"></span><button id="crop" class="plain">Chọn vùng</button></div>
    <div id="sample" hidden><img id="thumb" alt="Ảnh xem trước"><small id="dims"></small></div>
    <details><summary>Tùy chỉnh</summary>
      <label class="line" id="pdfModeLine">Chế độ PDF<select id="pdfMode"><option value="vector">Vector (chữ nét gốc)</option><option value="raster">Ảnh chất lượng cao</option></select></label>
      <label class="line" id="sizeLine">Kích thước<select id="sizeMode"><option value="auto">Siêu nét 4K (2x)</option><option value="hd">Chuẩn Full HD (1x)</option><option value="custom">Nhập chiều rộng gốc</option><option value="screen">Theo màn hình (nhanh)</option></select></label>
      <label class="line" id="widthLine" hidden>Chiều rộng (px)<input type="number" min="64" max="8192" value="3840" id="sourceWidth"></label>
      <label class="line" id="jpegLine" hidden>Chất lượng JPG<select id="quality"><option value="1">Tối đa</option><option value="0.8">Dung lượng nhỏ</option></select></label>
      <label class="line">Chờ mỗi trang<select id="delay"><option value="1100">1,1 giây</option><option value="2200">2,2 giây</option><option value="4000">4 giây</option></select></label>
    </details>
    <div class="group"><button id="preview">Xem trước</button><button id="save" class="primary">Tải xuống</button></div>
    <div id="status" role="status"></div>
    <button class="plain" id="partial" hidden></button>
    <button class="plain" id="again" hidden>Tải lại tệp vừa tạo</button>
    <small id="note">Giữ tab này mở trong lúc xuất. Chế độ nét gốc sẽ hiện thanh thông báo nhỏ của Chrome và tự tắt khi xong.</small>
  </section>
  <aside hidden lang="vi">
    <div><div id="progressText" role="status"></div><progress value="0" max="1"></progress></div>
    <button id="pause">Tạm dừng</button><button id="stop">Hủy</button>
  </aside>
  <div id="select" hidden><div class="group" id="drawHelp">Kéo để chọn khung trang<button id="cancelDraw" aria-label="Hủy" class="plain">×</button></div><div id="rect" hidden></div></div>`;
  document.documentElement.append(host);
  const $ = selector => root.querySelector(selector);
  const id = name => $('#'+name);
  const panel = $('section'), bar = $('aside'), progress = $('progress');
  const overlay = id('select'), rect = id('rect');
  let manual = null, format = 'pdf', scope = V.position().known ? 'all' : 'current';
  let running = false, paused = false, cancelled = false, interrupted = false;
  let previewURL, outputURL, outputName, start, latest;
  const revoke = url => { if (url) URL.revokeObjectURL(url); };
  function message(text='',error=false) {
    id('status').textContent = text;
    id('status').className = error ? 'error' : '';
  }
  function update() {
    const {page,total,known} = V.position();
    if (!known) scope = 'current';
    if (manual && manual.viewport !== V.viewport()) manual = null;
    const title = document.title || 'Canva';
    id('title').textContent = id('title').title = title;
    id('info').textContent = known ? 'Trang '+page+' / '+total : 'Chưa thấy bộ đếm · Chỉ lưu trang này';
    for (const btn of root.querySelectorAll('.tabs button')) {
      btn.disabled = !known && btn.parentElement.id==='scope' && btn.dataset.v!=='current';
      btn.setAttribute('aria-pressed',String([format,scope].includes(btn.dataset.v)));
    }
    const box=manual || V.frame();
    const mode=id('sizeMode').value;
    const isVectorPdf=format==='pdf' && id('pdfMode').value==='vector' && !manual && !!V.frame();
    id('pdfModeLine').hidden=format!=='pdf' || !!manual;
    id('sizeLine').hidden=isVectorPdf;
    id('sizeMode').disabled=!!manual;
    id('widthLine').hidden=isVectorPdf || !!manual || mode!=='custom';
    id('jpegLine').hidden=format!=='jpg';
    if (isVectorPdf) {
      id('hint').textContent = 'PDF Vector · Chữ nét gốc, có thể bôi đen & tìm kiếm.';
    } else {
      let dims='Theo màn hình';
      if (box) {
        try {
          const goal=F.target(box,mode,id('sourceWidth').value);
          if (goal) dims=goal.width+' × '+goal.height+' px';
        } catch { dims='Kiểm tra chiều rộng'; }
      }
      id('hint').textContent = dims+' · '+(format==='pdf' ? 'PDF ảnh, nén không mất dữ liệu.' :
        format==='png'?'PNG không mất dữ liệu.':'JPG có nén.');
    }
    id('pages').hidden = scope !== 'range';
    id('region').textContent = manual ? 'Khung tự chọn' : V.frame() ? 'Tự cắt theo trang' : 'Cần chọn vùng chụp';
    id('crop').textContent = manual ? 'Dùng tự động' : 'Chọn vùng';
    id('save').textContent = scope==='range' ? 'Tải xuống' : 'Tải '+(scope==='all'?total:1)+' trang';
  }
  for (const btn of root.querySelectorAll('.tabs button')) btn.onclick = () => {
    if (btn.parentElement.id==='format') format = btn.dataset.v;
    else scope = btn.dataset.v;
    message();
    update();
    if (scope==='range') id('pages').focus();
  };
  function clearSample() {
    id('sample').hidden=true;
    revoke(previewURL);
    previewURL=null;
  }
  for (const name of ['pdfMode','sizeMode','sourceWidth','quality']) {
    id(name).oninput=()=>{ clearSample(); update(); };
  }
  function showPanel() {
    overlay.hidden = bar.hidden = true;
    panel.hidden = false;
    start=null;
    update();
  }
  id('crop').onclick = () => {
    clearSample();
    message();
    if (manual) { manual=null; update(); return; }
    panel.hidden = true;
    overlay.hidden = false;
    rect.hidden = true;
    id('drawHelp').hidden = false;
  };
  id('cancelDraw').onclick = showPanel;
  overlay.onpointerdown = e => {
    if (e.target !== overlay || e.button !== 0) return;
    overlay.setPointerCapture(e.pointerId);
    start = {x:e.clientX,y:e.clientY};
    id('drawHelp').hidden = true;
    rect.hidden = false;
    overlay.onpointermove(e);
  };
  overlay.onpointermove = e => {
    if (!start) return;
    const x = Math.min(innerWidth,Math.max(0,e.clientX)), y = Math.min(innerHeight,Math.max(0,e.clientY));
    latest = {x:Math.min(x,start.x),y:Math.min(y,start.y),width:Math.abs(x-start.x),height:Math.abs(y-start.y)};
    Object.assign(rect.style,{left:latest.x+'px',top:latest.y+'px',width:latest.width+'px',height:latest.height+'px'});
  };
  overlay.onpointerup = e => {
    if (!start) return;
    overlay.onpointermove(e);
    if (latest.width>=48 && latest.height>=48) manual = {...latest,viewport:V.viewport()};
    else message('Vùng quá nhỏ. Hãy kéo chọn lại.',true);
    showPanel();
  };
  overlay.onpointercancel = showPanel;
  function close() {
    clearInterval(timer);
    document.removeEventListener('visibilitychange',onVisibility);
    window.removeEventListener('keydown',escape,true);
    clearSample();
    const old = outputURL;
    if (old) setTimeout(()=>revoke(old),60000);
    host.remove();
    delete globalThis.canvaPanel;
  }
  function escape(e) {
    if (e.key !== 'Escape') return;
    e.stopImmediatePropagation();
    if (running) cancelled = true;
    else if (!overlay.hidden) showPanel();
    else close();
  }
  function onVisibility() { if (running && document.hidden) interrupted = true; }
  window.addEventListener('keydown',escape,true);
  document.addEventListener('visibilitychange',onVisibility);
  root.addEventListener('keydown', e => e.stopPropagation());
  id('close').onclick = close;
  id('stop').onclick = () => {cancelled=true; id('progressText').textContent='Đang hủy…';};
  id('pause').onclick = () => {
    paused=!paused;
    id('pause').textContent=paused?'Tiếp tục':'Tạm dừng';
    id('progressText').textContent=paused?'Đã tạm dừng':'Đang tiếp tục…';
  };
  function download() {
    const a = document.createElement('a');
    a.download = outputName;
    a.href = outputURL;
    a.click();
  }
  id('again').onclick = download;
  async function buildFile(captures, kind, title, known, checkpoint, vectorPdf = false) {
    const single = captures.length===1, pdf=kind==='pdf';
    const blob=pdf?(vectorPdf?await F.mergePdf(captures.map(c=>c.bytes),title,checkpoint):F.pdf(captures)):
      single?captures[0].blob:await F.zip(captures,kind,checkpoint);
    await checkpoint();
    const name=title+(single&&known?' - '+captures[0].number:'')+'.'+(pdf?'pdf':single?kind:'zip');
    revoke(outputURL);
    outputURL=URL.createObjectURL(blob);
    outputName=name;
    download();
    id('again').hidden=false;
    message('Đã tạo '+captures.length+' trang · '+(blob.size/1048576).toFixed(2)+' MB. Kiểm tra mục Tải xuống của Chrome.');
  }
  function clearPartial() {
    id('partial').hidden=true;
    id('partial').onclick=null;
  }
  function offerPartial(captures, kind, title, known, vectorPdf = false) {
    const button=id('partial');
    button.hidden=false;
    button.textContent='Lưu '+captures.length+' trang đã chụp';
    button.onclick=async () => {
      running=true;
      cancelled=false;
      panel.hidden=true;
      bar.hidden=false;
      id('pause').disabled=true;
      id('progressText').textContent=vectorPdf?'Đang gộp PDF Vector…':'Đang tạo tệp…';
      try {
        await buildFile(captures,kind,title+' - phần đã chụp',known,() => {
          if (cancelled) throw new Error('Đã hủy.');
        },vectorPdf);
        clearPartial();
      } catch(e) { message(e.message,true); }
      finally { running=false; showPanel(); }
    };
  }
  async function run(preview) {
    if (running) return;
    update();
    const initial=V.position(), path=location.pathname;
    let size=V.viewport();
    const title=F.filename(document.title);
    const captures=[];
    const initialBox=manual || V.frame();
    const mode=id('sizeMode').value, sourceWidth=id('sourceWidth').value;
    const isVectorPdf=format==='pdf' && id('pdfMode').value==='vector' && !manual && !!initialBox?.node;
    const useCdpRaster=!isVectorPdf && mode!=='screen' && !manual && !!initialBox?.node;
    const useDebugger=isVectorPdf || useCdpRaster;
    let debuggerActive=false;
    const check = () => {
      if (cancelled) throw new Error('Đã hủy.');
      if (interrupted || document.hidden || location.pathname!==path)
        throw new Error('Tab đã thay đổi. Hãy giữ nguyên tab Canva khi chụp.');
      if (size!==V.viewport()) throw new Error('Kích thước cửa sổ đã đổi. Kiểm tra khung rồi thử lại.');
    };
    const checkSession = () => {
      if (cancelled) throw new Error('Đã hủy.');
      if (interrupted || document.hidden || location.pathname!==path)
        throw new Error('Tab đã thay đổi. Hãy giữ nguyên tab Canva khi chụp.');
    };
    async function checkpoint() {
      check();
      while (paused) { await V.sleep(120); check(); }
    }
    try {
      const pages=preview || scope==='current' ? [initial.page] :
        F.range(scope==='all'?'1-'+initial.total:id('pages').value,initial.total);
      if (!manual && !initialBox) throw new Error('Bấm Chọn vùng rồi kéo chuột quanh trang cần lưu.');
      if (visualViewport?.scale !== 1) throw new Error('Hãy đặt lại thu phóng bằng Ctrl + 0.');
      const type = format==='jpg' ? 'image/jpeg' : format==='pdf' && !preview ? 'application/pdf' : 'image/png';
      const targetSpec = isVectorPdf ? F.vectorTarget(initialBox) : F.target(initialBox,mode,sourceWidth);
      if (!preview) clearPartial();
      running=true;
      paused=cancelled=interrupted=false;
      panel.hidden=true;
      bar.hidden=false;
      progress.max=pages.length;
      progress.value=0;
      id('pause').textContent='Tạm dừng';
      id('pause').disabled=preview;
      id('again').hidden=true;
      message();
      clearSample();
      if (useDebugger) {
        bar.classList.add('emulated');
        id('progressText').textContent='Đang bật chế độ nét gốc…';
        await V.beginSession(
          {width: targetSpec.emW, height: targetSpec.emH, deviceScaleFactor: targetSpec.dpr},
          checkSession
        );
        debuggerActive=true;
        size=V.viewport();
      }
      const delay=Number(id('delay').value);
      let bytes=0;
      for (const page of pages) {
        await checkpoint();
        const moving = n => {id('progressText').textContent='Chuyển đến trang '+n+'…';};
        moving(page);
        await V.go(page,check,moving);
        const verify = () => {
          check();
          const pos=V.position();
          if (initial.known && (pos.page!==page || pos.total!==initial.total || !pos.known))
            throw new Error('Số trang thay đổi khi đang chụp trang '+page+'.');
        };
        id('progressText').textContent=preview?'Đang xem trước…':'Trang '+page+' · '+(captures.length+1)+'/'+pages.length;
        await V.settle(manual,verify,delay);
        await checkpoint();
        verify();
        let item;
        if (isVectorPdf) {
          item=await V.printPdfSlide(host,verify,preview);
        } else if (useCdpRaster) {
          item=await V.cdpShotSlide(host,type,Number(id('quality').value),targetSpec,verify);
        } else {
          item=await V.shot(host,manual,type,Number(id('quality').value),verify,mode,sourceWidth);
        }
        verify();
        if (preview) {
          if (isVectorPdf) {
            if (item.thumbBlob) {
              previewURL=URL.createObjectURL(item.thumbBlob);
              id('thumb').src=previewURL;
              id('thumb').hidden=false;
            } else {
              id('thumb').hidden=true;
            }
            id('dims').textContent='Trang '+page+' · PDF Vector ('+item.width+' × '+item.height+' gốc · '+
              Math.max(1,Math.round(item.bytes.byteLength/1024))+' KB)';
          } else {
            previewURL=URL.createObjectURL(item.blob);
            id('thumb').src=previewURL;
            id('thumb').hidden=false;
            id('dims').textContent='Trang '+page+' · '+item.width+' × '+item.height+' px';
          }
          id('sample').hidden=false;
          return;
        }
        captures.push({...item,number:page});
        progress.value=captures.length;
        bytes+=item.bytes?item.bytes.byteLength:item.blob.size;
        if (bytes > 1024*1024*1024) throw new Error('Tổng dữ liệu vượt 1 GB. Hãy tải từng nhóm trang.');
      }
      await checkpoint();
      if (debuggerActive) {
        debuggerActive=false;
        await V.endSession();
        bar.classList.remove('emulated');
      }
      id('progressText').textContent=isVectorPdf?'Đang gộp PDF Vector…':'Đang tạo tệp…';
      await buildFile(captures,format,title,initial.known,checkpoint,isVectorPdf);
    } catch(e) {
      let reason=cancelled?'Đã hủy, chưa lưu tệp.':(e.message || 'Không chụp được trang.');
      if (!cancelled && captures.length) {
        reason+=' Trang cuối đã chụp là '+captures.at(-1).number+'.';
        offerPartial(captures,format,title,initial.known,isVectorPdf);
      }
      message(reason,!cancelled);
    } finally {
      if (debuggerActive) {
        debuggerActive=false;
        await V.endSession();
      }
      bar.classList.remove('emulated');
      running=false;
      cancelled=false;
      showPanel();
      if (id('status').textContent || preview) panel.scrollTop = panel.scrollHeight;
    }
  }
  id('preview').onclick=()=>run(true);
  id('save').onclick=()=>run(false);
  const timer=setInterval(()=>{ if (!panel.hidden) update(); },1000);
  update();
})();

(() => {
  if (globalThis.canvaPanel?.isConnected) return;
  const F = globalThis.CanvaFiles, V = globalThis.CanvaView;
  const host = document.createElement('div');
  globalThis.canvaPanel = host;
  const root = host.attachShadow({mode:'closed'});
  root.innerHTML = `
  <style>
  :host{all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;
    display:block!important;pointer-events:none!important;color-scheme:light dark!important}
  :host([hidden]),[hidden]{display:none!important}
  *{box-sizing:border-box}
  section,aside,#select{
    --paper:#fff;--ink:#20223b;--muted:#59627a;--line:#dce0ec;--soft:#f4f5fa;
    --accent:#5145d6;--brand:#5548dd;--tint:#eeecff;--error:#b42342;
    font:14px/1.45 "Segoe UI",Arial,sans-serif;color:var(--ink);pointer-events:auto}
  @media(prefers-color-scheme:dark){
    section,aside,#select{--paper:#202133;--ink:#f5f5ff;--muted:#b8bed5;--line:#42455f;
      --soft:#292b41;--accent:#b5acff;--tint:#393562;--error:#ff9ea9}}
  section,aside{position:absolute;background:var(--paper);border:1px solid var(--line);
    box-shadow:0 16px 55px #06193244,0 2px 6px #0619321a}
  section{right:16px;top:16px;width:min(380px,calc(100vw - 32px));padding:18px 20px 0;
    max-height:calc(100vh - 32px);overflow:auto;overscroll-behavior:contain;border-radius:18px}
  .line,.group,aside{display:flex;align-items:center;gap:8px}.line{justify-content:space-between}
  h1{font-size:17px;margin:0;letter-spacing:-.4px}h2{font-size:13px;margin:15px 0 7px}
  .mark{color:#fff;background:var(--brand);border-radius:11px;padding:7px;display:grid}
  button,select,input{font:inherit;color:inherit;border-radius:10px;border:1px solid var(--line);
    background:var(--paper);padding:8px 10px;min-width:0;outline-offset:2px}
  button,select,summary{cursor:pointer}button{font-weight:600;white-space:nowrap;transition:background .15s}
  button:hover{background:var(--soft)}button:disabled,select:disabled{opacity:.5;cursor:default}
  :is(button,input,select,summary):focus-visible{outline:2px solid var(--accent)}
  .plain{border:0;background:none;padding:5px;color:var(--accent);font-size:13px}
  #close,#cancelDraw{font:22px/1 Arial;color:var(--muted);width:30px;height:30px;padding:0}
  .meta{display:flex;gap:10px;align-items:center;margin-top:15px}
  #title{flex:1;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #info{color:var(--accent);font-size:13px;white-space:nowrap;font-weight:600}
  small,#hint{color:var(--muted);font-size:12px}#hint{margin:5px 0 0}
  .tabs{display:flex;border-radius:11px;background:var(--soft);padding:4px;gap:3px}
  .tabs button{background:none;flex:1;border:1px solid transparent;padding:6px 3px;font-size:13px;border-radius:8px}
  .tabs button[aria-pressed=true]{color:var(--accent);background:var(--tint);border-color:var(--accent);box-shadow:0 1px 3px #14333312}
  #pages{margin-top:7px;width:100%}label.line{margin-top:9px;font-size:13px}
  select{padding:7px;max-width:68%}#sourceWidth{width:110px}
  #mediaOptions label{display:flex;align-items:center;gap:8px;margin:8px 0;font-size:13px;cursor:pointer}
  #mediaOptions input{width:16px;height:16px;accent-color:var(--accent);margin:0}
  .filename{display:flex;align-items:center;border:1px solid var(--line);border-radius:10px;padding-right:10px}
  .filename input{flex:1;border:0}
  #sample{background:var(--soft);margin-top:14px;border-radius:12px;padding:8px;text-align:center}
  #thumb{display:block;height:116px;max-width:100%;margin:0 auto;border-radius:5px;object-fit:contain}
  #dims{display:block;text-align:center;margin-top:5px}
  @media(max-height:650px){#thumb{height:76px}section{padding-top:12px}h2{margin-top:10px}}
  details{font-size:13px;margin-top:10px;padding:6px 0 10px}details .line{margin-top:7px}
  summary,#region{color:var(--muted)}#preview{padding:4px 6px}#cropLine{margin:10px 0 0;font-size:13px}
  footer{position:sticky;bottom:0;background:var(--paper);padding:12px 0 16px;border-top:1px solid var(--line)}
  .primary{background:var(--brand);color:white;border:0;font-size:15px;min-height:44px;width:100%;padding:10px}
  .primary:hover{background:#4236bc}
  #status{font-size:13px;margin:10px 0 0;color:var(--accent);overflow-wrap:anywhere}
  #status:empty{display:none}#status.error{color:var(--error)}#note{display:block;margin:6px 0 0;text-align:center}
  #partial,#again{width:100%;min-height:44px;margin-top:10px;font-size:14px;white-space:normal;background:var(--tint);border:1px solid var(--accent)}
  #partial{border-width:2px;color:var(--accent)}#partial:hover,#again:hover{background:var(--soft)}
  aside,#drawHelp{top:14px;left:50%;transform:translateX(-50%);width:max-content;max-width:95vw;flex-wrap:wrap}
  aside{padding:15px;border-radius:14px}aside.emulated{left:14px;transform:none}
  aside>div{flex:1;min-width:min(250px,70vw)}aside button{padding:6px 10px;font-size:13px}
  #progressText{font-size:14px;font-weight:600}progress{display:block;width:100%;accent-color:var(--brand);height:7px;margin-top:8px}
  #select{position:absolute;inset:0;cursor:crosshair;background:#18152d44;touch-action:none}
  #drawHelp{position:absolute;background:var(--paper);padding:10px 14px;border-radius:12px;cursor:auto}
  #rect{position:absolute;border:2px solid var(--accent);box-shadow:0 0 0 9999px #18152d66;pointer-events:none}
  </style>
  <section lang="vi" aria-label="Canva Downloader">
    <div class="line">
      <div class="group"><span class="mark"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg></span><h1>Canva Downloader</h1></div>
      <button id="close" class="plain" aria-label="Đóng">×</button>
    </div>
    <div class="meta"><b id="title"></b><div id="info"></div></div>
    <div id="sample" hidden><img id="thumb" alt="Ảnh xem trước"><small id="dims"></small></div>
    <h2>Định dạng</h2>
    <div class="tabs" id="format"><button data-v="pdf">PDF</button><button data-v="pptx">PPTX</button><button data-v="png">PNG</button><button data-v="jpg">JPG</button></div>
    <p id="hint"></p>
    <div id="powerpoint" hidden>
      <label class="line">Nội dung<select id="pptMode">
        <option value="image">Ảnh nguyên bản</option>
        <option value="editable">Chỉ tách chữ</option>
        <option value="objects">Tách chữ và đối tượng (Beta)</option>
      </select></label>
      <label class="line">Ảnh nền<select id="pptImage">
        <option value="png">PNG · Giữ chi tiết</option>
        <option value="jpg">JPG · Có nén</option>
      </select></label>
      <label class="line">Chuyển trang<select id="pptTransition">
        <option value="none">Không</option>
        <option value="fade">Mờ dần</option>
        <option value="push">Đẩy ngang</option>
      </select></label>
      <details id="mediaOptions">
        <summary>Ảnh động và video</summary>
        <label><input type="checkbox" id="animation" checked>Giữ GIF, chuyển WebP động và APNG sang GIF</label>
        <label><input type="checkbox" id="localVideo" checked>Nhúng MP4 và WebM, kể cả từ Google Drive</label>
        <label><input type="checkbox" id="youtube" checked>Nhúng YouTube (cần Internet)</label>
        <small>Video có thể gồm cả âm thanh và đoạn đã cắt trên Canva. Bỏ chọn để lưu hình tĩnh và giảm dung lượng.</small>
      </details>
    </div>
    <label class="line" id="pdfModeLine">Chế độ PDF<select id="pdfMode"><option value="vector">Vector (chữ nét gốc)</option><option value="raster">Ảnh chất lượng cao</option></select></label>
    <label class="line" id="sizeLine">Kích thước<select id="sizeMode"><option value="auto">Siêu nét 4K (2x)</option><option value="hd">Chuẩn Full HD (1x)</option><option value="custom">Nhập chiều rộng gốc</option><option value="screen">Theo màn hình (nhanh)</option></select></label>
    <label class="line" id="widthLine" hidden>Chiều rộng (px)<input type="number" min="64" max="8192" value="3840" id="sourceWidth"></label>
    <label class="line" id="jpegLine" hidden>Chất lượng JPG<select id="quality"><option value="1">Tối đa</option><option value="0.8">Dung lượng nhỏ</option></select></label>
    <h2>Phạm vi</h2>
    <div class="tabs" id="scope"><button data-v="all">Tất cả</button><button data-v="current">Trang này</button><button data-v="range">Tùy chọn</button></div>
    <input id="pages" aria-label="Phạm vi trang" placeholder="Ví dụ 1-5, 8, 10-12" hidden>
    <h2><label for="filename">Tên tệp</label></h2>
    <div class="filename"><input id="filename" maxlength="110" spellcheck="false"><small id="extension"></small></div>
    <details><summary>Tùy chỉnh nâng cao</summary>
      <button id="preview" class="plain">Xem trước chất lượng xuất</button>
      <div class="line" id="cropLine"><span id="region"></span><button id="crop" class="plain">Chọn vùng</button></div>
      <label class="line">Chờ mỗi trang<select id="delay"><option value="1100">1,1 giây</option><option value="2200">2,2 giây</option><option value="4000">4 giây</option></select></label>
    </details>
    <footer>
    <button id="save" class="primary">Tải xuống</button>
    <div id="status" role="status"></div>
    <button id="partial" hidden></button>
    <button class="plain" id="again" hidden>Tải lại tệp vừa tạo</button>
    <small id="note">Giữ tab Canva mở khi tải.</small>
    </footer>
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
  let thumbnailTask, thumbnailKey, previewPage, modified=false, exactPreview=false;
  const settings = ['pdfMode','sizeMode','sourceWidth','quality','delay','pptMode','pptImage','pptTransition',
    'animation','localVideo','youtube'];
  const preferences = 'canvaDownloaderPreferences';
  const filename = id('filename');
  filename.value = F.filename(document.title);
  function remember() {
    const saved = {format};
    for (const name of settings) saved[name] = id(name).type==='checkbox'?id(name).checked:id(name).value;
    chrome.storage.local.set({[preferences]:saved}).catch(()=>{});
  }
  chrome.storage.local.get(preferences).then(data=>{
    const saved = data[preferences];
    if (!saved || running || !host.isConnected || modified) return;
    if (['pdf','pptx','png','jpg'].includes(saved.format)) format=saved.format;
    for (const name of settings) {
      const control=id(name);
      if (control.type==='checkbox') {
        if (typeof saved[name]==='boolean') control.checked=saved[name];
        continue;
      }
      if (name==='sourceWidth' ? Number.isInteger(Number(saved[name])) &&
          Number(saved[name])>=64 && Number(saved[name])<=8192 :
          Array.from(control.options).some(option=>option.value===saved[name])) {
        control.value=saved[name];
      }
    }
    update();
  }).catch(()=>{});
  const revoke = url => { if (url) URL.revokeObjectURL(url); };
  function message(text='',error=false) {
    id('status').textContent = text;
    id('status').className = error ? 'error' : '';
  }
  function outputExtension(kind,count) {
    return count>1 && (kind==='png' || kind==='jpg') ? 'zip' : kind;
  }
  function imageFormat() {
    return format==='pptx' ? id('pptImage').value : format;
  }
  function update() {
    const {page,total,known} = V.position();
    if (!known) scope = 'current';
    if (manual && manual.viewport !== V.viewport()) manual = null;
    const title = document.title || 'Canva';
    id('title').textContent = id('title').title = title;
    id('info').textContent = known ? 'Trang '+page+' / '+total : 'Chỉ lưu trang này';
    for (const btn of root.querySelectorAll('.tabs button')) {
      btn.disabled = !known && btn.parentElement.id==='scope' && btn.dataset.v!=='current';
      btn.setAttribute('aria-pressed',String([format,scope].includes(btn.dataset.v)));
    }
    const box=manual || V.frame();
    const mode=id('sizeMode').value;
    const isVectorPdf=format==='pdf' && id('pdfMode').value==='vector' && !manual && !!box?.node;
    id('pdfModeLine').hidden=format!=='pdf' || !!manual;
    id('powerpoint').hidden=format!=='pptx';
    id('pptMode').disabled=!!manual;
    id('mediaOptions').hidden=!!manual;
    const objects=format==='pptx' && id('pptMode').value==='objects' && !manual;
    id('sizeLine').hidden=isVectorPdf;
    id('sizeMode').disabled=!!manual;
    id('widthLine').hidden=isVectorPdf || !!manual || mode!=='custom';
    id('jpegLine').hidden=imageFormat()!=='jpg';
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
      const hints = {
        pdf:'PDF ảnh, nén không mất dữ liệu.',
        png:'PNG không mất dữ liệu.',
        jpg:'JPG có nén.',
        pptx:manual ? 'Vùng tự chọn sẽ được lưu thành ảnh trong PowerPoint.' :
          objects ? 'Tách chữ, ảnh và biểu tượng. Mỗi ảnh cần thêm một lượt chụp.' :
          id('pptMode').value==='editable' ? 'Tách theo dòng. Phông chữ có thể thay đổi trong PowerPoint.' :
          'Ảnh nền nguyên trang. Có thể giữ riêng ảnh động và video.'
      };
      id('hint').textContent = dims+' · '+hints[format];
    }
    id('pages').hidden = scope !== 'range';
    id('region').textContent = manual ? 'Khung tự chọn' : box ? 'Tự cắt theo trang' : 'Cần chọn vùng chụp';
    id('crop').textContent = manual ? 'Dùng tự động' : 'Chọn vùng';
    let count=scope==='all'?total:1;
    if (scope==='range') {
      try { count=F.range(id('pages').value,total).length; }
      catch { count=0; }
    }
    const extension=outputExtension(format,count);
    id('extension').textContent='.'+extension;
    id('save').textContent=count?'Tải '+count+' trang · '+extension.toUpperCase():'Kiểm tra phạm vi trang';
    const needsSize=objects && mode==='screen';
    id('save').disabled=!count || needsSize;
    id('note').textContent=needsSize?'Chọn Full HD, 4K hoặc chiều rộng tùy chỉnh để tách đối tượng.':
      !count?'Nhập số trang từ 1 đến '+total+', ví dụ 1-3, 5.':
      !known?'Chưa nhận diện số trang. Hãy đợi Canva tải xong.':
      !box?'Chọn vùng chụp để tiếp tục.':'Giữ tab Canva mở khi tải.';
    if (!box && !id('region').dataset.missing) $('details').open=true;
    id('region').dataset.missing=box?'':'yes';
    if (previewPage!==page && previewURL) clearSample();
    if (!running && !panel.hidden && box && !thumbnailTask && !document.hidden) {
      const key=sampleKey(page,box);
      if (key!==thumbnailKey) {
        clearSample();
        thumbnailKey=key;
        thumbnailTask=thumbnail(page,box).finally(()=>{thumbnailTask=null;});
      }
    }
  }
  function sampleKey(page,box) {
    return [location.pathname,page,V.viewport(),box.x,box.y,box.width,box.height].join('/');
  }
  async function thumbnail(page,box) {
    const check=()=>{
      if (!host.isConnected || document.hidden || V.position().page!==page || panel.hidden)
        throw new Error();
    };
    try {
      const item=await V.shot(host,box,'image/png',1,check);
      check();
      previewURL=URL.createObjectURL(item.blob);
      id('thumb').src=previewURL;
      id('thumb').hidden=false;
      id('dims').textContent='Xem trước · Trang '+page;
      id('sample').hidden=false;
      previewPage=page;
    } catch {
      if (host.isConnected && !panel.hidden) {
        id('thumb').hidden=true;
        id('dims').textContent='Có thể xem trước trong Tùy chỉnh nâng cao.';
        id('sample').hidden=false;
      }
    }
  }
  id('pages').oninput=()=>{message(); update();};
  filename.onkeydown=e=>{if(e.key==='Enter') id('save').click();};
  for (const btn of root.querySelectorAll('.tabs button')) btn.onclick = () => {
    if (btn.parentElement.id==='format') {
      if (exactPreview) clearSample();
      format = btn.dataset.v;
      modified=true;
      remember();
    }
    else scope = btn.dataset.v;
    message();
    update();
    if (scope==='range') id('pages').focus();
  };
  function clearSample() {
    id('sample').hidden=true;
    revoke(previewURL);
    previewURL=null;
    previewPage=null;
    exactPreview=false;
    thumbnailKey=null;
  }
  for (const name of settings) {
    id(name).oninput=()=>{
      if (exactPreview) clearSample();
      modified=true;
      remember();
      update();
    };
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
  async function buildFile(captures, options, title, checkpoint) {
    const {kind,vectorPdf,transition,editable}=options;
    const extension=outputExtension(kind,captures.length);
    let blob;
    if (kind==='pptx') {
      blob=await globalThis.CanvaPptx.build(captures,transition,checkpoint);
    } else if (kind==='pdf') {
      blob=vectorPdf ? await F.mergePdf(captures.map(c=>c.bytes),title,checkpoint) : F.pdf(captures);
    } else {
      blob=captures.length===1 ? captures[0].blob : await F.zip(captures,kind,checkpoint);
    }
    await checkpoint();
    const name=title+'.'+extension;
    revoke(outputURL);
    outputURL=URL.createObjectURL(blob);
    outputName=name;
    download();
    id('again').hidden=false;
    const textCount=editable ? captures.reduce((sum,page)=>sum+page.lines.length,0) : 0;
    let note=editable ? ' · '+textCount+' hộp chữ sửa được' : '';
    if (options.objects) {
      const count=captures.reduce((sum,page)=>sum+page.objects.filter(o=>!o.driveId && o.blob.type!=='image/gif').length,0);
      note+=' · '+count+' ảnh rời';
    }
    const gif=captures.reduce((sum,page)=>sum+(page.objects?.filter(o=>o.blob.type==='image/gif').length || 0),0);
    const videos=captures.flatMap(page=>page.videos || []);
    const local=videos.filter(v=>v.file).length;
    const skipped=captures.filter(page=>page.skipped);
    const linked=captures.filter(page=>page.objects?.some(o=>o.driveId));
    if (gif) note+=' · '+gif+' GIF';
    if (local) note+=' · '+local+' video nhúng';
    if (videos.length>local) note+=' · '+(videos.length-local)+' video YouTube (cần Internet)';
    if (linked.length) note+=' · Chỉ lưu được liên kết Google Drive ở trang '+linked.map(p=>p.number).join(', ');
    if (skipped.length) note+=' · Có nội dung chỉ lưu được ảnh tĩnh ở trang '+skipped.map(p=>p.number).join(', ');
    message('Đã tạo '+name+' · '+captures.length+' trang · '+(blob.size/1048576).toFixed(2)+' MB'+note);
  }
  function clearPartial() {
    id('partial').hidden=true;
    id('partial').onclick=null;
  }
  function offerPartial(captures, options, title) {
    const button=id('partial');
    button.hidden=false;
    button.textContent='Tải '+captures.length+' trang đã chụp · '+outputExtension(options.kind,captures.length).toUpperCase();
    button.onclick=async () => {
      while (thumbnailTask) await thumbnailTask;
      if (running || !host.isConnected || button.hidden) return;
      running=true;
      cancelled=false;
      panel.hidden=true;
      bar.hidden=false;
      id('pause').disabled=true;
      id('progressText').textContent=options.vectorPdf?'Đang gộp PDF Vector…':'Đang tạo tệp…';
      try {
        await buildFile(captures,options,title+' - phần đã chụp',() => {
          if (cancelled) throw new Error('Đã hủy.');
        });
        clearPartial();
      } catch(e) { message(e.message,true); }
      finally { running=false; showPanel(); }
    };
  }
  async function run(preview) {
    if (running) return;
    while (thumbnailTask) await thumbnailTask;
    if (running || !host.isConnected) return;
    running=true;
    update();
    const initial=V.position(), path=location.pathname;
    let size=V.viewport();
    const title=F.filename(filename.value.trim().replace(/\.(pdf|pptx|png|jpg|zip)$/i,'') || document.title);
    const captures=[];
    const initialBox=manual || V.frame();
    const mode=id('sizeMode').value, sourceWidth=id('sourceWidth').value;
    const isVectorPdf=format==='pdf' && id('pdfMode').value==='vector' && !manual && !!initialBox?.node;
    const options={
      kind:format, vectorPdf:isVectorPdf, transition:id('pptTransition').value,
      animation:id('animation').checked,localVideo:id('localVideo').checked,youtube:id('youtube').checked,
      editable:format==='pptx' && id('pptMode').value!=='image' && !manual && !preview,
      objects:format==='pptx' && id('pptMode').value==='objects' && !manual && !preview
    };
    const useCdpRaster=!isVectorPdf && mode!=='screen' && !manual && !!initialBox?.node;
    const useDebugger=isVectorPdf || useCdpRaster;
    let debuggerActive=false;
    const checkSession = () => {
      if (cancelled) throw new Error('Đã hủy.');
      if (interrupted || document.hidden || location.pathname!==path)
        throw new Error('Tab đã thay đổi. Hãy giữ nguyên tab Canva khi chụp.');
    };
    const check = () => {
      checkSession();
      if (size!==V.viewport()) throw new Error('Kích thước cửa sổ đã đổi. Kiểm tra khung rồi thử lại.');
    };
    async function finishCheckpoint() {
      if (cancelled) throw new Error('Đã hủy.');
      while (paused && !cancelled) await V.sleep(120);
      if (cancelled) throw new Error('Đã hủy.');
    }
    async function checkpoint() {
      check();
      while (paused) { await V.sleep(120); check(); }
    }
    try {
      const pages=preview || scope==='current' ? [initial.page] :
        F.range(scope==='all'?'1-'+initial.total:id('pages').value,initial.total);
      if (!manual && !initialBox) throw new Error('Bấm Chọn vùng rồi kéo chuột quanh trang cần lưu.');
      if (visualViewport?.scale !== 1) throw new Error('Hãy đặt lại thu phóng bằng Ctrl + 0.');
      const type = imageFormat()==='jpg' ? 'image/jpeg' : format==='pdf' && !preview ? 'application/pdf' : 'image/png';
      const targetSpec = isVectorPdf ? F.vectorTarget(initialBox) : F.target(initialBox,mode,sourceWidth);
      if (!preview) clearPartial();
      paused=cancelled=interrupted=false;
      panel.hidden=true;
      bar.hidden=false;
      progress.max=pages.length;
      progress.value=0;
      id('pause').textContent='Tạm dừng';
      id('pause').disabled=preview;
      if (!preview) id('again').hidden=true;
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
      let elapsed=0;
      for (const page of pages) {
        await checkpoint();
        const started=performance.now();
        const moving = n => {id('progressText').textContent='Chuyển đến trang '+n+'…';};
        moving(page);
        await V.go(page,check,moving);
        const verify = () => {
          check();
          const pos=V.position();
          if (initial.known && (pos.page!==page || pos.total!==initial.total || !pos.known))
            throw new Error('Số trang thay đổi khi đang chụp trang '+page+'.');
        };
        const done=captures.length;
        const eta=done ? Math.ceil(elapsed*(pages.length-done)/done/1000) : 0;
        id('progressText').textContent=preview?'Đang xem trước…':
          'Trang '+page+' · '+Math.round(done/pages.length*100)+'%'+(eta?' · Còn khoảng '+eta+' giây':'');
        await V.settle(manual,verify,delay,options.objects);
        await checkpoint();
        verify();
        let item;
        if (isVectorPdf) {
          item=await V.printPdfSlide(host,verify,preview);
        } else {
          const quality=Number(id('quality').value);
          const capture=()=>useCdpRaster ? V.cdpShotSlide(host,type,quality,targetSpec,verify) :
            V.shot(host,manual,type,quality,verify);
          const capturePage=()=>{
            if (options.kind!=='pptx' || manual || preview) return capture();
            const box=V.frame();
            if (!box) throw new Error('Chưa nhận diện khung trang PowerPoint.');
            const order=options.objects ? V.layerOrder(box.node) : null;
            const captureLayers=options.objects ?
              ()=>V.captureObjects(host,box,targetSpec,verify,capture,order) : capture;
            const pptx=globalThis.CanvaPptx;
            const content=options.editable ? ()=>pptx.captureEditable(box,captureLayers,order) : capture;
            return pptx.captureMedia(box,order,verify,content,options);
          };
          try {
            item=await capturePage();
          } catch (err) {
            if (!(err instanceof V.LayerChanged)) throw err;
            await checkpoint();
            id('progressText').textContent='Ảnh vừa cập nhật · Chụp lại trang '+page;
            await V.settle(manual,verify,delay,true);
            await checkpoint();
            item=await capturePage();
          }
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
          previewPage=page;
          exactPreview=true;
          thumbnailKey=null;
          id('sample').hidden=false;
          return;
        }
        elapsed+=performance.now()-started;
        captures.push({...item,number:page});
        progress.value=captures.length;
        bytes+=item.bytes?item.bytes.byteLength:item.blob.size;
        for (const object of item.objects || []) bytes+=object.blob.size;
        for (const video of item.videos || []) bytes+=video.blob.size+(video.file?.size || 0);
        if (bytes > 1024*1024*1024) throw new Error('Tổng dữ liệu vượt 1 GB. Hãy tải từng nhóm trang.');
      }
      // Chrome restores the original viewport when the debugger session ends.
      // Captured files are independent of the viewport and active tab.
      await finishCheckpoint();
      if (debuggerActive) {
        await V.endSession();
        debuggerActive=false;
        bar.classList.remove('emulated');
      }
      id('progressText').textContent=isVectorPdf?'Đang gộp PDF Vector…':'Đang tạo tệp…';
      await buildFile(captures,options,title,finishCheckpoint);
    } catch(e) {
      let reason=cancelled?'Đã hủy, chưa lưu tệp.':(e.message || 'Không chụp được trang.');
      if (!cancelled && captures.length) {
        reason+=' Trang cuối đã chụp là '+captures.at(-1).number+'.';
        offerPartial(captures,options,title);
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
      if (preview && !id('sample').hidden) {
        const box=manual || V.frame();
        if (box) thumbnailKey=sampleKey(previewPage,box);
      } else if (id('sample').hidden) thumbnailKey=null;
      showPanel();
      if (preview) panel.scrollTop=0;
      else if (id('status').textContent) panel.scrollTop = panel.scrollHeight;
    }
  }
  id('preview').onclick=()=>run(true);
  id('save').onclick=()=>run(false);
  const timer=setInterval(()=>{ if (!panel.hidden) update(); },1000);
  update();
})();

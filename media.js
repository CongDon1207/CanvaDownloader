// Capture only media already displayed on the slide. The browser enforces CORS.
globalThis.CanvaMedia = (() => {
  const MB=1024*1024;
  // Resolve the visible Drive player, never an arbitrary iframe download URL.
  function driveVideoId(src) {
    let url;
    try {
      url=new URL(src);
      if (url.origin==='https://canva-embed.com' && url.pathname==='/api/iframe')
        url=new URL(url.searchParams.get('url'));
    } catch { return null; }
    if (url.origin!=='https://drive.google.com' || url.username || url.password) return null;
    return /^\/file\/d\/([\w-]{10,128})\/(?:view|preview)\/?$/.exec(url.pathname)?.[1] || null;
  }

  async function driveSource(id,check) {
    const port=chrome.runtime.connect({name:'drive-video:'+id});
    let poll;
    try {
      const blob=await new Promise((resolve,reject)=>{
        const parts=[];
        poll=setInterval(()=>{try { check(); } catch(e) { reject(e); }},200);
        port.onDisconnect.addListener(()=>reject(new Error(chrome.runtime.lastError?.message || 'Không tải được video Drive.')));
        port.onMessage.addListener(message=>{
          if (message.data) parts.push(globalThis.CanvaFiles.base64ToBytes(message.data));
          else {
            const file=new Blob(parts);
            if (file.size && file.size===message.size) resolve(file);
            else reject(new Error('Tệp tải chưa đủ.'));
          }
        });
      });
      const kind=format(new Uint8Array(await blob.slice(0,64).arrayBuffer()),true);
      if (!kind) throw new Error('Video Drive không được hỗ trợ.');
      return {kind,blob:blob.slice(0,blob.size,'video/'+kind)};
    } finally {
      clearInterval(poll);
      port.disconnect();
    }
  }

  async function driveLink(id,rect,order) {
    // A failed player can be black or still spinning. Leave a clickable card.
    const canvas=new OffscreenCanvas(576,1024);
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#123248';
    ctx.fillRect(0,0,576,1024);
    ctx.fillStyle='#58ded2';
    ctx.beginPath();
    ctx.arc(288,445,74,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle='#123248';
    ctx.beginPath();
    ctx.moveTo(270,410);ctx.lineTo(323,445);ctx.lineTo(270,480);
    ctx.fill();
    ctx.fillStyle='white';
    ctx.font='bold 36px Arial';
    ctx.textAlign='center';
    ctx.fillText('Mở trên Google Drive',288,602);
    return {...rect,order,driveId:id,blob:await canvas.convertToBlob()};
  }

  function format(bytes,video) {
    const header=String.fromCharCode(...bytes.subarray(0,64));
    if (video) {
      if (header.slice(4,8)==='ftyp' && !/^(avif|heic|mif1)/.test(header.slice(8))) return 'mp4';
      if (header.startsWith('\x1aE\xdf\xa3') && header.includes('webm')) return 'webm';
    } else {
      if (/^GIF8[79]a/.test(header)) return 'gif';
      if (header.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
      if (header.startsWith('RIFF') && header.slice(8,16)==='WEBPVP8X' && (bytes[20]&2)) return 'webp';
    }
    return null;
  }

  // APNG must declare acTL before the first IDAT chunk. Static PNGs often
  // account for most of a slide, so stop as soon as their header identifies one.
  function staticPng(bytes) {
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    for (let pos=8;pos+8<=bytes.length;pos+=12+view.getUint32(pos)) {
      const tag=view.getUint32(pos+4);
      if (tag===0x6163544c) return false; // acTL
      if (tag===0x49444154) return true; // IDAT
    }
    return false;
  }

  async function source(src,video,check) {
    if (!/^(https?:|blob:|data:)/i.test(src)) return null;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),video?45000:12000);
    const limit=(video?256:64)*MB;
    let cancelled;
    const poll=setInterval(()=>{
      try { check(); } catch (e) { cancelled=e; controller.abort(); }
    },200);
    try {
      const res=await fetch(src,{credentials:'omit',cache:'force-cache',signal:controller.signal});
      if (!res.ok || res.status===206 || Number(res.headers.get('Content-Length'))>limit)
        throw new Error('Không lấy được tệp đầy đủ.');
      const reader=res.body.getReader();
      const parts=[];
      let size=0,kind;
      while (true) {
        const {value,done}=await reader.read();
        if (!done) {
          size+=value.byteLength;
          if (size>limit) throw new Error('Tệp quá lớn.');
          parts.push(value);
        }
        if (!kind && (size>=64 || done)) {
          const head=new Uint8Array(await new Blob(parts).slice(0,4096).arrayBuffer());
          kind=format(head,video);
          if (!kind || (kind==='png' && staticPng(head))) return null;
        }
        if (done) break;
      }
      const type=(video?'video/':'image/')+kind;
      return {kind,blob:new Blob(parts,{type})};
    } finally {
      clearTimeout(timer);
      clearInterval(poll);
      controller.abort();
      if (cancelled) throw cancelled;
    }
  }

  async function animation(blob,check) {
    const decoder=new ImageDecoder({type:blob.type,data:await blob.arrayBuffer(),preferAnimation:true});
    try {
      await decoder.tracks.ready;
      const track=decoder.tracks.selectedTrack;
      if (!track?.animated || track.frameCount<2) return null;
      if (blob.type==='image/gif') return blob;
      const {GIFEncoder,quantize,applyPalette}=globalThis.CanvaGifEncoder;
      const gif=GIFEncoder();
      const repeat=track.repetitionCount===Infinity?0:track.repetitionCount || -1;
      let ctx,elapsed=0,written=0;
      for (let i=0;i<track.frameCount;i++) {
        check();
        const {image}=await decoder.decode({frameIndex:i});
        try {
          const w=image.displayWidth,h=image.displayHeight;
          if (w*h>8388608 || w*h*track.frameCount>300000000)
            throw new Error('Ảnh động quá lớn để chuyển đổi.');
          ctx ??=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});
          ctx.clearRect(0,0,w,h);
          ctx.drawImage(image,0,0);
          const rgba=ctx.getImageData(0,0,w,h).data;
          const palette=quantize(rgba,255);
          const pixels=applyPalette(rgba,palette);
          // Reserve index 0 for alpha. Disposing the whole frame prevents trails.
          palette.unshift([0,0,0]);
          for (let j=0;j<pixels.length;j++) pixels[j]=rgba[j*4+3]<128?0:pixels[j]+1;
          elapsed+=(image.duration || 100000)/1000;
          const delay=Math.max(10,Math.round((elapsed-written)/10)*10);
          written+=delay;
          gif.writeFrame(pixels,w,h,{palette,delay,repeat,transparent:true,transparentIndex:0,dispose:2});
          if (gif.bytesView().length>128*MB) throw new Error('GIF vượt giới hạn.');
        } finally { image.close(); }
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      gif.finish();
      return new Blob([gif.bytesView()],{type:'image/gif'});
    } finally { decoder.close(); }
  }

  async function poster(node,file) {
    async function snapshot(video) {
      const w=video.videoWidth,h=video.videoHeight;
      if (!w || !h || video.readyState<2) throw new Error('Chưa có khung hình.');
      const scale=Math.min(1,1920/Math.max(w,h));
      const canvas=new OffscreenCanvas(Math.round(w*scale),Math.round(h*scale));
      canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
      return {blob:await canvas.convertToBlob({type:'image/png'}),w,h};
    }
    try { return await snapshot(node); } catch {
      // A cross-origin element can taint the canvas even when its file is readable.
      const player=document.createElement('video');
      const url=URL.createObjectURL(file);
      let timer;
      try {
        await new Promise((resolve,reject)=>{
          player.onloadeddata=resolve;
          player.onerror=reject;
          timer=setTimeout(reject,6000);
          player.muted=true;
          player.preload='auto';
          player.src=url;
        });
        return await snapshot(player);
      } finally {
        clearTimeout(timer);
        player.removeAttribute('src');
        player.load();
        URL.revokeObjectURL(url);
      }
    }
  }

  function placement(node,box,video,intrinsic) {
    const r=node.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    let left=Math.max(box.x,r.left),top=Math.max(box.y,r.top);
    let right=Math.min(box.x+box.width,r.right),bottom=Math.min(box.y+box.height,r.bottom);
    for (let p=node.parentElement;p && p!==box.node;p=p.parentElement) {
      const style=getComputedStyle(p);
      if (style.overflowX==='visible' && style.overflowY==='visible') continue;
      const bounds=p.getBoundingClientRect();
      if (style.overflowX!=='visible') {
        left=Math.max(left,bounds.left);
        right=Math.min(right,bounds.right);
      }
      if (style.overflowY!=='visible') {
        top=Math.max(top,bounds.top);
        bottom=Math.min(bottom,bounds.bottom);
      }
    }
    const css=getComputedStyle(node);
    const w=intrinsic?.w || (video?node.videoWidth:node.naturalWidth);
    const h=intrinsic?.h || (video?node.videoHeight:node.naturalHeight);
    const fit=intrinsic?'contain':css.objectFit;
    let x=r.left,y=r.top,width=r.width,height=r.height;
    if (w && h && ['contain','cover'].includes(fit)) {
      const scale=(fit==='contain'?Math.min:Math.max)(width/w,height/h);
      const positions=css.objectPosition.split(' ').map(v=>v.endsWith('%')?parseFloat(v)/100:0.5);
      x+=(width-w*scale)*positions[0];
      y+=(height-h*scale)*positions[1];
      width=w*scale;
      height=h*scale;
      left=Math.max(left,x);
      right=Math.min(right,x+width);
      top=Math.max(top,y);
      bottom=Math.min(bottom,y+height);
    }
    if (right-left<1 || bottom-top<1) return null;
    const crop=[(left-x)/width,(top-y)/height,(x+width-right)/width,(y+height-bottom)/height]
      .map(v=>Math.round(Math.max(0,v)*100000));
    return {x:(left-box.x)/box.width,y:(top-box.y)/box.height,
      width:(right-left)/box.width,height:(bottom-top)/box.height,crop};
  }

  async function collect(box,order,check,options) {
    const frames=[],cache=new Map();
    let skipped=0;
    for (const node of box.node.querySelectorAll('img,video,iframe[src]')) {
      const drive=node.tagName==='IFRAME' && driveVideoId(node.src);
      if (node.tagName==='IFRAME' && (!drive || /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png)$/i.test(node.title))) continue;
      const video=node.tagName==='VIDEO' || !!drive;
      if (!(video?options.localVideo:options.animation)) continue;
      if (!node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) ||
          node.closest('button,aside,nav,[hidden],[inert]')) continue;
      const src=node.currentSrc || node.src;
      if (!video && (!src || /^(data:image\/(jpeg|svg)|.*\.(jpe?g|svg)([?#]|$))/i.test(src))) continue;
      const rect=placement(node,box,video);
      if (!rect) continue;
      check();
      const hint=video || /\.(gif|apng)([?#]|$)/i.test(src) || /^data:image\/(gif|apng)/i.test(src);
      let media,detected=false;
      try {
        const key=drive?'drive:'+drive:node.tagName+src;
        if (!cache.has(key)) {
          const input=drive?await driveSource(drive,check):await source(src,video,check);
          detected=!!input;
          if (input && !video) input.blob=await animation(input.blob,check);
          cache.set(key,input?.blob?input:null);
        }
        media=cache.get(key);
        if (!media) {
          if (video) skipped++;
          continue;
        }
        const item={...rect,order:order?.get(node),kind:media.kind};
        if (video) {
          item.file=media.blob;
          const preview=await poster(node,item.file);
          item.blob=preview.blob;
          if (drive) {
            const fitted=placement(node,box,true,preview);
            if (!fitted) throw new Error('Video nằm ngoài trang.');
            Object.assign(item,fitted);
          }
          item.title=node.title || node.getAttribute('aria-label') || 'Video';
          item.muted=node.muted || node.volume===0;
        } else item.blob=media.blob;
        frames.push({node,src,item});
      } catch {
        // Direct images and video elements stay in the static capture on failure.
        check();
        if (drive) {
          const card=placement(node,box,true,{w:576,h:1024}) || rect;
          frames.push({node,src,item:await driveLink(drive,card,order?.get(node))});
          continue;
        }
        if (hint || detected || media || /\.(webp|png)([?#]|$)/i.test(src)) skipped++;
      }
    }
    return {frames,skipped};
  }
  return {collect,format,animation,driveVideoId};
})();

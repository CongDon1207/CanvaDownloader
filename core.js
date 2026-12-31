// Shared only in the extension's isolated world. No external scripts or requests.
globalThis.CanvaFiles = (() => {
  function range(text, total) {
    const pages = new Set();
    for (const part of text.split(',')) {
      const match = part.match(/^\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*$/);
      if (!match) throw new Error('Nhập số trang theo mẫu 1-5, 8, 10-12.');
      const start = Number(match[1]), end = Number(match[2] || start);
      if (start < 1 || end < start || end > total || end > 10000)
        throw new Error('Chọn khoảng tăng dần trong các trang từ 1 đến ' + total + '.');
      for (let i = start; i <= end; ++i) pages.add(i);
    }
    return [...pages].sort((a,b) => a-b);
  }

  function filename(title) {
    const name = title.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g,' ')
      .trim().slice(0,110).replace(/[. ]+$/, '');
    return !name || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) ? 'Canva' : name;
  }
  const encode = text => new TextEncoder().encode(text);

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; ++i) out[i] = bin.charCodeAt(i);
    return out;
  }

  function vectorTarget(box) {
    if (!box?.node) return null;
    const ratio = box.width / box.height;
    const emW = ratio >= 1 ? 1920 : Math.max(64, Math.round(1920 * ratio));
    const emH = ratio >= 1 ? Math.max(64, Math.round(1920 / ratio)) : 1920;
    return {emW, emH, dpr: 2};
  }

  // Size is a rendering target, never inferred from the pixel count of a screenshot.
  function target(box, mode, customWidth) {
    if (mode === 'screen' || !box?.node) return null;
    const ratio = box.width / box.height;
    if (mode === 'custom') {
      const width = Number(customWidth), height = Math.round(width / ratio);
      if (!Number.isInteger(width) || width < 64 || width > 8192 ||
          height < 1 || height > 8192 || width * height > 16777216)
        throw new Error('Kiểm tra chiều rộng gốc. Ảnh tối đa 8192 px mỗi cạnh và 16 megapixel.');
      const emW = ratio >= 1
        ? Math.min(Math.max(width, 1920), 2560)
        : Math.max(64, Math.round(Math.min(Math.max(height, 1920), 2560) * ratio));
      const emH = ratio >= 1
        ? Math.max(64, Math.round(emW / ratio))
        : Math.min(Math.max(height, 1920), 2560);
      const dpr = Math.max(1, Math.min(4, Math.ceil(Math.max(width / emW, height / emH))));
      return {width, height, emW, emH, dpr};
    }
    const emW = ratio >= 1 ? 1920 : Math.max(64, Math.round(1920 * ratio));
    const emH = ratio >= 1 ? Math.max(64, Math.round(1920 / ratio)) : 1920;
    if (mode === 'hd') {
      return {width: emW, height: emH, emW, emH, dpr: 1};
    }
    return {width: emW * 2, height: emH * 2, emW, emH, dpr: 2};
  }

  // Compact RGBA in place. The capture canvas has already been made opaque.
  async function lossless(canvas) {
    const rgba = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    let dst = 0;
    for (let src=0; src<rgba.length; src+=4) {
      rgba[dst++] = rgba[src];
      rgba[dst++] = rgba[src+1];
      rgba[dst++] = rgba[src+2];
    }
    const stream = new Blob([rgba.subarray(0,dst)]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Response(stream).blob();
  }

  // PDF offsets refer to bytes. Each image is an opaque, losslessly compressed RGB stream.
  function pdf(pages) {
    const chunks = [], offsets = [0];
    let size = 0;
    function put(part) {
      if (typeof part === 'string') part = encode(part);
      chunks.push(part);
      size += part.size ?? part.byteLength;
    }
    function object(id, body, stream) {
      offsets[id] = size;
      put(id + ' 0 obj\n<< ' + body + ' >>\n');
      if (stream) {
        put('stream\n');
        put(stream);
        put('\nendstream\n');
      }
      put('endobj\n');
    }
    put('%PDF-1.4\n%âãÏÓ\n');
    object(1, '/Type /Catalog /Pages 2 0 R');
    object(2, '/Type /Pages /Count ' + pages.length + ' /Kids [' +
      pages.map((_,i) => (3+i*3)+' 0 R').join(' ') + ']');
    pages.forEach(({width, height, pageWidth, pageHeight, blob}, i) => {
      const id = 3+i*3;
      const w = pageWidth || width*0.75, h = pageHeight || height*0.75;
      object(id, '/Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+
        '] /Resources << /XObject << /Im '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R');
      object(id+1, '/Type /XObject /Subtype /Image /Width '+width+' /Height '+height+
        ' /BitsPerComponent 8 /ColorSpace /DeviceRGB /Filter /FlateDecode /Length '+blob.size, blob);
      const draw = encode('q\n'+w+' 0 0 '+h+' 0 0 cm\n/Im Do\nQ');
      object(id+2, '/Length '+draw.length, draw);
    });
    const xref = size;
    put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
    for (const offset of offsets.slice(1)) put(String(offset).padStart(10,'0')+' 00000 n \n');
    put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
    return new Blob(chunks, {type:'application/pdf'});
  }

  const crcTable = Uint32Array.from({length:256}, (_,n) => {
    for (let i=0; i<8; i++) n = (n>>>1) ^ ((n&1) ? 0xedb88320 : 0);
    return n;
  });
  // Store already compressed PNG/JPEG data unchanged in a standard ZIP32 archive.
  function zip(pages, ext, checkpoint) {
    const entries = pages.map(({blob, number}) => ({
      path: 'Trang-'+String(number).padStart(3,'0')+'.'+ext, blob
    }));
    return packZip(entries, checkpoint);
  }

  async function packZip(entries, checkpoint = () => {}, type = 'application/zip') {
    if (entries.length > 65535) throw new Error('Quá nhiều tệp. Hãy tải từng nhóm trang.');
    const parts = [], directory = [];
    let offset = 0, dirSize = 0;
    const now = new Date();
    const date = (now.getFullYear()-1980)<<9 | (now.getMonth()+1)<<5 | now.getDate();
    const time = now.getHours()<<11 | now.getMinutes()<<5 | now.getSeconds()>>1;
    for (const {blob, path} of entries) {
      await checkpoint();
      const name = encode(path);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let crc = -1;
      for (const b of bytes) crc = crcTable[(crc ^ b)&255] ^ (crc>>>8);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0,0x04034b50,true);
      local.setUint16(4,20,true);
      local.setUint16(10,time,true);
      local.setUint16(12,date,true);
      local.setUint32(14,~crc,true);
      local.setUint32(18,blob.size,true);
      local.setUint32(22,blob.size,true);
      local.setUint16(26,name.length,true);
      const entry = new DataView(new ArrayBuffer(46));
      entry.setUint32(0,0x02014b50,true);
      entry.setUint16(4,20,true);
      new Uint8Array(entry.buffer,6,26).set(new Uint8Array(local.buffer,4));
      entry.setUint32(42,offset,true);
      parts.push(local, name, blob);
      directory.push(entry, name);
      offset += 30 + name.length + blob.size;
      dirSize += 46 + name.length;
      if (offset + dirSize > 0xffffffff) throw new Error('ZIP quá lớn. Hãy tải theo từng nhóm trang.');
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);
    end.setUint16(8,entries.length,true);
    end.setUint16(10,entries.length,true);
    end.setUint32(12,dirSize,true);
    end.setUint32(16,offset,true);
    return new Blob([...parts,...directory,end],{type});
  }

  function mergePdf(pagesBytes, title, checkpoint) {
    if (!globalThis.CanvaPdfMerge) {
      throw new Error('Thiếu bộ gộp PDF vector. Hãy tải lại trang Canva và thử lại.');
    }
    return globalThis.CanvaPdfMerge.merge(pagesBytes, title, checkpoint);
  }

  return {range,filename,target,vectorTarget,base64ToBytes,lossless,pdf,mergePdf,zip,packZip};
})();

if (typeof module !== 'undefined') module.exports = globalThis.CanvaFiles;

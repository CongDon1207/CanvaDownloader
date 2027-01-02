// PowerPoint uses one slide size per deck. Keep the source PNG/JPEG bytes intact.
globalThis.CanvaPptx = (() => {
  const mime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const drawing = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const namespaces = `xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
    xmlns:a="${drawing}" xmlns:r="${office}"`;
  const group = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
    <p:grpSpPr/>`;
  const colors = 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" ' +
    'accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"';

  function theme() {
    const palette = {
      dk1:'000000', lt1:'FFFFFF', dk2:'20223B', lt2:'F4F5FA',
      accent1:'5145D6', accent2:'008480', accent3:'CF564D', accent4:'E59D20',
      accent5:'8D4E9C', accent6:'37609B', hlink:'145AD1', folHlink:'803C90'
    };
    const scheme = Object.entries(palette).map(([key,value]) =>
      `<a:${key}><a:srgbClr val="${value}"/></a:${key}>`).join('');
    const fonts = '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
    const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    return `<a:theme xmlns:a="${drawing}" name="Canva Downloader"><a:themeElements>
      <a:clrScheme name="Default">${scheme}</a:clrScheme>
      <a:fontScheme name="Default"><a:majorFont>${fonts}</a:majorFont><a:minorFont>${fonts}</a:minorFont></a:fontScheme>
      <a:fmtScheme name="Default">
        <a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst>
        <a:lnStyleLst>${[6350,12700,19050].map(w=>`<a:ln w="${w}">${fill}</a:ln>`).join('')}</a:lnStyleLst>
        <a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst>
        <a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst>
      </a:fmtScheme></a:themeElements></a:theme>`;
  }

  function escapeXml(text) {
    return text.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
      .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  }

  function rectangle(x,y,width,height) {
    return `<a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/>
      <a:ext cx="${Math.round(width)}" cy="${Math.round(height)}"/></a:xfrm>
      <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`;
  }

  function textRun(run, height) {
    // DrawingML sizes are hundredths of a point, 127 EMU per unit.
    const size = Math.max(100, Math.min(400000, Math.round(run.fontSize * height / 127)));
    const font = escapeXml(run.font);
    const spacing = Math.round((run.spacing || 0) * height / 127);
    return `<a:r><a:rPr sz="${size}" spc="${spacing}" b="${+run.bold}" i="${+run.italic}" u="${run.underline?'sng':'none'}">
        <a:solidFill><a:srgbClr val="${run.color}"/></a:solidFill>
        <a:latin typeface="${font}"/><a:ea typeface="${font}"/><a:cs typeface="${font}"/>
      </a:rPr><a:t>${escapeXml(run.text)}</a:t></a:r>`;
  }

  function textShape(line, id, width, height) {
    const rect = rectangle(line.x*width, line.y*height, line.width*width, line.height*height);
    const runs = (line.runs || [line]).map(run=>textRun(run,height)).join('');
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text ${id-2}"/>
      <p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
      <p:spPr>${rect}<a:noFill/><a:ln><a:noFill/></a:ln></p:spPr>
      <p:txBody><a:bodyPr wrap="none" lIns="0" rIns="0" tIns="0" bIns="0" anchor="ctr">
      <a:noAutofit/></a:bodyPr><a:lstStyle/>
      <a:p><a:pPr algn="l"><a:buNone/></a:pPr>${runs}</a:p></p:txBody></p:sp>`;
  }

  function picture(id,name,rect) {
    return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${name}"/>
      <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>
      <p:blipFill><a:blip r:embed="rId${id}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
      <p:spPr>${rect}</p:spPr></p:pic>`;
  }

  function slide(page, width, height, transition) {
    const effect = transition==='fade' ? '<p:fade/>' : transition==='push' ? '<p:push dir="l"/>' : '';
    const background = picture(2,'Trang '+page.number,rectangle(0,0,width,height));
    const objects = page.objects || [];
    // Keep relationship IDs tied to media entries even when text sits between images.
    const layers = objects.map((obj,i)=>({
      order:obj.order ?? 0,
      xml:picture(i+3,'Ảnh '+(i+1),rectangle(obj.x*width,obj.y*height,obj.width*width,obj.height*height))
    }));
    for (const [i,line] of (page.lines || []).entries()) {
      layers.push({order:line.order ?? 0,xml:textShape(line,i+3+objects.length,width,height)});
    }
    layers.sort((a,b)=>a.order-b.order);
    return `<p:sld ${namespaces}><p:cSld><p:spTree>${group}
      ${background}${layers.map(layer=>layer.xml).join('')}</p:spTree></p:cSld>
      ${effect ? `<p:transition>${effect}</p:transition>` : ''}
      </p:sld>`;
  }

  async function build(pages, transition, checkpoint = () => {}) {
    if (!pages.length) throw new Error('Chưa có trang để tạo PowerPoint.');
    const ratio = pages[0].width / pages[0].height;
    // 13⅓" long edge for standard decks. PowerPoint allows 1–56 inches per edge.
    if (!(ratio >= 1/56 && ratio <= 56)) throw new Error('Tỷ lệ trang vượt giới hạn PowerPoint.');
    const edge = Math.max(12192000, 914400 * Math.max(ratio,1/ratio));
    const width = Math.round(edge * Math.min(1,ratio));
    const height = Math.round(edge * Math.min(1,1/ratio));
    const entries = [], overrides = [];
    function xml(path, content, kind) {
      const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
      entries.push({path,blob:new Blob([header,content])});
      if (kind) {
        const type = kind==='theme' ? 'theme' : 'presentationml.'+kind;
        overrides.push(`<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`);
      }
    }
    function relationships(path, targets) {
      const links = targets.map(([kind,target],i)=>
        `<Relationship Id="rId${i+1}" Type="${office}/${kind}" Target="${target}"/>`);
      xml(path, `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${links.join('')}</Relationships>`);
    }

    relationships('_rels/.rels', [['officeDocument','ppt/presentation.xml']]);
    xml('ppt/theme/theme1.xml', theme(), 'theme');
    xml('ppt/slideMasters/slideMaster1.xml', `<p:sldMaster ${namespaces}>
      <p:cSld><p:spTree>${group}</p:spTree></p:cSld><p:clrMap ${colors}/>
      <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
      </p:sldMaster>`, 'slideMaster');
    relationships('ppt/slideMasters/_rels/slideMaster1.xml.rels', [
      ['slideLayout','../slideLayouts/slideLayout1.xml'], ['theme','../theme/theme1.xml']
    ]);
    xml('ppt/slideLayouts/slideLayout1.xml', `<p:sldLayout ${namespaces} type="blank" preserve="1">
      <p:cSld name="Blank"><p:spTree>${group}</p:spTree></p:cSld></p:sldLayout>`, 'slideLayout');
    relationships('ppt/slideLayouts/_rels/slideLayout1.xml.rels', [['slideMaster','../slideMasters/slideMaster1.xml']]);

    const targets = [['slideMaster','slideMasters/slideMaster1.xml']];
    const ids = [];
    for (const [index,page] of pages.entries()) {
      await checkpoint();
      const n = index+1;
      const ext = page.blob.type==='image/jpeg' ? 'jpg' : 'png';
      const media = `media/slide${n}.${ext}`;
      entries.push({path:'ppt/'+media, blob:page.blob});
      xml(`ppt/slides/slide${n}.xml`, slide(page,width,height,transition), 'slide');
      const links = [
        ['slideLayout','../slideLayouts/slideLayout1.xml'], ['image','../'+media]
      ];
      for (const [i,object] of (page.objects || []).entries()) {
        const path = `media/slide${n}-image${i+1}.png`;
        entries.push({path:'ppt/'+path,blob:object.blob});
        links.push(['image','../'+path]);
      }
      relationships(`ppt/slides/_rels/slide${n}.xml.rels`,links);
      targets.push(['slide',`slides/slide${n}.xml`]);
      ids.push(`<p:sldId id="${256+index}" r:id="rId${n+1}"/>`);
    }
    relationships('ppt/_rels/presentation.xml.rels', targets);
    xml('ppt/presentation.xml', `<p:presentation ${namespaces} autoCompressPictures="0">
      <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
      <p:sldIdLst>${ids.join('')}</p:sldIdLst>
      <p:sldSz cx="${width}" cy="${height}" type="custom"/>
      <p:notesSz cx="6858000" cy="9144000"/></p:presentation>`, 'presentation.main');
    xml('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>
      ${overrides.join('')}</Types>`);
    return globalThis.CanvaFiles.packZip(entries,checkpoint,mime);
  }

  // Work on text nodes, including direct text beside styled spans or <br>.
  // Chrome exposes the rendered rectangles, but not their source offsets.
  const graphemes = new Intl.Segmenter(undefined,{granularity:'grapheme'});

  function splitLines(node) {
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter(r=>r.width && r.height);
    if (!rects.length) return [];
    if (rects.length===1) return [{range, rect:rects[0]}];

    const rows = [];
    for (const {index,segment} of graphemes.segment(node.data)) {
      range.setStart(node,index);
      range.setEnd(node,index+segment.length);
      const rect = range.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const last = rows.at(-1);
      if (last && Math.abs(last.rect.top-rect.top)<1) {
        last.range.setEnd(node,range.endOffset);
      } else {
        rows.push({range:range.cloneRange(),rect});
      }
    }
    for (const row of rows) row.rect=row.range.getBoundingClientRect();
    return rows;
  }

  function textStyle(element,box) {
    const style = getComputedStyle(element);
    const rgb = style.webkitTextFillColor.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
    if (!rgb || style.visibility!=='visible' || style.textShadow!=='none' ||
        style.writingMode!=='horizontal-tb' || style.direction!=='ltr' ||
        parseFloat(style.webkitTextStrokeWidth) || style.textDecorationLine.includes('line-through')) return null;

    let scale=1, block, underline=false;
    for (let node=element;node;node=node.parentElement) {
      const s=getComputedStyle(node);
      if (!block && s.display!=='inline' && s.display!=='contents') block=node;
      underline ||= s.textDecorationLine.includes('underline');
      if (s.opacity!=='1' || s.filter!=='none' || s.maskImage!=='none' ||
          s.mixBlendMode!=='normal' || s.backgroundClip==='text' ||
          (s.rotate!=='none' && s.rotate!=='0deg')) return null;
      if (s.scale!=='none') {
        const [x,y=x]=s.scale.split(' ').map(Number);
        if (!(x>0 && x===y)) return null;
        scale*=x;
      }
      if (s.transform!=='none') {
        const m=new DOMMatrixReadOnly(s.transform);
        if (!m.is2D || Math.abs(m.b)>0.001 || Math.abs(m.c)>0.001 ||
            m.a<=0 || Math.abs(m.a-m.d)>0.001) return null;
        scale*=m.d;
      }
    }

    const family=style.fontFamily.split(',')[0].trim().replace(/^['"]|['"]$/g,'');
    const font=/^Y[A-Za-z0-9_-]+_\d+$|^_|^sans-serif$/i.test(family) ? 'Arial' : family;
    const run={
      font, fontSize:parseFloat(style.fontSize)*scale/box.height,
      spacing:(parseFloat(style.letterSpacing)||0)*scale/box.height,
      color:rgb.slice(1).map(value=>Number(value).toString(16).padStart(2,'0')).join(''),
      bold:Number(style.fontWeight)>=600, italic:style.fontStyle==='italic', underline
    };
    return {block,run,style,substituted:font!==family};
  }

  function visibleRect(element,rect,box) {
    if (rect.width<0.5 || rect.height<1 || rect.left<box.x-1 || rect.top<box.y-1 ||
        rect.right>box.x+box.width+1 || rect.bottom>box.y+box.height+1) return false;
    for (let node=element;node && node!==box.node;node=node.parentElement) {
      const s=getComputedStyle(node);
      if (s.overflowX==='visible' && s.overflowY==='visible' && s.clipPath==='none') continue;
      const bounds=node.getBoundingClientRect();
      // The glyph rectangle can extend slightly beyond a tight line-height.
      const tolerance=rect.height*0.18;
      if (rect.left<bounds.left-2 || rect.top<bounds.top-tolerance ||
          rect.right>bounds.right+2 || rect.bottom>bounds.bottom+tolerance) return false;
    }
    return true;
  }

  function makeLines(box,order) {
    const walker=document.createTreeWalker(box.node,NodeFilter.SHOW_TEXT);
    const rows=[], ranges=[];
    const ctx=document.createElement('canvas').getContext('2d');
    while (walker.nextNode()) {
      const node=walker.currentNode;
      const element=node.parentElement;
      if (!node.data.trim() || !(element instanceof HTMLElement) ||
          !element.getClientRects().length || element.closest('svg,button,script,style,[hidden],[inert]')) continue;
      const info=textStyle(element,box);
      if (!info) continue;
      const {block,style,substituted}=info;
      for (const {rect,range} of splitLines(node)) {
        if (!visibleRect(element,rect,box)) continue;
        let text=range.toString();
        if (style.whiteSpace==='normal' || style.whiteSpace==='nowrap') text=text.replace(/[ \t\r\n]+/g,' ');
        if (!text.trim()) continue;
        if (style.textTransform==='uppercase') text=text.toUpperCase();
        if (style.textTransform==='lowercase') text=text.toLowerCase();
        const run={...info.run,text};
        // Approximate the measured line width when Canva's private web font is
        // unavailable to PowerPoint or CSS justification stretches the spaces.
        if (substituted || getComputedStyle(block).textAlign==='justify') {
          const pixels=run.fontSize*box.height;
          ctx.font=`${run.italic?'italic ':''}${run.bold?'bold ':''}${pixels}px "${run.font}"`;
          const delta=rect.width-ctx.measureText(text).width;
          const gap=delta/Math.max(1,[...text].length-1);
          run.spacing=Math.max(-pixels*0.08,Math.min(pixels*0.2,gap))/box.height;
        }

        const last=rows.at(-1);
        const sameLine=last && last.block===block &&
          Math.abs(last.center-(rect.top+rect.height/2))<Math.min(last.height,rect.height)*0.3 &&
          rect.left>=last.right-1 && rect.left-last.right<rect.height*0.6;
        if (sameLine) {
          if (rect.left-last.right>rect.height*0.12 && !/\s$/.test(last.runs.at(-1).text) &&
              !/^\s/.test(run.text)) run.text=' '+run.text;
          last.runs.push(run);
          last.right=rect.right;
          last.top=Math.min(last.top,rect.top);
          last.bottom=Math.max(last.bottom,rect.bottom);
        } else {
          rows.push({block,order:order?.get(element),center:rect.top+rect.height/2,height:rect.height,
            left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,runs:[run]});
        }
        ranges.push(range);
      }
    }
    const lines=rows.map(row=>({
      runs:row.runs, order:row.order, x:(row.left-box.x)/box.width, y:(row.top-box.y)/box.height,
      width:(row.right-row.left)/box.width, height:(row.bottom-row.top)/box.height
    }));
    return {lines,ranges};
  }

  async function captureEditable(box,capture,order) {
    const {lines,ranges}=makeLines(box,order);
    if (!ranges.length) return {...await capture(),lines};
    // Highlight only the glyphs: no DOM reflow, no hiding sibling art or backgrounds.
    const key='canva-downloader-'+Math.floor(performance.now()*1000);
    const sheet=new CSSStyleSheet();
    sheet.replaceSync(`::highlight(${key}) {color:transparent!important;
      -webkit-text-fill-color:transparent!important;text-shadow:none!important;
      text-decoration-color:transparent!important}`);
    document.adoptedStyleSheets.push(sheet);
    try {
      CSS.highlights.set(key,new Highlight(...ranges));
      const item=await capture();
      if (!box.node.isConnected || ranges.some(r=>r.collapsed || !box.node.contains(r.startContainer))) {
        throw new Error('Nội dung đã đổi khi tách chữ. Hãy thử lại với chế độ Ảnh nguyên bản.');
      }
      return {...item,lines};
    } finally {
      CSS.highlights.delete(key);
      const index=document.adoptedStyleSheets.indexOf(sheet);
      if (index>=0) document.adoptedStyleSheets.splice(index,1);
    }
  }

  return {build,captureEditable};
})();

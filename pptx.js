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

  function cropXml(crop) {
    if (!crop?.some(Boolean)) return '';
    const [l,t,r,b]=crop;
    return `<a:srcRect l="${l}" t="${t}" r="${r}" b="${b}"/>`;
  }

  function picture(id,name,rect,crop,href) {
    const props=href ? `<p:cNvPr id="${id}" name="Google Drive"><a:hlinkClick r:id="rId${href}"/></p:cNvPr>` :
      `<p:cNvPr id="${id}" name="${name}"/>`;
    return `<p:pic><p:nvPicPr>${props}
      <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>
      <p:blipFill><a:blip r:embed="rId${id}"/>${cropXml(crop)}<a:stretch><a:fillRect/></a:stretch></p:blipFill>
      <p:spPr>${rect}</p:spPr></p:pic>`;
  }

  function videoShape(video,id,rect,links) {
    const {key,start,title}=video;
    let rel,extra='',name;
    if (video.path) {
      rel=links.push(['video',video.path]);
      const media=links.push(['media',video.path]);
      name='Video '+id;
      extra=`<p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}">
        <p14:media xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" r:embed="rId${media}"/>
        </p:ext></p:extLst>`;
    } else {
      if (!/^[\w-]{11}$/.test(key) || !Number.isSafeInteger(start) || start<0)
        throw new Error('Mã video hoặc thời gian YouTube không hợp lệ.');
      const src='https://www.youtube.com/embed/'+key+'?'+(start?'start='+start+'&':'')+'feature=oembed';
      rel=links.push(['video',src,true]);
      name='YouTube '+key;
    }
    return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${name}" title="${escapeXml(title || name)}">
      <a:hlinkClick r:id="" action="ppaction://media"/></p:cNvPr>
      <p:cNvPicPr><a:picLocks noRot="1" noChangeAspect="1"/></p:cNvPicPr>
      <p:nvPr><a:videoFile r:link="rId${rel}"/>${extra}</p:nvPr></p:nvPicPr>
      <p:blipFill><a:blip r:embed="rId${id}"/>${cropXml(video.crop)}<a:stretch><a:fillRect/></a:stretch></p:blipFill>
      <p:spPr>${rect}</p:spPr></p:pic>`;
  }

  // PowerPoint creates one interactive click sequence and one media node per player.
  function videoTiming(ids) {
    if (!ids.length) return '';
    let n=1;
    const sequences=ids.map(({id,muted})=>{
      const target=`<p:tgtEl><p:spTgt spid="${id}"/></p:tgtEl>`;
      const click=`<p:cond evt="onClick" delay="0">${target}</p:cond>`;
      const instant='<p:stCondLst><p:cond delay="0"/></p:stCondLst>';
      return `<p:seq concurrent="1" nextAc="seek">
        <p:cTn id="${++n}" restart="whenNotActive" fill="hold" evtFilter="cancelBubble" nodeType="interactiveSeq">
          <p:stCondLst>${click}</p:stCondLst><p:endSync evt="end" delay="0"><p:rtn val="all"/></p:endSync>
          <p:childTnLst><p:par><p:cTn id="${++n}" fill="hold">${instant}
            <p:childTnLst><p:par><p:cTn id="${++n}" fill="hold">${instant}
              <p:childTnLst><p:par><p:cTn id="${++n}" presetID="2" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="clickEffect">${instant}
                <p:childTnLst><p:cmd type="call" cmd="togglePause"><p:cBhvr>
                  <p:cTn id="${++n}" dur="1" fill="hold"/>${target}
                </p:cBhvr></p:cmd></p:childTnLst>
              </p:cTn></p:par></p:childTnLst>
            </p:cTn></p:par></p:childTnLst>
          </p:cTn></p:par></p:childTnLst>
        </p:cTn><p:nextCondLst>${click}</p:nextCondLst>
      </p:seq><p:video><p:cMediaNode vol="80000"${muted?' mute="1"':''}><p:cTn id="${++n}" fill="hold" display="0">
        <p:stCondLst><p:cond delay="indefinite"/></p:stCondLst></p:cTn>${target}
      </p:cMediaNode></p:video>`;
    });
    return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot">
      <p:childTnLst>${sequences.join('')}</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`;
  }

  function slide(page, width, height, transition,links) {
    const effect = transition==='fade' ? '<p:fade/>' : transition==='push' ? '<p:push dir="l"/>' : '';
    const background = picture(2,'Trang '+page.number,rectangle(0,0,width,height));
    const objects = page.objects || [];
    // Keep relationship IDs tied to media entries even when text sits between images.
    const layers = objects.map((obj,i)=>({
      order:obj.order ?? 0,
      xml:picture(i+3,(obj.blob.type==='image/gif'?'GIF ':'Ảnh ')+(i+1),
        rectangle(obj.x*width,obj.y*height,obj.width*width,obj.height*height),obj.crop,
        obj.driveId && /^[\w-]{10,128}$/.test(obj.driveId) &&
          links.push(['hyperlink','https://drive.google.com/file/d/'+obj.driveId+'/view',true]))
    }));
    const videoIds=[];
    for (const video of page.videos || []) {
      const id=layers.length+3;
      videoIds.push({id,muted:video.muted});
      const rect=rectangle(video.x*width,video.y*height,video.width*width,video.height*height);
      layers.push({order:video.order ?? 0,xml:videoShape(video,id,rect,links)});
    }
    for (const line of page.lines || []) {
      layers.push({order:line.order ?? 0,xml:textShape(line,layers.length+3,width,height)});
    }
    layers.sort((a,b)=>a.order-b.order);
    return `<p:sld ${namespaces}><p:cSld><p:spTree>${group}
      ${background}${layers.map(layer=>layer.xml).join('')}</p:spTree></p:cSld>
      ${effect ? `<p:transition>${effect}</p:transition>` : ''}
      ${videoTiming(videoIds)}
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
      const links = targets.map(([kind,target,external],i)=>{
        const type=kind==='media'?'http://schemas.microsoft.com/office/2007/relationships/media':office+'/'+kind;
        return `<Relationship Id="rId${i+1}" Type="${type}" Target="${escapeXml(target)}"${external?' TargetMode="External"':''}/>`;
      });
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
    const ids = [], stored=new Map();
    function storeMedia(blob,path) {
      if (!stored.has(blob)) {
        entries.push({path:'ppt/'+path,blob});
        stored.set(blob,'../'+path);
      }
      return stored.get(blob);
    }
    for (const [index,page] of pages.entries()) {
      await checkpoint();
      const n = index+1;
      const ext = page.blob.type==='image/jpeg' ? 'jpg' : 'png';
      const media = `media/slide${n}.${ext}`;
      entries.push({path:'ppt/'+media, blob:page.blob});
      const links = [
        ['slideLayout','../slideLayouts/slideLayout1.xml'], ['image','../'+media]
      ];
      const pictures=[...(page.objects || []),...(page.videos || [])];
      for (const [i,object] of pictures.entries()) {
        const extension=object.blob.type==='image/gif'?'gif':'png';
        links.push(['image',storeMedia(object.blob,`media/slide${n}-image${i+1}.${extension}`)]);
      }
      const videos=(page.videos || []).map((video,i)=>{
        if (!video.file) return video;
        if (!['mp4','webm'].includes(video.kind)) throw new Error('Định dạng video không được hỗ trợ.');
        return {...video,path:storeMedia(video.file,`media/slide${n}-video${i+1}.${video.kind}`)};
      });
      xml(`ppt/slides/slide${n}.xml`, slide({...page,videos},width,height,transition,links), 'slide');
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
      <Default Extension="gif" ContentType="image/gif"/>
      <Default Extension="mp4" ContentType="video/mp4"/><Default Extension="webm" ContentType="video/webm"/>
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

  function youtubeEmbed(src) {
    let url;
    try { url=new URL(src,'https://www.canva.com/'); } catch { return null; }
    if (!/^https?:$/.test(url.protocol) || !/^(www\.)?youtube(-nocookie)?\.com$/.test(url.host)) return null;
    const match=/^\/embed\/([\w-]{11})\/?$/.exec(url.pathname);
    if (!match) return null;
    const time=url.searchParams.get('start') || url.searchParams.get('t') || '';
    const parts=/^(?:(\d+)h)?(?:(\d+)m)?(\d+)?s?$/.exec(time);
    const seconds=parts ? Number(parts[1]||0)*3600+Number(parts[2]||0)*60+Number(parts[3]||0) : 0;
    return {key:match[1],start:Number.isSafeInteger(seconds)?seconds:0};
  }

  async function videoCover(key,check) {
    const canvas=new OffscreenCanvas(1280,720);
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#15171c';
    ctx.fillRect(0,0,1280,720);
    for (const size of ['maxresdefault','hqdefault']) {
      check();
      const img=new Image();
      img.crossOrigin='anonymous';
      img.referrerPolicy='no-referrer';
      img.src='https://i.ytimg.com/vi/'+key+'/'+size+'.jpg';
      let timer;
      try {
        const loaded=await Promise.race([img.decode().then(()=>true,()=>false),
          new Promise(resolve=>{timer=setTimeout(()=>resolve(false),3500);})]);
        if (!loaded || img.naturalWidth<320) continue;
        const scale=Math.max(1280/img.naturalWidth,720/img.naturalHeight);
        const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
        ctx.drawImage(img,(1280-w)/2,(720-h)/2,w,h);
        break;
      } finally {
        clearTimeout(timer);
        img.removeAttribute('src');
      }
    }
    // Keep the player recognizable even when the thumbnail service is unavailable.
    ctx.fillStyle='#f00';
    ctx.beginPath();
    ctx.roundRect(572,312,136,96,21);
    ctx.fill();
    ctx.fillStyle='#fff';
    ctx.beginPath();
    ctx.moveTo(626,336);
    ctx.lineTo(668,360);
    ctx.lineTo(626,384);
    ctx.fill();
    return canvas.convertToBlob({type:'image/png'});
  }

  async function captureMedia(box,order,check,capture,options) {
    const {frames,skipped}=await globalThis.CanvaMedia.collect(box,order,check,options);
    const covers=new Map();
    for (const node of options.youtube ? box.node.querySelectorAll('iframe[src]') : []) {
      const embed=youtubeEmbed(node.src);
      if (!embed || !node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) continue;
      const r=node.getBoundingClientRect();
      const x=Math.max(box.x,r.left),y=Math.max(box.y,r.top);
      const w=Math.min(box.x+box.width,r.right)-x,h=Math.min(box.y+box.height,r.bottom)-y;
      if (w<1 || h<1) continue;
      if (!covers.has(embed.key)) covers.set(embed.key,await videoCover(embed.key,check));
      frames.push({node,src:node.src,item:{...embed,blob:covers.get(embed.key),title:node.title,order:order?.get(node),
        x:(x-box.x)/box.width,y:(y-box.y)/box.height,width:w/box.width,height:h/box.height}});
    }
    if (!frames.length) return {...await capture(),skipped};
    const verify=()=>{
      check();
      if (frames.some(({node,src})=>!box.node.contains(node) || (node.currentSrc || node.src)!==src))
        throw new globalThis.CanvaView.LayerChanged('Ảnh động hoặc video đã thay đổi khi chụp.');
    };
    verify();
    // Keep layout intact and avoid a second copy of the player on the background.
    const marker='data-cd-video-'+Math.floor(performance.now()*1000);
    const sheet=new CSSStyleSheet();
    sheet.replaceSync(`[${marker}]{opacity:0!important;transition:none!important}`);
    document.adoptedStyleSheets.push(sheet);
    try {
      for (const {node} of frames) node.setAttribute(marker,'');
      const item=await capture();
      verify();
      const objects=[...(item.objects || [])],videos=[];
      for (const frame of frames) {
        if (frame.item.blob.type==='image/gif' || frame.item.driveId) objects.push(frame.item);
        else videos.push(frame.item);
      }
      return {...item,videos,objects,skipped};
    } finally {
      for (const {node} of frames) node.removeAttribute(marker);
      const index=document.adoptedStyleSheets.indexOf(sheet);
      if (index>=0) document.adoptedStyleSheets.splice(index,1);
    }
  }

  return {build,captureEditable,captureMedia,youtubeEmbed};
})();

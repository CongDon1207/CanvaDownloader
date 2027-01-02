'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../core.js');
require('../pptx.js');
const {build} = globalThis.CanvaPptx;

// Read the stored local entries. ZIP CRCs and the directory are checked in export.test.js.
async function entries(blob) {
  const bytes = Buffer.from(await blob.arrayBuffer());
  const parts = new Map();
  let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    const length = bytes.readUInt32LE(offset+18);
    const nameEnd = offset+30+bytes.readUInt16LE(offset+26);
    const path = bytes.toString('utf8',offset+30,nameEnd);
    const start = nameEnd+bytes.readUInt16LE(offset+28);
    offset = start+length;
    parts.set(path,bytes.subarray(start,offset));
  }
  return parts;
}

const page = {
  number:4, width:3840, height:2160,
  blob:new Blob(['original bytes'],{type:'image/png'})
};

test('a Drive fallback links a single poster without affecting video relationships',async()=>{
  const driveId='1-drive_File012345';
  const card={blob:page.blob,driveId,x:0.6,y:0.1,width:0.3,height:0.8};
  const videos=[{...card,driveId:undefined,kind:'mp4',file:new Blob(['original'])}];
  const parts=await entries(await build([{...page,objects:[card],videos}],'none'));
  const xml=parts.get('ppt/slides/slide1.xml').toString();
  const rels=parts.get('ppt/slides/_rels/slide1.xml.rels').toString();
  assert.ok(xml.includes('name="Google Drive"><a:hlinkClick r:id="rId5"'));
  assert.ok(rels.includes('relationships/hyperlink" Target="https://drive.google.com/file/d/'+driveId+'/view" TargetMode="External"'));
  assert.ok(xml.includes('a:videoFile r:link="rId6"'));
  assert.equal(xml.match(/<p:video>/g).length,1);
});

test('GIF objects preserve the bytes, normalized crop, stacking and shared image parts',async()=>{
  const blob=new Blob(['GIF89a original'],{type:'image/gif'});
  const gif={blob,x:0,y:0,width:0.4,height:0.3,crop:[10000,20000,0,0],order:5};
  const objects=[gif,{...gif,x:0.5,order:1}];
  const parts=await entries(await build([{...page,objects}],'none'));
  const xml=parts.get('ppt/slides/slide1.xml').toString();
  assert.equal(parts.get('ppt/media/slide1-image1.gif').toString(),'GIF89a original');
  assert.equal([...parts.keys()].filter(s=>s.endsWith('.gif')).length,1);
  assert.match(xml,/name="GIF 2"[\s\S]*name="GIF 1"/);
  assert.match(xml,/<a:srcRect l="10000" t="20000" r="0" b="0"\/>/);
  assert.equal(parts.get('ppt/slides/_rels/slide1.xml.rels').toString().match(/slide1-image1.gif/g).length,2);
  assert.match(parts.get('[Content_Types].xml').toString(),/Extension="gif" ContentType="image\/gif"/);
});

test('embedded MP4 and WebM have internal media and video links alongside YouTube',async()=>{
  const base={blob:page.blob,x:0.2,y:0.4,width:0.4,height:0.3};
  const videos=['mp4','webm'].map(kind=>({...base,kind,file:new Blob([kind]),muted:kind==='webm'}));
  videos.push({...base,key:'vJY6pORKlGg',start:2593});
  const parts=await entries(await build([{...page,videos}],'none'));
  const xml=parts.get('ppt/slides/slide1.xml').toString();
  const rels=parts.get('ppt/slides/_rels/slide1.xml.rels').toString();
  assert.equal(rels.match(/TargetMode="External"/g).length,1);
  assert.equal(xml.match(/<p:video>/g).length,3);
  assert.equal(xml.match(/mute="1"/g).length,1);
  for (const [i,kind] of ['mp4','webm'].entries()) {
    const path='media/slide1-video'+(i+1)+'.'+kind;
    assert.equal(parts.get('ppt/'+path).toString(),kind);
    assert.ok(rels.includes('relationships/video" Target="../'+path+'"'));
    assert.ok(rels.includes('office/2007/relationships/media" Target="../'+path+'"'));
    assert.ok(xml.includes('r:embed="rId'+(7+2*i)+'"'));
    assert.ok(xml.includes('r:link="rId'+(6+2*i)+'"'));
  }
});

test('YouTube iframe parser accepts private mode and retains the actual start time',()=>{
  const {youtubeEmbed}=globalThis.CanvaPptx;
  const key='vJY6pORKlGg';
  assert.deepEqual(youtubeEmbed('//www.youtube-nocookie.com/embed/'+key+'?start=2593'),{key,start:2593});
  assert.deepEqual(youtubeEmbed('https://youtube.com/embed/'+key+'?t=42m48s'),{key,start:2568});
  assert.deepEqual(youtubeEmbed('https://www.youtube.com/embed/'+key),{key,start:0});
  for (const src of ['https://youtu.be/'+key,'https://www.youtube.com/watch?v='+key,
    'https://youtube.com.example.org/embed/'+key,'https://youtube.com/embed/invalid',
    'https://www.youtube.com/embed/'+key+'/extra','https://youtube.com@evil.test/embed/'+key])
    assert.equal(youtubeEmbed(src),null);
});

test('PPTX links each online video to its own poster, playback target and click sequence',async()=>{
  const rect={x:0.125,y:0.1,width:0.75,height:0.8};
  const video={...rect,key:'vJY6pORKlGg',start:2593,title:'A & "B"',blob:new Blob(['cover']),order:2};
  const videos=[video,{...video,key:'a-b_c0dEf12',start:0,order:1}];
  const objects=[{...rect,blob:new Blob(['image']),order:3}];
  const lines=[{...rect,runs:[],order:4}];
  const parts=await entries(await build([{...page,objects,videos,lines},page],'fade'));
  const slide=parts.get('ppt/slides/slide1.xml').toString();
  const rels=parts.get('ppt/slides/_rels/slide1.xml.rels').toString();
  assert.match(slide,/title="A &amp; &quot;B&quot;"/);
  assert.match(slide,/<a:videoFile r:link="rId6"\/>[\s\S]*?<a:blip r:embed="rId4"/);
  assert.match(slide,/<a:videoFile r:link="rId7"\/>[\s\S]*?<a:blip r:embed="rId5"/);
  assert.match(slide,/<p:cNvPr id="6" name="Text/);
  assert.match(slide,/spid="4"/);
  assert.match(slide,/spid="5"/);
  assert.equal(slide.match(/ppaction:\/\/media/g).length,2);
  assert.equal(slide.match(/<p:video>/g).length,2);
  const timingIds=[...slide.matchAll(/<p:cTn id="(\d+)"/g)].map(m=>m[1]);
  assert.equal(new Set(timingIds).size,timingIds.length);
  assert.match(rels,/Id="rId6".*\/video" Target="https:\/\/www.youtube.com\/embed\/vJY6pORKlGg\?start=2593&amp;feature=oembed" TargetMode="External"/);
  assert.match(rels,/Id="rId7".*\/embed\/a-b_c0dEf12\?feature=oembed" TargetMode="External"/);
  assert.equal(parts.get('ppt/media/slide1-image2.png').toString(),'cover');
  assert.doesNotMatch(parts.get('ppt/slides/slide2.xml').toString(),/videoFile|timing/);
  await assert.rejects(build([{...page,videos:[{...video,key:'../bad'}]}]),/YouTube/);
});

test('PPTX stores images unchanged, links slides in selection order and applies transitions',async()=>{
  const jpeg = new Blob(['second image'],{type:'image/jpeg'});
  const deck = await build([page,{...page,number:9,blob:jpeg}],'push');
  assert.equal(deck.type,'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  const parts = await entries(deck);
  const xml = path=>parts.get(path).toString();
  assert.match(xml('ppt/presentation.xml'),/cx="12192000" cy="6858000"/);
  assert.match(xml('ppt/slides/slide1.xml'),/name="Trang 4"/);
  assert.match(xml('ppt/slides/slide2.xml'),/name="Trang 9"/);
  assert.match(xml('ppt/slides/slide2.xml'),/<p:push dir="l"/);
  assert.match(xml('ppt/slides/_rels/slide2.xml.rels'),/Target="\.\.\/media\/slide2.jpg"/);
  assert.equal(xml('ppt/media/slide1.png'),'original bytes');
  assert.equal(xml('ppt/media/slide2.jpg'),'second image');
});

test('portrait PPTX escapes editable text and places shapes above the background',async()=>{
  const line = {
    text:'Đổi <chữ> & màu',font:'A "B"',color:'334455',fontSize:0.05,
    x:0.1,y:0.2,width:0.5,height:0.1,bold:true,italic:false,underline:false
  };
  const parts = await entries(await build([{...page,width:1080,height:1920,lines:[line]}],'fade'));
  assert.match(parts.get('ppt/presentation.xml').toString(),/cx="6858000" cy="12192000"/);
  const slide = parts.get('ppt/slides/slide1.xml').toString();
  assert.match(slide,/<\/p:pic>\s*<p:sp>/);
  assert.match(slide,/<a:t>Đổi &lt;chữ&gt; &amp; màu<\/a:t>/);
  assert.match(slide,/typeface="A &quot;B&quot;"/);
  assert.match(slide,/<p:fade\/>/);
});

test('PPTX keeps mixed colors and spacing in one editable line',async()=>{
  const base={font:'Arial',fontSize:0.03,italic:false,underline:false};
  const line={x:0.1,y:0.2,width:0.5,height:0.04,runs:[
    {...base,text:'Thất bại sớm',color:'FF0000',bold:true,spacing:0.001},
    {...base,text:' và thường xuyên',color:'000000',bold:false}
  ]};
  const parts=await entries(await build([{...page,lines:[line]}],'none'));
  const slide=parts.get('ppt/slides/slide1.xml').toString();
  assert.equal(slide.match(/<p:sp>/g).length,1);
  assert.equal(slide.match(/<a:r>/g).length,2);
  assert.match(slide,/spc="54" b="1"[\s\S]*?FF0000[\s\S]*?Thất bại sớm/);
  assert.match(slide,/b="0"[\s\S]*?000000[\s\S]*?<a:t> và thường xuyên/);
});

test('PPTX gives extracted pictures independent relationships and positions before text',async()=>{
  const object={blob:new Blob(['layer']),x:0.25,y:0.5,width:0.5,height:0.25};
  const line={x:0,y:0,width:1,height:0.1,runs:[]};
  const parts=await entries(await build([{...page,objects:[object],lines:[line]},page],'none'));
  const slide=parts.get('ppt/slides/slide1.xml').toString();
  assert.match(slide,/r:embed="rId3"/);
  assert.match(slide,/<a:off x="3048000" y="3429000"/);
  assert.match(slide,/<p:cNvPr id="4" name="Text/);
  assert.match(parts.get('ppt/slides/_rels/slide1.xml.rels').toString(),/rId3.*slide1-image1.png/);
  assert.equal(parts.get('ppt/media/slide1-image1.png').toString(),'layer');
  assert.doesNotMatch(parts.get('ppt/slides/slide2.xml').toString(),/rId3/);
});

test('text can sit between two pictures without changing their media references',async()=>{
  const rect={x:0,y:0,width:0.25,height:0.25};
  const objects=[{...rect,order:3,blob:new Blob(['top'])},{...rect,order:1,blob:new Blob(['bottom'])}];
  const lines=[{...rect,order:2,runs:[]}];
  const parts=await entries(await build([{...page,objects,lines}],'none'));
  const slide=parts.get('ppt/slides/slide1.xml').toString();
  assert.match(slide,/r:embed="rId4"[\s\S]*<p:sp>[\s\S]*r:embed="rId3"/);
  assert.equal(parts.get('ppt/media/slide1-image1.png').toString(),'top');
});

test('PPTX supports a static slide and cancellation while packing',async()=>{
  const parts = await entries(await build([page],'none'));
  assert.doesNotMatch(parts.get('ppt/slides/slide1.xml').toString(),/<p:transition|<p:sp>/);
  let calls=0;
  await assert.rejects(build([page],'none',()=>{
    if (++calls===3) throw Error('cancel');
  }),/cancel/);
});

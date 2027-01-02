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

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {deflateSync, inflateSync} = require('node:zlib');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
require('../pdfmerge.js');
const {range, filename, zip, pdf, mergePdf} = require('../core.js');
const manifest = require('../manifest.json');
const buf = async blob => Buffer.from(await blob.arrayBuffer());
const page = (rgb, extra) => ({width:1,height:1,blob:new Blob([deflateSync(Buffer.from(rgb))]),...extra});
const crc32 = bytes => {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let i=0;i<8;i++) c = (c>>>1) ^ ((c&1) ? 0xedb88320 : 0);
  }
  return (c^0xffffffff)>>>0;
};

test('range handles spaces, en dashes, duplicates and numeric ordering', () => {
  assert.deepEqual(range('10, 2–4,  3-5,1,10', 10), [1,2,3,4,5,10]);
  assert.deepEqual(range('10000',10000),[10000]);
});
test('range rejects malformed, descending, zero and oversized inputs', () => {
  for (const s of ['', '1,', '1.5', '2x', '-1', '0','3-2','11','1--3'])
    assert.throws(()=>range(s,10));
  assert.throws(()=>range('10001',20000));
});
test('filename preserves Vietnamese, removes invalid characters and caps length', () => {
  assert.equal(filename('  Đôn / bài: 1?..  '),'Đôn bài 1');
  assert.equal(filename('x'.repeat(200)), 'x'.repeat(110));
  assert.equal(filename('a\x00b'), 'a b');
});
test('filename handles empty and reserved Windows device names', () => {
  for (const s of [' ','.','***','nul','Com1.txt','LPT9.']) assert.equal(filename(s),'Canva');
  assert.equal(filename('CONTRA'), 'CONTRA');
});

test('ZIP32 local records, central directory, offsets, CRCs and EOCD match the payload', async () => {
  const entries = [Buffer.from([0,0xff,0x50,0x4b]),Buffer.from('abc')];
  let checkpoints=0;
  const blob=await zip(entries.map((b,i)=>({number:[2,10][i],blob:new Blob([b])})), 'png', ()=>checkpoints++);
  assert.equal(blob.type,'application/zip'); assert.equal(checkpoints,2);
  const z=await buf(blob), end=z.length-22;
  assert.equal(z.readUInt32LE(end),0x06054b50);
  assert.equal(z.readUInt16LE(end+8),2); assert.equal(z.readUInt16LE(end+10),2);
  const startDir=z.readUInt32LE(end+16);
  assert.equal(startDir+z.readUInt32LE(end+12),end);
  let l=0,c=startDir;
  entries.forEach((b,i)=>{
    assert.equal(z.readUInt32LE(l),0x04034b50); assert.equal(z.readUInt32LE(c),0x02014b50);
    assert.equal(z.readUInt32LE(c+42),l); assert.equal(z.readUInt16LE(l+8),0);
    const n=z.readUInt16LE(l+26);
    assert.equal(z.readUInt16LE(c+28),n);
    const name=i?'Trang-010.png':'Trang-002.png';
    assert.equal(z.toString('utf8',l+30,l+30+n),name); assert.equal(z.toString('utf8',c+46,c+46+n),name);
    assert.equal(z.readUInt32LE(l+14),crc32(b)); assert.equal(z.readUInt32LE(c+16),crc32(b));
    assert.equal(z.readUInt32LE(l+18),b.length); assert.equal(z.readUInt32LE(c+24),b.length);
    assert.deepEqual(z.subarray(l+30+n,l+30+n+b.length),b);
    l+=30+n+b.length; c+=46+n;
  });
  assert.equal(l,startDir); assert.equal(c,end);
});
test('ZIP aborts on a failed checkpoint, supports an empty archive',async()=>{
  await assert.rejects(()=>zip([{number:1,blob:new Blob(['x'])}],'jpg',()=>{throw Error('cancel');}),/cancel/);
  const empty=await buf(await zip([],'jpg')); assert.equal(empty.length,22); assert.equal(empty.readUInt16LE(10),0);
});

function validateXref(b) {
  const s=b.toString('latin1');
  assert.match(s,/^%PDF-1\.4/);
  const start=Number(s.match(/startxref\s+(\d+)\s+%%EOF\s*$/)[1]);
  const x=s.slice(start).split('\n'); assert.equal(x[0],'xref');
  const [,count]=x[1].split(' ').map(Number); assert.match(x[2],/^0000000000 65535 f/);
  for(let i=1;i<count;i++) {
    const record=x[2+i]; if(record.includes(' f '))continue;
    assert.match(s.slice(Number(record.slice(0,10))), new RegExp('^'+i+' 0 obj\\b'));
  }
  return s;
}
test('raster PDF embeds ordered pages and compressed RGB data with valid byte offsets',async()=>{
  const blob=pdf([page([0,255,32],{pageWidth:144,pageHeight:72}),page([7,8,9])]);
  assert.equal(blob.type,'application/pdf');
  const b=await buf(blob),s=validateXref(b);
  assert.match(s,/\/Count 2 \/Kids \[3 0 R 6 0 R\]/);
  assert.match(s,/\/MediaBox \[0 0 144 72\]/); assert.match(s,/\/MediaBox \[0 0 0\.75 0\.75\]/);
  const re=/\/Filter \/FlateDecode \/Length (\d+) >>\nstream\n/g;
  const rgb=[...s.matchAll(re)].map(m=>[...inflateSync(b.subarray(m.index+m[0].length,m.index+m[0].length+Number(m[1])))]);
  assert.deepEqual(rgb,[[0,255,32],[7,8,9]]);
});
test('mergePdf remaps pages, deduplicates identical images, preserves title and correct Producer',async()=>{
  const input=await buf(pdf([page([1,2,3],{pageWidth:200,pageHeight:100})]));
  const second=await buf(pdf([page([1,2,3],{pageWidth:80,pageHeight:160})]));
  let calls=0;
  const merged=await mergePdf([input,second],'Đôn',()=>calls++);
  assert.equal(merged.type,'application/pdf'); assert.equal(calls,2);
  const s=validateXref(await buf(merged));
  assert.match(s,/\/Count\s*2/); assert.match(s,/\/Title\s*<feff011000f4006e>/i);
  assert.ok(s.includes('/Producer (Canva Downloader '+manifest.version+')'));
  assert.equal((s.match(/\/Subtype\s*\/Image\b/g)||[]).length,1);
  const kids=s.match(/\/Kids\s*\[([^\]]*)\]/)[1].match(/\d+(?= 0 R)/g);
  assert.equal(kids.length,2); assert.notEqual(kids[0],kids[1]);
  for(const [i,id] of kids.entries()){
    const body=s.slice(s.indexOf('\n'+id+' 0 obj')).split('endobj')[0];
    assert.match(body,/\/Parent\s*2 0 R/);
    assert.match(body,i ? /\/MediaBox\s*\[0 0 80 160\]/ : /\/MediaBox\s*\[0 0 200 100\]/);
  }
});
test('extension runtime manifest wins without Node APIs, including untitled PDFs',async()=>{
  const env={Blob,chrome:{runtime:{getManifest:()=>({version:'9.8.7'})}}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../pdfmerge.js'),'utf8'),env);
  const b=await buf(pdf([page([1,2,3])]));
  const result=validateXref(await buf(await env.CanvaPdfMerge.merge([b])));
  assert.ok(result.includes('/Producer (Canva Downloader 9.8.7)')); assert.doesNotMatch(result,/\/Title\b/);
});
test('mergePdf rejects empty, malformed and cancelled input',async()=>{
  await assert.rejects(()=>mergePdf([])); await assert.rejects(()=>mergePdf([Buffer.from('bad')]));
  await assert.rejects(()=>mergePdf([Buffer.from('bad')],'',()=>{throw Error('cancelled');}),/cancelled/);
});

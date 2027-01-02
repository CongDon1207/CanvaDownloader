'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
require('../media.js');
const {format}=globalThis.CanvaMedia;

test('Drive video ID is read from a direct preview or a single Canva embed wrapper',()=>{
  const {driveVideoId}=globalThis.CanvaMedia;
  const id='1-drive_File012345';
  const wrap=url=>'https://canva-embed.com/api/iframe?url='+encodeURIComponent(url)+'&key=unused';
  const url='https://drive.google.com/file/d/'+id+'/view?usp=sharing';
  assert.equal(driveVideoId(wrap(url)),id);
  assert.equal(driveVideoId(url.replace('view','preview')),id);
  for (const invalid of [wrap(wrap(url)),wrap('https://example.org/file/d/'+id+'/view'),
    url.replace('https:','http:'),url.replace(id,'invalid%2Fpath'),url.replace('.com/','.com.example.org/'),
    wrap(url).replace('canva-embed.com','other.test'),'about:blank']) assert.equal(driveVideoId(invalid),null);
});

test('recognizes image and video headers independently of filenames and MIME hints',()=>{
  for (const sig of ['GIF87a','GIF89a']) assert.equal(format(Buffer.from(sig),false),'gif');
  assert.equal(format(Buffer.from('\x89PNG\r\n\x1a\n','latin1'),false),'png');
  const webp=Buffer.from('RIFF....WEBPVP8X....\x02');
  assert.equal(format(webp,false),'webp');
  webp[20]=0;
  assert.equal(format(webp,false),null);
  assert.equal(format(Buffer.from('....ftypisom'),true),'mp4');
  assert.equal(format(Buffer.from('....ftypavif'),true),null);
  assert.equal(format(Buffer.from('\x1aE\xdf\xa3.....webm','latin1'),true),'webm');
  assert.equal(format(Buffer.from('<html>login</html>'),true),null);
  assert.equal(format(Buffer.from('GIF89a'),true),null);
});

function setup(fetch) {
  const env={fetch,AbortController,setTimeout,setInterval,clearTimeout,clearInterval,Blob,
    getComputedStyle:()=>({objectFit:'fill'}),
    ImageDecoder:class {
      constructor(){this.tracks={selectedTrack:{animated:true,frameCount:5}};}
      close(){}
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../media.js'),'utf8'),env);
  const slide={};
  const img={tagName:'IMG',currentSrc:'blob:https://www.canva.com/sample',parentElement:slide,
    checkVisibility:()=>true,closest:()=>null,
    getBoundingClientRect:()=>({left:-10,top:10,right:90,bottom:60,width:100,height:50})};
  const box={node:slide,x:0,y:0,width:100,height:100};
  slide.querySelectorAll=()=>[img,{...img},{...img,checkVisibility:()=>false}];
  return {box,img,collect:env.CanvaMedia.collect};
}

test('source GIF is read once, retains transparency bytes and is cropped without resizing',async()=>{
  let requests=0;
  const {box,img,collect}=setup(async(url,init)=>{
    requests++;
    assert.equal(init.credentials,'omit');
    return new Response('GIF89a example');
  });
  const result=await collect(box,new Map([[img,5]]),()=>{},{animation:true});
  assert.equal(requests,1);
  assert.equal(result.frames.length,2);
  const item=result.frames[0].item;
  assert.equal(item.blob,result.frames[1].item.blob);
  assert.equal(item.blob.type,'image/gif');
  assert.equal(await item.blob.text(),'GIF89a example');
  assert.equal(item.order,5);
  assert.equal(item.width,0.9);
  assert.deepEqual([...item.crop],[10000,0,0,0]);
});

test('opt-out prevents network access and unreadable videos stay in the static capture',async()=>{
  let requests=0;
  const {box,img,collect}=setup(async()=>{requests++;return new Response('....ftypisom',{status:206});});
  img.tagName='VIDEO';
  box.node.querySelectorAll=()=>[img];
  await collect(box,null,()=>{},{localVideo:false,animation:true});
  assert.equal(requests,0);
  const result=await collect(box,null,()=>{},{localVideo:true});
  assert.equal(requests,1);
  assert.equal(result.skipped,1);
  assert.equal(result.frames.length,0);
  await assert.rejects(collect(box,null,()=>{throw Error('cancelled');},{localVideo:true}),/cancelled/);
});

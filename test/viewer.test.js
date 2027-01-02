'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function node(x,y,width,height,sidebar=false,hidden=false){
  return {style:{transform:'scale(1)'},hidden,closest:()=>sidebar?{}:null,
    getBoundingClientRect:()=>({x,y,left:x,top:y,right:x+width,bottom:y+height,width,height})};
}
function view(primary,scaled=[],custom={}){
  const main={getBoundingClientRect:()=>({x:0,y:0,width:1280,height:800}),
    querySelectorAll:sel=>sel.startsWith('[style*="touch-action"]')?primary:scaled};
  const env={innerWidth:1280,innerHeight:800,document:{querySelector:sel=>sel==='main'?main:null},
    getComputedStyle:n=>({visibility:n.hidden?'hidden':'visible',opacity:'1'}),...custom};
  vm.runInNewContext(read('viewer.js'),env);return env.CanvaView;
}
test('frame finds off-center slide with sidebar without picking a thumbnail',()=>{
  const slide=node(365,145,880,495),thumb=node(35,70,130,75),sidebar=node(0,0,1200,740,true);
  assert.equal(view([sidebar,thumb,slide]).frame().node,slide);
});
test('frame rejects hidden, clipped and undersized nodes and supports a scaled fallback',()=>{
  const slide=node(30,90,870,490);
  assert.equal(view([node(20,50,800,450,false,true),node(1180,60,360,240),node(30,30,60,35)],[slide]).frame().node,slide);
  assert.equal(view([node(0,680,760,400)],[]).frame(),null);
});
test('a known slide wrapper outranks unrelated scaled layers',()=>{
  const slide=node(280,50,720,405);
  assert.equal(view([slide],[node(0,0,1280,800)]).frame().node,slide);
});
test('nested z-index stays inside its parent and equal siblings keep DOM order',()=>{
  const layer=(zIndex,...children)=>({zIndex,children,childElementCount:children.length});
  const front=layer('4'), text=layer('2'), inner=layer('99'), back=layer('1',inner), last=layer('4');
  const viewer=view([],[],{getComputedStyle:n=>({position:'absolute',zIndex:n.zIndex,willChange:'auto'})});
  const order=viewer.layerOrder(layer('auto',front,text,back,last));
  assert.deepEqual([...order.keys()],[back,inner,text,front,last]);
});
test('if startup is cancelled after Chrome attached, release debugger immediately',async()=>{
  const sent=[];const v=view([],[],{
    chrome:{runtime:{sendMessage:async m=>{sent.push(m.type);return {ok:true};}}},
    requestAnimationFrame:f=>f(),setTimeout:f=>f()
  });
  await assert.rejects(()=>v.beginSession(null,()=>{throw Error('cancel');}),/cancel/);
  assert.deepEqual(sent,['debuggerBegin','debuggerEnd']);
});
test('popup injects the viewer scripts and limits host access to the Drive download origin',async()=>{
  const calls=[],version={},p={},manifest=JSON.parse(read('manifest.json'));
  const ctx=vm.createContext({URL,window:{close:()=>calls.push('close')},
    document:{getElementById:()=>version,querySelector:()=>p},chrome:{
      runtime:{getManifest:()=>manifest},tabs:{query:async()=>[{id:17,url:'https://www.canva.com/design/ID/view'}]},
      scripting:{executeScript:async o=>calls.push(JSON.parse(JSON.stringify(o)))}}});
  vm.runInContext(read('scope.js'),ctx);await vm.runInContext(read('launch.js'),ctx);
  assert.equal(version.textContent,'v'+manifest.version);
  assert.deepEqual(manifest.host_permissions,['https://drive.usercontent.google.com/*']);
  assert.deepEqual(calls,[{target:{tabId:17},files:['pdfmerge.js','core.js','vendor/gifenc.js','media.js','pptx.js','viewer.js','panel.js']},'close']);
  assert.equal(manifest.action.default_popup,'launch.html');assert.equal(manifest.background.service_worker,'capture.js');
});

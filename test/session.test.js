'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const url='https://www.canva.com/design/TEST/view';
function harness(){
  const storage={},attached=new Set(),calls=[], tab={id:7,windowId:1,url};
  const sender={tab,frameId:0,url,documentId:'document-A'};
  function startWorker(){
    let listener,remove;
    const chrome={
      storage:{session:{get:async k=>({[k]:storage[k]}),set:async o=>Object.assign(storage,o),remove:async k=>{delete storage[k];}}},
      runtime:{onMessage:{addListener:fn=>{listener=fn;}},onConnect:{addListener:()=>{}}},
      tabs:{query:async()=>[tab],onRemoved:{addListener:fn=>{remove=fn;}}},
      debugger:{
        attach:async ({tabId})=>{calls.push('attach');if(attached.has(tabId))throw Error('Another debugger is already attached');attached.add(tabId);},
        detach:async ({tabId})=>{calls.push('detach');if(!attached.delete(tabId))throw Error('Debugger is not attached');},
        sendCommand:async ({tabId},method)=>{calls.push(method);if(!attached.has(tabId))throw Error('Debugger is not attached');return {data:'encoded'};}
      }
    };
    const ctx=vm.createContext({chrome,URL,setTimeout,Promise});
    ctx.importScripts=name=>vm.runInContext(source(name),ctx);
    vm.runInContext(source('capture.js'),ctx);
    return {
      send:(type,extra={},from=sender)=>new Promise(resolve=>{
        if(!listener({type,...extra},from,resolve)) resolve(undefined);
      }), removed:()=>remove(tab.id)
    };
  }
  return {storage,attached,calls,tab,sender,startWorker};
}
test('worker replacement during pause: existing CDP attachment handles image and PDF without a second attach',async()=>{
  const h=harness(), original=h.startWorker();
  assert.equal((await original.send('debuggerBegin',{emulation:{width:1920,height:1080,deviceScaleFactor:2}})).ok,true);
  const resumed=h.startWorker(); // A wholly new JS global, not a timer mock.
  assert.equal((await resumed.send('cdpShot',{clip:{x:0,y:0,width:100,height:50,scale:1}})).data,'encoded');
  assert.equal((await resumed.send('printPdf',{paperWidth:2,paperHeight:1})).data,'encoded');
  assert.equal((await resumed.send('debuggerEnd')).ok,true);
  assert.equal(h.calls.filter(c=>c==='attach').length,1);
  assert.ok(h.calls.includes('Emulation.clearDeviceMetricsOverride'));
  assert.equal(h.attached.size,0);assert.deepEqual(h.storage,{});
});
test('transparent object capture resets the background before capturing the slide',async()=>{
  const h=harness(),w=h.startWorker();
  await w.send('debuggerBegin');
  await w.send('cdpShot',{transparent:true,format:'png'});
  await w.send('cdpShot',{format:'png'});
  const background='Emulation.setDefaultBackgroundColorOverride';
  assert.deepEqual(h.calls.slice(-4),[background,'Page.captureScreenshot',background,'Page.captureScreenshot']);
  await w.send('debuggerEnd');
});
test('user detach during pause is reported, never automatically reattached',async()=>{
  const h=harness(),w=h.startWorker();
  await w.send('debuggerBegin');h.attached.delete(h.tab.id);
  assert.match((await h.startWorker().send('cdpShot')).error,/ngắt/);
  assert.equal(h.calls.filter(x=>x==='attach').length,1);
  assert.deepEqual(h.storage,{});
});
test('stale document cannot capture or end newer document’s session',async()=>{
  const h=harness(),w=h.startWorker();await w.send('debuggerBegin');
  const other={...h.sender,documentId:'document-B'};
  assert.match((await w.send('printPdf',{},other)).error,/Phiên/);
  await w.send('debuggerEnd',{},other);assert.equal(h.attached.size,1);
  await w.send('debuggerBegin',{},other);await w.send('debuggerEnd');
  assert.equal((await w.send('cdpShot',{},other)).data,'encoded');
  await w.send('debuggerEnd',{},other);assert.equal(h.attached.size,0);
});
test('active tab and viewer checks survive worker replacement; cleanup is allowed after switching',async()=>{
  const h=harness(),w=h.startWorker();await w.send('debuggerBegin');
  assert.match((await w.send('cdpShot',{}, {...h.sender,frameId:1})).error,/Chỉ hỗ trợ/);
  h.tab.url='https://example.org';assert.match((await w.send('cdpShot')).error,/Tab đã thay đổi/);
  await w.send('debuggerEnd');assert.deepEqual(h.storage,{});
});
test('a debugger already in use by DevTools is not detached or stolen',async()=>{
  const h=harness(),w=h.startWorker();h.attached.add(h.tab.id);
  assert.match((await w.send('debuggerBegin')).error,/F12/);
  assert.deepEqual(h.calls,['attach']);assert.deepEqual(h.storage,{});
});
test('closing a tab clears the saved owner',async()=>{
  const h=harness(),w=h.startWorker();await w.send('debuggerBegin');w.removed();
  await new Promise(r=>setImmediate(r));assert.deepEqual(h.storage,{});
});

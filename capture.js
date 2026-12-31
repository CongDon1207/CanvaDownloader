importScripts('scope.js');

let lastShot = 0;
let busy = false;
// Only in-flight operations live in RAM. Session ownership must survive an MV3
// worker restart. session storage is extension-private by default and cleared
// on browser restart, just like the debugger attachment.
const sessionKey = tabId => 'canvaDebugger:' + tabId;
const pending = new Map();
function inTab(tabId, operation) {
  const task = (pending.get(tabId) || Promise.resolve()).then(operation, operation);
  pending.set(tabId, task);
  task.finally(() => { if (pending.get(tabId) === task) pending.delete(tabId); }).catch(() => {});
  return task;
}
async function owner(tabId) {
  const key = sessionKey(tabId);
  return (await chrome.storage.session.get(key))[key];
}
function forget(tabId) { return chrome.storage.session.remove(sessionKey(tabId)); }

chrome.tabs.onRemoved.addListener(tabId => {
  inTab(tabId, () => forget(tabId)).catch(() => {});
});

async function checkTab(sender) {
  const {tab, frameId, url} = sender;
  if (!tab || frameId !== 0 || !sender.documentId || !isViewer(url)) throw new Error('Chỉ hỗ trợ trang xem Canva.');
  const [current] = await chrome.tabs.query({active: true, windowId: tab.windowId});
  if (current?.id !== tab.id || !isViewer(current.url) ||
      new URL(current.url).pathname !== new URL(url).pathname) {
    throw new Error('Tab đã thay đổi. Hãy quay lại trang Canva và thử lại.');
  }
  return tab;
}

async function assertAttached(tabId, sender) {
  if (await owner(tabId) !== sender.documentId) throw new Error('Phiên xuất chất lượng cao đã kết thúc. Hãy thử lại.');
}
async function command(tabId, method, params) {
  try {
    // Chrome itself verifies that THIS extension is still attached. Never
    // automatically reattach after explicit detach or adoption by DevTools.
    return await chrome.debugger.sendCommand({tabId}, method, params);
  } catch (err) {
    if (!/not attached|no tab with given id|target (?:was )?closed|detached/i.test(String(err?.message || err))) throw err;
    await forget(tabId);
    throw new Error('Kết nối xuất chất lượng cao đã ngắt. Nếu vừa đóng thanh gỡ lỗi hoặc mở F12, hãy bắt đầu lượt xuất mới.');
  }
}
async function capture(sender) {
  const tab = await checkTab(sender);
  if (busy) throw new Error('Một lượt chụp khác đang chạy.');
  busy = true;
  try {
    const delay = 600 - (Date.now() - lastShot);
    if (delay > 0) await new Promise(r => setTimeout(r, delay));
    await checkTab(sender);
    lastShot = Date.now();
    const data = await chrome.tabs.captureVisibleTab(tab.windowId, {format: 'png'});
    await checkTab(sender);
    return {data};
  } finally {
    busy = false;
  }
}

async function debuggerBegin(sender, message) {
  const tab = await checkTab(sender);
  if (await owner(tab.id)) {
    await chrome.debugger.detach({tabId: tab.id}).catch(() => {});
    await forget(tab.id);
  }
  try {
    await chrome.debugger.attach({tabId: tab.id}, '1.3');
  } catch (err) {
    const msg = String(err?.message || err);
    if (/already attached|devtools|another debugger/i.test(msg)) {
      throw new Error('Không bật được chế độ xuất nét cao. Hãy đóng bảng Kiểm tra (F12) trên tab này rồi thử lại, hoặc chọn kích thước Theo màn hình.');
    }
    throw new Error('Không bật được chế độ xuất nét cao: ' + msg);
  }
  try {
    await chrome.storage.session.set({[sessionKey(tab.id)]: sender.documentId});
    if (message.emulation) {
      await chrome.debugger.sendCommand(
        {tabId: tab.id},
        'Emulation.setDeviceMetricsOverride',
        {
          width: message.emulation.width,
          height: message.emulation.height,
          deviceScaleFactor: message.emulation.deviceScaleFactor,
          mobile: false
        }
      );
    }
    await checkTab(sender);
  } catch (err) {
    await chrome.debugger.detach({tabId: tab.id}).catch(() => {});
    await forget(tab.id);
    throw err;
  }
  return {ok: true};
}

async function debuggerEnd(sender) {
  const tabId = sender.tab?.id;
  // Cleanup must also work after the user has switched tabs. An older
  // document may not release a newer document's attachment.
  if (tabId != null && sender.frameId === 0 && sender.documentId && await owner(tabId) === sender.documentId) {
    await chrome.debugger.sendCommand({tabId}, 'Emulation.setEmulatedMedia', {media: ''}).catch(() => {});
    await chrome.debugger.sendCommand({tabId}, 'Emulation.clearDeviceMetricsOverride').catch(() => {});
    await chrome.debugger.detach({tabId}).catch(() => {});
    await forget(tabId);
  }
  return {ok: true};
}

async function printPdf(sender, message) {
  const tab = await checkTab(sender);
  await assertAttached(tab.id, sender);
  if (busy) throw new Error('Một lượt chụp khác đang chạy.');
  busy = true;
  try {
    await command(tab.id, 'Emulation.setEmulatedMedia', {media: 'screen'});
    const res = await command(
      tab.id,
      'Page.printToPDF',
      {
        paperWidth: message.paperWidth,
        paperHeight: message.paperHeight,
        marginTop: 0,
        marginBottom: 0,
        marginLeft: 0,
        marginRight: 0,
        printBackground: true,
        preferCSSPageSize: false,
        pageRanges: '1',
        generateTaggedPDF: false,
        generateDocumentOutline: false
      }
    );
    await checkTab(sender);
    return {data: res.data};
  } finally {
    busy = false;
  }
}

async function cdpShot(sender, message) {
  const tab = await checkTab(sender);
  await assertAttached(tab.id, sender);
  if (busy) throw new Error('Một lượt chụp khác đang chạy.');
  busy = true;
  try {
    const format = message.format === 'jpeg' ? 'jpeg' : 'png';
    const params = {format, clip: message.clip, fromSurface: true};
    if (format === 'jpeg') params.quality = message.quality;
    let res;
    if (message.transparent && format==='png') {
      const background = 'Emulation.setDefaultBackgroundColorOverride';
      await command(tab.id, background, {color:{r:0,g:0,b:0,a:0}});
      try {
        res = await command(tab.id, 'Page.captureScreenshot', params);
      } finally {
        await command(tab.id, background, {});
      }
    } else {
      res = await command(tab.id, 'Page.captureScreenshot', params);
    }
    await checkTab(sender);
    return {data: res.data};
  } finally {
    busy = false;
  }
}

const handlers = {capture, debuggerBegin, debuggerEnd, printPdf, cdpShot};

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!Object.hasOwn(handlers, message?.type) || sender.tab?.id == null) return;
  inTab(sender.tab.id, () => handlers[message.type](sender, message))
    .then(respond, err => respond({error: err?.message || String(err)}));
  return true;
});

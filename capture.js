importScripts('scope.js');

let lastShot = 0;
let busy = false;
const sessions = new Map();

chrome.debugger.onDetach.addListener((source, reason) => {
  if (source.tabId != null && sessions.has(source.tabId)) {
    sessions.get(source.tabId).detachedReason = reason;
  }
});

chrome.tabs.onRemoved.addListener(tabId => {
  sessions.delete(tabId);
});

async function checkTab(sender) {
  const {tab, frameId, url} = sender;
  if (!tab || frameId !== 0 || !isViewer(url)) throw new Error('Chỉ hỗ trợ trang xem Canva.');
  const [current] = await chrome.tabs.query({active: true, windowId: tab.windowId});
  if (current?.id !== tab.id || !isViewer(current.url) ||
      new URL(current.url).pathname !== new URL(url).pathname) {
    throw new Error('Tab đã thay đổi. Hãy quay lại trang Canva và thử lại.');
  }
  return tab;
}

function assertAttached(tabId) {
  const s = sessions.get(tabId);
  if (!s || s.detachedReason) {
    throw new Error(
      s?.detachedReason === 'canceled_by_user'
        ? 'Bạn đã tắt chế độ xuất chất lượng cao trên thanh thông báo Chrome.'
        : 'Kết nối chế độ xuất chất lượng cao đã bị ngắt. Hãy thử lại.'
    );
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
  await chrome.debugger.detach({tabId: tab.id}).catch(() => {});
  try {
    await chrome.debugger.attach({tabId: tab.id}, '1.3');
  } catch (err) {
    const msg = String(err?.message || err);
    if (/already attached|devtools|another debugger/i.test(msg)) {
      throw new Error('Không bật được chế độ xuất nét cao. Hãy đóng bảng Kiểm tra (F12) trên tab này rồi thử lại, hoặc chọn kích thước Theo màn hình.');
    }
    throw new Error('Không bật được chế độ xuất nét cao: ' + msg);
  }
  sessions.set(tab.id, {detachedReason: null});
  if (message.emulation) {
    try {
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
    } catch (err) {
      sessions.delete(tab.id);
      await chrome.debugger.detach({tabId: tab.id}).catch(() => {});
      throw err;
    }
  }
  return {ok: true};
}

async function debuggerEnd(sender) {
  const tabId = sender.tab?.id;
  if (tabId != null) {
    sessions.delete(tabId);
    await chrome.debugger.sendCommand({tabId}, 'Emulation.setEmulatedMedia', {media: ''}).catch(() => {});
    await chrome.debugger.sendCommand({tabId}, 'Emulation.clearDeviceMetricsOverride').catch(() => {});
    await chrome.debugger.detach({tabId}).catch(() => {});
  }
  return {ok: true};
}

async function printPdf(sender, message) {
  const tab = await checkTab(sender);
  assertAttached(tab.id);
  if (busy) throw new Error('Một lượt chụp khác đang chạy.');
  busy = true;
  try {
    await chrome.debugger.sendCommand({tabId: tab.id}, 'Emulation.setEmulatedMedia', {media: 'screen'});
    const res = await chrome.debugger.sendCommand(
      {tabId: tab.id},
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
  assertAttached(tab.id);
  if (busy) throw new Error('Một lượt chụp khác đang chạy.');
  busy = true;
  try {
    const format = message.format === 'jpeg' ? 'jpeg' : 'png';
    const params = {format, clip: message.clip, fromSurface: true};
    if (format === 'jpeg') params.quality = message.quality;
    const res = await chrome.debugger.sendCommand({tabId: tab.id}, 'Page.captureScreenshot', params);
    await checkTab(sender);
    return {data: res.data};
  } finally {
    busy = false;
  }
}

const handlers = {capture, debuggerBegin, debuggerEnd, printPdf, cdpShot};

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const handler = message?.type && handlers[message.type];
  if (!handler) return;
  handler(sender, message).then(respond, err => respond({error: err?.message || String(err)}));
  return true;
});

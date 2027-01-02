(async () => {
  document.getElementById('version').textContent = 'v' + chrome.runtime.getManifest().version;
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
  if (!isViewer(tab?.url)) {
    document.querySelector('p').textContent =
      'Hãy mở link canva.link, đợi chuyển đến trang xem Canva (/design/…/view), rồi bấm lại biểu tượng tiện ích.';
    return;
  }
  await chrome.scripting.executeScript({
    target: {tabId: tab.id}, files: ['pdfmerge.js', 'core.js', 'vendor/gifenc.js', 'media.js', 'pptx.js', 'viewer.js', 'panel.js']
  });
  window.close();
})().catch(() => {
  document.querySelector('p').textContent = 'Chưa mở được tiện ích. Hãy tải lại trang Canva rồi thử lại.';
});

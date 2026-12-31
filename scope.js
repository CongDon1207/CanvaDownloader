function isViewer(url) {
  try {
    const u = new URL(url);
    return ['https://www.canva.com', 'https://canva.com'].includes(u.origin) &&
      /^\/design\/[^/]+\/(?:[^/]+\/)?view\/?$/.test(u.pathname);
  } catch {
    return false;
  }
}

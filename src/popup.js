'use strict';
// Toggle "app mode on this site". The site name comes from the content script,
// so the extension needs no "tabs" permission.
(async () => {
  const box = document.getElementById('auto');
  const text = document.getElementById('text');
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  let host;
  try {
    host = await browser.tabs.sendMessage(tab.id, { type: 'getHost' });
  } catch (e) {
    text.textContent = 'Not available on this page';
    return;
  }
  text.textContent = 'Open ' + host + ' in app mode';
  const { autoSites = [] } = await browser.storage.local.get('autoSites');
  box.checked = autoSites.includes(host);
  box.disabled = false;
  box.addEventListener('change', async () => {
    const { autoSites: list = [] } = await browser.storage.local.get('autoSites');
    const next = list.filter((h) => h !== host);
    if (box.checked) next.push(host);
    await browser.storage.local.set({ autoSites: next });
  });
})();

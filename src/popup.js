'use strict';
// Settings: auto fullscreen per site and the side of the pull tab.
// The current site's name comes from the content script, so the extension
// needs no "tabs" permission.

const getSites = async () => (await browser.storage.local.get('autoSites')).autoSites || [];
const setSites = (list) => browser.storage.local.set({ autoSites: list });

const box = document.getElementById('auto');
const note = document.getElementById('autoNote');
let host = null;

function renderSites(list) {
  const ul = document.getElementById('sites');
  ul.replaceChildren();
  for (const site of list) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = site;
    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.addEventListener('click', async () => setSites((await getSites()).filter((h) => h !== site)));
    li.append(name, remove);
    ul.append(li);
  }
  document.getElementById('empty').hidden = list.length > 0;
  if (host) {
    box.checked = list.includes(host);
    note.hidden = !box.checked;
  }
}

browser.storage.onChanged.addListener((changes) => {
  if (changes.autoSites) renderSites(changes.autoSites.newValue || []);
});

(async () => {
  const left = document.getElementById('left');
  const { tabLeft = false } = await browser.storage.local.get('tabLeft');
  left.checked = tabLeft;
  left.addEventListener('change', () => browser.storage.local.set({ tabLeft: left.checked }));
})();

(async () => {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  try {
    host = await browser.tabs.sendMessage(tab.id, { type: 'getHost' });
  } catch (e) {
    host = null; // a browser page (about:, add-ons store) runs no content scripts
  }
  if (host) {
    document.getElementById('text').textContent = 'Auto fullscreen on ' + host;
    box.disabled = false;
    box.addEventListener('change', async () => {
      const next = (await getSites()).filter((h) => h !== host);
      if (box.checked) next.push(host);
      await setSites(next);
    });
  }
  renderSites(await getSites());
})();

// Isolated content script: the pull tab and the app mode state.
// App mode = <html> is fullscreen, so Firefox hides its address bar. The host
// element carries `active` while it is on; page-guard.js reads it.
// How it all fits together: https://github.com/eegov/tap-to-fullscreen/blob/master/HOW-IT-WORKS.md
'use strict';

const root = document.documentElement;
const fsElement = () => document.fullscreenElement; // native value (Xray view)

// ---------- DOM ----------
// After an extension update or reload the old copy's host stays in the DOM; drop it.
document.querySelectorAll('fullscreen-pull-tab').forEach((el) => el.remove());
// Closed shadow root: page CSS cannot restyle it, page scripts cannot reach inside.
const host = document.createElement('fullscreen-pull-tab');
const shadow = host.attachShadow({ mode: 'closed' });
shadow.innerHTML = `
<style>
  :host { all: initial; }
  .tab {
    position: fixed; right: 0; top: 50%; z-index: 2147483647;
    width: 22px; height: 56px; transform: translateY(-50%);
    background: rgba(42, 42, 46, .85); border-radius: 10px 0 0 10px;
    display: flex; align-items: center; justify-content: center;
    touch-action: none; user-select: none; -webkit-user-select: none;
  }
  .tab.left { right: auto; left: 0; border-radius: 0 10px 10px 0; }
  .tab.hidden { display: none; }
  .tab.moving { background: rgba(80, 80, 200, .9); }
  .grip { width: 4px; height: 26px; border-radius: 2px; background: #e2e2e2; }
</style>
<div class="tab" title="Hide address bar"><div class="grip"></div></div>`;
const tab = shadow.querySelector('.tab');

function attachHost() {
  if (!host.isConnected) root.appendChild(host);
}

// Tab position: a share of the window height, applied in px. A % top would be
// recomputed when Firefox's address bar slides away on scroll, and the tab
// would jump; px keep it moving smoothly with the page. Recomputed only when
// the screen rotates.
let tabFrac = 0.5;
const placeTab = () => { tab.style.top = Math.round(tabFrac * innerHeight) + 'px'; };
// At document_start the page's mobile viewport is not applied yet, so wait.
const placeTabWhenReady = () => {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', placeTab, { once: true });
  } else placeTab();
};
placeTabWhenReady();

// ---------- state ----------
// appMode: the user wants the address bar hidden on this page. It survives the
// player's own fullscreen: when the video leaves fullscreen, app mode comes back.
// pending: our request for <html> fullscreen is in flight.
// ours: <html> is fullscreen because of that request (not because the page
// asked for it). Stays true while the video's fullscreen sits on top of it.
let appMode = false;
let pending = false;
let ours = false;
let prevFs = null;
let reenterArmed = false;
let requestId = 0;

// page-guard.js reads `active`; it only matters while <html> is fullscreen.
const refreshActive = () => host.toggleAttribute('active', ours || pending);

function enterAppMode() {
  appMode = true;
  if (fsElement() || pending) return;
  pending = true;
  const id = ++requestId;
  refreshActive();
  insertNeutralVideo();
  // Before fullscreenchange, or it rides along as the page slides up.
  tab.classList.add('hidden');
  root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {
    tab.classList.toggle('hidden', !!fsElement());
    // Refused. Keep `pending` a moment: fullscreenerror comes after this.
    setTimeout(() => {
      if (pending && id === requestId) { pending = false; refreshActive(); }
    }, 500);
    armReenter();
  });
}

function exitAppMode() {
  appMode = false;
  disarmReenter();
  if (fsElement()) document.exitFullscreen().catch(() => {});
}

// App mode comes back on the next tap (bubble-phase `click`):
// https://github.com/eegov/tap-to-fullscreen/blob/master/HOW-IT-WORKS.md#bringing-app-mode-back
function onNextTap(e) {
  if (!e.isTrusted || e.composedPath().includes(host)) return; // our tab handles itself
  if (host.hasAttribute('page-req')) return;
  if (appMode && !fsElement()) enterAppMode();
}
function armReenter() {
  if (reenterArmed) return;
  reenterArmed = true;
  window.addEventListener('click', onNextTap);
}
function disarmReenter() {
  reenterArmed = false;
  window.removeEventListener('click', onNextTap);
}

// Keeps the user's orientation when app mode starts during playback:
// https://github.com/eegov/tap-to-fullscreen/blob/master/HOW-IT-WORKS.md#screen-rotation
function insertNeutralVideo() {
  const v = document.createElement('video');
  v.style.setProperty('display', 'none', 'important');
  root.prepend(v);
  setTimeout(() => v.remove(), 1500);
}

// Drops orientation locks while app mode is on (YouTube's player leaves one).
function releaseOrientation() {
  if (!(ours && fsElement() === root)) return; // the page's own fullscreen may lock it
  try { screen.orientation.unlock(); } catch (e) { /* not supported */ }
}
screen.orientation.addEventListener('change', releaseOrientation);
screen.orientation.addEventListener('change', () => setTimeout(placeTab, 300)); // after the resize

// Window capture listeners, added before any page script: changes that only
// concern app mode never reach the page. https://github.com/eegov/tap-to-fullscreen/blob/master/HOW-IT-WORKS.md#why-youtube-broke
let pageSaw = null; // what the page last saw for fullscreenchange

window.addEventListener('fullscreenchange', (e) => {
  if (!e.isTrusted) return;
  const now = fsElement();
  const wasOurs = ours;
  if (now === root && pending) ours = true;
  if (now === root) pending = false;
  if (!now) ours = false;
  refreshActive();

  if (ours && now === root) {
    if (prevFs && prevFs !== root) releaseOrientation(); // back from the video
    appMode = true;
    disarmReenter();
  } else if (!now && wasOurs && prevFs === root) {
    // The user left app mode (Back gesture or our tab).
    appMode = false;
    disarmReenter();
  } else if (!now && prevFs && appMode) {
    // A page element (the video) left fullscreen and took app mode with it.
    armReenter();
  }
  prevFs = now;
  // The tab shows only while the address bar is visible.
  tab.classList.toggle('hidden', !!now);

  // Changes that do not involve app mode always reach the page.
  const seen = ours && now === root ? null : now;
  if ((wasOurs || ours) && seen === pageSaw) e.stopImmediatePropagation();
  else pageSaw = seen;
}, true);

// A refused app-mode request is not the page's business either.
window.addEventListener('fullscreenerror', (e) => {
  if (!e.isTrusted || e.target !== root || !pending) return;
  pending = false;
  refreshActive();
  e.stopImmediatePropagation();
}, true);

// ---------- pull tab ----------
// Tap toggles app mode, a vertical drag moves the tab: https://github.com/eegov/tap-to-fullscreen/blob/master/HOW-IT-WORKS.md#the-pull-tab
let start = null;        // {x, y} of the current touch, null when none
let moving = false;
let justMoved = false;   // swallow the click that follows a drag
tab.addEventListener('pointerdown', (e) => {
  start = { x: e.clientX, y: e.clientY };
  moving = false;
  justMoved = false;
  tab.setPointerCapture(e.pointerId);
});
tab.addEventListener('pointermove', (e) => {
  if (!start) return;
  if (!moving && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) return;
  moving = true;
  tab.classList.add('moving');
  e.preventDefault();
  tabFrac = Math.min(0.95, Math.max(0.05, e.clientY / innerHeight));
  placeTab();
});
tab.addEventListener('pointerup', () => {
  start = null;
  if (!moving) return;
  moving = false;
  justMoved = true;
  tab.classList.remove('moving');
  browser.storage.local.set({ tabTop: (tabFrac * 100).toFixed(1) + '%' });
});
tab.addEventListener('pointercancel', () => {
  start = null;
  moving = false;
  tab.classList.remove('moving');
});
tab.addEventListener('click', (e) => {
  e.stopPropagation();
  if (justMoved) { justMoved = false; return; }
  if (fsElement()) exitAppMode(); else enterAppMode();
});
// A long press must not open the context menu.
tab.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- settings ----------
const siteHost = location.hostname;

attachHost();
// Single-page apps may rewrite <html>'s children; keep the host attached.
new MutationObserver(attachHost).observe(root, { childList: true });

browser.storage.local.get(['tabTop', 'tabLeft', 'autoSites']).then((s) => {
  const saved = parseFloat(s.tabTop); // stored as "NN.N%"
  if (saved >= 5 && saved <= 95) { tabFrac = saved / 100; placeTabWhenReady(); }
  tab.classList.toggle('left', !!s.tabLeft);
  // Auto fullscreen: the first tap on the page turns app mode on.
  if ((s.autoSites || []).includes(siteHost) && !fsElement()) {
    appMode = true;
    armReenter();
  }
});
browser.storage.onChanged.addListener((changes) => {
  if (changes.tabLeft) tab.classList.toggle('left', !!changes.tabLeft.newValue);
  if (changes.autoSites) {
    const was = (changes.autoSites.oldValue || []).includes(siteHost);
    const on = (changes.autoSites.newValue || []).includes(siteHost);
    if (on && !was && !fsElement()) { appMode = true; armReenter(); }
    if (!on && was && !fsElement()) { appMode = false; disarmReenter(); }
  }
});

// The popup asks which site this tab shows (so it needs no "tabs" permission).
browser.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'getHost') return Promise.resolve(siteHost);
  return undefined;
});

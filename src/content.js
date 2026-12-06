// Isolated content script: the pull tab and the "app mode" state machine.
//
// App mode = <html> is fullscreen, so Firefox hides its address bar. (It has to
// be <html>: with any other fullscreen element Gecko turns off scrolling of the
// page viewport.)
// While app mode is on, our host element carries the `active` attribute.
// page-guard.js (MAIN world) reads it to hide app mode from the page's
// fullscreen getters; the listeners below hide it from the page's events.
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
  // Hide the tab now: Firefox slides the page up as the address bar goes away
  // a frame or two before fullscreenchange, and the tab would ride along.
  tab.classList.add('hidden');
  root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {
    tab.classList.toggle('hidden', !!fsElement());
    // Refused (no user gesture left). The fullscreenerror listener below needs
    // `pending` to recognise the error as ours, so clear it a little later,
    // unless a newer request has started meanwhile.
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

// Fullscreen can only be requested from a user gesture. After the browser drops
// fullscreen on its own (Back gesture while the video was fullscreen), or on a
// page load with auto mode, app mode comes back on the user's next tap.
// Only `click` is used: Firefox for Android refuses fullscreen from `touchend`.
// Bubble phase, so the page's own click handlers run first. If one of them
// requested fullscreen (the player's button), page-guard.js has marked the host
// `page-req` and this tap is left to the page: our request would land on top of
// the player's. It stays armed until app mode is back: a refused request waits
// for the next tap.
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

// App mode must not keep the screen rotated. Two things lock the orientation:
// - Firefox for Android treats ANY fullscreen element as "video fullscreen"
//   while a video plays (GeckoView MediaControlDelegateChild reports
//   !!document.fullscreenElement) and forces landscape for a landscape video,
//   again on every play/pause (android-components MediaSessionFullscreenFeature).
//   On m.youtube.com a landscape screen then makes the watch page open its
//   player fullscreen by itself.
// - YouTube locks landscape for its own fullscreen player. Firefox drops that
//   lock only when fullscreen ends completely; returning to app mode does not.
// Firefox takes the orientation from the first <video> inside the fullscreen
// element when fullscreen starts, and reuses it on later play/pause. A size-less
// <video> placed first for that moment makes it keep the user's orientation.
// It stays in the page for about a second only: page scripts that look up
// `document.querySelector('video')` must keep finding their own video.
function insertNeutralVideo() {
  const v = document.createElement('video');
  v.style.setProperty('display', 'none', 'important');
  root.prepend(v);
  setTimeout(() => v.remove(), 1500);
}

// unlock() only removes a lock: with auto-rotate on, the phone still rotates.
// It also drops a lock the page itself set while app mode is on.
// After the video's own fullscreen returns to app mode, Firefox re-reads the
// page's real video, so a short rotation flash on play/pause can remain there.
function releaseOrientation() {
  if (!(ours && fsElement() === root)) return; // the page's own fullscreen may lock it
  try { screen.orientation.unlock(); } catch (e) { /* not supported */ }
}
screen.orientation.addEventListener('change', releaseOrientation);

// Fullscreen events. Content scripts run at document_start, before any page
// script, so these window capture listeners run before the page's listeners.
// A change that only concerns app mode (none <-> app mode) is stopped here
// after updating our own state, so the page never hears about it (page-guard.js
// hides it from the getters). Video -> app mode looks like video -> none to the
// page and goes through, so YouTube leaves its fullscreen layout.
// Only the unprefixed events: Gecko does not send the legacy moz* events to a
// target that has an unprefixed listener, so page listeners for
// mozfullscreenchange on window no longer fire (see README).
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
// Tap toggles app mode; dragging the tab moves it up or down. Only vertical:
// a horizontal swipe that starts at the screen edge is Android's Back gesture
// and never reaches the page. No long press either: on Android it opens
// Firefox's context menu and the page stops receiving that touch. The side
// (left/right edge) is a setting in the popup.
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
  const pct = Math.min(95, Math.max(5, (e.clientY / innerHeight) * 100));
  tab.style.top = pct + '%';
});
tab.addEventListener('pointerup', () => {
  start = null;
  if (!moving) return;
  moving = false;
  justMoved = true;
  tab.classList.remove('moving');
  browser.storage.local.set({ tabTop: tab.style.top });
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
  if (s.tabTop) tab.style.top = s.tabTop;
  tab.classList.toggle('left', !!s.tabLeft);
  // Auto mode: a page cannot enter fullscreen without a gesture, so the first
  // tap anywhere on the page turns app mode on.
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

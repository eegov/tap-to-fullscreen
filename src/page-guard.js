// Runs in the page's own JS world (MAIN) at document_start, before any page script.
//
// Why: app mode hides the address bar by making <html> fullscreen. Pages cannot
// tell that apart from their own fullscreen. m.youtube.com listens for
// `fullscreenchange`, sees a fullscreen element, and switches its player to the
// fullscreen layout (body[faux-fullscreen], #player fixed to the full screen
// height, the in-page player slot collapsed to 0). That is the blank gap and the
// shifted video on watch pages.
//
// Fix: while app mode is on, page scripts see "no fullscreen" in the getters
// (here) and get no `fullscreenchange` for entering or leaving it (content.js).
// Fullscreen that the page requests itself (the player's own button, or a page
// that fullscreens <html> on its own) stays visible to it. CSS cannot be
// hidden: `:fullscreen` still matches <html> in app mode.
(() => {
  'use strict';

  // content.js marks its host element `active` while <html> is fullscreen
  // because of app mode.
  const hosts = document.getElementsByTagName('fullscreen-pull-tab');
  const isOurs = (el) =>
    !!el && el === document.documentElement && !!hosts[0] && hosts[0].hasAttribute('active');
  const visible = (el) => (isOurs(el) ? null : el);

  const getter = (proto, name) => {
    const d = Object.getOwnPropertyDescriptor(proto, name);
    return d && d.get;
  };
  const nativeFsElement = getter(Document.prototype, 'fullscreenElement');
  if (!nativeFsElement) return;

  const hide = (proto, name, map) => {
    const d = Object.getOwnPropertyDescriptor(proto, name);
    if (!d || !d.get) return;
    const get = d.get;
    Object.defineProperty(proto, name, { ...d, get() { return map(get.call(this), this); } });
  };
  const elementOnly = (el) => visible(el);
  const flag = (on, doc) => on && !!visible(nativeFsElement.call(doc));
  hide(Document.prototype, 'fullscreenElement', elementOnly);
  hide(Document.prototype, 'mozFullScreenElement', elementOnly);
  hide(Document.prototype, 'fullscreen', flag);
  hide(Document.prototype, 'mozFullScreen', flag);

  // A page that sees "no fullscreen" has nothing to exit. Its exitFullscreen()
  // must not end app mode: answer as the browser does when nothing is fullscreen.
  // With the video's fullscreen on top, the call goes through and returns to
  // app mode, as the player's own exit button expects.
  const guardExit = (name, refuse) => {
    const orig = Document.prototype[name];
    if (typeof orig !== 'function') return;
    Document.prototype[name] = {
      [name]() { return isOurs(nativeFsElement.call(this)) ? refuse() : orig.apply(this, arguments); },
    }[name];
  };
  guardExit('exitFullscreen', () => Promise.reject(new TypeError('Document not active or not in fullscreen')));
  guardExit('mozCancelFullScreen', () => undefined);

  // Tell content.js that the page itself asked for fullscreen during this tap,
  // so it does not request app mode in the same tap (see onNextTap there). The
  // mark lives until the click has finished dispatching.
  const markPageRequest = (name) => {
    const orig = Element.prototype[name];
    if (typeof orig !== 'function') return;
    Element.prototype[name] = {
      [name]() {
        const h = hosts[0];
        if (h) {
          h.setAttribute('page-req', '');
          setTimeout(() => h.removeAttribute('page-req'), 0);
        }
        return orig.apply(this, arguments);
      },
    }[name];
  };
  markPageRequest('requestFullscreen');
  markPageRequest('mozRequestFullScreen');

  // The fullscreenchange / fullscreenerror events for app mode are stopped by
  // content.js, in the same listener that tracks app mode, so the two can never
  // run in the wrong order.
})();

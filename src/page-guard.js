// Runs in the page's own JS world (MAIN) at document_start, before any page script.
// While app mode is on, page scripts see "no fullscreen": the getters return
// null/false and exitFullscreen() cannot end it. Fullscreen the page requests
// itself stays visible. Why: https://github.com/eegov/tap-to-fullscreen/blob/master/HOW-IT-WORKS.md#why-youtube-broke
(() => {
  'use strict';

  // content.js marks its host `active` while app mode is on.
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

  // The page sees no fullscreen, so its exitFullscreen() fails as it would then.
  // With the video's fullscreen on top it goes through and returns to app mode.
  const guardExit = (name, refuse) => {
    const orig = Document.prototype[name];
    if (typeof orig !== 'function') return;
    Document.prototype[name] = {
      [name]() { return isOurs(nativeFsElement.call(this)) ? refuse() : orig.apply(this, arguments); },
    }[name];
  };
  guardExit('exitFullscreen', () => Promise.reject(new TypeError('Document not active or not in fullscreen')));
  guardExit('mozCancelFullScreen', () => undefined);

  // Mark the host while the page itself asks for fullscreen in this tap, so
  // content.js does not request app mode on top (until the click is done).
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

  // Events for app mode are stopped in content.js, not here.
})();

# How it works

Below, "app mode" means this state: the page is fullscreen because of the extension, not because of a video player.

## Why YouTube broke

The address bar is hidden with the Fullscreen API on `<html>`. Pages cannot
tell that apart from their own fullscreen. m.youtube.com listens for
`fullscreenchange` on `window` and on the player. When it saw
`document.fullscreenElement === <html>` it assumed its player had gone
fullscreen and switched to the fullscreen player layout: `body` got
`faux-fullscreen="true"`, `#player` became `position: fixed` with the full
screen height, and the in-page player slot collapsed from 216 px to 0. That
left a blank area under the header and moved the video.

The fix hides the extension's fullscreen from page scripts:

- `src/page-guard.js` runs in the page's own JS world before any page script.
  While `<html>` is fullscreen because of the extension, it makes
  `document.fullscreenElement` and `mozFullScreenElement` return `null` and
  `document.fullscreen` and `mozFullScreen` return `false`. A page call to
  `document.exitFullscreen()` cannot end app mode either: the page believes
  nothing is fullscreen, and the call fails as it would then.
- `src/content.js` stops the `fullscreenchange` events that only concern the
  extension, in a window capture listener that runs before the page's own
  listeners.
- A fullscreen requested by the page itself (the player's button) is passed
  through untouched.

### Screen rotation

Firefox for Android treats any fullscreen element as "video fullscreen" while
a video plays. It then locks the screen to the orientation of the first
`<video>` inside the fullscreen element, and re-applies the lock on every play
and pause (`MediaControlDelegateChild` in GeckoView,
`MediaSessionFullscreenFeature` in android-components). With `<html>`
fullscreen that is the page's video, so starting app mode during playback
rotated the phone, and m.youtube.com then opened its player fullscreen by
itself.

When app mode starts, the extension puts a size-less, hidden `<video>` first in
the document for about a second, so Firefox finds no orientation to lock. It
also releases orientation locks while app mode is on. A release only removes a
lock; with auto-rotate on, the phone still rotates.

## Permissions

- Access to all sites. The scripts that hide the extension's fullscreen from
  page scripts have to run before the page's own scripts (`document_start`).
  Only content scripts declared in the manifest start that early, and they need
  host access. Granting access per site on demand would inject the script after
  the page had already looked at the fullscreen state.
- `storage`: tab position and the auto-mode site list. Nothing leaves the
  device. No network requests, no analytics, no third-party code.

## Known limitations

- Loading a new page (a normal link, not a single-page-app navigation) ends
  fullscreen; Firefox does that on every navigation. With auto mode on for the
  site, the next tap hides the address bar again.
- Leaving the video's fullscreen with the Back gesture ends all fullscreen,
  including app mode. A page can only enter fullscreen from a tap, so the
  extension restores app mode on your next tap on the page.
- The tap that brings app mode back also reaches the page, like any tap. Taps
  inside embedded frames (iframes) do not bring it back.
- Page CSS still sees the fullscreen: `:fullscreen` matches `<html>` in app
  mode. m.youtube.com does not depend on it.
- Page listeners for the legacy `mozfullscreenchange` and
  `mozfullscreenerror` events on `window` stop firing on every site: Firefox
  skips the prefixed events for a target that has an unprefixed listener, and
  the extension has one there. Current sites use the unprefixed events.
- While app mode is on, the extension releases orientation locks, including a
  lock the page set itself.
- After the video's own fullscreen returns to app mode, Firefox reads the
  page's real video again. A pause or play can then rotate the screen for
  about half a second before the extension releases it.
- The tab moves only up and down. A sideways swipe that starts at the screen
  edge is Android's Back gesture and never reaches the page.
- Firefox shows its "Drag from top & press back to exit" notice every time
  fullscreen starts. Extensions have no API to turn it off.

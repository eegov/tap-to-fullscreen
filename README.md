# Tap to Fullscreen

A Firefox for Android extension that hides the address bar on a site, so the
site looks like an installed web app. Below, "app mode" means this state: the
page is fullscreen because of the extension, not because of a video player. It is built and tested for m.youtube.com
and ordinary pages such as Wikipedia. A small tab sits on the screen edge: tap
it to hide the address bar, swipe down from the top and press Back to bring it
back.

It was written because Firefox cannot install m.youtube.com as a standalone web
app, and the existing pull-tab extension broke YouTube's watch page (see
[Why YouTube broke](#why-youtube-broke)).

## Features

- Tap the edge tab to hide the address bar. Drag the tab up or down to move
  it; the position is remembered.
- Sites keep their normal layout. Pages are not told about the extension's
  fullscreen, so video players stay in place.
- The video player's own fullscreen button still works. When you leave the
  video's fullscreen with the player's button, the address bar stays hidden.
- The screen keeps your orientation. Firefox would otherwise rotate to
  landscape when app mode starts while a video plays.
- Settings: open the extension from the Firefox menu (⋮ > Extensions >
  Tap to Fullscreen).
  - "Auto fullscreen on <site>": the address bar hides on your first tap on
    that site's pages. Firefox allows fullscreen only after a tap, so it
    cannot happen on page load by itself.
  - A list of the sites with auto fullscreen, each with a Remove button.
  - "Show on the left edge" for the pull tab.

## Install

### From a signed file

1. Sign the extension (see [Signing](#signing)) or take a signed `.xpi` from
   the releases.
2. Copy the `.xpi` to the phone.
3. In Firefox: Settings > About Firefox, tap the Firefox logo five times to
   unlock the debug menu.
4. Settings > Install extension from file, pick the `.xpi`.

### For development

With USB debugging on the phone and "Remote debugging via USB" enabled in
Firefox settings:

```sh
npx web-ext run -s src -t firefox-android --android-device <id> --firefox-apk org.mozilla.firefox
```

`adb devices` shows the device id. The extension stays installed until Firefox
restarts.

## Signing

Release Firefox only installs extensions signed by Mozilla. An unlisted
signature is enough for your own use and does not publish the extension on
addons.mozilla.org (AMO).

1. Sign in at https://addons.mozilla.org with a Firefox account.
2. Open https://addons.mozilla.org/developers/addon/api/key/, accept the
   developer agreement if asked, and press "Generate new credentials". You get
   a JWT issuer (looks like `user:12345:67`) and a JWT secret. Keep the secret
   private: anyone with it can sign extensions as you.
3. Change `browser_specific_settings.gecko.id` in `src/manifest.json` to an id
   of your own if you fork the project (ids are unique across AMO).
4. Sign:

   ```sh
   npx web-ext sign -s src --channel=unlisted --api-key=<JWT issuer> --api-secret=<JWT secret>
   ```

   On Windows PowerShell put the values in quotes. The signed `.xpi` lands in
   `web-ext-artifacts/`. Automatic review usually takes a few minutes; web-ext
   waits for it.
5. Every new upload needs a higher `version` in `manifest.json`.

## Permissions

- Access to all sites. The scripts that hide the extension's fullscreen from
  page scripts have to run before the page's own scripts (`document_start`).
  Only content scripts declared in the manifest start that early, and they need
  host access. Granting access per site on demand would inject the script after
  the page had already looked at the fullscreen state.
- `storage`: tab position and the auto-mode site list. Nothing leaves the
  device. No network requests, no analytics, no third-party code.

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

## License

MIT, see [LICENSE](LICENSE).

# App Mode Fullscreen

A Firefox for Android extension that hides the address bar on any site, so the
site looks like an installed web app. A small tab sits on the screen edge: tap
it to hide the address bar, swipe down from the top and press Back to bring it
back.

It was written because Firefox cannot install m.youtube.com as a standalone web
app, and the existing pull-tab extension broke YouTube's watch page (see
[Why YouTube broke](#why-youtube-broke)).

## Features

- Tap the edge tab to hide the address bar. Long-press the tab, then drag, to
  move it up or down or to the other edge. The position is remembered.
- Sites keep their normal layout. Pages are not told about the extension's
  fullscreen, so video players stay in place.
- The video player's own fullscreen button still works. When you leave the
  video's fullscreen with the player's button, the address bar stays hidden.
- Optional per-site auto mode: open the extension from the Firefox menu
  (⋮ > Extensions > App Mode Fullscreen) and tick "Open this site in app mode".
  The address bar then hides on your first tap on that site.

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

- Access to all sites. The script that hides the extension's fullscreen from
  page scripts has to run before the page's own scripts (`document_start`).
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

`src/page-guard.js` runs in the page's own JS world before any page script.
While `<html>` is fullscreen because of the extension it makes
`document.fullscreenElement` (and the `moz`/boolean variants) return `null`,
and stops the `fullscreenchange` events that only concern the extension. A
fullscreen requested by the page itself (the player's button) is passed through
untouched.

## Known limitations

- Loading a new page (a normal link, not a single-page-app navigation) ends
  fullscreen; Firefox does that on every navigation. With auto mode on for the
  site, the next tap hides the address bar again.
- Leaving the video's fullscreen with the Back gesture ends all fullscreen,
  including app mode. A page can only enter fullscreen from a tap, so the
  extension restores app mode on your next tap on the page.
- Firefox shows its "Drag from top & press back to exit" notice every time
  fullscreen starts. Extensions cannot turn it off.

## License

MIT, see [LICENSE](LICENSE).

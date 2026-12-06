# Development

## Run on a phone

With USB debugging on the phone and "Remote debugging via USB" enabled in
Firefox settings:

```sh
npx web-ext run -s src -t firefox-android --android-device <id> --firefox-apk org.mozilla.firefox
```

`adb devices` shows the device id. The extension stays installed until Firefox
restarts.

## Sign your own copy

A changed copy has to be signed before release Firefox installs it. An
unlisted signature is free, is usually approved automatically (AMO may still
review it by hand) and does not publish the extension on addons.mozilla.org
(AMO).

1. Pick your own extension id in `src/manifest.json`
   (`browser_specific_settings.gecko.id`, for example `my-tap-fullscreen@example`).
   It is a public name, not a secret, but AMO ties each id to the account that
   signed it first, so this project's id is taken.
2. Get API keys at https://addons.mozilla.org/developers/addon/api/key/:
   a JWT issuer (`user:12345:67`) and a JWT secret. Keep the secret out of the
   repository: anyone with it can sign extensions as you.
3. Sign. web-ext reads the keys from environment variables and sends them only
   to AMO:

   ```sh
   WEB_EXT_API_KEY='user:12345:67' WEB_EXT_API_SECRET='...' npx web-ext sign -s src --channel=unlisted
   ```

   The signed `.xpi` lands in `web-ext-artifacts/` once AMO approves it. If
   web-ext stops waiting first ("Approval: timeout exceeded"), download the
   file later from your add-on's page in the AMO Developer Hub.
4. Raise `version` in `manifest.json` before every new upload.

## Project structure

```text
.
├── src/                  the extension itself (web-ext packs this folder)
│   ├── manifest.json     name, id, permissions, which scripts run where
│   ├── content.js        pull tab, app mode state, fullscreen events, re-entry
│   ├── page-guard.js     runs in the page's own JS world: hides app mode from
│   │                     page scripts (fullscreen getters, exitFullscreen)
│   ├── popup.html        settings page (⋮ > Extensions > Tap to Fullscreen)
│   ├── popup.js          auto fullscreen sites, tab side
│   └── icon.svg          toolbar and add-ons manager icon
├── README.md
├── HOW-IT-WORKS.md       why YouTube broke, screen rotation, limitations
├── DEVELOPMENT.md        this file
├── LICENSE               MIT
├── .gitignore            build output and web-ext's AMO upload file
└── .gitattributes        LF line endings everywhere
```

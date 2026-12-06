# Tap to Fullscreen

🦊 Hide the Firefox for Android address bar with one tap, so a site looks like
an installed app.

> [!CAUTION]
> Made for Firefox for Android and tested only there (Android 16, Firefox 161).
> Desktop Firefox is not tested. Firefox for iOS does not support extensions.

## Features

- A small tab on the screen edge: tap it to hide the address bar. Drag it up
  or down to move it.
- YouTube keeps working: the player stays in place, its own fullscreen button
  works, and leaving it with the player's button keeps the address bar hidden.
- Starting fullscreen while a video plays does not rotate the screen.
- Auto fullscreen for the sites you pick: the address bar hides on your first
  tap on their pages.

To bring the address bar back, press Back. With three-button navigation,
swipe down from the top first to show the buttons.
Settings: ⋮ > Extensions > Tap to Fullscreen.

## Install

1. On the phone, download the `.xpi` from
   [Releases](https://github.com/eegov/tap-to-fullscreen/releases).
2. In Firefox: Settings > About Firefox, tap the Firefox logo five times.
3. Settings > Install extension from file, pick the `.xpi`.

## Privacy

The extension only stores the tab position and side and your auto fullscreen
sites on the phone. No network requests, no analytics. It runs on every site
Firefox lets extensions into, because it
has to start before a page's own scripts (see [How it works](HOW-IT-WORKS.md#permissions)).

## Known limitations

- Opening a new page ends fullscreen (Firefox does that). With auto fullscreen,
  the next tap hides the address bar again.
- Firefox shows "Drag from top & press back to exit" every time; extensions
  cannot turn it off.

More in [How it works](HOW-IT-WORKS.md). To run, change or sign your own copy,
see [Development](DEVELOPMENT.md).

## License

MIT, see [LICENSE](LICENSE).

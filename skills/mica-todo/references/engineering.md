# Engineering map

The starter targets macOS 26 with the matching Command Line Tools. The reference build was exercised on Apple silicon. It uses AppKit, Swift, WebKit and platform graphics. There is no npm install step. Python 3.9+ runs the helper. Node 18+ runs the JavaScript checks.

## Locate the owner

| Change | Files in the copied starter | Check |
| --- | --- | --- |
| Window, menu bar, save, import | `Mac/main.swift`, `Mac/TaskState.swift`, `Mac/Inbox.swift` | TaskState, StateBridge, Inbox |
| Surface, resizing, throw, spin | `Mac/DesktopControls.swift`, `OrbGeometry.swift`, `OrbFlight.swift`, `TennisBall.swift`, `TennisMotion.swift` under Mac | OrbGeometry, OrbFlight, OrbGesture, Tennis |
| Sorting, local locks, deduplication | `Web/model.js` | `node Tests/Model.cjs` |
| Time precision and display | `Web/date.js`, `Web/date.css`, `Web/app.js`, `Web/model.js`, `Mac/Inbox.swift` | DateMotion, Periods, UI |
| Formatting and line geometry | `Web/app.js`, `Web/palette.js`, `Web/palette.css`, `Web/style.css` | Green, Palette, Fan, LongText, Resize |
| Settings feedback | `Web/motion.js`, `Web/settings.js`, `Web/switch.js` and corresponding CSS | Slider, Switch, Settings, SliderEvents |

The native app hosts a transparent WKWebView. The bridge accepts messages from its main frame. In a browser preview, the same interface uses the browser's local storage. Browser previews cannot test macOS window levels, the native ball or file ingestion.

## Build and check

Run from a fresh copy created by the helper. Paths may contain spaces.

```sh
zsh Scripts/build.sh
codesign --verify --strict --deep outputs/Mica.app
zsh Scripts/check.sh --ui
```

The UI suite uses nonpersistent sample content. Inspect its screenshots under `.build/`. The model checks also work outside macOS from the copied project.

```sh
node Tests/Model.cjs
node Tests/SliderEvents.cjs
```

A first launch presents four fictional tasks. Exit the example or save a real task to leave it. The starter stores data in `~/Library/Application Support/MicaStarter/`. Multiple builds of this same starter share the identifier and data. Give independent variants distinct bundle identifiers **and** data roots. Update the copyable guide if the path changes.

When changing the time zone, coordinate the date picker, relative labels, the fixed +8 calculation in `Web/model.js`, the Swift importer, fixtures and producer. Keep wall dates out of UTC conversions. When changing precision, update all parser, display, sort and validation paths, including the helper distributed with the skill.

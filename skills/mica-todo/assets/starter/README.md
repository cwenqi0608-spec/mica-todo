# Mica · Local macOS project

From this folder on macOS 26 with the matching Command Line Tools, run

```sh
zsh Scripts/build.sh
open outputs/Mica.app
```

The app is locally signed. It runs offline with a Chinese interface. Press ⌘N to add a task, click the date to set its precision and press ⌘M to fold to a ball. Click the ball to restore the window. The initial rows are examples. Times use Hong Kong time.

With Node.js 18+ installed, run `zsh Scripts/check.sh` for the model and Swift tests. Use `zsh Scripts/check.sh --ui` in a Mac desktop session for WebKit snapshots and AppKit gestures.

The data folder is `~/Library/Application Support/MicaStarter/`. Each starter build uses this same folder. Keep it private. The inbox is optional. Choose **··· → 本机收件箱** to inspect it or copy instructions for a local producer. This app does not sign in to mail or run an email watcher.

See the parent skill's engineering and inbox guides for customization. Distributed under the [MIT License](LICENSE).

<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="120" alt="Xin SSH" />

# Xin SSH

Manage a remote server the way you manage files on your own computer.

[简体中文](README.md) · **English**

![License](https://img.shields.io/badge/license-MIT-c4627a)
![Tauri](https://img.shields.io/badge/Tauri-2-24c8db)
![Vue](https://img.shields.io/badge/Vue-3-42b883)
![Rust](https://img.shields.io/badge/Rust-russh-b7410e)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screenshots/workspace-dark.webp" />
  <img src=".github/assets/screenshots/workspace-light.webp" alt="The workspace: terminal, file panel and host overview in one window" />
</picture>

## What it is

Xin SSH is an SSH client that puts the terminal, file management and server monitoring in one window.

It makes file management the main event: drag, double-click and right-click files on the server just like on your own machine. The terminal sits right next to them, and the two work together.

- **Hands off your server**: no agent, no edits to `.bashrc`, no injected scripts. Everything runs on the client
- **Lightweight**: built on Tauri 2 with the system WebView, so it doesn't ship a copy of Chromium
- **Early days**: still at 0.1.x, developed and tested mainly on Windows 11

Yes, the icon is a cat-eared girl. No, this does not affect her ability to connect to servers.

## Features

### Files

- Path bar, back and forward, multi-select, context menus. Folders with tens of thousands of entries stay smooth
- Drag to upload, whole folders included. Name clashes ask whether to overwrite, skip or rename
- Pause and resume transfers. Every finished transfer is checked with SHA-256
- Double-click a file to edit it in the built-in editor. Save, and it's written straight back to the server
- **Ctrl + V** saves the file, screenshot or text on your clipboard straight to the server
- Compress and extract on the server (zip, tar.gz) from the context menu, without a round trip through your machine
- Disk usage analysis shows which folder is filling up the disk
- Change permissions with checkboxes, with a plain-language description of what they mean
- Browse files inside Docker containers (read-only) and read container logs, stopped containers included

### Terminal

- `cd` in the terminal, and the file panel follows
- Ctrl / ⌘ + click a path in the terminal: files open in the editor at that exact line, folders open in the file panel
- Click a port the server prints (say, `listening on :8080`) and it's forwarded to your machine and opened in your browser
- Drag a file onto the terminal and its path lands on the command line. Drag one from your desktop and it's uploaded to the terminal's current directory first
- **Suggestions**: matching commands from your history appear in grey as you type. Press → / End (or Tab, if you turn it on) to accept, with sources, minimum length and case sensitivity all configurable
- **Command marks**: prompts are coloured, commands that run longer than 3 seconds show their duration on the right, and Ctrl + ↑ / ↓ jumps between commands
- **Snippets**: save the commands you use all the time and send them with one click
- **Production guard**: mark a connection as production, and `rm -rf`, `drop database` or a multi-line paste ask for confirmation before Enter goes through
- Multiple terminals per connection, automatic reconnect, and your tabs come back when you reopen the app

### Monitoring

- A host overview in the sidebar: system info, CPU history, memory (used / cache / free), disk, network speed, top processes and services
- The "resume session" card on the home page shows live CPU, memory and latency. A cat naps on it, and wakes up when the server gets busy (CPU or memory at 80%)

### Connections and security

- Auth: password, private key (ed25519 / RSA / ECDSA, passphrases supported), your local SSH agent, and keyboard-interactive / 2FA
- Host fingerprints are recorded on first connect. If one changes later, the connection is refused
- Saved passwords and keys are encrypted with ChaCha20-Poly1305 and never leave your computer
- Groups, favourites, recents and drag-to-reorder, with distro icons detected automatically
- Import from `~/.ssh/config` (hosts behind a jump host are skipped for now), export your connections
- SSH tunnels (local port forwarding)
- Unsaved files or running transfers get a confirmation before the window closes

### Looks

- An iOS-style liquid glass interface, in light and dark
- Light and dark wallpapers built in, or use your own. The glass transparency is adjustable
- Terminal themes: our own Ink & Rose (dark) and Ink & Rose Day (light), plus Catppuccin, Tokyo Night, Rosé Pine, Gruvbox Material, Nord, Vesper, Dracula and Poimandres
- Seven monospace fonts, with WebGL terminal rendering by default and a DOM renderer for VMs and remote sessions
- English / 中文

### Settings

The settings window has six groups on the left. Everything applies immediately and saves itself:

- **Appearance**: light / dark, glass tint, app wallpaper (one image per mode, with visibility and blur)
- **Terminal**: cursor shape, blinking, unfocused style, line height, letter spacing, content padding, minimum contrast, scrollback, tab width, copy on select, bold-as-bright, right-click behaviour (menu / copy-paste / select word), bell (off / flash / sound), wheel speed, smooth scrolling, renderer
- **Completion**: suggestions on or off, minimum characters, accept with Tab, ignore case, sources (this connection / other connections / snippets), and local command history
- **Editor**: follow the terminal font or pick your own, size, tab width, word wrap, autocomplete, line numbers, active line highlight, bracket matching, auto-close brackets, show whitespace
- **Connection**: SSH keepalive interval and host monitor refresh interval
- **General**: language, home list layout, panel visibility, hidden files, file panel following the terminal directory, confirm before closing, how the "All sessions" button behaves, config directory

Terminal colours, font, size and background stay in the terminal toolbar's Appearance panel so you can see them while you tweak them.

Replaced wallpapers and terminal backgrounds are cleaned up automatically: images live in `backgrounds/` inside the config directory, and once nothing refers to one any more (after switching images, clearing a background or deleting a connection) it is removed on the next launch or the next background change.

## Screenshots

The screenshots follow your GitHub light or dark theme.

**Home**: all your connections, with the active session up top

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screenshots/home-dark.webp" />
  <img src=".github/assets/screenshots/home-light.webp" alt="Home: session card and connection list" />
</picture>

**Settings**: light and dark, glass and wallpapers

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/screenshots/settings-dark.webp" />
  <img src=".github/assets/screenshots/settings-light.webp" alt="Settings: appearance" />
</picture>

## Download

Grab the installer for your system from [Releases](https://github.com/ASAMUL/xin-ssh/releases/latest):

- **Windows**: `-setup.exe`
- **macOS**: `.dmg`, `aarch64` for Apple silicon and `x64` for Intel
- **Linux**: `AppImage`, `deb` or `rpm`

The macOS and Linux builds are experimental. If you try them, please tell us how it went in an issue.

The installers aren't code-signed yet, so on first launch:

- **Windows** may say "Windows protected your PC". Click "More info" → "Run anyway"
- **macOS** may claim the app is damaged. Run `xattr -cr "/Applications/Xin SSH.app"` in Terminal, then open it again

## Build from source

You'll need:

- Node.js and [pnpm](https://pnpm.io/)
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- The Tauri 2 system dependencies, see the [Tauri docs](https://v2.tauri.app/start/prerequisites/)

```sh
pnpm install
pnpm tauri dev     # run in development mode
pnpm tauri build   # build the installer
pnpm test          # run the frontend unit tests
```

## When you change the code

This section is for contributors: what has to be changed together, and the easy-to-miss traps.

### Changing the version number

The version is `0.1.6`. **All three must match**:

| File | Field | Purpose |
| --- | --- | --- |
| `package.json` | `version` | frontend package version |
| `src-tauri/tauri.conf.json` | `version` | installer display version and filename |
| `src-tauri/Cargo.toml` | `[package].version` | Rust crate version |

Leave these alone: `src-tauri/tauri.demo.conf.json` has no `version` field and inherits the main config; `packages/vuerre/package.json` is an internal component library with its own version; the `0.1.6` in `pnpm-lock.yaml` belongs to the `citty` dependency. After editing, run `pnpm tauri build` again.

### Adding a setting (the full chain, using a terminal option as an example)

One setting shows up in the following places. Using "cursor shape" as an example, missing any one of them can mean the value can't be read, can't be saved, or changes don't take effect:

1. **`src-tauri/src/models.rs`**, in `WorkspaceSettings`: add the field with `#[serde(default = "...")]` and fill it in `impl Default`. This step is the critical one — the backend's `save_settings` whitelist is built from this serialized struct, so a field declared nowhere else will be rejected with `Unknown setting` when the frontend saves it. Old files missing the field fall back to `serde(default)`, so you normally don't need to touch `schemaVersion`; only **renaming or removing** an old field needs a conversion in `migrate_legacy_fields()`.
2. **`src/config/preferenceOptions.js`**: the allowed values, default value and normalizer (such as `oneOf` / `clampInteger`) all go here. A slider's range (min / max / step / fallback) is also defined in this one place, shared by the settings page and the read-time fallback.
3. **`src/stores/settingsStore.js`**: for a normal option, add just one entry to the `OPTION_DEFINITIONS` table — getters are generated from it and every write goes through `setOption(key, value)`. Only options that interact with the theme, appearance or layout get their own getter; register their normalizer in `EXTRA_OPTION_NORMALIZERS` too so `setOption` can still write them.
4. **`src/components/Settings/TerminalSettings.vue`** (or the matching category component): declare it with `useSettingOptions({ key: debounceMs })` and `v-model` the same-named property. Sliders pass `DEFAULT_OPTION_WRITE_DEBOUNCE_MS` to debounce the disk write; toggles and selects pass `0`. `src/composables/useSettingOption.js` just wraps the store in a `v-model` and normally needs no change.
5. **`src/components/Terminal/TerminalViewport.vue`**: wire the option into the xterm instance. Two categories — wiring the wrong one means "changed but nothing happens":
   - **Appearance options** (theme, font, font size, line height, letter spacing…): add the value to the `next` comparison array in `updateAppearance()` and write it back to `terminal.options`. There's an `appliedAppearance` cache here that only re-applies when a value in the array changed — resetting the theme clears the glyph atlas and repaints the whole screen, so it must not happen on every pass. A new value missing from this array won't take effect when you switch back to the terminal.
   - **Behaviour options** (cursor, bell, scrollback, right-click, scrolling…): add the value to `behaviourOptions`, where a `watch` does `Object.assign(terminal.options, next)` directly, without rebuilding the terminal. Anything that changes cell size (line height, letter spacing, padding) must trigger `scheduleLayout()` to re-measure.
6. **`src/i18n/messages.js`**: add both `zh-CN` and `en-US` copy, keeping the keys identical.

### Easy-to-miss traps

- **Always read through the normalizer**: every frontend read goes through a settingsStore getter / `OPTION_DEFINITIONS`, so the value is always valid. Don't add another "do we recognise this value?" check in a component.
- **One source of truth for values and ranges**: don't define a second set of options or bounds in the settings page — change `preferenceOptions.js` once.
- **One write path**: settings pages use `setOption` throughout. It normalizes → previews immediately → debounces → writes serially. Writing to `settings` directly skips all of that.
- **Failed saves don't roll back**: `applySettingsPatch` / `setOption` update optimistically; a failed write only shows an error, the in-memory value stays new, and the next launch falls back to the old value. That's intentional, not a bug.
- **Renaming a value needs a migration**: when a value's string changes (right-click behaviour from `paste` to `copyPaste`, say), add a conversion in a `LEGACY_*` map in `preferenceOptions.js` so old files don't silently fall back to the default.
- **What never enters the config**: passwords, key passphrases, OTPs, `sessionId` and terminal output are never written to the config directory; `sessionRestore` only stores connection references and UI positions.

## Tech stack

| Part | What it uses |
| --- | --- |
| App shell | Tauri 2 |
| SSH / SFTP | Rust: russh, russh-sftp, tokio |
| UI | Vue 3, Nuxt UI 4, Tailwind CSS 4, Pinia, vue-i18n |
| Terminal | xterm.js 6 (WebGL renderer) |
| Editor | CodeMirror 6 |
| Animation | dotlottie-web |

## Contributing

Issues and pull requests are welcome.

Found a bug? Congratulations, it's our bug now. Both of ours.

## Acknowledgements

A lot of Xin SSH was pair-programmed with [Claude](https://claude.com/claude-code). Claude wrote this README, too.

[Linux.do](https://linux.do) A genuine, welcoming, cohesive, and professional Chinese-language community—a refreshing presence in the world of online forums.


Animated icons come from [lucide-motion-vue](https://github.com/respeak-io/lucide-motion-vue). The shapes are [Lucide](https://lucide.dev) (ISC); the motion is adapted from [lucide-animated](https://lucide-animated.com) (MIT) and [animate-ui](https://github.com/imskyleen/animate-ui) (MIT + Commons Clause).

The two cats on the empty state and the connection-failure screen come from [LottieFiles](https://lottiefiles.com). They're distributed under the Lottie Simple License, not the project's MIT license; see [src/assets/lottie/LICENSE.md](src/assets/lottie/LICENSE.md). The cat napping on the session card is our own.

## License

[MIT](LICENSE)

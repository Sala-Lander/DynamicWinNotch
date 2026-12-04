# Notch Island

A dynamic-island style overlay for the top edge of your Windows desktop.
A matte-black pill sits at the top centre of the screen; point at it and it springs open into a
small control surface with eight tabs.

| Tab | What it does |
|---|---|
| **Media** | Whatever is playing in *any* app (Spotify, browsers, Media Player, ...) via Windows' Global System Media Transport Controls: cover art, title, artist, progress bar (click to seek), previous / play-pause / next. |
| **Clipboard** | History of everything you copy: **text, links** (host highlighted), **colours** (`#RRGGBB`, `rgb(...)` get a swatch), **files** (Explorer copies) and **images** (thumbnail in the row; screenshots, "Copy image" in a browser, ...). A **search box** at the top filters the list live (case-insensitive, matches the preview text). Click a row to copy it back (images go back as images), right-click to pin, middle-click to delete, wheel to scroll, "Clear" to wipe unpinned items. |
| **System** | CPU, GPU, memory and battery as live ring gauges, plus thread count, used/total RAM, charge state and live **network throughput** (down / up, auto-scaled B·s⁻¹ / KB·s⁻¹ / MB·s⁻¹; switchable with *Live network speed*). |
| **Timer** | Three modes, cycled with the header's mode label (where "Clear" sits on the Clipboard tab): **Countdown** (presets, start / pause / reset, +-1 min, wheel to adjust; peeks and sounds at zero), **Stopwatch** (start / pause / reset, counts up), **Reminders** (quick-add +10 / +30 / +60 min, up to 5 pending at once, "Clear all"; each one peeks and sounds when it comes due). |
| **Tasks** | A checklist. Type in the add field (`call Anna due 17:00`, `send report due tomorrow 9:30`) and press **Enter**; click the circle to tick a task, **x** (or right-click) removes it, **Clear done** empties the finished ones. Open tasks are ordered by due time. A peek appears 10 minutes before a task is due and again when it is due. Tasks are kept in `tasks.txt` next to `config.ini`. |
| **Agenda** | The next events of a calendar (your Google Calendar live, an `.ics` file or an https / webcal address set as `agenda_source` in `config.ini`) with today's weather beside them (`weather_lat`, `weather_lon`; Open-Meteo, no account). The list looks `agenda_days` days ahead (Settings > **Agenda range**, 7-60, default 14), times show as a 12- or 24-hour clock (Settings > **Clock**), and a peek appears `agenda_lead_min` minutes before an event; the weather peeks once a day. DAILY and WEEKLY repetition (interval, count, until, exceptions, `BYDAY`) is understood; other repeat rules show their first event only, and times without a zone are read as local time. **Month** in the header opens the planner: the weekday grid on the left (today filled, a dot on days with events, the week starting on Monday or Sunday per Settings > **Week starts on**, as many weeks as the month needs) and the selected day's events in a panel on the right. Click a day to fill the panel, click the panel ("Open day") for that day's full list. With no calendar, **Connect Google** opens the sign-in setup in the island itself. |
| **Shelf** | Files on the left, **Nearby** devices on the right. **Drag files onto the left side** and they wait as tiles (type icon, name, size); **drop them on a Nearby row** instead and they are sent over LocalSend (a folder tile sends the files inside it). **Click** a tile to open it, **drag it out** into any app (Explorer, mail, a chat, an upload box) to use it, **x** (or middle-click) removes it, **Clear** empties it, scroll past three tiles. The collapsed pill shows a small tray and the item count. See **Shelf** and **Nearby** below. |
| **Settings** | Every option in the island itself, in six categories: a home page of cards (each with a live summary) opens a category page, **Back** returns. *Look & feel* (style, accent colour, album art, equalizer), *General* (expand mode, hover delay, frame rate, start with Windows, config file), *Peeks* (every peek switch in one grid), *Sounds* (see below), *Focus & games* (do not disturb, full-screen hiding and behaviour, game-bar readout chips) and *Data* (clipboard images, password-manager filter, history size, live network speed, shelf keeps / clears). Changes apply immediately and are saved to `config.ini`. |

Native Win32 layered window + `tiny-skia` software rendering. No webview, no GPU framework,
no Electron/Tauri runtime, no polling loop.

## Build

Windows 10 1809+ / Windows 11, Rust 1.75+ (stable), MSVC build tools.

```
cargo build --release
```

`config.toml` builds `x86_64-pc-windows-gnu`, which now also needs a mingw-w64 `gcc` on `PATH`: the
LocalSend TLS code (`rustls` with `ring`) compiles a little assembly. `BUILD.bat` builds
`x86_64-pc-windows-msvc`, where ring uses prebuilt object files - no NASM, Perl or other extra tool.

Result: `target\release\notch-island.exe` - one self-contained file (C runtime linked statically,
fonts are read from `C:\Windows\Fonts`, nothing else to install). `cargo test` runs the unit tests
for the geometry, hit-testing, spring physics, clipboard history (kinds, image budget), link / colour
detection, settings model, timer, battery-alert logic, config round-trip and helpers.

## First-run setup

On the first start (and whenever `setup_done = 0` in `config.ini`, or after tray menu > Run setup) the island opens a short setup: island and text size, the weather location, the Google Calendar sign-in and which notices may pop up. Every step can be skipped; "Finish" writes `setup_done = 1`.

* **Location.** "Use my location" asks Windows for the position of this PC (Settings > Privacy & security > Location must allow desktop apps). The result is stored as `weather_lat` / `weather_lon`.
* **Google Calendar.** If this build was compiled with its own OAuth client (see *Bundled Google client* below), the setup step is just one click: **Sign in with Google**, then approve read-only calendar access in the browser. The page redirects to `127.0.0.1` on this PC only.

  Without a bundled client, Google only allows calendar access through an OAuth client of a Google Cloud project, which you create once (free, no billing needed):
  1. Open <https://console.cloud.google.com/> and create a project.
  2. APIs & Services > Library: enable **Google Calendar API**.
  3. APIs & Services > OAuth consent screen: choose External, fill in the app name and your e-mail, and add yourself as a test user.
  4. APIs & Services > Credentials > Create credentials > OAuth client ID > Application type **Desktop app**.
  5. Copy the client ID, click "Paste client ID" in the setup; copy the client secret, click "Paste client secret".
  6. Click "Sign in with Google" and approve read-only calendar access in the browser. The page redirects to `127.0.0.1` on this PC only.

  The Agenda tab's **Connect Google** button opens this same step directly, and starts the browser sign-in right away when credentials are already in place - no tray menu needed.

  A manually entered client is stored as `google_client_id` / `google_client_secret` in `config.ini` and always takes priority over a bundled one; the refresh token lives in `google.txt` beside it (delete that file to sign out). `agenda_source` becomes `google`. Apps of a project in "Testing" state must be re-approved by Google every 7 days; publish the consent screen to avoid that. Events are read from 35 days back to 100 days ahead. **Which calendars** is chosen in Settings > **Data**: the switches list every calendar the account has (your own, shared or family calendars), fetched when that page opens (at most every five minutes). Each switch adds or removes that calendar from the agenda; the last one left on cannot be switched off. The choice is stored as `google_calendars` (comma-separated calendar IDs, `primary` is your own) and the list of names as `google_calendar_list` in `config.ini`.

  **Bundled Google client.** To ship a build where users never touch Google Cloud at all, set `NOTCH_GOOGLE_CLIENT_ID` and `NOTCH_GOOGLE_CLIENT_SECRET` as environment variables before `cargo build` (they're baked in with `option_env!`, so a build made without them falls back to the manual flow above exactly as before). This is a normal "Desktop app" OAuth client from the steps above, created once by whoever builds and distributes the app; end users only ever see "Sign in with Google".

## Using it

* **Hover** the pill (or **click** it, see `expand_on`) to expand; move away to collapse.
* **Pin** with the thumbtack in the island, the tray icon (left-click) or **Ctrl+Alt+N**.
* **Tray icon** (right-click): pin, open settings, run setup, start with Windows, reload config, open config, open sounds folder, quit.
* The pill briefly widens (peek) on a track change (cover + title), on every new clipboard item
  (thumbnail for images, swatch for colours), when the timer/stopwatch-adjacent reminders fire, for
  battery events (charger plugged in / removed, battery low (20 %) and critical (10 %), fully
  charged), on a new Windows toast notification (click the peek to open the app), when the volume
  or (laptop) screen brightness changes (with a level bar), when Caps Lock / Num Lock is switched,
  when a Bluetooth device connects or disconnects, when an app starts using the microphone or
  camera, while a browser download is running (name, size so far, speed; plus a "Download
  complete" peek) and when Wi-Fi connects (network name, link speed, latency) or disconnects.
* While an app uses the camera / microphone a green / orange dot stays on the collapsed island.
* **Do not disturb** (`on`, or `games` = only while a full-screen app runs) mutes the track,
  clipboard, notification, Bluetooth, mic / camera, download and Wi-Fi peeks; volume, brightness, lock-key, timer and
  battery peeks stay because they answer something you just did.
* While a full-screen app, game or presentation is running, the island either hides itself or, if
  `fullscreen_mode` is set to **game bar**, shrinks into a tiny click-through bar at the top of the
  screen, which ignores the mouse entirely and never expands. Its readouts are picked with the
  *Game bar* chips in Settings: **FPS**, **1 % low**, **0.1 % low**, **frame time** (ms), CPU / GPU /
  RAM rings, **ping** (to `ping_host`) and network down / up. The bar grows to fit what is enabled.
* Wheel over the tab strip switches tabs.

## Configuration

Normally you never touch the file: use the **Settings** tab. `%APPDATA%\NotchIsland\config.ini` is
created on first run and rewritten (with comments) whenever you change a setting; hand edits work too
(tray -> *Open config file*, then *Reload config*). Keys: `expand_on`, `style` (`notch` = fused to the screen edge with concave ears,
`island` = floating pill), `start_tab`, `hover_delay_ms`, `collapse_delay_ms`, `history_size`,
`clip_images`, `image_budget_mb` (compressed-image memory budget, 8-512), `album_art`, `equalizer`,
`auto_peek`, `power_alerts`, `privacy_filter`, `hotkey`, `launcher_hotkey` (default `ctrl+alt+space`, `off` disables it), `hide_fullscreen`, `fps_cap`,
`notifications` (toast-notification peeks - see **Limitations**), `volume_peek`, `brightness_peek`,
`ui_scale` (island size in percent, Settings steps it with + / -), `text_scale` (text size in percent, same + / - steps), `lock_peek`, `bt_peek`, `privacy_dot`, `privacy_poll_secs` (0 = react to Windows only; 1-60 = also re-check on that interval, restart needed), `download_peek`, `wifi_peek`, `shelf_peek` (all 1/0), `downloads_dir` (folder watched for downloads, empty = your Downloads folder, applies after a restart), `dnd` (`off` / `on` / `games`), `fullscreen_mode`
(`hide` or `gamebar`, what `hide_fullscreen` switches to when triggered), `gamebar_items`
(comma list of `fps,low1,low01,frametime,cpu,gpu,ram,ping,net`, or `none`), `ping_host` (default
`1.1.1.1`), `net_speed` (live network throughput, 1/0), the sound keys (see **Sounds**), the shelf keys
(see **Shelf**), `accent` (`auto` = from the
cover art, or `#RRGGBB`). `start_tab` also accepts `timer`, `shelf` and `settings`.
Existing config files keep working; missing keys use their defaults.

## Launcher

**Ctrl+Alt+Space** (`launcher_hotkey`, also in the tray menu) springs the pill open into a search panel; the
search field sits where the pill was, results below. Press the hotkey again, **Esc**, or click beside the panel to close it.
Up / Down / Tab / PgUp / PgDn / Home / End move the selection, **Enter** or a click runs it.

Without a prefix the sections are, in this order (empty ones are left out): **Calculator** (type `2*(3+4)`,
`sqrt(16)+1`, `1,5*2`: Enter copies the result), **Apps** (Start Menu shortcuts), **Files** (at most 8, newest first),
**Web** and **Clipboard** (pastes into the window you came from). The Web section has "Search Google for ...", an
"Open ..." row when you type an address (`github.com/foo`, `www.example.org`) and a site search for the prefixes
`yt` (YouTube), `maps`, `wiki` (Wikipedia) and `gh` (GitHub): `yt rust tutorial`.

Files come from the Windows Search index; when that is off, still warming up or does not cover a folder, the launcher
also looks through Desktop, Documents, Downloads, Pictures, Videos and Music (and their OneDrive twins), bounded to
about 0.4 s.

**Conversions** go in the calculator row: `5 km in miles`, `72 f to c`, `1.5 kg to lb`, `100 km/h to mph`, `2 gb in mb`,
`20 usd in eur`. Currency rates are the ECB daily reference rates, downloaded at most once per 24 hours the first time
you type a currency conversion and cached in `%APPDATA%\NotchIsland\rates.txt`. If the download fails the row says
"Rates unavailable" (older cached rates are still used), and it is retried after 10 minutes. The row shows how old the
rate is ("rate from ECB, yesterday"). Set `currency_also = gbp` in `config.ini` for a second row in another currency.

**Recent and frequent**: with an empty query the panel lists recent apps and files (one "Recent" section), open windows
and the clipboard.
Launch counts are kept in `usage.txt` next to `config.ini`; frequently launched apps rank a little higher among similar
matches. **Window switcher**: `win` lists every open window, `win chrome` filters by title or program; Enter brings the
window to the front (restoring it if minimised).

**File actions**: **Tab** on a file row opens a bar under it: Show in folder (**Ctrl+Enter**, also without the bar),
Copy path (**Ctrl+C**) and Open with... (**Ctrl+O**). Left / Right choose a button, Enter runs it, Tab or Esc closes the bar.

**Shortcuts**: lines in `config.ini` add your own entries to the "Shortcuts" section. Type the name (or part of the
label) and press Enter:

    cmd.code = Visual Studio Code | C:\Apps\Code.exe     (a file, program, URI or command line; the label is optional)
    web.gh   = GitHub search | https://github.com/search?q=%s   (type: gh rust async; %s is what follows the name)

Settings saved from the Settings tab keep these lines. At most 40 are read.

**Emoji**: `:fire` shows a grid; arrows move, Enter pastes into the window you came from, Ctrl+C copies. A bare `:`
shows popular ones. The names are a small table built into the program (no network). Emoji are drawn from the
outlines of the Windows emoji font, so they are single-coloured in the panel and full-colour where they are pasted.

**Notes, tasks, reminders** (type `>` first): `> note buy milk and eggs` saves a text tile on the shelf (a `.txt` file in
the shelf folder, so it can be dragged out and opened like any file); `> task call Anna due 17:00` adds a task (`due 17:00`,
`due 5pm`, `due tomorrow`, `due tomorrow 9:30`; a time that has passed means tomorrow); `> remind 15m stretch` adds a
reminder to the Timer tab's reminders (up to 3 h) and the peek shows your text when it fires.

Type `>` for commands (by any word of the name: `> bin` finds Recycle Bin):
`timer 5m` (also `90s`, `1h30m`, `1:30`; a bare number is minutes, max 3 h), `timer stop`, `stopwatch`, `settings`,
`clear clipboard`, `pin`, `lock`, `sleep`, `sign out`, `restart` / `shut down` (these wait 10 s; `cancel shutdown` aborts),
`task manager`, `terminal`, `wifi`, `bluetooth`, `display`, `sound`, `update`, `installed apps`, `control panel`,
`downloads`, `documents`, `desktop`, `recycle bin`, `startup folder`, `reload config`, `open config`, `sounds folder`, `quit`.
A bare `>` lists them all.

While the launcher is closed nothing runs for it: the worker thread exists only while the panel is open.

## Sounds

The island can click, chime and ring. Everything lives in *Settings > Sounds* (and `config.ini`):

| Setting (`config.ini` key) | Default | What it does |
|---|---|---|
| Sounds (`sounds`) | On | Master switch. While off nothing is generated or held in memory. |
| Volume (`sound_volume`) | 60 | 0-100, also applies to your own `.wav` files. |
| Sound pack (`sound_pack`) | Soft | `soft` (sine), `glass` (triangle) or `retro` (square) - the character of the built-in sounds. |
| UI sounds (`ui_sounds`) | On | A small click on tabs, buttons and settings, plus open / close sounds and the soft "plop" when a file lands on the shelf. |
| Event sounds (`sound_events`) | all | Comma list of `notify`, `power`, `copy`, `bluetooth` (or `none`). Notification, copy and Bluetooth sounds follow *Do not disturb*; battery sounds always play. |
| Timer alarm (`alarm_tone`) | Chime | `off`, `chime`, `beep` or `bell`. A reminder plays the same tone once. |
| Alarm repeat (`alarm_repeat`) | 3x | `once`, `3` or `loop` (up to 30 s). Clicking or opening the island silences a ringing alarm. |

**Your own sounds.** Settings > Sounds > *Own sounds* > **Folder** (or tray > *Open sounds folder*) opens
`%APPDATA%\NotchIsland\sounds`. Drop a `.wav` in there named after the sound and press **Reload**
(or tray > *Reload config*):

`tick.wav` `open.wav` `close.wav` `notify.wav` `power.wav` `copy.wav` `bluetooth.wav` `alarm.wav` `reminder.wav` `shelf.wav`

A file there always wins over the generated sound; delete it to go back. Format: 8 or 16 bit PCM WAV,
mono or stereo, up to 4 MB. `alarm.wav` is repeated automatically per *Alarm repeat*, and `reminder.wav`
is optional (a reminder falls back to `alarm.wav`, then to the chosen tone).

**Tweaking the built-in tones.** Each generated sound is a short list of notes (`hz`, start, length,
loudness) at the top of `src/sound.rs`; edit the numbers or add notes. The three packs are defined in
`pack_style`. No audio files are embedded, so the exe stays a single file.

## Shelf

Drag files (or folders) from Explorer, the desktop or most other apps towards the notch. While you hold
the button over the island it opens on the Shelf tab with a dashed drop area; release to add. Drag a tile
out again to drop the file into another app - the shelf only ever **copies** out, it never moves or
deletes your originals.

| Setting (`config.ini` key) | Default | What it does |
|---|---|---|
| Open shelf on file drag (`shelf_peek`) | On | Opens the island when you drag a file to the notch. Off: the shelf still takes drops while the island is open on any tab. |
| Shelf keeps (`shelf_mode`) | Links | `links` remembers only the path (no disk space; the original must stay where it is). `copies` stores a private copy in `%APPDATA%\NotchIsland\shelf` (files up to 512 MB; folders and bigger files stay links). |
| Shelf clears (`shelf_expire`) | 1 d | `never`, `1h`, `1d` or `quit` (emptied when the island exits). Expired items and private copies are deleted; links are only forgotten. |

At most 24 items; a 25th pushes the oldest off. The list survives a restart (`shelf.txt` next to
`config.ini`); items whose file has vanished are dropped. Private copies are deleted with their item and
the shelf never deletes anything outside its own folder.

**How it works.** The overlay is click-through, so Windows cannot hand it a drag. As soon as the left
button is held with the pointer on the collapsed island the window becomes hit-testable and registers as
an OLE drop target (`IDropTarget`, files only, always a *copy* effect). Dragging out runs `DoDragDrop` with
a shell data object (`SHCreateDataObject`). The list, limits, expiry, tile layout and persistence are pure
code in `src/shelf.rs` and unit-tested; the COM glue is in `src/win.rs`.

## Nearby (LocalSend)

The right-hand rail of the Shelf tab lists phones, laptops and TVs that run
[LocalSend](https://localsend.org) on the same Wi-Fi. Drag a shelf tile onto a device row - or drag files
from Explorer straight onto it - and they are sent. Dropping on the left (the tiles) keeps them on the
shelf instead. Nothing leaves the local network and no account is involved; the rail shows the transfer's
progress and its outcome.

Notch Island speaks LocalSend v2: it listens for announcements on `224.0.0.167:53317`, sends with
`POST /api/localsend/v2/prepare-upload` followed by `/upload`, and **receives** on the same TCP port
(`prepare-upload` / `upload` from the phone). A folder dropped on a device row is sent as the files
inside it, with their sub-paths kept.

**Receiving.** Off by default: the app discovers and announces itself for sending, but does not
listen for incoming transfers until **Accept incoming files** (`nearby_receive`) is switched on in
**Settings → Data**. Turning it on starts the listener right away; turning it back off takes effect
after a restart. With it on, files sent to this computer are answered by the island itself. A transfer is shown
before anything is written: the sender, the number of files and their size, with **Accept** and
**Decline**. Nothing is saved before Accept; Decline, closing the island or ignoring the card for a
minute refuses the transfer. After accepting, each transfer gets its own folder and that folder
appears as a tile on the Shelf when it is complete. The folder is `Downloads\Notch Island` unless
`nearby_folder` points somewhere else. Both LocalSend modes are accepted on the same port (HTTPS with
this app's certificate, or plain HTTP for senders with Encryption off). A transfer being written shows
`From <device> · 45%` in the rail.

**PIN.** A phone can ask for a PIN before sending. When it does, the rail's transfer slot becomes a
PIN field: type the digits and press Enter (Esc cancels, a wrong PIN fails the send). To make senders
ask *you*, set `nearby_pin` to a PIN (digits, up to 12); the rail then shows `PIN 1234` so you can read
it out, and every `prepare-upload` without the matching `X-PIN` header is refused. Leave it empty to
accept anyone on the local network. The PIN and the receive folder can also be changed inside the
island: **Settings → Data → Nearby PIN / Received files**, click the field, type and press Enter
(Esc cancels).

**Encryption.** LocalSend's default HTTPS mode (mutual TLS with self-signed certificates) is supported.
On first use the app creates its own certificate and keeps it as `%APPDATA%\NotchIsland\localsend.crt`
and `.key`; the SHA-256 of that certificate is the fingerprint announced to other devices, and a
receiver checks it against the certificate presented during the handshake (so the receiving device
trusts this app as one fixed device). In the other direction the app pins the receiver to the fingerprint
from its announcement and aborts the handshake if the certificate does not match, before any request or
file content is written. Devices with Encryption off (plain HTTP) work too; the rail shows `encrypted`
for HTTPS devices. Deleting the two files gives this app a new identity (other devices see it as a new
device). The receiver still gets its normal accept prompt. Two device rows fit the pill; the number in
the rail header is the total found.

| Setting (`config.ini` key) | Default | What it does |
|---|---|---|
| Receive folder (`nearby_folder`) | `Downloads\Notch Island` | Where received transfers are written, one subfolder per transfer. |
| Receive PIN (`nearby_pin`) | empty | Digits a sender has to type before this device accepts a transfer. Empty = open to the local network. |
| Accept incoming files (`nearby_receive`) | off | Starts the listener that accepts incoming transfers; off keeps the app send-only and the listening socket closed. |

**Launcher.** `send <device> <file>` sends a shelf file to a nearby device without opening the Shelf
tab: type `send` for a hint, `send anna` to see her as a target, then a file fragment to match it
against the shelf's files. Typing `send` starts discovery in the background if it had not started yet,
so a device list is ready even on a fresh launch.

## How it stays light

* **Zero idle cost.** A collapsed island with nothing playing does nothing: hover is detected with
  *raw mouse input* delivered to the window even while it is click-through (it wakes only when the
  mouse moves), media and clipboard changes arrive as OS events, and the only timer is a 4-second
  housekeeping tick (fullscreen check, keep-on-top).
* **Frames only while animating.** Spring physics (fixed 240 Hz sub-steps, frame-rate independent)
  drives pill size, tab slide, scroll and gauges. While any spring is moving the loop paces itself on
  `DwmFlush` (vsync) and paints at `fps_cap` (60); the moment everything settles it blocks in
  `GetMessage` again. The equalizer / progress bar / marquee use their own slow timers only while visible.
* **Click-through.** The window is a layered, per-pixel-alpha, topmost, no-activate tool window
  (no taskbar button). Fully transparent pixels never receive mouse input; additionally
  `WS_EX_TRANSPARENT` is set while collapsed and cleared on hover so even the pill itself does not
  block clicks until you actually reach for it.
* **Small footprint.** Software rendering into a 480x200 (DPI-scaled) DIB, glyph cache, 128 px album
  art, history capped at 4000 chars/entry, working set trimmed after collapsing. System, GPU and
  network stats are sampled once a second, and only while the System tab is open (or, in `gamebar`
  full-screen mode, while the game bar itself is showing). Clipboard history lives in RAM only and is
  never written to disk; content flagged by password managers
  (`ExcludeClipboardContentFromMonitorProcessing`) is skipped.
* **Images stay cheap.** A copied image is deflate-compressed and thumbnailed (96x60) on the clipboard
  worker thread; only the compressed bytes and the thumbnail are kept. The oldest unpinned images are
  dropped once `image_budget_mb` is exceeded (the newest one always stays), identical images are
  deduplicated by hash, and images over 128 MB raw are ignored. Copying a row back decompresses it on
  the worker thread.
* **Timer costs one wake-up per second, only while it runs.** Paused or idle, it schedules nothing.
* **Downloads and Wi-Fi cost nothing while idle.** The folder watcher and the network event sleep until Windows signals a change; the folder is rescanned every 2 s only while a partial download file exists.
* **The setup and the Google sign-in exist only while used.** The wizard is plain state; the sign-in thread listens on a local port for at most three minutes and the location thread ends after one reading.
* **Agenda and weather run only when due.** With no `agenda_source` and no position set nothing runs. With peeks on, the calendar is re-read every 30 minutes (5 after a failure) and one deadline is armed for the next "starts soon" moment; the weather is fetched at start-up, when the Agenda tab opens (never more often than every 30 minutes, and only while the island is on screen) and once after midnight for the daily peek. Fetches run on a short-lived thread.
* **Tasks cost one wake-up per alert.** The next "due soon" or "due now" moment is the only deadline a task list arms; with no pending due times nothing is scheduled.

## Layout

```
src/main.rs     message loop, vsync pacing
src/app.rs      state machine: hover/click/pin, springs, workers, render scheduling
src/ui.rs       all drawing (pill, compact/peek content, seven pages)
src/layout.rs   geometry + hit-testing (pure, unit-tested)
src/settings.rs Settings tab as data: categories, rows, controls, what a click does to the config (pure, unit-tested)
src/sound.rs    generated tones + your own .wav overrides, played with winmm (synthesis and WAV handling pure, unit-tested)
src/launcher.rs  launcher: query parsing, scoring, commands, calculator, file-scan fallback, list state, hotkey (pure, unit-tested)
src/convert.rs   unit and currency conversion, ECB rates parsing and caching rules (pure, unit-tested)
src/usage.rs     launch counts and recency behind "Recent" and the frequency boost (pure, unit-tested)
src/emoji.rs     emoji name table and search (pure, unit-tested)
src/tasks.rs     task list, due times, alerts, note file names, `tasks.txt` text form (pure, unit-tested)
src/shelf.rs    the Shelf: items, limits, expiry, tile geometry, persistence, copies (pure, unit-tested)
src/nearby.rs   LocalSend v2: UDP multicast discovery, sending and receiving, mutual TLS with pinned
                certificates, PIN handshake, one folder per received transfer,
                prepare-upload / upload, transfer state
src/timer.rs    countdown state machine (pure, unit-tested)
src/power.rs    charger / low-battery event detection (pure, unit-tested)
src/detect.rs   link and colour recognition for clipboard text (pure, unit-tested)
src/gfx.rs      tiny-skia canvas, shapes, glyph cache, image blitting
src/win.rs      layered window, DIB present, raw input, tray, autostart, OLE file drop target / drag source
src/ffi.rs      hand-written Win32 declarations (the `windows` crate is used only for WinRT)
src/media.rs    GSMTC worker thread + cover-art decoding
src/notify.rs   toast-notification worker thread (WinRT UserNotificationListener, best-effort)
src/devices.rs  volume (COM callback), mic / camera (registry notifications), Bluetooth (DeviceWatcher),
                downloads folder (change notification), Wi-Fi (WinRT network status event)
src/setup.rs    first-run setup: steps, buttons, state machine (pure, unit-tested)
src/google.rs   Google OAuth URLs / forms and Calendar API parsing (pure, unit-tested)
src/json.rs     small JSON reader (pure, unit-tested)
src/agenda.rs   .ics reader, repetition, upcoming events, labels, alert rule (pure, unit-tested)
src/weather.rs  Open-Meteo request and reply reader, conditions, refresh rules (pure, unit-tested)
src/activity.rs pure logic: download tracking and speed, Wi-Fi event dedupe and texts, mic / camera start rule
src/clip.rs     clipboard worker: files, text, images (arboard + Win32), compression, thumbnails
src/sys.rs      CPU / GPU / RAM / network / battery sampling (GPU and network via PDH)
src/history.rs  clipboard history: kinds, pinning, image budget (pure, unit-tested)
src/spring.rs   damped-spring physics (pure, unit-tested)
src/config.rs   config.ini parser + writer (pure, unit-tested)
```

## Limitations

Primary monitor only. The launcher lists Start Menu shortcuts only (no Store / UWP apps); file search needs
Windows Search to be running and the folder indexed (it queries the index over OLE DB, with no new crates; if it is
unavailable the Files section stays empty). Pasting from the launcher sends a synthetic Ctrl+V, which an
elevated window ignores. Clicking a *file* row copies the paths as text (it does not put the files themselves
back). Images are captured when no text is on the clipboard (spreadsheet cells give text, not a picture).
Media controls act on the session Windows
considers current (the same one the volume flyout shows). Not code-signed, so SmartScreen may warn on first run.

**Notification peeks need Windows' permission.** They go through WinRT's `UserNotificationListener`.
Turn on *Settings > Privacy & security > Notifications > Let apps / desktop apps access your
notifications*; while that is off the island shows a one-time "Notification access blocked" peek and
re-checks every 15 s, so no restart is needed after allowing it. Unpackaged apps usually cannot
subscribe to the live notification event, so while peeks are on the island polls the toast list every
2 s (new toasts are recognised by id; nothing that was already there is replayed). With the setting
off the worker only sleeps.

**Device peeks are event-driven, no polling.** Volume: `IAudioEndpointVolumeCallback` on the default
output (the default device is re-checked every 10 s). Brightness: `GUID_VIDEO_CURRENT_MONITOR_BRIGHTNESS`
power-setting notifications - laptop panels; most external monitors never report brightness to
Windows, so no peek there. Caps / Num Lock: raw keyboard input, registered only while that peek is
on, and only those two keys are looked at. Mic / camera: Windows' own usage log under
`HKCU\...\CapabilityAccessManager\ConsentStore` (the same data as the privacy icon in the taskbar),
watched with `RegNotifyChangeKeyValue`. Bluetooth: WinRT `DeviceWatcher` on connected classic and LE
devices (a device shown in both lists peeks once). Downloads: a kernel change notification on the
downloads folder (`FindFirstChangeNotificationW`) wakes the app; Chrome / Edge `.crdownload`,
Firefox `.part` and `.download`, `.partial` and `.tmp` files count once they have grown past 256 KB,
and sizes are read from the open files because directory listings lag while a browser writes. A
browser does not publish the total size, so the peek shows bytes so far and speed, not a percentage.
Wi-Fi: WinRT `NetworkInformation.NetworkStatusChanged` for the default internet connection (a
network with no internet access is not reported); latency is one short ICMP probe to `ping_host`
after connecting. Clicking a notification peek opens the sender
through `shell:AppsFolder\<AUMID>`; apps that are not in the Start menu cannot be opened that way.

**GPU usage and network speed go through PDH** (`\GPU Engine(*)\Utilization Percentage`,
`\Network Interface(*)\Bytes Received/sec` and `...Bytes Sent/sec`). GPU load is the busiest engine
(per-process instances summed per engine, like Task Manager); network speed is the busiest adapter, so
virtual adapters (Hyper-V / WSL / VPN) do not double-count. If a counter fails to open on a given machine (unsupported GPU driver, no active
network adapter, etc.) that one gauge just shows "n/a" / stays at the last good value - it does not
bring anything else down.

**The clipboard search box steals keyboard focus while you type in it**, via an explicit, narrow
exception to this window's usual "never takes focus" behaviour (`SetForegroundWindow` + `SetFocus`,
released back on `Escape`, `Enter`, a click elsewhere, or focus loss such as Alt+Tab). This is the one
place the island behaves like a normal focusable window, and it has had less real-world exercise than
the rest of the UI - if it ever seems to "eat" a keystroke meant for another window, click elsewhere
or press `Escape` to release it.

**Game bar mode** (`fullscreen_mode = gamebar`) makes the window click-through and ignore the mouse
entirely while a full-screen app is active, by design - that is what lets clicks and gameplay pass
straight through to the game underneath it.

**Game-bar FPS / lows / frame time** come from a private real-time ETW session on the DXGI and D3D9
`Present` events (the source PresentMon uses), measured for the foreground process - no injection,
works with any Direct3D game, and the session only exists while the game bar shows a frame readout.
Starting an ETW session needs administrator rights or membership of the *Performance Log Users* group;
without that the bar shows `FPS admin` (add yourself with `net localgroup "Performance Log Users"
%USERNAME% /add`, then sign out and in). Vulkan / OpenGL titles that do not present through DXGI show
`FPS –`. Lows are the 99th / 99.9th percentile frame time of the last 10 s, as FPS. Ping is an ICMP
echo once a second; hosts that drop ICMP show `–`.

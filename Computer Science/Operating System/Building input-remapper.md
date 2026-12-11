## Overview

`input-remapper` is a kernel-level input remapper for **Ubuntu 26.04+ on Wayland**: a C++26 daemon (`input-remapperd`) plus a terminal UI / CLI (`input-remapper`). It remaps any mouse button or key to a key or combination, per device:

```yaml
- from: BTN_SIDE            # mouse side button
  to: [KEY_LEFTALT, KEY_LEFT]
  mode: tap
```

This note collects two kinds of knowledge:

1. **How it is built** — the recommended Docker-isolated build, the manual CMake build, and `.deb` packaging.
2. **How to build one yourself** — the architecture and the steps needed to write an evdev/uinput remapper from scratch, including the parts that are easy to get wrong (stuck keys, hotplug, permissions, hardening).

> **TL;DR**
>
> ```bash
> ./scripts/docker.sh deb        # build + test + package, entirely in Docker
> sudo apt install ./dist/input-remapper_*.deb
> sudo usermod -aG input "$USER" # then log out / in
> input-remapper                 # open the TUI
> ```

---

## Why kernel-level? Why not a keybinding?

On X11 you could grab keys from user space. Wayland deliberately removed that capability: a client cannot see or intercept another client's input, and compositors expose nothing like a global remap hook.

The remaining place that sits **below every compositor** is the kernel input subsystem:

- **evdev** (`/dev/input/event*`) — read raw events from a physical device, and `EVIOCGRAB` it so events go only to you.
- **uinput** (`/dev/uinput`) — create a *virtual* keyboard/mouse and inject events into it. To the compositor and apps, the virtual device is indistinguishable from hardware.

So the pipeline is: grab the physical device → rewrite events in user space → emit them on a virtual device. It works identically on GNOME, KDE, Sway, and Hyprland, and it works before you ever log in.

![[input-remapper-architecture.svg]]

---

## Architecture

One daemon, one engine per physical device, one process loop:

| Component | Path | Responsibility |
|---|---|---|
| `input-remapperd` | `src/daemon/` | evdev grab, uinput virtual devices, device manager + hotplug, IPC server |
| `RemapEngine` | `src/engine/` | Pure event-in/event-out state machine; O(1) trigger lookup |
| shared code | `src/common/` | YAML config (strict validation), key-code names/aliases, IPC protocol, logging |
| `input-remapper` | `src/tui/` | FTXUI terminal UI + CLI, IPC client |
| packaging | `packaging/` | systemd unit, udev rule, modules-load, Debian maintainer scripts |
| tests | `tests/` | Catch2 suite — runs device-free, no `/dev/input` needed |

### What happens to one button press

1. **Discover** — `libudev` enumerates `/dev/input/event*`; each device is matched against YAML profiles by name substring plus optional `vendor_id`/`product_id`.
2. **Grab** — after waiting up to `grab_timeout_ms` for held keys to be released, the daemon takes an exclusive evdev grab (`EVIOCGRAB`). Unmatched devices are left alone entirely (not grabbed, not proxied).
3. **Translate** — the engine checks the event against compiled rules. Unmapped events pass through untouched; mapped ones are rewritten.
4. **Emit** — rewritten events are written to shared virtual-keyboard / virtual-mouse `uinput` devices, never to the physical device.
5. **Hotplug** — udev `add`/`change`/`remove` events are handled live; transient open/grab failures retry with exponential backoff (1s, 2s, 4s … capped at 30s), independent of udev.
6. **Control** — the TUI/CLI talks to the daemon over a Unix socket (`/run/input-remapper/daemon.sock`): edit profiles, capture live input, monitor events, pause/resume, and hot-reload without restarting.

The daemon serves one `epoll` loop (device fds, uinput fds, udev monitor, IPC). LED/switch/sound state written by the compositor to a virtual device (e.g. CapsLock LED) is read back and mirrored to the physical device; force feedback is not forwarded because effect IDs are per-device.

---

## The engine: the part that must not get stuck keys

`RemapEngine` (`src/engine/remap_engine.hpp`) is deliberately boring, for a reason: it runs on **every event from every device**, and a bug here means stuck keys for the whole desktop.

- **Compiled, O(1) lookup.** Rules are compiled at load time into an array indexed by key code (`KEY_MAX + 1` entries) for single-key triggers. Multi-key *chords* go in a small separate list (max 6 trigger keys, max 8 output keys per rule). The per-event path makes no heap allocations.
- **Reference-counted outputs.** If two active rules drive the same output code, the virtual key-down is emitted once and the key-up only when the *last* holder releases. Tap rules participate in the same refcount, so a tap can never kill a concurrently held output. The device manager refcounts again across devices, so two mice cannot release each other's keys.
- **`hold` vs `tap`.** `hold` mirrors press/repeat/release (a held CapsLock→Esc stays down). `tap` emits one press+release pair immediately (a side button fires Alt+Left once).
- **Flush on transitions.** On reload, pause, or disconnect, every currently held virtual output is released exactly once (plus a single `SYN_REPORT`), while *physical* pressed state is preserved — a key held across a reload stays tracked, so it does not die or get stuck.
- **Chord caveat.** There is no press buffering: the first member of a chord reaches the OS before the chord completes; only then does the mapped output take over. This is inherent to intercepting a stream you cannot predict.

Lesson for your own build: **state-machine correctness (refcounts, flush, repeat handling) matters more than features.** Almost every "my keys are stuck" bug in a remapper is a missing release or a double release, not a lookup bug.

---

## How to build the project

### Prerequisites

| Requirement | Source of truth |
|---|---|
| Ubuntu 26.04+, Wayland, `systemd` + `udev` | `README.md`, `docs/install.md` |
| C++26, CMake ≥ 3.28, Ninja | `CMakeLists.txt`, `CMakePresets.json` |
| `libevdev ≥ 1.12`, `libudev ≥ 249`, `libsystemd ≥ 249`, `yaml-cpp ≥ 0.7` | `CMakeLists.txt` (`pkg_check_modules`) |
| `libftxui-dev` (TUI), `libcatch2-dev` (tests, Catch2 3) | `CMakeLists.txt` |
| `dpkg-dev` (only for `.deb` verification) | `Dockerfile` |

### Path A (recommended): Docker-isolated build

**All build/test/package runs in Docker** via `./scripts/docker.sh` — never on the host, where the real `input-remapperd` service, `/dev/input`, and `/dev/uinput` live. Dependencies are baked into the image; no host toolchain is needed.

```bash
./scripts/docker.sh test       # build + Catch2 tests
./scripts/docker.sh test-all   # debug + release
./scripts/docker.sh build      # build only
./scripts/docker.sh smoke      # --help/--version, validate example, ldd check
./scripts/docker.sh verify     # test + smoke + .deb build/verify
./scripts/docker.sh deb        # verify's packaging step + export .deb to dist/
./scripts/docker.sh shell      # debug shell in the container
./scripts/docker.sh --no-host-check test   # skip host snapshot check
```

The isolation contract (`compose.yaml` + `Dockerfile` + `docker/entrypoint.sh`) is the interesting design decision:

| Guarantee | How |
|---|---|
| Can't reach host daemon/socket | `network_mode: none`; no bind mount of `/run`; entrypoint asserts the socket is absent |
| Can't grab input / create devices | No `devices:`, no `/dev` mount, `cap_drop: [ALL]`; asserts `/dev/uinput` & `/dev/input` absent |
| Can't touch host systemd/config | No mount of `/etc/input-remapper` or docker.sock; daemon never started in `verify` |
| Can't pollute host `build/` | Source mounted read-only; build tree is a named volume; `.dockerignore` excludes `build/`, `dist/`, `.git/` |
| Reproducible, no root-owned artifacts | Deps baked into pinned `ubuntu:26.04` image; runs as host UID:GID, read-only rootfs, `no-new-privileges` |

The script also snapshots host service state (MainPID, socket/config/`/dev/uinput` inode+mtime) before and after, and fails if it changed — evidence on top of the structural guarantees, not a substitute. The only host write is `deb` exporting to `./dist/` (gitignored). `scripts/build-deb.sh` refuses to run on the host at all (it requires `INPUT_REMAPPER_IN_CONTAINER=1`).

What intentionally does **not** run in-container: the daemon end-to-end. It needs real `/dev/input` + `/dev/uinput`, which are absent by design; that path needs a VM or a host with real devices. Engine, config, IPC, and TUI-model logic are covered device-free by tests, and the TUI itself is exercised under a PTY by the smoke step.

### Path B: manual CMake build (clean host / VM)

```bash
sudo apt-get update && sudo apt-get install -y \
  build-essential cmake ninja-build pkg-config dpkg-dev \
  libevdev-dev libudev-dev libyaml-cpp-dev libftxui-dev libsystemd-dev libcatch2-dev

cmake --preset release && cmake --build --preset release   # or: --preset debug
ctest --test-dir build/release --output-on-failure
sudo cmake --install build/release --prefix /usr/local
```

> Install-time `--prefix` does not rewrite the systemd unit. Installing anywhere other than the configure-time prefix requires `-DINPUT_REMAPPER_UNIT_BINDIR=<prefix>/bin` (the `.deb` build pins `/usr/bin`).

Useful CMake options: `INPUT_REMAPPER_TUI` (on), `INPUT_REMAPPER_TESTS` (on), `INPUT_REMAPPER_WERROR` (on — the project builds with `-Wall -Wextra -Wpedantic -Wconversion -Wshadow -Werror` plus `-fstack-protector-strong`, `-D_FORTIFY_SOURCE=3`, `-Wl,-z,now -Wl,-z,relro`).

Note the target graph: `common` → `engine` / `devices` → two executables, with `ipc_server`, `ipc_client`, and `tui_model` as separate static libraries linked (not recompiled) into both executables and the tests, so test objects can never diverge from shipped objects.

### Path C: `.deb` packaging (CPack)

`./scripts/docker.sh deb` runs `build-deb.sh --clean` inside the container: configure Release with prefix `/usr`, build, run tests, then CPack generates the package and `dpkg-deb --info/--contents` verify it. Extra args forward through, e.g. `./scripts/docker.sh deb --revision 2` for `input-remapper_0.1.0-2_amd64.deb`.

---

## Install, permissions, verify

The `.deb` seeds `/etc/input-remapper/config.yaml` from the example (fresh install only; existing config is never overwritten), creates the unprivileged `input-remapper` service user, reloads udev, and enables/starts `input-remapperd`. The daemon runs as that user with `SupplementaryGroups=input` — **not as root**.

```bash
sudo apt install ./dist/input-remapper_*.deb
sudo usermod -aG input "$USER"     # then log out / in (or: newgrp input)

systemctl status input-remapperd
input-remapper status              # paused/active, uptime, counters
input-remapper devices             # devices seen by the daemon
input-remapper validate /etc/input-remapper/config.yaml
input-remapper                     # TUI
```

Manual install additionally needs: copy `example.yaml` to `/etc/input-remapper/config.yaml` (`root:input`, `2775`/`664`), `udevadm control --reload-rules && udevadm trigger /dev/uinput`, `systemctl daemon-reload && systemctl enable --now input-remapperd`. The udev rule gives the `input` group access to `/dev/uinput` and loads the `uinput` module at boot, so the node exists before the daemon starts.

Verified on a live install: `input-remapper validate` on the shipped example prints `VALID '…example.yaml': 2 device profile(s), 6 mapping(s)`, and `status` reports the config path, uptime, grabbed-device count, and events processed.

---

## Configuration

Default path `/etc/input-remapper/config.yaml` (`--config` overrides). Validate before reloading — `input-remapper validate <file>` is offline, `input-remapper reload` hot-reloads with no restart, and `reload` only ever re-reads the daemon's configured file (the daemon refuses arbitrary paths over IPC and never repoints itself).

```yaml
version: 1
settings:
  grab_timeout_ms: 500      # wait for held inputs to release before grabbing
  wayland_only: true        # TUI refuses non-Wayland sessions
devices:
  - name: "Logitech MX Master"   # case-insensitive substring match
    enabled: true
    mappings:
      - from: BTN_SIDE
        to: [KEY_LEFTALT, KEY_LEFT]
        mode: tap
        description: "Browser Back"
      - from: BTN_MIDDLE
        to: KEY_LEFTMETA
        mode: hold
        description: "GNOME Activities Overview"
  - name: "Keychron"
    enabled: true
    mappings:
      - from: KEY_CAPSLOCK
        to: KEY_ESC
        mode: hold
        description: "CapsLock to Escape"
```

Rules worth knowing:

- `from`/`to` accept a single name, an `"A + B"` string, or a YAML list — including combinations on both sides. Names are canonical `KEY_*`/`BTN_*`, case-insensitive, plus aliases (`CTRL`, `SUPER`/`META`/`WIN`, `ESC`, `MOUSE_SIDE`, …). A bare name tries `KEY_` then `BTN_` prefixes, so bare `LEFT` means the **arrow key**, not the mouse button — write `BTN_LEFT`/`MOUSE_LEFT` for buttons.
- The schema is strict: unknown/duplicate keys at any level, duplicate codes in one list, trailing separators (`"KEY_A +"`), codes above `KEY_MAX`, `grab_timeout_ms` outside `0..10000`, nameless profiles, and duplicate profiles are all rejected.
- ⚠️ `KEY_POWER`/`KEY_SLEEP` are accepted as outputs: mapping a side button to `KEY_POWER` will suspend the machine when tapped. Intentional — but double-check your pairs.
- `wayland_only` is enforced by the TUI only; the daemon always grabs its configured devices (it cannot observe your display-server session).

---

## Build your own: a minimal blueprint

The same pipeline fits in a few hundred lines. The hard parts are not the loop — they are grab timing, refcounting, hotplug, and permissions.

1. **Enumerate devices.** Use `libudev` (or scan `/dev/input/event*` + `EVIOCGNAME`/`EVIOCGID`) and match profiles by name substring and/or vendor/product IDs. Keep unmatched devices untouched.
2. **Open evdev, query capabilities** (`EVIOCGBIT` for event types, key and relative/absolute axes), so your virtual device can mirror the physical one.
3. **Create virtual devices with uinput.** `UI_DEV_SETUP` a virtual keyboard and a virtual mouse whose capabilities are the union you will actually emit (all `EV_KEY` codes you output, plus `EV_REL`/`EV_ABS` you pass through). `UI_DEV_CREATE` registers them with the kernel.
4. **Grab, carefully.** Wait for held keys/buttons to be released first (`grab_timeout_ms`), then `EVIOCGRAB`. Grabbing while a key is down is how "stuck key after starting the daemon" bugs are born.
5. **Single-threaded `epoll` loop.** Read `struct input_event` batches, translate, write batches ending in `SYN_REPORT`. Passthrough events (motion, axes, unmapped keys) go to the virtual device unchanged.
6. **A small, correct engine.** Compile rules into a code→rule array; track physical pressed state with a bitset; refcount outputs; flush all held outputs on reload/pause/exit. Preserve physical state across reloads.
7. **Hotplug + retry.** Monitor udev; on `remove`, flush and destroy that device's passthrough; on `add`, re-run discovery. Retry transient failures with capped exponential backoff instead of dying.
8. **Ship it like a system service.** Dedicated unprivileged user in the `input` group, udev rule for `/dev/uinput`, module auto-load, hardened unit (below). A root daemon that grabs keyboards is a liability you will eventually regret.

Minimal skeleton (illustrative, not complete):

```cpp
#include <libevdev/libevdev.h>
#include <linux/input.h>
#include <linux/uinput.h>
#include <sys/epoll.h>
#include <fcntl.h>
#include <unistd.h>
#include <cstdio>

// evdev read side: physical device -> engine -> uinput write side
int main() {
    int evdev = open("/dev/input/event8", O_RDONLY | O_NONBLOCK);
    libevdev* dev = nullptr;
    libevdev_new_from_fd(evdev, &dev);

    int uinput = open("/dev/uinput", O_WRONLY | O_NONBLOCK);
    // Declare capabilities first: UI_SET_EVBIT / UI_SET_KEYBIT for every
    // event type and code the virtual device will emit (or pass through),
    // UI_SET_RELBIT / UI_SET_ABSBIT for axes. Skipping this is the classic
    // "virtual device exists but the compositor ignores it" bug.
    struct uinput_setup setup{};
    setup.id.bustype = BUS_USB;
    setup.name = "virtual-remapped-device";
    ioctl(uinput, UI_DEV_SETUP, &setup);
    ioctl(uinput, UI_DEV_CREATE);

    ioctl(evdev, EVIOCGRAB, 1);  // exclusive: events now only reach us

    int ep = epoll_create1(0);
    epoll_event ev{ .events = EPOLLIN, .data.fd = evdev };
    epoll_ctl(ep, EPOLL_CTL_ADD, evdev, &ev);

    while (true) {
        int n = epoll_wait(ep, &ev, 1, -1);
        if (n <= 0) continue;
        input_event in;
        while (read(evdev, &in, sizeof(in)) == sizeof(in)) {
            // TODO(you): RemapEngine::process(in) -> OutputBatch out;
            // unmapped events pass through; mapped keys are rewritten.
            input_event out = in;               // passthrough placeholder
            if (out.type == EV_KEY) { /* rewrite out.code here */ }
            // A SYN_REPORT event terminates each batch: the kernel only
            // delivers the frame to clients once it is written through.
            write(uinput, &out, sizeof(out));
        }
    }
}
```

### Hardening the daemon (the part most DIY versions skip)

The shipped unit is a good checklist:

- Dedicated `input-remapper` user + `SupplementaryGroups=input`; never root. Input-group membership is what grants `/dev/input` and `/dev/uinput`.
- `DeviceAllow=char-input rwm` + `/dev/uinput`. ⚠️ **Wildcard device nodes do not work here**: the old `/dev/input/event*` path spec matched nothing, systemd's device policy denied every event node, and the daemon silently saw *zero* devices. `char-input` is the device-group form (major 13) and covers hotplugged nodes too.
- `ProtectSystem=strict` with an explicit `ReadWritePaths=+/dev/uinput +/dev/input /run/input-remapper`, `ProtectHome=read-only`, `PrivateTmp`, `NoNewPrivileges`, `UMask=0077`, `RestrictAddressFamilies=AF_UNIX AF_NETLINK` (AF_NETLINK is for udev, AF_UNIX for IPC/`sd_notify`), `MemoryDenyWriteExecute`, `LockPersonality`, `Type=notify` readiness.
- IPC over a Unix socket with peer-credential checks, and a strict rule that reload only ever names the daemon's configured config file — a TUI that can point a privileged daemon at arbitrary files is a privilege-escalation bug waiting for a reporter.

---

## Testing without hardware

The test suite (`input_remapper_tests`, Catch2) is deliberately device-free — everything in it runs in the Docker container with no `/dev/input`:

| Suite | Covers |
|---|---|
| `test_config.cpp` | Strict YAML validation, duplicate/unknown keys, aliases, canonical serialization, atomic save |
| `test_remap_engine.cpp` | Single/chord triggers, `hold` vs `tap`, output refcounting, flush on reload/pause, repeat handling |
| `test_key_codes.cpp` | Name/alias resolution, prefix fallback (`LEFT` → arrow, not button) |
| `test_ipc_protocol.cpp` / `test_ipc_stream.cpp` | Message framing, malformed/truncated streams |
| `test_tui_model.cpp` | TUI edit model: undo/redo, selection stability, dirty tracking |

Run it with `./scripts/docker.sh test` (release) or `test-all` (debug + release). The genuinely untestable-in-CI part — real grab + uinput + a compositor receiving events — is verified on a host/VM with real devices, plus the PTY-driven TUI smoke test in `verify`.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Daemon sees **zero devices** | Device policy denied the nodes, or user not in `input` group | Confirm `DeviceAllow=char-input` (not `/dev/input/event*`); `usermod -aG input`, log out/in |
| `status` shows grabbed = 0 for your mouse | Profile name/IDs don't match, or profile disabled | `input-remapper devices`; check name substring, `vendor_id`/`product_id`, `enabled: true` |
| `/dev/uinput` missing | Module not loaded | Load `uinput`; the package ships a modules-load.d entry (`input-remapper.conf`) |
| TUI refuses to start | `wayland_only: true` and no `WAYLAND_DISPLAY` | Run inside Wayland, or pass `--ignore-wayland-check` |
| Config rejected on `validate`/`reload` | Strict schema: unknown keys, duplicate codes, `"KEY_A +"`, profile without name+IDs | Fix per the error message; validate before reload |
| Keys stuck after reload/pause | Outputs not flushed (a bug, or a very old build) | The engine flushes held virtual outputs on every transition; if you see this, check the build version |
| Old `/usr/local` install shadows the `.deb` | Stale manual install earlier in `$PATH`/systemd | Remove the manual install first; `postinst` warns about this |
| Both old and new daemons running | Pre-rename `ubuntu-mouse-remap` (`mouse-remapd`) is a *different* package | `systemctl disable --now mouse-remapd && apt remove ubuntu-mouse-remap`, then install; first `.deb` install migrates `/etc/ubuntu-mouse-remap/config.yaml` |

---

## Cheat sheet

```bash
# Build & package (Docker only — see Path A)
./scripts/docker.sh test | verify | deb | shell

# Operate
systemctl status input-remapperd
input-remapper                 # TUI (default)
input-remapper validate config.yaml
input-remapper devices | status | reload | pause | resume
input-remapper --config ./my.yaml --socket /run/input-remapper/daemon.sock

# Update / uninstall
sudo apt install ./dist/input-remapper_*.deb
sudo apt remove input-remapper        # keeps config; apt purge removes it
```

## References

1. Project repository — <https://github.com/noopenryu/input-remapper> (`README.md`, `docs/install.md`, `docs/usage.md`, `docs/configuration.md`, `docs/development.md`, `config/example.yaml`)
2. Kernel input subsystem documentation — <https://www.kernel.org/doc/html/latest/input/input.html> (evdev, uinput, `EVIOCGRAB`)
3. Local source layout: `src/daemon/` (grab/uinput/hotplug), `src/engine/remap_engine.hpp` (engine invariants), `packaging/input-remapperd.service.in` (hardening checklist)

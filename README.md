<p align="center"><img src="icons/mirx.svg" width="128" alt="mirx logo"></p>

<p align="center">
  <a href="https://github.com/devidence-dev/mirx/actions/workflows/ci.yml"><img src="https://img.shields.io/github/check-runs/devidence-dev/mirx/main?nameFilter=%F0%9F%A7%AA%20CI%20%2F%20%F0%9F%A7%AA%20Test&label=tests&logo=nodedotjs&logoColor=white" alt="tests"></a>
  <a href="https://github.com/devidence-dev/mirx/actions/workflows/ci.yml"><img src="https://img.shields.io/github/check-runs/devidence-dev/mirx/main?nameFilter=%F0%9F%A7%AA%20CI%20%2F%20%F0%9F%A7%B9%20Biome&label=biome&logo=biome&logoColor=white" alt="biome"></a>
  <a href="https://github.com/devidence-dev/mirx/actions/workflows/ci.yml"><img src="https://img.shields.io/github/check-runs/devidence-dev/mirx/main?nameFilter=%F0%9F%A7%AA%20CI%20%2F%20%F0%9F%8E%A8%20GLSL&label=GLSL&logo=opengl&logoColor=white" alt="GLSL"></a>
  <a href="https://sonarcloud.io/summary/new_code?id=devidence-dev_mirx"><img src="https://sonarcloud.io/api/project_badges/measure?project=devidence-dev_mirx&metric=alert_status" alt="Quality Gate Status"></a>
  <a href="https://sonarcloud.io/summary/new_code?id=devidence-dev_mirx"><img src="https://sonarcloud.io/api/project_badges/measure?project=devidence-dev_mirx&metric=coverage" alt="Coverage"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--2.0--or--later-blue.svg?logo=gnu&logoColor=white" alt="License: GPL-2.0-or-later"></a>
</p>

# 📸 mirx

Screenshot and annotate on GNOME Shell: grab a window, an area or a monitor, mark it up, then copy or save. Everything stays on your machine.

Targets **GNOME Shell 50 on Wayland**, tested on Ubuntu 26.04 LTS (GNOME Shell 50.1). Other Shell versions are not declared compatible.

## ✨ Features

- 🎯 **Three ways to select**: drag an area, click a window, or click empty space (desktop or top bar) or press Ctrl+A for the whole monitor under the pointer. A selection stays within one monitor.
- 🔍 **Magnifier** with a band crosshair and live cursor coordinates.
- 📐 **Alignment guides**: thin guides span the monitor under the pointer, with a single compact thin cross on the pixel you are aiming at. Coordinates keep their `x:`/`y:` badge beside the pointer.
- ✏️ **Annotation tools**: arrow, rectangle, ellipse, numbered marker, highlighter, pixelate and text. Seven colours, stroke width 1-30 px. Change the width of a selected annotation with the mouse wheel.
- ① **Numbered markers** that renumber themselves when you delete one.
- ◐ **Gradient toggle** for arrows, rectangles, ellipses and markers.
- ↩️ **Undo / redo** per gesture, including moving or resizing the capture box by dragging. Nudging the selection with the arrow keys is not undoable.
- 💾 **Copy or save** as PNG or JPG. Guides, magnifier, toolbar and handles are never exported.
- 🔒 **Local only**: no network, no capture history.
- ⚡ **GPU rendering** for the overlay and the export.
- 🖥️ **HiDPI and fractional scaling**: exports match physical pixels (a 400 × 300 selection at 200% saves 800 × 600).

## 📦 Installation

### 📥 From GitHub Releases

Download `mirx@devidence.dev.vX.Y.Z.shell-extension.zip` from the [latest release](https://github.com/devidence-dev/mirx/releases/latest), then install it:

```sh
gnome-extensions install --force mirx@devidence.dev.vX.Y.Z.shell-extension.zip
```

Then **log out and back in** (Wayland only loads new extension code at login), and enable it:

```sh
gnome-extensions enable mirx@devidence.dev
```

### 🚧 extensions.gnome.org (planned)

Publication on [extensions.gnome.org](https://extensions.gnome.org/) is planned for a future version. Until then, use GitHub Releases or build from source.

### From source

You need Node.js 22 or later, `glib-compile-schemas` (package `libglib2.0-bin`) and `zip` (or Python 3 as a fallback).

```sh
npm run pack
gnome-extensions install --force dist/mirx@devidence.dev.v*.shell-extension.zip
```

Then **log out and back in** (Wayland only loads new extension code at login), and enable it:

```sh
gnome-extensions enable mirx@devidence.dev
gnome-extensions prefs mirx@devidence.dev
```

Updating works the same way: install the new package, then log out and in.

`GLIB_COMPILE_SCHEMAS=/absolute/path` overrides the schema compiler used by `npm run pack`.

## 🖱️ Usage

Press **Alt+Shift+X**, or choose **Take screenshot** from the top bar icon menu (left or right click; the item shows your current shortcut). You can hide the icon in Preferences; the shortcut still works. The screen freezes. Hover to preview what a click would pick (a window, or the whole monitor where there is no window), then drag, click or press Ctrl+A. Annotate, then copy or save.

Annotations keep their screen position when you adjust the selection. Each annotation has a subtle shadow that follows its visible shape; shadows appear in exports and are clipped to the selection along with the annotations.

## ⌨️ Keyboard shortcuts

| Key                              | Action                                                                                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Alt+Shift+X                      | Open the capture (configurable)                                                                                                          |
| V / A / R / E / N / H / P / T    | Select/move / arrow / rectangle / ellipse / numbered marker / highlighter / pixelate / text                                              |
| Hold Ctrl                        | Temporarily select, move or resize without changing the active tool; releasing Ctrl deselects (the select/move tool keeps its selection) |
| Ctrl+A                           | Select the monitor under the pointer                                                                                                     |
| Arrow keys / Shift+arrow keys    | Move / resize the selection by one pixel                                                                                                 |
| Ctrl+C / Ctrl+S                  | Copy to clipboard / save to file                                                                                                         |
| Enter                            | Run the configured Enter action (copy or save)                                                                                           |
| Ctrl+Z / Ctrl+Shift+Z            | Undo / redo                                                                                                                              |
| Delete                           | Delete the selected annotation (select/move tool)                                                                                        |
| Esc                              | Cancel text, deselect an annotation, or close the capture                                                                                |
| Shift (while drawing an ellipse) | Perfect circle                                                                                                                           |
| Enter / Shift+Enter (text)       | Confirm / add a new line                                                                                                                 |

Mouse: a new capture has no tool chosen (nothing highlighted). In that idle state the cursor is the normal arrow inside the selection, dragging inside does nothing, and only the eight handles resize the selection. Choose the select/move tool (click it or press V) to drag the selection by its empty interior, click an annotation to select, move or resize it, or double-click text to change its content. With an annotation selected (select/move tool or held Ctrl), scroll up to make it thicker and down to make it thinner; consecutive steps undo together.

## ⚙️ Preferences

Choose **Preferences** from the top bar icon menu, or open with `gnome-extensions prefs mirx@devidence.dev`. The menu shows the keyboard shortcut next to **Take screenshot** and updates it when you change it.

Annotation colour and the gradient toggle are shared across tools and remembered locally as soon as they are changed. Each drawing tool remembers its own size; the default width applies to tools without a saved size and changing it does not clear saved overrides. The colour preference sets the shared colour for the next capture and is also updated by toolbar choices. New captures start idle and empty: screenshots, annotations, selections and undo history are not saved by this feature.

| Setting                         | Default         | Notes                                              |
| ------------------------------- | --------------- | -------------------------------------------------- |
| Keyboard shortcut               | `Alt+Shift+X`   | Needs Ctrl, Alt or Super                           |
| Enter action                    | Copy            | Copy or Save                                       |
| Image format                    | PNG             | PNG or JPG                                         |
| Capture folder                  | `~/screenshots` | Must start with `/` or `~/`. Created if missing    |
| Show icon in top bar            | On              | Show or hide the top bar icon                      |
| Color (remembered from toolbar) | `#ff0000`       | Hex, six digits                                    |
| Default width                   | 3 px            | 1-30; fallback for tools without a remembered size |
| Glass translucency              | 80%             | 0–100% contribution of the frozen screenshot       |
| Button highlight                | 28%             | 0–100% glass fill opacity for highlighted buttons  |
| Perpendicular color bar         | Off             | Turn the style bar 90° at the main bar's right end |
| Toolbar size                    | 100%            | 70–150%, scales the toolbar and its icons          |

The **Toolbar** preferences page includes a live preview of the glass appearance. The perpendicular mode keeps the main bar horizontal and places the style bar vertically at its right end, adapting its direction to the available space.

File names carry the capture date and time. If a name exists, a suffix is added instead of overwriting. A folder error keeps your session open so you can retry; a write failure after the overlay has closed is reported by a notification.

The schema also has a hidden `perf-log` key (default off) that logs motion and export timings, including separate export stages. See the [export performance checks](tests/MANUAL.md#export-performance-diagnostics) to compare a small selection with a full monitor capture.

## 🛠️ Development

Node with no runtime dependencies. [Biome](https://biomejs.dev/) is the only devDependency (`npm ci`). `npm run glsl` needs `glslangValidator`, from the OS package `glslang-tools`.

```sh
npm test         # Node test suite
npm run lint     # Biome lint and format check
npm run format   # Biome: apply formatting and safe fixes
npm run glsl     # compile the GLSL shaders
npm run coverage # tests with coverage, writes lcov.info
npm run check    # metadata, JS syntax and schema
npm run pack     # build dist/mirx@devidence.dev.v<version-name>.shell-extension.zip
```

For development on Wayland, install the extension and start a nested GNOME Shell 50 session:

```sh
dbus-run-session gnome-shell --devkit --wayland
```

Enable `mirx@devidence.dev` in the nested session and run the checks in [`tests/MANUAL.md`](tests/MANUAL.md). Restart the nested Shell after changing extension code: toggling the extension does not reload JavaScript modules. A nested Shell is not fully isolated from the host; also test display scaling and multiple monitors in a real session. See the [GNOME debugging guide](https://gjs.guide/extensions/development/debugging.html).

### 🚀 Releasing

Run the **Release** workflow from the Actions tab on the default branch. Pick `bump` (`patch`, `minor` or `major`) or set `custom_tag` (e.g. `v1.2.3`, which overrides `bump`), and optionally tick `prerelease`. No version edits are needed. It checks the code, packs the zip and publishes a GitHub Release with that tag. It refuses a tag that already exists. For the first release, choose `minor` (from `v0.0.0`) or `custom_tag: v0.1.0`.

The git tag is the source of truth for the version. The workflow stamps it into `version-name` in `metadata.json` and `version` in `package.json` in the CI workspace only, so the zip carries the right version and nothing is committed. The values in the repo are just the last released or dev value; `npm run check` still requires them to be `X.Y.Z` and equal.

## 🧭 How it was built

mirx was vibe-coded with AI coding assistants. To keep that orderly, it follows a spec-driven workflow with [OpenSpec](https://github.com/Fission-AI/OpenSpec): every change goes through proposal, specs, design and tasks before implementation, and is archived after verification. The living capability specs are in [`openspec/specs/`](openspec/specs/), and finished changes are kept in [`openspec/changes/archive/`](openspec/changes/archive/).

Every push and pull request is validated by CI, using the reusable `ci-gnome-extension.yml` from `devidence-dev/workflows`:

- Biome lint and format (cognitive complexity ≤ 15)
- GLSL shader compilation with `glslangValidator`
- the Node test suite
- coverage uploaded to SonarCloud, with a blocking Quality Gate
- Betterleaks secret scanning over the full history
- the pack build check

The Node tests do not run GNOME Shell, so real GNOME Shell 50 / Wayland sessions are checked by hand with [`tests/MANUAL.md`](tests/MANUAL.md), at 100%, 200% and about 133% scaling. Checks not yet run there are marked pending in that file.

## 📜 License

mirx is free software, licensed under the GNU General Public License, version 2 or (at your option) any later version (GPL-2.0-or-later). See [LICENSE](LICENSE).

Copyright (C) 2026 PX1

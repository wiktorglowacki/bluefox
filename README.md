# BlueFox for MorphOS

BlueFox is a native PowerPC web browser for MorphOS, derived from PowerFox
Classic, Basilisk, and the UXP engine. Version 57.4.3 requires **MorphOS 3.20
or newer** (**3.21** recommended) and **1 GB RAM (768 MB minimum)**, and ships
native builds for both **G4 / AltiVec (G4 & G5)** and **X5000 / e5500**
MorphOS systems. The `platform` submodule contains the engine port.

Website & downloads: [bluefox.morphos.me](https://bluefox.morphos.me)

Clone with `--recurse-submodules` (or run `git submodule update --init --recursive`
in an existing checkout).

## MorphOS Highlights (57.4)

- **GPU-presented WebGL**: direct TinyGL GPU presentation avoids CPU readback
  on supported Radeon cards, running the 500-fish WebGL Aquarium demo
  (`1024×1024`) at `29–32 FPS` on AmigaOne X5000 (verified in the final 57.4
  X5000 run).
- **Smoother multichannel Web Audio**: reduced audio-graph overhead and faster
  node paths with AHI mixing for demanding browser audio apps such as
  BassoonTracker.
- **7 web platform additions**: ES2025 `Set` methods (`union`, `intersection`,
  `difference`, `symmetricDifference`, `isSubsetOf`, `isSupersetOf`,
  `isDisjointFrom`), `Intl.NumberFormat` `style: "unit"` (ICU 78),
  `Element.checkVisibility()`, `<script type="importmap">`,
  `<img loading="lazy">`, `structuredClone()`, and CSS `sv*`/`lv*`/`dv*`
  viewport units.
- **YouTube & YouTube Music optimizations**: built-in YouTube Lite pre-render
  pruning plus YouTube Music CSS, video-cap, and DOM pruning improvements.
- **Curated test bookmarks**: pre-loaded bookmarks covering WebGL, Web Audio,
  video, and MorphOS web-compatibility checks.
- **Engine & native desktop integration**: PowerPC Baseline/Ion JIT, Skia
  rendering with TinyGL GPU acceleration, FFmpeg/AHI audio & video playback,
  native `prefers-color-scheme` dark mode, Workbench launch (`WBStartup` &
  `$VER`), single-instance `BLUEFOX.REMOTE` forwarding, `BLUEFOX.1` ARexx port,
  native `R-Amiga` shortcuts, ASL file picker, MUI modal requesters, Ambient
  drag & drop and AppIcon iconification, clipboard text & image copy/paste,
  `SA_StopBlanker` video wake-lock inhibition, AmigaDOS path fixup in the
  address bar, and native Print Preview / PDF / `PS:` / `PRINTER:` / `IPP`/`IPPS`
  printing.

## Building

BlueFox cross-compiles from Linux x86_64 using `ppc-morphos-gcc` (`-noixemul`)
and the official MorphOS SDK. The CI scripts under `morphos/ci/` automate the
full toolchain setup, build, verification, and packaging flow:

```sh
# 1. Run fast Linux host unit and contract checks (no MorphOS SDK needed)
bash morphos/ci/run-host-tests.sh

# 2. Provision ppc-morphos-gcc, SDK patches, and static FreeType / libffi
export MORPHOS_PREFIX="$HOME/morphos-toolchain"
export MORPHOS_VENDOR="$HOME/morphos-vendor"
bash morphos/ci/setup-toolchain.sh

# 3. Build, verify, and package a CPU lane (g4 or e5500)
bash morphos/ci/build-and-package.sh --lane g4 --version 57.4 --out dist/
bash morphos/ci/build-and-package.sh --lane e5500 --version 57.4 --out dist/
```

## Documentation & Packaging

- [MorphOS status, build and handover notes](MORPHOS.md)
- [Build and test guide](morphos/BUILD-TEST-GUIDE.md)
- [X5000 / e5500 build recipe](morphos/e5500/README.md)
- [Release policy](morphos/releases.md)
- [Launch and update scripts](morphos/scripts)

## Upstream PowerFox Classic

The upstream description and credits below concern the Mac OS X version.

![PowerFox](https://github.com/user-attachments/assets/35623fd8-1887-4976-ae16-cf85ca800a8c)

<img src="https://powerfox.jazzzny.me/assets/img/2026-01-28-powerfox-ppc.jpg" alt="PowerFox screenshot" style="max-width: 400px;">

PowerFox Classic is a secure, modern, and open-source web browser for Mac OS X 10.6 Snow Leopard, 10.5 Leopard, 10.4 Tiger, and 10.3 Panther, based on the open-source UXP browser engine and Basilisk browser codebases.

For more information about upstream PowerFox Classic, visit [powerfox.jazzzny.me](https://powerfox.jazzzny.me).

## Looking for PowerFox?
PowerFox Classic was formerly named PowerFox. The new PowerFox, based on Firefox 153 ESR and compatible with Mac OS X 10.7-macOS 10.14, is available from https://github.com/Jazzzny/powerfox.

PowerFox Classic will continue to receive regular updates.

## Technical details
PowerFox Classic offers broad compatibility with the modern web through the UXP/Goanna platform while retaining support for legacy technologies such as plugins and XUL addons, complemented with numerous changes to improve the browsing experience on 10.3-10.6.

Notable features include (but are not limited to):
- Modern HTML, CSS, and JavaScript compatibility
- IonPower JavaScript JIT for PowerPC and Intel JavaScript JIT
- Skia graphics backend with OpenGL acceleration for 10.4+
- WebRTC for 10.5+
- WebGL for 10.5+ on Intel machines
- Hardware-accelerated H264 video playback on 10.6 and heavily optimized SSE/AltiVec video playback on all machines
- Dozens of AltiVec optimizations across the browser for PowerPC machines
- Various OS release-specific optimizations and improvements targeting 10.3-10.6
- Fine-tuning of compiler optimizations in all builds

## Support
If you would like to help the continued development of PowerFox and PowerFox Classic, please consider supporting the project, which lets me acquire hardware for continual development and research further enhancements. Thank you to everyone who has supported the project so far!

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/E1E7174USC)

## Credits
PowerFox Classic wouldn't be possible without the Basilisk and UXP teams for their incredible work on the underlying browser code, TenFourFox for various parts of legacy Mac OS X support code, and many UXP contributors who have worked on the Mac code, including but not limited to dbsoft and WolfReiser. Thank you!

---

Note: BlueFox for MorphOS is experimental software developed with the help of AI.

# BlueFox for MorphOS

BlueFox is a native PowerPC web browser for MorphOS, derived from PowerFox
Classic, Basilisk, and the UXP engine. Version 57.4 targets both **G4/AltiVec**
and **X5000/e5500** MorphOS systems. The `platform` submodule contains the
engine port.

Website: [bluefox.morphos.me](https://bluefox.morphos.me)

Clone with `--recurse-submodules` (or run `git submodule update --init --recursive`
in an existing checkout).

## MorphOS Highlights (57.4)

- **Web compatibility (57.4)**: ES2025 `Set` methods (`union`, `intersection`,
  `difference`, `symmetricDifference`, `isSubsetOf`, `isSupersetOf`,
  `isDisjointFrom`), `Intl.NumberFormat` `style: "unit"` (ICU 78),
  `Element.checkVisibility()`, `<script type="importmap">`, `<img loading="lazy">`,
  plus `structuredClone()` and CSS `sv*`/`lv*`/`dv*` viewport units.

- **Engine & media**: PowerPC Baseline/Ion JIT, Skia rendering with TinyGL GPU
  acceleration, FFmpeg/AHI audio & video playback, YouTube playback with built-in
  YouTube Lite pre-render pruning, WebGL, and native `prefers-color-scheme` dark mode.
- **Native desktop integration**: Workbench launch (`WBStartup` & `$VER`),
  single-instance `BLUEFOX.REMOTE` forwarding, `BLUEFOX.1` ARexx port, native
  `R-Amiga` shortcuts, ASL file picker, MUI modal requesters, Ambient drag & drop
  and AppIcon iconification, clipboard text & image copy/paste, `SA_StopBlanker`
  video wake-lock inhibition, and AmigaDOS path fixup in the address bar.
- **Printing**: native Print Preview, Page Setup, Save to PDF, `PS:`/`PRINTER:`,
  and direct network `IPP`/`IPPS` printing.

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

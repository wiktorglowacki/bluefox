# PowerFox Classic for MorphOS

This fork contains the MorphOS/PowerPC port. Start with
[MorphOS status, build and handover notes](MORPHOS.md); the `platform` submodule
contains the engine port. The canonical `morphos` line and release
history are documented in [the release policy](morphos/releases.md). This is a testing build: YouTube playback remains
incomplete, and WebGL and WebAssembly are unavailable on MorphOS.

## Upstream PowerFox Classic

The upstream description and credits below concern the Mac OS X version.

![PowerFox](https://github.com/user-attachments/assets/35623fd8-1887-4976-ae16-cf85ca800a8c)

<img src="https://powerfox.jazzzny.me/assets/img/2026-01-28-powerfox-ppc.jpg" alt="PowerFox screenshot" style="max-width: 400px;">

PowerFox Classic is a secure, modern, and open-source web browser for Mac OS X 10.6 Snow Leopard, 10.5 Leopard, 10.4 Tiger, and 10.3 Panther, based on the open-source UXP browser engine and Basilisk browser codebases.

For more information, visit the [PowerFox website](https://powerfox.morphos.me) (being set up; the upstream author's site remains at powerfox.jazzzny.me).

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

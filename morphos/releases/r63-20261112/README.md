# PowerFox R63 — current release (2026-11-12)

First build shipped under the PowerFox brand, with the GPU lane on by default
and the retained-buffer self-copy fix. R61 was the first default-on release;
R63 is the first branded one.

## Packages

| lane | archive | bytes | sha256 | native | BuildID |
|---|---|---|---|---|---|
| X5000 e5500 | `pf-gpu63-branding-e5500.zip` | 74,134,272 | `ba0a838fb22c86a4cb8385f65dbcd8af62e8ae36d606a20529f67f908d841469` | `03529ffd27fbe6c7b57e426a822481864cfea26befcd283c5e2dcbc8ac1d3804` | 20261112080405 |
| G4 | `pf-gpu63-branding-g4.zip` | 73,256,853 | `61ef299305ba813a0d690aff28de34a3e239a4a2f20b85dcd204676b881cae71` | `9a6a8c0953136496da8dacea52248bddfff683c00e5a0a1bdcc51eab4418942b` | 20261112080319 |

Source: app `85a029c`, platform `47045b8c98` (branch `morphos`). The branding
option (`--with-branding=basilisk/branding/powerfox`) lives in the build
configs, not in the repository.

## What changed

- **Branding**: `brandShortName`/`FullName` = PowerFox; titles, About and Help
  say PowerFox; no Nightly. `CodeName` is absent (display name == basename,
  as in official Firefox).
- **Updates**: `app.update.enabled=false`, empty update URLs; the future
  `https://powerfox.morphos.me` templates are kept commented. The package has
  no updater; the old AUS would have offered PowerFox 26.4.1.
- **About**: no "Check for Updates" button or animated panel when updates are
  unavailable.
- **Help**: online Product Help / Keyboard Shortcuts / Feedback hidden (they
  opened support.mozilla.org, "Firefox Help"); local Troubleshooting, Safe
  Mode and About remain.
- **Site**: `app.vendorURL` = `https://powerfox.morphos.me` (not live yet);
  release-notes and new-profile welcome URLs are `about:blank` for now.
- Carries R61: GPU default-on for the TinyGL R300 family, retained-buffer
  self-copy fix (Preferences 3.42 s -> 0.467 s), Settings switch, image cache,
  JIT/stacks/zero-RAM.

## Verified

Mac G4 at `Work:Apps/PowerFox` (BuildID 20261112080319): titles PowerFox, Help
local-only, About without update button, fresh profile without welcome or
session-restore page, `skia-gpu: on` with no env; `UpdatePowerFox` run
end-to-end, 33/33 after. e5500 package artifact-verified; its `.text` is
identical to the R61 e5500 build already tested on the X5000, and the change is
branding/JS data only. X5000 daily remains R61 until the R63 package is
installed there.

## Requirements / install

TinyGL 53.11; GPU on R300/R400/R500 (R300 driver string), software otherwise.
Install to a drawer; update with `UpdatePowerFox <package drawer>`, which
verifies the manifest, replaces payload files and never touches `Profiles/`.

## Known issues

YouTube home feed no cards; GitHub blank (asset fetch); retained layers above
2048 px wide use CPU; OOM requester never fired in-browser; free-block
fragmentation until reboot.

# PowerFox R61 — current release (2026-11-11)

First build where GPU painting is **on by default** when the machine has a
TinyGL R300-family driver, and the first with the retained-buffer self-copy
fix. Software remains the fallback.

## Packages

| lane | archive | bytes | sha256 | native | BuildID |
|---|---|---|---|---|---|
| X5000 e5500 | `pf-gpu61-default-e5500.zip` | 73,319,066 | `d893f7ffc82d96c87c7e0c38dd1adfde8ce760e66bb2cd5b14683bbf937fe7f8` | `f2518756240e333da990e1c34176b36c323dc529171690edace2ff48eb191869` | 20261111123141 |
| G4 | `pf-gpu61-default-g4.zip` | 72,441,695 | `38b1c3b1d92a794042eaa8e0867b9d47ae622ca55c702c112988d1402c58ff14` | `abeeb7c89545e9fc8d3a2b3ed9458a3bec05cb052387b7a33c77e478c78b5a04` | 20261111122655 |

Source: app `3d52e8a6`, platform `47045b8c98` (branch `morphos`, both pushed).

## What changed

- **GPU on by default** on the TinyGL `R300` driver family (R300/R400/R500,
  including the X1950), after the existing admission self-tests; a mismatch
  falls back to software with `off:`. `morphos.gpu.acceleration` defaults true,
  Settings → PowerFox → Graphics has “Use hardware acceleration when
  available”; `MOZ_MORPHOS_SKIA_GPU=0/1` overrides for testing.
- **Fast-scroll / Preferences stall fixed**: when a GPU retained buffer moved,
  the keep-area self-copy could blank the kept pixels, leaving only the new
  strip until a later full invalidation. Skipping that copy and repainting the
  visible layer took the Preferences scroll from **3.42 s to 0.467 s**.
- Carried from R43–R60: Ion backedge fix and PPC JIT work; 2 MiB NSPR stacks
  and the JS helper stack fix; image-cache fix for partial-frame animations;
  Skia Ganesh port; per-rect GPU paint; zero-RAM policy; OOM requester.

## Verified

X5000 e5500: admission `skia-gpu: on`, 9/9 rounded fixture, flick 8/8
coherent, prefs 0.467 s, checkbox and env both ways, 33/33 installed.
Mac G4 daily: same gates, default-on with no env, env 0 software; local QEMU
guest: same.

## Requirements

MorphOS with `tinygl.library` 53.11; GPU on R300/R400/R500-class Radeon
(R300 driver string). Anything else runs software. Disk profiles/temp only.

## Install / update

Copy the 33 payload files into the installation drawer, keep `Profiles/`,
then `Protect … rwed`. Updates replace payload files only; never delete the
profile. Current installs: X5000 `Work:home/PowerFox`; Mac `Work:PowerFox`
(migration to `Work:Apps/PowerFox` staged, blocked by another session’s QEMU).

## Known issues

YouTube home feed still shows no cards; GitHub blank (stalled asset fetch);
retained layers above 2048 px wide fall back to CPU; OOM requester never fired
in-browser; largest free block does not coalesce until reboot.

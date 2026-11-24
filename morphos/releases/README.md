# CPU-specific test packages

## Current release: R63 (2026-11-12)

`r63-20261112/` — first PowerFox-branded build (no Nightly), local-only Help,
updates disabled, About without the dead update button; carries R61's GPU
default-on and the retained-buffer fix (Preferences 3.42 s -> 0.467 s).
X5000 e5500 and G4 packages, hashes, requirements and known issues:
[r63-20261112/README.md](r63-20261112/README.md). Application `85a029c`,
platform `47045b8c98`; xfer archives `pf-gpu63-branding-{e5500,g4}.zip`.

Previous: `r61-20261111/` (GPU default-on + self-copy fix), application
`3d52e8a6`.

The current pair is pinned in [rendering-20261028.json](rendering-20261028.json):

- `pfx-x5000.zip`: e5500/P5040 O3NV, no AltiVec/VSX. Do not run on G4.
- `pfx-qemu.zip`: the current G4-compatible build with runtime AltiVec paths.

Both use the PPC JIT. CPU requirements are independent of JIT/NONE selection.
Extract into new, separate writable drawers; CD there and `Execute RunPowerFox`.
Each uses its own `PROGDIR:Profiles/Testing`. No profile or test fixture is bundled.
The QEMU native is identical to the completed offline Canvas/snapshot/exit smoke;
the X5000 native now also passes physical paint/input/navigation/exit and all
41 post-run checksums. See [hardware receipts](../maintenance/x5000-update-20261028/README.md).
The unchanged ZIP Build-Info is its package-time snapshot; later validation is
recorded separately. All 91 reviewed old test paths were subsequently removed after user reboot
and native-DOS recovery, with the installed files and profile backups preserved.

## Reproduce after building the two current CPU lanes

From the application root, with the MorphOS environment loaded:

```
gmake -C obj-morphos/basilisk/installer -j1 stage-package
gmake -C obj-e5500-o3nv/basilisk/installer -j1 stage-package
python3 morphos/releases/package-cpu-builds.py $MORPHOS_WORK/dev/releases/NEW-UNUSED-NAME
```

The script refuses an existing output directory, requires the committed engine
gitlink, checks each CPU/JIT/TLS configuration and consumes the fresh standard
stage-package output. The pinned old release ZIP supplies only the six static
launcher/notice/license files, not the runtime assets. Both current objdirs, SDK,
strip/nm helpers and that ZIP are prerequisites. It checks ELF32BE/PPC, loader
markers and identical text before/after stripping, then all 42 ZIP file hashes,
modes and CRCs. Internal SHA256SUMS covers the other 41 files. Exact flags and
native/source identities are inside each BUILD-INFO.json.

This is the existing stage-package plus explicit ZIP/scaffold recipe. It is not
a claim of byte equality with a full `mach package` run or a new packaging
performance benchmark. Binaries, archives, profiles and disk images stay out of
source Git. Preserve older artifacts; new source requires a new release directory.

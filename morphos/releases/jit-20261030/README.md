# 30 October JIT test packages

These two archives were built from app `2010fa07fd8a79f5ffb0411448799fa0410c7806`, engine `86d8a5b286a3c50bf46f68b59564ab3b03e76444`, with separate writable profiles. The packaging-evidence commit is later and changes no browser code.

| Archive | CPU | SHA-256 |
| --- | --- | --- |
| `pfx-x5000-jit-20261030.zip` | X5000 P5040/e5500; no AltiVec/VSX | `ac0e2dbce568e7c3d85251da15f9741c7ca2e5e6c9f79b415aa6ef7a16a00291` |
| `pfx-qemu-jit-20261030.zip` | mac99/G4 QEMU; AltiVec-capable runtime dispatch | `cdc88877433b8389e84cc0c78956cd2f0b1d3a2b5eae89bb26b09cee963a3471` |

Extract each into its own writable drawer, CD into it and `Execute RunPowerFox`. Both enable the PPC JIT and use `PROGDIR:Profiles/Testing`; neither archive contains a profile. X5000-specific machine instructions must not be run on G4. TinyGL remains opt-in. The paired-chroma and shader experiments were not integrated into either package.

Both incremental builds and fresh standard `stage-package` steps passed. Packaging checked source gitlink, CPU/JIT/TLS flags, ELF32BE/PPC and MorphOS loader symbols, .text identity across stripping, all 42 file contents and modes, internal SHA256SUMS and ZIP CRCs. Exact browser SHA-256 values are `488a7ab1d007b454e8a56ff0fdc92f40838f4aaa7316c93a17124ce31ef54414` (e5500) and `9b4972e763fd31778e6edb5732748bdc956a8b70064099c23df9811b2b7e20d5` (G4); build metadata is in each archive and `packages.json`.

**These exact new native executables have not been run in the VM or on X5000.** The G4 .text hash matches an earlier VM-tested candidate, but the whole binary differs. This package is not proof of live YouTube, audio, reCAPTCHA, WebGL or performance. Existing profiles and earlier packages were not modified.

Run `python3 morphos/releases/jit-20261030/verify.py` from the app checkout to replay the tracked text evidence. To verify actual archives as well, add `--archives $MORPHOS_WORK`. Binaries/archives are not stored in the repository. Raw package outputs and unstripped build artifacts remain in `dev/releases/2026-10-30-current-jit-2010fa0/` and the two objdirs. Tracked stage logs normalize whitespace-only lines; unmodified originals remain under `dev/notes/package-jit-2026-10-30/`. The reusable package.py is the existing CPU recipe with only app-path resolution and honest per-binary validation text adjusted; rebuild and stage both lanes first and supply a fresh output directory.

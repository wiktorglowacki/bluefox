# H.264 JIT packages, 30 October 2026

Both JIT archives use app `fe18cda35b4f229db11ea6ac384943275951d392` and engine `8dda29ef327b87f152075f300e56959fa099f02c`. They contain the committed H.264 noinline slice-swap helper; the experimental SDL overlay is not integrated.

| Archive | Target | SHA-256 |
| --- | --- | --- |
| `pfx-x5000-jit-h264-20261030.zip` | P5040/e5500, no AltiVec/VSX | `08b687b694bd6542e5ef448d5fda128fa8e5b46e53df15d747686b338f8f06df` |
| `pfx-qemu-jit-h264-20261030.zip` | G4/AltiVec-capable lane | `2fe380a6b505b6d2a068b3db0513788fab8fc66e6704973dad8cbe8c641a72f4` |

Extract each into its own writable drawer and `Execute RunPowerFox`. The launcher sets `PF_JIT 2` and uses drawer-local `PROGDIR:Profiles/Testing`; neither ZIP contains a profile. The e5500 native is not for G4. Both canonical builds passed and fresh standard package stages passed. Packaging checked PPC32 big-endian ELF, MorphOS loader symbols, source gitlink, flags, JIT/TLS configuration, code section after strip, 42 payloads, internal 41-entry manifest, modes and ZIP CRC.

The exact G4 archive subsequently passed isolated no-audio/no-network VM startup, local text rendering and normal exit; see [G4 smoke evidence](../../experiments/release-g4-h264-smoke-20261030/README.md). The exact X5000 native also passed an offline physical startup/exit smoke with a separate profile; see [X5000 smoke evidence](../../experiments/release-x5000-h264-smoke-20261030/README.md). Its separately built same-code candidate completed silent H.264 clips. No executed JIT, live YouTube, audio or speed qualification follows. Build-time metadata in ZIPs is unchanged. The previous installed X5000 drawer was not modified.

Run `python3 verify.py` in this directory to replay the saved receipts. Add `--archives $MORPHOS_WORK` to verify the actual ZIP contents and CRC. Stage logs normalize whitespace-only lines; originals remain under `dev/notes/package-jit-h264-20261030/`.

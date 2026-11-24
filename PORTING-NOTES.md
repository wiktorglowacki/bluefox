# PowerFox Classic → MorphOS — porting notes

For the current status and build procedure, read [MORPHOS.md](MORPHOS.md).
The dated entries below preserve historical findings and their original gates;
their pending statements are not the current work queue.

## 2026-10-24 — JIT, memory, clipboard and codec follow-up

Platform `4091c864c` integrates six local commits: safe font-table memory
reporting, libnix allocation-size reporting, expanded arithmetic tests, native
text/HTML clipboard, FFmpeg initialization cleanup/padding, and bundled AAC/H.264
decoding. The codec import uses FFmpeg 6.1.6 plus four pinned H.264 maintenance
fixes and three shared buffer/parser safety backports; per-file provenance is
checked by `platform/media/ffvpx/tests/check-morphos-codec-import.py`.

Unchanged release665 passed 435 native arithmetic cases across interpreter,
Baseline and Ion, including exceptional-result bailouts, recovery and clean
exit. No arithmetic emitter change was justified. The actual allocation-size
method passed 260 native allocator cases. Host checks cover font ownership,
61 clipboard cases, 36 FFmpeg setup cases and four original-source negatives.
Combined JIT/NoJIT builds and native clipboard/media/full memory-report traversal
pass. Native clipboard has 28 browser checks, independent peer exchange and
post-exit persistence. H.264/AAC, AAC-only, VP9/Opus and bounded MSE reach EOS;
captured MP4 audio matches its reference. These are focused fixtures, not full
YouTube playback. Live results and evidence are maintained in
[the handover](../../HANDOVER.md).

Platform `91adaa303` repairs the next confirmed boundary: the JIT-enabled
browser used little-endian typed-array storage while native Web Audio read
and wrote the same buffers as big-endian floats. BassoonTracker produced one
crack then silence with JIT; genuine NoJIT sustained audio on the same VM.
MorphOS now uses native order consistently for typed arrays, TypedObjects,
Atomics and old structured-clone imports. Explicit DataView byte order,
regexp packed-character loads and other PPC operating systems retain their
existing behavior. The 42-case host matrix and both builds pass; native repair
and exact-site playback checks are pending at this commit.

Test this change with a fresh profile: existing post-v1 structured clones
contain raw bytes and cannot transparently migrate typed-array data between
byte orders. No existing profile is converted or deleted.

Existing verified release ZIPs, the user's 32 GiB disk and canonical ISO remain
unchanged. No JIT arena-cap or GC-policy change is included. Clipboard images,
private flavors and drag-and-drop remain unsupported. Full YouTube playback
past its known protocol rejection remains a separate open issue.

## Historical bring-up notes

Status: **M5 reached — the full tree builds for MorphOS and the `powerfox`
program links (≈15 MB, static xul/NSS/ffvpx/cairo, new widget layer); first
guest runs are in progress.**  Date: 2026-10-17.

> **Workflow update:** port work is tracked as commits on the `morphos`
> branch of both repositories (superproject and the `platform`
> submodule) — the `morphos-bringup*.patch` files are superseded
> historical snapshots. Local gitea hosting is the next step.

Upstream: https://github.com/Jazzzny/powerfox-classic (UXP/Goanna 6-era
engine, maintained big-endian PowerPC codebase via the macOS 10.3-10.6
forks; app = Basilisk, platform submodule pinned at `4c3877e`).

Scale, honestly: a browser engine port is a campaign (platform layer,
NSPR, NSS, widget, gfx, networking). TenFourFox/Timberwolf on other
PowerPC systems took years; MorphOS currently has no Gecko-family
browser (Wayfarer is WebKit). The milestones below are deliberately
small and verifiable.

## Milestones

| # | Milestone | State |
|---|---|---|
| M0 | Cross toolchain (GCC 15.2 + SDK 20260529) | ✅ `dev/toolchain` |
| M1 | Build system configures for MorphOS (`./mach configure`) | ✅ 2026-10-16 |
| M2 | NSPR port (prcpucfg/_morphos.cfg + md glue) | ✅ 2026-10-16 (build successful) |
| M3 | Core engine compiles: xpcom, mfbt, js (GCC 15 strictness walls) | ✅ 2026-10-17 (`./mach build` exits 0) |
| M4 | Platform layer: `widget/morphos` (Intuition widget layer written), gfx output, clipboard/files, NSS threads/rng | 🔄 widget layer compiles; runtime debugging starts |
| M5 | First link + headless startup | |
| M6 | Desktop-usable browser | |

## M1 — what changed (patch series)

`morphos-bringup-m1.patch` (282 lines, apply with
`git -C platform apply ../morphos-bringup-m1.patch`):

1. `python/mozbuild/mozbuild/configure/constants.py` — MorphOS in the
   `OS`/`Kernel` enums + `__MORPHOS__` kernel preprocessor check.
2. `build/moz.configure/init.configure` — `morphos` case in
   `split_triplet`, `XP_MORPHOS` define (`XP_UNIX` comes for free since
   kernel != WINNT).
3. `toolkit/moz.configure` — `cairo-morphos` choice;
   `MOZ_WIDGET_TOOLKIT=morphos`, `MOZ_WIDGET_MORPHOS` define.
4. `old-configure.in` — exempt MorphOS from the default-on pulseaudio
   backend (like WINNT/Darwin); audio will be AHI later.
5. `config/external/nspr/pr/moz.build` — MorphOS branch (bring-up
   placeholder reusing the pthread/unix core).
6. `widget/morphos/moz.build` — new; skeleton dir so toolkit path
   validation passes.

Local config: `.mozconfig` in this directory (target, application,
CC/CXX, `--disable-ctypes` — js-ctypes needs a target libffi; options
later: port libffi for MorphOS, or patch `js/ffi.configure` to build the
bundled libffi with `POWERPC` target dir/name).

Reproduce: `source dev/env.sh && cd dev/ports/powerfox-classic &&
./mach configure` (needs autoconf-2.13 from `dev/toolchain/.pkg` for the
`configure.in` regeneration step; mach runs on the host python3.14).
Iteration logs: `logs/attempt-1..8-configure.log`; the final line of
attempt 8 is `Configure complete!`.

## M2 — NSPR port — DONE

`./mach build config/external/nspr` → **"Your build was successful!"**.
All 55 NSPR translation units compile with ppc-morphos-gcc 15.2; with
`MOZ_FOLD_LIBS=1` (now set for MorphOS alongside WINNT/Darwin in
old-configure.in) the directory builds as a folded component
(`libnspr4.a.desc`) — the MorphOS-sane single-binary model.

What the port added/changed (cumulative patch `morphos-bringup.patch`,
796 lines, supersedes `morphos-bringup-m1.patch`):

- `nsprpub/pr/include/md/_morphos.cfg` (new) — big-endian PPC
  sizes/aligns, `PR_AF_INET6`, `HAVE_LONG_LONG`.
- `nsprpub/pr/include/md/_morphos.h` (new) — `_PR_SI_*`, `USE_DLFCN`
  (dlopen works in libnix), `_PR_HAVE_SOCKADDR_LEN` (`sin_len`),
  `_PR_HAVE_LARGE_OFF_T` (off_t is 64-bit in libnix), clock monotonic,
  `_PR_STAT_HAS_ST_MTIMENSEC` (libnix stat layout), `_MD_SELECT select`,
  pthreads-only.
- `nsprpub/pr/src/md/unix/morphos.c` (new) — per-OS glue (linux.c shape).
- `config/external/nspr/prcpucfg.h` + `pr/include/md/prosdep.h` —
  MorphOS cases.
- `config/external/nspr/pr/moz.build` — MorphOS branch: `HAVE_BSD_FLOCK`
  (correction, link-probe proven: libnix has *neither* flock nor fcntl
  record locks — the compat layer supplies an in-process flock; the real
  dos.library record-locking path is a follow-up, see `amiga-os31.md`),
  morphos.c source, `_morphos.cfg`
  export.
- `_pth.h` (4 pthreads lists: 0-invalidatable pthread_t, no sigtimedwait,
  sched priorities, sched_yield), `ptio.c` (`pt_SockLen`=LONG,
  `_PR_FCNTL_FLAGS`, `_PRSelectFdSetArg_t`, socketpair stub),
  `ptthread.c` (skip sigwait suspend path).
- `unix.c` (`_PRSockLen_t`=LONG, `st_*timensec` times, mmap cast),
  `prosdep.c` (page size 4096 — no getpagesize/sysconf in libnix),
  `uxrng.c` (clock_gettime entropy), `prsystem.c` (CPU count 1, TODO via
  exec.library).
- `old-configure.in` — `MOZ_FOLD_LIBS=1` for MorphOS (+ the M1 pulseaudio
  exemption).

Known MorphOS gaps (deferred; will surface at the full-tree link):
fork/execve (no subprocess support — stub in uxproces.c when we get
there), getrlimit/sigaction, IPv6 (no getaddrinfo/inet_pton yet), TCP
socket pairs.

## M3 progress — full-tree compile (2026-10-16, evening session)

Walls are chased with a ~1.5-minute loop (`mach configure && mach build`,
logs `logs/attempt-*.log`).  The compile frontier moved from ~10 s to
~75 s of building; every wall so far was a libnix gap or an SDK macro.
Cumulative patch: `morphos-bringup.patch`.

### Systemic wins
- **SDK macro pollution neutralized**: `_NO_PPCINLINE` (whole ppcinline
  suite off; clib prototypes remain), `MORPHOS_PORT_NO_LEGACY_MACROS`
  (exec/types.h's `GLOBAL`/`IMPORT`/`STATIC`/`REGISTER` aliases; SDK
  patched via `dev/toolchain/patches/`), and the `<sys/select.h>`
  wrapper made function-like + opt-out (`MORPHOS_PORT_NO_SELECT_MACRO`)
  with a **real `select()`** in the compat layer.
- **libnix gap layer**: `platform/mfbt/MorphOSCompat.{c,h}`, force-
  included via `mozilla-config.h`: sysconf/getpagesize, anon mmap/
  munmap, pread/pwrite, readv/writev, flock (in-process), ioctl
  (FIONBIO/FIONREAD), getrlimit/setrlimit, poll (weak, over WaitSelect),
  real select; honest stubs: fork/exec/waitpid/kill/socketpair;
  no-ops: mprotect/madvise/msync/fsync; AF_INET6 fallback.
  Caveats: `MORPHOS-COMPAT-INTEGRATION.md`; full gap inventory:
  `MORPHOS-LIBNIX-GAP-SWEEP.md`.
- **DSO model decided**: `-shared` on this toolchain produces ET_REL
  (not a usable shared object) → MorphOS builds are static/folded.
  sqlite is a static `Library` on MorphOS; `-nostartfiles` added to
  DSO_LDOPTS.  Remaining 10 DSO targets + fixes: `DSO-AUDIT.md`
  (NSS gyp DSOs incl. `generate_mapfile.py` OS_ARCH, `prlink.o` -ldl,
  hunspell/lgpllibs/browsercomps static/fold, dlopen smoke test).
- **NSS**: built through **gyp**, not coreconf; our defines reach it.
  Predicted next walls (freebl `/dev/urandom` RNG → `SEED_ONLY_DEV_
  URANDOM`, version scripts) and the change list: `NSS-NOTES.md`.

### Wall fixes this round (all in the cumulative patch)
ipc/chromium `build_config.h` OS_MORPHOS(+OS_POSIX); mfbt Poison
mmap/pagesize; a11y Logging.h `Enable`/`Disable` undef; NSS `ssl3con`
`shutdown` method parens; NSS `unix_err.c` poll constants; sqlite
`GLOBAL` macros + `_BSD_SOURCE`→getpagesize (compat-provided) +
statvfs/fsblkcnt_t/dirfd guarded out of OSFileConstants; plugin
window `#if` stubs (PluginInstanceChild/Parent); nsEmbeddingModule
`NS_PRINTING` off; posix_fadvise/fallocate checks forced off; libevent
MorphOS branch + hand-maintained `event-config.h` (poll/select backends,
no epoll/kqueue/sendfile/sysctl; `_EVENT_socklen_t long`, `_EVENT_HAVE_FD_MASK`
since libnix defines `fd_mask`); ICU `icudata_gas.S` `.incbin` needs
`-Wa,-I<srcdir>` (the gcc driver keeps `-I` for the preprocessor only);
`-ldl` added to `OS_LIBS` for NSPR's `prlink.o`; DSO static conversions
(hunspell → xul-fold, lgpllibs → `Library`, browsercomps → xul-fold,
FFVPX path anchor, `generate_mapfile.py` accepts MorphOS); folded
browsercomps TUs made internal-API clean (`nsStringAPI.h` guards in
`nsFeedSniffer.h`/`DirectoryProvider.cpp`, `FindSubstring()` helper in
`nsFeedSniffer.cpp` because abstract `nsACString` has no `Find`).

### Wall fixes, continued rounds
gfx: ANGLE platform→POSIX, EGL native types, Skia `SK_BUILD_FOR_UNIX`
without `locale_t`, pixman VMX probe→FALSE; libstagefright casts;
webrtc build_config; `<alloca.h>` include; asprintf/vasprintf
declarations; profiler include in `nsXREDirProvider.cpp`;
statvfs/mount includes + `STATFS` guards in `nsLocalFileUnix.h`; the
old-configure stat-family probes (`stat64`, `lstat64`, `statvfs64`,
`truncate64`, `lchown`, `setpriority`, ...) poisoned so the tree stops
believing the ixemul-flavoured SDK headers; editline `Signal` rename;
minimal `widget/morphos/nsLookAndFeel.{h,cpp}` + DIRS/LOCAL_INCLUDES
wiring.

xpcom/string: `AppendInt(long/unsigned long)` overloads for MorphOS —
libnix's `getpid()` is `((ULONG) FindTask(NULL))` and `stat` results are
`LONG`, neither of which is `int32_t`/`uint32_t` here.

netwerk/media: XSI `strerror_r()` (ffvpx's `error.c`, sqlite3) and real
`inet_ntop()`/`inet_pton()` with the BSD `struct in6_addr` layout added
to the compat layer; libevent's MorphOS `event-config.h` now sets
`_EVENT_HAVE_STRUCT_IN6_ADDR` so its fake-IPv6 header reuses that struct
instead of redefining it.

gfx backend: new `gfxPlatformMorphOS.{h,cpp}` — software
`gfxImageSurface` offscreens and an empty `gfxMorphOSFontList` so that
`gfxPlatformFontList::Init()` does not abort startup (text waits for the
font milestone); wired into `gfxPlatform.cpp` and `gfx/thebes/moz.build`.

link prep: `__stack = 4 MiB` in the `powerfox` entry TU
(`basilisk/app/nsBrowserApp.cpp`).

packaging: `basilisk/installer/package-manifest.in` now reflects the
everything-static model — hunspell, sqlite, lgpllibs, the ffvpx pair,
`libxul.so`, browsercomps and the NSS module DSOs are guarded out for
MorphOS, and the updater's entries (binary, ini, icon) are skipped
because the target is not built yet.

### Fonts (M4 workstream) — plan in `NOTES-FONTS.md`
The SDK ships no FreeType at all, so the port builds its own:
**FreeType 2.13.3 cross-built statically** into
`dev/vendor/freetype/` (headers + `lib/libfreetype.a`), reproducible via
`dev/scripts/build-freetype.sh` (pinned URL/sha; static-only, no
zlib/bzip2/png/harfbuzz; pthread stripped because FT's debug logger is
off).  A `freetype2.pc` shim lives in `dev/vendor/pkgconfig/`.  Smoke
test: `dev/projects/fttest/{fttest,ftreport}.c` (load Arimo, render 'A');
**guest-verified** (RAM-dump marker `FTREPORT:`, dump at
`dev/re-ft/ft-ram.bin`): `MOSSYS:Fonts/_ttf/Arimo-Regular.ttf` opens via
the assign, family `Arimo`/`Regular`, 2584 glyphs, `FT_Load_Char('A',
FT_LOAD_RENDER)` → 22×22 bitmap, pitch 22, no error.
The plan then is the in-tree cairo FT backend
(`MOZ_ENABLE_CAIRO_FT`, no fontconfig needed), the existing
`gfxFT2FontBase`/`gfxFT2Utils`, and a `gfxMorphOSFontList` that scans
`MOSSYS:Fonts/_ttf` + `SYS:Fonts/_ttf` (OWB's directories).  The generic
families are already mapped in `modules/libpref/init/all.js` under
`XP_MORPHOS` (DejaVu, with Arimo/Liberation fallbacks).  The
system-cairo.library variant is discouraged for fonts: it would pass our
`FT_Face` into a library built against another FreeType (the tree warns
about exactly this in `gfx/2d/ScaledFontFontconfig.cpp`).

### System-library stub path (adjunct to M3/M4)
`dev/scripts/fd2stub.py` emits LVO trampolines
(`lis/lwz BASE@ha/@l`, `lwz -OFF(r12)`, `mtctr/bctr`, with
`OFF = (bias-2) + 6*i` over the fd's `##public` order — pattern verified
against the 2010 kit's own stub objects) and assembles them with our
toolchain, so no `--allow-mixed-sdkid` is needed.  Generated into
`dev/vendor/morphos-libs/`: `libcairo.a` (246 entries),
`libpixman.a` (183), `libtinygl.a` (747).

Guest-verified: the kit's cairo demo linked against *our* regenerated
`libcairo.a` opens its window and renders through system cairo.library
v8.3 (screenshots `dev/shots/cairotest-ours-*.png`).  The
`cairo_tee_surface_*` gap (LVOs newer than the 2010 fd) now has its
patch: `gfx/2d/DrawTargetCairo.cpp` avoids tee surfaces in the
blur-shadow paths under `XP_MORPHOS && !MOZ_TREE_CAIRO`, i.e. it is
dormant while the in-tree cairo is used and active after
`--enable-system-cairo` (shadows drawn unblurred).  The full symbol
coverage audit found **no other gaps**: every other missing symbol sits
in backends that are not compiled for MorphOS (X11, Quartz, Win32,
DWrite, print targets, harfbuzz-cairo), and the two Mozilla-extension
calls (`cairo_surface_set_subpixel_antialiasing`,
`cairo_scaled_font_get_hint_metrics`) disappear with `MOZ_TREE_CAIRO`
unset.

What the 2010 fd already proves about the live library: PNG functions
(read/write, from/to stream), user fonts, glyph paths, and the
`cairo_ft_*` font-face entry points are all present — so a FreeType
font backend through the system library is possible.  What it does not
contain (post-1.8.8 additions) is needed only where Mozilla code calls
post-1.8.8 API directly; the audit of those sites is the coverage
report, and the only confirmed one so far is the tee surface in
`gfx/2d/DrawTargetCairo.cpp` (blur shadows, `GetType()`'s tee
inspection): all three sites are in the blur-shadow path, so the
`XP_MORPHOS` fallback is "draw the shadow unblurred".

Until `--enable-system-cairo` is switched on (`.pc` shims prepared in
`dev/vendor/pkgconfig/`, see its README), the build keeps using the
in-tree cairo copy, which compiles for MorphOS today.

### Frontier
Build is green (attempt-125, `build=0`): every compile wall and the whole
link chain are closed.  The frontier is now the **runtime**: the first
guest runs of `powerfox` (window, paint path, fonts) followed by the font
integration (`NOTES-FONT-INTEGRATION.md`) and the system-cairo switch.

## M6 — first runtime debugging (2026-10-17, night)

Test infrastructure (all in `dev/`): a host-built **XFER disk** (APM image +
one ext2 partition at byte 32768, `dev/scripts/mk-xfer-disk.sh`) that the
guest mounts as a second hard disk -- runs read at disk speed instead of the
emulated CD, and files can be staged host-side with `debugfs`.  **Caveat
found the hard way: the Ambient "Execute Command" requester mangles
arguments; guest commands must be argument-less, with arguments passed from
a script on the disk (`Execute XFER:payload/<script>`).**

Runtime facts established in the guest, with the port's `MOSTRACE:`
trace-to-RAM (`mfbt/MorphOSCompat.c`):

- `realpath()` on a CD-resident program returned NULL (`NameFromLock()` is
  documented for directory locks): fixed with a fallback to the caller's
  path -- this was the app's silent startup death.
- The program was using `GeckoProgram()`'s default 'standalone' linkage, i.e.
  the loader glue that dlopens libxul: impossible here.  MorphOS now takes
  the Windows-style 'dependent' path (direct `XRE_main`, `xpcomglue_s`), and
  `nsBrowserApp.cpp` got back the `#ifdef XPCOM_GLUE` structure this UXP copy
  was missing.
- **`libnix`'s crt0 walks only the SDK's `.ctdt` table, not the standard
  `.ctors`**, so C++ static initialisers need a shim: `morphoscompat`
  registers a `.ctdt` entry that walks `.ctors`.  Both halves of that shim
  were broken until the M6 addendum below and traced `ctors-done(0)`: the
  entry must return 0, and the global `__CTOR_LIST__`/`__CTOR_END__`
  symbols cannot be used as array bounds.
- The **Ambient requester argument bug** had been hiding the app entirely:
  every earlier "silent" browser run had never launched it.
- Loader probing is **not conclusive yet**: the earlier "pads" ladder was
  confounded by the compat bug below (every compat-linked program aborted
  mid-init -- its `.ctdt` entry returned garbage -- and then hung in the
  destructor phase), so only the *first* program of every script ever ran
  and the browser was in fact never launched once.  Established so far:
  pathtest2 (146 KB) runs; `rodpad1` (1 MB `.rodata` pad) ran and traced
  in the one run where it was first; the engine-sized binaries (132 MB
  stripped, 1.35M relocations) have produced no trace at all.  The control
  `voidapp2` (same blob link, trivial `main`) is under test; see
  `dev/QUESTIONS.md` Q11.

### M6 addendum -- libnix startup anatomy (crt0i.o disassembly)

`crt0i.o` (program startup): `__start` -> `callmain` -> `innercallmain`
which (1) saves `r1` in `__SaveSP`, (2) `sort_ctdt` + a forward walk of
`.ctdt` **calling every entry whose priority word (offset +4) is >= 0 and
treating a nonzero r3 return as a fatal error** (`li r3,20` -> straight to
the exit path), (3) `call_init` -> `__init` (empty in `ecrti.o`), (4)
`main`.  `exit()` in crt0i is not a real exit: it restores `r1` from
`__SaveSP` and returns into the `main` call site's continuation.
Post-main, `callmain` runs `__tls_call_destructors`, `__fini`, then walks
`.ctdt` again, calling entries with priority < 0 (the `__DSTP_*`
destructors) -- this is also where `atexit` handlers and TLS teardown run.
Getting the priority/return conventions wrong (a `void` init entry, or an
unusual priority word) therefore poisons process shutdown: the destructors
run against state the skipped initialisers never set, and the process
hangs (guest-verified: the shell never saw the process end).

`.ctors` layout on this toolchain: `[-1][ctors...][0]`; `crtbegin.o`
contributes the leading `-1` (the linker script forces it first),
`crtend.o` the trailing `0`.  `ecrti.o`/`ecrtn.o` define *global*
`__CTOR_LIST__`/`__CTOR_END__` symbols that do not delimit the array
(observed values: both at `.ctors+4`), while the correct bounds live in
crtbegin/crtend as *local* symbols.  `ecrti.o`'s `__CTOR_LIST__` is a
zero-size `.ctors` contribution placed before every real one, so it does
point at the first constructor slot: the working walk is forward from the
global `__CTOR_LIST__` until the `0`/`-1` terminator.  (`__do_global_ctors_aux`
in `crtend.o` implements the mirror-image backward walk but is dead code:
nothing calls it.)

Relocation profile of the images (the loader relocates ET_REL executables
at load time; there is no fixed-address link mode): hello-libnix 570 relocs,
pathtest2 1 574, `reloc-probe2` (33 MB) 301 578, final `powerfox` (132 MB
stripped) **1 351 945** (466 k `ADDR16_HA` + 501 k `ADDR16_LO` + 384 k
`ADDR32`).  The engine image is 86 MB `.text` + 8.5 MB `.rodata` + 0.35 MB
`.data` + 19 MB `.bss`.

### M6 addendum 2 -- the engine-size wall: what is ruled out

Once the startup bugs above were fixed, purpose-built probes could finally
run to completion (all guest-verified, each with the fixed compat layer and
a `MOSTRACE:` trace):

| probe | profile | result |
|---|---|---|
| `pathtest2` | 146 KB, 1 574 relocs | runs |
| `pathtest-pad120b` | 126 MB (120 MB `.data`), 1.5 k relocs | runs |
| `bigbss20` | 20 MB `.bss` | runs |
| `bigtext82` | 82 MB `.text` (zero pad), 2.4 k relocs | runs |
| `bigmix` | 82 MB `.text` + 19 MB `.bss` | runs |
| `bigrod` | 8 MB `.rodata` | runs |
| `rel15` | 1.5 M relocs (one 18 MB `.rela.data`, all against one symbol) | runs |
| `rel15text82` | 82 MB `.text` + 1.5 M relocs (110 MB file) | runs |
| `bigadd` | 100 k `ADDR32` relocs against `.text` with 80 MB addends | runs |
| `halo` | 600 k `ADDR16_HA/LO` text-self relocs | runs |
| `reloc-probe2` | 300 k `ADDR32` text-self relocs in a 33 MB `.text` | runs |
| `sym400` | 400 k symbols, 2.4 k relocs | runs |
| `pf_lean` / `pf2` | the real engine, stripped to 21 symbols, 1.35 M relocs, 107 MB | **does not start** |
| `voidapp2` | same engine blob + trivial `main`, full symtab | **does not start** |

So *no single dimension* is the loader's wall: file size, section sizes
(`.text`/`.data`/`.rodata`/`.bss`), total relocations, text-self
relocations, large addends, and symbol count have all been pushed to at
least the engine's scale (or beyond) and still load.  The engine binaries
are read into RAM (their strings appear) but never reach their first
instruction (no `.ctdt` trace), and the shell continues afterwards.

The probes also established the *test technique*: per-probe
`MORPHOS_TRACE_TAG` tags, `mark3` file markers, a `beat` heartbeat program,
`Run` to launch several probes concurrently, and - important - a
`sleep()` at the end of a probe so its `.bss` trace buffer is still
resident at dump time (an exited process's memory can be reused).

**Architecture change: no more ET_REL blob.**  The MorphOS linker rejects
undefined symbols in a `-shared` link and resolves every intra-output
reference into a section+addend relocation.  The "libxul.so" blob was
therefore self-contained: the SDK runtime folded into it (libnix's libauto
stubs, libc) used private copies of the crt0 variables, and nothing ever
initialised them.  `libxul` is now built as a plain static library
(`Library('xul')`, `libxul_s.a` + its expandlibs descriptor; the descriptor
is what programs actually link, so the engine's objects go straight into
the executable).  There is exactly one copy of every runtime symbol and
crt0 initialises it.  Guest-verified in the static build: the trace reads
`early tracer=..|ctors tracer=..|ctor|ctors-done(126)|ctor|main` - all 126
engine constructors run and `main` is reached.

Two follow-ups this forced:

- **`-Wl,--build-id=none`** for the program: the platform LDFLAGS add
  `--build-id`, and the resulting *allocatable* `.note.gnu.build-id`
  section preceding `.text` confused the loader's entry heuristic (it
  jumped to the note and died with a Program exception at its offset 4).
  Normal programs have no note at all.
- **No `--allow-multiple-definition`**: the flag dated from the blob and
  made the weak compat stubs win over mozglue's strong definitions (compat
  expands first), so the engine entered the looping OOM stub at the first
  allocation.

### M6 addendum 3 -- startup bring-up chain (all guest-verified, in order)

With the static architecture the engine got further in one long debugging
chain; every step below was a real abort/exit found from the trace and the
RamDebug exception dumps, and each fix is committed:

1. **`ctors-done(126)`** -- the engine's 126 static initialisers now run (the
   `.ctors` walk finally sees the real array), `main` is reached.
2. **`InitXPCOMGlue`**: `BinaryPath::Get` works (`binpath rv=0`), `NS_LogInit`
   completes, but `NS_NewNativeLocalFile` failed with
   `NS_ERROR_FILE_NOT_FOUND`-class errors because `nsLocalFileUnix`
   `InitWithNativePath` rejects anything not starting with `/`.  MorphOS
   native paths are `volume:...`; the check is now empty-path-only on
   `XP_MORPHOS`.
3. **`XRE_mainStartup` -> `NS_InitXPCOM2` -> `JS_Init` -> `u_init`**:
   - ICU's `u_setDataDirectory` block in `XPCOMInit.cpp` only compiles with
     the `MOZ_ICU_DATA_ARCHIVE` **C define**, which configure never sets (it
     is an AC_SUBST).  It is now enabled for MorphOS and the directory comes
     from `gAppData->xreDirectory` (the app dir), because `NS_GRE_DIR` is not
     populated this early (`icu-datadir=[XFER:stage31]`).
   - ICU 78's *file* lookup for the common data package is entered with an
     empty path (`findBasename("")` -> `U_FILE_ACCESS_ERROR`, err=4)
     regardless of the data directory.  The engine now reads
     `icudt<ver>.dat` itself and calls `udata_setCommonData()`
     (`icu data ... size=11159328 err=0`).
   - ICU also needs **file-backed mmap** for other data; the compat layer
     now emulates it by reading the range into the allocation.
4. **First secondary thread**: `PR_SetCurrentThreadName` looks up
   `pthread_setname_np` with `dlsym`, and **libnix's dlsym routes through the
   68k ABox and crashes from PPC code** (exception in the Emulation hunk).
   Compat now provides `dlopen`/`dlsym`/`dlclose`/`dlerror` stubs returning
   the POSIX "no dynamic loading" answers; NSPR falls back cleanly.
5. **JS native stack base**: `GetNativeStackBaseImpl()` returned nullptr on
   MorphOS, so `nativeStackBase` was 0 and `JS_SetNativeStackQuota()` wrapped
   the limit to ~0xFFE00000 -- every `JS_CHECK_RECURSION` failed at once and
   `JS::InitSelfHostedCode()` died with "too much recursion"
   (`nsXPConnect::InitStatics` MOZ_CRASH at nsXPConnect.cpp:128).  It now
   returns the current frame; MorphOS takes SpiderMonkey's getrlimit quota
   branch, and the app asks for a 16 MB stack (`__stack`).
6. **File URLs and the chrome manifests** (found 2026-10-17, first hidden
   window): `net_GetURLSpecFromActualFile()` prefixes `file://` to the native
   path.  MorphOS paths are DOS-style without a leading `/`, so the result was
   `file://XFER:stage31/omni.ja` -- the volume parsed as host and the directory
   as port.  Every file URL built this way is unusable; the visible failure was
   the `jar:` URL of the chrome manifest inside `omni.ja`, so the GRE
   `resource gre-resources toolkit/res/` line was silently dropped (the chrome
   registry logs a warning only) and the first built-in stylesheet
   (`resource://gre-resources/counterstyles.css`) aborted the hidden window
   with a file error.  The URL generator now inserts the missing slash on
   `XP_MORPHOS` and `nsLocalFile::InitWithNativePath()` strips it again, so
   file URLs round-trip.  The omni.ja archives themselves always opened fine
   (`Omnijar::InitOne` rv=0 for both GRE and APP).

7. **js-ctypes / libffi** (2026-10-17): with ctypes disabled, OS.File cannot
   even import (`osfile_shared_allthreads.jsm` does
   `Cu.import("resource://gre/modules/ctypes.jsm")` on the main thread) and the
   add-on manager logs a startup failure, which also spams the Ambient output
   window.  libffi is needed for the target.  The bundled libffi 3.1 is built
   with the `powerpc-unknown-amigaos` host case (SysV PPC, same ABI as ELF),
   `--disable-shared --enable-static`, `-std=gnu89` (its sources rely on
   implicit function declarations, fatal under GCC 15's C23 default) and
   `-noixemul`; it installs to `dev/vendor/libffi` and is described by
   `dev/vendor/pkgconfig/libffi.pc` (Version 3.1 satisfies the `libffi > 3.0.9`
   probe).  `--enable-ctypes` then gives `BUILD_CTYPES=1`, compiles
   `js/src/ctypes` and packages `ctypes.jsm`.

8. **Current startup state** (2026-10-17 11:50): the engine now runs the whole
   XRE sequence -- `XRE_mainInit`, profile selection, `NS_InitXPCOM2` (ICU,
   self-hosted JS, startup cache, xpcom-startup category, hang monitors),
   `XRE_mainRun`, `SetWindowCreator`, `DoStartup` (prefs + add-on manager, no
   OS.File errors once ctypes/libffi are in), `CreateHiddenWindow` (a real
   Intuition window with a back buffer), `final-ui-startup`, and
   `cmdLine->Run()`/`appStartup->Run()` with the event loop pumping
   (`appshell-wake`).  Nothing paints yet: gfx is never initialised
   (`gfxPlatform::Init` has no call yet), which means no XUL document has been
   laid out -- the browser window (`browser.xul`) is not being opened.  The
   next question is therefore the `command-line-handler` category: the
   `browser/omni.ja` manifest registers `@mozilla.org/browser/clh;1`, and the
   handler trace in `nsCommandLine::EnumerateHandlers`/`EnumRun` shows whether
   the entry exists, whether the JS component can be created and what it does.

9. **gfx initialisation crash** (2026-10-17 12:30): the first layout (a paint
   scheduled from a 1x1 window) reaches `gfxPlatform::GetPlatform()` ->
   `gfxPlatform::Init()` and then traps (PPC program exception) right after
   `gfxVars::SetRequiresAcceleratedGLContextForCompositorOGL()`.
   `InitAcceleration()` was calling
   `gfxInfo->GetFeatureStatus(FEATURE_HARDWARE_VIDEO_DECODING, ...)` with
   `gfxInfo == nullptr`: the port has no `nsIGfxInfo` component, and
   `media.hardware-video-decoding.enabled` defaults to true.  The call is now
   guarded and the pref defaults to false under `XP_MORPHOS`.
   Two other fixes on the way there: the Chromium message pump used
   `fcntl(F_GETFL/F_SETFL)`, which libnix does not implement (EBADF) and which
   made `MessagePumpLibevent::Init()` fail with NOTREACHED -- it now uses
   `ioctl(FIONBIO)`; and `dlopen`/`dlsym` answer for "libc" from a static
   symbol table so that js-ctypes/OS.File can bind libc (the osfile import no
   longer fails and the add-on manager starts quietly).

10. **First complete gfx initialisation** (2026-10-17 12:45): with the GfxInfo
    guard, `gfxPlatform::Init()` runs to the end -- acceleration prefs, gfxPrefs,
    gfxVars, `InitLayersIPC`, screen info, tile size, the platform font list
    (`fonts: families=45` from `MOSSYS:Fonts/_ttf` + `SYS:Fonts/_ttf` through
    FreeType) and the reference surfaces -- and the app shell starts painting
    (`appshell-paint`).  The browser window is created as a 904x726 Intuition
    window (the XUL document requests 1x1 because a fresh profile has no
    persisted size, so the widget promotes a 1x1 toplevel/dialog to 900x700).
    Because the Ambient console window covers the screen in the harness
    screenshots, the first painted frames are also written to
    `RAM:pf-window.ppm` and recovered from the guest RAM dump.

11. **First window on screen** (2026-10-17 13:20): a native MorphOS window
    appears (904x726, Ambient skin) and it is titled by the XUL document, so
    chrome XUL reaches the widget layer.  The document is
    `chrome://mozapps/content/profile/profileMissing.xul`: an empty
    `-profile RAM:pf` directory is not accepted as a profile, so XRE shows its
    "Profile Missing" dialog instead of `browser.xul`.  Its content area is
    still blank, and the console shows the add-on manager failing in a loop
    (`nsIFile.remove` returns NS_ERROR_FAILURE from
    `XPIProvider.jsm`/`DirInstallLocation.installAddon`), which is the next
    wall: `nsIFile.remove` needs the compat `unlink`/`rmdir` path and the
    profile needs `times.json`/`prefs.js` handling.
    The harness helper now creates `RAM:pf` in a script and starts the browser
    detached, so the window and the console are both visible in screenshots.

12. **Analysis notes** (dev/notes/, written 2026-10-17 by the review agents):
    - `PROFILE-MISSING-ANALYSIS.md` -- the "Profile Missing" window is a modal
      `nsIPromptService::Alert` (nsPrompter -> commonDialog.xul), not a chrome
      document; XRE_GetFileFromPath() is realpath(), which this port only
      resolves for existing paths, so `-profile <new-dir>` needed a fallback
      (now in nsAppRunner.cpp) and `MakeDir RAM:pf` in the launcher.
    - `MATERIALS-PROFILES-PATHS.md` -- MorphOS has no `$HOME`: libnix
      `getenv()` is a dos.library GetVar probe, so an explicit `-profile` is
      mandatory; `DeleteFile()` does delete empty directories; `MODE_NEWFILE`
      truncates on open (prefs.js is not crash-safe) and `Rename` does not
      replace across volumes.
    - `NMFILE-REMOVE-ANALYSIS.md` (if present) -- `nsIFile.remove()` on a
      directory returned 0x80004005 because the compat `rmdir()` was ENOSYS;
      now DeleteFile-based with IoErr->errno mapping.

13. **Wake storm fixed** (2026-10-17 14:05): the app shell looped forever
    without blocking.  `GetMsg()` does not clear a port's signal bit -- only
    `Wait()`/`SetSignal()` do -- so a bit left set by an earlier non-blocking
    drain made the next `Wait()` return immediately with empty ports, and
    `nsBaseAppShell` answered "nothing handled while waiting" with
    `DispatchDummyEvent()`, whose dispatch scheduled the next wake: ~640
    iterations/s, never idle.  `ProcessNextNativeEvent` now clears the bits
    (`SetSignal(0, mSignalMask)`), loops until something was handled when it
    may wait, runs `PaintDirtyWindows()` only when a paint was requested, and
    reports once-a-second `appshell-rate wake/paint/idcmp` counters.  Idle is
    now actually idle.

14. **Where prefs really come from** (important for every pref change): the GRE
    defaults are `goanna.js` **inside `omni.ja`** (not compiled into the
    binary).  `mach build` regenerates `dist/bin/goanna.js`, but the guest only
    sees it after `mach package` + refreshing the staged layout; a stale
    payload silently ignores new prefs (this is why the first
    `extensions.defaultProviders.enabled=false` run still installed uBlock).
    The per-platform font blocks are emitted after the `XP_MORPHOS` block, so
    the MorphOS font names had to move to the end of `all.js` (otherwise the
    effective families are `serif`/`sans-serif`).

15. **The document view now attaches to the window** (2026-10-17 15:00):
    `nsDocumentViewer::ShouldAttachToTopLevel()` only knew XP_WIN/GTK, so the
    root view was created on a *virtual* `eWindowType_child` widget and the
    top-level window had no `nsView` at all -- `nsViewManager::PaintWindow`
    found nothing and layout invalidations went to a widget without a surface.
    With `XP_MORPHOS` added to that list the trace shows
    `docviewer-makewindow shouldAttach=1 ... widget=<top-level>` and the
    browser window invalidating and painting 900x700.
    Two related corrections: `nsWindow::Create` opens toplevel windows natively
    visible, so `mIsShown` starts true (otherwise
    `nsViewManager::FlushDirtyRegionToWidget` drops every invalidation), and
    `Show(true)` now invalidates even when the state is unchanged (our
    `nsXULWindow::SetVisibility` early-show path relies on it while the chrome
    load is still pending).

16. **Chrome initialisation is no longer tied to network STOP** (2026-10-17
    15:46): `nsWebShellWindow` now listens for document state as well, and the
    once-only deferred chrome work (`mChromeLoaded`, `OnChromeLoaded`,
    `LoadContentAreas`, `SetVisibility`) runs on
    `STATE_TRANSFERRING|STATE_IS_DOCUMENT`, i.e. as soon as the real document
    viewer is installed.  Trace proof (test page, isolated with
    `-profile .../profile` whose `user.js` sets `toolkit.defaultChromeURI`):
    `webshell-state flags=30004 -> xulwindow-chrome-loaded ->
    xulwindow-visibility 1 chromeLoaded=1 -> invalidate 900x700 ->
    paint: 900x700`, and the second window paints *after* gfx init.
    The earlier early-show attempt in `nsXULWindow::SetVisibility` was
    reverted: at that point the docshell still has the about:blank viewer.

17. **Current blocker** (15:05): the browser window paints once, before layout,
    and never again.  `browser.xul` never reaches `STATE_STOP|STATE_IS_NETWORK`
    (its `nsWebShellWindow::OnStateChange` never fires, while the hidden
    window's does), so `mChromeLoaded` stays false; a stalled chrome
    subresource (most likely one of the `chrome://browser/content/*.js`
    classic scripts, which block XUL parsing) keeps the document from being
    fully parsed and laid out.  `xulwindow-title [Nightly]` shows the scripts
    that did load executed.  Next: find the request that never completes
    (trace `nsJARChannel`/`nsDocumentOpenInfo` stop notifications, or the
    docshell load group) and fix the async chrome-script load.

17. **FIRST RENDERED BROWSER (2026-10-17 18:10)**: the browser chrome is on
    screen -- menu bar, tab bar, navigation toolbar, and the Nightly Start Page
    with its logo, search box and quick links, all drawn by Gecko through
    cairo/FreeType into the Intuition back buffer.  Screenshot:
    `dev/shots/milestones/2026-10-17-first-chrome-render.ppm`.
    What made it paint:
      * `nsDocumentViewer::ShouldAttachToTopLevel()` includes XP_MORPHOS, so
        the document's root view is attached to the top-level widget.
      * The deferred chrome work runs on
        `STATE_TRANSFERRING|STATE_IS_DOCUMENT`, not on network STOP.
      * `Show()` runs the initial reflow when the shell exists but
        `DidInitialize()` is false (the window is shown at document start, when
        `MayStartLayout()` is still false), and unsuppresses painting right
        after `PresShell::Initialize`.
      * `LockBitMapTags` returns a handle: `UnLockBitMap(handle)` (the port
        passed the BitMap, leaving the surface locked).
      * `BeginRefresh`/`EndRefresh` only around `IDCMP_REFRESHWINDOW`, not
        around every frame.
      * The blit destination is `(BorderLeft+x, BorderTop+y)`: the window's
        RastPort is window-relative (measured in-guest: layer=0,0, border=2,24).

18. **FIRST WEB PAGE (2026-10-17 18:40)**: `browser.startup.homepage` in the
    profile's `user.js` loads `file:///XFER:stage31/test.html` at startup and
    Gecko renders it: heading, a styled box, body text and UTF-8 umlauts, with
    the tab titled from the document.  Screenshot:
    `dev/shots/milestones/2026-10-17-first-web-page.ppm`.  The page itself is
    staged on the XFER disk; no network was involved.
    Two more fixes on the way: the harness no longer clicks at (12,14) -- that
    used to close the Ambient console but now lands on the browser window's
    title bar; and the back buffer's red/blue channels are swapped
    (`SetForceSwapRB(true)`), because a `#1f6feb` box rendered purple.

19. **Networking, first step** (2026-10-17 19:15): the socket transport
    service now starts its thread and its pollable event works.
    `nsSocketTransportService::Run` traces `sts-run enter` and
    `sts-poll n=1 t=0 rv=1 ev=1`: the priming byte written by
    `PollableEvent` is delivered and read, so the wakeup pipe is functional.
    The fix is in NSPR (`nsprpub/pr/src/pthreads/ptio.c`): on MorphOS the
    descriptors from `pipe()` are a connected TCP loopback pair, i.e.
    bsdsocket descriptors, so `PR_DESC_PIPE` now uses NSPR's socket methods
    (`recv`/`send`) instead of libc `read`/`write` (which only resolve through
    libnix's own fd table), blocking mode is set with `ioctl(FIONBIO)` instead
    of the no-op libnix `fcntl`, and socket-backed descriptors are released
    with `CloseSocket()` instead of libc `close()`.  `ptthread.c` binds
    bsdsocket's per-task `errno` to libc's with `SetErrnoPtr()` in every NSPR
    thread.
    Remaining: a runnable dispatched to the socket thread (`sts-probe
    dispatch rv=0`) still does not run -- the thread does not reach its next
    `PR_Poll`, so the next step is tracing `DoPollIteration` and
    `NS_ProcessNextEvent` on that thread.

20. **Networking, second step** (2026-10-17 19:40): the pollable event's
    *read* side works (the transport thread polls and reads the priming byte:
    `sts-poll n=1 t=0 rv=1 ev=1`), but the *write* side fails at dispatch time:
    `sts-signal ok=0 err=-5999 (PR_BAD_DESCRIPTOR_ERROR) oserr=9 (EBADF)`.
    A one-shot self test inside the compat `pipe()` proves the loopback pair
    itself is sound at creation (`pipe-selftest fds=3/4 send=1 recv=1 errno=0`),
    so the write descriptor is closed or invalidated later.  Likely cause: the
    bsdsocket and libnix descriptor namespaces overlap (libnix 0..255,
    bsdsocket 0..63) and something closes by number -- the new `pt_Close` uses
    `CloseSocket()` for socket-backed descriptors, so a recycled number can
    hit the wrong owner.  Next: find the close (trace `pt_Close` and
    `CloseSocket` with the fd numbers, and whether the pump's pipe shares a
    number with the event's write end).

21. **Descriptor-lifetime bug, precise form** (19:46): the write end of the
    pollable-event pipe is closed by something *outside* NSPR's own close
    path.  Tracing every `pt_Close` shows only file descriptors (osfd 5, 7, 8,
    9, 10, all `PR_DESC_FILE`) and never the event's write fd, yet
    `PR_Write` on it fails with EBADF.  The libnix and bsdsocket descriptor
    namespaces overlap (libnix 0..255, bsdsocket 0..63), so a plain libnix
    `close()` from unrelated code (or a recycled number) can free a socket
    descriptor.  Next: log the two fds `PollableEvent` gets at construction and
    add a shim around `close()`/`CloseSocket` that records every close with its
    number and caller, then correlate.

22. **Loading a URL from the command line** (18:25): passing a URL on the command line does not work
    through Ambient: the AmigaDOS shell parses `file:///...` as the volume
    `file:` and shows a "Please insert volume" requester (quotes do not help --
    AmigaDOS has no quoting).  Setting `browser.startup.homepage` in the
    profile's user.js avoids the shell, but that run destroyed the browser
    window shortly after opening it (needs investigation).  The known-good
    configuration remains: no URL argument, profile without a homepage
    override -- the Nightly Start Page renders (see item 17).

23. **HTTP works: the pollable event is an exec signal, not a pipe**
    (2026-10-22).  Items 20/21 guessed wrong: nothing closes the write end.
    bsdsocket descriptors are **per task**.  In-guest probes: the event's
    loopback pair is created on the socket transport thread with fds 1/2;
    `send(fd, 0, 0)` succeeds there (`pe-clear … send0=0`) but is
    `EBADF` (errno 9) from the dispatching task, and two fresh sockets opened
    in that task get fds **0 and 1** -- a separate, empty descriptor table.
    No `close()` is involved.
    Fix: the transport thread owns an exec signal bit
    (`MorphOSWakeInstall()` = `AllocSignal(-1)` + `FindTask(NULL)`);
    `PollableEvent::Signal()` calls `MorphOSWakeSignal()` (`Signal(task,
    bit)`); the compat `select()` clears the bit with `SetSignal(0, mask)`,
    returns 0 immediately if it was pending, and otherwise passes `&mask` to
    `WaitSelect()` when called from the owning task.  `pt_poll`'s
    `_pr_poll_with_select` now treats `EINTR` as `ready = 0` under `MORPHOS`
    (retrying would swallow the wakeup), so `PR_Poll` returns to
    `DoPollIteration` and its runnable queue is processed.  The pipe is still
    created (it occupies the poll slot) but is never written; on MorphOS the
    `mSignaled` gate is bypassed because `Clear()` is not guaranteed to run.
    Result: `sts-signal ok=1`, `sts-probe ran`, `docshell-load
    [http://example.com/]`, and the page renders --
    `dev/shots/milestones/2026-10-22-first-http-page.ppm`.
    Consequence for the rest of the port: any code that shares a socket
    descriptor across tasks will fail the same way; network I/O must stay on
    the task that created the socket.
    Hardening after review: the signal bit is allocated **per owner task**
    (a repair on a new task gets a fresh bit; the old one is abandoned), a
    failed `AllocSignal` now closes and nulls the pipe so `Valid()` is false
    and the transport falls back to its 25 ms poll, the wake target is cleared
    on the transport task at the end of `Run()` **under `mLock`** (a `Signal()`
    racing the uninstall would otherwise hit a freed Task), and the
    `PollableEvent` is destroyed on the transport task before it exits so its
    sockets are closed in the task that owns them.

24. **HTTPS works** (2026-10-22).  `https://example.com/` and
    `https://httpbin.org/get` both load and render; httpbin returns
    `"url": "https://httpbin.org/get"` with the port's user agent, so the
    connection is genuinely TLS, not a cache hit.  Certificate verification is
    on: `https://self-signed.badssl.com/` shows PSM's "Your connection is not
    secure" page (tab "Insecure Connection").  NSS/PSM are compiled into the
    static binary and initialize without creating `cert9.db`/`key4.db` in the
    profile (read-only / DB-less init over the built-in roots), which is why
    the profile directory still only holds `user.js`; certificate exceptions
    cannot persist until that is revisited.  Not yet instrumented: the NSS
    init flags and certificate-error paths.

25. **Binary size: 1.9 GB of DWARF, 108 MB of code** (2026-10-22).  The link
    output is 1.9 GB but `.text` is only 83 MB (`.data` 0.3 MB, `.bss`
    19 MB); the rest is debug info -- `.debug_info` 687 MB,
    `.rela.debug_info` 603 MB, `.debug_loclists` 158 MB, `.debug_line`
    100 MB, `.debug_str` 112 MB, plus `.symtab`/`.strtab` 25 MB.  The
    MorphOS image is `ET_REL` by design (the loader relocates at load time;
    there are no program headers), and `ppc-morphos-strip` always keeps the
    `__abox__`/`__amigappc__` markers, so stripping is loader-safe.  OWB's
    recipe -- `--strip-unneeded --remove-section=.comment` -- lands at
    108 MB; `--strip-debug` gives 133 MB and keeps the symbol table so crash
    addresses resolve to function names.  `stage-and-run.sh` now strips the
    staged binary with the OWB recipe (set `PF_KEEP_SYMBOLS=1` to stage it
    integrally), `dev/scripts/strip-powerfox.sh` strips the packaged copy,
    and the unstripped build stays in `dist/bin` for `addr2line`.
    `mach package` used to copy **both** `powerfox` and `powerfox-bin` (two
    1.9 GB files, a 3.7 GB tree) because the Unix manifest branch ships the
    ELF plus a launcher script; on MorphOS both entries were the same ELF.
    `XP_MORPHOS` now lists only `@BINPATH@/@MOZ_APP_NAME@`, and the packaged
    tree is 138 MB after `dev/scripts/strip-powerfox.sh` (verified in the
    guest: HTTPS loads from the packaged binary).
    Later: `--enable-debug-symbols=-g1` would cut the link output to
    ~230-250 MB while keeping `file:line` (full rebuild), `-g0` to ~133 MB
    with no source mapping.  Do not use `--enable-strip`: it resolves
    `STRIP` to the host `/usr/bin/strip`, which cannot parse `elf32-morphos`.

19. **Profile locking** (found 2026-10-17, after JS self-hosting): with
   `-profile <dir>`, `SelectProfile` calls `NS_LockProfilePath`.  On XP_UNIX
   that tries `fcntl(F_GETLK/F_SETLK)` on `.parentlock` and falls back to a
   `lock` symlink.  libnix implements neither fcntl record locks nor symlinks
   on RAM:, so both fail and XRE treats the profile as *already in use*:
   `ProfileLockedDialog` then runs `ScopedXPCOMStartup::Initialize()` from
   inside `XRE_mainStartup` and blocks on a native dialog (the trace showed a
   second NS_InitXPCOM2 but no `xre-scoped-new`, which is how the detour was
   identified).  `toolkit/profile/nsProfileLock.cpp` now takes no lock on
   `XP_MORPHOS`; single instance only for the time being.

7. **Fonts and the widget prefs** (prepared before the first window):
   - The real `gfxMorphOSFontList` (FT2, scans `MOSSYS:Fonts/_ttf` and
     `SYS:Fonts/_ttf`) is now built; the placeholder list in
     `gfxPlatformMorphOS.cpp` is gone.  Configure provides
     `FT2_CFLAGS`/`FT2_LIBS` from the static cross-built Freetype under
     `dev/vendor/freetype` (`MOZ_ENABLE_CAIRO_FT=1`), and `libfreetype` is
     linked last in `OS_LIBS`.  `nsLookAndFeel::GetFontImpl` reports
     "DejaVu Sans" (all.js already maps the x-western generics to the DejaVu
     family).  Without this the empty list aborts the first text layout in
     `gfxFontGroup::GetDefaultFont` ("unable to find a usable font").
   - MorphOS prefs disable OMTC (`layers.offmainthreadcomposition.force-
     disabled`), GPU acceleration and accessibility, and `basilisk.js` turns
     e10s off (no content processes: one 100+ MB static program only).
     OMTC would reach `CompositorBridgeChild::InitSameProcess`'s
     `MOZ_RELEASE_ASSERT`, and its compositor thread would paint through the
     main-thread-only widget surface.
   - The widget blit now uses client coordinates: a window RastPort's origin
     already includes the border (`ClientOffset()` double-counted it).
   - OS.File constants: `osfile_unix_back.jsm` builds `fsblkcnt_t` and the
     `statvfs` view unconditionally from `OS.Constants`, which the port had
     compiled out for MorphOS, so every `OS.File` import (AddonManager!) threw
     right after XPCOM init.  The values now mirror the SDK's NetBSD-style
     `statvfs` layout (2232 bytes, `f_bsize` at 4, `f_bavail` at 32,
     `fsblkcnt_t` = uint64_t).

   Test harness: `dev/scripts/stage-and-run.sh <binary> <TAG> [secs]` copies
   the binary into the XFER stage dir, rebuilds the disk (the ext2 must be
   sized with the binary included; mke2fs picked 1 KB blocks, so appending a
   107 MB binary to a 99 MB filesystem silently filled it and the guest ran
   nothing), boots the guest and prints the trace/markers.

7. **`munmap` partial-head trims**: SpiderMonkey's `MapAlignedPagesSlow()`
   maps `size + alignment`, munmaps the unaligned head and tail and keeps the
   aligned middle for a GC chunk.  The compat shim compared only the pointer,
   so the head unmap (which starts at the mapping base) freed the *whole*
   allocation while the engine kept using it as a GC chunk.  That corrupted
   the atoms of the self-hosted-JS compilation: the parser crashed
   deterministically in `JSLinearString::latin1OrTwoByteChar` with DAR
   0xffffff82, followed by faults in `BumpChunk::tryAlloc` and
   `TokenStream::getTokenInternal`.  A shorter-than-mapping unmap at the base
   is now a successful no-op (only full-length unmaps free).

The trace at this point reads:
`early tracer=..|ctors tracer=..|ctor|ctors-done(126)|ctor|main|binpath rv=0
|ns-log-init done|initxpcomglue rv=0|main: initglue rv=0|do-main: getfile
rv=0|xre-main-enter|xre-init rv=0 exit=0|icu-datadir=..|icu data .. err=0`.

**Found the wall (RamDebug + guest crash dump).**  Booting with
`EDEBUGFLAGS=init ramdebug` puts the MorphOS exception dump in RAM: the
engine behind `RAM:pf2` *does* load and start, then dies at
`.text+0x3942348` with `DAR 0xfffffbc4, r10 = 0` --
`lwz r0,-1084(SysBase); blrl` in libauto's `__gettls`, i.e. **SysBase was
NULL**.  Cause: `morphoscompat` defines `SysBase` (and `_ProgramName`,
`ThisRequiresConstructorHandling`, `libnix_mempool`) weakly so the blob can
link without crt0, but the Mozilla build uses `-fvisibility=hidden`: the
blob link reduces that definition to a private `.sbss` slot
(`.sbss+0x66e4` in the engine image), the program link cannot merge it with
crt0's common (`.sbss+0x30`, the slot crt0 initialises from `4.w`), and the
blob's libauto code therefore read its private NULL copy.  Fix: keep the
definitions but give them `visibility("default")` so the weak definition
merges with crt0's common (weak beats common) and both sides share the one
slot.  In a mini blob+program reproduction the hidden variants produce
two slots while default visibility produces one - and only the blob side
crashes, which is exactly what the guest showed.

## M5 — how the link was closed (2026-10-17)

The compile phase ended at ~2:15 of building; what remained was the link
chain, all of it committed:

- **Everything static**: NSS folded (`libnss.a`, static softoken via the
  `NSS_STATIC_SOFTOKEN` route, `nssckbi_static`, sqlite inside softoken),
  ffvpx static with `FFVXRuntimeLinker` binding through a symbol table,
  hunspell/sqlite/lgpllibs/browsercomps folded, `updater` disabled,
  `certutil`/`pk12util` via `NSS_USE_STATIC_LIBS`.
- **The xul "blob"** (MorphOS `-shared` produces ET_REL; the program link
  extracts it) needed its link made satisfiable: no `-z defs`
  (`MOZ_NO_WLZDEFS`), `mfbt`/`mozglue`/`fallible` folded in (the
  `MOZ_GLUE_IN_PROGRAM` split assumes a dynamic linker), duplicate ffvpx
  tables and DOM template copies dropped, and a family of **weak stubs**
  in `morphoscompat` for symbols that live program-side or in crt0
  (`exit`, the `moz_x*` allocator family, `mozalloc_abort`,
  `moz_malloc_size_of`, `HashBytes`, `SysBase`/`_ProgramName`/…).
- **The compat layer** grew the remaining libnix gaps found at link time:
  `realpath` (via `dos.library` `NameFromLock`), `valloc`, `tcgetattr`/
  `tcsetattr`, `random`/`initstate`/`setstate`, `getrusage`, `mkfifo`,
  `utime`, `vswprintf`, `sigfillset`, `symlink`, `sync`,
  `pthread_mutexattr_setpshared`, `tzname`/`tzset`, and
  `pthread_setname_np`/`getname_np` declarations.
- **Subsystems that were simply not enabled for MorphOS**: xptcall (the
  PPC SysV implementation now compiles), Skia's POSIX port set
  (`SkDebug_stdio`, `SkOSFile_posix`, `SkTLS_pthread`,
  `SkThreadUtils_pthread`, the empty `SkFontMgr`), the generic
  `nsBaseFilePicker`, and a GNOME-free `nsMIMEInfoUnix`
  (`uriloader/exthandler/morphos/`).
- `plugin-container` and `xpcshell` are skipped on MorphOS for now (their
  links would contain NSS twice); `morphoscompat` is a standalone library
  so gyp-built targets can link it.

### Known follow-ups (post-M3, pre-M4)

- **sqlite runtime locking**: the compat `flock()` is in-process only.
  Real cross-process locking exists on MorphOS as dos.library record
  locking — `LockRecord`/`LockRecords`/`UnLockRecord(s)` with
  `REC_EXCLUSIVE(_IMMED)`/`REC_SHARED(_IMMED)` (`dos/record.h`, packets
  2008/2009; see `dev/reference/amiga-os31.md` §DOS). Options:
  flock-on-LockRecord shim, or the system `sqlite3.library` that ships
  with MorphOS.
- **`utime()`/`utimes()`**: libnix provides neither — `nm` over every SDK
  archive finds no definition (the earlier `NOTES-NEXT-WALLS` claim that
  `libc.a` exports them came from unresolved-*reference* lines).  The compat
  shim is the only provider; `utimes()` is a documented no-op.
- **No libc shadowing**: the same check covered every function
  `MorphOSCompat` defines (`mmap`, `readlink`, `select`, `sysconf`,
  `getpagesize`, `flock`, `ioctl`, `getrlimit`, `pipe`, `poll`, `fork`, …) —
  all absent from the SDK archives, so the shim replaces nothing.  libnix's
  *headers* declare several of them, but no archive defines them.
  Two deliberate choices to remember: `valloc()` is malloc-backed (the only
  caller, `moz_xvalloc`, frees the result with plain `free()`), and
  `realpath()` canonicalises through `dos.library` `NameFromLock()`.
- **Standalone shim library**: the compat object is now built as
  `morphoscompat` (`platform/mfbt/morphoscompat/moz.build`), linked by
  libxul, the programs and (via a gyp `libraries` entry) NSS's cmd tools.
- **`environ`/`putenv` family**: being implemented over the DOS env-var
  model (global files under `ENV:`/`ENVARC:`, local vars in
  `Process.pr_LocalVars` — `amiga-os31.md` §DOS), not a real array.
- **Packaging manifests**: `basilisk/installer/package-manifest.in`
  still lists hunspell/lgpllibs/browsercomps shared objects (and their
  `.so` names) — needs `XP_MORPHOS` guards at packaging time (found by
  the DSO-conversion review).

## References

- UXP: https://repo.palemoon.org/MoonchildProductions/UXP
- MorphOS Library wiki: https://library.morph.zone/ (community docs;
  platform expansion article covers the OWB/WebKit history; AHI for audio)
- Official docs browser: https://www.morphos-team.net/sdk/ — the same
  autodocs + headers that ship in the SDK, rendered online
  (`index_libs.html` = libraries index, `index_includes.html` = header
  browser; e.g. `sdk/dos.html`, `sdk/includes/exec/lists.html`).
- The in-guest SDK (`Examples/`, `Documentation/`) for API details.
- Local digests (in `dev/reference/`): `morphos-sdk.md`,
  `amiga-compatible-programming.md`, `morphos-library-wiki.md`,
  `amiga-os31.md` (Amiga OS 3.1 source review: exec/dos structure
  declarations + collision inventory, DOS env-var model, record locking),
  `owb-odyssey.md`, plus MorphOS-developer material contributed into
  `dev/owb/` and digested in `morphosdev-faq-debug.md` (multithreading
  rules, `__stack`/`__abox__`, memory pools, timer.device, crash-log
  interpretation, objdump recipe, memtracker/kprintf).

26. **The UI was inert for two independent reasons** (2026-10-22/23):
    `widget/morphos` had **no clipboard service**, so `browser.xul` threw
    `Cc['@mozilla.org/widget/clipboard;1'] is undefined` at line 1227 and the
    chrome init script aborted (no controllers, no input).  The port now has
    `nsClipboard` (nsBaseClipboard, in-process transferable data) plus
    `nsTransferable`, `nsHTMLFormatConverter` and `nsClipboardHelper`
    registered in `nsWidgetFactory.cpp`.
    Second reason: **SQLite could not open any database**.  Three bugs:
    libnix has no `fcntl(F_SETLK)` (implemented over `LockRecord`/
    `UnLockRecord`, with a `-Dfcntl=MorphOS_fcntl` build define because a
    strong `fcntl` collides with libnix's `open.o`; falls back to the
    in-process `flock` table when the handler lacks `LockRecord`, as the
    RAM handler does); `unixFullPathname()` treated `RAM:...` as relative
    and prefixed the CWD (`Ram Disk:RAM:...`); and the RAM handler returns
    `ESPIPE` for seeks past EOF, which SQLite needs on an empty DB.  All
    three are `#if defined(XP_MORPHOS)` in `db/sqlite3/src/sqlite3.c` plus
    `mfbt/MorphOSCompat.c`.  Verified: `places.sqlite`, `content-prefs.sqlite`,
    `cert9.db`, `key4.db` are created in a `RAM:pf` profile.

27. **Input, the real blockers** (2026-10-23).  Three bugs in `nsWindow`:
    requesting both `IDCMP_RAWKEY` and `IDCMP_VANILLAKEY` makes Intuition send
    printable keys as `VANILLAKEY` and *drop* RAWKEY upstrokes (the widget
    ignored VANILLAKEY) -- now RAWKEY only; there was no keymap at all -- now
    `MapRawKeyUCS4` (keymap V51) with dead-key history and a
    `TextEventDispatcher` listener; and Intuition sets
    `IEQUALIFIER_RELATIVEMOUSE` on messages even though `MouseX/Y` are
    absolute window coordinates, so `ClientPointForMessage()` added the
    position to itself -- a click landed at 2x on the button-up and never
    completed.  Coordinates are now always absolute minus the border.
    Also added: `WFLG_REPORTMOUSE` for hover, `ExecuteNativeKeyBinding` for
    Ctrl/Cmd+C/V/X/A/Z/Y, and borderless 1x1-minimum popups so XUL menus sit
    under their anchor.

28. **`STATE_STOP` was thrown away by the chrome, not the network**
    (2026-10-23).  The channel and `nsDocLoader` delivered the stop correctly;
    `tabbrowser.xml`'s `onStateChange` then called
    `PlacesUtils.favicons.isFailedFavicon()` (Places unavailable at that
    point), threw, and aborted the progress-listener chain, so
    `XULBrowserWindow` never cleared "Transferring data from ...".  The
    favicon lookups in `useDefaultIcon`/`setIcon` are now guarded; the status
    bar clears and the reload button returns.

29. **JIT: it runs** (2026-10-23).  Beyond the build gating and the
    Wayfarer-style inline `dcbst/sync/icbi/sync/isync` flush, three real bugs
    had to fall: `VMFunction::addToFunctions()` registered some objects twice
    (second prepend sets `next == this`, so `JitRuntime::initialize`'s wrapper
    loop ran 92,148,048 times); the VM wrapper passed `Handle<T>` one level
    too shallow -- **MorphOS passes every aggregate by invisible reference**,
    including `Handle<T>`, so the callee treated the object pointer as the
    slot (this produced the `ShapeTable::searchUnchecked`, GC-tracer and mutex
    crashes); and Baseline `GETGNAME` embedded the global lexical environment
    as a compile-time constant that went stale.  With these fixed the JIT-on
    browser creates its window and loads `http://example.com/` with zero
    traps (Baseline).  Ion and soak are still being tested; the shipped ISO
    sets `PF_NOJIT` until then.


30. **Correctness review repairs** (2026-10-23). The inherited dirty port was
    preserved in local checkpoint commits before fixing all 15 findings in
    `dev/notes/PORT-REVIEW-2026-10-23.md`. Platform repair HEAD is
    `f46db5267`; all commits remain local.

    NSS now calls MorphOS random.library V2 and fails explicitly when it is
    unavailable, with no clock/address/PID fallback. The SDK does not establish
    that service's cryptographic seeding guarantees; successful native and
    browser calls do not prove entropy quality.

    MorphOS JIT wrappers load Boolean outparams as bytes, use the native
    mixed FP/integer argument allocation and gate invisible-reference Handle
    temporaries to MorphOS. Darwin's ABI behavior is retained. Process overrides
    are reapplied after main/worker option updates, including native regexp;
    PF_NOJIT takes precedence. The standalone shell links its runtime dependencies,
    uses a real executable entry point and resolves native volume paths.

    Compat tracks surviving mmap intervals so final unmap frees trimmed
    allocations. NameFromLock is treated as Boolean, and nsLocalFile handles
    native volume-root children, moves and copies. Record acquisitions retain
    exact DOS tuples, file identity and failure-safe bookkeeping. Replacement
    and unlock belong to the process/file across descriptors, matching SQLite's
    shared read-lock ownership. An unchanged two-connection mozStorage fixture
    reproduces SQLITE_BUSY at the old build's first final COMMIT; the repaired
    build passes 12 reader-handoff/write/commit/reopen cycles each on RAM:,
    SYS: and Work:.

    Native widget dispatch holds references, replies before callbacks and stops
    IDCMP before freeing window message pools. Right-click context menus render
    with native colors, double/triple clicks have proper counts, and disabled
    modal parents reject input and redirect activation. A real context-menu
    Open Link in New Tab action and three modal returns pass in the VM.

    Validation: all five maintained host regression scripts pass; the full
    MorphOS build passes. In the private mac99/PMU/G4 VM all shell tiers pass
    (the tested power function confirms actual Ion execution), all worker modes
    retain expected flags through both preference-update directions, native
    filesystem/compat fixtures pass, and the final live browser traces have zero
    traps. Fixtures live in security/nss/tests/morphos, js/src/jit-test/tests/morphos,
    mfbt/tests, dom/workers/test/morphos, widget/morphos/tests and
    xpcom/tests/unit/data/morphos-{native-paths,sqlite-locks}.xul.

    Limits: tested handlers return ERROR_ACTION_NOT_KNOWN for LockRecord, so
    kernel-native exact unlock/rollback has strict host-mock coverage only.
    Native ambiguous conversions and overlapping GETLK fail with ENOTSUP to
    preserve held locks; fallback locking does not exclude other processes.
    Interior mmap holes remain unsupported. Darwin runtime and real MorphOS
    hardware are untested.
    Full evidence and per-finding status are in
    `dev/notes/PORT-REPAIRS-2026-10-23.md`. The packaged directory and both dev
    CDs were refreshed with the VM-tested browser. Older compressed tar.gz
    archives were not rebuilt and must not be used as repaired artifacts.

    At this checkpoint a separate shutdown issue remained: application quit could leave an
    OS.File writeAtomic promise pending during profile-before-change, then
    AsyncShutdown deliberately aborts on timeout. It occurs with JIT disabled;
    its root cause and whether it predates these repairs are not established.
    Worker modes were therefore verified separately in fresh VMs with their
    result window held open. Application exit and release readiness are not
    claimed at that point. Item 31 records its subsequent repair and actual
    process-exit validation. The earlier bookmark-import and bundled-extension
    startup issues remain separate handover work.

31. **OS.File and actual browser exit** (2026-10-23). Local platform commit
    `469a51e45` exposes already-linked workerlz4 exports through a bounded
    static libxul handle, preserves PromiseWorker Error replies and OS.File's
    typed error metadata, and omits the unsupported optional fadvise hint.
    Compressed search/checkpoint writes and subsequent queued requests recover.

    A later IPC I/O-thread join used a cross-task socket wake pipe with libnix
    file calls. A pump-owned exec signal now wakes its owning select loop,
    preserving pre-Run posts, nesting, readiness and synchronized teardown.
    Unused POSIX-signal sockets are omitted on MorphOS; unsupported signal
    watchers fail explicitly. Native diagnostic helpers stop and join after
    main returns, restoring inherited private trap-port references using the
    documented Exec ALLTASK hook before freeing their owner-created port.
    Terminator now honors libpthread's actual pending cancellation at a
    MorphOS C++ cancellation point; heartbeat deadlines and shutdown barriers
    stay enabled.

    Host checks and independent review pass. In the private mac99 VM, native
    pump and two-cycle live-child diagnostic cleanup probes pass and return
    zero. The audio browser and four normal OS.File quit/reopen runs all return
    zero: interpreter, same-profile interpreter reopen, Baseline on SYS: and
    Ion on Work:. Before/during-shutdown error recovery and compressed atomic
    replacement/read pass, every barrier drains, and reopen confirms persisted
    clean checkpoints and compressed data. The final RAM dump has zero numeric
    native trap entries. Evidence: `dev/notes/OSFILE-SHUTDOWN-2026-10-23.md` and
    `OSFILE-SHUTDOWN-VM-RESULTS-2026-10-23.txt`.

32. **Resizable native browser window** (2026-10-23). Local platform commit
    `1f450ed56` sets explicit native size limits, applies raw outer-window
    Gecko constraints and resets retained layers when the backing surface
    changes. Host checks pass. Actual Intuition gadget drags change the
    viewport `900x603 -> 708x460 -> 1318x777`; repaint, trusted clicks and input
    work at both resized sizes with no native traps. Evidence and screenshots:
    `dev/notes/NATIVE-RESIZE-2026-10-23.md`. DPI/page scaling was outside the
    clarified request.

33. **Native AHI sound** (2026-10-23). Local platform commit `010a7f210` adds
    cubeb output using the default AHI unit/mixing rate, one owner pthread and
    two linked v4 CMD_WRITE requests. Native Float32/S16 mono/stereo, stream
    volume, exact completion/drain, abort/stop/restart and joined destruction
    are supported. Capture and explicit devices are rejected. Host ownership,
    conversion, concurrency and failure checks pass; failed I/O cannot advance
    position from undefined io_Actual.

    The native probe passes at 44100 Hz and returns zero. Browser WebAudio
    advances, suspends, resumes and closes, then the browser returns zero.
    Captured stereo PCM confirms 440/880 Hz and fourfold volume/gain changes.
    The private VM uses existing AppleI2S preferences copied to volatile ENV:;
    the development CD does not contain the Sound helper. Evidence:
    `dev/notes/AHI-AUDIO-2026-10-23.md` and its audio evidence directory.

    YouTube diagnosis on the preceding baseline reached 2.3 seconds / 69
    decoded / 68 presented VP9 frames with JIT disabled, then a generic image
    creation failure. The exact failing subcheck is unresolved; the error is
    not proof of exhausted RAM. The JIT-enabled run separately has unsymbolized
    native traps. H.264/AAC capability probes fail. AHI fixes the missing audio
    backend, but YouTube was not retested with it and sustained video playback
    is not claimed. See `dev/notes/YOUTUBE-PLAYBACK-2026-10-23.md`.

    Final combined build/stage passes (17.20 seconds, 1517 existing warnings).
    The VM-tested browser, packaged tree, dev/out and browser extracted from
    each rebuilt development ISO share SHA256
    `f2ca051229a20a83b3a303204e78d513198a14b6bf610e3d15e96d5eb76fe1d4`.
    Both packaged PromiseWorker modules match repaired source bytes. Stable
    dev.iso retains PF_NOJIT; dev-jit.iso selects PF_JIT=2. Older compressed
    archives were not rebuilt. All commits remain local; real MorphOS hardware,
    alternate AHI drivers and release readiness remain unverified.

34. **Absent graphics feature service** (2026-10-23). Platform commit
    `a462cc874` rejects a missing gfxInfo service before either the main-thread
    call or worker dispatch, and checks query results in EGL/WebGL callers.
    Accelerated-layer detection now requires FEATURE_STATUS_OK. The previous
    YouTube native traps were NULL gfxInfo calls, also reproduced with JIT
    disabled. They were not generated JIT instructions. Actual-function host
    checks and independent review pass; 80 VM context attempts return safely
    with actual browser rc=0 and no native trap. This backend has no WebGL
    context.

35. **Delayed planar video copy** (2026-10-23). Platform commit `3ae92db80`
    propagates a failed base YCbCr copy and returns true when a successful copy
    defers color conversion. The old false return caused FFmpeg's generic
    CreateImage failure after valid decoded frames. Eager conversion is
    unchanged. The actual-method regression passes and the old control fails.
    The local VP9/Opus VM fixture passes play, pause, resume, seek, EOS, rewind,
    replay and second EOS at 640x360, with 449 decoded / 414 presented frames,
    no media error and actual browser rc=0. Actual YouTube stereo audio is also
    verified through native AHI and the user's current QEMU/PipeWire path.

36. **IndexedDB native storage paths and capacity** (2026-10-23). Platform
    `ed5e69cd3` supplies nsIFile disk-space queries using DOS Lock/Info with an
    aligned buffer, preserved errors and widened block arithmetic. Native
    RAM/SYS/Work roots and open/closed files pass with actual rc=0. RAM Info
    already reports dynamic free capacity, so no RAM-specific quota is used.
    The Info API represents at most UINT32_MAX blocks; larger filesystems
    require the separate 64-bit capacity API.

    Platform `5d7bd8c23` removes SQLite URI parsing's single slash before a
    native volume prefix. Ordinary native paths and URI authority, read-only
    mode, private-cache and quota metadata behavior are preserved. The actual
    amalgamation regression passes and its previous-source control fails.
    The combined VM IndexedDB fixture passes system and HTTPS-content open,
    create, write, close, reopen, typed-array read and delete, with actual
    browser rc=0 and no native trap. Both fixes have independent review.

    These repairs do not yet establish sustained YouTube playback. The site
    still reports ump.spsrejectfailure. Native diagnostics have been removed;
    passive page inspection continues. The repair commits remain local;
    development CDs and compressed archives still hold
    the preceding baseline. Current proof and open gates are recorded in
    dev/HANDOVER.md and dev/notes/YOUTUBE-REPAIR-2026-10-23.md.

37. **Custom-element inline style reactions** (2026-10-23). Platform
    `5421a42fc` preserves actual old/new style values for custom elements,
    including detached nodes, and clones mutable declarations before edits.
    Preparing the first CSS declaration no longer installs an observable
    empty attribute. Generated CSS property setters now use CEReactions,
    including camelCase, dashed aliases and cssFloat. These fix the repeated
    YT-ICON old=null/new=empty callbacks seen in YouTube Polymer recursion.

    Independent source/generated-binding review, build/stage and syntax checks
    pass. All 56 shared regression assertions pass in the MorphOS VM with
    actual browser rc=0; the previous browser fails 16 of the original 44.
    The same cleaned binary repeats storage, graphics and local A/V passes,
    all with actual browser rc=0 and zero native traps. Actual YouTube renders
    its full page without the earlier style recursion and produces stereo
    sound, but the first streaming session still stops at 59.9945 seconds.
    Sustained streaming remains under investigation; no success is claimed.


38. **Places randomness and build-gated GMP lifecycle** (2026-10-23).
    Platform `7737994b2` uses the NSS-backed random service for native Places
    GUIDs and acquires it before database worker use; the native fixture passes
    37 unique GUIDs. Superproject `99f954c` guards all GMP lifecycle references
    consistently with the disabled module, removing startup/timer/shutdown
    imports of an absent module. Host checks and native runs beyond 60 s pass.

39. **PPC conversion and comparison corrections** (2026-10-23). Platform
    `94e6c3e7c` corrects reversed Boolean-to-Float32 registers; old native browser
    fails the mixed Float32Array store when Ion warms, fixed real-Ion cases
    pass with actual rc0. `0e3ecec23` handles inclusive same-register integer
    comparisons correctly. Actual-emitter host negatives prove that shortcut;
    old and fixed native comparison cases both pass, so they are sanity checks
    rather than a native negative for that one correction.

40. **Persistent native profiles and dark defaults** (2026-10-23). Platform
    `a6e553b24` selects PROGDIR:Profiles for new default registry/profile/cache
    data, preserves explicit profiles and genuine legacy registries, and defers
    creation so explicit profiles still work from read-only app media. Native
    preferences and committed SQLite values survive full VM poweroff/restart;
    default/explicit controls and normal production browser return actual rc0.
    Superproject `8006778` starts MorphOS default chrome dark and follows its
    UI scheme for page media queries. Explicit light and saved persona controls
    pass, including persona persistence across a cold VM boot.

    Workspace dev/scripts now build a new no-overwrite 32 GiB native SFS disk and
    application-only UpdatePowerFox/RunPowerFox scripts. Outer QEMU repo local
    `c950edc` attaches it through the user's actual runmorphos.sh, moving the
    tools CD to native-tested USB optical storage. Installation/update preserves
    Profiles. The disk and canonical CD now contain verified32MiB browser3820c4f…;
    its update preserves the profile registry and cold normal dark startup
    returns actual rc0. Later test candidates remain separate.

41. **Native aligned GC chunks** (2026-10-23). Platform `408df5f26` uses the
    official native AllocVecAligned call through the existing mmap registry.
    Generic Unix alignment previously retained two native MiB per one MiB GC
    chunk because emulated munmap cannot release edges. Actual-method host
    ownership/OOM/file-offset checks pass. The native 32-chunk comparison uses
    67,109,328 bytes old versus33,554,944 fixed and releases both allocations.
    Fixed interpreter/Baseline/Ion chrome browsers return actual rc0.

42. **PPC clamping and in-place64-bit rotation** (2026-10-23). Platform
    `2bd778014` replaces overflowing integer absolute-value clamping: the old
    native Uint8ClampedArray control fails at iteration 12/value 1073741824;
    fixed interpreter/Baseline/Ion tests pass after the store/read, actual rc0.
    Ordinary uint8 modulo and floating ties-to-even controls remain correct.
    `ec56a4638` preserves the high half during in-place rotations above 32;
    Ion Math.random uses rotate 49. Actual emitter/encoder native leaves run
    17,152 checks: old 3933 failures/rc1, fixed 0 failures/rc0. This verifies emitted
    instructions, not a seeded full Math.random stream. Host old negatives,
    new full-range checks, independent review and full build pass.

43. **Current streaming boundary** (2026-10-23). Allocator-only browser 5486a9f…
    plays actual YouTube beyond the previous 59.9945 s cutoff to 189.9945 s, then
    waits through wall 405 s without a media error. Private stereo sound continues
    after the old cutoff. Theme refresh and a changed YouTube module confound
    causality. Its CtrlQ/30s exit has no confirmed caller return before private
    VM shutdown. Retained trace has zero trap records but its main buffer is
    saturated, so that alone cannot exclude late traps. Current3820c4f… adds
    both natively verified arithmetic repairs; playback still waits at59.9945s,
    but focused CtrlQ/45s gives actual rc0. A private48MiB trial also stops
    at59.9945s and returns rc0; its source is reverted. The cap remains32MiB;
    the earlier64MiB OOM trial was QEMU-confounded. All commits are local,
    with no sustained/full-video claim.

44. **PPC rounding and saturated trace work** (2026-10-23). Platform
    `3110eb333` fixes Ion Math.round of0.49999999999999994 returning1 instead
    of0: select the predecessor of0.5 for nonnegative doubles, exact0.5 for
    negatives. Existing Float32/sharedfloor/ceil paths stay unchanged. Native
    old3820 fails at iteration1003 with edgeIon=true; fixed0deb8c2… passes
    interpreter/Baseline/Ion with post-round tier checks and Float32/general
    controls. All four browser callers return actual rc0. Host actual-method
    checks cover adjacent ties, -0, exceptional/overflow and register/stack
    preservation. Platform `614144569` stops both tracers before formatting
    or incrementing a full buffer, using relaxed atomic loads. Existing atomic
    append bounds remain; host actual-function old-negative/fixed tests and
    independent review pass. Full build/stage17.01s passes. Native suite
    retains two complete cleanup traces,51,506/52,196 bytes with0traps.
    Neither correction is established as the streaming cause or a speedup.

45. **MP3 and WebAudio teardown** (2026-10-23). Platform `cc50d85ee` enables
    the bundled MP3 float decoder on MorphOS with the matching unmodified
    FFmpeg n6.1.2 dependencies and PPC initializer. Six maintained native
    component fixtures pass decode/drain/flush/reuse and actual rc0. Ordinary
    MDN remote MP3 plays through WebAudio with real AHI sound, pause/resume,
    pan/mute/restore and EOS. Native old-build exit stacks identify libpthread
    `_Exit_Func` waiting for a stopped `ahi_thread`. Platform `d62d26528` closes
    retired streams on the cubeb worker and safely breaks the strong
    graph/driver cycle at final teardown. Both old-source negative controls
    fail independently. Fixed58afa6e… returns actual rc0 after MDN playback
    with a complete169842-byte trace and zero traps. Two native AudioContext
    suspend/resume/close cycles pass, clocks freeze correctly, and the caller
    returns rc0 with complete69645-byte trace. Independent ordinary remote
    native MP3 and VP8/Vorbis controls pass sound, pause/seek/resume/EOS and
    actual rc0. Full build/stage31.63s passes; all commits remain local.
    Complete YouTube playback is still open; private JIT diagnostics are
    excluded from this clean package. Reports: dev/notes/MP3-AUDIO-2026-10-23.md
    and dev/notes/NATIVE-CONTROLS-2026-10-23.md.

46. **PPC square-root classification and tiny inputs** (2026-10-24). Platform
    `b7520170c` fixes the shared double/Float32/power-of-half emitter. Generic
    FPSCR FX incorrectly returned a reciprocal estimate for finite inputs
    such as sqrt(2) under QEMU; tiny positive Newton inputs also require
    normalization before halving and squaring. Fresh estimate classification
    preserves signed zero, infinities and NaNs; power-of-two normalization
    includes small normals whose halving loses an input bit. Native 970 sqrt
    remains unchanged. Actual-emitter checks pass aliases, registers, flags,
    FMA refinement and boundary values; old-code and subnormal-only controls
    fail as expected. Frozen800ee17b passes all75 cases in interpreter,
    Baseline and Ion, with post-operation tier observations, zero recovery
    failures and all three natural caller rc0. Its complete53219-byte trace
    has zero actual traps and final cleanup. The normal-theme rebuild and
    exact-build playback retest are separate gates; YouTube causality remains
    unproven. Evidence: dev/re-youtube-fix/sqrt-fixed-native-results.json and
    dev/notes/YOUTUBE-REPAIR-2026-10-23.md. Commits remain local.

47. **Restore normal theme default** (2026-10-24). Revert the complete
    MorphOS dark-default change8006778 at the user's request: remove the
    two preference overrides and custom browser/tab dark styling, plus the
    obsolete dark-only test. Shared engine defaults again select light UI
    and page preference1/1. Ordinary default launches never saved those
    defaults as user overrides, so no profile reset is needed. Explicit
    user preferences continue to win. Full clean build15.46s and packaging
    pass with1520 existing warnings. Independent inspection of both optimized
    packaged .ja files verifies light prefs and absent custom CSS/SVG rules;
    no temporary JIT diagnostics are present. Combined executable0e385509…
    enters native math, YouTube sound/video and cold installed-start gates
    separately. Local commits only.

48. **Ordinary Baseline allocation fallback** (2026-10-24). Platform
    `3daad45f7` recovers optional compilation OOM only in MorphOS
    CanEnterBaselineJIT, after compiler scopes unwind, then marks the script
    Baseline-disabled and continues through the interpreter. Native probes
    identify the motivating21,561,344-byte contiguous allocation failure in
    the unchanged32 MiB executable arena; saved caller maps directly to
    BaselineCompiler.cpp137. Non-OOM errors and direct debugger recompilation
    retain their contracts. Extracted actual-method old-negative/fixed-positive
    checks pass cleanup, entry/OSR, no repeated compile, platform scope and
    debugger rollback. Clean build28.36s/stage and225 native arithmetic/tier
    cases pass, all three math browsers naturally returnrc0; complete53199-byte
    trace has zero actual traps. Clean package26f67076 is NOT promoted:
    ordinary YouTube restarts after its own themeRefresh, reaches59.9945 s,
    then hits general guest-memory pressure and an infallible32 KiB allocation
    failure during Cairo SVG-font path building. The repeated trap headers
    are one intentional abort resumed repeatedly, not100 separate allocation
    failures. Focused CtrlQ45 has no actual caller return; private VM/capture
    are stopped and absence verified. Registry snapshot has92/512 occupied
    mappings,83 validated GC chunks and139217219 registered interval bytes;
    it excludes ordinary malloc and cannot identify the growing owner.
    Source review finds no proven Baseline or SVG ownership leak, so no
    speculative leak fix is applied. Current user disk/ISO remain verified
    normal-theme sqrt package0e385509, with preserved real profile and cold
    actualrc0. Full YouTube remains OPEN. Evidence and next measurements are
    in dev/HANDOVER.md and dev/notes/YOUTUBE-REPAIR-2026-10-23.md. All commits
    remain local.

49. **Bundled emoji font avoids whole-document SVG expansion** (2026-10-24).
    Ordinary U+1F534 (red circle), glyph2212 in the installed Noto Color Emoji,
    triggered initial layout of a14,079,812-byte SVG font document containing
    105,572 elements. Its64,695 use elements each clone a path, yielding88,599
    live paths; one complete allocation snapshot contains679,970,113 ordinary
    payload bytes. This establishes finite first-layout expansion, not a
    repeated-document ownership leak. All diagnostic AvailPool accounting is
    invalid and excluded. Enable the existing bundled TwemojiMozilla.ttf
    (1,699,232 bytes, COLRv0/CPAL0, no SVG) and scan GRE/fonts through nsIFile
    before finalizing MorphOS font families. The existing emoji preference
    already names Twemoji Mozilla. Actual-method regression passes60 scenarios
    and the old-source negative control fails. Full clean build2:51.32 and
    stage pass with1520 existing warnings; clean33 executable02a75fab.
    Native actual glyph-run inspection selects Twemoji for generic U+1F534
    through language preferences, and for an explicit family request; smoke
    and both native SFNT probes return actualrc0. Ordinary YouTube renders
    video with captured stereo sound but still stalls at59.9945s and later
    reports its own playback error. Full playback remains OPEN. Explicit
    Noto requests or emoji absent from Twemoji can still select the large
    system SVG font. Diagnostic changes and observers are excluded from the
    frozen production package. Clean33 is installed on the real32 GiB disk
    through runmorphos.sh; native browser/font hashes and all33 final ISO files
    match. Full cold no-profile startup preserves u7egpiic.default and its
    registry hash, uses normal/light UI, and returns actualrc0. Complete107911
    byte shutdown trace has zero traps and final cleanup. Integration VMs are
    off, temporary helpers excluded, full disk/ISO rollback retained. Final
    canonical ISO SHA256fda31419f3991dc3fa87dbdc6a37958ae44af935a2d2c71e4e8b748c919c085d.
    Evidence: dev/re-persistent/installed-clean33-results.json and
    dev/notes/YOUTUBE-REPAIR-2026-10-23.md. Full YouTube remains OPEN.
    All commits remain local.

# PowerFox Classic — next compile/link walls (audit)

Audit date 2026-10-16 (evening), while the M3 tree build was running. Method:

- Build graph parsed from `obj-morphos/**/backend.mk` (CPPSRCS + generated
  `Unified_cpp_*.cpp`), 4 028 scheduled sources; `.deps/*.o.pp` was used to tell
  which headers a *successfully compiled* TU already pulled in (2 369 objects).
- Every `#error` in `platform/` was evaluated with the real per-directory macro
  environment (`ACDEFINES` + `backend.mk` `DEFINES` + compiler predefines + a
  `-dM` dump of the libnix headers), `XP_MORPHOS=1`, `XP_UNIX=1`,
  `MOZ_WIDGET_MORPHOS=1`, no `XP_WIN/XP_MACOSX/XP_LINUX/ANDROID/GTK/QT`.
- libc symbols checked with `nm` over every `.a` in
  `toolchain/.pkg/gg/ppc-morphos/lib{,/libnix}` (18 659 defined symbols).

## Reachable #errors

### 1. `platform/js/src/wasm/WasmSignalHandlers.cpp:269` — CONFIRMED, fires today

- Guard: line 93 `#if !(defined(XP_DARWIN) && defined(__ppc__))`; arms at
  :95 `XP_WIN`, :115 `__OpenBSD__`, :147 `__linux__ || __sun`, :194 `__NetBSD__`,
  :222 `__DragonFly__ || __FreeBSD__ || __FreeBSD_kernel__`, :258 `XP_DARWIN`,
  `#else` :268 → `#error "Don't know how to read/write to the thread state via the mcontext_t."`
- Why it bites: `wasm/*.cpp` are unconditional sources (`js/src/moz.build:353-372`);
  `JS_CODEGEN_NONE` (`obj-morphos/js/src/js-confdefs.h:50`) does not exclude the
  file — it only turns `ContextToPC()` into `MOZ_CRASH()` (:348).
- Fix: extend the TenFourFox escape hatch at line 93
  (`#if !((defined(XP_DARWIN) && defined(__ppc__)) || defined(XP_MORPHOS))`), which
  removes the whole :93-1293 signal-handling region — including the `si_addr`
  and `CONTEXT` uses in the Unix arm — or add an `XP_MORPHOS` arm defining
  `PC_sig`/`RFP_sig`. If you take the skip, confirm the public entry points
  below :1293 still link.

### 2. `platform/js/src/ds/MemoryProtectionExceptionHandler.cpp:229/231` — CONFIRMED compile break (not an `#error`)

- Active arm `:13` `#elif defined(XP_UNIX) && !defined(XP_DARWIN)`; body uses
  `SEGV_ACCERR` (:229) and `siginfo_t::si_addr` (:231).
- libnix `<sys/signal.h>`: `siginfo_t` ends at
  `toolchain/.pkg/gg/include/sys/signal.h:199` and has only `si_code` (:178);
  there is no `SEGV_ACCERR`/`SEGV_MAPERR` anywhere in `include/` or
  `includestd/`.
- Fix: add `SEGV_ACCERR` (and an `si_addr` accessor) to `MorphOSCompat.h`, or
  guard the handler body with `XP_MORPHOS`. Same gap reaches
  `WasmSignalHandlers.cpp:1164` (`si_addr`) and `mozglue/linker/ElfLoader.cpp:1099`
  (`SEGV_ACCERR`, MOZ_LINKER off today).

### Checked and dead — verified, do not re-investigate

- `ipc/chromium/src/base/message_pump_libevent.cc:36` — `_EVENT_SIZEOF_SHORT`
  is 2 in `ipc/chromium/src/third_party/libevent/morphos/event2/event-config.h:431`.
- `ipc/chromium/src/third_party/libevent/evutil.c:419` — `_EVENT_SIZEOF_LONG_LONG`
  is 8 (`.../morphos/event2/event-config.h:421`), and `sendfile`/`arc4random` uses
  are inside `_EVENT_HAVE_SENDFILE`/`_EVENT_HAVE_ARC4RANDOM`, both `#undef` there
  (:197, :36) — libevent ships its own `arc4random.c`.
- `gfx/skia/.../SkPostConfig.h:26,48`, `SkEndian.h:24`, `SkImageInfo.h:91`,
  `SkColorPriv.h:120`, `GrTypes.h:290` — `SK_CPU_BENDIAN` is derived from
  `__powerpc__`/`__BIG_ENDIAN__` in `SkPreConfig.h:75-91`, and TU evidence exists
  (`gfx/2d/.deps/PathSkia.o.pp` etc.).
- `gfx/cairo/cairo/src/cairo-mutex-*.h`, `cairo-fixed-private.h` — dead: cairo
  sources compiled (`gfx/cairo/cairo/src/.deps/cairo-base85-stream.o.pp`).
- `media/libpng/pngconf.h:470+` — dead (`media/libpng/.deps/png*.o.pp`).
- `nsprpub/pr/include/{prtypes.h,md/_solaris.cfg,md/_win95.cfg}` — NSPR uses
  `md/_morphos.cfg` (`config/external/nspr/pr/moz.build:246`) and has built.
- `js/src/jit/{x86-shared,mips-shared,osxppc}/*.h` (`Assembler-ppc.h:357` trap
  word, `Architecture-*.h`) — only included under the matching `JS_CODEGEN_*`
  (`jit/CodeGenerator.h:20-31`); config is `JS_CODEGEN_NONE`. **Revisit only if a
  PPC codegen is switched on** — `osxppc/` will then need an `XP_MORPHOS` arm.
- `memory/build/mozmemory{,_wrap}.h` — includers are `#if defined(MOZ_MEMORY)`
  (`memory/mozalloc/mozalloc.cpp:16`, `dom/media/AudioCompactor.cpp:6`); MOZ_MEMORY is off.
- `gfx/src/X11Util.h:16` "Unknown toolkit" — includers are `#ifdef MOZ_X11`
  (`dom/ipc/ContentChild.cpp:143`), include of `cairo-xlib/win32/quartz.h` is
  `CAIRO_HAS_*_SURFACE`-guarded (`gfx/2d/DrawTargetCairo.cpp:27-40`).
- `gfx/gl/GLContextProviderImpl.h:7,11` — `IN_GL_CONTEXT_PROVIDER_H` and
  `GL_CONTEXT_PROVIDER_NAME` are set by `gfx/gl/GLContextProvider.h:26,30-67`
  (Null + EGL providers always exist).
- `dom/plugins/ipc/PluginSurfaceParent.h:13`, `xpcom/base/nsSetDllDirectory.h:10`,
  `xpcom/build/nsWindowsDllInterceptor.h:373,398,957` — Windows-only, included
  under `OS_WIN` (`dom/plugins/ipc/PluginInstanceParent.cpp:60-65`,
  `PluginInstanceChild.cpp:66`).
- Include-order / third-party noise: harfbuzz `hb-*.h` "Include <hb.h>",
  `xpcom/glue/nsTArray-inl.h:7`, `storage/Variant_inl.h:11`,
  `js/xpconnect/public/xpc_map_end.h:10,14`, `IndexedDatabaseInlines.h:10`,
  `ipc/chromium/.../arc4random.c`, libopus `kiss_fft_{arm,mips}*.h`,
  libjxl `*_cxx.h`, protobuf `*.pb.h` version checks, ICU `urename.h:56`,
  NSPR `prtypes.h:234,259,291,384`.
- Not scheduled at all (so their `#error`s cannot fire): `intl/icu/source/test*`,
  `gfx/angle/src/tests`, `js/src/jsapi-tests`, `nsprpub/pr/tests`,
  `storage/test`, `testing/**`, `tools/power`, `media/webrtc/**`,
  `netwerk/sctp/**`, `memory/mimalloc/**`, `python/psutil/**` (MOZ_WEBRTC, SCTP,
  MOZ_MEMORY off; test dirs not built).

## Platform dispatch chains (need an `XP_MORPHOS` arm)

1. **JS wasm signal handling** — `WasmSignalHandlers.cpp:93/269` (above). The
   :93 guard also covers :738,:747,:1142,:1144 (`MOZ_RELEASE_ASSERT`) and the
   Unix arm's `si_addr` use at :1164, so one edit there clears them all.
2. **`js/src/ds/MemoryProtectionExceptionHandler.cpp:218-260`** — the active
   `XP_UNIX && !XP_DARWIN` arm registers a `SIGSEGV` handler via the compat
   `sigaction()` (documented no-op) and relies on `mprotect()` (no-op): compiles
   only after the `SEGV_ACCERR`/`si_addr` gap is filled, then silently does
   nothing at runtime.
3. **widget layer — the next big wall.** `widget/moz.build:59-60` already selects
   `widget/morphos/`, but that directory contains only `nsLookAndFeel.cpp`
   (`widget/morphos/moz.build:15-17`, "milestone 4" comment at :6-9). Everything else
   (`nsWindow`/`nsIWidget`, `nsAppShell`, `nsScreen`, `nsClipboard`, `nsSound`,
   `nsPrintSettings`/`nsIDeviceContextSpec`, `nsIdleService`, `nsDragService`)
   must exist before libxul links. **Follow the `gfxPlatform.cpp:583-585` pattern
   (the `XP_MORPHOS` arm added there for `gfxPlatformMorphOS`) for each of these
   factories.**
4. **cubeb has no backend** — `media/libcubeb/src/moz.build:18-71` only wires
   ALSA/PULSE/JACK/SNDIO/SUN/Darwin/WINNT; `MOZ_ALSA`/`MOZ_PULSEAUDIO` are off
   (`config.status:179,363`), so `cubeb_init()`'s `init[]` array is empty
   (`src/cubeb.c:116-160`) → compiles, but audio is dead (`dom/media` GraphDriver).
   Needs `USE_AHI` + `cubeb_ahi.c` (AHI, per the "nsSound (AHI)" plan). Note this
   is a *silent* failure, not a build error — safe to defer past link.
5. **GTK/X11-only IPC handlers that abort if reached**:
   `dom/ipc/ContentParent.cpp:790` ("only makes sense on GTK platforms") and
   `:3485` (X11), `dom/plugins/ipc/PluginModuleParent.cpp:1443` (X11), `:2373`.
   Unreachable until a widget layer sends those messages; guard or ignore.
6. **Not walls (checked):** `ipc/glue/IPCMessageUtils.h:263` FileDescriptor abort
   is under `!OS_POSIX`, and `OS_POSIX` *is* defined (`-DOS_POSIX=1 -DOS_MORPHOS=1`
   in `obj-morphos/gfx/thebes/backend.mk`); `hal/moz.build:59-67` has an `else`
   fallback source set that covers MorphOS.
7. **Style note:** only ~15 files carry an `XP_MORPHOS` arm and *zero* files test
   `MOZ_WIDGET_MORPHOS`. Behaviour dispatch is being done with `XP_MORPHOS` next
   to the `XP_DARWIN`/`MOZ_WIDGET_GTK` arms — keep that, and remember that
   `MOZ_WIDGET_TOOLKIT == 'morphos'` is a *subst* only, useful in moz.build
   (`CONFIG['MOZ_WIDGET_TOOLKIT'] == 'morphos'`).

## libc gaps (used)

Headline: **no requested symbol is both missing and live**. Details:

- `SEGV_ACCERR` + `siginfo_t::si_addr` — the only *live* libc-level gaps found;
  see "Reachable #errors" #2 (`js/src/ds/MemoryProtectionExceptionHandler.cpp:229,231`,
  `js/src/wasm/WasmSignalHandlers.cpp:1164`). Add to `MorphOSCompat.h`.
- `arc4random` — libevent ships `ipc/chromium/src/third_party/libevent/arc4random.c`
  and both live call sites are under `_EVENT_HAVE_ARC4RANDOM` (undef on MorphOS);
  `xpcom/base/nsUUIDGenerator.cpp:134` is under `HAVE_ARC4RANDOM` (undefined) and
  falls back to `random()`, which libnix *does* provide. No action.
- `fallocate` — all hits are `mozilla::fallocate`
  (`netwerk/base/nsFileStreams.cpp:959`, `netwerk/cache/nsDiskCacheStreams.cpp:569`),
  implemented for `XP_UNIX` in `xpcom/glue/FileUtils.cpp:73-110` with
  `ftruncate`+write (libc `posix_fallocate` is *not* used; `HAVE_POSIX_FALLOCATE`
  is undefined). No action.
- **Shadowing caveat (real risk, not a compile error):** `nm` shows libc.a itself
  exports `mmap munmap mprotect madvise msync fsync pread pwrite utimes readlink
  flock ioctl sigaction sigprocmask getrlimit setrlimit putenv setenv unsetenv
  fork execve execv waitpid kill pipe socketpair poll sysconf getpagesize
  asprintf mkdtemp uname select`. Because the compat object is linked as a plain
  object (not an archive member), **its definitions win over libnix's**, so for
  `utimes` (documented no-op) the real DOS timestamp update is shadowed, and for
  `mmap` the anonymous-only shim shadows libnix's mmap (file-backed mappings fail
  with ENOSYS where libnix might have worked). Fix: hide the shim's `mmap`/
  `utimes` behind `#ifndef`/weak definitions, or drop the shims that libnix
  already implements *for real*, once each has been behaviour-checked in-guest.
- Genuinely missing and therefore shim-owned: `lockf`, `strerror_r`, `inet_pton`,
  `inet_ntop` (plus everything `MorphOSCompat.c` adds). Keep.
- Corrections to existing docs: `utime`, `utimes`, `random`, `initstate`,
  `setstate`, `mkdtemp`, `asprintf`, `putenv`, `fork`, `pipe`, `socketpair`,
  `sysconf`, `getpagesize`, `mkfifo`, `mknod`, `symlink`, `link`, `chown`,
  `lchown`, `chmod`, `access`, `statvfs`, `fstatvfs`, `realpath`, `glob`,
  `fnmatch`, `getopt_long`, `memmem`, `strdup/strndup`, `strlcpy/strlcat`,
  `getline/getdelim`, `clock_gettime`, `nanosleep`, `usleep`, `strftime`, `timegm`,
  `localtime_r/gmtime_r`, `setlocale`, `gethostname`, `sethostname`,
  `getservbyname`, `getprotobyname`, `crypt`, `getpwnam`, `getuid`, `mlock`,
  `msync`, `hsearch` **are all exported by libnix's own `libc.a`** —
  `PORTING-NOTES.md`'s "utime() absent from libnix" claim is wrong.

## libc gaps (unused/ignored)

Not provided by the SDK *and* with no live use in the MorphOS build. Evidence in
brackets; no action needed until the owning subsystem is enabled.

- `getifaddrs` / `freeifaddrs` / `if_nameindex` — only
  `media/webrtc/**` (MOZ_WEBRTC off), `netwerk/sctp/**` (not scheduled),
  `netwerk/system/linux/*`, `netwerk/wifi/nsWifiScannerFreeBSD.cpp`,
  `python/psutil/*` (not built).
- `sched_getaffinity`/`sched_setaffinity` — `xpcom/threads/nsThread.cpp:379` is
  inside `#ifdef HAVE_SCHED_SETAFFINITY` (undefined); the rest is Python-only.
- `sigaltstack` — only `mozglue/linker/ElfLoader.cpp:1036-1064` (`MOZ_LINKER` off).
- `sendfile` — only libevent, gated by `_EVENT_HAVE_SENDFILE` (undef) plus
  `__linux__`/`__FreeBSD__`/`__APPLE__`/`__sun`.
- `getrandom` — comments in `js/src/jsmath.cpp:717`, `memory/mimalloc/**`
  (MOZ_MEMORY off), `netwerk/sctp/**` (not built).
- `open_memstream` / `fmemopen` / `wordexp` / `qsort_r` / `hcreate_r` / `getsid` /
  `mincore` — zero live hits in scheduled code (`mincore` only in NSPR/Linux paths).
- `nl_langinfo`, `nl_langinfo_l`, `newlocale`, `uselocale`, `duplocale`,
  `freelocale`, `iconv`, `strptime` — the only non-guarded users are inside
  `intl/icu` (its own platform dispatch already handles the absence) or
  `#ifdef HAVE_*` blocks that are undefined here.
- `dbm` / `ndbm` — NSS is configured with `NSS_DISABLE_DBM`.
- `fallocate` (the libc symbol) — see above, `mozilla::fallocate` replaces it.
- `mlock`/`munlock`/`mlockall` — actually provided by libc.a; listed here only to
  say "no shim needed".

Advisory: this audit proves *compile-time* reachability only. The runtime
behaviour of the compat stubs (`sigaction` no-op, `mprotect` no-op, TCP-pair
`pipe()`, `flock()` in-process-only) is already documented in
`MORPHOS-COMPAT-INTEGRATION.md` and remains the L4 agenda.

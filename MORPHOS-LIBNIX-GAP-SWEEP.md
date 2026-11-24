# MorphOS libnix gap sweep — PowerFox Classic / UXP `platform/`

Date: 2026-10-16. Tree: `dev/ports/powerfox-classic/platform` @ 4c3877e (read-only).
Method: ripgrep over C/C++/ObjC sources; link-only probes under `/tmp/opencode` with
`ppc-morphos-gcc` 15.2 (`-noixemul`); `ppc-morphos-nm` over the SDK archives and over the
already-built NSPR objects (`obj-morphos/config/external/nspr`). No tree builds, no tree edits.

---

## 0. Headline correction: there are two libcs, and "present" was measured on the wrong one

The SDK ships two flavours:

| artifact | what it is | defines |
|---|---|---|
| `ppc-morphos/lib/libc.a` (root, 854 KB) | the **auto/ixemul** libc | `flock`, `getpagesize`, `mmap`, `msync`, `select`, `poll`, `writev`, `pread/pwrite`, `sysconf`, `sigaction`, `getrlimit`, … (all the classic POSIX extras) |
| `ppc-morphos/lib/libnix/libc.a` (580 KB, 445 T syms) | the **libnix** libc used by `-noixemul` | stdio/malloc/string/time/unistd subset — **none of the above** |

`-noixemul` makes the driver pass `-mclib=libnix`, which reaches `collect2` as
`--flavor=libnix`, and the link line puts `…/lib/libnix` **before** `…/lib`. The root
`libc.a` is therefore never consulted for an unresolved symbol: a probe calling
`flock()` with `-noixemul` fails with ``undefined reference to `flock`` even though
`lib/libc.a` defines it.

Consequences for the port lab's "known facts" (all re-verified with fresh probes):

* **present in libnix** (probe-OK): `mkstemp`, `ftruncate`/`ftruncate64`, `truncate`, `lseek`/`lseek64`,
  `fcntl`, `open/close/read/write`, `stat/fstat/lstat/stat64`, `chmod`, `fchmod`, `fchown`, `umask`,
  `getcwd/chdir`, `opendir/readdir`, `dirname/basename`, `dup/dup2`, `nanosleep/usleep`,
  `gettimeofday`, `clock_gettime/res`, `localtime_r/gmtime_r/timegm/strftime/mktime`,
  `strtok_r`, `strlcpy/strlcat`, `memmem`, `getline/getdelim`, `asprintf/vasprintf`,
  `dlopen/dlsym` (`libnix/libdl.a`), `signal/raise`, `pathconf/fpathconf`,
  `pthread_*` and `sched_yield` and `sem_*` incl. `sem_open` (`libnix/libpthread.a`, needs `-lpthread`).
* **actually absent under `-noixemul`** (they were ixemul-libc facts): `flock`, `getpagesize`,
  `writev/readv`, `pread/pwrite`, `fsync`, `fdatasync`, `readlink`, `symlink`, `realpath`, `utimes`,
  `ioctl`, `select`, `poll`, `socketpair`, `sigaction`, `sigprocmask`, `sigwait/sigtimedwait`,
  `getrlimit/setrlimit`, `getrusage`, `mmap/munmap/msync`, `madvise/posix_madvise`, `mprotect`,
  `shm_open`, `fork/vfork/exec*/waitpid`, `pipe`, `kill`, `alarm/setitimer`, `tzset`, `putenv`,
  `uname`, `environ` (not even defined), `lchown`, `statvfs`, `dirfd/fdopendir`, `lockf`, `sendfile`.
* **sockets are fine**: `socket/connect/accept/bind/listen/setsockopt/recvfrom/sendto`
  and `gethostbyname/getservbyname/inet_addr/gethostname` resolve from **`libaboxstubs.a`**
  (auto stubs onto `bsdsocket.library`; `SocketBase` comes from `libauto.a`). Also there:
  `WaitSelect`, `IoctlSocket`, `GetSocketEvents`, `ObtainSocket`, `ReleaseSocket`, `Errno`.
  Missing even there: `select()`, `poll()`, `socketpair()`.
* SDK headers for the `-noixemul` search path are `includestd/` (it shadows `include/`):
  `includestd/poll.h` and `includestd/sys/poll.h` are **comment-only stubs**
  ("libnix has no poll implementation currently"), `includestd/unistd.h:123` declares
  `sysconf` as `/* not yet */` and has **no `_SC_*` constants**, and
  `includestd/sys/mman.h` has `mmap/munmap/msync` declarations and `MAP_*`/`MADV_*`/`PROT_*`
  but **no `MAP_FAILED`, no `MS_*`**. `includestd/sys/fcntl.h:137/151` already
  exposes `F_GETLK/F_SETLK/F_SETLKW` + `F_RDLCK/F_WRLCK/F_UNLCK` (lab-patched `#if 1`,
  with a note that fcntl record locking is still unimplemented), and
  `includestd/sys/fcntl.h:176-195` defines `LOCK_SH/EX/NB/UN` and declares `flock()`
  (only under `#ifndef _POSIX_SOURCE`), but no archive in the libnix flavour defines the symbol.

Archive evidence (from `nm` over all SDK archives):

```
flock        => lib/libc.a (ixemul only)          getpagesize => lib/libc.a (ixemul only)
writev/pread => lib/libc.a (ixemul only)          mmap/msync  => lib/libc.a (ixemul only)
socket       => libaboxstubs.a, root libc.a       WaitSelect  => libaboxstubs.a
sem_open     => libnix/libpthread.a               pthread_*   => libnix/libpthread.a
```

---

## 1. Category sweep — hits, key locations, verdict

Legend for verdicts: **(a)** fine as-is · **(b)** central shim (one compat header + .c) ·
**(c)** targeted per-file patch · **(d)** disable/alternate feature for MorphOS ·
**(e)** runtime gap to document (links with stubs, will not work yet) · **(f)** tests / not built → ignore.

"hits" = matching lines in code (comments excluded where a line is comment-only);
"built*" = in a directory that is in the current build graph (mozbuild Makefiles; `nsprpub` included,
tests/gtests/psutil/generated lexers excluded, NSS compiled separately and **not** counted here).
The counts are from an automated pass; treat them as ±few.

### 1.1 `sysconf()` and `_SC_*` constants — 54 / 19 built* (plus 67 / 23 for the constants)
Real constants used by built code: `_SC_PAGESIZE`, `_SC_PAGE_SIZE`, `_SC_NPROCESSORS_ONLN`,
`_SC_NPROCESSORS_CONF`, `_SC_CLK_TCK`, `_SC_OPEN_MAX`, `_SC_CHILD_MAX`, `_SC_STREAM_MAX`,
`_SC_PHYS_PAGES`. (The odd ones — `_SC_BAD_SERIALIZED_DATA`, `_SC_TO_UI`, … — are generated
lexer tables in `gfx/skia`, `gfx/angle`, `security/nss/cmd/*`; false positives.)

Key compiled locations:
* `js/src/jsgc.cpp:3075` — `sysconf(_SC_NPROCESSORS_ONLN)` on the non-Windows path, unguarded. **Compile wall** (`_SC_` unknown, `sysconf` link-missing).
* `mozglue/misc/TimeStamp_posix.cpp:263` — `sysconf(_SC_CLK_TCK)`, unguarded.
* `ipc/glue/SharedMemory_posix.cpp:32` — `sysconf(_SC_PAGESIZE)` (file is built: `ipc/glue/moz.build` non-Win/Mac branch).
* `db/sqlite3/src/sqlite3.c:43127` — fallback page size (see 1.2).
* `media/ffvpx/libavutil/cpu.c:243-245` — active because `MOZ_FFVPX=1` in `obj-morphos/mozilla-config.h` and the selected `media/ffvpx/config_unix32.h:331` sets `HAVE_SYSCONF 1`.
* `nsprpub/pr/src/misc/prsystem.c:258/264/288`, `nsprpub/pr/src/md/prosdep.c:39/41`, `nsprpub/pr/src/io/prfile.c:393`, `nsprpub/pr/src/pthreads/ptio.c:5070` — NSPR (M2 objects exist; `ptio.o` proves a link dependency on `getrlimit`, see §4).
* Guarded off (no action): `gfx/harfbuzz/src/hb-blob.cc:421` (`HAVE_SYSCONF` not in `mozilla-config.h`), `media/libvpx/.../systemdependent.c:41` and `media/libdav1d/src/src/cpu.c:108` (`_SC_` guard evaluates to 0), `security/nss/lib/freebl/unix_rand.c:184-190/245` (only SCO/BSD/Darwin branches).
* Not built: `memory/mozjemalloc`, `memory/mimalloc`.

**Verdict (b)** + NSPR already partially hard-codes (E) → **central shim**: implement
`sysconf()` returning the fixed values (`PAGESIZE`=4096, `CLK_TCK`=100 or the timer tick,
`OPEN_MAX`=256, `NPROCESSORS_ONLN/CONF`=1, `CHILD_MAX/STREAM_MAX/PHYS_PAGES` sensible constants)
and define the `_SC_*` macros in the force-included compat header.

### 1.2 `getpagesize()` — 32 / 11 built*
* `db/sqlite3/src/sqlite3.c:43125` — reached via `#elif defined(_BSD_SOURCE)`. The MorphOS branch was added at **`db/sqlite3/src/moz.build:42-44`** with the comment "libnix has getpagesize()" — **the comment is wrong** (see §0); without a shim sqlite will link against a non-existent `getpagesize`.
* `xpcom/base/nsMemoryReporterManager.cpp:197-202` (klibc-style reporters — only used on other kernels), `nsprpub/pr/src/md/prosdep.c:32` (already patched by the NSPR bring-up to a fixed 4096), `nsprpub/pr/src/malloc/prmalloc.c:440` (NSPR internal test allocator), `db/sqlite3/src/sqlite3.c` also has a `sysconf` fallback.
* **Verdict (b)**: `getpagesize() { return 4096; }` in the shim (keeps the sqlite `_BSD_SOURCE` define valid).

### 1.3 `mmap` family (`mmap/munmap/msync` + `<sys/mman.h>`) — 225 / 39 built*
* `js/src/gc/Memory.cpp:428/462/497-512` (`mmap`), `:687-691` (`madvise`/`posix_madvise` DONTNEED) — **core JS GC allocator, unguarded on `XP_UNIX`**. The whole file is compiled for MorphOS.
* `mfbt/Poison.cpp:125` (`munmap`), `:132-134` (`madvise`), `:118+` (mmap) — the port already special-cases `XP_MORPHOS` for page size (`:145`) and `MAP_FAILED` (`:153-158`), but the calls themselves have no backing symbols.
* `xpcom/glue/FileUtils.cpp:316/321` (`ScopedMMap`), `modules/libjar/nsZipArchive.cpp:696-698` (madvise WILLNEED), `memory/volatile/VolatileBufferOSX.cpp:154` (OSX-only).
* `ipc/glue/SharedMemory_posix.cpp:26` (`mprotect`), also `:32` sysconf.
* `mfbt/TaggedAnonymousMemory.h:49` inline `mmap` wrapper (included widely).
* NSPR `pr/src/md/unix/unix.c:2954/2973` (cast already fixed in the bring-up patch; symbol still missing).

**Verdict (b)**: shim `mmap/mprotect/munmap/msync` (anonymous → `AllocVec`-backed, aligned to 4 KiB;
file-backed → read the file into the buffer; `mprotect` → no-op success; `msync` → no-op success),
`madvise/posix_madvise` → 0, `MAP_FAILED` macro. Handle `PROT_NONE` reservations and `MAP_FIXED`
as "best effort" (JS will fall back if the address is not honoured — verify in-guest).

### 1.4 `F_SETLK/F_GETLK/F_WRLCK/F_UNLCK` record locking — 126 / 78 built*
* `db/sqlite3/src/sqlite3.c:40565` `unixLock()` (fcntl-based locking; also `unixFcntlExternalReader()` at `:43240`, `lockTrace()` at `:39676`), and the WAL/shared-memory code at `:43553+`.
* `security/nss/lib/sqlite/sqlite3.c` has the same code (NSS's copy, built by NSS's own makefiles, not yet built).
* `toolkit/profile/nsProfileLock.cpp:214-235` — fcntl `F_WRLCK`/`F_GETLK`/`F_SETLK` profile lock. This is what prevents a second browser instance; it is **not optional** for daily use.
* NSPR `pr/src/md/unix/unix.c:3372-3392` (fcntl path) and `:3430-3454` (flock path, compiled because `HAVE_BSD_FLOCK=True` is set for MorphOS in `config/external/nspr/pr/moz.build:71`).
* `dom/system/OSFileConstants.cpp:508-512` — only exports the constants to JS; fine now that the header exposes them.

**Verdict (b) + (e)**: implement `flock()` and `fcntl(F_SETLK/F_SETLKW/F_GETLK)` in the shim over
`dos.library` `Lock()/UnLock()` (whole-file locks; get the path from the fd via the libnix
`__get_handle`/`__amigapath` helpers or keep a fd→name table filled by the shim), then it works for
sqlite, NSPR and the profile lock at once. Until the DOS-lock shim exists, runtime effect:
sqlite locking fails (DBs opened read-only-ish), profile lock fails (must patch
`nsProfileLock` to degrade to "no lock in use" or accept multiple instances). Document as runtime gap.

### 1.5 `getaddrinfo / inet_pton / inet_ntop / getnameinfo` — 349 / 32 built*
* `netwerk/dns/DNS.cpp:19/27/38` — `socklen_t` + `getnameinfo`, built via `netwerk/dns/moz.build` `UNIFIED_SOURCES`. Since `includestd/sys/socket.h` has no `socklen_t` and `includestd/netdb.h`/`arpa/inet.h` have no declarations, this is a **hard compile wall** when netwerk reaches M5.
* `nsprpub/pr/src/misc/prnetdb.c:337/1954` — guarded by NSPR's IPv6/`_PR_HAVE_GETADDRINFO` config; **not** referenced by the built NSPR objects (good).
* `nsprpub/pr/src/io/pripv6.c` — the IPv6 plugin layer; guarded.
* `nsprpub/pr/src/misc/prsystem.c` gethostname path is used (available via `libaboxstubs.a`).
* Everything else is `ipc/chromium/src/third_party/libevent` (not built — only `ipc/chromium/atomics` and `src/third_party` are in the graph), `media/webrtc`/`media/mtransport` (not built), `python/psutil` (not built).

**Verdict (c) + (d)**: add an `XP_MORPHOS` branch in `netwerk/dns/DNS.cpp` using NSPR's
`PR_GetAddrInfoByName`/`PR_NetAddrToString`-class helpers (IPv4 only), and keep IPv6 off.
`getaddrinfo/inet_pton/inet_ntop` shims are optional; don't build them expecting IPv6.

### 1.6 `poll / <poll.h> / sigwait / sigtimedwait / socketpair` — 86 / 55 built*
* `nsprpub/pr/src/pthreads/ptio.c:626/677` — **`poll()` is used unconditionally** by the I/O continuation layer (`struct pollfd` is NSPR's own, `pr/include/md/_unixos.h:522`, which is why it compiled); the built `ptio.o` references it (see §3). The bring-up patch comment ("select() is used directly; there is no poll() in libnix", `morphos-bringup.patch:245`) does not match the object.
* `nsprpub/pr/src/pthreads/ptthread.c:1419/1427/1488` — `sigwait/sigtimedwait` are already skipped for `MORPHOS` by the patch (`MORPHOS` in the `#if !defined(...)` list); O.K.
* `nsprpub/pr/src/md/unix/unix.c:1241` — `socketpair()` (PR socket-pair emulation) — no symbol; runtime gap.
* `ldap/c-sdk` (not built) and `media/libcubeb` backends (none selected for MorphOS — no ALSA/Pulse/JACK/SNDIO) → ignore.
* Header trap: `#include <poll.h>` or `<sys/poll.h>` resolves to the comment-only `includestd` stub, so new code cannot even see `struct pollfd`/`POLLIN`.

**Verdict (b) + (e)**: implement `poll()` (and `select()` for completeness) in the shim over
`bsdsocket.library` **`WaitSelect()`** (available via `libaboxstubs.a`). Sockets work; non-socket fds
(files) should report "always ready". `socketpair()` → stub `ENOSYS` (NSPR PR socket pairs are only
used by `PR_CreatePipe`-style code paths).

### 1.7 `fork / vfork / exec* / waitpid` (non-platform code) — 123 / 16 built*
* `toolkit/xre/nsUpdateDriver.cpp:598/829/835` (`execv`) and `toolkit/xre/nsAppRunner.cpp:1509` (restart) — XP_UNIX path, compiled.
* `nsprpub/pr/src/md/unix/uxproces.c:241/315/318` (`fork/execve/execv`, plus `waitpid`, `kill`) — compiled (M2 object exists).
* `xpcom/threads/nsProcessCommon.cpp` — the `posix_spawn` block at `:521+` is macOS-only (`#elif defined(XP_MACOSX)…`), the XP_UNIX `fork/exec` path is the one that will be used.
* `toolkit/mozapps/update/updater/updater.cpp:2093/2934`, `widget/GfxInfoX11.cpp`, `glxtest.cpp` — X11 files are not built for the MorphOS toolkit.
* `nsprpub/pr/tests/*` — tests.

**Verdict (d)/(e)**: provide link stubs (`fork/execv/execvp/execve/waitpid/kill` → `errno=ENOSYS; return -1`)
so NSPR and xpcom link; subprocess features (external protocol handlers, updater, `nsIProcess`)
are runtime-dead until a `system()`-based fallback is written. Note in PORTING-NOTES.

### 1.8 `getrlimit/setrlimit / sigaction / sigprocmask / getrusage / sysctl / kqueue / epoll` — 192 / 84 built*
* `toolkit/profile/nsProfileLock.cpp:115-117/378-381` — sigaction-based lock cleanup for SIGHUP/INT/QUIT.
* `toolkit/xre/nsSigHandlers.cpp:282-307` — `sigaction(SIGFPE)` and `setrlimit(RLIMIT_AS)` (crash handler).
* `xpcom/base/nsDumpUtils.cpp:147-159` — sigaction for dump signals.
* `xpcom/base/nsMemoryReporterManager.cpp:1196/1250/1274` — `getrusage(RUSAGE_SELF)`.
* `netwerk/base/nsSocketTransportService2.cpp:1389-1409` — `getrlimit/setrlimit(RLIMIT_NOFILE)`.
* NSPR `pr/src/md/unix/unix.c:2091/2826-2858` (sigaction for SIGALRM/SIGSEGV/SIGABRT/SIGBUS), `ptio.c:5070` (`getrlimit` in `PR_GetSysfdTableMax`), `ptthread.c:1245-1267` (sigaction SIGUSR1/2).
* `gfx/cairo/libpixman/src/pixman-ppc.c:127-139` — signal-based VMX probe, only if `DEFINES['USE_VMX']` is set for ppc (check `gfx/cairo/libpixman/src/moz.build` when ppc-specific defines are added — if enabled, this needs sigaction or a compile-time VMX decision).
* `js/src/wasm/WasmSignalHandlers.cpp`, `js/src/ds/MemoryProtectionExceptionHandler.cpp` — Wasm is off in this tree; verify no compile-time use.
* `sysctl/kqueue/epoll` (643 hits): `xpcom/base/nsSystemInfo.cpp:48`, `nsMemoryReporterManager.cpp:180/225`, `nsprpub/pr/src/misc/prsystem.c:214/312` are all inside `XP_MACOSX`/BSD guards; `netwerk/sctp` and `ipc/chromium` libevent are not built; `python/psutil` not built. **Verdict (f)/(a)** — nothing to do.

**Verdict (b)+(e)**: shim with *stub* `sigaction` (set a bitmask no-op, return 0), `sigprocmask`,
`sigemptyset/sigfillset/sigaddset/sigdelset`, `getrlimit/setrlimit` (return `-1/ENOSYS` or a static table),
`getrusage` (zero-filled `rusage`), `alarm/setitimer` (no-op). Signal-dependent behaviour
(crash reporter, profile-lock signal cleanup, NSPR's SIGUSR magic) is then inert — document per-subsystem.
`nsSigHandlers`/`nsDumpUtils` should also be disabled via their configure knobs if available
(`--disable-crashreporter`-style) to avoid pretending signals work.

### 1.9 `shm_open / sem_open / posix_spawn / sendfile / splice / accept4` — 173 / 85 built*
* `sem_open/sem_init/sem_wait…` — **available** (`libnix/libpthread.a`), used by NSPR `ptsynch.c:869` → just make sure `-lpthread` is in the final link.
* `shm_open` — sqlite WAL code (`db/sqlite3/src/sqlite3.c:43553+`) and NSPR `uxshm.c:331` (guarded by NSPR's SHM config; not referenced by built objects). Link stub needed for sqlite; runtime: WAL/shared memory disabled → ensure journal fallback.
* `posix_spawn` — `xpcom/threads/nsProcessCommon.cpp:521+`, macOS-only path → not compiled.
* `sendfile` — `ptio.c:59-61` Solaris-guarded; no reference in built NSPR objects. `splice` hits are STL `splice()` in layout/graphite2; `accept4` only in libevent (not built).
* **Verdict**: (b) `shm_open` stub (or tmpfile implementation), (f) for the rest.

---

## 2. Availability table requested in the brief

| symbol | libnix `-noixemul` | note / where it does exist |
|---|---|---|
| `pread`, `pwrite` | **absent** | root `lib/libc.a` (ixemul) only; sqlite/NSPR use lseek fallbacks if `HAVE_PREAD` undefined |
| `ftruncate` (+`64`) | **present** | also `truncate` |
| `fsync` | **absent** | referenced by `ptio.o`, `unix.o` |
| `fdatasync` | **absent** (nowhere) | not referenced by built objects |
| `readlink`, `symlink` | **absent** | |
| `getcwd`, `chdir` | **present** | |
| `mkstemp` | **present** | |
| `realpath` | **absent** | |
| `utimes` | **absent** | |
| `ioctl` | **absent** | needed by NSPR (`FIONREAD`, `FIOSNBIO`): shim can route `FIONREAD` to `IoctlSocket()` |
| `select` | **absent** | implement over `WaitSelect()` |
| `getrusage` | **absent** | |
| `sigaction` (+`sigprocmask`) | **absent** | `sigemptyset/sigaddset` also absent (but `sigsetjmp/siglongjmp` present) |
| `getrlimit/setrlimit` | **absent** | |
| extras verified present | `write/read`, `lseek64`, `stat64/lstat64`, `clock_gettime/nanosleep`, `dlopen` (`libdl`), `pthread_*`+`sched_yield` (`-lpthread`), `sem_*` incl. `sem_open` | |
| extras verified absent | `writev/readv`, `mmap/munmap/msync/mprotect`, `madvise/posix_madvise`, `flock`, `getpagesize`, `sysconf`, `pipe`, `kill`, `environ`(!!), `putenv`, `uname`, `lchown`, `tzset` | `environ` undefined anywhere in the archives → NSPR `prenv.c`/`uxproces.c` need it from the shim |

---

## 3. NSPR (M2) remaining link gaps — proven from the built objects

`nm` over `obj-morphos/config/external/nspr/**/*.o`, intersected with the libnix symbol set:

| object | undefined symbols with no libnix definition |
|---|---|
| `unix.o` | `flock`, `sigaction`, `mmap`, `munmap`, `msync` |
| `ptio.o` | `writev`, `fsync`, `ioctl`, `poll`, `getrlimit`, `setrlimit`, `pipe` |
| `uxproces.o` | `fork`, `execv`, `execve`, `waitpid`, `kill`, `environ` |
| `ptthread.o` | `sigaction` |
| `prenv.o` | `environ` (and `putenv` appears among NSPR's undefined refs) |

So the NSPR build is complete but **cannot link yet**; all of these are covered by the central shim
except the deliberate process stubs. Also note `config/external/nspr/pr/moz.build:67-73` sets
`HAVE_BSD_FLOCK=True` with a comment "libnix provides flock() (no fcntl record locking)"; if the
DOS-lock-backed `flock()` is added to the shim this stays correct, otherwise switch to
`HAVE_FCNTL_FILE_LOCKING` once the fcntl lock emulation exists.

---

## 4. Pre-fix checklist (ordered by build impact)

1. **Create the compat shim** (suggested: `morphos-compat/morphos-compat.h` + `.c`, force-included
   from the MorphOS branch of `old-configure.in` with `-include`; `.c` wired into e.g. `mozglue` or
   `widget/morphos`): `sysconf` + `_SC_*`, `getpagesize`, `mmap/munmap/msync/mprotect`, `madvise/posix_madvise`,
   `MAP_FAILED`/`MS_*`, `environ`/`putenv`. This removes the first hard compile walls in
   `js/src/jsgc.cpp:3075`, `js/src/gc/Memory.cpp`, `mozglue/misc/TimeStamp_posix.cpp:263`,
   `ipc/glue/SharedMemory_posix.cpp`, `mfbt/Poison.cpp` and fixes the incorrect sqlite assumption
   in `db/sqlite3/src/moz.build:42-44`.
2. **Add the NSPR link shims** (§3): `poll` (via `WaitSelect`), `writev`, `fsync`, `ioctl`
   (`FIONREAD`→`IoctlSocket`), `getrlimit/setrlimit`, `pipe` (stub), `flock`+fcntl locks,
   `mmap/munmap/msync` (from 1), `sigaction/sigemptyset/sigaddset`, `fork/exec*/waitpid/kill`
   (stubs), `putenv`/`uname`. After this, `libnspr4.a.desc` can link and M2→M3 continues.
3. **Record-lock emulation over `dos.library`** (`flock` + `fcntl F_SETLK/F_GETLK`): unlocks
   `toolkit/profile/nsProfileLock.cpp:214-235` (single-instance) and sqlite
   (`db/sqlite3/src/sqlite3.c:40565`); avoids having to patch both.
4. **Signal stubs** (`sigaction` family) so `toolkit/xre/nsSigHandlers.cpp:282-307`,
   `xpcom/base/nsDumpUtils.cpp:147-159`, `nss`-adjacent code, NSPR `unix.c:2826-2858` link;
   then optionally compile those features out.
5. **Page-size consumers that are guarded by config**: do nothing for harfbuzz
   (`HAVE_SYSCONF` off), libvpx/libdav1d (`_SC_` guard off); `media/ffvpx` is enabled
   (`MOZ_FFVPX=1`, `config_unix32.h` sets `HAVE_SYSCONF/HAVE_MMAP`) — the shim covers it, or add
   `--disable-ffvpx` to `.mozconfig` until later.
6. **Poll-header trap**: any code including `<poll.h>` gets the empty `includestd` stub — do not add
   new poll users; `netwerk/system/linux` and `ldap/c-sdk` hits are not built.
7. **DNS/IPv6**: patch `netwerk/dns/DNS.cpp` with an `XP_MORPHOS` branch (NSPR PR_* helpers) before
   netwerk links; keep IPv6 disabled; `getaddrinfo/inet_pton/inet_ntop` shims can wait.
8. **Process-dependent code**: `nsUpdateDriver.cpp:598/829/835`, `nsAppRunner.cpp:1509`,
   `nsProcessCommon` XP_UNIX path, `updater` — stubs from item 2 make them link; mark as
   non-functional in PORTING-NOTES (external handlers/updates deferred).
9. **Update the notes**: PORTING-NOTES "libnix has flock" and `db/sqlite3/src/moz.build` comment
   are wrong (§0); NSPR `ptio.c` does need `poll()` despite the patch comment.
10. Ignore (f): `python/psutil`, gtest death tests, `js/src/shell*`, `media/webrtc`, `media/mtransport`,
    `media/libstagefright`, `netwerk/sctp`, `ldap/c-sdk`, `mozglue/linker`, `memory/mozjemalloc`,
    `memory/mimalloc`, `ipc/chromium/src/base`, `ipc/chromium/.../libevent`, `tools/power/rapl.cpp`,
    `xpcom/build/mach_override.c`, generated lexers.

---

## 5. In-guest checks later (runtime gaps that compile+link but need behaviour work)

* `poll/select` via `WaitSelect`: sockets only; check FD_SETSIZE, timeouts, EINTR, and behaviour for
  file descriptors (report ready) — NSPR's I/O loops (`ptio.c`) lean on exact semantics.
* `mmap` emulation: JS GC `Memory.cpp` reservation path (`PROT_NONE`/`MAP_FIXED` best-effort),
  decommit via `madvise DONTNEED`, `mfbt/Poison` alignment, `xz`/`jar` read-ahead madvise no-ops.
* `fcntl/flock` DOS-lock emulation: profile lock, sqlite DB locking/`SQLITE_BUSY` behaviour,
  second-instance detection.
* sqlite WAL: `shm_open` stub → force journal mode; verify Places/indexedDB still work.
* Fake `getrusage`/`sysconf` numbers: memory reporter output, `PR_GetNumberOfProcessors`
  (already pinned to 1), timer tick `_SC_CLK_TCK` used by `TimeStamp`/`LoadMonitor`.
* Signals absent: crash handler inert, profile-lock signal cleanup inert, NSPR thread suspend path
  (already `MORPHOS`-skipped) — check no thread hangs.
* Subprocesses (`nsProcess`, updater, external handlers) fail with `ENOSYS`.
* `pixman-ppc` VMX probe if `USE_VMX` ever gets enabled for ppc (signal-based today).

---

## 6. Method notes

* Probes: `/tmp/opencode/probe*.sh` (asm-level `bl` references + C calls) linked with
  `ppc-morphos-gcc -noixemul` (and `-lpthread` where noted); `nm` over
  `gg/ppc-morphos/lib/**/*.a` and the M2 NSPR objects.
* Hit counts: `rg` (patterns per §1) filtered to non-comment lines; "built*" approximated by the
  current mozbuild directory graph in `obj-morphos` (all `Makefile` dirs) plus `nsprpub/`,
  minus tests/gtests/psutil/generated lexers; NSS counts as source-visible but is compiled by
  NSS's own build (not in the mozbuild graph), so NSS-only files do not inflate "built".
* Verdict classes used in §1: (a) present/fine, (b) central shim, (c) per-file patch,
  (d) disable/alternate path, (e) runtime gap, (f) tests/not built.

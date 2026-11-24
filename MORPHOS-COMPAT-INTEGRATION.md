# MorphOS libnix compat layer — integration

`platform/mfbt/MorphOSCompat.h` + `platform/mfbt/MorphOSCompat.c`: the central
libnix shim for the PowerFox Classic port. It provides the POSIX functions
libnix (`-noixemul`) is missing so that the link-time gaps recorded in
`MORPHOS-LIBNIX-GAP-SWEEP.md` (§0, §2, §3) stop blocking, while keeping every
deliberate lie visible and documented.

Two files, no other change to the tree beyond the three edits below.

---

## (a) `platform/mfbt/moz.build`

Add the header to the export list (this is what makes the force-include path
resolve: `mozilla-config.h` is included with `-include` from every compile and
`$(DIST)/include` is on every compile line, so the header must land in
`$(DIST)/include/mozilla/` — that is what `EXPORTS.mozilla` does):

```python
EXPORTS.mozilla = [
    ...
    'MemoryReporting.h',
    'MorphOSCompat.h',          # <- add (alphabetical, before 'Move.h')
    'Move.h',
    ...
]
```

Add the source. List it unconditionally: the whole file is
`#if defined(XP_MORPHOS)`-guarded, so on every other platform it compiles to
an empty object.

```python
SOURCES += mfbt_nonunified_src_cppsrcs   # existing line, ~line 124

SOURCES += [
    # MorphOS/libnix POSIX compat layer (XP_MORPHOS-guarded: empty object
    # elsewhere).  Kept out of UNIFIED_SOURCES on purpose -- it is plain C
    # with file-static state.
    'MorphOSCompat.c',
]
```

Nothing else: no `DEFINES`, no `LOCAL_INCLUDES`, no new directory, no
configure change. (`-fpermissive` and `-D_NO_PPCINLINE` are already in the
port's flags; the compat layer relies on both, plus `-lpthread`, which is
already in `OS_LDFLAGS`.)

## (b) `platform/mozilla-config.h.in`

Inside the existing `#if defined(XP_MORPHOS)` block at the end of the file,
after the `MAP_FAILED` definition:

```c
#if defined(XP_MORPHOS)
/* libnix lacks MAP_FAILED and prototypes mmap()/munmap()/madvise() with
 * caddr_t arguments (void* call sites are handled with -fpermissive). */
# ifndef MAP_FAILED
#  define MAP_FAILED ((void *)-1)
# endif
/* libnix compat layer: sysconf()+_SC_*, mmap family, pread/pwrite,
 * readv/writev, flock, ioctl, getrlimit/setrlimit, signal and process
 * stubs, poll.  Declarations and behaviour: mfbt/MorphOSCompat.h/.c. */
# if !defined(__ASSEMBLER__)
#  include "mozilla/MorphOSCompat.h"
# endif
#endif
```

The `__ASSEMBLER__` guard mirrors the `mozilla/Char16.h` include higher up in
the same file: `ASFLAGS` also carries `-include mozilla-config.h`, and the
libnix headers must not be dragged into assembly preprocessing.

After both edits, `mozilla-config.h` regenerates automatically (it is newer
than `.in`), the header is exported by `mfbt`, and every translation unit in
the tree declares the shim.

## (c) Caveats

### What is real, what is not

| function | status |
|---|---|
| `sysconf`, `getpagesize` | real, fixed values (`PAGESIZE`=4096, 1 CPU, `CLK_TCK`=100, `OPEN_MAX`=256); any other name → `-1`/`EINVAL` |
| `mmap`/`munmap` | real for anonymous mappings (AllocVec + page-aligned view, registry of 512 live mappings) |
| `mprotect`, `madvise`, `msync` | no-op success |
| `fsync` | no-op success |
| `pread`/`pwrite` | real, lseek window under a global mutex |
| `readv`/`writev` | real loops over `read`/`write` |
| `flock` | real in-process arbitration (mutex + condvar, conflicts keyed on `(st_dev, st_ino)`) |
| `ioctl` | `FIONBIO`/`FIONREAD` only, socket fds only, via `IoctlSocket()`; else `ENOTTY` |
| `sigaction`/`sigprocmask` | no-op success (report `SIG_DFL`/empty mask) |
| `getrlimit`/`setrlimit` | fixed answers / no-op success |
| `fork`, `execve`, `execv`, `waitpid`, `kill` | `-1`/`ENOSYS` (`kill(0,0)` and `kill(getpid(),0)` succeed) |
| `environ`, `putenv`, `setenv`, `unsetenv` | real over the DOS environment; `environ` itself stays empty (second batch) |
| `uname` | real, static identity + `HOSTNAME` from the DOS environment |
| `sigemptyset`, `sigaddset` | real bitsets over libnix's `unsigned int` `sigset_t` |
| `pipe`, `socketpair` | real: a TCP socket pair on 127.0.0.1 (second batch) |
| `poll` | real, over `select()`/`WaitSelect()`; **weak** symbol |

### Cross-cutting caveats

* **mmap is not virtual memory.** `MAP_FIXED`/address hints are ignored (the
  shim never returns the address you asked for), `PROT_NONE` still allocates
  readable/writable memory, file-backed `mmap()` fails with `ENOSYS`, partial
  `munmap()` (interior address) fails with `EINVAL`, one page per mapping is
  wasted to alignment, and only 512 mappings can be live at once (then
  `ENOMEM`). Anonymous memory is zero-filled (`MEMF_CLEAR`).
* **JS GC (M5+ work):** `js/src/gc/Memory.cpp`'s `MapMemoryAt` verify-and-retry
  strategy can never succeed with this shim, and `MapAlignedPagesSlow`
  unmaps interior addresses (`EINVAL`), which trips its
  `MOZ_ASSERT(errno == ENOMEM)`. `MarkPagesUnused` (`madvise DONTNEED`) and
  `mprotect` guard pages do nothing (no `MOZ_CRASH` on protected access).
  This needs a JS-side decision (e.g. an `XP_MORPHOS` path that skips the
  address checks) before JS links/runs.
* **mfbt/Poison:** the poison region is a normal readable allocation, so
  dereferencing `gMozillaPoisonValue` reads garbage instead of crashing; the
  `XP_MORPHOS` special case already in `Poison.cpp` (fixed 4 KiB) stays valid
  now that `sysconf(_SC_PAGESIZE)` exists.
* **fsync is a lie.** libnix publishes no fd → `BPTR` path, so `Flush()`
  cannot be called without the undocumented `__get_handle()` internal; data
  ordering against a crash (sqlite journals) is not enforced. Revisit with
  `__get_handle()` if that internal is ever blessed.
* **fd namespaces.** libnix file fds and bsdsocket socket fds are separate
  tables that both start at 0. `ioctl`/`poll` only mean something for socket
  fds; `pread`/`pwrite`/`readv`/`writev`/`fsync` only for libnix fds. Do not
  mix a descriptor between the two worlds.
* **flock is in-process only.** It cannot exclude another process, so
  "single instance" guarantees (`nsProfileLock`) are not enforced across
  processes, and a lock stays in the table until `LOCK_UN`/exit (`close()` is
  not intercepted; a reused fd number inherits a stale slot). `dup()`ed
  descriptors of one file look like two holders. Conflicts are decided by
  `(st_dev, st_ino)`, so unrelated files never block each other.
* **Signals never fire.** `sigaction()` returns success but no handler is
  invoked: crash reporter, `nsDumpUtils`, and `nsProfileLock`'s signal
  cleanup are inert. `sigemptyset`/`sigaddset` now exist and build correct
  sets, but nothing ever acts on one; `sigfillset`/`sigdelset`/
  `sigismember` are still missing symbols.
* **No processes.** `fork`/`execve`/`execv`/`waitpid` fail with `ENOSYS`:
  `nsProcess`, external protocol handlers, and the updater are runtime-dead
  until a `SystemTagList()`-based replacement exists.
* **poll() is weak on purpose.** NSPR's `unix.o` defines a strong `poll()` of
  the same signature (its fake-poll path is active for MorphOS); the weak
  definition here keeps the two from colliding and is only used by non-NSPR
  links. It never reports `POLLERR`/`POLLHUP`, works on socket fds only, and
  caps at `FD_SETSIZE` (256).
* **Fixed limits.** `setrlimit(RLIMIT_NOFILE, ...)` cannot change anything;
  `nsSocketTransportService2`'s attempt to raise the limit keeps returning
  256 fds.
* **Header surface.** `mozilla/MorphOSCompat.h` is force-included everywhere.
  It pulls in `<sys/types.h>`, `<sys/time.h>`, `<sys/uio.h>`,
  `<sys/signal.h>`, `<sys/resource.h>` and `<sys/utsname.h>` to declare its
  prototypes with the same types libnix uses (so there can be no conflicting
  declaration) — that set was checked against the current build graph (the
  only exotic `sigset_t`/`struct iovec`/`struct timeval` definitions live in
  trees that are not built). Its `poll` block steps aside when `_PR_PTHREADS`
  is defined (NSPR's own build) to avoid redefining NSPR's fake
  `pollfd`/`POLL*`.  `uname()` is the odd one out: libnix declares it without
  `__BEGIN_DECLS`, so C++ TUs ask for the mangled symbol and the .c provides
  both spellings.
* **`msync` keeps libnix's 2-argument signature** and `readv`/`writev` keep
  its `int` counts; new code must follow the libnix prototypes, not POSIX.
  C++ call sites passing `void*` to the `caddr_t` mmap family rely on the
  port's `-fpermissive`.

### Still missing after this shim

The first batch's list (`environ`, `putenv`, `pipe`, `uname`, `execv`,
`sigemptyset`, `sigaddset`) is closed by the second batch below.  Still
absent from the libnix flavour (present only in the ixemul `libc.a`):
`execvp`/`execl`/`execle`, `sigfillset`/`sigdelset`/`sigismember`,
`getrusage`, `shm_open` (sqlite WAL — force journal mode instead), and
`posix_madvise`/`posix_fadvise` for code that only uses the BSD-ish names.
`MorphOSCompat.c` is the right home for the next batch.

---

## Second batch: the remaining link blockers

Same two files as above; nothing else in the tree changed.  `environ`,
`pipe`, `putenv`, `setenv`, `unsetenv`, `execv`, `sigemptyset`, `sigaddset`
and `uname` were all link-time undefined (declared in the libnix headers,
except `socketpair`) and are now provided.

| addition | status |
|---|---|
| `environ` | static single-`NULL`-element vector; never filled or updated |
| `putenv`, `setenv`, `unsetenv` | real, over `dos.library` `SetVar()`/`GetVar()`/`DeleteVar()` (libaboxstubs) |
| `uname` | real: static identity, `nodename` from the `HOSTNAME` DOS variable |
| `execv` | forwards to the `execve()` ENOSYS stub with `environ`; links, always fails |
| `sigemptyset`, `sigaddset` | real, over libnix's `unsigned int` `sigset_t` (`1 << (signo - 1)`) |
| `pipe` | real: connected TCP socket pair on 127.0.0.1 |
| `socketpair` | real for `AF_UNIX`/`AF_INET` + `SOCK_STREAM` (+ protocol 0/`IPPROTO_TCP`), same TCP pair |

### Environment (`environ`, `putenv`, `setenv`, `unsetenv`)

`getenv()` is libnix's own and reads the DOS environment (`GetVar()`: local
variable first, then global `ENV:`, with `GVF_BINARY_VAR`); the shim writes
through the same interface (`GVF_LOCAL_ONLY`, the value copied with its
exact length), so the whole family agrees.  Global `ENV:`/`ENVARC:`
variables are never modified.  `unsetenv()` deletes only the local variable:
DOS has two levels, so a shadowed global becomes visible again.  There is no
name→value vector to expose — DOS variables are looked up by name — so
`environ` stays a single `NULL` element and everything that walks it sees an
empty environment (NSPR's `PR_DuplicateEnvironment()`, environment dumps);
child-process creation, the other consumer, is stubbed out anyway.
Differences callers see: `putenv()` copies rather than aliasing the caller's
string; a failed DOS write reports `ENOMEM` (IoErr() is not translated); and
libnix's `getenv()` allocates a fresh buffer per call (polling it leaks).

### `uname`

`sysname` "MorphOS", `release` "3.x", `version` "unknown", `machine` "ppc":
compile-time constants, deliberately *not* the running OS version.
`nodename` is `HOSTNAME` from the DOS environment (local, then global,
text mode stops at a trailing newline), else "localhost".  libnix's
`<sys/utsname.h>` omits `__BEGIN_DECLS`, so C++ callers (e.g.
`nsHttpHandler.cpp`) need the mangled name `_Z5unameP7utsname`; the .c emits
that as an alias of the C `uname`, so both spellings link.

### `pipe`/`socketpair` are TCP sockets, not libnix fds

There is no `AF_UNIX` in bsdsocket, so the pair is made with a listener on
`INADDR_LOOPBACK:0`, one `connect()` and one `accept()`; `pipe()`'s
`fds[0]`/`fds[1]` are the client/read and accepted/write ends, and the fds
are blocking.  **The descriptors are bsdsocket descriptors, not libnix file
descriptors**: libnix's `read()`/`write()`/`close()` resolve descriptors
through libnix's own table (`__get_handle()`) and fail on them, so the
socket API applies — `recv()`/`send()`, `CloseSocket()`, `ioctl()`
(`IoctlSocket`) for `FIONBIO`/`FIONREAD`, `select()`/`poll()` (`WaitSelect`)
for readiness.  Consequence for the tree: NSPR's `PR_CreatePipe()` and
libevent's thread-notification pipe drive their pipe fds with
`read()`/`write()`/`close()`; those paths need the calls routed through the
socket API (or socket-aware `read`/`write`/`close` in the shim) before pipes
are usable at runtime.  Creating a pair needs a running TCP/IP stack; every
failure closes what was opened and reports the constant `EIO` (no
`SetErrnoPtr()` anywhere, so stack errors never reach `errno`).
`socketpair()` fails with `EAFNOSUPPORT` for other domains and
`EPROTONOSUPPORT` for non-STREAM types or unsupported protocols; `AF_UNIX`
pairs lack Unix-domain addressing, credential passing, and peer-death
semantics.  TCP is a byte stream, so the `PIPE_BUF` write-atomicity
guarantee does not hold either.

Verification: `MorphOSCompat.c` compiles warning-free with
`ppc-morphos-gcc -noixemul -DXP_MORPHOS -D_NO_PPCINLINE
-DMORPHOS_PORT_NO_LEGACY_MACROS -DMORPHOS_PORT_NO_SELECT_MACRO` (`-Wall
-Wextra`), and both a C and a C++ probe link an executable against the SDK
archives, resolving `environ`, all seven new functions and both `uname`
spellings.

---

## Third batch (M3 build round 2)

| addition | status |
|---|---|
| `CMSG_SPACE`/`CMSG_LEN` | macro-only; libnix's `<sys/socket.h>` also leaves `ALIGN` (which its own `CMSG_NXTHDR` expands) undeclared unless `<sys/param.h>` was included — the compat header defines both |
| `_POSIX_MONOTONIC_CLOCK` | declared (`200809L`): libnix implements `clock_gettime(CLOCK_MONOTONIC)` without advertising it |
| `_SC_PHYS_PAGES`, `_SC_AVPHYS_PAGES` | real, via `exec.library` `AvailMem(MEMF_TOTAL)` / `AvailMem(MEMF_ANY)`, in 4 KiB pages |
| `F_ULOCK`…`F_TEST`, `lockf()` | whole-file only, over the in-process `flock()`; `F_TEST` maps to a non-blocking `LOCK_EX` probe |
| `mkdtemp()` | real; six-`X` template, clock/getpid-seeded LCG suffix, `mkdir(0700)` |
| `pthread_condattr_setclock()` | accepted and ignored — libnix condition variables have no clock attribute and no room to store one |
| `pthread_mutexattr_setprotocol()` | declaration only; implemented by libnix `libpthread.a` but missing from its `<pthread.h>` |
| `pthread_cond_timedwait_relative_np()` | declaration only; hidden behind `_GNU_SOURCE` in libnix's `<pthread.h>`, exported by `libpthread.a` |

**Condition-variable timed waits**: because the clock attribute cannot be
honoured, code that builds an absolute `CLOCK_MONOTONIC` deadline and calls
`pthread_cond_timedwait()` assumes a clock base that libnix does not
guarantee.  The two hot consumers therefore use the relative API
(`pthread_cond_timedwait_relative_np`, which libnix provides) on MorphOS:
`ipc/chromium`'s `ConditionVariable` and `js::ConditionVariable`.  Webrtc's
`system_wrappers` still call `pthread_condattr_setclock()` and absolute
timed waits; its timing behaviour needs a guest check when media is
exercised.

## Fourth batch (M3 build round 3): netwerk / media / libevent

| addition | status |
|---|---|
| `strerror_r()` | real, **XSI** form (fills `buf`, returns 0 or an errno).  That is what the callers use: `media/ffvpx/libavutil/error.c` stores the return value as the error, and `db/sqlite3/src/sqlite3.c` prints the buffer (its `__USE_GNU` detection cannot see a GNU declaration here, so it correctly picks the POSIX form) |
| `inet_ntop()`, `inet_pton()` | real IPv4 **and** IPv6 text conversions (longest-zero-run `::` compression, `::ffff:a.b.c.d` tails).  libnix's socket layer has no IPv6, but these are reached by live code: `netwerk/dns/DNS.cpp` formats addresses, the SCTP data channel parses them |
| `struct in6_addr`, `INET6_ADDRSTRLEN` | BSD layout (`unsigned char s6_addr[16]`), 46-byte text form.  libnix declares neither; libevent's fake-IPv6 header now honours `_EVENT_HAVE_STRUCT_IN6_ADDR` (set in the port's `ipc/chromium/src/third_party/libevent/morphos/event2/event-config.h`) and reuses this struct instead of redefining it |

Not part of the compat files but from the same round:
`nsTSubstring::AppendInt(long)` / `AppendInt(unsigned long)` overloads
under `XP_MORPHOS` (`xpcom/string/nsTSubstring.h`) — libnix's `getpid()`
is `((ULONG) FindTask(NULL))` and its `stat()` returns `LONG`, so both
types reach `AppendInt()` with no exact overload otherwise (Solaris
needed the same for its `pid_t`).

# NSS inside the PowerFox-Classic tree — build plumbing audit + MorphOS change-list

Audit date: 2026-10-16. Read-only audit of
`$MORPHOS_WORK/dev/ports/powerfox-classic` (source `platform/`, objdir
`obj-morphos/`, evidence in `logs/`). No build was run.

**Headline findings (read these first):**

1. **NSS is NOT built through its legacy coreconf makefiles in this tree.** It is built
   with gyp: `GYP_DIRS['nss']` in `platform/security/moz.build` → `nss/nss.gyp` →
   gyp_reader → per-target objdir dirs (`Makefile` + `backend.mk`) driven by the normal
   Mozilla make tiers. `security/nss/Makefile` + `coreconf/*.mk` are dormant upstream
   artifacts (nothing in the tree build references them; the string `coreconf` never
   appears in any build log; `config/external/nss/` does not even exist in this tree).
   → the PORTING-NOTES (§M3 item 2) plan "needs a MorphOS OS detection entry [in coreconf]"
   is aimed at a build path that is not used today.
2. **Our MorphOS defines DO reach NSS translation units, and one of them is load-bearing:**
   NSS TUs get `-D_NO_PPCINLINE -DMORPHOS_PORT_NO_LEGACY_MACROS` (via tree `OS_CFLAGS`)
   plus `-include mozilla-config.h -DMOZILLA_CLIENT` (→ `XP_MORPHOS=1`, `XP_UNIX=1`,
   `MOZ_WIDGET_MORPHOS=1`), `-noixemul`, `-std=gnu99`, `-pthread`. Without
   `-D_NO_PPCINLINE` the SDK's `pthread.h` fixed-arity marshal macros (`send/recv/bind/
   getpeername/getsockname/...`) break `lib/ssl/ssldef.c`; that file is *unpatched upstream
   code* and compiles today only because of that flag (it failed in attempt-22, passes
   from attempt-24 on).
3. **The gyp "OS" is currently `None`, not `linux`** — `gyp_base.mozbuild` maps
   `CONFIG['OS_TARGET']` through a flavor table that has no `MorphOS` entry, so
   `gyp_vars['OS'] = None`. All `OS=="linux"` branches in NSS's `coreconf/config.gypi`
   are off (no `-DLINUX`, no `-ldl -lc`, no `freeblpriv3`), while the `OS!="win"`/`OS!="mac"`
   negatives apply (`XP_UNIX`, `_REENTRANT`, `HAVE_STRERROR`, `-lpthread`). The build works,
   but this is accidental: it should be an explicit `'morphos'` flavor.
4. **The first NSS-specific wall is very likely `generate_mapfile.py` refusing OS_ARCH
   `MorphOS`** (it whitelists Linux/SunOS/Darwin/FreeBSD/NetBSD). It is required to
   generate `out.freebl.def`, `out.softokn.def`, `out.nssckbi.def` — the version scripts
   for the three NSS shared objects (`libfreebl3.so`, `libsoftokn3.so`, `libnssckbi.so`).
5. **Freebl randomness is broken by design on MorphOS** unless patched: the build defines
   `SEED_ONLY_DEV_URANDOM`, so freebl compiles `unix_urandom.c`, which *only* reads
   `/dev/urandom` (MorphOS has none). `RNG_SystemRNG()` returning 0 makes
   `prng_initEntropy`/`prng_getEntropy` fail hard → the global HMAC-DRBG never initialises
   → every NSS operation that needs randomness fails at runtime. This is a runtime wall,
   not a compile wall — it will not show up until the first TLS handshake.
6. Not one of the libnix gaps we were worried about (`sysconf/_SC_*`, `socklen_t`,
   `getaddrinfo`/`inet_ntop`, `poll()`, `fcntl` record locks, `MAP_FAILED`, `sigtimedwait`)
   is used by NSS library code on its MorphOS code paths. NSS does sockets, files and
   threads through NSPR. Details + the few exceptions are in §6.

---

## 1. Evidence base

| What | Where |
|---|---|
| gyp entry point | `platform/security/moz.build:1`–`113` (`GYP_DIRS += ['nss']`, input `nss/nss.gyp`, `sandbox_vars`, `action_overrides`) |
| gyp flag/variable base | `platform/security/nss/coreconf/config.gypi` (683 lines) |
| gyp→mozbuild conversion | `platform/python/mozbuild/mozbuild/frontend/gyp_reader.py` (`read_from_gyp`, `GypContext`) |
| GYP_DIRS handling | `platform/python/mozbuild/mozbuild/frontend/reader.py:1156`–`1202` |
| variables incl. `OS` | `platform/build/gyp_base.mozbuild:5`–`27` |
| generated per-target fragments | `obj-morphos/security/nss/**/<target>/Makefile` + `backend.mk` |
| real compile command (early) | `logs/attempt-21-full-build.log:665` (`ssl3con.c`) |
| real compile command (with defines) | `logs/attempt-24-full-build.log:2589` (`unix_err.c`) |
| current configure flags | `obj-morphos/config/autoconf.mk:21,29,34,71-72,118,120,177-185,209` |
| folded lib rules | `obj-morphos/security/backend.mk:11`–`27` |
| NSS DSO rules | `obj-morphos/security/nss/lib/{freebl/freebl_freebl3,softoken/softoken_softokn3,ckfw/builtins/builtins_nssckbi}/backend.mk` |
| build graph (ordering) | `obj-morphos/root-deps.mk:215`–`224` |
| tiers / order | `platform/config/baseconfig.mk:48` (`TIERS := pre-export export compile misc libs tools`) |
| SDK macro collision fix | `platform/security/nss/lib/ssl/ssldef.c` (unpatched) now compiles; see §4 |

---

## 2. How NSS is built (plumbing, with the real commands)

### 2.1 Pipeline

1. `platform/security/moz.build` includes `build/gyp_base.mozbuild`, builds `gyp_vars`,
   then declares `GYP_DIRS['nss']` with `input = 'nss/nss.gyp'`, `variables = gyp_vars`,
   `no_chromium = True`, `no_unified = True`, and `action_overrides` mapping NSS gyp
   action names to Mozilla scripts:
   ```python
   GYP_DIRS['nss'].action_overrides = {
       'generate_certdata_c': 'generate_certdata.py',
       'generate_mapfile':    'generate_mapfile.py',
   }
   ```
2. `nss/nss.gyp` `includes` **`coreconf/config.gypi`** — i.e. coreconf was "gyp-ified";
   that file (not the `.mk` files) is where NSS's defines/cflags/ldflags live for us.
3. `gyp_reader.read_from_gyp()` runs the `.gyp` files through the vendored gyp with the
   `mozbuild` generator and yields one `GypContext` per target. Notes:
   * only `cflags_mozilla` are propagated (`gyp_reader.py:326`–`351`); plain `cflags`
     (that is where `-fPIC -pipe -ffunction-sections ...` live in `config.gypi`) are IGNORED;
   * `ldflags` are propagated only for `OS_TARGET == 'SunOS'` (`gyp_reader.py:324`–`325`),
     so `-Wl,--gc-sections`, `-Wl,-z,defs` from config.gypi never reach the link;
   * `.def` files in `sources` become `SYMBOLS_FILE`; `libraries` entries starting with `-`
     become `OS_LIBS`.
4. `reader.py` appends each gyp objdir to the parent `DIRS`, so the backend writes
   `Makefile` + `backend.mk` per target dir under `obj-morphos/security/nss/...`
   (e.g. `obj-morphos/security/nss/lib/ssl/ssl_ssl/`).
5. The tree build (client.mk → top objdir Makefile → `config/recurse.mk`) walks tiers
   `export → compile → misc → libs → tools`; NSS target dirs are in the **compile** tier
   (`obj-morphos/root.mk:5`, `compile_targets`), and `rules.mk:522`
   (`target:: $(LIBRARY) $(SHARED_LIBRARY) $(PROGRAM) ...`) is what links DSOs and programs.
6. Ordering inside the tier is explicit in `obj-morphos/root-deps.mk:215`–`224`:
   ```
   security/target: ... nss_nss3_static nss_smime3_static ssl_ssl util_nssutil nspr...
   security/nss/lib/freebl/freebl_freebl3/target: ...freebl_hw-acc-crypto-avx(2) security/target
   security/nss/lib/softoken/softoken_softokn3/target: db/sqlite3/src/target ... security/target
   security/nss/cmd/certutil/certutil_certutil/target: cmd/lib/lib_sectool/target security/target
   ```
   i.e. static-lib `.a.desc` files exist before the DSOs that reference them are linked
   (`rules.mk:508` resolves `libX.a` → `libX.a.desc` with a parse-time
   `$(wildcard)`, and `rules.mk:718`–`728` is the `.desc` rule — the raw `.a` is never
   built for expandable static libs).

### 2.2 What a NSS compile command actually looks like

`logs/attempt-24-full-build.log:2589` (NSS TU `lib/ssl/unix_err.c`, failed on the port's
then-unpatched POLL constants — command printed because of the error):

```
ppc-morphos-gcc -std=gnu99 -o unix_err.o -c \
  -DNDEBUG -DTRIMMED=1 -DNSS_FIPS_DISABLED -DNSS_NO_INIT_SUPPORT -DNSS_ALLOW_SSLKEYLOGFILE \
  -DUSE_UTIL_DIRECTLY -DNO_NSPR_10_SUPPORT -DSSL_DISABLE_DEPRECATED_CIPHER_SUITE_NAMES \
  -DHAVE_STRERROR -DXP_UNIX -D_REENTRANT -DNSS_DISABLE_DBM -DNSS_DISABLE_LIBPKIX \
  -I<srcdir> -I<objdir>/dist/include/nspr -I<objdir>/dist/include/private/nss \
  -I<objdir>/dist/include/nss -I<objdir>/dist/include \
  -fPIC -include <objdir>/mozilla-config.h -DMOZILLA_CLIENT -MD -MP -MF .deps/unix_err.o.pp \
  -Wall ... -flifetime-dse=1 -noixemul -fno-strict-aliasing -D_NO_PPCINLINE -fno-math-errno \
  -pipe -pthread -g -O -fomit-frame-pointer <srcdir>/lib/ssl/unix_err.c
```

The first NSS compile ever captured, `logs/attempt-21-full-build.log:665` (`ssl3con.c`),
is the same command **minus** `-D_NO_PPCINLINE`/`-DMORPHOS_PORT_NO_LEGACY_MACROS` (those
were added to `old-configure.in` afterwards; first seen in attempt-24, both present from
the current configure).

Where each part comes from:

| Piece | Source |
|---|---|
| `-std=gnu99` | `CC = .../ppc-morphos-gcc -std=gnu99` (`autoconf.mk:16`) |
| `-DXP_UNIX -D_REENTRANT -DHAVE_STRERROR` | gyp: `coreconf/config.gypi:403`–`409` (`OS!="win"` branch) → `backend.mk` `DEFINES` |
| `-DNSS_FIPS_DISABLED -DNSS_NO_INIT_SUPPORT` | `config.gypi:167`–`172` (`disable_fips==1`) |
| `-DUSE_UTIL_DIRECTLY -DNO_NSPR_10_SUPPORT -DSSL_DISABLE_DEPRECATED_CIPHER_SUITE_NAMES` | `config.gypi:349`–`353` (Common) |
| `-DNSS_DISABLE_DBM/-DNSS_DISABLE_LIBPKIX` | `config.gypi:579`–`588` + moz.build `gyp_vars` |
| `-include mozilla-config.h -DMOZILLA_CLIENT` | `autoconf.mk:179` `OS_COMPILE_CFLAGS` |
| `-fPIC` | tree `DSO_PIC_CFLAGS` (`old-configure.in`; MorphOS GCC prints `warning: -fPIC is unsupported` and ignores it) |
| `-noixemul -D_NO_PPCINLINE -DMORPHOS_PORT_NO_LEGACY_MACROS` | tree `OS_CFLAGS` (`autoconf.mk:178`), MorphOS `case` in `old-configure.in:523`–`524` |
| `-pthread` | tree `OS_CFLAGS`; NSS adds `-lpthread` at link via `config.gypi:173`–`177` |
| `-Wwall... -g -O -fomit-frame-pointer` | tree warn/opt flags |
| `mozilla-config.h` content | `XP_MORPHOS 1`, `XP_UNIX 1`, `MOZ_WIDGET_MORPHOS 1`, `NO_NSPR_10_SUPPORT`, `NSS_DISABLE_DBM`, … |

**Which of our defines reach NSS TUs (answer):**
* `XP_MORPHOS=1` — yes (via force-included `mozilla-config.h`). NSS has **no** `XP_MORPHOS`
  code today (`grep -r XP_MORPHOS security/nss/lib` is empty), so it is currently inert
  but is the natural hook for MorphOS code.
* `XP_UNIX=1` — yes (mozilla-config.h *and* gyp DEFINES).
* `_NO_PPCINLINE` — yes (OS_CFLAGS), **load-bearing** (see below).
* `MORPHOS_PORT_NO_LEGACY_MACROS` — yes (OS_CFLAGS); only consumed by the port-patched
  SDK header `exec/types.h`.
* `-noixemul` — yes (OS_CFLAGS).
* There is **no** bare `-DMORPHOS` anywhere in the tree flags (the shorthand in the task
  description is `XP_MORPHOS`). `__MORPHOS__` comes from the compiler itself.
* `-DMOZILLA_CLIENT` — yes; NSS's `lib/jar/jar.gyp` even sets `MOZILLA_CLIENT=1` itself.

### 2.3 Proof that `-D_NO_PPCINLINE` reaches NSS and matters

`lib/ssl/ssldef.c` is unmodified upstream. Its lines 39/49/59/71/105/106/175/185 assign
or call `lower->methods->{bind,listen,shutdown,send,recv,getpeername,getsockname}` — exactly
the names that the SDK's `gg/include/pthread.h` redefines. The `pthread.h` guard is:

```c
#if defined(_SYS_SOCKET_H_) && (defined(_NO_PPCINLINE) || !defined(CLIB_SOCKET_PROTOS_H))
#define accept(...) (pthread_testcancel(), accept(__VA_ARGS__))   /* variadic, harmless */
...
#ifndef _NO_PPCINLINE
#define send(__p0, __p1, __p2, __p3) ( ... LP4(66, LONG, send, ...) )  /* fixed arity: breaks NSS */
```

attempt-22 log: `ssldef.c:106: error: macro 'send' passed 5 arguments, but takes just 4`
(etc.) — attempt-24 onward: compiles clean. So `-D_NO_PPCINLINE` is what made `lib/ssl`
compile; the source-level patches the port made remain useful as belt-and-braces:
`lib/ssl/ssl3con.c:2829`–`2833` (parenthesised `shutdown` method call) and
`lib/ssl/unix_err.c:15`–`33` (`#ifndef POLLIN` fallback constants; libnix's `poll.h` has
the function but not the `revents` constants).

### 2.4 How NSS links / aliases in this build

`MOZ_FOLD_LIBS = 1` (`autoconf.mk:120`) → the folded-single-library model:

* **One folded shared library** produced by Mozilla itself:
  `obj-morphos/security/backend.mk` — `LIBRARY_NAME := nss`, `FORCE_SHARED_LIB := 1`,
  `SHARED_LIBRARY/IMPORT_LIBRARY/DSO_SONAME := libnss3.so`, built from
  `STATIC_LIBS`/`SHARED_LIBS`:
  `libnss3_static.a` (nssb, certdb, certhi, cryptohi, nss_static, nssdev, nsspki,
  pk11wrap), `libnssutil.a`, `libsmime3_static.a` (pkcs12, pkcs7, smime), `libssl.a`,
  **plus NSPR folded in**: `libnspr4.a`, `libplc4.a`, `libplds4.a`, and `libfallible.a`.
  Its export surface is the Mozilla symbol list `platform/security/nss.symbols`
  (`SYMBOLS_FILE := libnss3.so.symbols`, generated by `generate_symbols_file.py`).
* **Separate DSOs** (PKCS#11 modules, dlopen'd at runtime, each with SONAME + version
  script from the port's `generate_mapfile.py`):
  `libfreebl3.so`, `libsoftokn3.so`, `libnssckbi.so`; they link `$(DEPTH)/security/libnss3.so`
  (never NSPR directly — `gyp_vars['nspr_libs'] = 'nss'`), and `softokn3` additionally links
  `$(DEPTH)/db/sqlite3/src/libmozsqlite3.so` (in-tree sqlite is shared *for NSS*).
* **Static `.desc` libs** (no real archives): base, certdb, certhi, ckfw, crmf, cryptohi,
  dev, freebl(+`freebl3`+the two empty AVX libs), jar, mozpkix(+testlib), nss_static,
  nss3_static, pk11wrap, pkcs12, pkcs7, pki, smime(+smime3_static), softokn, ssl, nssutil,
  cmd/lib `sectool`.
* **Executables**: `dist/bin/certutil`, `dist/bin/pk12util` (mozilla_client=1 keeps only
  these two cmds).
* **OS_LIBS actually added**: `-lpthread` only (`config.gypi:173`–`177`; `REALTIME_LIBS`
  is `[]` in `config.status`). No `-ldl/-lc` (Linux-only branch), no `-lz` for the folded
  lib (`lib/jar` is not part of it), no `freeblpriv3` (Linux-only FIPS lowhash lib).
* **Link flags**: `DSO_LDOPTS = -shared -Wl,-z,defs` (`autoconf.mk:29`),
  `MKSHLIB = $(CXX) ... -Wl,-h,$(DSO_SONAME)` (`autoconf.mk:72`),
  `GCC_USE_GNU_LD = 1` (`autoconf.mk:34`) → `rules.mk:397`–`417` turns every
  `SYMBOLS_FILE` into `-Wl,--version-script,<file>`; `MOZ_FIX_LINK_PATHS` adds
  `-Wl,-rpath-link,<dist/bin>`.
* Empty-but-required libs are fine: `hw-acc-crypto-avx`/`avx2` have no sources for
  `target_arch=ppc` (`freebl.gyp:70`, `:120` — sources only under `target_arch=="x64"`),
  so they produce empty `.a.desc` files that cost nothing at link.

---

## 3. coreconf: OS detection — what would happen vs. what actually happened

### 3.1 The dormant coreconf path (standalone NSS build only)

* `coreconf/arch.mk:23` `OS_ARCH := $(subst /,_,$(shell uname -s))`, `:29` `OS_TEST :=
  $(shell uname -m)`, `:31`/`:33` `OS_RELEASE`, and later `OS_TARGET` defaults to
  `OS_ARCH`; `CPU_ARCH` derives from `OS_TEST` (per-OS in the `$(OS_TARGET).mk` file).
* `coreconf/config.mk:33`–`44`: `TARGET_OSES = FreeBSD BSD_OS NetBSD OpenUNIX OS2 QNX
  Darwin OpenBSD AIX RISCOS WINNT WIN95 Linux Android`, then
  `include $(CORE_DEPTH)/coreconf/$(OS_TARGET).mk` (or `$(OS_TARGET)$(OS_RELEASE).mk`).
* `coreconf/command.mk` sets default compilers; each `<OS>.mk` refines them
  (`Linux.mk:6`–`:9` `CC ?= gcc` … `include UNIX.mk`).

If someone ran `make -C platform/security/nss nss_build_all` **on the Linux host** today,
it would: `uname -s` → `Linux` → include `coreconf/Linux.mk` → build with host `gcc`
(glibc defines, `-ldl -lc`, `-Wl,-z,defs`, version-script via `sed` mapfile) for the host
CPU — i.e. a **host** build, not a MorphOS build. Cross-compiling standalone would require
`OS_TARGET=MorphOS` on the command line (and a `coreconf/MorphOS.mk`).

### 3.2 What actually happened in the tree build

coreconf `.mk` files never run. `OS_TARGET`/`OS_ARCH`/`CPU_ARCH` come from the Mozilla
configure: `OS_ARCH = MorphOS`, `OS_TARGET = MorphOS`, `CPU_ARCH = ppc`,
`TARGET_OS = morphos`, host `HOST_OS_ARCH = Linux`, `HOST_CPU_ARCH = x86_64`
(`autoconf.mk:21,51,54,177,185,209`). On the gyp side:

```python
# platform/build/gyp_base.mozbuild:5-27
os = CONFIG['OS_TARGET']                     # 'MorphOS'
flavors = {'WINNT':'win','Linux':'linux','Darwin':'mac','SunOS':'solaris', ... }
gyp_vars['OS'] = flavors.get(os)             # → None  (no MorphOS entry!)
gyp_vars['target_arch'] = arches.get('ppc','ppc')   # 'ppc'
gyp_vars['host_arch']   = 'x64'
```

Consequences (verified against the generated `backend.mk` DEFINES):
* every `OS=="..."` gyp condition is false → no `-DLINUX/-DLINUX2_1/_DEFAULT_SOURCE/
  _BSD_SOURCE/_POSIX_SOURCE/-DSDB_MEASURE_USE_TEMP_DIR`, no `-ldl -lc`, no `freeblpriv3`,
  no `use_system_sqlite` default flip;
* `OS!="win"`-style negatives are true → `XP_UNIX`, `_REENTRANT`, `HAVE_STRERROR`,
  `-lpthread`, `dll_prefix='lib'`, `dll_suffix='so'`, `cc_use_gnu_ld=1`;
* `target_arch='ppc'` matches no `target_arch` branch → pure-C mpi (`mpi/mpi.c`,
  `mpi/mpcpucache.c` generic), 32-bit ECL code (`ecl/curve25519_32.c`, `ecp_256_32.c`),
  no `NSS_USE_64`, no Intel/ARM/PPC64 asm.

So: **no auto-detection of "Linux" happened for NSS, and no coreconf OS entry was
consulted.** The result currently behaves as "generic Unix with an unnamed OS". It works,
but it is implicit; the change-list below makes it explicit.

### 3.3 MorphOS change-list — A. the code that actually builds NSS (tree/gyp)

1. `platform/build/gyp_base.mozbuild` — add `'MorphOS': 'morphos'` to the `flavors` map
   (and, if desired, `'ppc': 'ppc'` self-mapping is already the fallback). This turns
   `gyp_vars['OS']` from `None` into a real string and makes conditions reviewable.
   `target_arch='ppc'`/`host_arch='x64'` stay as they are.
2. `platform/security/nss/coreconf/config.gypi` — add `OS=="morphos"` branches where
   MorphOS needs distinct behaviour, modelled on the generic unix defaults that already
   apply (do **not** reuse the linux branch):
   * defines: `-DXP_UNIX -D_REENTRANT -DHAVE_STRERROR` (already reached via the
     `OS!="win"` branch — keep), optionally `-DNSS_USE_SYSTEM_...` no;
   * `libraries`: `-lpthread` (already), *not* `-ldl/-lc`;
   * if we want the port's `-noixemul -D_NO_PPCINLINE -DMORPHOS_PORT_NO_LEGACY_MACROS`
     in NSS's own flags rather than via tree `OS_CFLAGS`, add them under
     `OS=="morphos"` in the `Common` configuration. Today they arrive from
     `autoconf.mk:178`, which is sufficient.
   * `dll_prefix/dll_suffix` ('lib'/'so'), `cc_use_gnu_ld=1` stay as default.
3. `platform/security/moz.build` — `gyp_vars` knobs to review:
   * `only_dev_random`: currently unset → gyp default 1 → `SEED_ONLY_DEV_URANDOM`
     (see §4). Either patch freebl (preferred) or set `gyp_vars['only_dev_random'] = 0`
     *together* with a MorphOS `RNG_SystemRNG`.
   * keep `disable_dbm=1`, `disable_libpkix=1`, `disable_tests=1`, `sign_libs=0`,
     `use_system_sqlite=1`, `sqlite_libs='sqlite'`, `zlib_libs='-lz'`,
     `ssl_enable_zlib=0`, `NSS_DISABLE_AVX2=1`, `disable_crypto_vsx=1`.
4. `platform/security/generate_mapfile.py` — accept `MorphOS` as a Linux-like target
   (currently exits 1 for unknown `OS_ARCH`; see §6 wall #1).
5. Source-level MorphOS hooks (no gyp edits needed, because `XP_MORPHOS` reaches these
   TUs): freebl RNG (§4). If a *new* .c file is preferred over an in-file branch,
   `freebl.gyp`/`freebl_base.gypi` must list it.
6. `platform/security/generate_certdata.py`, `generate_symbols_file.py`,
   `platform/security/nss.symbols` — no MorphOS changes needed (host-side Python/perl,
   generic GNU-ld version script path already selected by `GCC_USE_GNU_LD=1`).

### 3.4 MorphOS change-list — B. dormant coreconf (only if standalone NSS is ever wanted)

Nothing here is needed for the tree build. If the port later wants `nss_build_all` (tools,
tests, `bltest`, `shlibsign`) for MorphOS, the following coreconf files need entries:

| File | Change |
|---|---|
| `coreconf/MorphOS.mk` (new) | Base on `Linux.mk`+`UNIX.mk` minus glibc: `CC ?= ppc-morphos-gcc`, `CCC ?= ppc-morphos-g++`, `RANLIB/LD`, `DLL_SUFFIX=so`, `LIB_SUFFIX=a`, `AR=ar cr $@`, `DSO_CFLAGS=` (drop `-fPIC`, GCC 15 for MorphOS warns and ignores it), `DSO_LDOPTS=-shared` (decide on `-Wl,-z,defs`), `MKSHLIB=$(CC) $(DSO_LDOPTS) -Wl,-h,$(notdir $@)`, `PROCESS_MAP_FILE` = the `grep -v ';-' \| sed ...` shell version, `OS_CFLAGS = -pipe -DHAVE_STRERROR -D_NO_PPCINLINE -DMORPHOS_PORT_NO_LEGACY_MACROS -noixemul`, `OS_LIBS = -lpthread`, `USE_PTHREADS=1`/`IMPL_STRATEGY=_PTH`, `CPU_TAG=_ppc`. |
| `coreconf/arch.mk` | Works as-is on a MorphOS host (`uname -s` → MorphOS); for cross builds add an explicit `OS_TEST`/`CPU_ARCH=ppc` mapping (or require `OS_TARGET=MorphOS`). |
| `coreconf/config.mk` | Add `MorphOS` to `TARGET_OSES` (line 33) so `$(OS_TARGET).mk` is included directly. |
| `coreconf/command.mk` / `suffix.mk` | No change expected (`OBJ_SUFFIX=.o`, `DLL_SUFFIX` inherited). |
| `coreconf/rules.mk` | Check the `MKSHLIB`/`mapfile`/`-z defs` uses; MorphOS needs the same treatment as the tree (`-Wl,--version-script` instead of `-M`, no `-z noexecstack`). |
| `coreconf/config.gypi` | Same as A.2 (gyp side, used by both). |

---

## 4. freebl entropy and threading — MorphOS plan

### 4.1 How freebl picks its randomness source

* `lib/freebl/sysrand.c:11`–`19`:
  `#if defined(XP_UNIX) && defined(SEED_ONLY_DEV_URANDOM) → #include "unix_urandom.c"`
  `#elif defined(XP_UNIX) → #include "unix_rand.c"`.
* `SEED_ONLY_DEV_URANDOM` is set when gyp's `only_dev_random==1`
  (`freebl_base.gypi:196`–`199`), and `only_dev_random` defaults to **1**
  (`coreconf/config.gypi:137`) and is not overridden in `platform/security/moz.build`.
  Confirmed in the generated fragment: `obj-morphos/.../freebl_freebl3/backend.mk:3`
  contains `-DSEED_ONLY_DEV_URANDOM` (and `lib/freebl` is still *unbuilt* — the
  `freebl_*` dirs hold only `Makefile`/`backend.mk`, no objects yet).
* `unix_urandom.c:31`–`74` `RNG_SystemRNG()`: `getentropy()` only on OpenBSD/new
  FreeBSD/glibc≥2.25 (not us — no `LINUX`/`__GLIBC__` defines), then
  `open("/dev/urandom", O_RDONLY)` + `read()`. On MorphOS: `open` fails →
  `PORT_SetError(SEC_ERROR_NEED_RANDOM)`, returns 0.
* The legacy `unix_rand.c` (used only if `only_dev_random=0`) is *not* a solution by
  itself: its `RNG_SystemRNG()` at `unix_rand.c:776`–`810` also `fopen("/dev/urandom")`.
  Its extra entropy-gathering (`GiveSystemInfo`, `RNG_FileUpdate`, times, pid) is
  guard-conditional: the `sysconf(_SC_*)` uses are inside the SCO/BSD/Darwin block
  (`:163`–`:193`) and the SunOS blocks (`:195`–`:249`) — MorphOS would take the generic
  `#else` path, so no `sysconf` compile wall, but still no entropy.

### 4.2 Why this is fatal (not just weak)

`lib/freebl/drbg.c`:
* `prng_initEntropy()` (`:178`–`:203`, invoked via `PR_CallOnce`): `RNG_SystemRNG(block,
  PRNG_ENTROPY_BLOCK_SIZE)`; if it returns 0 → `PR_FAILURE`.
* `prng_getEntropy()` (`:206`–`:230`): same call; 0 → `SECFailure` with
  `SEC_ERROR_NEED_RANDOM`.
* `rng_init()` (`:473`–`:524`): `bytes = prng_getEntropy(...)`; failure aborts
  initialisation of the global HMAC-DRBG (`globalrng`), so
  `RNG_GenerateGlobalRandomBytes()` (used by DH/ECDSA/RSA blinding, TLS key exchange,
  etc.) fails. `RNG_SystemInfoForRNG()` is additionally called at `:524` and `:689` for
  extra seeding (that one degrades silently).

MorphOS has no `/dev/urandom`, and the port's NSPR `uxrng.c` (clock-based,
`MORPHOS` branch at `:120`–`133`) is **not** consulted by freebl — freebl calls
`RNG_SystemRNG` directly (NSS does not use `PR_GetRandomNoise`; `grep` across
`security/nss/` finds no callers). So NSPR's MorphOS RNG work does not help NSS.

### 4.3 Recommended fix (smallest, no gyp churn)

Add a MorphOS branch in `lib/freebl/sysrand.c` (or at the top of `unix_urandom.c`,
which is already in the compile list) under `#ifdef XP_MORPHOS` — `XP_MORPHOS` is
guaranteed to be defined for these TUs via `mozilla-config.h`:

```
#if defined(XP_UNIX) && defined(SEED_ONLY_DEV_URANDOM)
#  if defined(XP_MORPHOS)
#    include "morphos_urandom.c"      /* new file, listed in freebl gyp sources */
#  else
#    include "unix_urandom.c"
#  endif
```

`RNG_SystemRNG()` for MorphOS should return exactly `maxLen` bytes (the DRBG asserts on
short reads) and mix several cheap sources:
* `clock_gettime(CLOCK_MONOTONIC, &ts)` (`HaveClockMonotonic` is on;
  `_PR_HAVE_CLOCK_MONOTONIC` in `_morphos.h`), low bits of `tv_nsec`;
* MorphOS `ReadEClock()` (exec.library 64-bit E-clock) low bits;
* `clock_gettime(CLOCK_REALTIME)`/`DateStamp` differences around a loop;
* `getpid()`, stack/heap addresses, uninitialised-but-δ-jittered locals;
* optionally hash with SHA-256 (freebl has `SHA256_*` internally) and mix the previous
  output, so successive blocks differ (the DRBG keeps a hash of the first block for the
  FIPS continuous test; identical consecutive blocks would be flagged if that test is
  ever enabled).
Alternatively (simpler but coarser) call NSPR's `PR_GetRandomNoise()` from the freebl
library and top it up with the above — freebl3 already links NSPR via libnss3.so.

Not recommended: `only_dev_random=0` alone (still needs `/dev/urandom`, pulls in more
POSIX surface), or providing a `/dev/urandom` shim (out of scope).

### 4.4 Threading / fork specifics

* NSS uses NSPR for all threading (`PZ_NewLock`, `PR_CreateThread`, `PR_CallOnce`),
  and NSPR/MorphOS is `_PR_PTHREADS`-based (`_morphos.h:25`–`32`, `_pth.h:91`–`:98`,
  `:118`–`:120` `PT_NO_SIGTIMEDWAIT`) — no NSS-side changes needed. `libpthread.a`
  defines `pthread_create/once/atfork` (checked with `nm`); the port's NSPR patch list
  covers `ptthread/ptio/unix/prosdep/uxrng`.
* softoken's fork handling resolves to the PID-only variant for us:
  `lib/softoken/softoken.h:174`–`:199` — `CHECK_FORK_MIXED` (Solaris) /
  `CHECK_FORK_PTHREAD` (`LINUX || __GLIBC__ || FREEBSD || OPENBSD`) / else
  `CHECK_FORK_GETPID`. None of the glibc/Linux macros are defined for MorphOS → getpid
  checks only (`pkcs11.c` `#include <pthread.h>`/`pthread_atfork` at `:616`–`:621` is
  inside those branches and is preprocessed away); `pthread_atfork` is not even in
  libnix (only libpthread) — irrelevant here.
* `lib/freebl/shvfy.c:165`–`:198` uses `pipe()/vfork()/dup2()/execv()` for FIPS library
  verification. It compiles (all declared in the SDK `unistd.h`) and links (libnix
  defines `vfork/vfork.o` etc.). Dead at runtime with `NSS_FIPS_DISABLED`; if FIPS
  tooling is ever enabled on MorphOS, `vfork` semantics under MorphOS must be verified.
* `lib/softoken/fipstokn.c:30`–`:34` compiles `syslog(3)` under `XP_UNIX` (MorphOS
  qualifies) and libnix *does* define `syslog` (an `_ixbasearray` trampoline — verify
  behaviour at runtime). The libaudit/dlopen code right below is `#ifdef LINUX` and is
  off.

---

## 5. Predicted next NSS-specific walls (ordered by likelihood of firing)

Ranked for the tree as it stands now (NSS objects for `base, certdb, certhi, cryptohi,
dev, nss_nss_static, pk11wrap, pkcs12, pkcs7, pki, smime, ssl, util` are already compiled —
183 `.o` files; **not yet compiled**: `freebl*`, `softoken*`, `jar`, `ckfw`,
`builtins`, `crmf`, `mozpkix`, `nss_nss3_static`, `cmd/lib`, `certutil`, `pk12util`).

1. **`generate_mapfile.py` rejects `OS_ARCH=MorphOS`** —
   `platform/security/generate_mapfile.py:20`–`21` whitelists
   `('Linux','SunOS','Darwin','FreeBSD','NetBSD')` and `print("Error: unhandled OS_ARCH
   %s")` → exit 1. Invoked for `out.freebl.def` (`freebl_freebl3/backend.mk:4`–`9`),
   `out.softokn.def`, `out.nssckbi.def`, which are link prerequisites
   (`EXTRA_DEPS`/`SYMBOLS_FILE`). Fires the moment those three DSOs link — i.e. the
   first NSS link-time wall. Fix: add MorphOS, treating it like Linux (no leading
   underscore, keep `;+` lines, keep trailing `;`).
2. **Runtime RNG dead end (freebl `/dev/urandom`)** — see §4; compiles and links
   cleanly, fails at first RNG use. Fix before any TLS test; cannot be caught by the
   builder.
3. **`-Wl,--version-script` + `-Wl,-z,defs` on NSS DSOs** — `GCC_USE_GNU_LD=1`
   (`autoconf.mk:34`) → `rules.mk:397`–`417`; `DSO_LDOPTS` (`autoconf.mk:29`). The
   MorphOS toolchain is GNU ld targeting `elf32-big`; version scripts (`.gnu.version*`)
   and `-z defs` are standard GNU-ld features but must be confirmed for that emulation.
   If ld rejects the version script, the pragmatic fix is to stop passing
   `SYMBOLS_FILE` for the MorphOS NSS targets (or add an `OS_TARGET`-MorphOS branch in
   `config/rules.mk`). Note: the same mechanism is used tree-wide (libxul.so,
   libmozsqlite3.so, libnss3.so), so this will surface as a general port question, not
   only for NSS.
4. **Undefined symbols in the NSS DSOs** — `-z defs` makes any unresolved symbol fatal:
   `libsoftokn3.so`/`libfreebl3.so`/`libnssckbi.so` resolve against
   `libnss3.so`+`libmozsqlite3.so`+static libs; NSPR symbols must come from the folded
   `libnss3.so`/libxul — worth `nm -u` on each DSO when it appears. Highest-probability
   specific candidates: `syslog` (softoken, see §4.4 — defined in libnix, likely fine),
   `vfork`/`posix_fallocate`/`poll` (defined as ixemul-style trampolines in libnix,
   fine), and any zlib reference from `lib/jar` — note `jar` is *not* linked into
   libnss3.so in this tree (not in `nss3_static`), so jar's `inflate` calls are only an
   issue for PSM/libxul (which fold in-tree zlib).
5. **`mozpkix` C++ targets** (`security/nss/lib/mozpkix/mozpkix_mozpkix`,
   `...-testlib`) — first C++ in NSS here. The tree passes
   `-fpermissive -fno-rtti -fno-exceptions` but no explicit `-std=`, so GCC 15's C++
   default applies; NSS's mozpkix sources are C++11-era. If it trips, add
   `cflags_mozilla: ['-std=c++11']` in `mozpkix.gyp` (the tree's other C++ already
   compiles, so this is a medium risk, not a certainty).
6. **`lib/ckfw/builtins` generated `certdata.c`** — generated in the *export* tier
   (`builtins_nssckbi/backend.mk:4` `export:: certdata.c`) via
   `generate_certdata.py` → `PYTHON certdata.py certdata.perl certdata.txt` with
   `PERL` from config (`autoconf.mk:188`). Should work on the Linux host; watch for
   perl/python path assumptions only.
7. **`-fPIC is unsupported`** (already visible as warnings) — MorphOS GCC ignores all
   PIC flags, so every `.so` and the folded `libnss3.so` are non-PIC. This is a
   *runtime* question: MorphOS's loader must handle the resulting relocations
   (`USE_DLFCN`/`HAVE_DLL` in `_morphos.h` says dlopen works in libnix). Verify by
   `dlopen("libfreebl3.so")` on-target once linked.
8. **`PR_LoadLibrary` name/suffix mismatch (runtime)** — NSS looks for
   `SHLIB_PREFIX/SHLIB_SUFFIX` = `lib*/so` names (e.g. `libsoftokn3.so`,
   `libfreebl3.so`) while NSPR's MorphOS config declares `PR_DLL_SUFFIX ".library"`
   (`_morphos.h:19`). NSPR only appends the suffix when the caller gives a bare name, so
   explicit `.so` names should pass through to `dlopen`; verify on-target.
9. **Empty AVX static libs** — `freebl_hw-acc-crypto-avx{,2}` need to produce empty
   `.a.desc` files before `libfreebl3.so` links (graph at `root-deps.mk:219`). The
   `.desc` rule (`rules.mk:724`) has no objects to archive, so this should be a no-op;
   if make complains about an empty archive, the fallback is to drop those two deps for
   non-x86 in `freebl.gyp` (or add `sources: ['../../coreconf/empty.c']`, as freebl3
   already does).
10. **`lib/freebl/shvfy.c` vfork/pipe/execv** — compiles/links today, but is the only
    place in NSS where a new fork-like primitive is needed on a code path that is dead
    with `disable_fips=1`. Keep an eye if FIPS tooling is enabled.

### Library-gap scan result (task 4 detail)

Scanned all NSS `lib/` and `cmd/` sources for the known libnix gaps:

| Gap | Hits inside NSS (built targets) | Verdict |
|---|---|---|
| `sysconf/_SC_*` | `freebl/blname.c:88` (`sysconf(_SC_CPU_VERSION)`) is inside `#elif defined(HPUX) && ...`; `freebl/unix_rand.c:184,187,190,245,283,285` inside SCO/BSD/SunOS/SGI blocks (`unix_rand.c:163`–`249`, `:429`) | Not compiled for MorphOS (libnix *does* export `sysconf` anyway) |
| `socklen_t` | none | — |
| `getaddrinfo`/`inet_ntop`/`inet_pton`/`getnameinfo` | none in NSS lib code (networking is NSPR) | — |
| `poll()` | only `lib/ssl/unix_err.c` maps `POLLNVAL/POLLHUP/POLLERR` (`:563`–`:592`), no `poll()` call; `sslsock.c:3445` is an NSPR method pointer | already patched (port) |
| `fcntl` record locks | none (softoken uses NSPR `PR_Lock` + sqlite; the only `F_*LK` users are `db/sqlite3/src/sqlite3.c`) | sqlite-side only, being fixed |
| `MAP_FAILED`/`mmap` | one use in `unix_rand.c` SGI block (`:429`) | not compiled |
| `sigtimedwait` | none (NSPR's `PT_NO_SIGTIMEDWAIT` handles it) | — |
| `getentropy` | `freebl/unix_urandom.c:44` under glibc/BSD guards only | not compiled |
| `sigaction` | only `cmd/httpserv`, `cmd/selfserv` | not built (mozilla_client=1) |
| `syslog`/`vfork`/`getpagesize`/`posix_fallocate` | `softoken/fipstokn.c`, `freebl/shvfy.c`, `unix_rand.c` | symbols exist in libnix `libc.a` (verified with `nm`) |

---

## 6. Surprises / things worth writing down

* `PORTING-NOTES.md:103` says NSS "builds through its own coreconf makefiles — needs a
  MorphOS OS detection entry". That is wrong for this tree; the actual work is gyp-side
  (plus two host scripts and the freebl RNG patch). Update the M3 plan accordingly.
* `config/recurse.mk:171` still has an interdependency rule for `config/external/nss/...`
  — a leftover from tree layouts where NSS lived there; harmless here only because
  `MOZ_FOLD_LIBS=1` keeps that branch (`ifeq (,$(MOZ_FOLD_LIBS))`) inactive.
* The `platform/security/moz.build` gyp glue sits at the *`security/`* level in this
  tree (upstream mozilla keeps it in `security/nss/moz.build`); the objdir for the
  folded library is therefore `obj-morphos/security/` and NSS target dirs are named
  `<gypfile>_<target>` (e.g. `ssl_ssl`, `nss_nss3_static`).
* gyp's `OS` being `None` currently makes every `OS=="..."` condition false *by
  accident of a missing dict entry*. Nothing failed because NSS's generic-unix
  defaults are sufficient — but e.g. the Linux `getentropy` path and `-ldl -lc` are
  absent for the right-ish reasons only incidentally.
* `-D_NO_PPCINLINE` (already in tree `OS_CFLAGS`) is doing real work for NSS: the SDK's
  `pthread.h` cancellation macros (fixed-arity `send/recv/bind/...`) are what broke
  `ssldef.c` until the flag landed (attempt-22 → attempt-24).
* The folded `libnss3.so` embeds NSPR (static `libnspr4/libplc4/libplds4`), while
  freebl3/softokn3/nssckbi link the folded lib and *not* NSPR — so NSS DSO symbol
  resolution against NSPR happens through `libnss3.so`/libxul. `nss.symbols` contains
  ~1 `PR_`-named symbol, which is intentional in Mozilla's design (NSPR symbols come
  from the executable/libxul's own export list); on MorphOS this is one more thing to
  smoke-test (`nm -D`).
* `libnix` has more than the port's notes claim: `poll`, `sysconf`, `getpagesize`,
  `posix_fallocate`, `vfork`, `syslog`, `fork`, `execv`, `pipe`, `dup2` all exist as
  symbols (`nm` on `gg/ppc-morphos/lib/libc.a`); several are tiny
  `_ixbasearray`-trampoline stubs, so their *behaviour* (not linkage) is the risk. In
  particular `poll()` exists as a symbol even though `poll.h` lacks the `revents`
  constants — that is exactly why `unix_err.c` needed the `#ifndef POLLIN` fallback.
* `security/nss/coreconf/config.gypi:415`–`438` puts `-fPIC -pipe -ffunction-sections
  -fdata-sections` into gyp `cflags` — these are *not* propagated to Mozilla's build
  (only `cflags_mozilla` is), so the only `-fPIC` seen is the tree's, which MorphOS GCC
  ignores.

---

## 7. Verification checklist (when the next build reaches the NSS link)

* Fix `generate_mapfile.py` first; then confirm `out.freebl.def`, `out.softokn.def`,
  `out.nssckbi.def` are generated and contain the Linux-style symbol list.
* `nm -u obj-morphos/.../libfreebl3.so libsoftokn3.so libnssckbi.so` — expect only
  NSPR/libc/libpthread/libnss3.so symbols, all resolvable.
* `readelf -d` the four NSS DSOs: SONAME should be `libnss3.so`, `libfreebl3.so`,
  `libsoftokn3.so`, `libnssckbi.so` (`-Wl,-h` from `MKSHLIB`).
* Confirm `GNU ld` accepted `--version-script`/`-z defs`; if not, patch `rules.mk`'s
  `SYMBOLS_FILE` block for `OS_TARGET=MorphOS`.
* On-target smoke test after copying: `certutil -L` (nssckbi + softokn3 load through
  `PR_LoadLibrary`/`dlopen`) and a TLS handshake (needs the RNG fix from §4).
* `PORTING-NOTES.md` follow-up: M3 item 2 should be rewritten to the gyp change-list
  (§3.3) with the freebl RNG patch as the only source-level NSS change.

---

## 8. MorphOS freebl RNG — implementation status (2026-10-16)

Implements §4.3.  Static compile-check only: no tree build, no mach/gmake; the
cross-compiler probes ran in `/tmp/opencode` with the tree's own flags.

### 8.1 How freebl selects its RNG source (mechanism, verified)

* `lib/freebl/sysrand.c` is the **only** RNG file in any gyp source list
  (`freebl_base.gypi:61`); `unix_urandom.c`, `unix_rand.c` and `win_rand.c`
  are never listed — they are `#include`d by `sysrand.c` and chosen by defines.
  `grep -rn "sysrand\|unix_urandom\|unix_rand\|win_rand" --include="*.gyp*"` in
  `platform/security/nss` returns exactly that one hit.
* `only_dev_random` (default 1, `coreconf/config.gypi:137`) →
  `SEED_ONLY_DEV_URANDOM` (`freebl_base.gypi:195`), present in the generated
  `obj-morphos/security/nss/lib/freebl/freebl_freebl3/backend.mk`.
* `XP_MORPHOS` reaches `sysrand.c` through the force-included `mozilla-config.h`
  (`obj-morphos/mozilla-config.h:123`, `autoconf.mk:179`); a compiled NSS TU's
  `.deps/*.pp` proves the force-include. **Consequence: source selection needs
  no gyp sources entry; listing `morphos_urandom.c` in `freebl_base.gypi` would
  define `RNG_SystemRNG` twice (own TU + `#include`) and break the link.**

### 8.2 Changes

| File | Change |
|---|---|
| `lib/freebl/morphos_urandom.c` (new) | `RNG_SystemRNG()` + `RNG_SystemInfoForRNG()` for MorphOS (modelled on `unix_urandom.c`) |
| `lib/freebl/sysrand.c` | include chain: `XP_UNIX && XP_MORPHOS` first, then the existing `SEED_ONLY_DEV_URANDOM` / `unix_rand.c` branches (unchanged for every other OS) |
| `lib/freebl/freebl_base.gypi` | `only_dev_random==1 and OS!="morphos"` (verified no-op today: `gyp_vars['OS']` is `None`, gyp eval `None != "morphos"` is true; Linux unchanged; the define drops once a `morphos` flavor exists) |

### 8.3 Entropy design (honest characterisation: low-grade, best effort)

* Tried first: `/dev/urandom` (absent on MorphOS; harmless).  Full read → returned
  directly; short read → bytes become *hash input*, never used as-is.
* Otherwise (and always for the DRBG block size): `clock_gettime(CLOCK_MONOTONIC)`,
  `gettimeofday()`, `timer.device` `ReadEClock()` (64-bit E-clock, via libauto's
  auto-opened `TimerBase`; skipped if NULL) sampled as absolute values **and deltas**
  around an odd-sized busy loop; `getpid()`; stack/data/code/heap addresses; a call
  counter; the previous call's digest.
* Everything is SHA-256'd with freebl's own implementation (`sha512.c` provides
  `SHA256_*` on ppc — `backend.mk:79`), and the digest is stretched to the requested
  length with `H(prev || counter)` so consecutive blocks can never repeat (keeps the
  DRBG's continuous test quiet).  Returns exactly `maxLen`; sets
  `SEC_ERROR_NEED_RANDOM` and returns 0 only when **no clock answered at all**.
* Statics are unlocked (documented in the file): freebl serialises its RNG, and a
  race can only cost jitter, never memory safety.

### 8.4 Compile checks run (cross gcc 15.2.0, tree flags, no build system)

| # | Command (abridged) | Result |
|---|---|---|
| A | `sysrand.c` + `-include mozilla-config.h -DSEED_ONLY_DEV_URANDOM` | OK, 0 warnings (`-Wall -Wextra`), dep file lists `morphos_urandom.c`, object defines both `RNG_*` |
| B | A + `-DFREEBL_NO_DEPEND` | OK, 0 warnings |
| C | `morphos_urandom.c` standalone (`-DXP_MORPHOS`) | OK, 0 warnings |
| D | `sysrand.c` with `XP_MORPHOS` removed from `mozilla-config.h` | OK, dep file lists `unix_urandom.c` (**Linux/generic path unchanged**) |
| E | probe binary using `ReadEClock`/`TimerBase`/`clock_gettime`/`gettimeofday`/`getpid`/`open`+`read` | links (SDK auto-stubs); `getppid` does **not** exist in libnix — not used |

### 8.5 On-target verification (next MorphOS boot with these libs)

1. Confirm `/dev/urandom` really fails (expect ENOENT) and that
   `clock_gettime(CLOCK_MONOTONIC)` succeeds.
2. `TimerBase != NULL` after load, and `ReadEClock()` returns non-zero, increasing
   values (libauto opens `timer.device`; if UNIT_ECLOCK were wrong the code silently
   falls back to the other clocks).
3. `RNG_SystemRNG` callable twice → blocks differ (counter chain); then a TLS
   handshake / `certutil` operation that needs randomness (§4.2's DRBG init).
4. Re-check `nm -u` of the linked `libfreebl3.so`/program: `ReadEClock`, `TimerBase`,
   `FindTask` (libnix's `getpid`) must all be defined by the final link.

### 8.6 Rejected / deferred alternatives

* **`random.library`** (`proto/random.h`: `RandomBytes(buf, len)`, auto-open
  `RandomBase`): promising extra source, but its cryptographic quality is
  undocumented in the SDK, and libauto's failure path is fatal (`__openliberror`
  shows a version requester and `Abort`) — a hard dependency on an unverifiable
  library is not acceptable yet.  Revisit if the target documents it as an entropy
  source.
* NSPR's `PR_GetRandomNoise` (already clock-based for MorphOS in `uxrng.c`): freebl
  does not consult it (no callers in `security/nss/`), so it cannot be reused here.

---

## 9. MorphOS static NSS — the route finally taken (attempts 90–94)

`security/moz.build` builds the folded NSS as a plain static `Library('nss')`
on MorphOS (no `libnss3.so`, no `SYMBOLS_FILE`), and a new `gyp_vars['morphos']`
selects the static routes: `nss_libs` no longer builds `libsoftokn3.so` /
`libfreebl3.so` / `libnssckbi.so` (freebl3 is FIPS-only and dead here),
`nss3_deps` links `pk11wrap_static` (NSS_STATIC_SOFTOKEN → `softokn_static` +
`freebl_static`) plus a new `nssckbi_static`, and `softokn_static` links the
in-tree sqlite explicitly because gyp `link_settings` never reach a
static-only target.  `NSS_STATIC_CKBI` makes `pk11load.c` bind the built-in
roots module directly (no `PR_LoadLibrary`); `anchor.c` renames its entry
point to `NSSCKBI_GetFunctionList` so it does not collide with softoken's
`C_GetFunctionList` in the same binary.  Nothing in NSS is dlopen()ed: the
internal module is statically-linked softoken, its DB is the in-tree sqlite,
and the roots come from `nssckbi_static`.  Remaining gap for the *cmd*
programs: `certutil`/`pk12util` still need the MorphOSCompat shim linked into
them (DSO-AUDIT §4.6) plus `tcgetattr`/`tcsetattr` (terminal echo in
`cmd/lib/secpwd.c`/`keystuff.c`), which no libnix lib provides.

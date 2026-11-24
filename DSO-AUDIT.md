# DSO-AUDIT — every non-static link product in the MorphOS PowerFox Classic build

Audit date: 2026-10-16. Read-only static analysis of `platform/` + the generated
build data in `obj-morphos/`, plus toolchain probes in `/tmp/opencode/dso-probe`
(ppc-morphos gcc 15.2.0 / GNU ld 2.45.1). No tree build was run.

Evidence base: `logs/attempt-32-full-build.log` (first DSO link failure),
`obj-morphos/root.mk` + `obj-morphos/root-deps.mk` (the real build graph),
`obj-morphos/**/backend.mk` (real link inputs), `platform/old-configure.in`,
`platform/config/rules.mk`, `platform/build/gecko_templates.mozbuild`,
`platform/security/moz.build`, `platform/security/nss/**/*.gyp*`,
`platform/config/external/nspr/{pr,libc,ds}/moz.build`, `NSS-NOTES.md`,
`MORPHOS-COMPAT-INTEGRATION.md`, `PORTING-NOTES.md`.

---

## 0. Headline findings

1. **11 shared-library products are in the build graph; 10 remain besides the
   already-fixed sqlite.** The 10 = 7 declared in Mozilla moz.build files
   (`libbrowsercomps`, `liblgpllibs`, `libhunspell`, `libmozavcodec`,
   `libmozavutil`, `libnss3`-folded, `libxul`) + 3 declared in NSS gyp
   (`libfreebl3`, `libsoftokn3`, `libnssckbi`). The full table is §2.
2. **`-shared` on this toolchain does not produce a glibc-style DSO.** It
   produces an **ELF `ET_REL` "shared object"** (relocatable, no `.dynamic`,
   no `.dynsym`, no SONAME, version scripts effectively inert). Probes in §3.2.
3. **`-Wl,-z,defs` is not the blocker.** The MorphOS `ld` emulation refuses
   undefined symbols on `-shared` links *even without* `-z defs`; the only
   escape hatches are `-Wl,--unresolved-symbols=ignore-all` (must come *after*
   `-z defs`) or `-Wl,--warn-unresolved-symbols`. Conversely, `-z defs` is
   *satisfiable* if every symbol is linked in (compat objects, static libs).
   `MOZ_NO_WLZDEFS` would change nothing here.
4. **`-nostartfiles` is mandatory and sufficient to kill the `crt0i.o` →
   `main` reference** (the failure in attempt-32). It does *not* by itself make
   libc-gap symbols resolve: under `-noixemul` (`-mclib=libnix`) `-lc` is
   `…/lib/libnix/libc.a`, which **lacks** `getpagesize, mmap, munmap, fsync,
   pread, pwrite, utimes, readlink` entirely (verified with `nm`; the
   trampoline copies live only in the non-libnix `libc.a` and need
   `crt0i.o`'s `_ixbasearray`, i.e. exactly what `-nostartfiles` removes).
   The in-tree provider is the mfbt shim — which currently **misses
   `utimes()` and `readlink()`** (both referenced by `sqlite3.o`, which is now
   linked statically into libxul/programs and into libsoftokn3).
5. **NSPR's `prlink.o` calls `dlopen/dlsym/dlclose` and nothing in the MorphOS
   build adds `-ldl`.** `…/lib/libnix/libdl.a` provides them (verified);
   without `-ldl`, `libxul.so`/programs/`libnss3.so` will fail on `dlopen`.
6. **Dead contexts:** the objdir emits `Makefile`+`backend.mk` for the gyp
   shared targets `nss_nss3`, `smime_smime3`, `ssl_ssl3`, `util_nssutil3` and
   for `toolkit/library/gtest` (`xul-gtest-real`), but none of them is in the
   build graph (§1, §2.4). Do not "fix" them; do not accidentally enable them.
7. **Program links vs. ET_REL `.so`:** the MorphOS `ld` cannot resolve a `.so`
   with `-l` (only `.a`), and passing a tree-built `.so` by full path to a
   program link collides on `__abox__` (the DSO carries it as an ABS symbol
   from collect2). Whatever DSO model the port picks, this has to be answered
   before `powerfox`/`plugin-container`/`xpcshell` link — see §3.4 and §6 item 1.

---

## 1. How to reproduce the enumeration (ground truth)

The tree build is driven by generated make data, not by hand-greps of
`moz.build` (many upstream `SharedLibrary()` declarations are gated off in this
configuration). Use:

```sh
cd obj-morphos
grep -rn "FORCE_SHARED_LIB" --include=backend.mk .      # DSO contexts emitted
grep -o "[^ ]*/target" root.mk                          # compile_targets (all)
sed -n '/^recurse_compile:/p' root-deps.mk              # what actually builds
grep "^<dir>/target:" root-deps.mk                      # dependency edges
grep -rn "^SHARED_LIBRARY :=" --include=backend.mk .    # products (16 dirs)
```

`toolkit/library/gtest/backend.mk` has `FORCE_SHARED_LIB`, but its
`Makefile.in` sets `STANDALONE_MAKEFILE` unless `LINK_GTEST` is defined
(`config/config.mk:36` then skips `backend.mk`), so `make -C
toolkit/library/gtest target` is a no-op in a normal build.

Dead gyp contexts: `nss_nss3`, `smime_smime3`, `ssl_ssl3`, `util_nssutil3`
appear in `root.mk`/`root-deps.mk` **nowhere**; they are emitted because
`gyp.common.AllTargets()` walks every target in `nss.gyp` and its dependencies,
but Mozilla's `security/moz.build` with `MOZ_FOLD_LIBS=1` only consumes the
`*_static` targets.

---

## 2. The full target table

### 2.1 Shared libraries that this build will attempt (11; 1 already fixed)

| # | Product | Declared in (link knob) | objdir | Links (consumers) | MorphOS class |
|---|---|---|---|---|---|
| 1 | `libbrowsercomps.so` | `basilisk/components/build/moz.build:15` `XPCOMBinaryComponent('browsercomps')` → `GeckoSharedLibrary` (`build/gecko_templates.mozbuild:159`, sets `FORCE_SHARED_LIB`, `IS_COMPONENT`) | `basilisk/components/build` | dlopen'd as an XPCOM component at runtime; links `libxul.so`, `libnss3.so` | **(a) fold into xul** |
| 2 | `liblgpllibs.so` | `config/external/lgpllibs/moz.build:12` `GeckoSharedLibrary('lgpllibs', linkage=None)` | `config/external/lgpllibs` | linked into `libxul.so` (`toolkit/library/backend.mk` `SHARED_LIBS`); its path anchors the FFVPX `mozav*` dlopen (`FFVPXRuntimeLinker.cpp:72–98`) | **(a) static** + FFVPX path patch |
| 3 | `libmozsqlite3.so` | `platform/db/sqlite3/src/moz.build:11–18` — **already fixed**: MorphOS takes `Library('sqlite')`, else `GeckoSharedLibrary('sqlite', …)` | `db/sqlite3/src` (stale) | `libxul`, `libsoftokn3` (gyp `use_system_sqlite=1`), any `USE_LIBS 'sqlite'` | **(a) done** |
| 4 | `libhunspell.so` | `extensions/spellcheck/hunspell/src/moz.build:23–33` (`SunOS` → `FINAL_LIBRARY='xul'`, else `SharedLibrary('hunspell')`) | `extensions/spellcheck/hunspell/src` | `libxul` (`toolkit/library/moz.build:198`) | **(a) static**, MorphOS joins the SunOS branch |
| 5 | `libmozavcodec.so` | `media/ffvpx/libavcodec/moz.build:21` `SharedLibrary('mozavcodec')` (+`SYMBOLS_FILE`) | `media/ffvpx/libavcodec` | `dlopen` via `FFVPXRuntimeLinker.cpp:108` (`PR_LoadLibrary`); links `libmozavutil.so` (backend `SHARED_LIBS`) | **(b) keep shared, fix link** |
| 6 | `libmozavutil.so` | `media/ffvpx/libavutil/moz.build:21` `SharedLibrary('mozavutil')` | `media/ffvpx/libavutil` | `dlopen` via `FFVPXRuntimeLinker.cpp:102` | **(b)** |
| 7 | `libnss3.so` (folded NSS+NSPR) | `security/moz.build:7–35` — `if CONFIG['MOZ_FOLD_LIBS']: GeckoSharedLibrary('nss', linkage=None)`, `SHARED_LIBRARY_NAME='nss3'`; static inputs listed at `:14–22` | `security` | `libxul`, every program, `libbrowsercomps`, and the 3 NSS module DSOs (`SHARED_LIBS += $(DEPTH)/security/libnss3.so`) | **(b) keep shared, fix link** |
| 8 | `libfreebl3.so` | `security/nss/lib/freebl/freebl.gyp:590` `'<'(freebl_name)` target, `type: shared_library`; pulled by `nss.gyp:24–27` | `security/nss/lib/freebl/freebl_freebl3` | `PR_LoadLibrary` loader in `lib/freebl/genload.c`; used on the FIPS path (`disable_fips=1` in this build) | **(b)** or drop for MorphOS (FIPS-only) |
| 9 | `libsoftokn3.so` | `security/nss/lib/softoken/softoken.gyp:78–98` `softokn3` | `security/nss/lib/softoken/softoken_softokn3` | NSS PKCS#11 module, loaded by `pk11load.c` (`PR_LoadLibraryFromOrigin`); links `libnss3.so` + **sqlite (now static)** | **(b)** keep; compat shim needed; **(a) fallback** = NSS_STATIC_SOFTOKEN path |
| 10 | `libnssckbi.so` | `security/nss/lib/ckfw/builtins/builtins.gyp:9–53`; pulled by `nss.gyp:52–56` (`disable_ckbi==0`, default 0 at `coreconf/config.gypi:145`) | `security/nss/lib/ckfw/builtins/builtins_nssckbi` | NSS built-in trust module (loaded from the module DB) | **(b)** |
| 11 | `libxul.so` | `toolkit/library/moz.build:14–21,60` `Libxul('xul')` → `GeckoSharedLibrary('xul', linkage=None)`; `FORCE_STATIC_LIB`/`libxul_s.a` | `toolkit/library` | every program, `libbrowsercomps` (`SHARED_LIBS`) | **(b) keep shared, fix link** |

Notes:
* Gating knobs verified in this tree: `MOZ_FOLD_LIBS=1`
  (`obj-morphos/config.status`, `old-configure.in` MorphOS case);
  `MOZ_BUILD_NSPR=1`; `MOZ_GLUE_IN_PROGRAM=1`; `NSS_DISABLE_DBM=1`,
  `NSS_DISABLE_LIBPKIX=1`; `disable_ckbi` default 0; `disable_fips`
  (`coreconf/config.gypi:167–172`, `NSS_FIPS_DISABLED`).
* The gyp `OS` variable is **`None`** for MorphOS (`build/gyp_base.mozbuild:16–27`
  has no MorphOS entry), so all `OS=="linux"` branches in NSS are off
  (`freeblpriv3`, `nsssysinit`, `-ldl -lc` — all Linux-only). Adding
  `'MorphOS': 'morphos'` makes this explicit (NSS-NOTES §3.3).
* The **static/shared knobs that exist per target** are, in order of preference:
  `if CONFIG['OS_TARGET'] == 'MorphOS': Library(...)` (sqlite pattern),
  `FINAL_LIBRARY = 'xul'` (hunspell-SunOS / toolkit-components pattern),
  `MOZ_FOLD_LIBS` branch (NSPR + NSS), gyp `moz_fold_libs`/`disable_*`
  variables (NSS), and only then `-nostartfiles` link fixes.

### 2.2 Target programs (not DSOs — ordinary links with `crt0i.o`/`main`)

| Product | Declared in | Notes |
|---|---|---|
| `powerfox` | `basilisk/app/moz.build:11` `GeckoProgram(CONFIG['MOZ_APP_NAME'])` | links `libxul.so`, `libnss3.so` |
| `plugin-container` | `ipc/app/moz.build:6` `GeckoProgram(CONFIG['MOZ_CHILD_PROCESS_NAME'], linkage='dependent')` | links xul+nss |
| `xpcshell` | `js/xpconnect/shell/moz.build:6` | links xul+nss |
| `certutil` | `security/nss/cmd/certutil/certutil.gyp` → gyp executable | links `libnss3.so` |
| `pk12util` | `security/nss/cmd/pk12util/pk12util.gyp` → gyp executable | links `libnss3.so` |
| `updater` | `toolkit/mozapps/update/updater/moz.build:6–9` (`Program('updater')` on non-cocoa) | static libs only, `MOZ_UPDATER=1` |

These are **not** affected by a `-nostartfiles` addition to `DSO_LDOPTS`
(which is used only by `MKSHLIB`/`MKCSHLIB`; `old-configure.in:504–505`,
`config/rules.mk:504–517`, `:760–775`).

### 2.3 Host tools (ignore for DSO purposes)

`nsinstall_real` (`config/moz.build:30`), `brotli` (`modules/brotli/moz.build:46`),
`mar` (`modules/libmar/tool/moz.build:10`), `mbsdiff`
(`other-licenses/bsdiff/moz.build:10`). `signmar` is gated on
`MOZ_ENABLE_SIGNMAR=''` → not built; `build/clang-plugin`,
`config/moz.build:37 action_cl` (Windows) not built.

### 2.4 Upstream `SharedLibrary()`/`GeckoSharedLibrary()` declarations that are
NOT built in this configuration (and why)

Windows-only: `accessible/interfaces/{ia2,msaa}`, `build/win32/crashinjectdll`,
`mailnews/mapi/*` (build app is `../basilisk`), `dom/plugins/ipc/hangui`,
`widget/gtk/*`, `xulrunner/*`. Platform-gated out: `build/clang-plugin`;
`config/external/icu` (`MOZ_ICU_DATA_ARCHIVE=1` → `Library('icu')`,
`config/external/icu/moz.build:12–20`); `dom/media/gmp-plugin*` (`MOZ_GMP=''`);
`gfx/angle` (`MOZ_ANGLE_RENDERER=''`); `js/src` (`JS_SHARED_LIBRARY` unset);
`layout/media` (`GKMEDIAS_SHARED_LIBRARY` unset → `Library('gkmedias')`);
`ldap/*` (`MOZ_LDAP_XPCOM=''`); `memory/{mimalloc,replace/*}`
(`MOZ_MEMORY`/`MOZ_MIMALLOC`/`MOZ_REPLACE_MALLOC` unset); `mozglue/build`
(`OS_TARGET` not WINNT/Darwin → `Library('mozglue')`); all `testing/*` and
`security/manager/ssl/tests/*` (`ENABLE_TESTS=''`).

Dead-but-emitted gyp contexts: `nss_nss3`, `smime_smime3`, `ssl_ssl3`,
`util_nssutil3`, plus `toolkit/library/gtest` (`libxul-gtest-real`).

---

## 3. The flags story (what `-shared` does on this toolchain)

### 3.1 Where the flags come from

* `old-configure.in:613–620` (generic GNU block): `DSO_LDOPTS='-shared'` plus
  `-Wl,-z,defs` unless `MOZ_NO_WLZDEFS` is set (`:618`).
  Actual value: `DSO_LDOPTS = -shared -Wl,-z,defs` (`config.status`).
* `old-configure.in:504–505`: `MKSHLIB='$(CXX) $(CXXFLAGS) $(DSO_PIC_CFLAGS)
  $(DSO_LDOPTS) -Wl,-h,$(DSO_SONAME) -o $@'`, `MKCSHLIB` likewise with `$(CC)`.
* `config/rules.mk:760–775`: the `$(SHARED_LIBRARY)` recipe = `$(EXPAND_MKSHLIB)
  … $(STATIC_LIBS) … $(SHARED_LIBS) $(EXTRA_DSO_LDOPTS) $(MOZ_GLUE_LDFLAGS)
  $(EXTRA_LIBS) $(OS_LIBS)`.
* `config/rules.mk:397–417`: `SYMBOLS_FILE` → `-Wl,--version-script,<file>`
  (because `GCC_USE_GNU_LD=1`).
* `old-configure.in:509–529`: the MorphOS case (currently only defines and
  `ac_cv_func_posix_fadvise/fallocate`); `-noixemul` → `-mclib=libnix`
  (driver mapping, verified with `-###`).
* Evidence of the failure mode: `logs/attempt-32-full-build.log:12047–12068`
  (full command line + `libnix/crt0i.o … undefined reference to 'main'` +
  `getpagesize/utimes/fsync/mmap/munmap/readlink` + `-z text ignored`).

### 3.2 Probes (reproducible; `/tmp/opencode/dso-probe`)

| # | Command (abridged) | Result |
|---|---|---|
| A | `ppc-morphos-gcc -noixemul -shared -Wl,-z,defs -o a.so t.o` | **FAIL** `libnix/crt0i.o: in function 'innercallmain' … undefined reference to 'main'` — matches attempt-32 |
| B | `… -shared -nostartfiles -Wl,-z,defs` | **OK**; only `warning: cannot find entry symbol __start; defaulting to 00000054` |
| C | `… -shared -nostartfiles -Wl,-z,defs` with `getpagesize()` | FAIL `undefined reference to 'getpagesize'` |
| D | same as C **without** `-z defs` | **same FAIL** → `-z defs` is not the gate; the MorphOS ld emulation refuses undefined symbols itself |
| E | C + a compat object defining the symbol | OK (full-resolution route works) |
| F | truly-undefined symbol with/without `-z defs` | both FAIL |
| K | `-Wl,--unresolved-symbols=ignore-all` | OK |
| L | `-Wl,--warn-unresolved-symbols` | OK (warning only) |
| M | `-Wl,--allow-shlib-undefined` | no effect |
| N | `-Wl,-z,defs -Wl,--unresolved-symbols=ignore-all` | OK — **last flag wins** |
| O | `-Wl,--unresolved-symbols=ignore-all -Wl,-z,defs` | FAIL |
| P | version script + `-Wl,-h,libfoo.so` | accepted, no error; but `readelf -h` → `Type: REL`, `readelf -d` → *"There is no dynamic section in this file"*; given symbols survive in `.symtab` |
| Q | program link `-L. -lfoo` against `libfoo.so` | `cannot find -lfoo … have you installed the static version of the foo library?` |
| R | program link `<abs>/libfoo.so` by path | FAIL `multiple definition of '__abox__'` (the DSO carries it as ABS from collect2's `--defsym __abox__=1`) |
| S | `nm …/lib/libnix/libc.a` for the gap set | `utimes, readlink, getpagesize, mmap, munmap, fsync, pread, pwrite` → **0 hits**; the non-libnix `libc.a` has trampolines needing `crt0i.o`'s `_ixbasearray` common |
| T | `nm …/config/external/nspr/pr/prlink.o` | `U dlopen`, `U dlsym`, `U dlclose`; `-ldl` resolves them against `libnix/libdl.a` |

### 3.3 What `-nostartfiles` would/wouldn't fix

| Fixes | Doesn't fix |
|---|---|
| Removes `libnix/crt0i.o` (and `crtn`) from the DSO link → the `main` reference disappears. | Undefined libc-gap symbols: `-lc` is `libnix/libc.a` which lacks them (§3.2 S). |
| Makes DSO links reachable at all (`B`, `E`, `K`, `L`). | The ET_REL output model (P): still no `.dynamic`/SONAME/versions; the port must define how these objects are found and resolved at runtime. |
| Keeps `-z defs` satisfiable *if* the link provides every symbol. | Program-vs-`.so` linking (Q, R) — separate decisions. |
| | `dlopen` from NSPR (T) needs `-ldl` regardless of `-nostartfiles`. |

### 3.4 The three possible link models (pick one)

* **S1 — full resolution (keep `-z defs`/current ld semantics):** each DSO
  links compat objects + the static pieces whose symbols it needs. Most
  conservative; produces no undefined symbols at all.
* **S2 — deferred resolution (MorphOS shared-object model):** add
  `-Wl,--unresolved-symbols=ignore-all` *after* `-z defs` for DSO links only
  (DSO_LDOPTS), letting the MorphOS loader resolve `libc`/NSPR/etc. from the
  process and other loaded objects. This matches the ET_REL output shape and
  requires `--export-dynamic` (or equivalent) on programs so the symbols the
  DSOs need are actually visible. **Needs an on-target `dlopen` smoke test
  before any of the class-(b) work is worth doing.**
* **S3 — single binary:** convert every DSO to `Library()`/`FINAL_LIBRARY='xul'`
  (the port's stated direction, `PORTING-NOTES.md` M2 "the MorphOS-sane
  single-binary model"). Works for hunspell/lgpllibs/browsercomps/sqlite;
  does **not** work for libxul (`GeckoProgram(linkage='dependent')` expects
  `libxul.so` via `USE_LIBS 'xul'`) and for anything loaded by name at runtime
  (NSS modules, ffvpx) without source changes.

The recommendation per target in §4 assumes S1/S2 for the irreducible DSOs and
S3 where the tree already offers it.

---

## 4. Per-target recommendations

### (a) Convert to static / folded

**4.1 `db/sqlite3/src` — DONE.** Keep
`platform/db/sqlite3/src/moz.build:11–18` (`Library('sqlite')` for MorphOS).
Consequences to complete: `sqlite3.o`'s refs to `getpagesize, utimes, fsync,
mmap, munmap, readlink` now land in **libxul/programs** (compat shim covers all
but `utimes`/`readlink` — extend `platform/mfbt/MorphOSCompat.c`, §4.6) and in
**libsoftokn3** (needs the shim or S2). Do not re-add the DSO.

**4.2 `extensions/spellcheck/hunspell/src`** — edit
`platform/extensions/spellcheck/hunspell/src/moz.build`:
```python
if CONFIG['OS_TARGET'] in ('SunOS', 'MorphOS'):
    FINAL_LIBRARY = 'xul'
else:
    SharedLibrary('hunspell')
    USE_LIBS += ['mozglue']
```
`toolkit/library/moz.build:195–198` (`USE_LIBS += ['hunspell']`) then resolves
to the folded static lib; no consumer change.

**4.3 `config/external/lgpllibs`** — edit `platform/config/external/lgpllibs/moz.build`:
```python
if CONFIG['OS_TARGET'] == 'MorphOS':
    Library('lgpllibs')
else:
    GeckoSharedLibrary('lgpllibs', linkage=None)
SHARED_LIBRARY_NAME = 'lgpllibs'   # ignored for a static lib
```
`libxul` then statically contains soundtouch. Two follow-ups:
* `dom/media/platforms/ffmpeg/ffvpx/FFVPXRuntimeLinker.cpp:70–98` uses
  `lgpllibs`'s path as the anchor for `mozavutil.so`/`mozavcodec.so`. Replace
  with the executable/app directory (`PathService::Get(base::FILE_EXE,…)` or
  `nsDirectoryService::kXCurProcD`) for MorphOS.
* Licensing: lgpllibs isolates LGPL (libsoundtouch) from the MPL for relink
  purposes; folding it is a policy decision for an unofficial port — document
  it in PORTING-NOTES.

**4.4 `basilisk/components/build` (browsercomps)** — edit
`basilisk/components/build/moz.build`:
```python
# replace XPCOMBinaryComponent('browsercomps')
FINAL_LIBRARY = 'xul'
```
`FINAL_LIBRARY` conflicts with `FORCE_SHARED_LIB`/`IS_COMPONENT`
(`python/mozbuild/mozbuild/frontend/emitter.py:476–503`), so both go. Precedent:
`toolkit/components/build/moz.build:14`, `xpfe/components/build/moz.build:10`
(`FINAL_LIBRARY = 'xul'`). `nsModule.cpp` ends with
`NSMODULE_DEFN(nsBrowserCompsModule)`, which is collected through the
`.kPStaticModules` section (`xpcom/components/Module.h:132–150`) — verify the
module is still found at runtime (`about:` pages, feed sniffer, directory
provider). If static component registration turns out not to work on MorphOS,
keep the DSO and apply (b).

### (b) Keep shared, fix the link

**4.5 Configure-level, all DSOs (the one mandatory edit)** — in
`platform/old-configure.in`, after the generic `DSO_LDOPTS` block
(`:613–620`), add a MorphOS case, e.g.:
```sh
case "$target" in
*-morphos*)
  # MorphOS: no shared libc; -shared must not pull libnix/crt0i.o (needs main).
  DSO_LDOPTS="$DSO_LDOPTS -nostartfiles"
  case "$MOZ_MORPHOS_DSO_UNRESOLVED" in
  ignore) DSO_LDOPTS="$DSO_LDOPTS -Wl,--unresolved-symbols=ignore-all" ;;  # S2
  warn)   DSO_LDOPTS="$DSO_LDOPTS -Wl,--warn-unresolved-symbols" ;;        # S2'
  esac
  ;;
esac
```
Effect: only `MKSHLIB`/`MKCSHLIB` (DSO links) change; programs keep `crt0i.o`
and `main`. Order matters: the `ignore-all` flag must come **after**
`-z defs` (probe O). Choose S1 (no extra flag) or S2 (ignore-all) per §3.4.

**4.6 `platform/mfbt` — make the compat shim a linkable unit** (needed for S1,
and for the NSS module DSOs which embed sqlite):
```python
if CONFIG['OS_TARGET'] == 'MorphOS':
    Library('morphoscompat')
    SOURCES += ['MorphOSCompat.c']        # move out of the unconditional list
    EXPORTS.mozilla += ['MorphOSCompat.h']
```
Then either add `USE_LIBS += ['morphoscompat']` in the affected moz.build
targets, or in the NSS gyp via a MorphOS branch in `config.gypi`
(`'libraries': ['morphoscompat']`, which `gyp_reader.py:219–227` turns into
`USE_LIBS`). `libxul`/programs already get the shim through mfbt; the new
target exists for the standalone DSOs. **Also extend the shim with `utimes()`
and `readlink()`** (both currently missing; `sqlite3.o` needs them, and no
libnix lib provides them).

**4.7 `libxul.so` (`toolkit/library`)** — keep shared (the tree's program
model needs `USE_LIBS 'xul'`); apply 4.5 (`-nostartfiles`) and add `-ldl`
(4.10). All other gaps are covered in-tree (mfbt shim + everything else
statically linked). Verify with `nm -u`/`readelf` after the first successful link.

**4.8 `libnss3.so` (folded, `security/moz.build:7–35`)** — keep shared: it is
the shared NSPR carrier for the NSS module DSOs (`nspr_libs='nss'`), and all
its inputs are static (`nss3_static, nssutil, smime3_static, ssl, nspr4, plc4,
plds4, fallible`). Apply 4.5 + `-ldl`. NSS library code is not known to use the
libc gaps (NSS-NOTES §6); confirm with `nm -u`.

**4.9 NSS module DSOs (`libfreebl3.so`, `libsoftokn3.so`, `libnssckbi.so`)**
— prerequisites and options:
1. **`platform/security/generate_mapfile.py:20–21` still rejects
   `OS_ARCH=MorphOS`** — required to generate `out.freebl.def`,
   `out.softokn.def`, `out.nssckbi.def` (each DSO's `SYMBOLS_FILE`). Add
   `MorphOS` to the whitelist, treated like Linux (no leading underscore).
2. Apply 4.5 (all three need `-nostartfiles`; they link `libnss3.so` +
   static libs).
3. `libsoftokn3.so` now embeds `sqlite3.o` (static) and therefore needs the
   compat symbols → add `morphoscompat` to its link (4.6) or use S2.
   `libfreebl3.so`/`libnssckbi.so` are expected clean; verify with `nm -u`.
4. `libfreebl3.so` is only used on the FIPS path (`disable_fips=1` here); if
   the port wants fewer moving parts, a MorphOS condition on `nss.gyp:17–27`
   (`nss_libs` dependencies) can drop it — but keep the gyp graph honest and
   note the FIPS consequence.
5. **Fallback if runtime loading of these DSOs fails:** NSS already ships the
   static-softoken mechanism — `pk11wrap_static` + `softokn_static` +
   `NSS_STATIC_SOFTOKEN` (`lib/pk11wrap/pk11wrap.gyp:10–20`,
   `lib/softoken/softoken.gyp:10–31`, consumers in `lib/pk11wrap/pk11load.c`
   under `#ifdef NSS_STATIC_SOFTOKEN`). A MorphOS gyp condition would point
   `nss3_deps`/`nss3_static` at `pk11wrap_static` and `softokn_static`. This
   requires the module DB to register softoken as built-in — treat as a
   project, not a quick edit.

**4.10 `dlopen` for NSPR (`prlink.o`)** — add `-ldl` for MorphOS to
`OS_LIBS`. Concretely, in `platform/old-configure.in` MorphOS case (or the
morphos branch of `security/nss/coreconf/config.gypi` for NSS-internal links):
```sh
*-morphos*)
  OS_LIBS="$OS_LIBS -ldl"
  ;;
```
`libnix/libdl.a` provides `dlopen/dlsym/dlclose` (verified). Needed by
`libxul.so`, all programs, and `libnss3.so` (all contain `libnspr4.a`).

**4.11 `libmozavcodec.so` / `libmozavutil.so`** — keep shared (class b):
`FFmpegLibWrapper::Link()` only works through loaded `PRLibrary` handles
(`dom/media/platforms/ffmpeg/FFmpegLibWrapper.cpp:35+`), so a static
conversion needs a source patch; not proposed here. Apply 4.5; verify `nm -u`;
note the `libavcodec → libavutil` `SHARED_LIBS` edge stays.

### (c) Not in scope

Host programs (2.3), target programs (2.2), dead contexts (2.4). For target
programs the only cross-cutting needs are `-ldl` (4.10) and the shim's
`utimes`/`readlink` (4.6).

---

## 5. Reusable static paths already in the tree (task 3)

**5.1 `MOZ_FOLD_LIBS`-driven (the actual fold machinery):**

| File | What it does |
|---|---|
| `config/external/nspr/pr/moz.build:6–9` | `if MOZ_FOLD_LIBS: Library('nspr4')` else `SharedLibrary` |
| `config/external/nspr/libc/moz.build:6–11` | same for `plc4` |
| `config/external/nspr/ds/moz.build:6–9` | same for `plds4` |
| `security/moz.build:7–35` | fold branch builds the single `libnss3.so` from static `nss3_static`, `nssutil`, `smime3_static`, `ssl` + the NSPR statics; sets `gyp_vars['moz_fold_libs']=1`, `gyp_vars['nspr_libs']='nss'` |
| `security/nss/nss.gyp:28–36, 104–110` | with `moz_fold_libs==1`: `nss3_static`, `smime3_static` exist and the shared `nss3/smime3/sqlite3/ssl3/nssutil3` targets are *not* dependencies |
| `security/nss/lib/softoken/softoken.gyp:84–94`, `lib/smime/smime.gyp:65`, `lib/freebl/freebl.gyp:658–664` | fold mode links the folded library instead of NSS DSOs |
| `lib/pk11wrap/pk11wrap.gyp:10–20` + `lib/softoken/softoken.gyp:10–31` | **static-softoken**: `pk11wrap_static` + `softokn_static` + `NSS_STATIC_SOFTOKEN` (the fallback for `libsoftokn3.so`) |

Caveat: `security/moz.build`'s **`else` branch (non-fold) is not a static
path** — it references the *shared* gyp targets `nss3/smime3/ssl3/nssutil3`
via `USE_LIBS`. Do not reuse it as-is; reuse the *static* `*_static` targets
that the fold branch already pulls in.

**5.2 Static-by-default precedents (per-OS overrides, not `MOZ_FOLD_LIBS`):**

| File | Pattern |
|---|---|
| `extensions/spellcheck/hunspell/src/moz.build:23–33` | SunOS folds into xul → extend to MorphOS |
| `config/external/icu/moz.build:12–20` | `MOZ_ICU_DATA_ARCHIVE=1` → `Library('icu')` (already active here) |
| `mozglue/build/moz.build:6–10` | `Library` unless WINNT/Darwin (already active) |
| `layout/media/moz.build:8–16` | `Library('gkmedias')` unless `GKMEDIAS_SHARED_LIBRARY` (already active) |
| `js/src/moz.build:665–669` | shared only `if CONFIG['JS_SHARED_LIBRARY']` (not active) |
| `db/sqlite3/src/moz.build:11–18` | the port's own `OS_TARGET == 'MorphOS'` → `Library('sqlite')` |

**5.3 Not reusable:** the four dead gyp DSO contexts (§1) and `xul-gtest-real`
(`toolkit/library/gtest/Makefile.in`, STANDALONE_MAKEFILE guard).

---

## 6. Ordered checklist

1. **Decide the DSO model** (S1 full-resolution vs S2 deferred-resolution;
   §3.4). Everything else depends on this and on one runtime fact: **can
   MorphOS load the ET_REL `.so` this ld produces (`dlopen`/elf loader), and
   does it resolve undefined symbols from the process?** Smoke-test on target
   with a 5-line probe `.so` before investing in class-(b) work.
2. **Configure:** add `-nostartfiles` to `DSO_LDOPTS` for MorphOS
   (`old-configure.in`, after `:620`); add `-ldl` to `OS_LIBS` (§4.5, §4.10);
   re-run `./mach configure` so `autoconf.mk` updates.
3. **Verify the sqlite fix end-to-end:** `db/sqlite3/src` must show
   `FORCE_SHARED_LIB` gone after the next backend run, and `libxul`/`programs`
   must link with `sqlite3.o` inside.
4. **Extend `platform/mfbt/MorphOSCompat.c` with `utimes()` and `readlink()`**
   (and, if S1 is chosen, split the shim into a `Library('morphoscompat')` that
   DSOs can link, §4.6).
5. **Static conversions:** hunspell (§4.2), lgpllibs (§4.3 + FFVPX path patch),
   browsercomps (§4.4).
6. **NSS:** fix `security/generate_mapfile.py` for MorphOS (§4.9.1); then
   `nm -u` the three module DSOs' link failures and satisfy only what is
   actually undefined (expected: only `libsoftokn3.so` needs the sqlite gap
   set). If runtime loading fails, fall back to the `NSS_STATIC_SOFTOKEN`
   path (§4.9.5).
7. **First full link attempt**, then audit every DSO with
   `nm -u <dsl>` / `readelf -h/-d`:
   `libxul.so, libnss3.so, libfreebl3.so, libsoftokn3.so, libnssckbi.so,
   libmozavcodec.so, libmozavutil.so, libhunspell.so/…` (whichever remain).
8. **Program links:** confirm `powerfox`/`plugin-container`/`xpcshell`/
   `certutil`/`pk12util`/`updater` link against the DSO outputs (probe R risk:
   `__abox__` multiple definition; if it fires, decide whether MorphOS's ld
   should be fed the `.so` differently or the tree's `SHARED_LIBS` handling
   needs a MorphOS branch).
9. **Runtime smoke tests:** `certutil -L` (nssckbi + softokn3), a TLS
   handshake (needs the freebl RNG fix, NSS-NOTES §4), VP8/VP9/FLAC playback
   (ffvpx), `about:` pages/feed sniffer (browsercomps if folded).
10. **Update the notes** (`PORTING-NOTES.md` M3, `NSS-NOTES.md` §5/§7) with the
    outcome; keep `DSO-AUDIT.md` as the single source for the target list.

---

## Appendix A — probe recipes

```sh
GCC=$MORPHOS_WORK/dev/toolchain/.pkg/gg/bin/ppc-morphos-gcc
cd /tmp/opencode/dso-probe
printf 'int foo(void){return 42;}\n' > t.c && $GCC -c t.c -o t.o
$GCC -noixemul -shared -Wl,-z,defs -o a.so t.o            # A: crt0i/main error
$GCC -noixemul -shared -nostartfiles -Wl,-z,defs -o b.so t.o   # B: OK
printf 'int nosuch(void); int q(void){return nosuch();}\n' > un.c
$GCC -c un.c && $GCC -noixemul -shared -nostartfiles -o i.so un.o  # F: FAIL
$GCC -noixemul -shared -nostartfiles -Wl,--unresolved-symbols=ignore-all -o k.so un.o  # K: OK
$GCC -noixemul -shared -nostartfiles -Wl,-z,defs -Wl,--unresolved-symbols=ignore-all -o p1.so un.o  # N: OK
readelf -h b.so && readelf -d b.so                        # P: REL, no .dynamic
```

## Appendix B — one-line answers to the audit questions

* DSO targets besides sqlite: **10** (browsercomps, lgpllibs, hunspell,
  mozavcodec, mozavutil, nss/folded libnss3, freebl3, softokn3, nssckbi,
  xul). Programs: 6. Host tools: 4. Dead contexts: 5.
* Top 3 required changes: (1) `-nostartfiles` on DSO links + choice of
  unresolved-symbol policy; (2) NSS link prerequisites (`generate_mapfile.py`
  MorphOS, compat shim for sqlite-in-softokn3, `-ldl` for NSPR);
  (3) static/fold conversions that have in-tree precedent (hunspell,
  lgpllibs, browsercomps) + shim `utimes`/`readlink`.
* Unexpected: ET_REL "shared objects" (no `.dynamic`/SONAME, version scripts
  inert); ld refuses undefined without `-z defs`, so `MOZ_NO_WLZDEFS` is a red
  herring; program links can't use `-l` for `.so` and collide on `__abox__`
  when given the path; NSPR needs `-ldl` that nothing adds; libnix `libc.a`
  lacks the whole gap set that the shim covers; 5 dead DSO contexts sit in the
  objdir waiting to mislead.

## 5. Link-stage status (2026-10-17)

The static/fold decisions above were executed on branch `morphos`:

| item | outcome |
|---|---|
| 2.1 #1 `browsercomps` | folded into xul |
| 2.1 #2 `lgpllibs` | static `Library` |
| 2.1 #3 `sqlite` | static `Library` on MorphOS |
| 2.1 #4 `hunspell` | folded (joins the SunOS branch) |
| 2.1 #5/#6 `mozavutil`/`mozavcodec` | static, linked into xul; `FFVPXRuntimeLinker.cpp` binds entry points through a static symbol table, no path probing at runtime (FFmpeg-58 names stay null exactly as `PR_FindSymbol` left them; this ffvpx is libavcodec 60) |
| 2.1 #7 `nss3` | plain static `Library('nss')` — no `.so`, no symbols file |
| 2.1 #8 `freebl3` | dropped (`disable_fips=1`; FIPS-only) |
| 2.1 #9 `softokn3` | static softoken via the `NSS_STATIC_SOFTOKEN` route; its DB is the static in-tree sqlite (gyp `link_settings` do not reach static-only targets, so the dependency is explicit) |
| 2.1 #10 `nssckbi` | `nssckbi_static` + `NSS_STATIC_CKBI`: `pk11load.c` binds the roots module directly, `NSSCKBI_GetFunctionList` (softoken defines `C_GetFunctionList` too) |
| 2.1 #11 `libxul` | static (everything-static model) |
| 2.2 programs | `updater` not built on MorphOS; `certutil`/`pk12util` link with `NSS_USE_STATIC_LIBS` and the compat shim |
| 4.6 `morphoscompat` | implemented: the shim builds as its own static library (`platform/mfbt/morphoscompat/`), linked by libxul, the programs and the NSS cmd tools (gyp `libraries` entry on the existing `morphos==1` condition) |
| packaging | `basilisk/installer/package-manifest.in` skips every folded `.so` (and the updater entries) under `XP_MORPHOS` |

Verification performed while folding: a manual `certutil` link resolves
`NSC_GetInterface`, `NSC_ModuleDBFunc`, `NSSCKBI_GetFunctionList`,
`sqlite3_open`/`sqlite3_mprintf` and `RNG_SystemRNG` from static archives,
and all 22 ffvpx symbols referenced by `FFmpegLibWrapper.o` are defined in
the now-static ffvpx libraries.  Nothing in NSS is `dlopen()`ed any more.

On-target follow-ups: once `certutil` runs in the guest, confirm the
built-in roots load (`"Root Certs"` present, `SECMOD_HasRootCerts()` true)
and exercise the ffvpx wrapper when media is enabled.

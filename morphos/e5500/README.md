# Working X5000/e5500 O3NV checkpoint

`reference.json` identifies the existing working executable and frozen private
ZIP. Its source is application `faf09e50a9b789c095676e1077569d558e2abcf1`,
engine `66db3c83d2010efdcf6ee307fd5f365612509486`, plus the one-line libjpeg
`HAVE_ALTIVEC` guard. Later fullscreen, trace and FastMem changes are outside
that artifact. Engine commit `18b037c554` records that exact guard. The application and engine
tag `x5000-e5500-o3nv-20261028` freeze this checkpoint. No binary is stored here.

This is the e5500/P5040 lane: it uses `isel` and is not a generic scalar/G4
binary. Keep the AltiVec and non-AltiVec CPU lanes separate from JIT/NONE policy.
The working build keeps the 32-bit MorphOS/libnix ABI, default Baseline + Ion
(`PPC_OSX`, local `PF_JIT=2`), emulated TLS and no fast-math.

## Current-source build

[current.json](current.json) pins the later build from application `e85613f` /
engine `e290ed87bf`, including fullscreen completion and opt-in blit logging.
It retains the same e5500 O3NV configuration and leaves the tagged reference
unchanged. Workspace files are `pfx5000-current.zip`, `pfx5000-current.tar.gz`
and `InstallX5000Current`; BuildID20261028141131, native43dedea6. All42 ZIP/tar
file hashes/modes and41 manifest entries pass. Static ABI/ISA checks pass,
with unchanged OS-gated SDK VMX helpers. Native paint, address input/navigation and normal Ctrl-Q/rc0 passed on X5000;
this is not a whole-browser speed benchmark.

```text
Execute Work:home/InstallX5000Current Work:home/pfx5000-current.tar.gz Work:home/PFX5000Current20261028
```

Use a new destination and the installer matching this exact archive. Never use
the frozen reference installer with the new transport or replace its hashes
implicitly. Experimental FastMem is excluded from this current browser build.

## Reproduce the build configuration

Use the existing MorphOS cross SDK and libffi setup from `PORTING-NOTES.md`.
The preserved cache intentionally retains the original compiler paths under
`$MORPHOS_WORK/dev/toolchain/.pkg/gg/bin`; `mozconfig` retains the
matching `dev/vendor/pkgconfig` path. These are toolchain prerequisites, not
portable probe results. If moving SDKs, review those paths and the cached
capabilities first. Do not substitute a fresh cache silently: an earlier
fresh configure changed the released cross-configure contract.

From the application source root, use a fresh `obj-e5500-o3nv` directory.
The following prepares that directory and builds; it is a recipe, not a claim
that another build was run when this checkpoint was saved:

```sh
. ../../env.sh
mkdir obj-e5500-o3nv
mkdir obj-e5500-o3nv/config
cp morphos/e5500/reference-config.cache obj-e5500-o3nv/config.cache
cp morphos/e5500/skia-myconfig.mk obj-e5500-o3nv/config/myconfig.mk
export MOZCONFIG="$PWD/morphos/e5500/mozconfig"
./mach build
```

The versioned mozconfig has the same flags/options as the working private
recipe, with only its source/objdir locations made relative to this checkout.
Its CPU/ABI flags are in **both CFLAGS and CXXFLAGS before configure**;
optimization-only placement incorrectly enabled `HAVE_ALTIVEC` in an earlier
attempt. Expected separate configure capability: `HAVE_ALTIVEC` false, selecting
`jsimd_none.c` in libjpeg. Expected generated headers: `HAVE_THREAD_TLS_KEYWORD 1`
and no `HAVE_DLOPEN`, with the two reference hashes in `reference.json`.
`skia-myconfig.mk` supplies `-mlongcall` only in `gfx/skia`, where the observed
PPC32 `R_PPC_REL24` link overflow required it. Install this before compilation;
do not reuse Skia objects previously compiled without it.

The copied cache SHA256 is
`29f5510057ad9369afe2077ec599cc3159853040c2d1e8abead75cb4a8607579`.
The original artifact BuildID is `20261028104959`; a later rebuild can have a
different ID/hash. This recipe does not promise a byte-identical rebuilt ZIP.
The frozen ZIP used the released JIT resource donor, with 36 of its 42 files
unchanged; its exact identity is recorded in `reference.json`.

## Retained validation

Both native shell arms passed 29 semantic checks. Two-run-per-arm X5000 ABBA
forced-interpreter body timings improved 22.533522% for dispatch and 16.276648%
for the representative workload. These timings do not isolate any one flag
and do not measure JIT-generated code or browser/media performance. The full
browser subsequently passed visible paint, about:blank input and normal exit
with native rc=0 on the X5000; the user reports about 20% faster operation.

A later JPEG-startup attempt timed out before chrome; JPEG decoding remains an
open gate, without evidence that decoding caused that startup timeout. The
working executable and ZIP remain unchanged. No new full build, package,
hardware run or VM run was performed when saving this recipe.

## Optional installation of the frozen build

Copy the unchanged `pfx5000.tar.gz` and `InstallX5000` to a writable MorphOS
drawer. From Shell, use absolute paths and a new destination:

```text
Execute Work:home/InstallX5000 Work:home/pfx5000.tar.gz Work:home/PowerFoxX5000
```

The 30-line installer checks the pinned transport and executable hashes,
refuses existing destinations, and uses a dedicated PROGDIR profile. It needs
the SDK tools in `System:Development/gg/bin`. An existing-destination check
returned 20; native `cmp` returned 0. The complete new-destination chain has
not been rerun as one script; its extraction, hashing and browser steps passed
separately. It pins this artifact and must not be reused with a rebuilt archive
unless its two expected hashes are deliberately updated and rechecked.

A subsequent real X5000 five-per-arm interpreter comparison uses those same
pinned shells: body medians691.556→534.073ms and3968.360→3311.529ms, with all
checks passing. Raw times, limits and rerun commands are retained in
[the benchmark kit](../benchmarks/README.md). Keep this separate from browser
performance and executed-JIT results.

## Integrated e5500 scalar fill candidate

[fastmem.json](fastmem.json) pins the newer engine49a3e42 build and its exact
hardware-tested288-byte O2 fill leaf. The global e5500 recipe keeps O3NV; upstream per-file overrides retain O2
for16 hot Skia sources. Generic
and AltiVec builds retain SDK functions after measured regressions. Copy/move
remain in the SDK. Both builds pass. This exact integrated artifact passes X5000 paint, address input/navigation,
Ctrl-Q and actual caller rc0; the native leaf correctness/per-case timings pass.
Workspace files: `pfx5000-fastmem.zip`, `pfx5000-fastmem.tar.gz`,
`InstallX5000FastMem`, `pfx5000-fastmem.sha256`. Use a fresh drawer:

```text
Execute Work:home/InstallX5000FastMem Work:home/pfx5000-fastmem.tar.gz Work:home/PFX5000FastMem20261028
```

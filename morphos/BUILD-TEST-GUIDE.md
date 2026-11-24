# PowerFox on MorphOS: build, test and handover guide

This guide describes the workspace at `$MORPHOS_WORK` as of
2026-10-31. Read [STATUS.md](../../../STATUS.md) for the latest checkpoint and
[HANDOVER.md](../../../HANDOVER.md) for detailed history and receipts. Both the source
and installed binaries can change: check their identities before relying on
any dated result below. Commands are intended for a trusted developer using
this workstation; do not run every test for every change.

## Workspace map

| Location | Purpose |
| --- | --- |
| `dev/ports/powerfox-classic` | Browser application Git repository and `mach` entry point. |
| `dev/ports/powerfox-classic/platform` | UXP engine, a separate Git repository referenced as a submodule by the application. |
| `dev/env.sh` | Cross-toolchain environment for the MorphOS build. |
| `dev/toolchain/.pkg/gg/bin` | Cross compiler and binutils, including `ppc-morphos-gcc`, `ppc-morphos-strip` and `ppc-morphos-objdump`. |
| `dev/notes` | Build identities, individual experiments, fixtures and raw receipts; dated experiments can depend on pinned old binaries. |
| `dev/ports/powerfox-classic/morphos/benchmarks` | Reusable JS workloads, benchmark procedure and saved X5000 results. |
| `ppc-osx-vgpu/runmorphos.sh` | User's interactive QEMU/MorphOS launcher. Its system and optional data disks are writable. |
| `morphos-vnc` | X5000 VNC automation server and instructions. |
| `dev/re-youtube-fix`, `dev/owb`, `dev/sdk-sources` | Research and reference material, including OWB and the MorphOS SDK. Inspect before removing anything. |

There are two CPU lanes and an independent JIT choice:

* **G4/QEMU:** the existing G4 build enables the platform's AltiVec support.
  Use it only on a compatible PPC CPU or configured VM.
* **X5000:** P5040/e5500 has no AltiVec. The e5500 configuration explicitly
  disables AltiVec and VSX; use this binary for the X5000.
* **JIT:** the supplied JIT launchers set `PF_JIT=2`; a CPU lane is not itself
  a JIT/no-JIT selection. A separately configured no-JIT build is possible,
  but its older object directory is not automatically a matched control.

PowerFox must use the MorphOS libnix ABI and must not require `ixemul.library`.
The user permits SDK or diagnostic tools to use ixemul when needed; that does
not change the requirement for the browser itself.

## Inspect and preserve the source first

```sh
cd $MORPHOS_WORK/dev/ports/powerfox-classic
git status --short --branch
git -C platform status --short --branch
git submodule status platform
git -C platform diff --check
git -C platform log -5 --oneline
git log -5 --oneline
```

The engine can contain intentional uncommitted changes, new files and build
experiments. Do not use `git reset --hard`, `git clean`, blanket staging or
change configuration in an existing object directory to make a build work.
Before a build intended for comparison, record both Git HEADs, the tracked diff,
untracked file list and contents, the configuration, toolchain, build ID and
binary hash. A patch from `git diff` does **not** include untracked files.
Keep build logs and input snapshots with the experiment. `git diff --check` is
useful but does not validate runtime behavior.

The separate repositories use local Gitea. For a reviewed, validated change,
commit and push the engine first; then commit and push the updated `platform`
gitlink in the browser repository. Inspect staged files and the remote before
pushing. Never commit profiles, generated builds, private logs or credentials.
A successful commit, push, build, package, VM test and hardware test are distinct
results.

## Build prerequisites and commands

The checked-in recipes expect the existing MorphOS cross SDK and vendor
libraries. The relevant compiler is
`dev/toolchain/.pkg/gg/bin/ppc-morphos-gcc`. Start at the application root:

```sh
cd $MORPHOS_WORK/dev/ports/powerfox-classic
source ../../env.sh
```

For the current G4 optimized lane:

```sh
MOZCONFIG=$MORPHOS_WORK/dev/notes/cpu-cache-optimization-2026-10-30/mozconfig-g4-o3nv-matched ./mach build -j2
```

For the X5000/e5500 optimized lane:

```sh
MOZCONFIG="$PWD/morphos/e5500/mozconfig" ./mach build -j2
```

The object directories are `obj-morphos` and `obj-e5500-o3nv`, respectively.
Build the two lanes sequentially: concurrent builds against the same source
checkout have corrupted `platform/tools/quitter/chrome.manifest` while both
packaged the test extension. After building, check both Git statuses.
The configurations use `-O3`, disable GCC's automatic vectorizer and loop
unrolling, and the e5500 lane specifies its CPU, 32-bit ABI, no AltiVec/VSX and
`-noixemul`. See the actual mozconfigs and `morphos/e5500/README.md` for the
full flags. Do not add e5500 flags to the G4 lane or assume a generic 64-bit
PowerPC ABI is compatible with MorphOS.

On this workstation Python 3.14's default multiprocessing forkserver has
previously failed to bind its socket in the sandbox. If that specific error
occurs, the following tested invocation selects `fork` instead. Substitute the
appropriate absolute G4 mozconfig for the X5000 one when building G4:

```sh
env MOZCONFIG="$PWD/morphos/e5500/mozconfig" python3 -c "import multiprocessing, runpy, sys; multiprocessing.set_start_method('fork'); sys.argv=['platform/mach', 'build', '-j2']; runpy.run_path('platform/mach', run_name='__main__')"
```

Keep the existing object directories' cached configure results intact: their
TLS and dynamic-loading settings matter. If changing the compiler or configure
options, use a separate object directory and requalify it; a casual reconfigure
can silently alter `HAVE_THREAD_TLS_KEYWORD` or `HAVE_DLOPEN`. `-j2` is the
known bounded build setting; save the full log and check the exit status.

Record the actual unstripped native and its hash after a successful build:

```sh
sha256sum obj-morphos/dist/bin/powerfox
sha256sum obj-e5500-o3nv/dist/bin/powerfox
```

These debug executables can be over 2 GB. A successful build is not a release
archive and does not prove a website or hardware run. The browser's JIT mode
may also be affected by existing local or global `PF_JIT`/`PF_NOJIT` variables;
record the settings and use the packaged launcher for normal release testing.
Do not set `PF_NOJIT` to the string `0` expecting that to mean absent: its
presence matters. Use a fresh Shell and the launcher's documented settings.

## Package a build

Normal staging uses the matching object directory:

```sh
gmake -C obj-morphos/basilisk/installer -j1 stage-package
gmake -C obj-e5500-o3nv/basilisk/installer -j1 stage-package
```

These commands modify their stage directories. Do not overwrite a stage that is
being used as evidence or by an active test. Staging alone is not a ZIP or a
complete release. Full Mozilla packaging can be much slower than an
incremental build; an executable-only replacement is not automatically
byte-equivalent to a full package.

The existing release tool is `morphos/releases/package-cpu-builds.py`. Read it
and its release notes before reuse: it deliberately requires a clean engine,
a matching application gitlink, known donor assets and exact stage contents.
It refuses a dirty source tree. Its pinned inputs and descriptive metadata are
historical and must be reviewed for the intended build. Do not bypass identity
checks or describe an uncommitted binary as a clean release. Choose a new,
nonexistent output directory when its prerequisites genuinely match:

```sh
python3 morphos/releases/package-cpu-builds.py $MORPHOS_WORK/dev/releases/NEW-UNUSED-DIRECTORY
```

For any new release, record source and configuration identities, BuildID,
archive and native hashes, and the full file manifest. Check archive integrity,
the MorphOS PPC32 big-endian executable and loader markers, absence of a browser
ixemul dependency, and that stripping a **copy** preserves code. Verify the
profile is writable and drawer-local. Test the exact packaged binary and
assets; do not combine binaries and build metadata from different builds.
`dev/notes/package-jit-2026-10-31/` contains older packaging evidence and
verification scripts, not an unconditional recipe for a new build.

The root ZIPs `pfx-g4-jit-cache-css-20261031.zip` and
`pfx-x5000-jit-cache-css-20261031.zip` contain the cache/XDR and CSS fixes.
Their identities and test limits are in
`morphos/releases/cache-css-20261031.md`. The similarly named ZIPs without
`cache-css` are earlier packages and do not contain the later XDR/cache fixes.

## Host-only checks

Host checks are fast and useful for logic and fixture changes; they do not
validate MorphOS, PPC big-endian code, the ABI or a running browser. The
three-script fixture has focused checks:

```sh
cd $MORPHOS_WORK/dev/notes/bytecode-cache-three-script-2026-10-31
node test-state.js
node test-trace.js
node test-fixture.js
python3 test-receiver.py
```

The host JS shell instructions are in
`dev/notes/host-js-shell-probe-2026-10-31/README.md`. Its existing candidate
shell is a historical snapshot, not automatically a build of current source.
Rebuild or explicitly identify it before using its result to qualify a change.
Choose the smallest meaningful tests for the affected code; avoid repeating
long suites once their relevant gates pass.

The GPU acceleration switch (pref `morphos.gpu.acceleration`, PowerFox pane)
has three host checks; none of them admits a real GPU:

```sh
cd $MORPHOS_WORK/dev/ports/powerfox-classic/platform
python3 mfbt/tests/check-morphos-gpu-lane.py             # pref/env precedence
python3 widget/morphos/tests/test_window_gpu.py          # gate + admission + fallback
cd .. && python3 basilisk/components/preferences/tests/check-powerfox-gpu-pref.py
```

## QEMU: interactive and isolated testing

For manual use of the user's normal MorphOS VM:

```sh
cd $MORPHOS_WORK/ppc-osx-vgpu
./runmorphos.sh
```

This launcher attaches writable system and, when configured, PowerFox data
images. Never start two QEMU processes against the same writable image. Do not
use a shared normal VM or its profile as the baseline for destructive or
uncontrolled experiments. Private test harnesses instead create a disposable
qcow2 overlay and a fresh profile. Check the chosen harness's ports and existing
processes first, and keep failure logs rather than removing their evidence.
If the user tmpfs quota is full, use a short workspace `TMPDIR`, for example
`mkdir -p /tmp/opencode/pf` followed by
`TMPDIR=/tmp/opencode/pf` on the test command. Longer paths can
exceed QEMU UNIX socket limits even when there is enough disk space.

For the deterministic three-script cache fixture, see
`dev/notes/bytecode-cache-three-script-2026-10-31/README.md`. Its documented
`run-vm.py` command pins an **older** G4 binary and asset tree: replaying it
only qualifies that historical input. To test a new build, supply its matching
native, object directory and package assets, verify their BuildIDs and hashes,
use a new output directory and review the runner's prerequisites. The fixture
checks source load, bytecode save, warm reuse, script results and positive SRI;
other cache security and cancellation cases need separate coverage.

For live YouTube work, the existing five-visit G4 runner is documented in
`dev/notes/youtube-bytecode-live-2026-10-31/`. It makes real network requests;
run it only when the question needs a live site. Preserve browser and VM exit
codes, readiness results, traces and pre/post native hashes. A trace of a cached
script execution **attempt** is emitted before that script returns; it is not
proof of per-script completion, playback, sound or improved speed. Page
readiness is not video/audio success. Use a fresh output directory and do not
run competing VM experiments simultaneously.

## X5000: transfer, control and test

The machine used in this project is an X5000/P5040 running MorphOS 3.21 beta,
historically at `<x5000-ip>:5900` for VNC. The workstation was historically
`<host-ip>`; verify current addresses and connectivity. The user has
explicitly authorized ongoing PowerFox hardware tests. Coordinate one VNC
controller at a time; don't interpret another agent's input as user input.
Avoid repetitive screenshots: batch actions and collect structured receipts.
PowerFox's Gecko widgets are not MUI widgets, so MUI automation cannot inspect
the browser UI itself. VNC can return after reboot, but verify it rather than
assuming it is available.

The `morphos-vnc` MCP adapter provides Shell and MUI automation in its source;
its README contains some older contradictory statements. The adapter may need
separate MCP configuration if its tools are absent. Input requires
`MORPHOS_ALLOW_INPUT=true` and `MORPHOS_DRY_RUN=false`. Rediscover MUI object
IDs after restart; use Shell/clipboard automation carefully because it can
replace clipboard contents. See `morphos-vnc/README.md` and
`morphos-vnc/morphos_vnc_server.py` for the actual supported operations.

Transfer the appropriate X5000 ZIP using the working local method: the user has
used RNoxfer connected by SFTP to this workstation, and can also copy files
manually. Do not put test payloads or profiles in `RAM:`; use a fresh writable
drawer under `Work:home`. Preserve the prior installation and profile. Verify
the transferred archive or native against its host hash with an available
native hashing tool, extract to the new drawer, and verify the expected files.
Do not include passwords or keys in the logs.

The historically installed JIT package was started in a MorphOS Shell with:

```text
CD Work:home/PowerFox-X5000-JIT-20261031
Execute RunPowerFox
```

The launcher uses a drawer-local `PROGDIR:Profiles/Testing` profile. For a new
package use its actual drawer name, and confirm its launcher and profile path.
Diagnostic files (`powerfox-gpu.log`, `powerfox-gpu-shaders.log`,
`pfgraph.log`, `pf-window.ppm`) are written to `PROGDIR:` by default, i.e. the
program drawer on the test disk, never to `RAM:`. A launcher that runs from a
read-only CD sets `MOZ_MORPHOS_LOG_DIR` to a writable drawer and `TMPDIR` to the
profile's `tmp` drawer; the OS temp directory default is `PROGDIR:tmp`.
Do not claim that the historical installed package contains later fixes.
Record the archive/native hash, CPU lane, JIT mode, profile, OS version, page,
window size, elapsed times, user-visible behavior and normal-exit result. If the
machine hangs, preserve available receipts, coordinate reboot, and report the
failure; a process disappearing or a VNC disconnect is not a clean exit. Do
not delete unrelated files or profiles while cleaning up an experiment.

## Performance measurements

The benchmark instructions and retained results are in
`dev/ports/powerfox-classic/morphos/benchmarks/README.md`. Use matched source,
configuration and workload, record binary/input hashes, CPU, OS, JIT tier,
profile, window size and timer, and keep all raw results, including failures.
For a significant recommendation the existing protocol requires correctness
checks and at least five interleaved measurements per arm. Do a small targeted
check first; do not launch a long benchmark merely to produce a status update.
For live websites, record cold/warm cache state and changing content/network;
a microbenchmark does not demonstrate faster YouTube or Gmail page loading.
Do not compare QEMU times directly to hardware or combine interpreter and JIT
results.

To recompute the retained X5000 five-per-arm interpreter report without running
hardware, from the application source root, choose a fresh output filename:

```sh
python3 morphos/benchmarks/report.py morphos/benchmarks/x5000-five-20261028/cold/record.json --self-test --output /tmp/powerfox-five-report-NEW.json
```

That historical experiment measured interpreter body medians of 691.6 to
534.1 ms for dispatch and 3968.4 to 3311.5 ms for the representative workload.
It compares combined compiler/CPU-capability configurations, not isolated
flags, JIT performance, page loading or video. The current project target of
50% faster YouTube/Google loading has not been established by those results.

## Latest evidence and open work

The JavaScript performance state at app `67f6269` and engine `b76fab28d0`
linked in isolated incremental browser builds for G4 (227.84 seconds) and
e5500 (228.20 seconds). These reused unchanged cached objects, did not include
later fullscreen work, and were not packaged or tested on X5000. See
`dev/notes/js-lanes-2026-10-31/README.md` for identities and flags.

The investigation confirmed three actual cached-bytecode executions on a G4
YouTube visit and identified substantial repeated enclosing-scope lookup work.
The same watch page was measured again after the scope-cache change, but the
live pages differed, so the result does not establish a speedup or regression.
The Baseline Interpreter is scoped separately; the 50% YouTube/Google loading
target remains unproven. See [the investigation audit](benchmarks/startup-investigation-2026-10-31.md).

Engine commit `b76fab28d0` avoids a linear binding scan when the existing
complete function-scope index proves a name is absent. The focused host
JS-shell check passed with JIT enabled and disabled, and the affected G4
AltiVec and e5500 scalar translation units compiled. Target runtime and
website impact have not been measured. See
`dev/notes/scope-negative-cache-2026-10-31/README.md`.

Engine commit `dd8a49c6c7` builds own-property key arrays directly, avoiding
an intermediate value vector. A focused host JS-shell regression passed with
JIT enabled and disabled; the guarded translation unit compiled for G4
AltiVec and e5500 scalar. This is not a target runtime or site-speed result,
and allocation-time GC zeal coverage was unavailable. See
`dev/notes/own-property-keys-2026-10-31/README.md`.

Engine commit `df20615b0f` records CSS variable dependencies sparsely instead
of clearing and scanning the complete variable bitmap for each specified
value. A private G4 browser run passed repeated-reference, cycle, missing
fallback and inherited-variable checks and exited cleanly; the e5500 style
translation unit compiled. The full mochitest and X5000 runtime were not run,
and site-speed benefit has not been established. One current G4 YouTube
watch-page run reached readiness in 43.238 seconds cold and 43.670 seconds
warm; changing live content and host load make it unsuitable as proof of a
speedup or regression. The run did not check playback. See
`dev/notes/css-variable-sparse-2026-10-31/README.md`.

Engine commit `8cc6755fa7` skips character comparison when equal-length
strings share a buffer; custom comparators still run normally. A focused host
check exercised the actual implementation and the modified source and gtest
translation units compiled for G4 and e5500. The gtest itself and a MorphOS
runtime build with this change have not run, and no website-speed gain has
been established. See `dev/notes/string-equals-2026-10-31/README.md`.

Engine commit `64a692e46f` avoids duplicate property lookups for own data
slots on plain descriptor objects, keeping the generic path for observable
accessors, inherited properties and proxies. The focused host regression passed
with JIT enabled and disabled, and the changed translation unit compiled for
G4, G4 with AltiVec, and e5500 scalar. A short matched host comparison was
favorable but does not demonstrate a PowerPC or website speedup. See
`dev/notes/defineproperty-fastpath-2026-10-31/host-current/README.md` and
`dev/notes/jsobj-crosscompile-2026-10-31/README.md`. Incremental G4 and e5500
browser builds of the three combined engine commits linked successfully from
clean source snapshots, reusing unchanged cached objects. They have not been
packaged as releases or exercised on X5000. See the build receipts under
`dev/notes/g4-three-improvements-2026-10-31/` and
`dev/notes/e5500-three-improvements-2026-10-31/`.

Engine commit `a3d88fdf65` adds a bounded cache for repeated enclosing-function
scope lookups. It uses the original lookup for helper threads, incremental GC,
dynamic scopes and other unsupported cases, and is purged at major GC. Host
debug checks and a G4 native regression passed; G4 and e5500 builds of the
scope change succeeded. A live YouTube pair did not establish a page-speed
gain. The combined changes have not yet been packaged as a release or tested
together on X5000.

The latest iterator optimization is engine commit `ed59cd7879`. Its focused
correctness checks passed on the host and in a G4 VM; the e5500 scalar build
also succeeded, but was not run on hardware. One G4 synthetic iterator test
improved from 1,216 to 1,082 ms with JIT and from 3,222 to 2,498 ms without
JIT. A single live YouTube pair did not show a speedup and had different
script counts, so it cannot establish the patch's effect on page loading.
No new release archive was produced for this commit.

Three actual YouTube script executions from cached bytecode were subsequently
confirmed; the earlier attempt-only limitation below applies to its historical
run. A later diagnostic located a long page callback in Kevlar/Polymer code,
with interpreter, Baseline and Ion frames all sampled. These are not CPU-time
percentages. See `dev/ACTIVE-PLAN.md`, `dev/STATUS.md` and `dev/HANDOVER.md`
in the MorphOS workspace for current work and evidence. The user requested
prioritizing code and limiting repeated VM tests because host load can distort
timings.

At the 2026-10-31 checkpoint, the independent function-source copy reduction
was committed to local Gitea in engine `68bfb5e04d`. The subsequent simple
refresh change is engine commit `8f451fd4cc`, and the bytecode cache/XDR work
is engine commit `857f70d5d2`. Check Git and the current handover for the
corresponding application gitlink and subsequent commits.

G4 and e5500 browser builds of the then-dirty tree succeeded. A private G4 VM
run reached five YouTube page-readiness gates, with cached-bytecode execution
attempts recorded on later visits and normal browser/VM exits. This does not
establish a speedup, sound, playback, individual script return, or that those
fixes are in the older ZIPs. Full cache security, cancellation and multiprocess
coverage remains separate. The matched live page timing comparison was too
small and variable to establish causality. Read the detailed linked receipts in
`STATUS.md` and `HANDOVER.md` before making a release claim.

A source review identified a possible debug-build null-owner assertion in
`CacheFile::Truncate` when a boundary chunk is taken from `mCachedChunks`. The
fix is in `857f70d5d2`; the affected G4 translation unit compiled, but its
debug runtime and broader persistence races have not been tested. The issue was
not established as a runtime crash or as a YouTube cause.

## Taking over in a new session

Start with this guide, `STATUS.md`, `HANDOVER.md`, both Git statuses and the
specific latest experiment's README. Identify the exact question, source and
binary first. Preserve unrelated work; use a private VM or coordinated X5000
session only when native evidence is necessary. Save commands, results, failures
and limitations, update the handover, and distinguish what was built, tested,
committed, pushed, packaged and installed. Keep G4/AltiVec and e5500/no-AltiVec
artifacts and their profiles clearly labeled.

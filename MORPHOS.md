# MorphOS port: current handover

Updated 2026-10-29. This repository and its `platform` submodule preserve the
existing upstream history and port commits. Development checkouts currently use
`morphos`; the destination branch on Gitea is `main` in both repositories.
Gitea destinations are `pampers/powerfox-morphos` and `pampers/uxp-morphos`, using
SSH on `<git-host>:2222`. `origin` is Gitea; `upstream` retains the original GitHub
remote. Here, "local" means this private Gitea server. Publish reviewed commits
there, engine first and then the application; do not push to public upstream.
Use `git push origin morphos:main` from these development checkouts.

## Runtime policy: PowerFox uses libnix

PowerFox itself must use libnix, never ixemul. Both CPU lanes carry -noixemul
through compilation/linking. SDK utilities may use their normal ixemul runtime;
the user explicitly permits this. Do not confuse a helper's dependency with the
browser's CRT, and do not require helper replacement before browser testing.

On 29 October run-ram-cairo-large reached native browser0/result output, then
stopped at the post-run SDK SHA check. The retained official SDK sha256sum,
curl, tar, gzip and cmp are ixemul-backed. Keep that actual collection failure
separate from browser shutdown. A small optional libnix checker/transfer lane
can avoid helper-runtime problems; SDK/native transfer remains allowed.

## Hardware automation

Ponytail full applies to every agent. LIST, WINDOWS OPEN, OBJECTS and TOFRONT
are validated on the X5000:
use Automator for supported MUI actions. Stage, hash, unpack, launch and collect
with one native batch per test; await structured entry/return/result receipts.
Do not stop for model review between already-authorized routine steps.

No periodic screenshots, prompt-check images, visual hash checks or per-file
GUI inspection. Captures must serve a named, finite visual assertion (such as
the resize/popup oracle) or recovery after a missing/failed native receipt.
Discover live selectors after an application restart. The tested Shell has no
MUI text field, and Gecko controls are not MUI: prefer native CLI/browser
fixtures, then bounded direct input for unsupported controls. One hardware
actor owns the X5000; disconnect VNC during timed browser workloads. Reuse the
existing controller and native tools; do not add another automation framework.
TOFRONT changes depth; use ACTIVATE as well before sending keyboard input to
the owned Shell, then require its native entry receipt. A foreground view alone
does not establish keyboard focus.

## Current results and remaining work

Engine `86d8a5b286` optimizes aligned big-endian TinyGL video readback byte
conversion and retains the original unaligned fallback. The X5000 passed 720
exact kernel cases and 19 browser-frame comparisons; a G4 VM also passed 22.
The X5000 kernel was 1.29–1.78× faster across tested sizes, but this is not a
browser-wide result. In two [X5000 browser comparisons](morphos/experiments/tinygl-native-swizzle-20261030/x5000-browser-perf/README.md),
the initial CPU difference did not repeat in reverse order. See also the
[swizzle evidence](morphos/experiments/tinygl-native-swizzle-20261030/README.txt).

30 October X5000/X1950: the opt-in TinyGL YUV conversion/readback matched
software on 20 sampled silent-video frames. A separate [same-binary one-pair
comparison](morphos/experiments/tinygl-video-check-20261030/BENCHMARK.md)
measured main-task CPU 50.62% off versus 53.44% on; this short VP9 loop showed
no saving and is not a general workload or displayed-FPS result. The path stays
off by default. The [partial-paint snapshot candidate](morphos/experiments/partial-coherence-20261030/README.txt)
passed pixel tests but its cache-hit branch was not observed; it remains private.

The 30 October [display CPU research](morphos/DISPLAY-CPU-RESEARCH.md)
prioritises hardware attribution, presentation work and the X1950 overlay;
its proposed optimizations have not yet demonstrated lower browser CPU usage.
Engine `bc695b5505` now reuses a coherent native snapshot during unchanged
window exposure. [Host and G4 VM correctness evidence](morphos/experiments/refresh-coherence-20261030/README.md)
includes ABI checks and invalid earlier one-object candidates. G4 and e5500
incremental builds both pass. In [one matched G4 exposure pair](morphos/experiments/refresh-exposure-20261030/README.md),
the candidate used 11.42% fewer browser main-task CPU ticks over 32 exact-pixel
cover/restore cycles; this is not a general or physical X5000 CPU claim.
Engine `30218913d7` also makes frequent paint traces opt-in via
`MOZ_MORPHOS_TRACE_PAINT`. Both CPU builds and a G4 VM correctness test pass;
[evidence and limits](morphos/experiments/paint-trace-20261030/README.md)
do not establish a CPU or X5000 speedup. Existing release ZIPs are unchanged.

The previous engine checkpoint was `7ec14dc531`. Three evidence commits are on private
Gitea: [Cairo/X1950 (`711ae75`)](morphos/experiments/cairo-x1950-20261029/README.md),
[collector/freeze (`756472c`)](morphos/experiments/e5500-dom-collector-20261029/README.md),
and [runtime tracing (`d9656ff`)](morphos/experiments/trace-runtime-fastpath-20261029/README.md).
They publish experiments and replayable receipts; those experimental tracing,
Cairo and GPU paths were not adopted. Tracing remains enabled by default, and
the latest X5000/G4 JIT release ZIPs below are unchanged.

The X1950 standalone planar-overlay API test passed create/attach/detach and
cleanup. Visible color fidelity, decoded browser video, CSS integration and CPU
benefit remain unproved. The later matched e5500 browser pair was staged and
hash-verified, but the user reported an X5000 freeze/restart after wrapper entry.
No unit/page output or native exit was exported; the executing arm and cause are
unknown. A separate duplicate-upload collector bug has an offline-tested
correction that is **native-unrun**; it does not explain the freeze. No hardware
DOM correctness/timing is admitted. The original partial/cancellation records
remain; no recovery or retry is planned during wrap-up. Existing testing
authorization applies to a future fresh pinned cohort, with the corrected
collector and native DOM/normal-exit gate before performance claims. Audio tests
remain stopped.

G4 findings are mixed: the private runtime guard improved forced-interpreter
work, while normal-cold representative time was effectively unchanged and page
ranges overlapped; navigation did not improve. Separate Cairo domains passed
pixels, but system Cairo used more CPU per fixed SOURCE copy and less for
OVER/ADD. These QEMU/compiler/dispatch/LAN-qualified results establish no broad
browser speedup, sustained CPU headroom or X5000 gain. Keep native Cairo objects
within their own API domain; no backend replacement or GPU Canvas/compositor
has been enabled.

Earlier engine `3298851394` fixes building with JavaScript trace logging disabled,
while keeping the existing trace-enabled default. Both G4 configurations
passed shell semantics, debugger API and Ion native-call checks; exact native
instruction coverage was not observed. Disabling tracing removes trace-logger
developer APIs and has not yet been shown to improve normal browsing.

The latest JIT test archives are `pfx-x5000-jit-20261029.zip` for e5500/P5040
and `pfx-qemu-jit-20261029.zip` for the G4 VM. Extract each into a separate
writable drawer and run `Execute RunPowerFox`; each uses `PROGDIR:Profiles/Testing`.
These packages contain the exact previously tested native executables; the
archives themselves have not been rerun. [Build identities and test limits](morphos/releases/smallopts-20261029.json)
record the CPU flags and validation for each lane. Reproducing these exact
archives requires the retained workspace binaries and private packaging adapter;
the standard repository recipe does not recreate their byte-identical ZIPs.
The exact G4 native subsequently passed the full Canvas/snapshot and visible
resize/input/popup checks; [replayable results](morphos/releases/g4-validation-20261029/README.md)
record the later checks separately from the unchanged archive metadata.

JPEG now checks MorphOS CPU capability before selecting its existing AltiVec
backend. The G4 VM passes exact scalar/VMX codec and browser pixel comparisons;
the e5500 scalar backend is unchanged. [JPEG receipts and replay](morphos/experiments/jpeg-altivec-20261029/README.md)
make no performance claim. JIT stage recording is also off by default and is
enabled by the existing requested diagnostics entry, preserving normal tracing.

Friend-bitmap dirty upload passes G4 VM and X5000 rendering/input/popup/exit
checks. Four balanced X5000 runs show +7.73% mixed-workload callbacks and
+7.68% conceptual Canvas work, with p95 callback gaps188 to176ms; audio-only
rate changed -0.87%. These are not CPU, audible-fidelity or presented-FPS
measurements. [Original records and replay](morphos/experiments/ram-cairo-upload/friend-20261029/README.md)
retain the failed API-count probe and its independently correct399 pixels.

The combined RAM-Cairo/analyser build now passes all20 exact native X5000 audio
semantic checks and clean exit. [Replayable evidence](morphos/experiments/analyser-batching/native-results/ram-cairo-combined-20261029/README.md)
includes native/helper identity and both53-asset checks. The13.588s fixture
duration is not a performance measurement. Earlier startup and missing-return
failures remain unexplained. Friend-bitmap upload was subsequently committed
and tested as described above.

Current follow-up targets audio and drawing cost when the window is enlarged.
Engine9d1e2298ee now keeps Cairo painting in an owned RAM image and maps the native
bitmap only to upload validated dirty pixels. This repairs the SDK prohibition
on library calls under a bitmap lock. Both configured builds, active widget/ASan
checks, G4 VM pixel/native presentation and X5000 color/resize/input/popup/normal
exit pass. It adds RAM/upload traffic; matched hardware throughput testing is
separate and no audio shutdown fix is claimed. [Source and native proof](morphos/experiments/ram-cairo-upload/README.md).
The [clean balanced X5000 LARGE cohort](morphos/experiments/analyser-batching/native-results/large-clean-20261029/README.md)
now passes exact PCM/pixels,53 assets and normal exit in all four runs. With
immutable images/fresh profiles in B-A-A-B order, analyser batching raises
combined callback-rate mean6.26763→6.91007/s (+10.25%), conceptual Canvas work
13.31297→14.68049MP/s (+10.27%), and mean p95 gap187→171ms. Audio-only callback
rate rises6.91%. This is one cohort, not CPU/underrun/acoustic proof; seconds-long
audio-only gaps remain. Root independently replays all four actual admissions.
Both original missing-return cases remain preserved and unexplained. The MorphOS
analyser batching dispatch was subsequently committed in engine5bc65c4bec.
The newer analyser move passes20 semantic checks and one matched large-window
pair on X5000; its reverse collection failed after the browser returned0.
[Native records and replay](morphos/experiments/analyser-batching/native-results/move-20261029/README.md)
retain the limits of that single pair. The paragraphs below retain earlier
diagnostic checkpoints where labelled.
The user confirms MorphOS is already the U-Boot default and VNC starts at boot;
reboot/reconnect testing is authorized when needed. New experiments preserve the
working Work:home/PowerFox installation and use a separate writable drawer.
[Analyser batching and diagnostic fixtures](morphos/experiments/analyser-batching/README.md)
and [scalar Skia row experiments](morphos/experiments/skia-scalar-row/README.md)
are source-pinned and replayable. Their class, sample/oracle, sanitizer, timer
and comparator checks pass. R1 and R2 scalar-row variants are rejected for
mixed/short-row regressions. R3 passes all120 native rows/22,446 exact checks:
wide transparent497.720→326.373ms and opaque619.342→531.068ms, with remaining
short-row costs up to2.17%. These are hot-kernel paired medians; the actual
large-window browser gate now passes exact pixels/exit but shows no credible gain:1394→1378ms synchronous draw,17952→18128ms rAF wall. R3 stays out of production and the remaining matrix is stopped. [Raw pair and reusable reader](morphos/experiments/skia-scalar-row/browser-large-20261029/README.md).
The existing browser SkOpts file retains its upstream O2 override inside the
global e5500 O3NV recipe; the tested R3 body matches the private full browser TU.

Historically, the corrected synchronized analyser baseline passed all20 exact checks and
normal caller0 in15.020s. Candidate0e828009 passed all20 PCM/history checks in
14.940s, then missed its original240s normal-exit bound. Later clean runs passed
and batching was committed; the old failure remains unexplained. Full logging caf96 and low-density pthread-only74b6 probes both
return normally (14.488s/14.782s); neither proves the original failure fixed.
The latter records a4.909s post-worker-loop ACK wait, with actual PRJoin at most
3.516ms. Probe I/O and ACK delivery remain possible causes of that interval.
A clean matched pair removes all private observers; reference relinking is
byte-identical to installed07f26153, candidatebb9d585a changes only analyser
dispatch. The clean X5000 pair now passes20 exact checks and native return0 in both
arms: BASE07 13.592s, BATCHbb9d13.022s. All53 assets before/after and five logger
alias absence checks pass. These fixed semantic-test durations are not a CPU
or throughput benchmark. The original instrumented0e failure stays unexplained;
clean candidate workload timing is now eligible. [Exact clean controls](morphos/experiments/analyser-batching/native-results/clean-20261029/README.md). Original V1 fixture
clock failures remain recorded FAIL. [Exact diagnostic source and results](morphos/experiments/analyser-batching/shutdown-diagnostic/continuation/README.md).

The baseline32-analyser850×742 run passes exact PCM/pixels and normal exit.
With a quiet but connected VNC socket its combined30.052s phase completes180rAF
callbacks/300draws, p95gap206ms; VNCServer uses47.76% of sampled uptime.
Disconnected:445callbacks/30.020s, p95gap80ms, sampled VNCServer CPU0%. Same
browser code; inherited logger locals and run order qualify the2.47× callback
rate difference. This is test-instrumentation overhead, not a product speedup or
physical FPS. Logger locals are now cleared. A LARGE run stopped before its
browser-start marker; it establishes neither browser launch nor performance.
Its old manual controller delivered Ctrl-Q45.708s late. The replacement automatic
guard passes real localhost RFB deadline/cancellation controls without framebuffer
queries. [Replayable measurements and recovery records](morphos/experiments/analyser-batching/native-results/README.md).

Engine496345b41f detaches held Cairo window snapshots before native bitmap
unlock, and drops the cached target before freeing bitmap storage. Five host
Cairo/ASan lifetime controls pass, including two old-ordering failures and zero
clones for an unheld snapshot. Full configured G4/e5500 builds pass in27.86s and
16.45s; G4 locales export prints two nonfatal missing-platform.ini traces before
the final INI is generated. The private G4 browser passes all12 Canvas/self-copy/snapshot cases,36864 exact
RGBA output bytes/eight independent hashes,45 staged/installed file identities
and normal browser/cohort0. Skia selection is source/config backed with live
Basic/private preferences, not a per-canvas service query. Two preparation
failures are preserved: incomplete runtime/ICU failure, then obsolete historical
R1 fixture admission/count0 despite normal exit. The passing run uses the exact
historical successful R2 contract. This is a lifetime-contract repair, with no
established link to audio shutdown, fullscreen blanking or CPU speed. [Portable snapshot check](morphos/experiments/native-window-snapshot/README.md).

Host cleanup is complete:
318,290 generated files, including 413 private disk images, were retired.
Actual available space rose by **186.47 GB** to 767.61 GB at the recorded snapshot;
822.70 GB summed path allocation and 2.051 TB sparse length are different measures.
`dev/re-youtube-fix` fell from 513.92 GB to 193.98 GB by allocated du. Sources,
SDK/OWB/Wayfarer/REA/reference material, original profiles/working disks, current
build lanes, final releases and required seeds remain. Reconstruction mappings
and explicit retained-state reasons are versioned; old path-dependent helpers
need their retired generated inputs rebuilt before replay.

X5000 update receipts
confirm installation at Work:home/PowerFox, exact native07f26153, all41 post-run
checksums, complete address input/navigation, actual caller0 and local PF_JIT=2.
The three old user-facing Profiles trees were preserved by same-volume Rename
into Work:home/PowerFox-PreviousProfiles. After an optional SDK find hung before
any deletion, the user rebooted the machine. A fresh native-DOS Delete batch
removed all 91 reviewed old paths (45 drawers and 46 files), with no errors;
all 41 installed files still checked. Rounded Work: free space rose from
85.9G to 92.5G after maintenance removal. Personal data remains untouched.
The original failure and subsequent recovery are recorded separately.

Previous test ZIPs at the workspace root are `pfx-x5000.zip` (e5500/P5040 O3NV,
no AltiVec/VSX) and `pfx-qemu.zip` (current G4-compatible, AltiVec-capable lane).
Both include engine `3bf1ad3b43` and use JIT. Extract into separate NEW writable
drawers and run `Execute RunPowerFox` from each; profiles stay under PROGDIR.
[Exact archive/native hashes and flags](morphos/releases/rendering-20261028.json)
are versioned; `pfx-builds.sha256` accompanies the ZIPs. Both archives pass all
42 file bytes/modes and 41 internal checksums, ELF32BE/PPC identity and unchanged
text after stripping. QEMU native is the exact 12-case VM-smoked executable;
the new X5000 native now passes physical paint/input/navigation/Ctrl-Q/caller0
and all41 post-run checksum checks at Work:home/PowerFox, with local PF_JIT=2. Older archives remain
unchanged. The source-pinned files identify payload app `db1f18f`; subsequent
packaging/cleanup documentation commits do not change the browser code.

Engine `3bf1ad3b43` bypasses redundant source-rectangle setup for exact whole-image
software Skia draws. Opaque images, masks, external/GPU targets, fractional or
scaled transforms and other operators keep their existing path. Both CPU builds
pass. The [reusable Skia kit](morphos/experiments/skia-whole-image/README.md)
records 156 pixel/snapshot cases plus six dimension checks per native call and
five interleaved pairs per size. Small-image G4 VM medians improve 8–12%; larger
draws are near parity. A real offline browser passes all 12 Canvas/self-copy/
held-snapshot cases and normal exit. This is correctness and kernel timing,
not physical e5500 speed or proof of smoother music/video. The new ZIPs above
include these changes; older named releases remain unchanged.

The [rejected Pixman fill record](morphos/experiments/pixman-repeated-fill/README.md)
preserves the mixed native result: large fills improve, but some smaller fills
regress 14–20%. No fill rewrite or guessed threshold entered the engine.

Engine `9433a424b3` skips a Cairo clip-extents query for fills whose composition
operator cannot use its result. Both generic and e5500 MorphOS builds pass.
The [reusable clip-query check](morphos/experiments/cairo-clip-query/README.md)
compares 22,464 padded images across all 26 operators; five interleaved host
five-million-fill pairs have identical hashes and medians of 1.696430→1.467505 s
(13.49% less elapsed). This is host small-fill setup cost, not a PPC or site
speed result. The new ZIPs above include this change; older releases exclude it.
The user has now authorized installing this update and removing old owned test
files on X5000. Installation/lifecycle validation and all 91 reviewed old-path deletions pass.
Personal data and the three older user-facing profiles are preserved.

The `x5000-e5500-o3nv-20261028` tag in both private repositories preserves the
working X5000 build source and recipe. Engine `18b037c554` gates libjpeg VMX on
`HAVE_ALTIVEC`, selecting the existing scalar decoder for the e5500. See
[morphos/e5500/README.md](morphos/e5500/README.md) and `reference.json` for exact
flags, toolchain/cache prerequisites, source provenance, native/ZIP hashes and
the short installer. The frozen `pfx5000-jit.zip` remains unchanged: native SHA256
`f744f1d15ff950f959238e32516f3c30de71732ee313dd27ddbaf7a0f8dbd2c7`.
It passed visible paint, about:blank input and ordinary rc=0 exit on X5000.
A subsequent local JPEG-startup test hung gray before chrome; its cause remains
unresolved. The user reports roughly 20% faster operation, separately from the
measurements below. Playback and general browser performance are not certified.

Keep **both AltiVec and non-AltiVec CPU builds**, independently from JIT/NONE.
This particular non-AltiVec build targets e5500/P5040 and uses `isel`; it is not
G4-compatible. It keeps the 32-bit MorphOS/libnix ABI, matched emulated TLS/no
dlopen, O3 with vectorization/unrolling disabled, and Skia-only longcall.
Baseline and Ion are enabled; that alone does not prove execution of JIT code.

Five real-X5000 measurements per arm in fixed interleaved order pass all20
rows,70 raw receipts, native returns, exact checksums and250ms floor. Dispatch
median691.556→534.073ms (22.77% less elapsed); property/call3968.360→3311.529ms
(16.55%). Every candidate sample beats every reference. These remain combined
CPU/O3NV interpreter-body timings, not an isolated flag or browser/JIT speedup.
See [benchmark records and rerun instructions](morphos/benchmarks/README.md).
Three separate warm-Ion attempts remain failed: size-limit fixture, inherited
local PF_JIT after the browser launcher, then representative tier admission.
The final first-reference dispatch did prove in-function Ion execution, but
there is no paired warm-JIT comparison. Preserve all failures and raw records.

Engine `49a3e42cda` integrates the measured scalar fill only for explicitly
configured e5500 targets. Its O2 leaf matches the real X5000 tested288-byte code
exactly in the final linked browser. Global e5500 optimization remains O3NV; upstream Skia per-file overrides
retain O2 for16 hot sources. Generic
and AltiVec targets retain SDK fills after mixed/regressing VM experiments;
all targets retain SDK copy/move. Native standalone small fills improve26.6%
(5bytes) and18.9%(16bytes), bulk is essentially unchanged. Both final builds
pass; Clang ASan/UBSan checks58,241scalar/sentinel/protected-page cases. New
`pfx5000-fastmem.zip`/matching tar+installer are separately pinned in
[morphos/e5500/fastmem.json](morphos/e5500/fastmem.json); the exact integrated browser
passes its single X5000 paint/address navigation/Ctrl-Q/caller0 smoke. The earlier current-source43dede
browser passed paint/address navigation/Ctrl-Q/native0, and all reference ZIPs
remain unchanged. These microbenchmarks do not establish browser CPU savings.

Engine `daa6de0ec5` completes MorphOS fullscreen transitions and tracks applied
fullscreen geometry separately from ordinary minimize state. The exact source
passed 225 host lifecycle assertions and rejects five mutants. A private VM
local-video run passed one entry/Escape cycle, moving video pixels in all three
phases, restored geometry and normal browser/VM exit. Physical fullscreen and
live YouTube remain untested. Engine `e290ed87bf` makes per-rectangle blit logging
opt in with `MOZ_MORPHOS_TRACE_BLIT`; origin/failure diagnostics remain. The merged
canonical incremental build passed (mach reported 25.19 s). No browser speedup
is attributed to the logging change without a benchmark.

The broad FastMem copy/move overrides remain rejected: local G4/QEMU R3 passes
correctness but has9–10× misaligned-copy time and4.4× overlap-move time. The
later shared fill candidate also has mixed VMX and generic G4 regressions, so
only the real-hardware-tested e5500 leaf is enabled. All raw experiments,
comparisons and reusable tools remain in
[morphos/experiments/fastmem/](morphos/experiments/fastmem/README.md). Do not apply
the later split-gate patch that restores the rejected R3 copies. Its cited
`dev/patches` dumps are legacy evidence, not the physical X5000 cohort.

The earlier matched releases `pfjit28.zip` / `pfnojit28.zip` remain available at
the workspace root (payload app `049521c`, engine `66db3c83d2`). They contain the
OS.File timestamp, stable AudioParam, checked 1 MiB StreamTrans stack and null
cubeb SystemClock-fallback repairs; they exclude this newer CPU/fullscreen/trace
work. Both complete packages and the final NONE native audio regression passed.
Use hashes and manifests: the reused BuildID alone does not identify revisions.

The earlier physical89c61c build passed a clean, steady three-second tone.
The user reports that Aquarium plays quite well at default window size but slows
when expanded to show more channels. Sustained music fidelity and page-idle CPU
remain open; latest07f26153 passes the physical startup/input/exit smoke,
without new playback or speed testing. The aggregate AHI
observer has not established an isolated cause. No refresh, priority, AHI-route
or SMP workaround is applied. Ordinary YouTube playback, reCAPTCHA retry, direct TinyGL on Cedar and
full WebGL/Wasm remain open. The later JPEG-startup hang also remains open.

Earlier detailed results are retained below.

Engine `eb1c785d3a` adds three separate changes: a native MorphOS fatal trap,
failure-only cache/NSPR thread diagnostics, and an exact zero-detune WebAudio
shortcut. The previous generic crash path could write to low memory and then
recursively call the intercepted abort function. A real X5000 startup failure
left a 150 MB error log after cache I/O thread creation failed. The initial
thread failure remains unclassified; the new diagnostics retain its result
and native error before cleanup. Stack sizes, priorities, ABI and global
optimization defaults are unchanged.

Both integrated builds pass (165.637 seconds JIT, 163.596 seconds matched NONE).
The tested private JIT executable is SHA256
`8459b5e7bc0f199e2d65e4dc7ff7ae8592b093dbc4981c8338ee33e79911a860`.
It was built before these commits with exactly the same four source-file bytes;
its explicit private metadata records that provenance. BuildID
`20261027150909` alone does not identify it. Existing `pfjitspx.zip` and
`pfnojitspx.zip` still contain engine `f66cafd0` and do not include these changes.

Engine `edd976dda7` additionally releases remaining process-owned mappings after
the SDK's final TLS and heap cleanup. Raw AllocVec mappings previously survived
normal exit. The native 8 MiB ownership/order control passes, and an ordinary
JIT browser pair reproduces 106,905,968 bytes retained in the baseline but not
the candidate. Global Avail varies in the background; this is not exact heap
accounting or an audio improvement. Both builds and actual-source regression
pass. The NONE browser comparison remains unavailable after a guard-confirmation
and orchestration error; its missing fixed return is preserved, not a pass.

The mapping-cleanup testing archives are `pfjitmem.zip` / `pfnojitmem.zip`, with
`pfmem.sha256`, in the workspace root. They include the mapping cleanup; JIT's
executable is the native-tested `a5be8f23718477b4c79f588ae56c0cb09c8e45dc00b6e457d14edca9960bbfd1`.
Earlier `pfjitnew.zip` / `pfnojitnew.zip` contain engine `eb1c785d3a`, and all
older archives remain preserved. BuildID is intentionally unchanged; use the
archive manifest and executable hash. None includes private audio/2D diagnostics.

The X5000 zero-detune fixture passes 53,404 exact computed-value/final-rate
checks and eight balanced fixed-work rows. Its expression median is 33.5881%
shorter, with both balanced blocks agreeing. This is not a browser-speed or
audio-fidelity result. The combined private JIT also passes native offline
WebAudio rendering: three assertions, all 44,100 frames compared, two valid
nonzero buffers, 984 ms and normal browser exit. All 69 exported records and
installed identities are checked; private manifest restoration and VM closure
pass. The standalone fatal probe emits one redirect and stops its task while
a fresh guest Shell responds, but its exact native exception report remains
unavailable. It is not recorded as a full fatal-exception test pass.

On real hardware the combined JIT starts and exits normally twice. Aquarium XM32
has visible progression, but the user reports choppy sound. The genuine Wayfarer
YouTube wrapper reaches a sampled 1:51 at automatic 360p, beyond the earlier
minute boundary; the user reports unusable video and very choppy sound, worse
with the overlay. These are partial progression results, not usable playback.
The earlier 30-second Aquarium close was the scheduled test quit with code zero.
Ordinary full-watch YouTube still has the separately retained near-62-second
failure. Proof/session binding and cache state remain unresolved.

Two consecutive hardware exits left about 106 MB and 107 MB less free RAM.
The mapping cleanup above addresses the reproduced normal-exit gap; hardware
confirmation remains pending. Audio is still choppy, and Ambrozia is somewhat
better but still lags. Code-level Cairo/Skia/Pixman and callback-cost tests are
active; refresh-rate settings are not the proposed fix. The offscreen bitmap
test compares locked native storage with heap composition and upload, preserving
pixel/alpha checks. The private aggregate audio observer remains outside production; the scoped
Pixman optimization is integrated as described above. Google reCAPTCHA retry, Cedar TinyGL
compatibility and full WebGL/Wasm remain open. SMP work stays stopped.

Hardware tests use only fresh `Work:home` drawers and owned profiles. Two raw
executable transfers failed their full hashes; a verified compressed transfer
works. Failed files, the old log and original guard outcomes remain preserved.
The user approved ongoing hardware testing; user settings and installed drivers
remain untouched. Detailed workspace evidence is under
`dev/notes/fatal-cache-2026-10-27` and `dev/HANDOVER.md`.

The detailed results below retain earlier controls and their qualifications.

Engine `0b836f749d` requests 512 KiB for the dedicated MorphOS DataStorage
worker. Other platforms retain their existing thread call. The exact private
candidate passes HSTS savestate, eviction, timer-file and normal-shutdown
checks, followed by separate durable-profile reopen checks; the original
control passes the same persistence checks. Its ordinary browser start page
and normal exit also pass. A single named-task query reports nominal PPC
524,284-byte and M68K 16,384-byte totals, with both query returns exactly four
bytes. These are reported totals, not peak use, committed RAM or a general
stack-safety guarantee. Generic Timer first-creator/custom-target/error edges
remain untested; no causal claim is made about the earlier X5000 RAM-full run.
The private candidate used the earlier application binary. Integrated JIT/NONE
packages built from app `a76abbeb` and engine `0b836f749d` share BuildID
`20261027064233`; aliases are `pfjitds512.zip`, `pfnojitds512.zip` and
`pfds512.sha256`. Both builds and exact 42-file package checks pass. Integrated
JIT reaches the ordinary start page and exits normally. NONE's fixed 60-second
scene is gray without usable chrome; it still exits normally through the
planned Ctrl-Q. This does not establish a product failure or its cause.
A separate fixed observation with the same NONE executable shows a gray scene
at 60 seconds and the complete Start Page at 90 and 120 seconds, followed by
normal exit. The original gray-60-second result remains unchanged.
Both packages copy their two PROGDIR disk logs with RC0, leave the old RAM
log paths absent and untouched, and close their VMs with all guards cancelled.
JIT's host setup runner exit 143 is retained; its actual native setup return
was viewed and immediately confirmed without rerunning setup. Original
fixture/export failures and copied-back XFER mode failures remain preserved.
The package sources and archives remain unchanged by this documentation update.
Evidence:
`dev/re-youtube-fix/datastorage-r3-native-2026-10-27/`,
`dev/re-youtube-fix/datastorage-r3-continuations-2026-10-27/` and
`dev/re-youtube-fix/datastorage-ordinary512-smoke-2026-10-27/`,
`dev/re-youtube-fix/datastorage512-integrated-jit-2026-10-27/` and
`dev/re-youtube-fix/datastorage512-integrated-none-2026-10-27/`, plus
`dev/re-youtube-fix/datastorage512-integrated-none150-2026-10-27/`.

CPU review: the release still uses GCC `-O` / `-O1`. A new selective six-source
JS-unit `-O` / `-O2` shell pair is built on engine `0b836f749d`; the candidate
changes only its optimization override and private output paths, with identical
other ordered link inputs. VM correctness passes all eight tier arms: 48 flow
cases, 352 semantic checks, 1,680 numeric checks and two 2,000-call Boolean
controls, with clean native returns and VM closure. Root independently rehashed
185 result files and recomputed the strict oracle. The separate interpreter-only
X5000 run now completes eight processes and 48 rows, all 748–986 ms and above
its 250 ms floor. Five operations have shorter O2 medians in both balanced
blocks (pooled elapsed reductions of 1.7–5.6%); the sixth has opposing block
directions. Every raw row is retained. Root rehashed 99 files, replayed the
analyzer and viewed native RC0/batch DONE/export DONE/prompt with clean closure.
This is one fixed interpreter workload comparison; whole-browser gains and a
universal compiler benefit remain unmeasured. Evidence:
`dev/notes/physical-interpreter-o2-timing-2026-10-27/independent-result-data-review-root.json`. The FPR rounding candidate showed no dependable
gain over its balanced hardware samples. Ordinary arithmetic already uses native
PPC floating-point instructions. The proposed exact `-mabi=sysv` flag is rejected
by the target compiler; `-mcpu=e5500 -m32` additionally enables 64-bit GPR use
whose MorphOS preservation contract is unverified. No global CPU/ABI flags,
warm-up thresholds or compiler optimization defaults have changed.

The same selective override also passes a private full-browser pair: only the
six-source archive member differs; the other 846 members and ordered link
inputs match. Both packages pass the fixed seven-row pixel/scroll workload,
profile restoration, native RC0/DONE and clean VM closure. Root rehashed both
304-file results and the seven-file pair receipt, then replayed the reader.
The single graphics pair demonstrates no speed gain. A focused browser-JS
timing comparison is next; no private executable replaces the release.
Evidence: `dev/notes/interpreter-o2-browser-stage-2026-10-27/independent-result-data-review-root.json`.

The later interpreter-only browser ABBA experiment is incomplete. A test
mistake initially treated disabled-JIT diagnostic strings as literal false;
the corrected fixture uses the existing numeric test's `=== true` convention.
A/B/B each produce seven exact rows, but the second B has no return receipt
before the fixed observation/abort. The final A is not run. Root rehashes527 result files
and replays all three row oracles; no balanced ratio or promotion follows.
The failed leaf's normal fallback was cancelled during abort, without a normal
return; its outer guard stayed armed until supported VM OFF. Shutdown diagnosis
now precedes further interpreter optimization. Evidence:
`dev/re-youtube-fix/interpreter-o2-browser-js-r2-native-2026-10-27/independent-incomplete-review-root.json`.
Later lifecycle diagnostics find complete native A/B RC0/DONE receipts and all
11 shutdown markers by VM OFF despite a missing timely B return image. They
do not reproduce a hang or distinguish completion delay from stale rendering.
No interpreter performance ratio or flag change follows.

The private copy64 probe adds only `-mtune=e5500` to one kernel, retaining the
32-bit baseline ISA. Its VM correctness passes 8,192 source/destination offset
pairs and all 16 fixed workload rows with full byte/canary/checksum checks,
native RC0/DONE and clean VM closure. Root independently rehashed 117 result
files and replayed the oracle. All 16 timings are below the predeclared 250 ms
floor, so timing comparisons remain unavailable. Two copied-back XFER mode
differences are retained separately; installed/returned binary bytes match.
No e5500 performance or browser copy-hotspot claim follows. Evidence:
`dev/re-youtube-fix/tune-copy64-correctness-native-2026-10-27/independent-result-review-root.json`.

The scalar Speex resampler now has a private one-file `-O` / `-O2` pair.
The control reproduces the whole canonical object, and both links share the
same fixture and ordered runtime inputs. The first standalone link had an
allocatable build-ID note before `.text`; removing only that note restored
normal native returns. Both arms pass their individual eight-case, 19-phase
checks with 97 calls and 11,348 samples. Counts and call traces match, but 2,309
sample words differ, so the predeclared exact-equivalence gate fails. Static
code inspection finds fused multiply/add operations under O2 where O1 has none.
No tolerance was relaxed and no resampler/compiler-default change ships.
A separate O2 candidate adds only `-ffp-contract=off` and now passes the
unchanged exact native gate: all 11,348 IEEE32 samples, including signed zero,
match the canonical control output. Root rehashed 122 result files, replayed
the strict reader and viewed both native RC0/DONE returns; the VM closes cleanly
with all guards cancelled. The earlier fused-O2 failure remains preserved.
Performance is still unmeasured and production flags remain unchanged. Evidence:
`dev/notes/speex-o2-contractoff-vm-2026-10-27/independent-result-data-review-root.json`.

The separate quality4/quality10 controls now pass another 28,737 exact sample
words, including the default browser quality4 path and double-accumulator
quality10 path. The combined quality0/4/10 coverage is 40,085 samples; this does
not cover every Speex API or rate. Native returns and VM closure pass; root
rehashed all 145 result files and replayed the strict reader. Evidence:
`dev/notes/speex-q4-q10-vm-2026-10-27/independent-result-data-review-root.json`.

The approved X5000 timing setup completes, but the first control process
returns20 at `end>=start && end<deadline`, before usable paired timings. That compound
check does not identify clock failure versus excessive duration. The planned
90-second observation was missed and the original 120-second guard delivered;
the failed run is closed and preserved, with no second batch or retry.
Source/link inspection finds no static clock-ID, timespec ABI or deadline
arithmetic defect. Read-only recovery finds one completed direct row at6.60s,
then failure at the interpolated-row checkpoint; the failed operand remains
unresolved. No paired performance result or production flag change.
Evidence: `dev/notes/speex-o2-performance-2026-10-27/physical/batch1/failed-result.json`
and `dev/notes/speex-clock-source-audit-2026-10-27/AUDIT.md`.

The separate one-delay X5000 clock control passes: monotonic2.016712160 seconds
versus DOS2.020 seconds, reported timebase50MHz, raw API fields/native0/DONE and
connection closure verified. Root rehashes90 files, replays the reader and views
the actual return scene. This qualifies that coarse clock control; it does not
identify the old failed operand or establish resampler performance. A new fixed
65,536-call comparison retains the original checks/deadline/floor. Evidence:
`dev/notes/speex-clock-calibration-2026-10-27/independent-data-review-root.json`.

The completed X5000 scalar comparison measures shorter O2/contract-off pooled
medians in both balanced blocks: quality0 direct14.66%/interpolated30.87%, and
quality4 direct28.84%/interpolated44.91%. Each comparison has eight fresh
processes and16 valid timing rows, exact per-path counts/endpoint hashes and
normal returns. Root independently replays185/q0 and186/q4 evidence files and
their strict readers. The accepted late q0 first-batch screenshot remains
qualified. These are fixed fixture/path results, not browser CPU or audio
fidelity measurements. Evidence:
`dev/notes/speex-o2-performance-65536-2026-10-27/independent-result-data-review-root.json`
and `dev/notes/speex-q4-performance-8192-2026-10-27/independent-result-data-review-root.json`.

Engine `f66cafd0dc` applies only `-O2 -ffp-contract=off` to `resample.c` for GNU
optimized MorphOS floating-point builds. Global optimization, integer samples,
other platforms, CPU/ABI and JIT settings remain unchanged. The contraction
override retains the established rounding in the native quality0/4/10 gates.
Integrated JIT/NONE builds and host archive/kernel checks now pass. Root
independently rehashes 317 JIT and 322 NONE native result files, replays both
readers and recomputes the PCM tone measurements. JIT's controlled audio gates
pass; NONE's original fixture timeouts remain failed despite normal native
exits. The baseline and ordinary-music continuations above remain separate
gates. Published test aliases still contain appa76abbeb/engine0b836f749d.

The owned CPU1 size-limit VM comparison now passes both strict correctness
oracles: a small function executes Ion in both arms; the large function executes
Ion only with its size limit disabled. Effective Baseline/Ion, offthread request
and warm-up values match, both native commands return 0/DONE and the VM closes
cleanly. This establishes eligibility, not a browser speedup or hardware SMP.
The switch also changes inlining and loop-restart limits, so production keeps
its original setting. The X5000 Canvas sample passes three full pixel checks
and normal browser exit but records only five of seven required rows; completed
scroll and summary are missing, and overall timing is unavailable. Evidence:
`dev/notes/CPU-INSTRUCTIONS-STATUS-2026-10-27.md`,
`dev/notes/interpreter-o2-current-2026-10-27/independent-build-review-root.json`,
`dev/re-youtube-fix/ion-size-gate-fixed-native-2026-10-27/independent-result-review-root.json`
and `dev/notes/physical-canvas-scroll-2026-10-27/independent-result-review-root.json`.
The current pair's correctness evidence is
`dev/re-youtube-fix/interpreter-o2-current-correctness-native-2026-10-27/independent-result-review-root.json`.
The same latest browser/package/profile also passes an owned size-limit pair:
small functions execute Ion in both arms and the large control only with the
limit disabled. Both pass the fixed seven-row pixel/scroll workload, restore
their user.js input and exit normally with cancelled guards and clean VM OFF.
Single-pair timings are mixed; no general speedup or production recommendation
follows. Evidence: `dev/notes/ion-size-browser-status-stage-2026-10-27/pair-result-summary.json`.
The separate smaller hardware graphics attempt has no proven native browser
entry or return and no result receipts; its original deadlines and unknown
task state are preserved. A separate verified owned Shell completed the CPU
timing run above without input to the unknown task.

Storage cleanup removed 145 redundant partition extractions, retaining their
original XFER images and exact reconstruction ledgers. The removed logical data
is 98.53 GB; measured net free-space growth at cleanup completion is 10.87 GB,
qualified by concurrent VM writes and Btrfs compression/sharing. That first
pass retained unique RAM captures, profiles, VM ancestors and compact evidence. A 32 MiB kernel
dedupe pilot preserves both complete RAM files and all recorded metadata;
physical savings from that pilot are unestablished. Historical image replays
may require ledger-guided reconstruction. Evidence:
`dev/notes/re-youtube-fix-cleanup-2026-10-27/README.md`.
A separate retention pass retires four obsolete intermediate native-media RAM
checkpoints (8 GiB logical), retaining their final whole-RAM checkpoint and
all five extracted observation files. It shows an immediate 0.71 GB free-space
increase under concurrent writes. Arbitrary postmortem of those four retired
states is no longer possible; compact results remain. Root independently
checks the four removals, rehashes the retained 2 GiB final state and all five
observations, and verifies the historical 61 cleanup records unchanged.
No active profile/build, release, source or VM backing ancestor is removed.
Further raw YouTube-proof retirements remain held. Current report:
`dev/notes/re-youtube-fix-cleanup-2026-10-27/CURRENT.md`.

Latest embedded YouTube observation reaches media time 132.033196 seconds with
changing film and owned PCM signal activity. An early reset/seek makes the
original full-interval natural-progress predicate false; after the final seek,
25 observed states increase without a further observed seek. No page input was
sent. Native returns and VM closure pass. This is qualified embedded playback,
not full-watch repair, audio fidelity or AV synchronization proof. Full watch
still stalls near 62 seconds. Evidence:
`dev/re-youtube-fix/youtube-latest-integrated-embed-native-2026-10-27/independent-result-review-root.json`.

The latest matched ordinary-watch comparison stops at62.174738 seconds with
the script-size limit enabled and62.139137 seconds disabled. Both show the same
player error at120/180 seconds. Root replays raw media and owned PCM metrics;
native RC0/DONE, cancelled guards and VM closure pass. This setting did not
repair the observed case. The next control uses a newly empty profile and
ordinary Share/Embed/Open Frame navigation with genuine browser provenance.
Evidence: `dev/notes/youtube-ion-size-approved-stage-2026-10-27/independent-outcome-review-root.json`.

The new default-profile first-party Embed control stops at a genuine UI limit:
consent stays open and player `base.js:6541` triggers a slow-script warning.
No embed video or PCM is admitted; browser0/DONE and VM closure pass. Root
rehashes331 result files and verifies all six owned PIDs absent, allowing only
the concurrent CPU VM's read-only immutable seed. An earlier setup attempt
missed its confirmation deadline and remains failed. A separate private
seven-rule Wayfarer-style filter test is next; no blocker default changes.
Evidence: `dev/re-youtube-fix/youtube-latest-official-frame-r2-native-2026-10-27/independent-result-pins-review-root.json`.

The offline real Window.atob/U8 test now passes67,719 assertions,14 valid and
six invalid vectors, and33,830 decoded bytes, including its XOR negative
control. Root rehashes317 result files and replays the exact oracle; installed
package/profile restoration, raw native returns and clean closure pass.
The visible gate-return scene shows export0/DONE/prompt; browser0/DONE has
scrolled out and is verified separately in the raw receipt. This establishes
owned-byte parity, not provider-token, playback or JIT correctness. Evidence:
`dev/re-youtube-fix/youtube-t5-atob-latest-native-2026-10-27/independent-result-data-review-root.json`.

App `03cb344` moves detached console logs from `RAM:pf.out` / `RAM:pf.err`
to `PROGDIR:pf.out` / `PROGDIR:pf.err`. Each launch replaces these files in
the writable installation drawer. The JIT and matched NONE packages use
BuildID `20261027060609`; workspace aliases are `pfjitlogs.zip`,
`pfnojitlogs.zip` and `pflogs.sha256`. These log-only packages retain engine
`4c40397708`.
Both build/package checks pass. An X5000 test verifies all 42 installed files,
the persistent profile and both disk logs, with both RAM log paths absent
before and after the normal RC0/DONE return. A separate fresh-profile X5000
run renders the Start Page at 60, 90 and 120 seconds and exits normally.
The log-only no-JIT hardware transfer fails only the executable checksum,
despite its expected size; the gate prevents browser execution. Its single
read-only export attempt yields HTTP400 without a comparison file, so the
cause and native curl return remain unproved. A subsequent read-only VNC
connection confirms live desktop frames. All new hardware files stay in
`Work:home`; existing RAM files are preserved. Evidence:
`dev/notes/progdir-console-logs-2026-10-27/` and
`dev/notes/physical-workhome-progdir-startup-r2-2026-10-27/smoke/`,
`dev/notes/physical-workhome-progdir-nojit-2026-10-27/`,
`dev/notes/physical-nojit-transfer-export-2026-10-27/` and
`dev/notes/physical-vnc-readonly-after-export-2026-10-27/`.

Engine `4c40397708` fixes PPC Boolean recovery during an Ion bailout. PPC spills
booleans as full 32-bit words; the generic one-byte reader interpreted true as
false on big-endian machines. The PPC reader now uses the existing int32 reader.
Other backends and the JIT thresholds/compiler flags retain their settings.
The exact original/fixed shell comparison on X5000 reproduces the original
convolver-flow failure and passes all six flow, 44 semantic and 210 numeric checks
with the fix. A focused 25-Boolean bailout regression passes 2,000 calls with the
fix and fails its expected assertion with the original engine in the VM.
The fixed browser also passes the original convolution/resampling assertions:
two cases, three graphs and 793,800 finite samples under Ion, with a clean native
exit. Source and integrated machine text match the tested candidate; scratch
source filename differences explain relocated diagnostic-string offsets.
Evidence: `dev/notes/physical-boolean-word-2026-10-27/independent-review-root.json`,
`dev/re-youtube-fix/bailout-boolean-word-dsp-native-2026-10-27/independent-review-root.json`
`dev/re-youtube-fix/boolean-stack-bailout-native-2026-10-27/independent-review-root.json`
and `dev/notes/bailout-boolean-integration-2026-10-27/integrated-object-review.json`.
This fixes the demonstrated JavaScript corruption; full YouTube playback and
Bassoon/XM32 sound fidelity still need verification.

Previous engine `28ed814994` requests 512 KiB for dedicated media graph workers
instead of inheriting the main browser's 16 MiB stack. The tested candidate passes
the unchanged NoJIT 42-case panner corpus and three offline convolution/resampling
graphs with Baseline. A scratch observation build confirms actual graph-task PPC
sizes of 524,276 / 524,284 / 524,276 bytes and 16 KiB M68K stacks; usage samples are
not stack highwater or a universal safety bound. Ordinary integrated JIT Play/Pause
works and both exact packages produce owned PCM signal after ready AHI settings
inside private VMs. Original normal/outer guards delivered; NoJIT's visual playback
gates were missed after fallback, so the ordinary package smoke is qualified,
not a clean guard pass. Preserve those failed observations.
Evidence: `dev/re-youtube-fix/graph512-none42-native-2026-10-27/independent-review-root.json`,
`graph512-stack-observe-native-2026-10-27/independent-review-root.json` and
`dev/releases/2026-10-27-graph-stack/NATIVE-RESULT.md`.

Previous engine `f8781adbbb` restores native names for managed NSPR workers through the
statically linked libnix pthread API. The previous dynamic lookup silently left
OS task names unchanged. Internal full names remain available; native names use
the existing shortening at 63 bytes. Primordial and foreign task names stay
unchanged. Actual original/candidate NSPR fixtures both pass all 12 checks,
including name copies, long names, create/join and cleanup, with normal exits
and cancelled guards. Both canonical target objects match the native-tested
candidate's code and relocations. This improves diagnostics; no speed or memory
saving is claimed. The exact new JIT and NoJIT executables both return normally
in the closed local graphics test, with checked exports and all guards cancelled.
JIT completes 320 scroll steps and returns to Y=0; NoJIT has not completed at the
fixed 95-second observation, despite its clean exit. Root verifies 365 result
files, exact installed identities, equal initial profiles and nine processes OFF.
This does not certify sound, YouTube, CAPTCHA or real hardware.
Evidence: `dev/re-youtube-fix/nspr-thread-name-native-2026-10-26/independent-review-root.json`.
Browser evidence: `dev/re-youtube-fix/morphos-paint-wall-native-2026-10-26/independent-review-root.json`.

Previous frozen test pair: engine `f8781adbbb`, application payload `516ca3e`,
`dev/releases/2026-10-26-thread-names/`. Short SCP filenames at the workspace root
are `pfjitf878.zip`, `pfnojitf878.zip` and `pff878.sha256`. The private paint-timing
instrumentation is excluded from both archives. ZIP bytes and hashes are frozen;
the separate `NATIVE-RESULT.md` records their qualified browser result.

Prior audio proof: engine `31900bfd5f`, application payload `02813a89`,
`dev/releases/2026-10-26-panner-volume/`. It includes all earlier fixes described
below, plus constant-automation StereoPanner gain reuse and corrected stereo
input-volume propagation. The shipped numeric JIT backend/CPU/flags are unchanged.
JIT passes 42 native WebAudio cases/32,256 sample checks and clean exit. NoJIT has
matched configuration/installed identity/normal exit, but its independent full
oracle times out at 60s after 15 cases / 11,520 accepted samples; full 42-case NoJIT
coverage is incomplete. A separate three-case NoJIT fixture passes 2,304 samples
in 486ms but does not return before fixed shutdown guards fire; early quit/window
closure and graph teardown remain under investigation. Both archives pass
byte/mode/CRC/internal-manifest checks.
Older archives and failed diagnostic runs remain retained. These are test builds;
Bassoon sound quality, full YouTube watch and Google CAPTCHA are not declared fixed.

The existing fast `stage-package` target has now been proved against a full
`mach package`: all 33 payload files have identical bytes and modes, including the
actual full tarball contents. Stage~5s; full compression 452s in this run. Keep
native installed-identity checks and standard test-ZIP packaging unchanged.

Current physical X5000 result: four detected P5040 cores do not provide four
parallel ordinary pthread workers in the measured run. Further SMP, scheduler,
core-count and fake-CPU investigation stopped at the user's request on
2026-10-27; the completed evidence is retained. TinyGL Open returns NULL;
load-only capture of exact approved installed graphics copies passes a separate
constructor/control/14-section/native 0/DONE/QEMU 0/OFF gate. Graphics code remains
private and no installed driver is changed. `dev/sdk-source` is newly available
for source review. Numeric-emitter old/new shells are isolated experiments,
excluded from the test ZIPs until native correctness and timing establish value.

The detailed results below retain their original checkpoint context; references
to older frozen ZIPs do not supersede the latest pair above.

Engine `639d1f631e` avoids the software int64-to-float conversion for MorphOS
gradient positions that fit int32, retaining the full-range fallback and other
platform behavior. Root reruns400080 actual-source controls per platform mode,
the exact48-output native old/new comparison, and the browser paint/scroll/
resize/trusted-input/normal-exit gate (87pins/freshfiveOFF). Production object
text equals the tested candidate. Longer controlled diagonal/sheared gradients
improve about5%; radial timing overlaps. No whole-browser speedup is claimed.
Supplemental same-candidate repaint crops have nine radial pixels differing by
at most one channel level, without an old-browser control or regression claim.
Normal120/browser180 guards delivered after native return; setup/session cancel.
Evidence: `dev/re-youtube-fix/cairo-gradient-browser-native-2026-10-26/independent-review-root.json`.

Engine `f948e96d7b` fixes black transparent-popup margins by reporting native
transparency, preserving Cairo's premultiplied backing pixels and converting
only dirty rectangles into a separate straight-ARGB presentation bitmap. Host
alpha/dirty/lifetime controls and target build pass. Root reproduces the native
compositor probe and browser validation-arrow resize/reopen/input/normal-exit
gate, with fresh five-process OFF proof. Exact addon-permission popup and
physical R500 remain untested. Evidence:
`dev/re-youtube-fix/morphos-popup-browser-native-2026-10-26/independent-review-root.json`.

Engine `3b5ca1a67c` restores bundled addon installation in fresh MorphOS profiles.
The one-pref native trial shows all three shipped addons enabled and compiled
EasyList filters, responsive UI and browser0/DONE. Root reproduces46stage
identities/sixOFF and personally checks the scenes; no installed-profile export
or website speedup is claimed. The outer300 VM guard delivered after browser
return. Target libpref resource build passes. Evidence:
`dev/re-youtube-fix/distro-addons-native-2026-10-26/independent-review-root.json`.
Both changes are outside the frozen ZIPs below.

Engine `e2acad2d78` repairs a permanently latched memory-flush request after
async throttle suppression or failed dispatch. The timestamp is published before
observers or event completion can admit a later producer; queued/reentrant
requests still coalesce. Actual-source controls include old-source and mutation
negatives, failures/retries and timestamp ordering. Target build/relink and an
offline actual nsIMemory integration pass: three immediate/async/later
notifications, three coalesced recursive requests, observer removal, all native
rc0/DONE and six owned processes OFF. Root checks 51 frozen pins, 52 staged
identities, four installed hashes, ten semantic rows and a fresh actual-host OFF
proof. The normal fallback delivered after the captured native return; four
external guards cancelled. No OOM, memory-saving amount or YouTube cause is
established. The offered ZIPs below predate this separate repair. Run
`python3 platform/xpcom/tests/test_memory_flush.py`. Evidence:
`dev/re-youtube-fix/memory-flush-native-2026-10-26/independent-review-root.json`.

The final JIT archive's clean settled-consent full-watch control still fails:
home-page consent is visibly dismissed before Bunny, then a persistent terminal
player error appears. Browser and independent memory sampler return rc0/DONE;
root verifies 50 pins and nine owned processes OFF. Audio activity is present,
without a full playback, media-maximum, fidelity or memory-ownership claim.
`dev/re-youtube-fix/youtube-clean-settled-consent-native-2026-10-26/independent-review-root.json`
retains the closed failure; another identical watch replay is not queued.

The separate local Emerald Mines conversion now passes a calibrated audio
control: known440Hz tone followed by visible cave/right-left movement and four
active1s owned PCM bins wholly inside cave movement. Root verifies104pins, exact
assets, native returns and freshnineOFF. Activity is not fidelity/sync or a
complete-game proof. Public website/browser TypedArray semantics and offered
ZIPs remain unchanged. Evidence:
`dev/re-youtube-fix/emerald-game-audio-native-r2-2026-10-26/independent-review-root.json`.

The T5 stored-input diagnostic passes157 native owned-data checks after fixing
the script-load listener to use Document, where UXP stops eLoad propagation.
Two exact UTF-8 source/data pairs, cache reuse, native browser/export0DONE and
fiveOFF pass root and independent-agent review. No live provider computation or
new YouTube playback success. The first live stored-input call returns coarse
unavailable with no pair and an unanswered consent overlay. Native r3 then
closes8stage/42program/native0DONE/fourOFF with selected-fields unavailable and
no pair; its150s scene has no overlay and a terminal player error. Public source
mapping identifies a diagnostic mismatch: interpreter fields are nested safety
wrappers, while the collector expected strings. The owned schema correction is
under review. No paired live input, provider failure or JIT cause is established.

Engine `264e02d80f` prevents ordinary tasks from starving AHI refills by raising
only an inherited callback priority below1, preserving higher priorities and
restoring the saved value on shared cleanup. Buffers and latency stay unchanged.
Existing lifecycle controls pass six signed priorities and error/restore cases.
The private priority0/1/0 comparison reproduces first30s stereo-zero ratios
46.72%/0.50%/46.03%; callback CPU rises while main CPU falls and clock warnings
increase, so no total CPU or general UI gain is claimed. The separate ordinary
production-binary smoke without observer/CPU/AHI diagnostics shows AquariumXM32,
advancing playback, three short gaps in30s, native0/DONE and freshsixOFF. Root
reproduces21 closed pins/48inputs/3installed identities and views the scenes.
Residual gaps and physical-hardware behavior remain qualifications. Evidence:
`dev/re-youtube-fix/bassoontracker-production-native-2026-10-26/independent-review-root.json`.

The native Hyperliquid blank page reports its bundled noble-ciphers endian
guard. Official upstream2.2.0 endian support is mapped; no guard removal, global
TypedArray change or wallet operation was applied. Source HTTP limits are six
HTTP/1 connections per origin and248 global after the MorphOS256-socket budget
and eight reserved; HTTP/2 starts100 streams and adopts peer SETTINGS. These
are defaults. Existing-dashboard native Onet snapshots observe18/18/20 active
connections,12 Onet-family each and mostly H2, ruling out a global8 ceiling in
that load. Root verifies298pins/freshsixOFF. Main-task CPU52.3% and one20.568s
callback delay are measured; pending requests/H2 stream occupancy and the
socket-versus-callback-thread delay split remain unmeasured. No cap was changed.

App `c290bf4` makes the bring-up trap/watchdog helper an explicit startup opt-in
(`MOZ_MORPHOS_DIAGNOSTICS=1`). Ordinary startup leaves native OS exception
handling intact: the helper previously restarted a persistent fault at the same
instruction, producing a repeated trap loop. Direct diagnostic APIs, trace and
normal cleanup remain unchanged. Actual-source controls cover ten values on
MorphOS and other platforms, with an old-source negative. Target build and the
private native gate pass: default native trap port NULL, exact opt-in port owned
by a known native child, both browser returns, and two direct Start/Stop cycles
restoring inherited trap ports. Root checks 43 closed pins, 59 staged identities,
four installed hashes, eight rc0/DONE files and 12 process records across two
closed segments. The bootstrap outer guard delivered after native return; the
remaining leaf guards cancelled. This prevents automatic diagnostic interception;
it does not repair the initial abort or prove a performance improvement.
Run `python3 scripts/test-morphos-diagnostics-startup.py`. Evidence:
`dev/re-youtube-fix/diagnostics-optin-native-2026-10-26/independent-review-root.json`.
The final matched JIT/NONE pair below includes this change and passes native
package verification; existing archives remain unchanged.

Two additional repairs now pass focused native verification. Engine
`2bcbc5cc6c` limits each IDCMP input drain to 10 ms so a replenished native queue
cannot indefinitely defer painting and Gecko events. Actual-source controls
preserve FIFO order/replies, reject the old unbounded body and cover short,
slow and clock-wrap cases. The VM smoke passes wheel events in both directions,
painting during pointer activity, exact typing, resize and rc0/DONE/OFF. This
establishes fairness and functional regression coverage, without a CPU-saving
or website-cause claim. Evidence:
`dev/re-youtube-fix/morphos-idcmp-budget-native-2026-10-26/independent-review-root.json`.

App `c72c8ed` reads stream options before acquiring locks and releases a new
reader if writer acquisition fails, in both existing pipe pumps. It preserves
synchronous errors, exact thrown values and pre-existing lock ownership.
All 84 real-Streams host controls and prior rejection/shutdown/abort checks pass.
The offline native old/fixed fixture reproduces six old leaks, passes six fixed
cleanup/reacquisition cases and three normal transfers, with native returns and
all owned processes OFF. No connection to YouTube or CAPTCHA is established.
Run `node scripts/test-stream-acquisition.js`. Evidence:
`dev/re-youtube-fix/stream-acquisition-native-2026-10-26/independent-review-root.json`.
The final pair below includes both repairs and uses the accepted matched NONE
object tree. The older startup-capability ZIP predates them.

The automatic default-browser check now requires a registered native shell
service. MorphOS has no such backend, while the JS ShellService wrapper is
always truthy; the old check therefore offered an unsupported action in a modal
startup prompt. The capability guard leaves supported platforms and all user
preferences unchanged. Seven actual-source release paths, an old-source
negative control, independent module review and the target build pass. Native
fresh-profile startup renders without the prompt, accepts exact local-page
input and returns normally. All 42 native installed hashes and 54 staged inputs
verify; native shellContract=false, checkDefaultBrowser=true, promptCount=0 with
no prompt-count user value. Both browser leaves return rc0/DONE; six owned
processes are OFF. Input modes pass; the same three executable modes differ on
filesystem re-export as in the base package. This fixes the unsupported startup
prompt, without claiming a generic dialog-paint or CAPTCHA repair. Run
`node scripts/test-default-browser-capability.js`. Evidence:
`dev/re-youtube-fix/default-browser-capability-native-2026-10-26/independent-review-root.json`.

Latest verified test pair: `dev/releases/2026-10-26-input-stream-diagnostics/`.
Both contain app `0c150b8` / engine `2bcbc5cc6c`:

- `PowerFox-MorphOS-JIT-2bcbc5cc6.zip`, BuildID `20261026113057`, SHA256
  `14821d86315c148837fb4c4a1e230b33bd932d1e9dad4d8fa2dc41e84dd892f5`.
- `PowerFox-MorphOS-NoJIT-2bcbc5cc6.zip`, BuildID `20261026113122`, SHA256
  `9e5e2458f51df3014073fe0ddcd68ed7ba9d7468ce6b8b9c8a2a6cd2174167a4`.

Root verifies 45 closed pins, 101 staged byte/size/mode identities, all 42 installed
hashes per variant, actual Baseline/Ion 1/1 versus genuine NONE 0/0, fresh unchanged
launcher/exact address typing and native normal/hash/export rc0/DONE. All six
external guards and two normal timers cancel; eight owned processes and image
handles are OFF. Matched generated configs, ZIP CRC/bytes/modes and internal
checksums pass; browser assets are identical and toolkit differs only by declared
build-mode metadata. Three installed executable POSIX modes change on SFS-to-XFER
copy, while input modes and actual execution pass. This package gate does not
establish site playback, CAPTCHA, speed or physical-hardware reliability.
Extract into separate writable directories and use each `RunPowerFox`; profiles
remain separate. Earlier archives and user disks are unchanged. Evidence:
`dev/re-youtube-fix/input-stream-diagnostics-native-2026-10-26/independent-review-root.json`.

The earlier startup-capability archive passes a real Cloudflare edge challenge: initial
HTTP403, one ordinary checkbox, visible Verification successful and the ordinary
CapSkip site. Independent review reproduces55 staged inputs/four installed
exports,372 strict rows/68 requests, native rc0/DONE and five owned processes
OFF. Outer240 delivered after native return; the96-message cap limits coverage.
Startup includes high main-task CPU, with no JS/layout attribution or measured
speedup. Evidence:
`dev/re-youtube-fix/cloudflare-startup-release-native-2026-10-26/independent-review-sqrt.json`.

That earlier archive with a new empty default profile plays a YouTube-nocookie iframe in
a genuine local HTTP page. Root verifies100 closed pins, three installed files,
three guest/two host inputs, seven distinct movie scenes and117/117 active owned
audio bins after the observation window's first62s. Actual browser0/DONE and
eight owned processes OFF pass. This is qualified playback continuation:
playing-by180 and the final media clock were not observed, early scene cadence
was late, and normal420/outer480/session900 guards delivered after native return.
No session/user.js/observer or provider/header/player-option override was used.
It is one fresh-profile embedded video, without a full-watch repair or fidelity/
synchronization/performance claim. Evidence:
`dev/re-youtube-fix/youtube-fresh-http-embed-native-2026-10-26/independent-review-root.json`.

Engine `4f1dbf2d74` consumes MorphOS vertical-wheel release
events before dispatch. The previous unmasked comparison turned UP releases
into DOWN ticks. Actual-source exhaustive/negative checks and target build pass;
the private VM receives four trusted ticks per direction and moves228px each
way, with native0/DONE and complete OFF. Physical driver release emission and
resolution of the reported real-mouse symptom remain unproved. Evidence:
`dev/re-youtube-fix/morphos-wheel-native-r2-2026-10-26/independent-review-root.json`.

The private d800-based YouTube R8 control now closes with content timeout 0,
chrome timeout 30, watchdog enabled and one stable native document. A genuinely
warm ordinary selection plays the actual long Halloween video (8745.241 seconds)
but still stalls at 59.9945 seconds without a visible warning. Thirteen warm
uploads all finish HTTP200/normal stop: three large bodies remain deliberately
uncaptured, and ten complete 107-byte replies explicitly reject SPS3/aux10.
Five more requests start after the first sampled maximum. Root reproduces 25
closed pins, 20 inputs, three installed identities, 12 strict private logs,
native0/DONE and nine owned processes OFF. The normal660 fallback delivered;
external guards cancelled after proof. There are 64 active owned PCM bins
overlapping the changed source, without a fidelity/synchronization claim.
Independent system RAM minima are441810936 free/267386792 largest bytes, not
a per-process OOM verdict. The intended Snow Bear card moved before the click;
closed URI, title and duration identify the actual selected video. Timeout
changes are not a playback repair. Earlier R6 warning stacks map to player UI
geometry/events and Kevlar DOM mounting, with no new engine defect established.
R7 is setup-only after a missed host confirmation deadline, with no browser run.
The source/range-pinned public minter-method discriminator passes its offline
native positive/range-negative and cleanup controls after correction to the real
clearBreakpoint(handler) API. In the live watch it detaches on a source-identity
mismatch before any method breakpoint is installed; the branch result is
unavailable. Later the browser traps and does not return to Ctrl-Q; the original
720s outer bound closes it. Root verifies the 23 result pins, 25 staged identities,
three installed hashes, strict raw logs, 109 independent system-memory rows and
ten owned process identities OFF. Free/largest system memory reaches
39,478,760/262,160 bytes. Saved registers and the exact executable strongly fit
mozalloc_abort, but runtime load base and original abort reason were not retained;
OOM remains an inference. Initial Debugger attach/detach is a confounder. A clean
product control is separate; no method-breakpoint defect or playback repair is
established. Evidence:
`dev/re-youtube-fix/youtube-public-branch-watch-native-2026-10-26/independent-review-root.json`
and `dev/notes/youtube-native-abort-triage-2026-10-26/mapping.json`.

Emerald Mines separately aborts on its own little-endian heap assumption before
graphics. The exact shipped game has no Wasm fallback; lack of asm.js optimization
alone permits ordinary JavaScript execution. Root verifies 18 native memory and
fallback controls, original guard rejection, explicit-LE DataView integers/floats,
normal shell return and complete private VM closure. No global TypedArray change
or working-game claim is made. A bounded game-local AST conversion is being
investigated separately from the browser source. Evidence:
`dev/notes/emerald-mine-endian-2026-10-26/NATIVE-RESULT.md`.

Human Google testing reports one CAPTCHA success then a post-answer spinner.
The new native demo control instead stalls before any answer; it does not
reproduce that second-attempt path. Its late bframe request follows an unpainted
Default Browser modal, while its response is fast. Parent observer timers can
be suspended by modality, so their gap is not a generic main-thread-stall proof.
Cloudflare reaches successful verification after one checkbox; startup remains
slow. Root verifies the three native returns and ten owned processes OFF.
The separate settled offline commonDialog control passes visible controls,
initialization, four paints, 45 continuous XPCOM pulses, Escape and normal return;
root verifies five owned processes OFF. It does not reproduce the original
startup context or justify a generic Show/XUL layout patch. The fixed startup
module subsequently completes a first image challenge, green check and server
form success with defaults unchanged. Its second attempt remains inconclusive:
automatic userverify completesHTTP200/status0, but a65s screenshot gap leaves a
possible checked state unobserved before expiry. No second manually answered
challenge/form submission occurred. Root verifies55 inputs/four installed files,
54 completed requests, native returns and five OFF. The next ordinary two-attempt
control adds only bounded passive aria-checked state coverage, gated by a local
native DOM fixture. The human post-answer failure remains unreproduced.
Evidence: `dev/re-youtube-fix/recaptcha-capability-workflow-native-2026-10-26/independent-review-root.json`.

The startup-capability archive then passes two ordinary official-demo form submissions
with native checked-state coverage. The first includes a manually answered
image challenge; the second verifies automatically 4.950 seconds after its
checkbox click. Both server results report Verification Success. Root checks
26 pins, 55 inputs/four installed files, 333 strict rows/49 successful requests,
native rc0/DONE and five owned processes OFF; all three guards cancelled.
This closes the screenshot gap, without reproducing the intermittent human
Google Search failure or two consecutive manual image-answer rounds. Evidence:
`dev/re-youtube-fix/recaptcha-anchor-state-native-2026-10-26/independent-review-root.json`.

- Engine commit 9d37d6e312 makes color-only MorphOS Basic offscreen buffers use
  the real texture maximum, while depth/stencil/AA and other factories retain
  renderbuffer checks. The actual 4×4 GLScreenBuffer creation, same-size resize,
  viewport and both full RGBA/BGRA readback oracles pass in the VM. All 65
  actual-source gate cases and both byte-order tests pass on host. Three native
  global capability queries remain unsupported; no default provider switch or
  full WebGL claim follows. Engine afb50819a2 additionally passes actual
  PublishFrame/Front/Readback with all 64 poisoned BGRA bytes correct and no GL
  error. All 44 inputs, 13 source snapshots and normal native exit/OFF verify.
  The opt-in BasicImageLayer YCbCr path uses three samplers. TinyGL's missing
  vertex-attribute getters require a real baseline in the private context;
  other providers retain queried state. A private byte-BGRA to native-ARGB
  conversion corrects the big-endian Basic/Cairo consumer boundary. R8 validates
  all 64 complete 716800-byte frames (55 distinct serials/hashes), RGB difference
  at most 2 and exact alpha; all 16 GL checkpoints report zero error. Local video
  reaches end with audio activity and normal exit. Independent review verifies
  all 48 inputs, raw logs, screenshots, PCM ownership and host OFF. A later layer
  fails drawable creation and safely falls back to CPU; its precise failure stage
  is unproved. The final Cairo-only gate passes 85 host checks per endian plus
  17 state checks and the native build. Engine 382adf3a45 commits this default-off
  path. The frozen d811da66 same-binary comparison records main-task CPU 9.7540%
  unset versus 19.6673% enabled, both 990 quality frames/zero reported drops and
  36 active audio bins. The enabled arm issues 680 three-texture draws with seven
  drawable refusals and intended CPU fallback. All 15 inputs, identical prefs,
  native returns and actual-host OFF pass independent review. No CPU saving,
  whole-browser or hardware ratio follows from this single ordered pair.
  This remains opt-in, with no complete GPU coverage or video-speed claim.
  Engine 4fbd01e134 then caches one immutable Image and its completed native
  surface per layer, skipping repeated conversions safely. Host controls cover
  invalidation, check-mode transitions, failure and retained lifetimes. The
  corrected native R3 checks 66 complete frame rows (65 distinct serials/hashes),
  all within RGB tolerance 2 and exact alpha, and 64 actual cache hits tied to
  prior successful serials. Video ends at 5.59 seconds with owned audio activity,
  setup/browser rc0, normal VM closure and independent source/raw/OFF review.
  Installed identity uses frozen c31 copy/closed-donor continuity, not a new
  native executable hash. One later drawable refusal still uses CPU fallback.
  Evidence: `dev/re-youtube-fix/tinygl-video-cache-native-r3-2026-10-26/`.
  This proves correct reuse, not a speedup. The path remains off by default.
  Follow-up ecc217f5e4 reads RGBA directly into the destination backing and
  converts to the native Cairo word order once. It removes a full-frame temporary
  and copy while preserving existing producer locks and failure cleanup. Both
  endian host controls and old-source negative controls pass. Frozen4181's native
  gate passes65 distinct complete frames,64 cache hits and five explicit byte-
  order checks, with audio activity, normal return and independent OFF review.
  Evidence: `dev/re-youtube-fix/tinygl-video-fusion-native-2026-10-26/`.
  The existing small native diagnostic window remains visible. A closed frozen4181
  pair records main-task CPU 10.5031% unset versus 16.6102% enabled, with identical
  990-frame/zero-drop results and 36 active PCM bins. Concurrent CAPTCHA runs in
  both arms and additional YouTube load during the enabled arm prevent a causal
  ratio. All input/prefs/mode/task identities, normal returns and OFF checks pass
  independent review. No default enablement or frozen ZIP change follows.
  Evidence: `dev/notes/tinygl-video-fusion-timing-r2-2026-10-26/`.
  Engine 0e46604f62 then reads POWERFOX_TINYGL_VIDEO once on the main task.
  MorphOS libnix allocates on each successful getenv lookup; polling every paint
  leaked buffers. This is now a launch option, requiring a restart to change it.
  Host mode/cache and negative controls pass, followed by the native target build
  and fb4f check-mode run: 65 complete frames, 64 linked cache hits, exact alpha,
  RGB tolerance 2, audio activity and normal return/OFF. Independent review passes.
  No native heap-size or speed reduction is measured; frozen ZIPs are unchanged.
  Evidence: `dev/notes/tinygl-launch-mode-2026-10-26/`.
  Engine c4fb061159 implements the existing Basic layer cache-clear hook for
  these new resources. It releases the retained surface/Image/context on the
  owning task, keeps hard-failure state and counters, and allows normal lazy
  recreation. Actual-source virtual-call/lifetime/negative controls, independent
  review and the target build pass. Native7f6210 checks66 complete frame rows,
  65 distinct serials/hashes and65 linked cache hits, then resize/repaint, audio
  activity and normal0/DONE/OFF. Direct retained-layer clear/recreate is proven
  by the host test; native resize is only surrounding lifecycle coverage.
  One drawable refusal remains safely handled. Default and ZIPs are unchanged.
  Evidence: `dev/re-youtube-fix/tinygl-video-clear-native-2026-10-26/`.
  Engine 68576d58fa also caches the remaining launch-option lookup inside
  GLBlitHelper's owned-blit assertion. Only the private video caller enables
  this path; all release assertions remain. Actual-source host controls and
  the old-lookup negative control pass. Frozen 25b12e6e passes 66 complete
  native frame checks, 65 linked cache hits, audio, resize and browser rc0/DONE
  with independent closure review. No heap-size or speed result is claimed.
  Evidence: `dev/re-youtube-fix/tinygl-blit-launch-native-2026-10-26/`.
  A later drawable-refusal audit finds no additional cleanup/lifetime defect.
  The bridge intentionally permits one live drawable; competing layers can use
  the existing CPU fallback. Retained generic errors do not identify the exact
  native failure stage. Existing lifetime/endian/state tests pass; no shared
  context, added retry or default change is justified. Evidence:
  `dev/notes/tinygl-drawable-refusal-audit-2026-10-26/`.
  Earlier R6/R7 pixel failures used the wrong CPU byte-order reference. The
  standalone exact shader/matrix passes all 4x4 pixels; its larger NPOT attempt
  timed out without a durable phase log and establishes no driver defect.
  Engine 9cf1be6187 separately propagates readback allocation failure through
  every caller, preventing untouched pixels from being consumed. Both endian
  regressions, cleanup checks, negative controls, gfx/dom-canvas build and relink
  pass. Follow-up d2e310752a propagates surface-copy failures, balances mapping
  cleanup, checks ImageBitmap clone failures and corrects RGB565 high-bit packing.
  All 60 format/mapping/retry cases, both-endian readback tests, independent review
  and the coordinated MorphOS build/relink pass. Native allocation failure was
  not forced. No default switch or measured video speed benefit yet. Physical
  X5000/R500 testing remains pending because the hardware is unavailable.

- Native browser startup, writable profiles, resizing, clipboard text/HTML and
  clean shutdown have focused VM coverage. Profiles belong on writable storage;
  the testing launchers use `PROGDIR:Profiles/Testing` in separate install drawers.
- Typed arrays now use native byte order consistently with Web Audio. Native
  typed-array/audio checks and BassoonTracker music playback passed after the
  fix. H.264/AAC, VP9/Opus and bounded MSE fixtures reached end of stream.
- Arithmetic, BigInt, RegExp and command-line URI fixes have native regressions.
  The URI fix passed 38 path/URI checks. These passes do not establish that a
  current website's full JavaScript workload is correct.
- The same-source, matched-configuration JIT and NONE builds both stop at
  59.9945 seconds on YouTube. Each receives ten complete small UMP rejections
  (status 3 / aux 10); all observed fallback uploads precede sampled readiness.
  Compiled JIT is not required for this failure. Both decode video, produce
  captured PCM activity and exit cleanly. Audio fidelity and continuity remain
  unverified. AUTO makes this unsuitable as a performance comparison.
  A closed clean382 warm-selection test now preserves one ready document
  (82 positive inner13/page1 samples) and loads a new source after one ordinary
  recommendation click. New-source clock stops at61.15s with overlapping owned
  PCM; it does not exceed62s. A real main-app slow-script warning appears at
  +338.91s, line3713, without an explicit Continue/Stop. The selected owner/title
  matches the recommendation, but197.821s media duration differs from6:10:11;
  intended main-content playback remains unproved. Seven later opaque77 uploads
  include one complete SPS1 response rather than seven demonstrated rejections.
  Root and independent review verify all13 inputs, three release hashes,
  strict logs, native0/DONE and nine owned processes OFF. This supplies a concrete
  warning/continuation control, not a production fix or token-validity claim.
  Evidence: `dev/re-youtube-fix/youtube-warm-single-selection-native-r3-2026-10-26/`.
  The following R4 selected Snow Bear after scrollbar recovery but showed a
  black client and failed/unverified native return. Normal540 and outer600
  guards delivered; QEMU0/OFF is not browser rc0. Only prequit300 logs survive,
  before selection310.94s, so neither new media nor the planned Continue action
  is established. Root and independent review verify inputs and nine-process
  closure. No RAM/task/native stack trace survived; OOM remains unknown.
  Evidence: `dev/re-youtube-fix/youtube-warm-single-selection-native-r4-2026-10-26/`.
  Cancelling four Wayfarer-style player modules also failed to fix playback;
  the filter is not enabled by default.
  The current grey-field JIT build also fails an instrumented watch at sampled
  media time 62.201s, with 1,866 backend decoded video frames and normal exit.
  Two nonfallback 77-byte proof fields are sent after sampled readiness; both
  receive HTTP 200/123-byte UMP status 3 / aux 10 replies. Initialization delay
  alone does not explain this outcome. The bounded native-error trace hits its
  1,000-entry cap; its late TypeError has no concrete source-backed cause yet.
  Debugger overhead prevents an ordinary-run timing comparison. Audio was not
  measured in that diagnostic run.
  A separate current-build visit from a genuinely empty profile, using only the
  unchanged passive probes, also stops at 62.201s. Its 15 observed uploads all
  carry the fallback before sampled readiness, with ten complete SPS3/aux10
  replies. Both decoder queues wait for data without a media error; normal
  bootstrap/watch exits and all 12 staged files pass independent review.
  This excludes the old profile clone and Debugger as required conditions.
  Delayed consent still qualifies the comparison: Reject-all was clicked after
  the final observed upload, and terminal onset behind the dialog is unknown.
  Reopening that same new profile after saved consent also fails at 62.201s,
  without Debugger, a visible consent prompt or input before the terminal error.
  One 77-byte nonfallback upload follows sampled readiness and receives the same
  HTTP 200/123-byte SPS3/aux10 rejection. All nine stage files and normal exit
  verify; the private run is closed. No engine patch is justified yet. These
  three current controls did not capture audio output.
  A corrected local source-origin gate then passes all 17 semantics and zero
  observer/detach faults. Its closed 240-second watch records 474 exception
  crossings and 35 unique native reports without saturation, but the selected
  TypeError never recurs. Playback still stops at 62.201s; all 15 observed uploads
  use fallback metadata and all ten complete replies reject. This supplies no
  new engine-defect attribution or sound proof.
- App commit d089493 fixes pipeTo rejection with undefined being changed into
  fulfillment. All 26 Node native and 26 actual-polyfill cases pass. The MorphOS
  old/fixed comparison confirms three old undefined-rejection failures and zero
  fixed failures across 12 cases, including successful close/preventClose and
  lock release. It uses native ReadableStream and the actual bundled WritableStream
  implementation. All 14 inputs, normal return and closure verify. This is not
  a demonstrated YouTube fix. App c05493f additionally awaits directional
  read/write/close shutdown before releasing locks, preserving cleanup rejection
  values. Native old/fixed and Node native/polyfill checks pass. Pre-existing
  signal abort cleanup remains a separate documented limit.
  The ordinary cleanup-candidate watch still stops at 62.201 seconds; 16 fallback uploads
  precede readiness and ten complete UMP replies reject status 3 / aux 10. Browser
  rc0/DONE is confirmed; the 480-second external guard subsequently closes QEMU with status 0.
  Audio capture began after early playback and its active bins belong to VM
  shutdown, so it provides no media sound proof. The ordinary public Wayfarer
  embedded player does reach 369.810823 seconds with 10,554 quality-total frames
  and 698 dropped frames. All 12 complete media responses are HTTP 200/SPS1,
  allowing playback; that does not establish validation of the uploaded proof.
  All nine inputs, normal browser rc0/DONE and full VM closure pass root review.
  That first run is silent. A controlled follow-up identifies a private VM AHI
  mismatch: saved modes select USB audio, but the VM exposes I2S and no USB-audio device.
  Temporary I2S AHI/mixer setup makes the known local tone play on the same owned
  Sonos stream; the ordinary embedded video then reaches 158.2545 seconds with
  visible progress and sustained audio activity through the 60–180-second capture
  interval. All 14 inputs, native returns, unchanged host default sink and full
  closure pass independent review. Streaming uses AHI unit 0, while initialization
  also queries the Music/default mode. The tested setup changes both plus mixer,
  so that first run does not isolate one setting. A subsequent closed A/B/A
  changes only Music/default's mode while Unit 0 stays valid: PCM peak 4096
  becomes zero, then returns to 4096 after restoration. All 18 input identities,
  three native returns, persistent preferences unchanged and full VM OFF verify
  independently. The fix now passes a separate native old/fixed comparison:
  old missing-Music initialization fails; fixed missing-Music and fixed valid-mode
  controls emit the correct 440 Hz tone. All eight inputs and full native closure
  verify. Engine 2a0409119e fixes the dependency and is on private Gitea.
  The repaired browser passes the local 440 Hz control and reaches embedded-video
  time 165.3745 s with sustained captured PCM, normal exit and full VM closure;
  independent source/host and native reviews pass. No hardware mode is forced.
  The full-watch control with that exact repaired browser still stops at 59.9945 s
  despite 69 active audio bins. All 17 uploads contain fallback before readiness;
  ten complete replies reject with SPS3/aux10. Fresh executable and active-browser
  archive hashes, 11 inputs, native 0/DONE and full closure pass independent review
  in `dev/re-youtube-fix/youtube-ahi-fixed-native-2026-10-26/`. The AHI defect is
  separate from full-watch rejection. The ordinary first-party Share → Embed
  preview then reaches 255.7845 seconds with ready4/playing/audio/no error and
  7676 quality frames/340 dropped. Post-62-second playback overlaps 194.786 seconds
  of owned PCM: 195 nonzero bins, 192 above peak64. Parent watch is paused and
  the passive media selector is child-specific. All 11 inputs, freshly exported
  executable/browser archive, native0/DONE and full OFF pass root review. The
  watch guard was sandbox-spawned and later absent with state armed; successful
  cancellation is not claimed. Normal controller and actual-host session bounds
  existed. The next control uses existing Open Frame in New Tab from the genuine
  preview. Full watch, complete end of stream, fidelity and AV sync remain unproved.
  Provenance: earlier positive embed runs use released 6a/native42 plus private
  browser/omni 3d98efe4 containing pipeTo candidate af9854e5. The repaired AHI
  browser 44077314 inherits that verified resource lineage and preceding opt-in
  graphics WIP; it freshly exports toolkit omni, not browser omni. These are
  not untouched released-ZIP passes. The earlier AHI reduction used unchanged
  native AHI code. Its independent review is in
  `dev/re-youtube-fix/ahi-music-dependency-native-2026-10-25/`.
- Native guest-task CPU measurement identifies browser and worker ancestry.
  Its first local phase run records 599 animation frames in ten visible seconds
  and only two during the background phase. Timestamped R3 measures main-task
  CPU at 2.00% initial idle, 1.46% static, 15.33% visible animation, 1.99% background
  and 0.56% final idle over aligned 6.1–7.1 second windows. 35 linked workers remain
  separate, sampler overhead is about 0.07%; all 11 inputs and normal exits verify.
  The old stale-signal wake-storm fix is already present; no new idle-loop fix
  is justified. The longer same-binary Pixman comparison now completes three
  balanced pairs with all 18 full-image pixel oracles and six scroll checks
  passing. Median active Cairo OVER time is 30.362 seconds with VMX disabled
  versus 11.500 seconds normally; ADD is 28.776 versus 9.726 seconds. COPY and
  scrolling are essentially unchanged. All six native returns and three VM
  closures verify independently. This is a forced-Cairo local workload with
  concurrent host activity, not a default-Skia, browser-wide or hardware speed
  claim. Evidence: `dev/re-youtube-fix/pixman-browser-long-r2-2026-10-25/`.
  Earlier incomplete attempts remain excluded from the paired results.
  A later reCAPTCHA startup trace finds high main/helper CPU while logged main
  parsing/GC/compilation is modest. Helper tracing itself was an upstream null
  stub. A default-off repair using the existing map/mutex/lifetime passes host
  failure/concurrency checks and the MorphOS build. Engine 74527f62fb is on Gitea.
  Native R2b now exports 11 closed graphs including 5 JS helpers, with normal returns
  and complete closure. Helper GC totals 0.116 s; selected parsing/compression/Ion
  categories do not explain the CPU burst. R3 adds execution/RegExp/Wasm categories
  on the same frozen binary: Interpreter interval unions39.855s main/25.051s
  unnamed runtime versus RegExp0.02058s/helperGC0.15747s. These are wall intervals,
  not CPU; 160MB tracing perturbs timing. Trace-free matched controls then show
  PF2 no script error/second port14.986s versus PF0 timeouts41.392/41.396s/second
  port43.876s. PF0 has sustained main/direct-child CPU before the late request;
  all 14 channels finish HTTP200/status0 in each arm. Same executable, four
  installed exports, 12 normalized inputs and complete native closure pass root
  review. PF0 is runtime-disabled JIT, not compiled NONE. Concurrent VM load
  precludes a precise performance ratio; these startup controls do not establish
  full verification. No priority or provider-timeout change is justified.
- Both matched builds pass all 42 installed-file checks. The older NONE build
  had unrelated configuration differences and is superseded as a control.
- A public TEST-key reCAPTCHA widget passes in a fresh VM profile: visible test
  warning, one checkbox click, green check and success callback. All observed
  resource requests complete successfully and the browser exits normally.
  A subsequent real Google checkbox control with the latest address-bar JIT
  and a fresh profile opens the image challenge. Both transferred-port
  handshakes work and all 16 reCAPTCHA channels complete successfully. The same
  solveSimpleChallenge page error occurs before clicking but does not block
  opening; no timeout is captured. Independent review and normal closure pass.
  That early control left the challenge unsolved; the latest full demo pass
  below supersedes its verification gap.
  A later current-build check on Google's ordinary v2 demo also opens an image
  challenge, left unsolved. All 20 tracked channels complete HTTP 200/status 0,
  without observed script errors or pending requests at normal exit. All nine
  staged files and full closure pass independent review. A subsequent prompt
  click at 11.038 seconds precedes the second frame handshake by 6.176 seconds
  and also opens the real challenge. All 20 tracked requests, nine staged files,
  normal browser returns and full closure pass root review. This specific early
  path works. The host click helper stopped,
  but its reaped OS exit status is unknown;
  no newer CAPTCHA-specific build or changed blocking rule is established.
  Full real-demo verification now passes on the released current6a Selection-JIT
  build with a fresh profile: the image challenge accepts ordinary selections,
  shows a green check, and the submitted form returns “Verification Success...
  Hooray!” All 24 tracked requests finish HTTP 200/status0; all nine staged files,
  bootstrap/browser rc0/DONE and VM closure verify. Browser identity is inherited
  from the checked source snapshot, not rehashed live. The sandboxed bootstrap
  leaf guard failed to persist; the real outer guard stayed active, and bootstrap
  returned normally. The browser watch had its own working host guard. The
  user's spinner is now reproduced separately in released Selection-NoJIT with
  a fresh profile: two startup line 446 handshake timeouts at 40.1 seconds precede the
  checkbox at 95.0 seconds; the second observed port delivery at 42.3 seconds follows the timeout.
  All 14 tracked requests finish HTTP 200, but no challenge opens through 315 seconds.
  Normal rc0/DONE, nine inputs, three finished guards and five stopped owned processes verify.
  The same released JIT binary with PF_JIT0 also reproduces the spinner:
  line 446 timeouts at 38.838/38.840 seconds precede the second port at 41.322
  seconds. All 14 HTTP channels, nine inputs and normal exits verify. The
  separately compiled NONE binary is not required. Baseline plus native RegExp
  (PF_JIT1) also reproduces the spinner: two timeouts at 24.766/24.768 seconds,
  second port at 25.574 seconds and no challenge through 125 seconds. The repeated
  full-JIT control also fails, with a different delay: the challenge-frame response
  takes 13.625 seconds, versus 35 ms in the successful run, crossing the handshake
  deadline. The main-thread observer continues ticking during that wait. In the
  slower modes the frame request itself starts late. Mode alone does not explain
  every spinner. All 14 channels, nine inputs and normal closure verify in the
  repeated full-JIT run. The unchanged observer does not directly log context
  JIT options; tier labels describe the exact verified launch wrapper and source
  handling. The next full-JIT control opens the real challenge with no script
  errors and all 19 HTTP channels succeeding: its response wait is 47 ms, and
  the passive chrome-context record confirms both Baseline and Ion enabled.
  That control leaves the challenge unsolved; the earlier full verification
  remains valid. No provider timeout, protection, default or release ZIP changed.
  Evidence stays in the local workspace at
  `dev/re-youtube-fix/recaptcha-complete-native-2026-10-25/`.
  The Google Search freeze remains under investigation. The package
  already includes uBlock Origin, but MorphOS disables automatic bundled-addon
  installation after an earlier three-addon startup stall. A separate manual
  uBlock-only check installs and enables version 1.16.6.1 offline, opens its UI
  and exits normally. Reopening that profile loads 143,672 network and 41,487
  cosmetic filters; its closed database contains the compiled bundled lists.
  Actual cancellation remains unverified: a later local-page control stopped
  before its test button was clicked when screenshot capture hit a host quota
  limit. The browser return is unknown for that incomplete control; the owned
  VM and server are confirmed stopped. The native file picker is
  unregistered; opening the bundled XPI through its local directory reaches
  the normal installer. No blocking rule or default has changed.
  The startup-ordered Google inventory reaches the unusual-traffic page
  (HTTP 429) and reCAPTCHA resources: 14 observed channels, no useful
  nonessential block candidate, normal browser exit. It does not reproduce
  the user's blank or partly loaded Search page, and the late input attempt
  provides no page responsiveness result.
  A later current-build control reaches Google's consent modal over Search.
  Exact unsubmitted toolbar text, the File menu, navigation to a local document
  and normal exit pass. All 19 observed channels become idle with no pending
  requests or observer errors. The consent modal remains undismissed, so this
  does not establish post-consent Search responsiveness. No blocker changed.
- The hidden autocomplete selection fix passes the native old/fixed comparison:
  with all four suggestions off, the old browser ignores Enter for both complete
  test addresses; the fixed browser loads both exact documents. Native popup
  toolbar windows also keep hints visible during typing. Wider popup mouse,
  wheel and repaint coverage remains pending; this does not prove every lost-key
  report fixed. The candidate passes all 42 installed-file hashes.
- Callback-specific Debugger/console error names pass the coherent browser
  rebuild, targeted API syntax check and native shell regression with JIT off
  and on. Both old shells return 3 at the callback-name assertion; both fixed
  shells print PASS and return 0. The current native browser gate also passes
  JS and DOM callback names, semantic checks, relative locations, reload/detach
  and normal exit with zero observer faults. Absolute physical-file line mapping
  remains unresolved; both earlier failed line-calibration gates are retained.
  The diagnostic correction is not a demonstrated Google/YouTube fix.
- Pixman VMX passed focused native pixel regressions; bitmap-format guards passed
  host fault-path checks and native resize/repaint smoke. A longer same-binary
  six-run browser A/B stopped after five completed runs when a MorphOS
  registration timeout warning appeared after scalar3. All five returned 0;
  normal3 was never launched, and the private VM and guards are closed.
  Independent review confirms all five runs' image/scroll oracles, matching
  input preferences and normal exits. No completed six-run speedup is claimed;
  actual browser VMX dispatch was not independently observed.
  WebGL and WebAssembly are unavailable. The separate QEMU TinyGL microtile fix
  passes its targeted FBO discriminator. A subsequent bounded AGP readback fix
  passes two more 4x4 pixel checks. A same-object reattachment changes nothing;
  a real default-framebuffer-to-FBO transition after resizing repairs all four
  64x64 ReadPixels checks. Applying that transition after the initial attachment
  also repairs all seven early ReadPixels checks. Independent V10 review finds
  46 of 60 checks pass, with no prior passes lost; 12 GetTexImage checks and two
  shared default-layout readbacks still fail. All guards pass and the private
  VM closes. V11 preserves all 60 checks and three full image hashes. A fresh
  uploaded texture passes its roundtrip and rendered magenta ReadPixels checks,
  but both GetTexImage calls return its exact original uploaded bytes, including
  after binding the default framebuffer. The total is 54 of 70 checks passing;
  natural diagnostic rc1/DONE and full VM closure are verified. This narrows the
  readback defect without attributing it to the driver or emulator.
  This standalone workaround does not provide browser 3D support. The experimental
  native TinyGL GLContext adapter now passes actual Gecko initialization with
  no missing functions, and links a one-sampler shader with a complete FBO.
  Unsupported cube-map/renderbuffer/viewport limit queries still leave GL errors.
  R3 now passes actual browser RGBA and BGRA readback: both freshly poisoned
  64-byte surfaces match every expected byte with zero readback GL errors.
  Independent review verifies all 11 source identities, 44 native inputs and
  normal exit/closure. Commits 3e3335f94a and e7ca476e85 fix PBO availability,
  big-endian byte order and TinyGL BGRA fallback through the existing converter.
  Host regressions pass both byte orders, format selection and pack restoration. The ordinary provider and graphics defaults remain unchanged.
  A separate unmodified driver test renders one and four samplers correctly,
  checking all 64 image bytes and guards, but rejects five through eight during
  linking despite reporting six. Retained binary analysis finds a four-sampler
  compiler ceiling and six-entry driver state arrays. A reported-limit override
  alone is therefore unsafe. These historical captures and VM results do not
  establish current physical R500 identity or eight-sampler rendering. Ordinary
  RGBA/mask/backdrop composition uses at most three samplers, providing a route
  worth testing within the measured limit; the five-sampler video effect needs
  fallback. AmigaOne X5000/R500 hardware remains unmeasured.
  Engine commit 38bfb921c7 adds runtime CPU checks to text, UTF conversion and
  YUV filtering and separates the UTF-8 vector loop from the baseline decoder.
  Focused host checks, independent source review and the coherent target build
  pass. Five baseline objects contain no VMX instructions and all 42 packaged
  files verify. The current testing ZIPs include this repair and pass native
  startup and identity checks in both modes. A separate UTF-8 diagnostic stops
  at truncated E2 82 at EOF, before reaching the ASCII/VMX path. Source/API review
  identifies a pre-existing stream-finalization gap; native old/current equality
  is still pending. JIT mode does not control these paths. Non-VMX hardware and
  native YUV filtering remain unverified. The standalone graphics probe pair is
  prepared and reviewed separately for the first hardware check.
- The requested neutral fields pass the first JIT native comparison: URL and
  search backgrounds change from RGB102/136/187 to243/243/243 with black text.
  Both compared browsers return0/DONE; all42 candidate files match. The same
  run exposes weak blue-on-blue selected text, so a follow-up pairs the existing
  native fill background with its matching fill-text pen. That final selection
  mapping now passes native JIT and NONE checks: black selected glyphs on the
  native blue highlight, grey unselected fields, all 42 installed-file hashes
  and normal browser exits. The first grey pair is preserved.

- Engine ff19bf9cb7 corrects little-endian transfer-map pointer decoding during
  discarded-buffer cleanup and three in-place transfer state/ownership writes.
  The regression covers unread, partially read and consumed custom transfers.
  Independent source review, target syntax checks and coherent builds pass.
  The old standalone runner times out during JS initialization before reaching
  its test; this is not the expected regression failure. Its fixed arm and both
  UTF-8 controls were not started. All five guards finished, seven owned processes
  stopped and images are idle. Native regression remains pending. This is
  separate from the reCAPTCHA cause:
  the real control already delivers both transferred MessagePorts successfully.
  A subsequent link/disassembly audit found weak mozglue imports left unresolved
  in the standalone runner, producing 22 direct calls to offset zero. Relinking
  both frozen runners with the normal build's exact mozglue object expansion
  removes all 22; both links and strips pass. Native reruns remain pending and
  no browser code changed for this harness repair.

## Frozen testing artifacts

The new AHI/TinyGL testing pair in `dev/releases/2026-10-26-ahi-tinygl/`
is frozen from app `7270696b418b1aae666c989c63c25efd82e49db8` and engine
`382adf3a45803fe1442201d47042e12678163f55`, before the cache follow-up above.
Both contain the address-bar/grey-field, AHI Unit 0, stream cleanup and graphics
correctness fixes. Clean builds, matched configuration, 42 files/41 checksums,
ELF backend identity and current bundled stream source pass independent host
checks. Browser assets are identical; toolkit content differs only in the
reported `--disable-ion` configuration option. Both variants now pass all 42
native installed hashes, expected Baseline/Ion modes and actual packaged
RunPowerFox startup/rc0/DONE. Independent review checks 162 staged file/mode
occurrences and 19 owned processes across retained attempts. The initial NONE
100-second guard delivered after normal browser return; this remains qualified.
Older diagnostic site-playback results are not attributed to these frozen ZIPs.
Evidence: `dev/re-youtube-fix/release382-verification-2026-10-26/`.

The clean JIT program now also sustains changing YouTube video and owned audio
through a 180-second observation of a sole embedded-player tab, restored from
an unchanged genuine saved browser session. Its executable and both active omni
archives match this ZIP. All 54 transfer inputs, the actual native rc0/DONE and
full closure pass independent review. This is a reused-session visual/audio
result: the attempted passive observer did not load, so exact media position,
quality/decoded counters and absence of script errors are unverified. It does
not repair the full watch page. Evidence:
`dev/re-youtube-fix/youtube-clean-session-restore-native-2026-10-26/`.

The matched clean NoJIT ZIP now passes the same genuine-session observation:
visible clock0:35→3:54,180/180 nonzero audio bins and all118 bins after+62s
above peak64. All46 staged files/modes, three actual installed executable/omni
exports, unchanged prelaunch session, sole startup.page0→3 edit, nativeNONE
rc0/DONE and eight stopped owned processes pass independent review. No observer
is staged. Both results use a reused controlled profile, not untouched defaults;
no exact frame counters, speed ratio or full-watch repair is claimed. Evidence:
`dev/re-youtube-fix/youtube-clean-none-session-native-2026-10-26/`.


The same frozen JIT program completes a genuine reCAPTCHA image challenge,
green check and ordinary demo submission with packaged default preferences.
All nine former test overrides are removed and effective settings read back;
all32 channels finish HTTP200/status0, no script errors are observed,12 staged
files/modes and four installed exports match, and native0/DONE plus seven owned
processes OFF pass independent root review. This passive-observer/CPU-monitor
run needs no reload or retry. It proves one real demo workflow, not every
site/network condition; the separate reload spinner remains unresolved. Evidence:
`dev/re-youtube-fix/recaptcha-release382-default-native-2026-10-26/`.

Engine 2d9f084648 repairs a separate NSPR error path: after WaitSelect reports
EBADF, the MorphOS fake-poll implementation now validates descriptors against
the native socket table instead of libnix's independent file table. Fourteen
host controls and the old-source negative control pass. A native seven-check
discriminator reproduces the old misclassification and verifies that only the
closed socket receives NVAL with the fix; actual rc0/DONE and closure pass root
review. The configured NSPR target and browser relink succeed. This tests the
complete actual fake-poll function, not full PR_Poll/browser integration; no
EBADF or causal link to the CAPTCHA delay was observed. Generic file polling
support and failure-classification policy are unchanged. Evidence:
`dev/re-youtube-fix/morphos-poll-native-2026-10-26/`.

Engine d800cab1b0 removes per-lock planning allocation in MorphOS RecordReplace.
One 12 KiB static plan is reused under the existing mutex, with no escaping pointer
or added thread-stack storage. Acquisition, publication and rollback remain
unchanged. Host failure/threaded/poisoned-content controls and the old-source
negative pass, followed by the target build and native SQLite gate on three
private volumes: NORMAL locking, DELETE journals, 12 transaction handoffs,
integrity/value checks, cleanup and actual browser rc0/DONE. Existing native record
controls pass on all three handlers using process-local fallback. Independent
installed-input/GUI/return/OFF review passes. This adds 12 KiB BSS and removes the
plan allocation/clear/free work; no browser speedup or native cross-process
lock-exclusion result is claimed. Frozen ZIPs are unchanged. Evidence:
`dev/re-youtube-fix/morphos-record-plan-native-2026-10-26/`.

The bundled uBlock also demonstrates a native blocking decision in its retained
UIFix browser/profile. One Google telemetry fetch is rejected while a local
control image loads; Logger identifies the existing EasyPrivacy
`||google.com/gen_204?` rule. Actual browser/XPI identity, normal0/DONE and full
VM/server closure pass root review. No rule/list changes, current382 Search
responsiveness, packet-level absence or CPU benefit are claimed. Evidence:
`dev/re-youtube-fix/ublock-request-native-r2-2026-10-26/`.

The separate current382 Google Search run renders real organic results after
ordinary consent rejection. Scrolling, exact non-submitted address-bar text
and the File menu respond. A controller key error then stops the VM before
ordinary browser return; no watch rc/DONE or full-baseline pass is claimed.
Root verifies all 12 staged inputs, four installed exports, nine default
preferences, 377 rows/102 requests and seven stopped processes. Failed/aborted
channels remain recorded. The bad key is now rejected before queue delivery;
the corrected sequence has not been rerun. This does not establish a fix for
the user's earlier unknown binary/profile. Evidence:
`dev/re-youtube-fix/google-default382-native-2026-10-26/`.

A source-only correction qualifies the older YouTube “nonfallback77/88-byte”
interpretation: the old parser recognizes only the short cold-start envelope.
The public integration also emits an error envelope of those possible sizes.
The new structural-only classifier distinguishes candidates without reading
message/stack text;103 host controls pass independent review. Historical uploads
cannot be reclassified, and a non-cold-start value is not proof of successful
provider execution or validity. No full-watch fix follows yet. Evidence:
`dev/notes/youtube-upload-envelope-2026-10-26/`.

The closed current382 full-watch follow-up observes15 cold-start candidates,
all before sampled readiness152.64–157.86s, and ten complete SPS3/aux10 replies.
No public error-envelope candidate appears; playback still stops at59.9945s.
Root and independent review verify13 inputs, three installed files, eight
strict private logs and native0/DONE/OFF. The420s normal quit fallback delivered;
the first failed20s-return attempt remains separate. This narrows the diagnosis
without establishing a provider/API fix. Evidence:
`dev/re-youtube-fix/youtube-upload-envelope-native-r2-2026-10-26/`.
The earlier seven-rule filter pair confirms four player-module cancellations
only. A new default-profile occurrence trace counts exact /next candidates before
context rejection: 184 HTTP callbacks, zero candidates/context errors over 373.15
seconds. It changes no requests and proves no blocker or CPU benefit; embedded
initial data and later navigation remain separate. All 10 inputs, four installed
exports and normal0/DONE/OFF pass independent review. Evidence:
`dev/re-youtube-fix/youtube-next-occurrence382-native-2026-10-26/`.

The shipped-thread-settings control restores parallel parsing and offthread Ion
to true/true, with native readback and runtime flag1. Full watch still stops at
59.9945 seconds: 15 cold-start uploads before readiness 184.77–190.15 seconds,
ten SPS3/aux10 replies and 68 active owned PCM bins. All 13 inputs, three installed
exports, eight complete private logs and native0/DONE/OFF pass independent review.
Host wait-client exceptions and missing scenes remain qualified; the normal 420s
quit delivered. No worker-use, fully default-profile or timing-ratio claim.
Ordinary same-document selection of a new video after initialization is the next
discriminator; public-source review shows Pause alone need not suspend loading.
No provider/API or production blocker change follows. Evidence:
`dev/re-youtube-fix/youtube-packaged-thread-defaults-native-2026-10-26/` and
`dev/notes/youtube-upload-envelope-2026-10-26/RETRY-PAUSE-SOURCE.md`.

| Mode | Build ID | ZIP SHA256 |
|---|---|---|
| JIT | 20261025235651 | `4391a8f9afa69d50d41ef9e8a8ece74abc511ccef4349801f569ed69e80f2c35` |
| NoJIT | 20261026000000 | `1ca43d4ecda64c6e9f2364f8d68c4f59f015b43c9a97feeac416d9c2a40d7952` |

The retained grey-field testing pair uses application
`1ce10f98eecbdb4e7461e10a50d1968e9e2bef77` and platform
`6a5dedea61fdb8b2eb5235fa19e14299d2403215`. Both include the address-bar,
callback-specific diagnostic, neutral-field, native selection, CPU dispatch and
transfer-cleanup fixes. Later documentation commits do not change these
frozen source identities. The coherent builds and
independent archive/configuration checks pass. Each variant passes all 42
installed-file hashes in the VM, expected JIT/NONE mode, ordinary toolbar
startup, grey fields, readable selected text and clean rc 0 exits. All guards
finished and the private VM closed. The separate JSAPI timeout described above
does not establish the transfer-cleanup regression result.
The current JIT live YouTube diagnostic result is recorded above. The current
NONE package has not repeated the older matched playback control, and neither
package has physical MorphOS hardware validation.

| Mode | Build ID | ZIP SHA256 |
|---|---|---|
| JIT | 20261025175436 | `ff4eca0a757ba5c0fdcf8afd1c2597c7c663c29ea3cdbf0032d2de9d70941659` |
| NoJIT | 20261025175522 | `b3e72d5d7521ff68db317a2f962a92ddc3057df18d95fc956ce73dd403312e58` |

Files: `dev/releases/2026-10-25-grey-fields/PowerFox-MorphOS-{JIT,NoJIT}-6a5dedea6.zip`.
Extract into separate writable drawers, CD into each drawer in MorphOS Shell,
and run `Execute RunPowerFox`. Each uses its own `PROGDIR:Profiles/Testing`.
The directory also contains combined checksums and concise testing instructions.
Build/package review is in `dev/re-youtube-fix/neutral-fields-selection-2026-10-25/`;
native validation is in `dev/re-youtube-fix/selection-validation-native-2026-10-25/`.
No user profile or test observer is shipped. Older archives remain unchanged.

The earlier matched YouTube comparison used application
`112eeeef2ed017c1d4faf8b893eb8d85969222a0` and platform
`0592f7c4c1961bf70438b5ab61248cf2f2e1c3c3`. Later documentation/tooling commits
do not change these artifacts or their recorded source identity.

| Mode | Build ID | ZIP SHA256 |
|---|---|---|
| JIT | 20261025113639 | `76c6df83466adbb36a2ebbc682ca2ddd12849dab9692aeeb4b38ee30d03f95e4` |
| NoJIT | 20261025124713 | `e71ee1a02e6cfaecffadc445e3af7195579059d7d371f91d12e470b84f10dad3` |

Files are retained outside source Git in the evidence workspace:
`dev/releases/2026-10-25-matched-source/PowerFox-MorphOS-{JIT,NoJIT}-0592f7c4c.zip`.
Both pass host package checks and all 42 installed-file hashes in the VM.
The matched YouTube/audio comparison is closed: both reach the same failure.
Extract into separate writable drawers, CD into each drawer in MorphOS Shell,
then run `Execute RunPowerFox`. Use fresh test profiles after the endian change;
preserve existing profiles as backups. No test observers or user profiles are
included in the ZIPs.

The earlier JIT-only input/diagnostic candidate uses app
`d60f3a2a69ba4fdc751971a50d3c5ec425354096` and platform
`e06c3e0e6bc79c2df791aad1265aa02b983bc081`, BuildID `20261025141601`.
Its ZIP SHA256 is `fb9809c527d89a44200355951b4c726949fe79d43925eeb04e4bcb169075a399`;
browser SHA256 is `1d0510d34cf7d11dd98e60a0092ba85bddfceb490506d180370b29f1bbd8fabb`.
It is retained at `dev/re-youtube-fix/enter-errorname-2026-10-25/browser-candidate/`
with the native UI comparison in `browser-ui-callback-native-2026-10-25/`.
Its native old/fixed address-bar comparison remains the focused fix evidence;
the latest pair above rebuilds both backends with those corrections.

## Build and package in the existing workspace

The retained development layout is `$MORPHOS_WORK`, with this
repository at `dev/ports/powerfox-classic`. It uses GCC 15.2, MorphOS SDK
20260529, libnix (`-noixemul`), autoconf 2.13 and a separately built static libffi.
The SDK/toolchain, its local patches, `dev/env.sh` and `dev/vendor` are external
prerequisites. The tracked `.mozconfig` contains that workspace's pkg-config
path; the packager also expects its toolchain layout. A source clone alone is
not a complete cross-build environment.

From the existing workspace root, after committing the intended source:

```sh
source dev/env.sh
cd dev/ports/powerfox-classic
./mach build -j8
gmake -C obj-morphos/basilisk/installer -j1 stage-package
python3 scripts/package-morphos-tests.py --mode JIT \
  --objdir obj-morphos --output /tmp/powerfox-test-packages
```

Use a new output directory for each artifact. The packager refuses overwrites,
requires clean source, verifies the generated backend, strips a copy using the
target toolchain, supplies launchers/licenses and checks the ZIP payload.
It records current source HEADs, so build from those commits before packaging;
do not relabel an old object tree with newer source revisions.

`stage-package` plus the existing ZIP packager took 6.572 seconds in the retained
proof, versus 398.441 seconds for `./mach package`. All payload bytes and modes
matched the full package; an in-memory witness became byte-identical after
normalizing only ZIP member timestamps, without modifying either archive.
The avoided work was gzip level 9 on the 1.94 GB unstripped
executable. This uses the existing staging target, not reused stale assets.

For NONE, use a separate object directory and a private mozconfig sourcing the
same base config, overriding `MOZ_OBJDIR` and adding `--disable-ion`. The matched
experiment copied the current JIT configure cache into the fresh object tree,
then independently compared generated defines, substitutions and exported
headers before building. Only the intended backend switch and build paths/
metadata may differ. Runtime `PF_JIT=0` does not create a compiled NONE build.
Do not reuse the old `obj-morphos-nojit` tree as a matched control.

## Evidence and next handoff

The external workspace's `dev/STATUS.md` is the short current-state entry point;
`dev/HANDOVER.md` preserves the detailed history. The repository owns the shared
[closed-run comparator](scripts/morphos/COMPARISON.md). Its status text comes
from an explicit record, so update that record when a run finishes.

Retained evidence directories under `dev/`:

- `re-youtube-fix/youtube-urlfilter-uri-2026-10-25/`: closed filter comparison.
- `re-youtube-fix/powerfox-none-matched-2026-10-25/`: configuration, build and package checks.
- `re-youtube-fix/powerfox-backend-pair-2026-10-25/`: closed matched backend comparison.
- `re-youtube-fix/packaging-stage-proof-2026-10-25/`: full-versus-fast package proof.
- `notes/pixman-browser-ab-2026-10-25/`: prepared browser benchmark.
- `notes/pixman-browser-batch-2026-10-25/`: six-process native benchmark staging.
- `re-youtube-fix/google-network-native-r3-2026-10-25/`: closed aborted navigation,
  native callback shell comparison and partial uBlock activation.
- `notes/google-network-ready-2026-10-25/`: startup-ordered inventory retry.
- `re-youtube-fix/tinygl-v8-native-2026-10-25/`: unchanged reattachment control.
- `re-youtube-fix/tinygl-micro-fix-2026-10-25/`: isolated QEMU fix and native evidence.

Correlate the user's post-click CAPTCHA error with its frame and request status;
the screenshot alone does not establish the timeout's cause. Default-profile
CAPTCHA submission and native uBlock cancellation are now independently verified.
The completed six-arm Cairo/VMX workload has pixel/scroll oracles, but does not
establish default-Skia or whole-browser speedup. Physical
non-AltiVec and X5000/R500 execution remains pending. The prepared original/corrected TinyGL probe pair
can measure that hardware independently. Native browser DOM regression and wider popup/input
coverage remains open; the focused address-bar Enter regression is complete.
Keep native probes, frozen binaries, profile seed and timing anchors fixed
during each comparison. Review closed exports. Each operator owns a separate
private VM with independent writable disks, runtime files, sockets and guards;
do not wait for a global VM lease. The launcher runtime-directory override
is committed on private Gitea as 9bca570; its default paths are unchanged.
Publish reviewed commits to the private Gitea repositories. Raw profiles,
network logs, PCM, disassemblies, SDKs, disk images and test ZIPs remain outside
source Git; no user disk or older release is replaced by this cleanup.

Repository/branch audit: current private work remains on local `morphos`, tracking
Gitea `origin/main`. App local `main` and engine local `master` are PUBLIC
upstream reference markers, not publish targets. All remaining experiment
branches/worktrees are referenced, so none qualified for safe deletion. Keep
the immutable X5000 checkpoint tags and detached frozen reference sources.
Detailed audit: workspace `dev/notes/repo-cleanup-2026-10-28/`.

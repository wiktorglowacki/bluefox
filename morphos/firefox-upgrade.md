# Selective Firefox engine updates

Start: 2026-11-12. First pinned audit: Firefox 52 → Firefox 53.
Mozilla release tags: `FIREFOX_52_0_RELEASE` at
`44d6a57ab554308585a67a13035d31b264be781e`, and
`FIREFOX_53_0_RELEASE` at `d345b657d381ade5195f1521313ac651618f54a2`.
The engine remains UXP/Goanna; completing selected changes from a Firefox
release does not establish equivalence to that release.

Review Mozilla changes release by release, starting after the ESR 52 fork.
Use C/C++ and existing engine facilities first. Add PowerPC assembly only for
a measured hot path. Rust is a fallback when adapting an upstream component
is more practical. Preserve the libnix/no-ixemul ABI and both G4 and e5500 lanes.

For each upstream change, record: already covered, applicable, adaptation
needed, irrelevant, or blocked by a named dependency. A generic change can be
required even when it contains no MorphOS code. Review prerequisites before
skipping a patch; handle applicable security fixes without waiting for the
historical feature sequence. Do not remove legacy interfaces merely because
Firefox removed them. Keep each independent behavior change in its own commit,
with provenance, a regression test and explicit validation limits.

## Checkpoint reporting

At every checkpoint, state the upstream versions being examined, the main
website-facing changes between them, which UXP already includes, which this
batch adds, which are skipped/deferred and why, and the measured correctness
and performance outcomes. Keep ancestry/release auditing separate from the
current Goanna version; do not call a partial checkpoint Firefox parity.

For the completed 52-to-53 checkpoint, the upstream headline areas are CSS masks,
caret color, place shorthands and flow-root; JavaScript standards corrections;
event/DOM/worker interfaces; and media playback promises/audio node interfaces.
The ledger below distinguishes existing UXP implementations, the first three
qualified compatibility fixes, and fourteen additional committed behavior groups
with their observed validation scope. Later dependency repairs are identified by their actual upstream
version. These compatibility changes make no speedup claim. Later audio work,
including Firefox 76 AudioWorklet, remains separate.

## Firefox 54 selective checkpoint

The examined interval is pinned Mozilla `FIREFOX_53_0_RELEASE`
(`d345b657d381ade5195f1521313ac651618f54a2`) to
`FIREFOX_54_0_RELEASE` (`e832ed037a3c23004be73178e546d240e57b6ee1`).
The engine remains UXP/Goanna. This checkpoint records selected relevant
compatibility changes and explicit exceptions; it does not establish Mozilla
ancestry, a complete security audit, or full Firefox 54 equivalence.

Compared with 53, upstream 54's website-facing changes include basic clip-path
shapes, alignment/control/grid fixes, transparent-color serialization, JS
coercion/source-text fixes, worker/client and URL/global APIs, Web Audio error
handling, and removal of HTTP pipelining. Substantial portions already existed
in this fork. No Rust, assembly, added dependency, or version-branding change
is needed for this batch.

### Added or repaired behavior

| Group | Result | Upstream provenance / adaptation |
| --- | --- | --- |
| Date.UTC | An omitted month means January; explicit undefined remains NaN | 1050755 / `f1c729ad8762` |
| DataView constructor | ToIndex errors precede detachment; valid offsets check detachment before bounds; conversion observes the correct buffer-length snapshot | 1317382 / `5a394ec7d209`; retain later resizable-buffer checks in create() |
| Transparent colors | Numeric rgba serialization preserves RGB even at alpha zero | 1339394 / `d21d9c97740a`; preserve later color aliases |
| Internal table pseudo | Reject author use of the internal selector while preserving UA table/cell styles | 1341925 / `d038d48f6be1` |
| Custom checkbox/radio | appearance:none follows ordinary display layout, author dimensions and generated content | 605985 / `cad4365c7898`, `c9c62dffd917`; retain MorphOS fallback UA styles because no native theme exists |
| Worker close | close belongs to dedicated/shared worker globals and is absent from service workers | 1336043 / `eefc0b77e8cd` |
| Worker origin | Initialize the existing origin getter backing string from the actual principal | 1306170 part6 / `5f74cfa4af59` |
| Client.type | Real document clients expose the readonly window type | 1339844 / `7430d14ff90f` |
| Clients.matchAll order | Most recently focused first, then creation order for ties, for controlled and uncontrolled queries | 1266747 / `e1c10d908957`, `f0ef771861c2`, `eda3f225fb73` |
| Analyser silence | Float frequency bins return negative infinity for silence; byte bins still clamp to zero | 1336098 / pinned release source comparison |
| AudioParam curve | NaN and infinities in value curves throw builtin TypeError; rejected curves leave the timeline usable | 1308437 / `1f1eb4bab799` |
| MSE VP8 | Explicit VP8 bypasses the VP9 speed gate after codec validation | Pinned release comparison; reuse the fork's codec predicate for its existing VP8 aliases |
| HTTP defaults | HTTP and TLS pipelining default off | 1340655 / `55101a5c16f4`; intentional legacy opt-in implementation retained |

One additional test-only commit covers already implemented ES2017 function
source preservation and corrects a stale async-method expectation. Each behavior
has its own engine commit; complete IDs and file ownership are archived in the
checkpoint evidence.

### Existing implementations and limits

Clip-path shapes already default on. Exact original alignment patches are
present, as are input baseline, animationcancel, two grid minimum-sizing fixes,
RegExp Unicode/ignoreCase word boundaries, Function.toString, URL.toJSON,
URLSearchParams record input, Window.origin, monotonic event timestamps,
and the three exact Request/referrer changes. Existing generic WebM demux
error-versus-EOS propagation also matches 1334508. These findings do not imply
that every surrounding behavior has been tested; the case list defines coverage.

The original 54 Request change preserves navigate for an unmodified existing
navigation Request, while explicit/meaningful initialization converts it to
same-origin. Do not replace that historical rule with a later-spec assumption.

Intentional exceptions: retain legacy bidi aliases and the worker JS-version
preference, whose original standard-let gap is already fixed; retain the stream
object-URL API without deprecation-warning churn; exclude Cocoa key handling,
Windows/Linux surround defaults, inactive E10S menu-color plumbing and DevTools
UI changes from this MorphOS engine checkpoint. MOZ_EME and MOZ_WEBRTC are
undefined in the matched configuration, so encrypted VP9, EME interface changes
and TCP ICE defaults cannot supply a working native backend here.

MorphOS retains its default 13px/border/color checkbox/radio fallback styling
unless authors reset it; this is not full upstream desktop default-style parity.
MorphOS already forces WebM without hardware video decoding and defaults WebM
on. The VP8 policy patch therefore does not establish newly enabled playback or
a speedup, and this native configuration cannot exercise the hardware-dependent
false-gate branch. Physical audio and surround output remain untested.

The grid transferred-size test requires careful version attribution. Its current
registered reference was updated for Mozilla 61 bug1434478, which depends on
Mozilla 60 bug1427608 (`82bd129fd805`). This fork lacks that earlier prerequisite;
the later reference fails with a 24px track instead of 312px. The original
Firefox 54 reference expects 24px with the same 312px image. The active54 case
uses a separately named, byte-exact pinned54 pair and full 900×900 capture. The
current registered test/reference remain unchanged, and their R2 failure is
retained as a later dependency gap. A complete60 repair needs the companion
eligibility, sizing and stretch/clamping changes; a one-line workaround is not
included in this checkpoint.

### Qualification and repeatable performance

The complete R3 cohort passes: five fresh Mac-hosted MorphOS G4 QEMU boots,
180 case executions, **4,975 assertions and 45 exact pixel comparisons**. Each
boot runs all 36 correctness cases and one ordered browser pair. The pinned54
transferred-grid pair captures900×900; the other eight capture900×700. Every
byte is compared with zero tolerance, and visible descendant bounds are checked.
Both rejected attempts and every unrun frozen plan from R1/R2 remain in
the archive; none of their timings is pooled into R3.

The JS cohort runs first in boot 1, before any browser: five interleaved native
processes per arm, forced interpreter, exact work/checksums/tier/stack/hash gates,
and 86 strict receipts. Other boots explicitly leave JS unscheduled. All ten
browser samples have fresh profiles, fixed 900×700 content viewport and unchanged
Canvas/DOM workload. Native exits, two final filesystem flushes, input manifests,
base-disk metadata, all case identities and pixel extents, raw dumps, resources,
and actual QEMU arguments pass admission. Three negative checks reject substituted
case kinds/extents, manifests and prior JS reports/receipts.

| Workload / metric | Tagged53 median ms | Candidate54 median ms | Time change |
| --- | ---: | ---: | ---: |
| JS dispatch compile | 1602.872 | 1615.931 | +0.815% |
| JS dispatch execute | 854.023 | 857.317 | +0.386% |
| JS representative compile | 3186.521 | 3221.810 | +1.107% |
| JS representative execute | 6685.836 | 6700.049 | +0.213% |
| Browser copy | 610.000 | 610.000 | +0.000% |
| Browser over | 4966.000 | 4966.000 | +0.000% |
| Browser add | 11130.000 | 11094.000 | -0.323% |
| Browser scroll | 8542.000 | 8566.000 | +0.281% |

Lower time is better. Raw ranges are archived alongside the medians; these
targeted microbenchmarks do not establish whole-browser speed. Both arms
use the same G4 CPU/compiler/configuration/optimization flags. Legacy arm labels
ref/e5500 and normal/scalar do not select different CPUs or scalar code paths.
The measured JS ranges overlap; no broad JS speedup is claimed.

Host JavaScript validation:78 test runs across interpreter/Baseline/Ion,
75 pass and three unchanged stale detached-DataView accessor expectations in
clone-transferables fail. The new Date.UTC and constructor ordering/resize
regressions pass all three tiers; preserved53 controls are red. The affected
existing audio timeline gtest also cross-compiles against the actual MorphOS SDK;
its test runtime is not claimed. Real offline audio/error branding is covered by
the native browser cohort. Full source/config snapshots and stripped/native text
hash checks pass. All60 changed/new engine file hashes match final Git blobs.

Engine source: `8efa0d959b90b8405a418ef410367e2a635f04e6`. Application source/gitlink/TLS defaults: `a0b8e1621fd89f21c4f578c8d212ceb726db4fc8`.

| Commit group | Engine commit |
| --- | --- |
| date-utc | `a7a63f3fb811` |
| dataview-order | `64e5b72ca623` |
| function-source-tests | `183a9c5ed516` |
| transparent-color | `0cbc483aeae3` |
| ua-table-selector | `c9ce47dd6e55` |
| custom-controls | `0bd401a65d5b` |
| worker-origin | `64776a928c7f` |
| worker-close | `da58d6b240ba` |
| client-type | `76e67d45dc9f` |
| client-focus | `0db7fffbd202` |
| analyser-silence | `feff41820216` |
| audio-curve | `aa95a916aca4` |
| mse-vp8 | `ca320ecd9cd7` |
| http-defaults | `8efa0d959b90` |

The [Firefox 54 evidence archive](benchmarks/baselines/ff54-mac-20261113/README.md)
contains complete commit ownership, input/source/native identities, frozen plans,
raw receipts, strict reports, exact pinned fixtures, failed attempts, audit
provenance and the later60/61 grid finding. Native binaries and VM disks stay in
private validation storage. Physical hardware/audio output remain untested.

## First Firefox 53 batch

These are adaptations to the existing engine, not verbatim cherry-picks.

| Behavior | Upstream provenance | Files in `platform/` |
| --- | --- | --- |
| Reject SharedArrayBuffer transfer-list entries; allow ordinary cloning | [1302037](https://bugzilla.mozilla.org/show_bug.cgi?id=1302037), Mozilla revision `ba8f78a8b0e58fa75939aaf4bf2470b0c29b74dd` | `js/src/vm/StructuredClone.cpp`, `js/src/js.msg`, `js/src/tests/js1_8_5/extensions/sharedtypedarray.js` |
| Set intrinsic `%TypedArray%.length` to zero; retain concrete constructor lengths | [1317306](https://bugzilla.mozilla.org/show_bug.cgi?id=1317306), Mozilla revision `9aebfb76b604` | `js/src/vm/TypedArrayObject.cpp`, `js/src/tests/ecma_6/TypedArray/constructor-length.js` |
| Expose CompositionEvent constructor with inherited UIEvent options | [1002256](https://bugzilla.mozilla.org/show_bug.cgi?id=1002256), Mozilla revision `6626c876b087` | `dom/events/CompositionEvent.{cpp,h}`, `dom/webidl/CompositionEvent.webidl`, `dom/events/test/test_composition_event_constructor.html`, `dom/events/test/mochitest.ini` |

Host validation: a fresh x86-64 shell passes both JS regressions with JIT
enabled and disabled, with SharedArrayBuffer explicitly enabled. An exact
three-file overlay of pre-change engine `4214430611` fails both regressions in
both modes. Existing `clone-simple.js` and `clone-typed-array.js` pass in both
builds/modes. Existing `clone-transferables.js` fails identically in both on
its detached-DataView `byteLength` expectation; this failure is not counted as
a pass or fixed as part of this batch. Host tests do not establish PPC behavior.

MorphOS validation passed: the full G4 browser builds and its isolated private-overlay
run passes all four cache-fixture cases with the three regression groups embedded
in content scripts. Browser and QEMU return zero, native hashes match before/after,
and the backing disk metadata is unchanged. Targeted e5500 compilation passes
for bindings, event implementation and both JS changes with unchanged configuration.
A full e5500 link/package and physical hardware runs remain untested.

The runtime binary was built in the original checkout alongside concurrent
graphics/audio work, captured in the receipts. Only the ten files belonging to
these three fixes were moved to the isolated branch; this is not a clean release
qualification or a performance comparison. Local receipts:
`$MORPHOS_WORK/dev/notes/firefox53-upgrade-2026-11-12/`.
The initial source identities and the pre-existing graphics/audio diff are
recorded there. Those unrelated changes are excluded from these commits.
The native fixture adapter reuses the existing private-overlay controller,
runs the actual CompositionEvent and TypedArray regression bodies as content,
and also checks the DOM DataCloneError path for rejected SAB transfers. Its
host self-check confirms assertion failure prevents the success marker.

## Additional behavior commits for the Firefox 53 checkpoint

The following fourteen engine groups are committed on the isolated modernization
branch, ending at `457f936506e71862197c68cd4995fd9d7cb2111f` (clean engine
working tree). They are adaptations to this port, with original Mozilla provenance
and regression bodies retained where practical. **R3 passes all 22 declared native
correctness cases: 670 assertions and five exact pixel comparisons.** The final
five-fresh-boot cohort is admitted: 110 case executions, 3,350 assertions and
25 exact pixel comparisons, with ten browser samples (five per arm). The fresh
JS cohort is also admitted. Qualification covers these declared tests and
recorded Mac-hosted MorphOS G4 QEMU configuration. Plugin-instance data
and hardware audio output are outside that observed pass.

| Group | Change and upstream reference | Validation state | Engine commit |
| --- | --- | --- | --- |
| MouseEvent coordinates | `x`/`y` alias `clientX`/`clientY`; [424390](https://bugzilla.mozilla.org/show_bug.cgi?id=424390) | R3: 20 content assertions pass. | `491157c7cc0b` |
| Plugin/MIME enumeration | Named properties of Plugin, PluginArray and MimeTypeArray are unenumerable while indexed access remains; [1270366](https://bugzilla.mozilla.org/show_bug.cgi?id=1270366), [1270364](https://bugzilla.mozilla.org/show_bug.cgi?id=1270364) | Committed with a real-plugin regression; actual plugin/MIME instance data is not exercised by the native cohort. | `ef1be3bfd047` |
| File input value | Content receives `C:\fakepath\` plus the filename; privileged callers retain the real path; [1274596](https://bugzilla.mozilla.org/show_bug.cgi?id=1274596) | R3: 11 fakepath assertions pass; FileList assignment is checked separately below. | `f091abad4e8b` |
| Link URL access | Path/query access uses generic nsIURI for custom protocols, preserving ordinary URL behavior; [1310483](https://bugzilla.mozilla.org/show_bug.cgi?id=1310483) | R3: 51 custom/standard URL assertions pass. | `c0534369672f` |
| Persistent-storage permission | Add the permission name and connect it to the existing permission manager; [1270038](https://bugzilla.mozilla.org/show_bug.cgi?id=1270038) | R3: five actual-state query assertions pass. | `8657b1923346` |
| Worker network information | Expose NetworkInformation in workers under the existing preference; marshal HAL observer updates and shutdown across threads; [1323172](https://bugzilla.mozilla.org/show_bug.cgi?id=1323172) | R3: 28 preference-off and 76 preference-on/termination assertions pass. | `26212bcfa794` |
| Asynchronous waitUntil | Track each extendable-event promise through its extension window, including later tasks while promises remain pending; [1263304](https://bugzilla.mozilla.org/show_bug.cgi?id=1263304) | R3: 18 lifecycle assertions pass, including dispatch phase 2 allowance and phase 0 pending/expired boundaries. | `71baa357e5ac` |
| Gradient mask luminance | Pass the caller's mask-local drawing context into gradient/element rendering; [1346265](https://bugzilla.mozilla.org/show_bug.cgi?id=1346265) | R3: exact rendered-pixel pair passes with zero tolerance. | `1ce97d84f77e` |
| Greek disjunctive eta | Preserve standalone accented eta during Greek uppercase conversion, with word-state handling shared by both callers; [1322989](https://bugzilla.mozilla.org/show_bug.cgi?id=1322989) | R3: exact rendered-pixel pair passes with zero tolerance. | `0fdb7572f96b` |
| User default referrer policy | Preserve UNSET across loading paths, resolve the configured default at HTTP enforcement, and honor explicit site policies; [1304623](https://bugzilla.mozilla.org/show_bug.cgi?id=1304623) | R3: five actual HTTP preference cases (110 assertions) and 101 privileged channel assertions pass. | `457f936506e7` |
| Web Audio interface hierarchy | Add prerequisite BaseAudioContext [1324352](https://bugzilla.mozilla.org/show_bug.cgi?id=1324352) and AudioScheduledSourceNode [1324568](https://bugzilla.mozilla.org/show_bug.cgi?id=1324568). OfflineAudioContext inherits BaseAudioContext, so realtime-only suspend/close/media factories are no longer exposed offline. Existing C++ AudioContext type mapping and offline resume NotSupported behavior remain. | R3: 63 offline-audio assertions pass; all 512 samples/render checked with 1e-4 tolerance, maximum observed error 1.1323e-5. Hardware output is not checked. | `b4493c870835` |
| IteratorClose dependency repair | Fix an actual enclosing-catch failure found by focused runtime auditing; [1480390](https://bugzilla.mozilla.org/show_bug.cgi?id=1480390), **Firefox 66**. Shared try-note filtering runs before stack-depth filtering in interpreter/JIT/bailout consumers. | Host red/green and all three configured tiers pass; focused native IteratorClose assertions also pass in R3. | `739bd50bd78c` |
| FileList alias preservation | Local correctness repair found by native file-input testing: detach the old cached list without clearing files that alias the setter argument or remain held by content. The fakepath prefix itself already worked in R1. | R3: 19 self-assignment, replacement and cross-input assertions pass. | `042ec2708609` |
| URLSearchParams error class | Focused conformance repair to the already-present sequence constructor: malformed inner tuples reject with JavaScript TypeError instead of a legacy DOMException. Original [1330678](https://bugzilla.mozilla.org/show_bug.cgi?id=1330678) code/tests were checked; it also used the legacy error route, while the submitted WPT expected TypeError. | R3: window/worker malformed-tuple error-brand checks pass in the 138-assertion headline case. | `9d50b651f02d` |

The IteratorClose repair is deliberately recorded outside the chronological
Firefox 53 feature set. This UXP engine already contains later iterator rewrites;
the audit exposed a defect in that existing combination. Matching filenames or
finding IteratorClose code was insufficient evidence of correct behavior.

The new isolated host shell is SHA-256
`38de6c7f39f9931377a6847cbd58240d788fcdddecd2da50cb41be5606783fba`.
Its 20-test matrix across interpreter/Baseline/Ion records 57 passes and the
same three detached-DataView clone-test failures already observed historically;
there are no unexpected failures. Source hashes match before/after the build.
The focused headline JS fixture separately passes 82 assertions in each of those
three configurations. Tier options and probes establish tier availability,
not instruction tracing of every function. Receipts are under
`notes/firefox53-upgrade-2026-11-12/host-js-completion/`; the focused fixture receipt is
`notes/firefox53-upgrade-2026-11-12/headline-host-results.json`.
The later browser-native correctness and admitted benchmark results are recorded
below. The 82-assertion host fixture
receipt predates its added browser-only MessageChannel checks.

## Combined Mac run R1: rejected qualification

R1 returned all **21 expected case records: 17 passed and four failed**. QEMU
returned zero without timeout, but `controllerComplete` and `allCasesPass` are
false. No combined native completion or performance timings are admitted;
browser benchmark samples are zero. Passing individual cases below do not
turn the rejected run into a checkpoint qualification. The historical first
batch remains separate evidence.

All five rendered-pixel pairs pass exactly, with zero differing channels:
Greek uppercase, gradient mask luminance, grid flexible-track max sizing,
percentage-circle clipping, and SVG mask longhands. The grid/circle/SVG cases
use pinned original regressions/assets and capture-bounds guards; the SVG test
was recovered byte-for-byte from the original Mozilla patch because the port
had the implementation but lacked that test file. No backend-specific fuzzy
allowance was used to admit these five passes.

The offline-audio case passes **63 assertions**, checking all 512 samples of
each render with an absolute-error tolerance of `0.0001`. Three renders have
zero maximum error; the oscillator maximum is `0.000011323212037117614`
(about `1.1323e-5`), within tolerance. This verifies offline scheduling/interface
behavior; it does not prove realtime AHI/cubeb playback or a performance gain.

| Failed R1 case | Diagnosis and iteration-2 action |
| --- | --- |
| File fakepath | Single-file fakepath and filename assertions pass. Multiple/self-assigned FileList use clears the aliased input list: an actual production defect. Added the FileList preservation repair above. |
| Covered headlines | 126 of 128 assertions pass. Malformed URL tuples already reject but produce the wrong exception brand: actual production repair above. Shadow-root failure is fixture-only: call the exposed `attachShadow({mode:'open'})`, not removed `createShadowRoot`. |
| Service-worker lifetime | Fails at the no-extension microtask expectation. Corrected the fixture after reviewing when dispatch/microtask checkpoints run; retain real pending/rejected/task/expired assertions. No extra production fix is claimed from this expectation correction. |
| Referrer channel | Privileged `loadSubScript` rejects the HTTP test URI before the test body executes. Corrected test plumbing; this failure is not evidence of referrer-policy behavior. Five actual HTTP-header preference cases separately pass. |

## Combined Mac run R2: rejected qualification

R2 includes the FileList and URLSearchParams repairs, corrected shadow fixture,
supported local channel-test loading, and a real MessageChannel SAB-transfer
rejection assertion that closes both ports. It returned **22 cases: 21 passed
and one failed**. The headline case passes all 138 assertions, file assignment
passes 19, fakepath passes 11, and the privileged referrer channel case passes
101. All five pixel pairs and 63 offline-audio assertions remain green.

The service-worker case still fails: a settled extra microtask is rejected
while the dispatch is active. R3 repairs that production edge in the existing
waitUntil group by preserving dispatch-active extensions, finalizing dispatch on
all exits, and detaching failed callbacks. The enhanced fixture records
`eventPhase` and `isTrusted` so this is a behavior check, not an expectation change
that hides the failure. No benchmark timings or combined completion were admitted
from R2. R1/R2 remain retained failure evidence.

## Combined Mac run R3: correctness passed, browser cohort rejected

On Mac-hosted MorphOS G4 QEMU, R3 returns **all 22 expected correctness cases passing: 670 assertions plus
five exact rendered-pixel comparisons**. The five pairs are Greek uppercase,
gradient mask luminance, grid max-sizing, circle percentage clipping, and SVG
mask longhands. Each has zero differing channels; no fuzzy tolerance was used.
The offline-audio case passes 63 assertions, checking every one of the 512
samples per render with absolute-error tolerance `1e-4`. Maximum observed error
is `0.000011323212037117614` (oscillator); the other three renders have zero
maximum error. These audio comparisons are tolerance-based; the five CSS pixel
comparisons above are genuinely exact. No speaker, AHI hardware-output or
physical-machine audio check is claimed.

The 138-assertion headline case now passes the actual MessageChannel
`postMessage(shared, [shared])` rejection: it throws a DOMException named
`DataCloneError`, and both ports close. It also passes inferred JS names, buffer
semantics, ordinary error prototypes, IteratorClose, window/worker malformed URL
tuples, Selection, composed getRootNode through `attachShadow`, time origins and
fixed CSS/layout checks. Ordinary asynchronous SAB-clone fixture plumbing remains
deferred; existing engine clone regressions are separate evidence.

The **18 service-worker lifecycle assertions** distinguish real dispatch state:
trusted phase 2 calls remain allowed, phase 0 calls remain allowed while an
extension is pending, and phase 0 calls reject with `InvalidStateError` after the
extension window expires. Tests also cover rejected-plus-pending promises,
synthetic events, respondWith followed by waitUntil, later tasks/microtasks and
successful unregister. These recorded phase/result pairs explain the R2 failure
and R3 repair rather than silently relaxing the test.

Actual plugin/MIME instance enumeration is still untested: the relevant WebIDL
and real-plugin regression are committed, but the declared native cohort does
not provide a populated plugin fixture. Native WebRTC, physical e5500 hardware
and realtime audio qualification likewise remain separate limits below.

R3's correctness phase passes, but its original monolithic browser benchmark
cohort is rejected after browser launches 6–10 fail. The root cause is unproven;
partial browser samples are not admitted or pooled into the final fresh-boot
cohort below. The earlier R3 JS mixed result is retained as a separate run context.
R1, R2 and this rejected browser cohort remain failure evidence in the
[checkpoint archive](benchmarks/baselines/ff53-mac-20261112/README.md).

## Final admitted checkpoint evidence

Five fresh ordered browser pairs are admitted, with ten samples: five reference
and five candidate. Across those five boots, all **110 correctness case
executions, 3,350 assertions and 25 exact pixel comparisons pass**. Integration
independently aggregated the receipts and checked native exits, flush completion,
input/binary hashes, matched viewports and recorded boot configuration. No rejected
R3 browser samples were pooled. The separate fresh-boot JS cohort is also admitted.

The [reviewable checkpoint archive](benchmarks/baselines/ff53-mac-20261112/README.md)
contains the reproduction instructions, fixed suites/oracles, source/build and
boot identities, admission reports, raw samples and retained failure contexts.
These results qualify the declared scope on Mac-hosted MorphOS G4 QEMU; they do
not establish full Firefox 53 conformance, physical PowerPC performance, plugin
instance enumeration or realtime audio output.

### Fresh-boot JS interpreter comparison

The fixed `powerfox-update-interpreter-v2` suite uses matched CPU/OS/build flags,
forced-interpreter admission, semantic/oracle checks and five interleaved samples
per arm. Values below are elapsed-time medians and observed ranges in milliseconds.

| Workload | Reference median (range) | Candidate median (range) | Change in elapsed time |
| --- | ---: | ---: | ---: |
| Dispatch | 854.935 (834.879–855.432) | 851.655 (844.746–857.276) | -0.384% |
| Mixed representative | 6534.172 (6424.409–6550.890) | 6678.144 (6639.642–6845.707) | +2.203% |

The mixed workload is slower in this admitted cohort and its recorded ranges do
not overlap. Dispatch ranges overlap. The earlier R3 mixed result (+4.788%
elapsed time) is retained as a different run context and is not pooled with this
fresh-boot cohort. No cause is assigned to the difference between runs.

### Fresh browser Canvas/DOM comparison

Canvas metrics are active time including the final readback. DOM/scroll is wall
time including two frames per step; it is not a CPU-only score. Values below
are medians and observed ranges in milliseconds across all five admitted pairs.

| Workload | Reference median (range) | Candidate median (range) | Change in elapsed time |
| --- | ---: | ---: | ---: |
| Canvas copy | 638 (600–650) | 604 (600–744) | -5.329% |
| Canvas alpha source-over | 4922 (4876–4968) | 4928 (4852–5078) | +0.122% |
| Canvas additive | 11048 (10998–11242) | 11148 (10998–11202) | +0.905% |
| DOM/scroll | 8552 (8534–8560) | 8548 (8538–8580) | -0.047% |

Negative time change means lower elapsed time; positive means higher elapsed
time. Canvas copy's lower median has noisy, overlapping ranges, including a
slower candidate outlier. The other browser ranges also overlap. These
workload-specific observations do not establish a generic speedup or statistical
significance; the JS mixed regression is reported rather than averaged away.

## Firefox 52 → 53 audit ledger

This scoped inventory follows the [Firefox 53 developer release notes](https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/53)
and original fixes. It is not a complete inventory of Mozilla commits or security
advisories, proof of Mozilla ancestry, or a claim of full Firefox 53 conformance.
“Existing” means source/tests were inspected; native results require their own
receipts. No item below is treated as passed merely because a symbol exists.

The main website-facing differences examined are CSS masking/caret color/place
shorthands/flow-root/tab lengths; JS naming, iterators, templates and buffer
semantics; event constructors and DOM APIs; worker/event lifetimes; Web Audio
interfaces; and configurable default referrer behavior. Much of this was already
backported into UXP before this work.

| Area | Evidence and disposition | Mac coverage or explicit limit |
| --- | --- | --- |
| First three gaps | SAB transfer rejection, intrinsic TypedArray length and CompositionEvent constructor: implemented and committed above | Historical receipts retained; declared Mac regressions also pass in the final fresh-boot cohort |
| Fourteen additional groups | Implemented in the table above | Declared Mac correctness, fresh JS and all five browser pairs admitted; plugin-data limit remains |
| CSS headline additions | Existing masks, caret-color, place-* shorthands, flow-root and tab-size lengths in style/property/parser code | Focused R3 computed-style and fixed-layout assertions pass |
| Flex order with abspos siblings | Existing `layout/style/test/test_flexbox_order_abspos.html` regression for [1345873](https://bugzilla.mozilla.org/show_bug.cgi?id=1345873) | Source-only audit; this existing regression is not exercised by the declared Mac cohort |
| Grid table stretch | Existing css-grid regressions for [1316051](https://bugzilla.mozilla.org/show_bug.cgi?id=1316051) | Source-only audit; this existing regression is not exercised by the declared Mac cohort |
| Grid flexible-track viewport fix | [1346699](https://bugzilla.mozilla.org/show_bug.cgi?id=1346699) already covered: min/max applies even with zero flex fraction; origSizes reset only when allocated. Original test patch reverse-applies to registered grid-max-sizing-flex-007 pair. | R3 exact pixel pair passes, zero tolerance |
| Circle percentage overflow | [1324713](https://bugzilla.mozilla.org/show_bug.cgi?id=1324713) already covered: double NS_hypot/sqrt(2) calculation and registered clip-path-circle-021 pair | R3 exact pixel pair passes, zero tolerance |
| SVG mask longhands | [1319667](https://bugzilla.mozilla.org/show_bug.cgi?id=1319667) original patch compared: mask-frame presence, transparent-black mask result and mask-surface/compositing path already present | R3 exact SVG pixel pair passes, zero tolerance; legacy fallback is not evidence that this fix is missing |
| display:contents preference | [1295788](https://bugzilla.mozilla.org/show_bug.cgi?id=1295788) removal intentionally omitted: feature already defaults enabled | Retain port escape hatch; deleting it adds no default compatibility |
| Function names and tagged escapes | Existing ecma_6 Function/TemplateStrings regressions and implementation | Focused R3 assertions pass; full suites not claimed |
| IteratorClose | Core implementation already present, but focused testing found the later dependency defect above | Host red/green and focused R3 native assertions pass; full iterator conformance suites not claimed |
| Shared DataView, ArrayBuffer coercion, Error prototypes | Existing implementations and tests in TypedArrayObject/ArrayBufferObject/ErrorObject | Focused R3 assertions pass, including shared bytes, coercion errors, ordinary prototypes and SAB transfer rejection |
| Transition and auxclick events | Existing transition manager/event definitions and handlers | Source-only audit; transition/auxclick dispatch is not exercised by the declared Mac cohort |
| URLSearchParams, Selection, getRootNode | Existing WebIDL/implementations, URL and root regressions | R3 window/worker tuple errors, valid forms, selection and composed-root assertions pass |
| Performance time origin | Existing Performance implementation | R3 window/worker epoch assertions pass; correctness checks, not speed scores |
| Worker EventSource | Existing worker exposure and implementation | Source-only audit; EventSource stream behavior in workers is not exercised by the declared Mac cohort |
| Media play promise | Existing HTMLMediaElement promise implementation | Source-only audit; media playback/promise settlement is not exercised by the declared Mac cohort |
| Audio node constructors | Existing constructor implementations | R3 constructor/offline rendering case passes 63 assertions; hardware output untested |
| WebRTC dictionaries/promises | Existing RTCPeerConnection WebIDL signatures | Source-only signature audit; native WebRTC/backend behavior is not exercised by this cohort |
| NPN/ALPN | Current NSS NPN setters no-op/getters false; ALPN defaults enabled, PSM configures ALPN | Functional source path already covered; no TLS wire capture claimed. Historic NPN names do not establish wire support. |
| Large-Allocation header | Existing process-selection handling | Defer activation: requires multiprocess architecture absent from current port configuration |
| SVG geometry methods | Existing SVGGeometryElement interface and implementation | Source-only audit; SVG geometry methods are not exercised by the declared Mac cohort |
| WebGL ASTC/debug-renderer additions | Current MorphOS browser has no native WebGL support | Blocked by native GL/context/driver integration; adding extension exposure alone would misrepresent support |
| Android media subprocess changes | Platform-specific Android work | Excluded from MorphOS runtime scope |
| Firefox OS API removals | Some already absent; remaining APIs may support legacy port consumers | No speculative deletions; removal requires a separate compatibility reason |
| Legacy CSS prefixes, static ArrayBuffer.slice, details pref, legacycaller removals | Some retained by UXP | Intentionally retain compatibility until usage/breakage is assessed; age alone is not a removal reason |
| Firefox UI, add-on and DevTools changes | Application/tooling work beyond the selected website-engine checkpoint | Not declared fully audited; no implied completion of those release-note categories |

The native fixture runs actual content methods and uses a privileged runner only
for declared preference/channel operations. It does not fabricate SpecialPowers.
Visual comparisons use real rendered pixels; unsupported SJS/privileged test
helpers are not silently skipped into passes. Worker/referrer portable cases
replace harness plumbing while preserving real content APIs and server-observed
headers. The final fresh-boot cohort and JS comparison have completed admission,
including exits, flushes and source/binary/configuration identities. Coverage
limits in the ledger remain explicit rather than being counted as passes.

AudioWorklet is a later milestone. Existing AHI/cubeb output and old Worklet
infrastructure are reusable starting points. Trace implementation dependencies
from [1062849](https://bugzilla.mozilla.org/show_bug.cgi?id=1062849); the Firefox 76
[enablement patch](https://bugzilla.mozilla.org/show_bug.cgi?id=1616725) alone does
not implement the feature. Qualify the worklet/module machinery, audio-thread
execution, processor registration, messaging and parameters before enabling it.

## Branch and commits

Both repositories use `codex/firefox-modernization` in separate managed worktrees.
The original `morphos` checkouts retain their unrelated work. Historical first-batch
engine commits:

* `020151a0e8`: SharedArrayBuffer transfer rejection.
* `80d6da52ce`: intrinsic TypedArray constructor length.
* `28a7de333c`: CompositionEvent constructor.

The fourteen additional engine commit IDs are in the source-group table; their
full identities and file ownership are preserved in the
[checkpoint evidence](benchmarks/baselines/ff53-mac-20261112/README.md).
The application frontend changes and engine gitlink are committed as
`dfbaaa63124371995c648a88dc0b63a02f604b4c`; benchmark ELF-format preparation is
`dcd4bfe203c5a7de6afc89c564b6efe482f3e71e`. Engine source ends at
`457f936506e71862197c68cd4995fd9d7cb2111f`.

## Version checkpoint tags

| Annotated tag in both repositories | Engine target | Application target |
| --- | --- | --- |
| `powerfox-modernization-base` | Initial committed `42144306117d264eb590251ea620062835eaafcf` | Initial committed `bed529d88ebfdc7eefa3dd2284d7a7901ba14dc8` |
| `powerfox-ff53-checkpoint` | `457f936506e71862197c68cd4995fd9d7cb2111f` | Final application documentation/evidence commit |
| `powerfox-ff54-checkpoint` | `8efa0d959b90b8405a418ef410367e2a635f04e6` | Final application 54 ledger/evidence commit |

The base tags pin the initial committed revisions. The checkpoint tags identify
this qualified source and application ledger/evidence revision; their annotations
record both repository commits, the pinned Mozilla release and native validation
identities. Tags are local until separately published. The historical first-batch
receipts above separately identify their dirty build context. Selective checkpoint
tags do not imply complete Mozilla ancestry or full Firefox 53 equivalence.

The selected 53 → 54 interval is qualified above. The next interval is 54 → 55;
keep the same per-behavior commits, source dispositions, focused regressions,
matched benchmarks and annotated paired repository tags. The later60/61 grid
prerequisite is recorded explicitly for that milestone. Keep port branding and
actual Mozilla ancestry separate from selective checkpoint tags.

Repeatable performance comparisons are documented in
[benchmarks/UPDATES.md](benchmarks/UPDATES.md). They use matched CPU/configuration,
correctness admission, fixed work and five interleaved samples per arm. They do
not interpret conformance tests or cache-harness durations as speed scores.

### Independent laptop confirmation

The same tagged53/54 G4 binaries also pass an independent fw13 laptop cohort
on MorphOS3.21: five fresh boots,180 case executions,4975 assertions,45 exact
pixel comparisons and10 ordered browser samples. First-boot forced-interpreter
JS has86 strict receipts. Source, workload, manifests, actual host hashes and
affinity, process exits, final flushes and unchanged base metadata pass admission.
No laptop samples are pooled with Mac results. The laptop was released with no
QEMU process, owned lock or open base handle.

Browser median time changes53→54: copy-1.734%, over0.000%, add-0.035%,
scroll+0.117%. JS dispatch execute+0.585%, representative execute+3.082%;
runtime ranges overlap. Compile medians change+0.701% and+1.555%; the
representative compile ranges do not overlap in these five samples. These
microbenchmarks establish no broad speedup. The archive retains raw ranges.

The first offline admission correctly rejected a stale record written by the
preparation script after kit creation. The correct record was reconstructed
from immutable frozen FAT provenance and its manifest, with all semantic
fields verified unchanged. Original stale records, strict failures, transport
proofs and partial extraction are preserved. Pairs2–5 received the same proven
offline-only correction before execution. Runtime inputs and admission gates
were unchanged. All five final admissions and aggregation passed.

Evidence: `morphos/benchmarks/baselines/ff54-laptop-20261113/`. The existing
Firefox54 checkpoint tags remain immutable; this is additional validation.

## R70 consolidated checkpoint

R70 merges published R69 with the selected53/54 histories and preserves both
tips and later backports. Engine source is14f141cf3c7bb01e072da580fe9a482f9a9a3bbd;
application code/pin isacde3a51ec16806eb5e5d048cb039f749aedf4c8. Later application
commits are documentation/evidence only. Both G4/e5500 builds match that code.

G4 and physical X5000 each admit36cases/995assertions/9exactpixelpairs and86
strict interpreter receipts. Four G4 CSS controls admit164assertions, including
five original cached failures and82/82 fixed passes. Native JS execute medians
change+0.109% dispatch/+0.776% mixed, compile-0.419%/-0.058%, all ranges
overlapping. No broad speedup is claimed. Physical browser cohort5/10 is
incomplete after later startupRC1; no aggregate. Fresh isolated candidate06
passes the same workload and native exit0; exact long-batch cause remains open.

Both native binaries fully pass eight retained future-feature groups. Promise.any
passes14checks before the same missing test helper and stays partial. Cache-hit
counters were not observed. See morphos/releases.md for source differences,
paired immutable RNN tags, separate FFNN checkpoints and all limits. Evidence:
baselines/r70-candidate-20261113 and baselines/r70-x5000-20261113. X5000 was
cleaned/released after one approved reboot; normal installation/profiles untouched.

## Firefox 54 completion (v54)

The examined interval is unchanged: pinned Mozilla `FIREFOX_53_0_RELEASE` to
`FIREFOX_54_0_RELEASE`. This section covers branch `codex/firefox54-completion`,
engine range `14f141cf3c..1fd6d02518` (192 commits on top of the R70 baseline,
tag `powerfox-r70`), plus eight non-evidence application commits listed under
Branding. The tag v54 means that every MorphOS-relevant Firefox 54 item that was
examined is now recorded as done, skipped with a reason, or moved to the
Firefox 55 list. It does not claim Firefox 54 parity, a complete source or
security audit of the interval, or a speed gain; the engine remains UXP/Goanna.

### Main differences from the selective 54 checkpoint

Commit counts are engine commits. Follow-up fixes and test-only commits are folded
into the group they belong to. Upstream numbers are given only where the commit
message names them; "-" means the message names none.

#### JavaScript engine and CacheIR JIT (76 commits)

| Group | Result | Commits | Upstream bug |
| --- | --- | --- | --- |
| Atomics | Standard `toStringTag`; array indices converted with ToIndex | `a67d16bc83`, `514e7bc37d` (2) | 1333694, 1338442 |
| Typed arrays | `slice` rechecks a source detached by callbacks; `set` coercion order and buffer safety after callbacks | `44ad7b2ccf`, `2ced42f049` (2) | 1317384, 1314148, 1341692 |
| SharedArrayBuffer | `slice` rejects a species result that aliases the same shared memory | `d41430325a` (1) | 1333436 |
| Array semantics | Inherited setters respected in write fallbacks and splice; join/pop/shift use Get without a Has trap; unshift safe during iteration | `57fbdf9e32`, `2a12cc3c21` (2) | 1282104, 1335619, 1323825, 1323782 |
| RegExp | Ignore-case matching keeps Latin1 equivalents of non-Latin1 atoms | `1494410e51` (1) | 1338779 |
| Garbage collector | Gray-bit validity after collecting all CC-visible zones; weak-mapping recheck after pre-CC GC; nursery unique IDs in a vector; read barriers separated from pre-write barriers | `4510d986f4`, `1f4b185be4`, `cb0d441875`, `e1347c00dc` (4) | 1343986, 1342181, 1342653, 1338614 |
| CacheIR shared compiler | Shared `CacheIRCompiler` extracted from Baseline: guards, typed and constant operands, register allocation, spills and failure restoration, aligned stub fields, output allocation, explicit monitor/return ops, rooted ids and key guards, duplicate-stub rejection, engine identity metadata; PPC and no-JIT build companions | `738fae1ef4`, `ad4397db1e`, `3ab40e057d`, `4118e4b743`, `15da658df3`, `1e87846839`, `e3fe347d22`, `4779d78b06`, `75bb24a907`, `82fdf03af1`, `6b015c16b0`, `26ee255c7d`, `95df1fc0e9`, `68b17c4911`, `3f60ee0f74`, `1d49f15cf2`, `09b31e619a`, `8968563418`, `51d029fcfe`, `e17c098b6d`, `da26a5fa6d`, `e170b6e2e0`, `63fd58a916`, `39c84c3b7c`, `73d47869bd`, `37936e916c`, `ee9ae45694` (27) | 1322093 parts 1-14, 1319437, 1320118, 1320145, 1320670, 1319087, 1310125, 1322320 |
| Baseline property reads | String length, lazy arguments length/callee, scripted and native getters, WindowProxy guards, generic proxies, shadowed/unshadowed DOM proxies and expandos, environment and global names now attach CacheIR stubs; legacy stubs kept as fallback | `04625608b1`, `d80e070aa0`, `2f8fe175db`, `695f0ffc28`, `3716190a38`, `cad18a148d`, `292ba5038c`, `96b149ef71`, `c40980f6cd` (9) | 1320145 parts 1-2 (first two commits); others name none |
| Baseline element reads | Named and symbol keys, string and arguments indices, dense and unboxed elements, numeric typed arrays (not BigInt or resizable/growable buffers), guarded dense holes, double and string-object indices, dynamic-key proxy reads | `8f47b8910f`, `211af379f0`, `cff03e9347`, `79aec8a7c7`, `c15716f815`, `6dd5298a5c`, `e20ad2b837` (7) | 1320670 part 2, 1322091 parts 1-6, 1323037, 1323096 |
| Baseline property writes | Assignment result kept on the stack; native/expando slot stores with type updates; unboxed and typed-object fields; native and scripted setters; property additions including slot growth and named Array properties; Array length; initialisation distinguished from assignment; computed string/Symbol keys | `ea02dfe6ef`, `d37699c10d`, `39cda59f6a`, `2fad75db83`, `37b4d0cfff`, `ebbe83a75f`, `c0e8628779`, `9a40eb40e1`, `95f243db9e`, `8b1194cf81`, `a72a241122` (11) | 1326067 (unboxed and typed-object stores); others name none |
| Baseline element writes | Existing dense and unboxed elements; guarded additions and holes; typed arrays and primitive-array typed objects (BigInt and resizable/growable buffers keep the fallback) | `bb7ed2118a`, `5dc2388dfe`, `5882586390` (3) | 1337024 part 3 (typed writes) |
| Debugger | Live CacheIR stubs are cloned when on-stack Baseline code is recompiled for debugging (fixes a "Bad stub kind" crash) | `a5f4ba7e9f` (1) | - |
| Ion CacheIR (inactive) | IonIC frame name, fallback infrastructure, typed-object type barriers, allocator spills and alias fix-up, the Ion read compiler and boxed receiver inputs are in the tree; `EnableIonCacheIR` stays `false`, so the product uses the legacy Ion caches | `12aaa17378`, `dfcd6e2c1d`, `a7c28b8a31`, `273ffe7f35`, `fe6189fdfa`, `001e2058f5` (6) | 1322093 parts 15-17, 1357024 |

#### DOM and Fetch (35 commits)

| Group | Result | Commits | Upstream bug |
| --- | --- | --- | --- |
| XMLHttpRequest | URL, credentials, body and response strings are USVString; completed-request timestamp reset before reuse; local-file Blob responses complete through the File Promise | `0614655566`, `c92c597dd1`, `4758f6d32f` (3) | 1333337 |
| Window error handlers | Only a literal `true` return cancels a window error; includes one test-only correction | `dcf270fc24`, `d7e8f1aca1` (2) | 1333838 |
| Principals and origins | Opaque origins survive background principal transport; null-principal URI kept in serialisation and structured clones; full-spec origins limited to mail applications | `4b3c2176d2`, `ae445c352a`, `566058cdee`, `419daeb767` (4) | 1318727, 1341218, 1340677 |
| Cross-origin access | Denied cross-origin get/define/delete throws DOM SecurityError | `dc5f8baec6` (1) | 1335654 |
| Parsed documents | DOMParser-style documents are created with their final principal | `b09fdcc5bc` (1) | 1336213 |
| Directory upload | Directory drops and Unicode paths preserved on file inputs; two test-only follow-ups | `6603d60646`, `e86249b923`, `104d753cc3` (3) | 1331820, 1340120 |
| File API | Parent-process File Promise API and callers; lazy chrome File timestamps no longer touch real files; one fixture follow-up | `0f37c4437a`, `402f734863`, `1d4b8094c9` (3) | 1335536 |
| Fetch | Copied Request body cleared before an initialiser body; normalised header values stored by append/set; console reports routed through the load group's window | `a2ce217276`, `854f32009c`, `fe07419f7f` (3) | 1341678 P1 |
| Beacon | Blob beacons use CORS routing again; document referrer policy honoured | `0cf0abd4b0`, `1d18061ae8` (2) | - |
| Object/embed fallback | Fallback rules applied to nested objects and media | `da4cdbfcd7` (1) | 1332956 |
| HTML tables and options | Synthesised children drop an inherited XML prefix; table heads and captions created in DOM order | `42ec176396`, `c025293eef` (2) | 1335356 |
| Editor and text controls | Explicitly initial CSS values replaced when applying editor styles; redundant editor queries removed from selection getters; `valueAsDate` setter takes its value by reference | `883097f73f`, `1fb3d59d47`, `051bba28e1` (3) | 833889, 1342197 |
| Image documents | Zoom preserved across same-size multipart frames | `00dadb4008` (1) | 1338913 |
| Push | Base64URL and ArrayBuffer application server keys accepted | `6eb3223fe2` (1) | 1337348 |
| Offline cache | `OfflineResourceList` exposes its indexed length | `9250d9dbbf` (1) | 1333480 |
| Event lifetime | Composition ranges and scroll-area rectangles traversed by cycle collection; unlinked event-handler callback returns null | `450b42f486`, `ed799ef096` (2) | - |
| Globals and GC scheduling | Short-lived SimpleGlobalObject compartments share the system zone; document lifecycle GC scheduled per affected zone | `d3523701bf`, `92f7b09b0d` (2) | - |

#### Workers (3 commits)

| Group | Result | Commits | Upstream bug |
| --- | --- | --- | --- |
| Worker globals | Event constructors and FileList exposed in dedicated, shared and service workers | `81e154c474` (1) | 1333903 |
| ServiceWorkerContainer | `ready` getter uses conservative aliasing | `21dd435146` (1) | 1332713 |
| Worker XHR | Unused event-type JS string allocation removed | `b75a2eed13` (1) | - |

#### Media (17 commits)

| Group | Result | Commits | Upstream bug |
| --- | --- | --- | --- |
| Decoder promise contract | Decode/Flush/Shutdown use the Firefox 54 promise API across reader, decoders, proxies and IPC, with ordered shutdown; one follow-up fixes a start-time policy read that asserted on first video | `39269d04ff`, `6d2da4da0e` (2) | 1319987, 1336947, 1339748, 1340969, 1340943, 1340942, 1341200, 1342913, 1345599, 1357040, 1351053 |
| Text tracks | `VTTCue.getCueAsHTML` returns parsed fragments directly; readiness waits for pending text tracks | `5c25487a6a`, `26803adec4` (2) | 1307710, 1334112 |
| Media Source and MP4 | Pending MSE initialisation notified on source activation; MP4 initialisation waits for the movie box | `d91d27446d`, `73fcfbad40` (2) | - |
| WebM | Valid frame size kept after malformed keyframes; partitioned crypto metadata with checked offsets; two log-format fixes | `24d9647aa1`, `1d8f8315ec`, `dacf2ba447`, `c4764f8eff` (4) | - |
| Ogg, Opus, Theora | Wide Opus chunk durations bounded before PCM copy; Ogg packets released when stream reset fails; rejected Theora targets deactivated; unsigned stream IDs in diagnostics | `7ff258793b`, `913238858f`, `46b53ce498`, `dda1235587` (4) | 1349421 |
| Diagnostics and media documents | Encoder MIME and metadata-failure diagnostics typed correctly; standalone media controls use the default JavaScript language | `d18fb1873e`, `053788c34d`, `7fb670868a` (3) | 1060419 |

#### CSS and layout (16 commits)

| Group | Result | Commits | Upstream bug |
| --- | --- | --- | --- |
| CSS values | Hue angle conversion stays finite; comments accepted in SVG presentation attributes; step easing extrapolates without integer overflow | `c6372c28de`, `fd7b9bf52d`, `34985f3bb7` (3) | 1339252, 1332206 |
| shape-outside | Ellipse and inset float geometry with box/circle prerequisites; the experimental preference stays off; one build-order fix-up | `804b76d968`, `c615f26500` (2) | 1326407, 1326406, 1311244 |
| Grid and scrolling | Grid descendants reflow when measuring block-size changes; reused overflow areas cleared when scrollbar reflow retries | `f8489a0730`, `9d8922ccea` (2) | 1351359, 1350925 part 1 |
| Tables | Row indices updated lazily after deletions | `ef207f2210` (1) | 1285874, 1344628 |
| Form controls | Plain CSS checkbox and radio intrinsic/auto sizing; MorphOS mark painters kept for normal appearance | `181eacd5ee` (1) | 605985, 1344395 |
| Text and outlines | SVG text frame bounds included in outlines; visibility checks advance through every continuation | `2c149a3c0c`, `78eee074e6` (2) | 1334075 part 2 |
| Paint notifications | Hidden-document synthetic invalidation observers removed; two test-only follow-ups | `306529c959`, `daae419e82`, `8a1cfd446b` (3) | 1302071 part 1 |
| XUL frames | Menu frames act as their own reflow callback; anchored panels follow their anchor | `98003204a0`, `795a9fa42f` (2) | 1340451, 1109868, 1340413, 1358713 |

#### Graphics, SVG rendering and canvas (17 commits)

| Group | Result | Commits | Upstream bug |
| --- | --- | --- | --- |
| Pixel swizzles | Firefox 54 swizzle API imported and wired into Canvas, ImageBitmap, thebes and Moz2D with the big-endian native ARGB layout kept; one follow-up fixes ImageBitmap channel order found in a browser smoke test | `8a21323b8d`, `be765c116f`, `15c8f987da` (3) | 738343 parts 1-7, 1339058 |
| SVG filters and images | Filter resolution from the real paint transform, result propagation, bounded input surfaces; surface limits respected in size conversion; image decode and replacement policy | `f0fdbdc84a`, `cc541414b0`, `2c64fe82b0` (3) | 1224207, 1334554, 1336480, 1348430, 1349741, 1341881, 1366875 |
| Text and textures | Skia glyph stroke fast path; shared RGB texture kept alive for exported snapshots | `dfa4699fdd`, `4eca390c99` (2) | 1335139, 1366446 |
| Canvas 2D | Zero-size `toBlob` calls back asynchronously with null; allocation zones queued for GC; bidi engine reused; shell lifetime checked before text style resolution | `da71ec09da`, `7c477db1b8`, `9e7e573fb4`, `2ce80c6087` (4) | - |
| Canvas access policy | Tainted Canvas/WebGL readback requires a system caller; `drawWindow` allowed for add-ons with the all_urls permission; one test-only fixture fix | `a7861d46bd`, `ee7e4b8f12`, `bc0a66f6d8` (3) | - |
| WebGL diagnostics | Warning format fixes only; no working WebGL backend is claimed | `163074eeb9`, `f8ae0e83e6` (2) | - |

#### Networking (7 commits)

| Group | Result | Commits | Upstream bug |
| --- | --- | --- | --- |
| HTTP/2 | Early-data buffering flush guard and stream tracking; Huffman tables moved to read-only storage | `fe4b7ded01`, `e82064aebb` (2) | 1322373, 1354233, 1337230 |
| Load information | Channels without load information fail safely instead of crashing or bypassing policy | `1e425fbfc7` (1) | 1336802 P2 |
| Origin attributes | Cache entry contexts exposed and every storage visited; predictor cache and connections partitioned; speculative search connections carry origin attributes | `c6f25033c7`, `05d0606518`, `3c4d760ec5` (3) | 1312954 P1-P7, P9-P12 |
| HTTP authentication | NTLM and Negotiate share bounded trusted-origin pattern matching; unbracketed colon-leading IPv6 patterns are rejected | `c358a7a055` (1) | 1328791, 1340486, 1351301 |

#### Accessibility and input (5 commits)

| Group | Result | Commits | Upstream bug |
| --- | --- | --- | --- |
| Accessibility | Plain CSS checkboxes and radios keep their accessible role; shipped accessibility preference unchanged | `2e125310ac` (1) | 1349835 |
| Popups and scrollbars | Popup rollup outputs cleared before early returns; scrollbar drags stay on the main thread without APZ | `fced8d6f48`, `18520473de` (2) | 1349187, 1324581 |
| Clipboard and drag | Plain-text paste events limited to Unicode clipboard data; ignored errors suppressed when deriving drag link titles | `6e0517f544`, `fa64dd3d46` (2) | 1327798 |

#### Platform internals: XPCOM and locale (10 commits)

| Group | Result | Commits | Upstream bug |
| --- | --- | --- | --- |
| Timers and streams | Timer initialisation races closed; writes through closed buffered output streams rejected; ArrayBuffer input streams report allocation failure | `1e320bc97b`, `a465c59411`, `aaf5008d04` (3) | 1361098, 1361100, 1120046, 1349419 |
| MozPromise and InvokeAsync | Queued arguments retained and lambdas supported; completion promises created before dispatch; batch ownership preserved through holders (prerequisites of the media promise work) | `26d84b8633`, `39ec4d7519`, `2f7d398654` (3) | 1313497, 1332779, 1323155, 1321744, 1322964, 1328130, 1332785 |
| Tokenizer | EOF and recorded ranges preserved | `66b0f522ad` (1) | 1340260, 1340581 |
| Locale | App-selected locale service; collation uses app-selected and explicit UTF-8 locales; locales exposed to privileged windows | `1b52052454`, `2a7329ad03`, `51dd877045` (3) | 1335983, 1340396 |

#### Tests and harness (4 commits)

| Group | Result | Commits | Upstream bug |
| --- | --- | --- | --- |
| Media baseline kit | Manual nine-codec and lifecycle baseline; opt-in AV1 and paused-frame pixel checks | `a1b8f28f46`, `13b13e4e3e` (2) | - |
| Clipping and control fixtures | Synchronous clipping pixel pair; corrected control and clipping fixture assumptions (test CSS only) | `ef01ee5c5e`, `5bffa905c7` (2) | - |

Seven test-only commits are counted inside their behaviour groups above
(`d7e8f1aca1`, `e86249b923`, `104d753cc3`, `1d4b8094c9`, `daae419e82`, `8a1cfd446b`,
`bc0a66f6d8`), as are three fix-ups of earlier commits on this branch
(`c615f26500`, `6d2da4da0e`, `15c8f987da`).

#### Branding (0 engine commits)

No engine commit changes branding. The application repository carries it,
together with the application-side companions of engine groups above:

| Group | Result | App commits | Upstream bug |
| --- | --- | --- | --- |
| Branding | Visible brand is BlueFox (after an intermediate Foxglove name); approved artwork installed | `796ddd1`, `3c74e7c`, `5e677ab` | - |
| Panels | Notification doorhangers do not depend on anchor tracking (pairs with `795a9fa42f`) | `ba26b00` | - |
| Reader Mode | URLs sanitised before address-bar display and copying | `d69342f` | - |
| Search | Preconnects keep origin attributes; engines sorted with the app-selected collation locale | `6549fb6`, `62dd229` | 1312954 P8-P9 |
| Build | Shell-valid platform configure wrappers | `4ac4a65` | - |

The other 23 application commits since `powerfox-r70` record test evidence only.

#### Commit count per area

| Area | Engine commits |
| --- | ---: |
| JavaScript engine and CacheIR JIT | 76 |
| DOM and Fetch | 35 |
| Workers | 3 |
| Media | 17 |
| CSS and layout | 16 |
| Graphics, SVG rendering and canvas | 17 |
| Networking | 7 |
| Accessibility and input | 5 |
| Platform internals: XPCOM and locale | 10 |
| Tests and harness | 4 |
| Branding | 0 |
| Late additions (user-agent token `9ff008c4ea`, typed-store scratch register `1fd6d02518`) | 2 |
| **Total** | **192** |

Unclassified commits: none. Thirty-three commits have a subject line only, so
their grouping rests on the subject and the files they touch; no upstream
reference beyond the one in the subject is recorded for them.

### Deferred to Firefox 55 or later

| Item | Reason |
| --- | --- |
| Ion CacheIR gate | `EnableIonCacheIR` stays `false`; the read compiler has only been run in controlled fixtures, never as product code |
| Ion CacheIR writes and spill companions | Not ported; Ion keeps its legacy write caches |
| CacheIR proxy and DOM proxy writes | Not ported; these writes use the legacy stubs and fallback |
| CacheIR `in` and hole checks | Not ported |
| Final allocator, gate and legacy-stub cleanup | Legacy Baseline and Ion stubs are kept as fallback until Ion CacheIR is active |
| Typed-array fast paths for BigInt and resizable/growable buffers | Deliberately not attached in element reads and writes; fallback paths remain |
| Unboxed-array conversion | Existing disabled policy retained (`cff03e9347`) |
| Bug 1360852 (guard allocation before failure snapshots) | Named in `273ffe7f35` as the current state; not ported |
| Superseded RegExp expectations | Nine historical ECMA assertions conflict with retained later behaviour; left to be dispositioned (`1494410e51`) |
| FetchDriver interval map | Source map awaited review when the audit stopped; no change committed |
| Whole-interval source audit | Closed unfinished; open entries are unreviewed coverage, not confirmed gaps, and no parity claim follows |
| Decoder backend API ports | GMP, Darwin and WMF decoder sources are not built here and keep the old API (`39269d04ff`) |
| Shared VideoData metadata (1344649) | Marked as a separate follow-up in `39269d04ff` |
| Later parts of 1302071 | Transaction-bucket and timer architecture not imported; only part 1 applied (`306529c959`) |
| shape-outside by default | Geometry is in the tree, experimental preference stays disabled (`804b76d968`) |
| Grid transferred-size reference | Needs the Mozilla 60 prerequisite 1427608; carried over from the selective checkpoint |
| Baseline typed-array store speed | The CacheIR path is 3.7% slower than the legacy stub under `--no-ion` on the X5000; equal with Ion. Left as is |
| Warm-Ion benchmark workload | `warm-ion.js` reports its tier gate unavailable on both R70 and v54 shells; no warm-JIT number exists |

### Skipped as not relevant to MorphOS

Only exclusions stated in commit messages or in the selective checkpoint are listed.

| Item | Stated reason |
| --- | --- |
| Cocoa key handling, Windows/Linux surround defaults, inactive E10S menu-colour plumbing, DevTools UI | Excluded in the selective checkpoint; not part of this engine port |
| Encrypted VP9, EME interface changes, TCP ICE defaults | `MOZ_EME` and `MOZ_WEBRTC` are undefined in the MorphOS configuration |
| Native-theme checkbox/radio painter removal | MorphOS has no native theme; generic mark painters kept (`181eacd5ee`) |
| APZ scrollbar drag transfer | MorphOS has no APZ backend; events stay on the main thread (`18520473de`) |
| Scanner-to-parser flag refactor of 1339252 and follow-up 1339615 | Not needed for the behaviour fix (`fd7b9bf52d`) |
| Debug, log and brace churn of 1120046 | Not needed (`a465c59411`) |
| Predictor, HSTS and safe-browsing paths of 1336802 | Superseded or inapplicable in this tree (`1e425fbfc7`) |
| Part 4 of 1342197 | Method relocation only (`1fb3d59d47`) |
| Typed/final API changes in 1334075 part 2 | Unrelated to the behaviour fix (`78eee074e6`) |
| Decoder callback fuzzing | Removed, as upstream 1319987 P2 does (`39269d04ff`) |

### Final verification (2026-11-14)

Both lanes build from scratch at the final tip (engine `1fd6d02518`, e5500 and G4).
The checks below ran on the X5000 (e5500) with the build of that tree; the G4 lane
was built but not run.

| Check | Result |
| --- | --- |
| Browser start, `about:`, quit | Pass; title, about image and user agent read BlueFox (`… Firefox/128.0 Basilisk/<date> BlueFox/<date>`); temp drawer empty after every run |
| lwn.net, Wikipedia, preferences, scrolling | Pass |
| Typed arrays in page script (seven element types, out-of-bounds, canvas ImageData), default JIT and Baseline only | Pass |
| `fetch()` failures from a page and from a Blob-URL worker; `data:` fetch in the worker | Pass; page stays alive |
| ImageBitmap channel order from canvas, ImageData and PNG Blob (`15c8f987da`) | Pass, exact RGB |
| YouTube watch page (first-video path of `39269d04ff` / `6d2da4da0e`) | Pass, frames from about 25 s |
| reddit r/amiga, four alternating runs against the previous test build | No difference in build-up time, memory or CPU split |
| Typed-element jit-tests and a sanity loop, five JIT modes | Pass (15 of 15) |

JavaScript shell timing against R70, five interleaved processes per shell:

| Mode / workload | R70 median ms | v54 median ms | Difference |
| --- | ---: | ---: | ---: |
| Interpreter, dispatch | 537.5 | 546.7 | +1.7% |
| Interpreter, representative | 3668.7 | 3688.6 | +0.5% |
| Baseline only, typed-array stores | 1728 | 1792 | +3.7% |
| Full JIT, typed-array stores | 214 | 214 | 0.0% |

No speed gain is claimed. The interpreter rows were measured before the last two
commits, which do not touch the interpreter.

### Additions after the first v54 tag (2026-11-14)

The first tag (engine `1fd6d02518`) was followed the same day by a complete
bug-by-bug audit of the 53 → 54 interval (1,667 in-scope bugs; report in
`dev/notes/bluefox54-audit-2026-11-14/AUDIT.md`), which found 45 gaps. The 43
engine commits `1fd6d02518..dfda2504a8` and one application commit close the small
ones; the tag was moved to that point.

| Group | Commits | Content |
| --- | ---: | --- |
| Hardening from the audit | 17 | timer cycle while firing (1339588), image frame lock (1074192), property bag thread (1353660), array insertion bounds (1348123), `QuoteString` overread (1334590), Skia gradient overflow (1339637), cached insecure image under upgrade-insecure-requests (1314356), `window.find` dialog (1348409), parser timer lock (1121669), string range assertions (1340577), and eight smaller ones |
| Website-facing from the audit | 15 | background-audio timer exemption (1336484), IntersectionObserver every tick (1319134), line breaking (809020, 1342686), SVG focus (1302340, 1302341), `createEvent("ErrorEvent")` (1333901), module HTML comments (1340145), MessagePort source (1333898), feTurbulence (1343436), `decodeAudioData` on a detached buffer (1308434), MP3 seek (1337556), and others |
| Firefox 55 security fixes taken early | 5 | 1371982, 1370817, 1361749, 1375435, 1371484 |
| Defaults | 2 | `font-display` and `shape-outside` on; TLS 1.2 minimum |
| Skia scalar blits (no upstream) | 4 | solid-colour row blend, A8 mask blend, 13 bit-identical xfermodes on uncovered spans; canvas output unchanged |
| Branding (application) | 1 | add-on discovery pane hidden |

Verification of the build one application commit before the moved tag, on the
X5000 (e5500) and in QEMU on the Mac (G4): canvas hash page identical to the first
tag on 87 of 87 stable canvases in both paint lanes on both machines; start-up and
shutdown repeated without error; JavaScript shell tests including the new ones;
line-breaking reference pairs; a feature page for the new behaviours; IndexedDB
keys; right-to-left pages; TLS 1.0/1.1 reported disabled. html5test.co: 477 of 588
(first tag: 474).

Canvas and scroll benchmark on the X5000, first tag against that build, three
interleaved fresh launches each in the software paint lane: `lighter` 50,504 →
36,064 ms active (−28.6%), `copy` and `source-over` unchanged (+0.3%, 0.0%), DOM
scroll 8,520 → 8,662 ms (+1.7%). The GPU lane agrees on `lighter` (about −21%)
but its runs spread by 15–40% in that session, so its other figures are not
usable. The gain is from the scalar Skia blits; the small scroll cost is not
attributed.

Deferred to the Firefox 55 list from the audit: Hunspell 1.6.1 (1350908), multipart
parser (1321612, 1341932), sandboxed-frame principals (1335526, 1337179), delayed
key events around modal states (1316330, 1358926), vertical-text printing
(1166147), seek promise (1344357), session-history entries (1326251), four
performance-only changes and 13 undetermined bugs.

Present before and after, not fixed: from the third start of a profile the browser
chrome can come up partly unstyled with `this.popup.enableOneOffSearches is not a
function`; binary IndexedDB keys can be stored but `get()` throws; no CJK font;
window titles garble non-Latin page titles; one shadow-blur canvas is not
deterministic.

### Known limits of v54

- Ion CacheIR is in the tree and switched off (`EnableIonCacheIR` is `false`).
- Unbracketed `::1` in the NTLM/Negotiate trusted-URI preferences is rejected
  (`c358a7a055`); Firefox 54 accepted it.
- `shape-outside` is present with its preference off.
- Nine historical RegExp assertions fail against retained later behaviour.
- Two commits (`fe07419f7f`, `5882586390`) were rebuilt from the previous agent's
  transcript after its worktree was removed, then reviewed and tested as above.

### Not verified

- Physical audio and surround output; native playback of the Ogg, Opus, Theora,
  WebM, MSE and MP4 changes beyond the YouTube run above.
- The Beacon, MP4 initialisation and Headers changes have no specific native case.
- The previous 306-case JavaScript run and 320-assertion browser cohort were on
  engine `a72a241122` and were not repeated on the final tree; their harness was
  lost with the previous worktree.
- Any run of the G4 build (Mac or QEMU) at the final tip.
- Host gtests (console reports, timers, MozPromise, InvokeAsync) and the C++ CacheIR
  unit cases.
- The Ion CacheIR read compiler as product code.
- Negotiated TLS 0-RTT at runtime (`fe4b7ded01`); native accessibility with the
  preference enabled (`2e125310ac`); native scrollbar and link dragging
  (`18520473de`, `fa64dd3d46`); cycle-collector runs for `450b42f486` and
  `7c477db1b8`.
- Thirty-three commits carry no validation statement in their message.

## Firefox 55 (v55)

The examined interval is pinned Mozilla `FIREFOX_54_0_RELEASE` to
`FIREFOX_55_0_RELEASE`. This section covers engine branch `bluefox55`, range
`dfda2504a8..9770624704` (221 commits on top of the moved v54 tag), and the six
application commits `a5c63d6..97edf76` on branch `morphos`. The tag v55 means that
every row of the 54 → 55 source audit
(`dev/notes/bluefox55-audit-2026-11-14/AUDIT.md`) is recorded below as ported,
skipped with a reason, or moved to the Firefox 56 list or a named later milestone.
It does not claim Firefox 55 parity, a security audit of the
interval, or a speed gain; the engine remains UXP/Goanna. The owner decisions quoted
are in `DECISIONS.md` next to the audit.

### Summary

- Audit: 18,011 upstream commits, 3,107 in-scope bugs, 283 gap bugs in 270 rows
  (221 "do now", 40 larger, 6 skip, 3 owner decision). 46 rows are security-relevant.
- Engine: 221 commits, 2026-11-14 17:54 to 2026-11-15 09:01 (+0100). 191 carry the
  bug number of an audit row (two of them, `4411ef3c27` and `d2fd35605f`, are review
  follow-ups to earlier ports); 30 come from an owner decision, from review or from
  testing.
- Application: 6 commits, 2026-11-15 03:01 to 09:01, all in `basilisk/app`
  (distribution add-ons and `basilisk.js`).
- Ledger result by audit row: 220 ported (210 "do now" and 10 that the audit listed
  as larger), 6 skipped, 33 moved, 11 not ported and moved with a reason.
- Reviews: 73 of the first 220 engine commits appear by hash in a `REVIEW-*.md` or
  in `VP9-REVIEW.md`; the other 147 are upstream ports covered by builds and test
  runs only (`REVIEW-close.md`).

Test builds, both lanes (e5500 and G4) unless noted:

| Build | Engine tip | App tip | Content beyond the previous build |
| --- | --- | --- | --- |
| t1 | not recorded (no README; e5500 only, BuildID 20261114182018) | not recorded | not recorded |
| t2 | `1e4530824d` | not recorded | audit batches 1-4, review fixes, VP9 gate, skip-loop-filter pref; not run on any machine |
| t3 | `2013ddf7b6` | not recorded | regexp capture cache, scroll-frame re-read, idle-callback handle |
| t4 | `7be7c5a538` | not recorded | cached-XUL start-up layout; not run on any machine |
| t5 | `5459e082a2` | not recorded | VP9 over MSE off, windowless prompts, `KeyboardEvent.code`, click as PointerEvent, path diagnostic |
| t6 | `d1f8cdc2fd` | not recorded | prompt gate, synthetic-click values, popup rollup, movementX/Y, Unix probes removed, keypad keyCodes |
| t7 | `61d2809f01` | not recorded | popup to front, unconditional rollup on deactivation, left-Alt change |
| t8 | `c82f3bcf68` | not recorded | Windows-style key bindings for text fields |
| t9 | `0a36ec1e6d` | `a4c09f5` | bundled add-ons re-checked on a new build ID; uBlock 1.16.6.1.1 with its toolbar button |
| t10 | `c788123a39` | `92b7ccc` | left-Alt change reverted; per-add-on update switch; URL-bar click prefs |
| t11 | `c788123a39` | `ece15e7` | Amiga key as menu access key |

Engine `9770624704` and application `97edf76` were committed after t11 and are in no
numbered build.

### Audit ledger

One table per audit area, one line per engine commit, in commit order. "(S)" marks a
bug that is also in the audit's security table; "(L)" marks a row the audit listed as
"55 list, larger" and that was ported anyway. Three rows are filed with the commit
that carries them rather than under their audit area: 1361443 and 1349024 (audit:
xpcom/other) under DOM, 1347174 (audit: xpcom/other) under Media. The row counts in
each heading follow the audit's areas. Adaptations and parts not taken are stated in
the commit messages.

#### JavaScript and XPConnect

34 audit rows: 29 do now, 5 larger. Ported: 28 rows in 27 commits.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1348779 (S) | js: irregexp reports an error when a nested pattern over-recurses in ToNode | `2e8fd9cf77` |
| 1350864 (S) | js: freezing an array shrinks its capacity before the length becomes non-writable | `c99e5431f7` |
| 1370922 (S) | ion: inlining Math.min/max with many arguments handles allocation failure | `01d9feb28b` |
| 1369803 (S) | js: FinishIncrementalEncoding fails cleanly when no encoder was started | `a7f1f3d7a3` |
| 1355046 (S) | js: the bytecode emitter no longer rewinds its line/column state for useless expression statements | `b7b91efb73` |
| 1344443, 1347706 | xpconnect: [[SetPrototypeOf]] on a cross-origin Window or Location follows the HTML standard | `89c34424e1` |
| 1353774 | js: deleting a symbol-keyed property of a module namespace object follows the specification | `00f1743b69` |
| 1353775 | js: %TypedArray%.prototype.fill converts its value once, before the range is computed | `c23129153b` |
| 1354212 | js: an async generator made by the AsyncGeneratorFunction constructor has the "*" in its source text | `37c1a9ccde` |
| 1354529 | js: functions made by GeneratorFunction, AsyncFunction and AsyncGeneratorFunction are not constructors | `e5a085a672` |
| 1369680 | js: lazy properties of functions and arguments objects are resolved with an own-property lookup | `c3691ee224` |
| 1343158 | js: an error thrown in an async function after an await keeps the async callers in its stack | `f1c2d95e44` |
| 1368978 | js: Array.prototype.splice skips the uninitialised tail when it deletes a range on the slow path | `316f40cf49` |
| 1333621 | js: Intl.PluralRules called without new throws a TypeError | `21df7c9295` |
| 1346079 | js: the bound function of Intl.DateTimeFormat.prototype.format and formatToParts have length 1 | `107ab51c6b` |
| 1343363 | js: String.prototype.replace with an element-lookup replacer is immune to RegExp.prototype.compile in the replacer | `6b7b098370` |
| 1353692 | js: async functions cannot use the expression-closure syntax | `61d4090923` |
| 1354974 | js: Array.prototype.slice on a sparse array keeps elements at indices above 2^31-1 | `cfa4e556a5` |
| 1355400 | js: for await requires the for-of form for every kind of loop head | `34568aa0b8` |
| 1355558 | js: RegExp.prototype flag and source getters throw for another global's RegExp.prototype | `8ae7e2adef` |
| 1355573 | js: atomizing validates the string length before it takes the exclusive-access lock | `0abe5d15a2` |
| 1364363 | js: Array.prototype.indexOf/lastIndexOf do not find elements of an array that fromIndex truncated | `01e9e112c6` |
| 1369337 | js: redefining arguments.length or arguments[@@iterator] with a partial descriptor starts from the real property | `3754921d39` |
| 1346547, 1352510 | ion: Array.prototype.push returns the right length when it crosses 2^31, also from an already invalidated script | `9c050c6af3` |
| 1365769 | ion: converting a value that may be a Symbol to a string bails out instead of throwing from Ion code | `677e50f998` |
| 1365518 | ion: polymorphic inlining guards on the group the type set recorded, not on the callee's current group | `bea8ed4da7` |
| 1348779 (S) | js: irregexp stops at once when a pattern was nested too deeply, before the anchor checks walk the tree | `4411ef3c27` |

#### DOM

70 audit rows: 54 do now, 11 larger, 4 skip, 1 owner decision. Ported: 51 rows in 51 commits.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1374943 (S) | fetch: a request that failed without a failure status is not treated as a success | `859c25e7a8` |
| 1377826 (S) | dom: anonymous text nodes do not set the direction of dir=auto ancestors | `ac7c2b4209` |
| 1384658 (S) | websocket: the mixed-content ancestor walk stops when the opener is the same window | `b10b404c03` |
| 1361892 (S) | xslt: XPCOM extension argument cleanup skips null interface pointers | `349cf2de20` |
| 1356277 (S) | dom: storage honours first-party-only and limit-third-party cookie permissions | `9912252262` |
| 1320124 (S) | dom: a system-principal document framed by content is loaded with a null principal | `98171998c2` |
| 1361823 (S) | workers: a worker whose load group is gone or mismatched fails to load instead of crashing | `384a20da57` |
| 1369246 (S) | dom: GetSubdocumentWithOuterWindowId checks the window before using it | `1dae07c429` |
| 1370968 (S) | dom: IntersectionObserver copes with a target document that has no root scroll frame | `bcee2d46fb` |
| 1291515 | dom: `<style scoped>` no longer scopes in web content; it stays for chrome and about:reader documents | `fe47d8fe86` |
| 1360441 | dom: the one-second user-input time limit applies to fullscreen requests only | `5b029e1011` |
| 1365598, 1365395, 1365399 | dom: new Option() and `<select>` reset follow the HTML standard for selectedness and dirtiness | `ebf1083544` |
| 1346313 | fetch: Headers.get() joins repeated header values with ", " | `fc6e4a79bf` |
| 1072859 | geolocation: requests from insecure contexts are denied | `63ca5c0522` |
| 1344466, 1361443 (S) | dom: FileReader reports a stream read error instead of ignoring it | `32c54205d1` |
| 1345301 | dom: ChildNode.remove() fires DOMSubtreeModified and DOMNodeRemoved like removeChild() | `0d1d542ba2` |
| 1345301 (its 1339758 half) | dom: click() and keyboard-generated clicks report 0 for all coordinate properties | `58389f07ce` |
| 1345343, 1349024 | dom: xml:base no longer changes how URLs in a style attribute are resolved | `862550f836` |
| 1348972 | dom: an image's refresh-driver registration follows its pending request when that becomes current | `b1991af769` |
| 1354556 | websocket: the keep-alive check asks for listeners by event name, not by atom | `15efe14aa7` |
| 1358018 | cssom: the index argument of CSSGroupingRule.insertRule() is optional | `20860ec96a` |
| 1358104 | dom: a malformed qualified name always throws InvalidCharacterError | `b2713a4344` |
| 1358448 | dom: a radio button that loses its form owner without leaving the document rejoins the document's radio group | `e4bab888f8` |
| 1359371 | dom: Selection follows the Selection API for optional arguments, collapse(null), empty(), setPosition() and removeRange() | `fb575fcd46` |
| 1362318 | xhr: fallback response types are text/xml (no type known before the load) and application/octet-stream (server sent none) | `f3fedb005c` |
| 1364925 | dom: sendBeacon() with an ArrayBuffer or typed array sends no Content-Type | `fb4fe359f0` |
| 1383478 | dom: `<object>/<embed>` fallback does not restart loads below nested `<object>/<embed>` elements | `9229502093` |
| 1369619 | fetch: responses checked with integrity= are copied with ReadSegments | `b9a62e6e7d` |
| 1318624 | dom: an `<img>` bound or cloned in a document that is not active does not start a load | `dc03b0d020` |
| 1264529 | dom: an `<img>` adopted into another document reloads its image | `3c9c6c0329` |
| 1325001 | media: only subtitles and captions tracks put cues on the video | `cb073ab9ff` |
| 1338328 | dom: DataTransfer.setData() with the internal custom-types format throws NotSupportedError | `602ffec0f2` |
| 1343589 | animation: Animation.reverse() restores playbackRate when it throws | `be675b59b3` |
| 1345606 | dom: setRangeText() marks an `<input>` or `<textarea>` as dirty | `3cb8cc1d22` |
| 1345996 | dom: only window.onerror with an ErrorEvent treats a true return value as "handled" | `0b079b2117` |
| 1346326 | console: console.count() counts per label, with "default" for a missing label | `1c0640fa5f` |
| 1348732 | dom: EventSource in a worker falls back to main-thread delivery when retargeting fails | `380ac0ffca` |
| 1349158 | indexeddb: the key generator follows IndexedDB 2.0 for explicit numeric keys | `e74a34b551` |
| 1351488 | indexeddb: an error while reading a record stored as a blob is no longer dropped | `43fef71443` |
| 1352281 | dom: DataTransfer.types lists non-string, non-file items too | `d259eae898` |
| 1356498 | dom: unlinking a document detaches its children the way elements do | `e5b182b29d` |
| 1361166 | workers: self.close() marks the worker as closing for its parent at once | `bffee42255` |
| 1361315 | dom: FileSystemFileEntry.file() hands out the File without a multipart wrapper | `552f05c04e` |
| 1361975 | dom: window.location is never null | `7dc557c186` |
| 1362400 | svg: a SMIL animation of href can turn an SVG `<a>` into a link and back | `814aebf9b0` |
| 1365537 | workers: the script URL of new Worker() and new SharedWorker() is a USVString | `35de1989bc` |
| 1368950 | url: the URL() constructor takes USVString arguments | `eb59f2a675` |
| 1368464 | dom: "Copy Image" of a multipart (server-push) image does not offer a file promise | `96ec4cb665` |
| 1318720 | dom: requestIdleCallback on the window of a removed iframe does not schedule a callback | `721cde1fa1` |
| 1364360 | dom: Element scroll APIs find the scrolling element the way CSSOM View says, also in quirks mode | `deb4a8e024` |
| 1364360 | dom: GetScrollFrame re-reads the styled frame after the scrolling-element check may have flushed frames | `d2fd35605f` |

#### Layout and CSS

65 audit rows: 59 do now, 5 larger, 1 skip. Ported: 55 rows in 42 commits.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1343638 (S) | layout: DisplayItemData keeps changed-frame invalidation regions, not frame pointers | `8974c16c4b` |
| 1374625 (S) | layout: ruby line breaking tolerates a text frame without a text run | `d1b47abe5c` |
| 1373712 (S) | css: hsl() hue given as a huge number is clamped to a finite value | `81299ff3d1` |
| 1351990 (S), 1361509 (S), 1361513 (S), 1361517 (S), 1361589 (S), 1361590 (S), 1361591 (S), 1361596 (S), 1361612 (S), 1361647 (S), 1361659 (S) | layout: initialise frame members that constructors left unset (eleven upstream fixes) | `7719dfc19c` |
| 1188074 | css: origin and clip boxes may appear anywhere in the background and mask shorthands | `58e82d189c` |
| 944200 | layout: text-overflow markers are placed at the float edge when floats narrow the line | `a037870bc6` |
| 1337994 | layout: the scrolled-out-of-view test for animated frames uses the pre-transform overflow rect | `96fcf8ff77` |
| 1370116 | svg: text inside `<clipPath>` is recognised from the SVGTextFrame, also when it is nested in tspans | `c6d2a1b8bf` |
| 1345709 | css: named colours are stored in lower case in specified values | `5917bd704d` |
| 1351926 | layout: ReflowInput::InitResizeFlags starts from cleared resize flags | `4981a4c787` |
| 1376158 | mathml: only the primary frame of a child may change its script-level increment | `7176965c98` |
| 1366434 | css: mask-mode and mask-composite repeat to the number of mask layers | `9d8980b2f1` |
| 1368617 | layout: the text after a floating ::first-letter inherits ::first-line style | `918431339e` |
| 1358570 | layout: completed transitions of ::before/::after are pruned from the right animation collection | `ffab370396` |
| 1367631 | layout: image layers are placed on whole device pixels, like colour layers | `c78d9ffc15` |
| 1369870 | layout: nsLayoutUtils::TransformRect rounds to app units instead of truncating | `1e07c30ed1` |
| 1364009, 1370353 | css: :nth-child(-/**/n) and similar are invalid selectors | `e30087ddf7` |
| 1371196 | css: interpolated font-weight is rounded to the nearest hundred | `ab27eb087f` |
| 1350463 | layout: a visibility:hidden frame is not marked visible by UpdateVisibilitySynchronously | `3eb531e3f5` |
| 1349293 | layout: outline bounds ignore frames that do not maintain overflow areas | `5584feda96` |
| 1368113 | layout: nested native-anonymous pseudo-elements restyle from the closest non-anonymous ancestor | `9906fc98db` |
| 1350821 | layout: WebVTT cues are rendered again when the video's caption box is re-created | `3c7a8ecc1a` |
| 1365449, 1367413 | layout: absolutely positioned children are reflowed when their pagination has to change | `078428b4c3` |
| 1346669 | css: the font shorthand no longer resets font-synthesis | `988dddc5e5` |
| 1326738 | layout: an image blocked by the user or by policy gets the broken-image box instead of collapsing to nothing | `8281a0fa8e` |
| 1355352 | css: a unicode-range descriptor with an invalid range is dropped as a whole | `02bd791b6d` |
| 1358586 | css: -webkit-linear-gradient() requires a comma after its angle | `7e4f130a18` |
| 1370053 | layout: bidi resolution updates the current run before skipping an empty text frame | `39fa03e881` |
| 1354478 | layout: the caret is drawn on the correct side of the insertion point in reversed-direction text | `867d02b861` |
| 1357117, 1357932 | css: computed gradients serialise the horizontal keyword first ("to left top") | `872f5eda5e` |
| 1365761 | layout: mousemove events over a scrollbar thumb track are not dispatched to web content | `06bf0447f3` |
| 1363968 | css: counter-reset and counter-increment store their default number in the specified value | `7166256b0e` |
| 1370458 | css: the hashless hex colour quirk rejects fractions, negative numbers and values longer than six characters | `3aec27f24a` |
| 1312697 | layout: scroll-position restore stops fighting the user after a page load was stopped | `d8cfef5dde` |
| 1347759 | layout: abspos children are repositioned on container resize in RTL and vertical writing modes | `24a7938409` |
| 1241623 | css: -webkit-gradient(linear, ...) between two corners becomes a modern corner-to-corner linear-gradient() | `f57a480e75` |
| 1357117, 1357932 | css: -webkit-linear-gradient() keeps its -webkit- prefix when serialised | `0c708be915` |
| 1358794 | svg: an SVG image without viewBox used by an SVG `<image>` gets a synthesised viewBox | `560c6afbc4` |
| 1367028 | css: border-image-slice, -width and -outset serialise in the shortest form | `da7469afc2` |
| 1369985 | layout: the text-run boundary search looks at transformed text | `71a395f4b6` |
| 1376406 | css: only ::before and ::after get flex/grid item style fixup when restyled or reparented | `5929cbe594` |
| 1320036, 1345946 | svg: filters, masks, gradients and patterns on an outer `<svg>` use its CSS box as objectBoundingBox | `8539f0967d` |

#### Media

43 audit rows: 30 do now, 12 larger, 1 skip. Ported: 39 rows in 28 commits.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1362165 (S) | mse: MediaSourceDemuxer clears its track pointers under the monitor | `c156468b25` |
| 1194891 (S) | media: the media cache keeps private-browsing data apart and drops it when private browsing ends | `3f7867c068` |
| 1312623 (S) | media: a graph driver's thread is always shut down from a runnable, never in the destructor | `7c01f69323` |
| 1341254 (S) | speex resampler: zero channel count or zero rate is rejected as an invalid argument | `06fa7b3fb0` |
| 1345711 (S) | media: the decoder state machine creates its first state object in its first task | `a9ce7e9801` |
| 1365225 (S) | media: AudioStream checks the size of the silence buffer in the time-stretch path | `a0da6e9723` |
| 1367376 (S) | webspeech: nsSpeechTask::SetAudioOutputVolume checks for a missing callback | `1d01a9f4da` |
| 1374068 (L), 1370805 (L), 1374774 (L), 1313398 (L), 1344661 (L), 1345342 (L), 1370487 (L), 1374210 (L) | media: H264Converter drains the old decoder on a stream change and lets a pending step finish before a flush | `c299cdf6e0` |
| 1374774 (L), 1313398 (L) | media: H.264 stream changes are detected from in-band SPS, compared by content and without false positives | `b6bec52926` |
| 1364001, 1367950, 1374475, 1347174 | media: a fast download of a playing media file pauses 60 s ahead of playback instead of filling the cache | `9b837e4985` |
| 1345403 (L), 1346116 (L) | media: a video used as a canvas or capture source, or not in a document, keeps decoding while hidden | `1b26ffa59a` |
| 1345898, 1368662 | media: a stream change met during an internal seek replaces the decoder without draining it | `c217808df6` |
| 1373618 | media: no "Range: bytes=`<length>`-" request when a media download ends normally | `3062c568d9` |
| 1370177 | media: a media file served with Content-Encoding has unknown length and is not seekable | `27bdda0491` |
| 1371202 | media: a looping media element keeps its decoders at the end of each pass | `a3eefc3de9` |
| 1362165 (S) | mse: the appendBuffer that delivers the last init segment completes once readyState has left HAVE_NOTHING | `946266285e` |
| 1364834 | media: WAV audio samples get their real duration | `b41590307a` |
| 1344604 | webvtt: a cue that ends in an unterminated `<` no longer makes the cue parser throw | `8251555a32` |
| 1347829 | webvtt: a cue timestamp tag without its closing ">" is still parsed as a timestamp | `d9fd37c9f5` |
| 1353689 | webvtt: cues without an explicit position are centred, and the cue area has no extra 1.5% margin | `d0c297f50d` |
| 1360718 | webvtt: cues are laid out again when the video control bar hides | `352a0a44b6` |
| 1351553 | media: the playback byte rate is not computed for media of zero duration | `4f35b5e151` |
| 1355798 | webaudio: normalising a zero vector in the panner leaves it zero | `fdeba317ab` |
| 1353246 | webaudio: float values at the limit of an integer type count as out of range when truncating | `48558c257f` |
| 1361964 | webm: updating the buffered-range index reads only what is already in the media cache | `1b2fe1647c` |
| 1345756 | mse: AAC audio is pre-rolled by 2112 frames after a seek | `30d2cf3680` |
| 1362927, 1366930 | media: a media element used after shutdown has begun fails to load instead of crashing the browser | `b979f0c78d` |
| 1349097, 1358057 | media: a video that ended while its decoding was suspended does not fire "ended" again when shown, and shows its last frame | `d6cd4a1bf9` |

#### Graphics, image and canvas

18 audit rows: 14 do now, 3 larger, 1 owner decision. Ported: 14 rows in 13 commits.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1352143 (S) | canvas: bitmaprenderer contexts check for a failed surface creation | `95159e1085` |
| 1367496 (S), 1368407 (S) | png: reject images too wide for the surface cache before libpng allocates for them | `fc09ce1784` |
| 1364691 (S) | skia: the convex edge walker is only used when there are at least two edges | `6695f7de5c` |
| 1367496 (S), 1368407 (S) | xpcom: the cycle collector release-asserts that no scan is running when a collection starts or is cleaned up | `b904447c9b` |
| 1353298 | image: an animated image whose composited frame is invalid is not reported as opaque | `8d118d5e3c` |
| 1353299 | image: repaint when the composited frame of a discarded animated image becomes valid again | `f6547d44b4` |
| 1361642 | image: GetCompositedFrame answers PENDING while a re-decode of an animated image is under way | `dfef095b0c` |
| 1353299, 1360572, 1363092 | image: the whole animated image is repainted when its composited frame becomes valid; no state change that needs a repaint while a decoder is created | `51a3b3ed43` |
| 1364365 | image: an animation with a finite loop count does not skip more whole loops than it has left | `4e8da46a9a` |
| 1368440 | image: a discarded animated image drops its image container | `403ad4071b` |
| 1352282 | png: the APNG loop count is posted whenever a decode finishes, not only from libpng's end callback | `1ec2bdf264` |
| 1255497 | gif: a finite NETSCAPE2.0 loop count means that many repeats after the first play, as in other browsers | `39c09c80fc` |
| 1340484 | css: hsl() colours are rounded to the nearest 8-bit value, not truncated | `8104f23e54` |

#### Networking

12 audit rows: 11 do now, 1 larger. Ported: 11 rows in 11 commits.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1350256 (S) | cache2: CacheIndex InitEntry/UpdateEntry return an error for a missing entry | `b31e3af5ea` |
| 1348701 | http: a cached response whose freshness cannot be established expires at 0, not "now" | `8e65bfd775` |
| 711886 | websocket: the connection fails when the server answers with a subprotocol that was not offered | `f50ad69d8e` |
| 1297481 | necko: the protocol proxy service refuses work after xpcom-shutdown | `962e96a2a5` |
| 1343816 | cache2: closing a doomed handle does not delete a file that it no longer owns | `05c1496ec0` |
| 1351443 | necko: NewChannel is only tried when a protocol handler has no NewChannel2 | `dd88b6bbfa` |
| 1351948 | websocket: frames whose payload length is not minimally encoded are rejected | `7dc670fea3` |
| 1364812 | http: a response rejected by the script MIME or nosniff check still gets OnStartRequest before OnStopRequest | `558b5676a2` |
| 1342722 | cache2: no new data is cached while the disk cache is more than 5% over its limit | `ab02926074` |
| 1349246 | http2: early transport status events go to the first request stream of the session | `069b29adc0` |
| 1352146 | http2: a :status value that is not just a status code is a stream error | `79ed510193` |

#### XPCOM, editor, intl and other

28 audit rows: 24 do now, 3 larger, 1 owner decision. Ported: 22 rows in 19 commits.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1361443 (S) | dom: FileReader counts only the bytes a read delivered | `d501e550f1` |
| 1365827 (S) | xpcom: settling a MozPromise that is no longer pending is a no-op | `105e1a58cd` |
| 1364528 (S), 1376089 | xpcom: deferred finalizers are not run synchronously while a JS exception is pending | `218ac3fed7` |
| 1351414 (S) | a11y: an accessible moved to a parent without an insertion point is shut down | `3e32808201` |
| 1175418 | editor: inserting text next to an existing text node extends that node | `cf2ebffc57` |
| 1272371 | xpcom: seeking forward within a multiplexed stream remembers which part it stopped in | `3529828b2f` |
| 1352144 | editor: execCommand("insertText", false, "") deletes the selection | `8c32170d1e` |
| 1087380 | docshell: no "www.`<host>`.com" retry for localhost or for hosts with a port | `9c4066c184` |
| 1355597 | xpcom: MozPromise::All on an empty array resolves at once | `ed7146ebc9` |
| 1361008 | editor: formatBlock does not wrap invisible text nodes | `dcd1ddce35` |
| 1364146 | prefs: saving preferences to another file does not mark prefs.js as saved | `0c882d624d` |
| 1366882 | intl, auth: two error paths free what they allocated | `3e752b25da` |
| 1370606 | xpcom: the fallible nsRefPtrHashtable::Put really is fallible | `35d5b8ecbc` |
| 1355875 | prefs: network.http.spdy.timeout 180 -> 170 | `6964cc5f27` |
| 1130651 | editor: insertText with line breaks or tabs no longer fails with IndexSizeError | `ed118539f6` |
| 1318226 | xpcom: tail-dispatched tasks keep their order across target threads | `0dccf9508b` |
| 1354613 | prefs: getFloatPref works on pref branches that are not the root branch | `15978021d4` |
| 1355792 | editor: elements without a frame count as editable | `b2befd4003` |
| 1370453 | xpcom: MozPromise Then(...)->Track(holder) tracks the request before it issues it | `022a598b2f` |

#### Not ported — moved

Eleven "do now" rows were left out by the batch 4 port (2026-11-14) and have no
engine commit. Three were checked and set aside with a reason; eight still fail to
apply because a prerequisite has not landed (the code hunks of 1346618, 1350663,
1346124 and 1276186 were re-tried at the end of batch 4 and still fail).

| Bug | Audit title | Area | Disposition |
| --- | --- | --- | --- |
| 1365782 | Bailout from MConcat instead of throwing | js (Ion) | Not in Firefox 55.0: upstream backed it out of Beta 55 (a7351994c62). Moved to the 56 audit |
| 1353695 | Sometimes Enter is ignored in editor | editor | Fixes the block-creation step of bug 1297414, which this tree lacks. Moved with the defaultParagraphSeparator port |
| 606885 | Fire drag events with keyboard modifiers | other | The MorphOS drag service starts no drag session (`nsDragServiceMorphOS.cpp`). Moved with a native drag source |
| 1340477 | Feature detection for the `autocomplete` attribute | dom | Prerequisite missing. Moved to 56 |
| 1347426 | `section-*` token in `autocomplete` | dom | Depends on 1340477. Moved to 56 |
| 1276186 | Locale-independent number formatting in DOMMatrix | dom | Prerequisite missing. Moved to 56 |
| 1346618 | Remove `SVGImageContext::mGlobalOpacity` | layout | Prerequisite missing (open since the 53 → 54 audit). Moved to 56 |
| 1361550 | `font-size: larger/smaller` as a simple 1.2 ratio | layout | Prerequisite missing. Moved to 56 |
| 1346124 | Pass the sync-decode flag to SVG marker painting | layout | Prerequisite missing. Moved to 56 |
| 1350663 | Repaint the CSS mask layer when the mask region offset changes | layout | Prerequisite missing. Moved to 56 |
| 1232043 | Reconfigure the VP8 encoder when the resolution changes | media | Prerequisite missing. Moved to 56 |

Also left out on purpose, as partial ports: the idle-period chaining half of 1318720,
the `new.target` prototype half of 1333621, and parts 1 and 3 of 1354613.

#### Skipped

The six rows the audit proposed to skip stay skipped, with the audit's reasons.

| Bug | Item | Reason |
| --- | --- | --- |
| 1346085 | Date/time input focus state and RTL layout | Needs the `datetimebox.xml` conversion (toolkit widgets, not audited); revisit if a native test shows `:focus` not matching |
| 1339332 | Neutral value for missing keyframes | Needs the Web Animations base-style keyframe model, absent here |
| 1345277 | Stream transport service before the first worker | Necko creates the service at start-up before any page can start a worker |
| 1361754 | Navigator not propagated on `document.open()` | Superseded by the later `document.open()` rework |
| 877661 | Sync-decode flags for SVG/CSS mask painting | Affects only sync-decode paints; revisit with printing work |
| 1366362 | `seekToNextFrame` in dormant mode | Non-standard Firefox-only API; revisit if a site uses it |

Also not taken, as stated in the audit: step L4.6 of the plan (1321384, present
through the ESR base), 1364774 (belongs to the Skia m59 import), 1345707, and the
performance-only changes the audit lists for information.

#### Larger items and owner decisions

| Item | Bugs | Disposition |
| --- | --- | --- |
| H264Converter rework | 1374068, 1370805, 1374774, 1313398, 1344661, 1345342, 1370487, 1374210 | Ported (`c299cdf6e0`, `b6bec52926`), with the review fix `57973184b7` |
| Video-decode suspend taint | 1345403, 1346116 | Ported (`1b26ffa59a`). Owner: `media.suspend-bkgnd-video.enabled` stays true |
| `mozCaptureStream()` taint | 1349456 | Moved to 56. `1b26ffa59a` names capture sources in its subject but not this bug: unmatched by number, needs check |
| JIT inline-cache (CacheIR) migration | 30 bugs, list in the audit | Own milestone, to be finished before v57: Ion read path behind its switch, then writes, then removal of the legacy caches; full jit-test suite on both lanes |
| Skia m55 → m59 | 1340627 | No import. Separable fixes are cherry-picked (1364691 taken as `6695f7de5c`); one deliberate jump later, with the five local Skia patches and the canvas hash page as the gate |
| SharedArrayBuffer | - | Off by default: `javascript.options.shared_memory` false (`f361055e9a`). The timer-precision check named in the decision: not recorded |
| `shape-outside: polygon()` | 1326409 | Pref stays on; `polygon()` not implemented and not scheduled; stays on the larger-items list |
| StorageManager `persist()` / quota backend | 1286717, 1298329 | Decision: port the code, keep the pref off. Not ported in v55; moved to 56 |
| `defaultParagraphSeparator` | 1297414 | Same decision; not ported in v55; moved to 56 |
| Legacy APIs removed in 55 | 1291515, 1251198 | Per API. `<style scoped>` removed from web content and kept internally (`fe47d8fe86`); `createEvent()` names moved to 56 behind a chrome-caller audit |
| `::cue` | 1318542 | Moved to 56; its prerequisite 1353689 is ported (`d0c297f50d`) |
| Console spec batch | 1357473, 1363288 | Moved to 56; the `console.count()` part (1346326) is ported (`1c0640fa5f`) |
| Text-control selection APIs | 1343037 | Moved to 56; `3cb8cc1d22` ports only 1345606 on the old code |
| TypedArray constructor, ToLength in Array methods | 1345115, 924058 | Moved to 56; `316f40cf49` ports 1368978 against the 32-bit code |
| Annex B function hoisting | 1361317, 1363191, 1359575 | Moved to 56 |
| SVG reference-chain limits | 1349477 | Moved to 56 (security-relevant) |
| Hunspell 1.6.1 | 1350908 | Moved to 56 (carried from the 54 audit, security-relevant) |
| Other rows of 150 to 500 lines | 1358926, 1364297, 869788, 1311324, 1315874, 1345853, 812687, 1347409, 1354457, 1056516, 1346674, 1353000, 1324243, 1358025, 943287 | Moved to 56 |

Owner direction after 56: 55 and 56 are the last intervals audited bug by bug. The
2026-11-14 note that the regexp stack fix and the start-up layout fix go into 55 only
is followed: both are on this branch and the v54 tag is unchanged.

### Fixes from review and from testing

None of these comes from an audit row. "Review" names the review file; "test" names
the log that showed the problem.

| Fix | Commit | Source | Content |
| --- | --- | --- | --- |
| Regexp stack overrun | `4411ef3c27` | REVIEW-risky-commits | The too-deep check runs before the anchor walks instead of after them |
| Regexp capture and min/max recursion | `f271b0a30a` | REVIEW-batch4 | Each parse-tree node caches its capture interval and a capture its match lengths, so no query recurses; MorphOS has no stack guard page |
| Quirks-mode scroll use-after-free | `d2fd35605f` | REVIEW-batch4 | `GetScrollFrame` re-reads the styled frame after a possible flush (upstream follow-up 1370072 to `deb4a8e024`) |
| MSE append left pending | `3c229a7a9f` | REVIEW-risky-commits | A decode error on a MediaSource loaded through `<source>` completes the pending append (follow-up to `946266285e`) |
| Background thumbnails | `cd5afcc0ff` | REVIEW-risky-commits | A system document hosted in a chrome docshell keeps the system principal (follow-up to `98171998c2`) |
| Animated-image repaint | `059387db60` | REVIEW-risky-commits | The whole-image repaint of a re-decoded animation is kept when no frame advanced (follow-up to `51a3b3ed43`) |
| H.264 SPS bound | `57973184b7` | REVIEW-risky-commits | `num_ref_frames_in_pic_order_cnt_cycle` above 255 is rejected |
| Idle-callback handle | `2013ddf7b6` | REVIEW-batch4 | Timeout handle 0 instead of an uninitialised value on a window without a document |
| Start-up layout on cached XUL | `7be7c5a538` | test (v54 runs, x5000-t1b) | Layout of a cached `browser.xul` waits for `DoneWalking`; ends the half-styled chrome and the `enableOneOffSearches` error on starts that load the start-up cache. `MOZ_MORPHOS_XUL_EARLY_LAYOUT=1` restores the old behaviour |
| VP9 over MSE gate | `f1f47fd32d` | VP9-REVIEW | `media.mediasource.webm.enabled` is effective on MorphOS |
| VP9 over MSE off by default | `9fcc39db15` | VP9-REVIEW, x5000-t3 | The pref defaults to false on MorphOS; `vp09` in MP4 follows it. VP8 and `audio/webm` unaffected |
| Skip-loop-filter pref | `1e4530824d` | VP9-REVIEW | `media.ffvpx.skip-loop-filter`, default 0 (off), sets FFmpeg's `skip_loop_filter` |
| Slow-script prompt from windowless add-on pages | `2850c3d095` | test (x5000-t3) | A window without a main widget gets its modal prompt on the active window instead of an exception |
| Narrowing of that fallback | `d4efc6b712` | REVIEW-t5 | Only for `NS_ERROR_NOT_AVAILABLE` and a system or add-on principal |
| YouTube click seek | `b28498fc69` | yt-seek/REPORT, x5000-t1b | `click`, `auxclick` and `contextmenu` reach content as PointerEvent when `dom.w3c_pointer_events.enabled` is on |
| Synthetic click values | `c010480649` | REVIEW-t5 | Clicks not made by a pointing device report `pointerId` -1, `isPrimary` false, `pointerType` "" |
| `KeyboardEvent.code` and `location` | `e1f089064c` | yt-seek/REPORT | Taken from the rawkey position; `code` was always empty |
| `movementX/Y` | `beec55998e` | not recorded | Zero except for `mousemove`/`pointermove`; a `pointermove` made from a mouse move reports that move's delta |
| Keypad keyCodes | `d1f8cdc2fd` | test (t5 key page) | Keypad keys report the numpad codes (Numpad5 101 instead of 53) |
| Popup rollup | `868dd4289a` | test (g4-t5) | Open popups close on a button press outside them and on deactivation |
| Popup to front | `d068736c9b` | test (g4-t6) | A popup is fronted when shown; reused popups stayed behind the toplevel after a double-click |
| Rollup on deactivation | `776a8a3981` | REVIEW-t6 | Unconditional, with a liveness check |
| Windows-style editing keys | `c82f3bcf68` | test (g4-t7, x5000-t7) | Text fields use the `win` key-binding set instead of the emacs fallback; Ctrl+W, H, D, B, F, E, K, U, N, P reach the browser |
| Left Alt, made | `61d2809f01` | test (g4-t6) | Left Alt no longer selected the keymap's alternate level |
| Left Alt, reverted | `261191bf37` | not recorded (see `ece15e7`) | Reverts `61d2809f01`; net zero |
| Unix path probes removed | `6b615a8f6b` | test (g4-t5) | No lookups of `/usr/lib/mozilla`, `/usr/share/mozilla/extensions`, `/usr/lib/mozilla/plugins`, `/etc/mime.types`, `/etc/mailcap` |
| Suspect-path diagnostic | `5459e082a2`, `c03e3fa266` | test (x5000-t3), REVIEW-t5 | Logs paths without a volume or with a volume starting with "." to `powerfox-paths.log`; no behaviour change |
| Bundled add-on upgrade | `0a36ec1e6d` | follows `a5c63d6` | Distribution add-ons are also checked when the build ID changes |
| Build ID recorded after the install | `9770624704` | REVIEW-close | A failed install on a full or read-only volume retries on the next start |
| Per-add-on update switch | `c788123a39` | not recorded | `extensions.<id>.update.enabled` false: no request, checks report no update |

Application commits:

| Fix | App commit | Source | Content |
| --- | --- | --- | --- |
| uBlock toolbar button | `a5c63d6` | test (x5000-t5, g4-t6, x5000-t8) | Placed through CustomizableUI, so it survives a restart |
| uBlock 1.16.6.1.1 | `a4c09f5` | - | Version raised so profiles with 1.16.6.1 take the fixed copy |
| URL-bar click | `a407a58` | test (g4-t6) | One click selects the whole address, double-click a word |
| Bundled add-ons not updated | `92b7ccc` | follows `c788123a39` | `extensions.<id>.update.enabled` false for the three bundled add-ons |
| Amiga key as menu access key | `ece15e7` | owner | `ui.key.menuAccessKey` 224 on MorphOS |
| uBlock 1.16.6.1.2 | `97edf76` | REVIEW-close | `shutdown()` cancels a start that is still pending |

### Web-visible behaviour changes

For users:

- YouTube's embedded player seeks on a click on the progress bar, and its K, J, L, M
  and arrow shortcuts work (`b28498fc69`, `e1f089064c`).
- VP9 over MSE is refused by default; `MediaSource.isTypeSupported` reports VP9
  false and sites fall back to H.264 (`9fcc39db15`). H.264 stream changes drain the
  old decoder and are detected from in-band SPS (`c299cdf6e0`, `b6bec52926`).
- A playing media file is downloaded about 60 s ahead instead of filling the 64 MB
  media cache: `media.cache_readahead_limit` 60, `media.cache_resume_threshold` 30
  (`9b837e4985`). Media served with Content-Encoding is not seekable (`27bdda0491`).
- A hidden video that a page draws to a canvas keeps decoding (`1b26ffa59a`). The
  media cache keeps private-browsing data apart (`3f7867c068`).
- Animated GIF and APNG images come back after being discarded, and a finite GIF
  loop count means that many repeats after the first play (`8d118d5e3c` to
  `39c09c80fc`, `059387db60`).
- Menus and panels close on a click outside them and when the window loses
  activation; reused popups are visible again (`868dd4289a`, `776a8a3981`,
  `d068736c9b`).
- Text fields use Windows-style editing keys: Ctrl+A selects all, Ctrl+Left/Right
  move by word, Ctrl+Backspace/Delete delete a word, Alt+Backspace is undo,
  Shift+Delete cuts; Alt+A no longer selects all (`c82f3bcf68`).
- One click in the URL bar selects the address (`a407a58`). The Amiga key opens
  menus by access key (`ece15e7`).
- The uBlock button stays in the toolbar after a restart; bundled add-ons are
  upgraded with a new build and are not checked for updates (`a5c63d6`,
  `0a36ec1e6d`, `92b7ccc`).
- The chrome is styled on every start, also from the start-up cache (`7be7c5a538`).
- Geolocation is denied on insecure pages (`63ca5c0522`). A blocked image shows the
  broken-image box (`8281a0fa8e`). No "www.host.com" retry for localhost or hosts
  with a port (`9c4066c184`). Scroll-position restore stops after a stopped load
  (`d8cfef5dde`).
- WebVTT cues without a position are centred and the cue area has no 1.5% margin;
  only subtitles and captions tracks show cues (`d0c297f50d`, `cb073ab9ff`).
- First-party-only and limit-third-party cookie permissions apply to DOM storage
  (`9912252262`).

For site authors:

- `typeof SharedArrayBuffer` and `typeof Atomics` are "undefined" in pages and
  workers (`f361055e9a`).
- `click`, `auxclick` and `contextmenu` are PointerEvents; `element.click()` and
  keyboard clicks report zero coordinates, `pointerId` -1 and `pointerType` ""
  (`b28498fc69`, `c010480649`, `58389f07ce`). `movementX/Y` is zero outside move
  events (`beec55998e`). No `mousemove` to content over a scrollbar track
  (`06bf0447f3`).
- `KeyboardEvent.code` and `location` are filled; keypad keys report numpad
  `keyCode`s (`e1f089064c`, `d1f8cdc2fd`).
- `<style scoped>` applies to the whole document in web content (`fe47d8fe86`).
- The one-second user-input limit applies to fullscreen requests only, so
  `execCommand("copy")` works from a slow handler (`5b029e1011`).
- `background` and `mask` shorthands accept origin and clip boxes anywhere
  (`58e82d189c`). `text-overflow` markers sit at the float edge (`a037870bc6`).
- CSS parsing and serialisation: `hsl()` rounding and finite hue (`8104f23e54`,
  `81299ff3d1`); named colours in lower case (`5917bd704d`); `-webkit-` gradient
  forms (`7e4f130a18`, `f57a480e75`, `0c708be915`, `872f5eda5e`); `:nth-child(-/**/n)`
  invalid (`e30087ddf7`); the hashless colour quirk narrowed (`3aec27f24a`); an
  invalid `unicode-range` dropped whole (`02bd791b6d`); `font` no longer resets
  `font-synthesis` (`988dddc5e5`); interpolated `font-weight` rounded (`ab27eb087f`);
  shortest `border-image-*` and counter serialisation (`da7469afc2`, `7166256b0e`);
  mask-layer list repetition (`9d8980b2f1`).
- Forms: `new Option()` and `<select>` reset per the HTML standard (`ebf1083544`);
  radio groups after leaving a form (`e4bab888f8`); `setRangeText()` marks the
  control dirty (`3cb8cc1d22`).
- DOM: `Headers.get()` joins with ", " (`fc6e4a79bf`); Selection API optional
  arguments, `empty()`, `setPosition()` (`fb575fcd46`); `ChildNode.remove()` fires
  mutation events (`0d1d542ba2`); `xml:base` ignored for style-attribute URLs
  (`862550f836`); `insertRule()` index optional on grouping rules (`20860ec96a`);
  malformed qualified names throw InvalidCharacterError (`b2713a4344`);
  `window.location` never null (`7dc557c186`); `URL()` and worker URLs are USVString
  (`eb59f2a675`, `35de1989bc`); only `window.onerror` with an ErrorEvent treats
  `true` as handled (`0b079b2117`); `console.count()` per label (`1c0640fa5f`);
  quirks-mode scroll APIs per CSSOM View (`deb4a8e024`); `sendBeacon()` with a
  buffer sends no Content-Type (`fb4fe359f0`); XHR fallback MIME types
  (`f3fedb005c`); `DataTransfer` types and error type (`d259eae898`, `602ffec0f2`);
  `requestIdleCallback` on a removed iframe's window (`721cde1fa1`); cross-origin
  `[[SetPrototypeOf]]` (`89c34424e1`); IndexedDB 2.0 key generator (`e74a34b551`).
- JavaScript: async stacks across `await` (`f1c2d95e44`); `for await` only with
  for-of (`34568aa0b8`); no expression closures for async functions (`61d4090923`);
  generator and async constructors' functions are not constructors (`e5a085a672`);
  `Intl.PluralRules` needs `new` (`21df7c9295`); `TypedArray.prototype.fill` converts
  once (`c23129153b`); RegExp getters throw for another global's prototype
  (`8ae7e2adef`); a too deeply nested RegExp throws "regexp too big" (`2e8fd9cf77`,
  `4411ef3c27`, `f271b0a30a`).
- Networking: a WebSocket fails on a subprotocol that was not offered and on frames
  that are not minimally encoded (`f50ad69d8e`, `7dc670fea3`); an HTTP/2 `:status`
  that is not a code is a stream error (`79ed510193`); a cached response without
  freshness information expires at 0 (`8e65bfd775`).
- Editor: `insertText` with line breaks or an empty string, `formatBlock`, text-node
  reuse (`ed118539f6`, `8c32170d1e`, `dcd1ddce35`, `cf2ebffc57`).

### Test record

No upstream test suite was run. Machines: X5000 (e5500 build, through the dev
bridge) and QEMU G4 on the desktop (G4 build, on a clone of the disk image). "PASS"
and the figures are the testers' words from `x5000-*/log.txt` and `g4-*/log.txt`.

| Run | Lane | Build | Result |
| --- | --- | --- | --- |
| x5000-t1 | X5000 | t1 | Install 33/33. Fresh-profile pages loaded; html5test.co 477/588, same as the control; IndexedDB page fails one case as v54; nested regexp did not throw. Machine and bridge unreachable from 19:57, about 10 s after `gif.html` was loaded in the YouTube launch; run stopped |
| x5000-t1b | X5000 | t1 and control BF55b | `gif.html` alone 154 s: no drop. Canvas hash page: 87 of 87 canvases identical to the v54 baseline in the GPU and the software paint lane. Three starts with preferences, add-ons, `about:config`, menus: pass. YouTube click and key seek fail on both builds; VP9 480p drops 96% of frames on both. t1 buffers less ahead (0-113 s against 0-417 s at t=60). Timing chain: see Benchmark |
| g4-t2 | QEMU G4 | t2 | Not run: a QEMU of another session was on the host; moved to t3 |
| g4-t3 | QEMU G4 | t3 | Install 33/33. JS shell: 17 tests in three modes, 51 runs exit 0 (one allowed out-of-memory test); nested-regexp tests exit 0. Fresh start styled; feature page 7/7; lwn, Wikipedia, caniuse; html5test.co 477/588; TLS 1.3 and 1.2 only; animated images pass. Cached start styled; nested regexp gives "regexp too big" after 12 ms. One black rectangle over the tab icon on `about:preferences`, not seen again |
| x5000-t3 | X5000 | t3 | First start pass. YouTube H.264 480p: 27% and 16% dropped; VP9 72%; with the gate pref false H.264 with Opus, 11%. Click and key seek fail (player API seeks). Main thread blocked three times for 30 s to 3.5 min: uBlock compiling filter lists on a fresh profile. One DOS requester "Please insert volume .K8". With pointer events off the player never starts. Second launch: bridge stopped answering right after the launch (largest free block 219 MB); owner reset; the exact repeat passed. After the reset: cached start styled, html5test.co 477/588, new tab page blank at 10 s |
| g4-t5 | QEMU G4 | t5 | Click is a PointerEvent; context menus, middle click, drag select, wheel pass. Pointer page 15/15; key page pass (keypad 5 still 53). YouTube click seek 1:11 → 5:20; K, L, arrows pass. MSE page: VP9 false. Found: a click outside an open menu does not close it; first Ctrl-W after Ctrl-T ignored; five "nsLocalFile: no volume" lines per start |
| x5000-t5 | X5000 | t5 | Chrome mouse tests pass. Pointer page: 12 pass; 2 fail and 1 waiting because the bridge's injected moves carry no button bits. Key page 6/6. Click seek pass (69.3 → 316.6 s); K, J, L, M, arrows pass after a click on the picture. VP9 refused by default; h264ify off: H.264 with Opus, 9% dropped. One black embed after disabling h264ify, not reproduced. uBlock button absent on the second start. html5test.co 477/588 |
| g4-t6 | QEMU G4 | t6 | Rollup cases pass (menu, context menu, submenu chain, panels, URL dropdown, deactivation by a click on another window). Pointer page 15/15, `movementX` equal on both move events; keypad codes 96-111. Zip download dialog opens. Click seek pass. Unix path lines gone. Found: reused popups invisible after a double-click; window content corrupted once after a toolbar toggle, not reproduced; Alt+F did not open File; uBlock button missing on the cached start |
| x5000-t6 | X5000 | t6 | Rollup cases pass; the invisible-popup finding does not occur here. `movementX` equal (70/70); keypad 5 is 101. Click seek pass. 61 s quiet playback: 1,736 frames, 715 dropped (41%), in bursts. One page click not counted and Ctrl-W not closing a tab left open |
| x5000-drops | X5000 | t6 and control BF55b-20261114 | See Benchmark |
| g4-t7 | QEMU G4 | t7 | Popups drawn and acting after a double-click. Rollup on deactivation with the pointer on the menu: pass. Left Alt: Alt+F, E, D, Home, Left, Right pass; right Alt gives the keymap's characters and dead keys. Key page pass. Toolbar toggle correct. Ctrl-W in the URL bar deletes a word (emacs binding) |
| x5000-t7 | X5000 | t7 | Popups, rollup and deactivation pass. A popup is drawn in front of another application's window while the browser stays behind it. Left and right Alt pass (keymap pc104_pl). Click seek and K, L, J, M pass. Cached start: empty grey window in the +5 s shot |
| g4-t8 | QEMU G4 | t8 | Ctrl-W closes a fresh tab 3 of 3. Ctrl-H, B, F, K, D, U, N act from a page input, the URL bar and the search bar. Editing keys pass in input, textarea, contenteditable, URL bar and search bar. Ctrl-P: "Printer Error" requesters. Cached start: empty grey window for three 1 s frames |
| x5000-t8 | X5000 | t8 | `powerfox` failed its checksum six times as one transfer and was sent in 8 MiB chunks. Shortcuts and editing keys pass; right Alt pass. First launch: one Ctrl-W with two tabs ended the whole browser with a clean shutdown; not repeated in six later tries. uBlock button missing on cached starts (widget unplaced). Second launch: timing void (tester's click had left an Ambient menu open); exit time not measured |
| g4-t9 | QEMU G4 | t8 then t9 | Profile made with t8: button present, then missing. t9 on it: button back, uBlock 1.16.6.1.1, popup works; a removed button stays removed and can be added back from the palette menu. Fresh t9 profiles pass. One cached start exited by itself with rc=1 after one second; three more cached starts passed. Ctrl-T, Ctrl-W 6 of 6 |
| x5000-t9 | X5000 | t9 | Upgraded and fresh profiles: button present on first and cached starts, uBlock 1.16.6.1.1 blocking (lwn 2, distrowatch 12). Removed stays removed; added back from the palette menu. Ctrl-T, Ctrl-W 3 of 3, browser stays |
| g4-t10 | QEMU G4 | t10, t11 | t10: URL bar: one click selects all, double-click a word, a click when focused places the caret. After the revert left Alt+F, E, V open no menu and Alt+D does not focus the URL bar; Alt+Left/Right and Alt+Home work; left Alt+letter inserts nothing but arms dead keys; F10 then Down opens File. "Check for Updates": "No updates found"; `pf.out` empty. Shield button on fresh and cached starts; click seek pass. t11 (`ece15e7`): right and left Amiga+F, E, V, S, B, T, H open the seven menus; right Amiga+A, C, V, X, Z in a text field edit and open no menu; access keys in the bookmark panel answer neither Alt nor Amiga |
| g4-t12 | QEMU G4 | t9 then t12 | Profile made with t9 upgraded to uBlock 1.16.6.1.2, button in place, `lastBuildID` written. Disable removes the button, Enable gives exactly one, six quick toggles leave one instance (lwn 2 blocked, not doubled); doubleclick.net blocked. Fresh-profile smoke test (Amiga menus, URL-bar click, Ctrl-W, rollup, popups after a double-click, "No updates found", click seek, K) and cached start pass. Cancelling a still-pending start could not be reached through about:addons |
| x5000-close | X5000 | t9, v54 tag build, t12 | First launch after a warm reset (the reset followed WebGL driver damage on another build): the bridge stopped answering within a second, no window; first launch after a cold start normal (9.74 s). JS shell (e5500, stripped): 21 tests × 3 modes as expected, both regexp stack tests rc 0 in about 1 s. Timing chain v54 against 55: see Benchmark. Network drop at 09:57 during run 4 (the browser kept running; profile files were written until 10:02). html5test.co 477 of 588 on both. t12 acceptance: existing profile upgraded to uBlock 1.16.6.1.2; fresh profile on keymap pc104_pl: right and left Amiga menus 7 of 7 each, Amiga edit keys, right Alt types ąłż, F10, URL-bar click, Ctrl-T/Ctrl-W, rollup, popups after a double-click, "No updates found", uBlock Disable/Enable, doubleclick.net blocked; cached start styled; click seek 36.7 s to 319.1 s; K and L pass |

Not tested, or not tested as intended:

- The slow-script prompt from a windowless add-on page was never triggered
  (`2850c3d095`, `d4efc6b712`).
- Hidden video to canvas (`1b26ffa59a`) was judged from a screenshot only; the test
  page's own counter fails because `getImageData` throws on a `file://` video.
- A real held-button drag (progress-bar drag, toolbar customisation by drag) cannot
  be sent through the bridge or the QEMU harness.
- Printing does not work (`printsettings-service` undefined, g4-t8).
- t10 and t11 as separate builds on the X5000 (their changes were tested there in t12);
  cancelling uBlock's pending start (`97edf76`): code review and a host mock only;
  the failed-install branch of `9770624704`: only the success case was observed.
- No named check in any log for `c788123a39` beyond the g4-t10 update check,
  `63ca5c0522`, `9c4066c184`, `8281a0fa8e`, `d8cfef5dde`, `3f7867c068`, `27bdda0491`,
  `d0c297f50d`, `cb073ab9ff`, `8e65bfd775`, `06bf0447f3` (`REVIEW-close.md`), nor
  for `f361055e9a`, `fe47d8fe86`, `5b029e1011`, `9912252262`, `39c09c80fc`,
  `6964cc5f27`, `ab02926074`.
- The full jit-test suite, the added mochitests and the gtest; the Ion changes on
  PPC beyond the 13 jit-tests of g4-t3; pointer lock; popup stacking against a
  non-Ambient window; a depth-gadget click with a doorhanger open.
- The audit's "present but worth a native test" list and its three undetermined
  bugs (1161312, 1364648, 1359844).

### Benchmark against v54

X5000, software paint lane, `Pixman browser` page, one launch per run, eight runs
interleaved (v54, 55, 55, v54, 55, v54, v54, 55), 2026-11-15 (x5000-close). v54 is the
tag build (BuildID 20261114154720), 55 is t9 (BuildID 20261115070455); nothing that
affects these paths changed between t9 and the tag.

| Workload | v54 median ms | v55 median ms | Difference | Range of single runs |
| --- | ---: | ---: | ---: | --- |
| Canvas `copy`, active ms | 9838 | 9885 | +0.5 % | 9556–12274 |
| Canvas `source-over`, active ms | 33852 | 34712 | +2.5 % | 33626–36548 |
| Canvas `lighter` (add), active ms | 38136 | 36828 | −3.4 % | 34420–39866 |
| DOM scroll, wall ms | 8525 | 8589 | +0.8 % | 8518–8798 |

55 is the same as v54 within the run-to-run spread; each build's own runs differ by
far more than the medians do. Runs 1–4 were before a reset of the machine and 5–8
after it; the interleaved order affects both builds equally.

| Start and quit, s | v54 | v55 |
| --- | --- | --- |
| Window, fresh profile | 10.23, 9.68 | 9.74, 9.99 |
| Window, cached start | 4.60, 4.49 | 4.50, 4.33 |
| Ctrl-Q to task gone, cached start | 2.51, 2.30 | 2.30, 2.28 |

The JS shell micro-benchmarks of the v54 section (interpreter, Baseline, full JIT)
were not repeated for v55: not recorded.

Already known, all on the X5000:

- Canvas output (t1, x5000-t1b): 87 of 87 stable canvases pixel-identical to the v54
  baseline in the GPU and the software paint lane, six loads each. The G4 lane was
  not run on this page: not recorded.
- Canvas and scroll timing (t1, software paint lane, launches in the order control,
  t1, t1, control; control is drawer BF55b, BuildID 20261114134805):

  | Launch | `copy` ms | `source-over` ms | `lighter` ms | Scroll wall ms |
  | --- | ---: | ---: | ---: | ---: |
  | Control 1 | 15,332 | 37,958 | 40,004 | 8,646 |
  | t1 1 | 10,524 | 35,304 | 37,594 | 8,660 |
  | t1 2 | 15,408 | 37,946 | 39,986 | 8,660 |
  | Control 2 | 12,194 | 34,682 | 36,908 | 8,524 |

  Each build shows one slow and one fast launch; no difference outside the
  run-to-run spread.
- html5test.co: 477 of 588, unchanged (t1, t3 and t5 on the X5000, t3 on G4).
- Dropped frames, YouTube embed, H.264 854x480, 60 s quiet window, one sample per
  cell (x5000-drops; control BF55b-20261114 against t6):

  | Start position | Control | t6 |
  | --- | ---: | ---: |
  | 316 s | 865 of 1,670 (52%) | 624 of 1,633 (38%) |
  | 0 s | 410 of 1,696 (24%) | 275 of 1,714 (16%) |

  Buffered-ahead never fell under 21 s. The drops come in bursts at similar media
  positions on both builds. No gain is claimed from single samples.

### Known problems carried forward

- Cached starts show an empty grey (then black) window for 2 to 4 s before the
  chrome is drawn (g4-t8: three 1 s frames; x5000-t8: two frames, chrome at +4 s).
  The window opens at the document-start notification and, since `7be7c5a538`,
  layout of the cached XUL document waits until every style sheet is in; before that
  commit the same interval showed half-styled chrome. The interval itself was not
  measured separately.
- Dropped-frame bursts at 480p H.264 (16% to 52% in 60 s windows); present in the
  v54-era control too.
- The largest free memory block shrinks with every launch while total free memory
  comes back (for example 1,658 → 1,103 → 993 → 857 MB over five launches in
  x5000-t9). One G4 cached start exited by itself with rc=1 after one second
  (g4-t9); three X5000 launches ended with the bridge or the machine unreachable
  (x5000-t1, x5000-t3, x5000-close). Causes not determined.
- One unexplained clean browser exit on Ctrl-T then Ctrl-W (x5000-t8, fresh profile,
  first new tab). Not reproduced on either lane.
- `Failed to create temporary copy of destination texture.` lines in `pf.err` on
  most launches, on v54 as well.
- Printing does not work.
- The checksum failures when sending `powerfox` in one piece (x5000-t8) are a bridge
  transfer matter, not a browser fault; chunks of 8 MiB pass.
- uBlock compiles its filter lists on the main thread on a fresh profile and can
  block the UI for minutes (x5000-t3).
- After the revert left Alt+letter does not reach the menus on keymaps where it is
  an alternate character; the Amiga-key replacement (`ece15e7`) is untested.
- Seen once and not explained: the ".K8" volume requester (x5000-t3; the diagnostic
  has not fired since), a black embed after disabling h264ify (x5000-t5), corrupted
  window content after a toolbar toggle (g4-t6), a `mozilla-temp-*` drawer left
  after a clean quit on t1 and on the control (x5000-t1b), one page click not counted
  (x5000-t6).
- By source reading only (`REVIEW-t6.md`, `REVIEW-close.md`): pointer lock reports
  positions, not movement (older than v55); a `noautohide` panel can end up behind a
  fronted toplevel; an open menu survives a press on the window's own gadgets.
- From v54 and not re-examined: binary IndexedDB keys (the IndexedDB page still
  fails one case), no CJK font, window titles with non-Latin text, one
  non-deterministic shadow-blur canvas, `shape-outside: polygon()` ignored.

### Moved to Firefox 56 or later

| Item | Bugs | Target |
| --- | --- | --- |
| The eleven "do now" rows not ported | 1365782, 1340477, 1347426, 1276186, 1346618, 1361550, 1346124, 1350663, 1232043, 1353695, 606885 | 56 list (see "Not ported — moved") |
| JIT inline-cache migration | 30 CacheIR bugs; Ion gate and writes carried from 54 | Own milestone before v57 |
| Skia | 1340627, with 1364774 | One deliberate jump later; fixes cherry-picked until then |
| StorageManager `persist()` with quota backend, pref off | 1286717, 1348874, 1358767, 1268804, 1298329 | 56 |
| `defaultParagraphSeparator`, pref off | 1297414 | 56 |
| `document.createEvent()` names | 1251198 | 56, after a chrome-caller audit |
| `::cue` | 1318542 | 56 |
| Console spec batch | 1357473, 1363288 | 56 |
| Text-control selection APIs | 1343037 | 56 |
| TypedArray constructor; ToLength in Array methods | 1345115, 924058 | 56 |
| Annex B function hoisting | 1361317, 1363191, 1359575 | 56 |
| SVG reference-chain limits | 1349477 | 56 |
| Hunspell 1.6.1 | 1350908 | 56 |
| DOMTokenList ordered set | 869788, 1359780 | 56 |
| Worker `name` | 1364297, 1375457 | 56 |
| Delayed events before focus events | 1358926, with 1316330 from the 54 audit | 56 |
| Service-worker MessageEvent | 1311324 | 56 |
| `mozCaptureStream()` suspend taint | 1349456 | 56, after the check |
| SMIL base values, SVG paint results, SVG fill/stroke fallback | 1315874, 1345853, 1347409 | 56 |
| Flexbox `order` iterator | 812687 | 56 |
| MediaRecorder pause timestamps | 1354457 | 56 |
| `hyphens: auto` with soft hyphens; shaped-word rounding flags | 1056516, 1353000 | 56 |
| Intl default locale from the app locale | 1346674, 1356066, 1358543, 1359294 | 56 |
| IPv6 normalisation | 1324243 | 56 |
| Undo disabled for script-set values; ICU collation | 1358025, 943287 | 56 |
| `shape-outside: polygon()` | 1326409 | Larger-items list, not scheduled |
| Timer-precision check with SharedArrayBuffer off | - | 56 (named in the owner decision, not recorded as done) |
| Native checks | the audit's "present but worth a native test" list; 1161312, 1364648, 1359844 | 56 |
| Untested v55 changes | slow-script prompt, held-button drag, `ece15e7`, `9770624704`, `97edf76`, the commits listed under "Not tested" | Before or with 56 |
| Printing | - | Not scheduled |

## Firefox 56 (v56)

The examined interval is pinned Mozilla `FIREFOX_55_0_RELEASE` to
`FIREFOX_56_0_RELEASE`. This section covers engine branch `bluefox56`, range
`9770624704..8e28d190a4` (362 commits on top of the v55 tag), and the sixteen
application commits `2993315..c78460a` on branch `bluefox56`. The 17 engine and 4
application commits after rc11 change video playback only (overlay plane on by
default, frames pushed to the plane, guards for high frame rates); no audit row is
behind them. Every gap row of the
55 → 56 source audit (`dev/notes/bluefox56-audit-2026-11-15/AUDIT.md`) is recorded
below as ported, skipped with a reason, not applicable, or moved to the Firefox 57
list, and so are the rows the v55 section moved to 56 (two of them, the native checks
and the untested v55 changes, as not done and moved to 57). It does not claim Firefox 56
parity, a security audit of the interval, or a speed gain; the engine remains
UXP/Goanna. The owner decisions quoted are in `DECISIONS.md` next to the audit.

Tag: v56 (owner, 2026-11-17). Released build: rc23, engine `5bfff7f7bd`, application
`a96eec4`, BuildIDs e5500 / g4 20261117102218. rc23 = rc21 + the YouTube step-down grace
of 30 s after start, seek and pause (rc22, application) + the IDN script-table fix and the
"high" IDN restriction profile default (bug 1399939), both taken from the v57 work. On
the X5000 rc23 passed the IDN check (`x5000-rc23/RESULTS.md`, launch g23I) and kept
854x480 past 80 s of YouTube playback in all 6 default runs (`x5000-hang-bisect/`,
block D); G4 passed in QEMU (`g4-rc23/RESULTS.md`). rc21 passed the full
X5000 regression on 2026-11-17: all five gates, 18 starts over two boots with no
freeze (row "x5000-rc21 regression"); the G4 lane passed in QEMU (row "g4-rc21").
rc11 (engine `cd2353305f`, application `f9c92ea`) had passed the same gates on
2026-11-16; the X5000 runs of rc13 to rc19 in between tested video only, and rc19 had
one machine hang that was not reproduced (row "x5000-rc19"). The application
commit records the engine: the `platform` submodule points at `5bfff7f7bd`. The visible version is 56.0 from this release on (`VERSIONING.md`).

### Summary

- Audit: 9,658 upstream commits (9,349 not merges), 1,659 in-scope bugs, 159 gap
  rows (134 "do now", 13 larger, 11 skip, 1 owner decision). 58 rows are
  security-relevant. Four advisory bugs the audit could not settle were settled
  without a commit (`batch0-advisories.md`): 1371889 and 1368859 already present,
  1368981 not applicable (no `showModalDialog` here), 1383951 fixed by 1385112.
- Engine: 362 commits; author dates 2026-11-14 17:23 to 2026-11-17 08:19 (+0100;
  the WebGL commits keep the dates of the branch they were picked from, the others
  start 2026-11-15 11:42). 214 carry a bug number in the subject: 162 for 131 audit
  rows, 47 for 25 other bugs (24 carried from the v55 list or their companions, and
  1378518, which the audit classed as not relevant), 5 for three
  bugs from the Firefox 57 advisories. 148 carry none: 82 are the WebGL port (off by
  default), 17 the video work after rc11, 49 come from review, testing, an
  investigation or a decision.
- Application: 16 commits, 2026-11-15 13:06 to 2026-11-16 22:46: version 56.0 and
  the user agent, the DOS-requester and path-guard wrappers, the "WebGL examples"
  bookmark folder; after rc11 the YouTube overlay sheet, the 30 fps cap and the
  quality step-down.
- Ledger result by audit row: 130 ported (121 "do now" and 9 that the audit listed
  as larger), 14 skipped (the 11 proposed;
  1381408 and 1345457 because later upstream and specification changes reversed them;
  the owner-decision row 1333641, not applicable, owner 2026-11-17), 9 not applicable,
  3 already present (1372371 with its tests added in `bb93ae7a4b`), 3 moved to 57.
- Rows carried from v55: of the eleven "not ported — moved" rows, 6 ported, 2
  skipped, 3 moved to 57. Of the rest of v55's "Moved to Firefox 56" table: SVG
  reference chains, Hunspell 1.6.1, StorageManager, `defaultParagraphSeparator` and
  `::cue` ported; eight rows that no v56 batch took up are recorded here as moved
  to 57 (`../bluefox57-audit-2026-11-15/PLAN.md` §4.2); the native checks (1161312,
  1364648, 1359844) and the untested v55 changes were not run in v56 and are moved
  to 57; the other rows are in "Moved to Firefox 57 or later".
- Reviews: every batch has a read-only source review: `REVIEW-batch1-3.md`,
  `REVIEW-batch4-5.md`, `REVIEW-batch6-7.md`, `REVIEW-batch8-9.md`,
  `REVIEW-batch10.md`, `REVIEW-svg-guard.md`, `REVIEW-hardening.md`,
  `REVIEW-hunspell.md`, `REVIEW-versioning.md`, `REVIEW-fragments.md`,
  `REVIEW-requester.md`, `REVIEW-t8.md`, `REVIEW-video.md`; the video work after
  rc11 in `REVIEW-overlay-default.md`, `REVIEW-overlay-push.md` and
  `REVIEW-highfps.md` (rc16, the rc17 re-review and the rc18 review); the three 57-advisory
  commits in `../bluefox57-audit-2026-11-15/REVIEW-sec3.md`; WebGL in
  `../bluefox-webgl-2026-11-14/REVIEW*.md` (to `REVIEW-14-rc10.md`). Batches 6 to 10
  were reviewed under the hashes of the port clone (`bluefox56-port`); their picks
  onto this branch have the same patch IDs (`t9-integration.md`). Eleven engine
  commits and one application commit are in the scope of no review file: the
  script-observer fix `a6d50634ae`, the ENXIO commit `43565cedea`, the row trim
  `2b8175e4fb`; the WebGL commits `a6335d0cf3` (rc2), `80710899ae` (rc4), `f823e589d8`
  (rc5), `7f6ce810f0` (rc7) and `cd2353305f` (rc11), the last four described in
  `DESIGN.md` §31-§34 only; and after rc11 `7062672fc8` (rc13; REVIEW-overlay-push names
  it only as the parent of its scope), `cf6e4e168a` (fixes REVIEW-overlay-push M1, L1),
  `c22d9cf282` (fixes REVIEW-highfps L4) and the application commit `54b1991` (fixes
  REVIEW-overlay-default H1). Those four were reviewed afterwards
  (`REVIEW-rc13-rc19-unreviewed.md`): `cf6e4e168a`, `c22d9cf282` and `54b1991` no defects;
  `7062672fc8` one Medium regression (M1: a refused plane re-create latched the overlay off
  for the window's life), fixed in rc20 (`18384697df`). The same file reviews that fix
  (no defect beyond one Low, L1: a refusal without an error code still latched), and
  rc21 (`8e28d190a4`) fixes L1; `8e28d190a4` itself is in no review file.

Test builds, both lanes (e5500 and G4). All engine tips are on `bluefox56`:

| Build | Engine tip | App tip | Content beyond the previous build |
| --- | --- | --- | --- |
| t1 | `2dec397c6c` | `2993315` | batches 1-3: 49 security commits |
| t2 | `c9a733f844` | `645c4be` | SVG reference-chain guard, MediaCache range checks, Hunspell 1.6.1, version 56.0 |
| t3 | `0605df903f` | `187b1c5` | `-moz-element()` and nested SVG image depth limits, MediaCache offset checks, clip-path bbox guard, 52.9.0 add-ons, user-agent default; not run on any machine |
| t4 | `72a37a60c5` | `187b1c5` | Hunspell review fixes D1-D5 |
| t5 | `f85fde8ffa` | `187b1c5` | box-decoration-break fragments, spell-check underline values; X5000 only |
| t6 | `35fa59f628` | `187b1c5` | fragment follow-ups, LookAndFeel system colours, batches 4 and 5 |
| t7 | `9ae2262e20` | `8e7e51f` | DOS requesters off, path guard |
| t8 | `1cb915c12a` | `22d153c` | Skia GPU padded rows, nested SVG images, typed-array sorts, 4096 mmap slots, soft LookAndFeel shadows; requesters on by default, path guard opt-in |
| t9 | `f8acd78d6a` | `22d153c` | batches 6-10 (113 commits), per-frame video repaint (3), review fixes (10); G4 only, no X5000 browser run |
| rc1 | `d2767e453e` | `f9c92ea` | bugs 1383019, 1399540, 1407375; WebGL (off) and its bookmark folder |
| rc2 | `a6335d0cf3` | `f9c92ea` | script-observer fix, ENXIO error page, WebGL padded-row repack |
| rc3 | `2b8175e4fb` | `f9c92ea` | Skia GPU: CPU row trim only for `glTexImage2D` with data |
| rc4 | `80710899ae` | `f9c92ea` | WebGL: R500 varying rule |
| rc5 | `f823e589d8` | `f9c92ea` | WebGL: the rule counts every interpolated input |
| rc6 | `9e2f97743d` | `f9c92ea` | WebGL: unread fragment varyings stripped on R500 |
| rc7 | `7f6ce810f0` | `f9c92ea` | WebGL: REVIEW-11 fixes to the strip |
| rc8 | `8f3fdac98f` | `f9c92ea` | WebGL: the refusal steps aside while TinyGLR500Fix runs |
| rc9 | `c8fc56a30f` | `f9c92ea` | WebGL: keep-alive term on R500 |
| rc10 | `5e269a8eca` | `f9c92ea` | WebGL: REVIEW-13 fixes; not run on any machine |
| rc11 | `cd2353305f` | `f9c92ea` | WebGL: a link that fails with the keep-alive term is retried without it |
| rc12 | `e2456fe063` | `f9c92ea` | video overlay on by default; plane row padding repeats the edge pixel; not run on any machine |
| rc13 | `7062672fc8` | `54b1991` | REVIEW-overlay-default fixes: YouTube sheet follows the default, pref declared, plane freed with its video; repeat frames not re-copied |
| rc14 | `5c533fae0b` | `54b1991` | new video frames pushed straight to the overlay plane; not run on any machine |
| rc15 | `cf6e4e168a` | `54b1991` | REVIEW-overlay-push fixes: plane live only after a present covering its whole rect |
| rc16 | `b8c76b49b9` | `2b50e2a` | high frame rates: YouTube 30 fps cap on one core, step-down, late frames shown, non-reference and loop-filter skips |
| rc17 | `1c28d4c529` | `d174e97` | REVIEW-highfps fixes M1, M2, L1-L3 |
| rc18 | `0b042fa9d0` | `c78460a` | late skip lands on the late key frame, R1, step-down grace and sustained rule; not run on any machine |
| rc19 | `c22d9cf282` | `c78460a` | late-skip target reset on every demuxer reset (REVIEW-highfps L4) |
| rc20 | `18384697df` | `c78460a` | a plane create refused for lack of memory is retried after 1 s (REVIEW-rc13-rc19-unreviewed M1); not run on any machine |
| rc21 | `8e28d190a4` | `c78460a` | a plane create refused without an error code is retried too (L1 of the rc20 fix review) |
| rc22 | `8e28d190a4` | `a96eec4` | YouTube step-down grace 30 s after start, seek and pause (owner: "Yes, 30 s grace") |
| rc23 | `5bfff7f7bd` | `a96eec4` | IDN script table searched in full (`6b6c2d2fc4`, from v57 `7555fbc828`) and network.IDN.restriction_profile "high" (`d6e4ae8f5a`, bug 1399939, from v57); host check `5bfff7f7bd`. Released as v56 |

BuildIDs (e5500 / g4, from each package's `application.ini`): t1 20261115111343 /
20261115111717, t9 20261115160548 / 20261115161111, rc1 20261115172631 /
20261115172817, rc2 20261115190603 / 20261115190646, rc3 20261116075841 /
20261116075927, rc11 20261116172435 / 20261116172506, rc12 20261116190001 /
20261116190031, rc13 20261116191437 / 20261116191507, rc14 20261116195935 /
20261116200030, rc15 20261116201358 / 20261116201427, rc16 20261116204110, rc17
20261116210152, rc18 20261116214651 and rc19 20261117053433 (both lanes), rc20
20261117071350 / 20261117071525, rc21 20261117071927 / 20261117072012; the others
are in
`builds/<name>/README.txt`. A first t8 (engine `211b6583b8`, requesters off by
default) was superseded before it was deployed. p13 and p14 (WebGL-series builds of
2026-11-15, BuildIDs 20261115162240 e5500 and 20261115164644 g4) are not in
`builds/`; their engine tips, `b35068bb8a` (p13) and `cc2fa9d40d` (p14), are on the
WebGL branch, not on `bluefox56` (`../bluefox-webgl-2026-11-14/DESIGN.md` §28, §29).

### Audit ledger

One table per audit area, one line per engine commit, in commit order. "(S)" marks a
bug that is also in the audit's security table; "(L)" marks a row the audit listed as
larger and that was ported anyway; "(C)" marks a row the v55 section moved to 56;
"(X)" marks a bug that is not an audit row but a prerequisite or companion named in
the commit message, or (1378518) a row the audit classed as not relevant and
`REVIEW-batch1-3.md` showed to be needed. Rows are filed under the area the audit
assigned (`classification.tsv`); carried rows under the area of their code. The
row counts in each heading follow the audit's areas. Adaptations and parts not taken
are stated in the commit messages and the batch notes (`batch4-5.md`, `batch6-7.md`,
`batch8-9.md`, `batch10.md`).

#### JavaScript and XPConnect

29 audit rows: 26 do now, 1 larger, 2 skip. Ported: 23 rows in 24 commits.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1355016 (S) | js: IsConstructor intrinsic checks the target of a cross-compartment wrapper | `8883573758` |
| 1385112 (S) | js: TokenStream::skipChars takes a 32-bit count (CVE-2017-7811 class; also fixes bug 1383951) | `67bb5809bc` |
| 1307633 (S) | js: XDRScript does not free script data it never allocated when decoding runs out of memory | `52d27e2119` |
| 1308193 (S) | ion: IonBuilder::computeHeapType no longer keeps a pointer to a stack TypeSet across loop iterations | `12dd71df9f` |
| 1375177 (S) | js: the regexp interpreter reports out-of-memory when it cannot allocate its registers | `81b3fea570` |
| 1375436 (S) | js: an async function does not reject its promise for an uncatchable failure | `f98cee9deb` |
| 1368360 (S) | js: the iterated expression of for-of/for-in gets its own TDZ check cache | `cf1f8a49fc` |
| 1169746 (S) | jit: ICCall_Native reads the callee of a spread construct call from the right stack slot | `d9d49747ef` |
| 1376547 (S) | jit: JIT call paths throw when a class constructor is called without new | `7a0717254b` |
| 1380961 (S) | ion: Ion does not specialise arithmetic on an operand whose type set is empty | `18e00c9b41` |
| 1385803 (S) | ion: MFromCodePoint is cloneable and no longer claims to call | `febb450986` |
| 1381461 (S) | ion: part 1: PropertyReadNeedsTypeBarrier starts at the receiver, not at its prototype | `9a327229b2` |
| 1381461 (S) | ion: part 2: remove the similar-objects heuristic from PropertyReadNeedsTypeBarrier | `6a0a63614c` |
| 1385428 (S) | js: no asm.js compilation for a "use asm" function that is a getter or setter | `647819271e` |
| 1371119 (S) | xpconnect: the script watchdog's pref observers are removed when the XPCJSContext is destroyed | `2c8077345a` |
| 1371234 (S) (L) | gc: deleting a GC-managed object while the nursery is full no longer crashes (local form) | `e2b9a3ada4` |
| 1330373 | js: incremental bytecode encoding records a delazified function after its lazy script is attached | `79db2c8f5d` |
| 1374462 | js: super.x and super[x] pass a primitive \|this\| to getters unboxed | `a54a2bef5c` |
| 1375446 | js: Disassemble1 reports failure when the final newline cannot be appended | `709ef389b1` |
| 1379717 | js: fn.caller and fn.arguments throw for every function that is not a sloppy plain function | `65bc708150` |
| 1381275 | js: "is not a constructor" from Promise.resolve/reject/race/all names the right value | `4e6db63bab` |
| 1381466 | js: %TypedArray%.prototype.sort throws a TypeError for a comparator that is neither undefined nor callable | `c8ec439b1e` |
| 1381474 | js: typed-array sort detects a detached buffer through the array's current length | `87106adf62` |
| 1383591 | ion: Ion's out-of-line store-to-hole path uses the strictness of the instruction's own block | `9b1941cf61` |

#### DOM

32 audit rows: 28 do now, 1 larger, 3 skip. Ported: 26 rows in 26 commits; 1372371
already present, its two tests added in 1 commit (`bb93ae7a4b`); carried
from v55: 10 bugs in 13 commits (autocomplete, DOMMatrix, StorageManager with pref
`dom.storageManager.enabled` false).

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1334582 (S) | animation: an animation's current iteration is not computed by converting an out-of-range double to uint64_t | `c5ffc79162` |
| 1370737 (S) | dom: the plain-text serializer's preformat stack is driven by the encoder for every element, visible or not | `6b114f688b` |
| 1379842 (S) | dom: a link dragged out of a <browser> is checked against the content principal (CVE-2017-7812) | `f191cc2753` |
| 1379949 (S) | dom: EventStateManager holds a strong reference to the over/out elements wrapper while it dispatches | `e11011a214` |
| 1382568 (S) | dom: innerText does not resolve styles in a pres shell that has not been initialised | `81c5a1c676` |
| 1385092 (S) | webvtt: TextTrackManager does not use the WebVTT parser wrapper after it was cleared at shutdown | `79cb1b5b22` |
| 1392202 (S) | websocket: the WebSocket constructor stops walking openers when the opener has the same top window | `a6e1d0d330` |
| 1397702 (S) | storage: the DOM storage observer's sink list tolerates removal while it is being notified | `4a5a35b705` |
| 1036659 | dom: CallbackObject drops its JS holder in the destructor, not when it is unlinked | `2b69db79d3` |
| 1346767 | xhr: no upload progress events when the upload listeners were added after send() | `6536adb854` |
| 1377101 | xhr: XHR stops reading when it cannot store the response data | `6b9f7cf324` |
| 1370819 | xhr: a synchronous XHR fires its events after the request has finished, not inside the nested event loop | `582ebaae6c` |
| 1366361 | dom: form.action and formAction return the document's URL when the attribute is missing or empty | `644b131373` |
| 1367309 | cache: DOM Cache tells the QuotaManager when it deletes files | `82e8ab425f` |
| 1368489 | webvtt: WebVTT cue events with the same time are fired in text track cue order | `0cb6f89d1d` |
| 1372371 | dom: tests for the enumerability of window properties (no code change needed) | `bb93ae7a4b` |
| 1375484 | dom: scrolling the selection into view happens in the refresh driver tick | `80bae929b4` |
| 1375741 | dom: applying the default checked state does not mark and unmark the whole radio group as changed | `a4cf4e4ddc` |
| 1376130 | dom: no pageshow/pagehide events and page-shown/hidden notifications for SVG documents used as images | `c09df7d7f6` |
| 1376509 | media: HTMLMediaElement.playbackRate is clamped to 1/16..16 instead of 0.25..5 | `d46d7d7c96` |
| 1377772 | url: URL.searchParams reflects the query of URLs that are not nsIURL (mailto:, data:, about: ...) | `434d883842` |
| 1379113 | url: URLSearchParams.delete() of a name that is not present still updates the URL | `775796fe0f` |
| 1378586 | dom: setInterval is clamped to 4 ms only from its fifth repetition, like nested setTimeout | `ee0b2bbf7d` |
| 1378985 | dom: DOMException.prototype.message and .name are ordinary accessors (no [LenientThis]) | `2281642c35` |
| 1370550 | dom: onwheel is a member of GlobalEventHandlers | `35fa59f628` |
| 1392755 | quota: the QuotaManager IO thread is an ordinary thread, not a LazyIdleThread | `f13c75059d` |
| 1372369 (L) | dom: an invalid date typed into a date box sets validity.badInput (pref dom.forms.datetime.bad-input, off) | `d441f94a3f` |
| 1347426 (C) | dom: the autocomplete attribute accepts a section-* token | `15cd077200` |
| 1340477 (C) | dom: the autocomplete serializer knows every spec field name and which ones autofill lacks | `a428755e20` |
| 1276186 (C) | dom: DOMMatrix.toString() and the accessible caret style never use a locale decimal separator | `c659c52065` |
| 1298329 (C) | quota: part 0: OriginInfo records whether an origin is persisted | `2950ce53b4` |
| 1339081 (X) | quota: part 4: nsIQuotaRequest has a result attribute | `d83da36ae4` |
| 1298329 (C) | quota: part 1: the quota manager can persist an origin and tell whether it is persisted | `d43b31f10c` |
| 1372116 (X) | quota: part 1: persist() on an origin without a directory creates its OriginInfo when temporary storage is initialized | `18fabb8abf` |
| 1286717 (C) | quota: part 1: StorageManager.persisted() and persist() (pref dom.storageManager.enabled, off) | `18ec33ca04` |
| 1268804 (C) | dom: part 1: StorageManager is exposed in secure contexts only | `cd4a1a5a5b` |
| 1286717 (C) | quota: part 4: persist() in a private window does not prompt | `82e41fefc9` |
| 1348874 (C) | quota: StorageManager methods reject with a TypeError for an opaque origin | `12bc79b9ef` |
| 1358767 (C) | quota: PersistentStoragePermissionRequest is cycle collected | `bc432577e7` |
| 1298329 (C) | quota: part 2: xpcshell test for persist() and persisted() of the quota manager | `e8bb28acfd` |

#### Layout and CSS

28 audit rows: 26 do now, 1 larger, 1 skip. Ported: 24 rows in 34 commits; carried
from v55 or companions: 7 bugs in 18 commits (SVG reference chains, `::cue`,
`font-size: larger/smaller`, mask layer offset, 1365831). The print hardening set
(1376693, 1382118, 1391645) is filed here with its code; printing itself does not
work.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1324499 (S) | layout: measuring a document's content size no longer resets its scroll position | `3e0b1f2ac9` |
| 1319407 | layout: clip-path and mask apply to each fragment of a box-decoration-break:clone element | `cf48249a49` |
| 1385745 (S) | svg: only clip-path and mask units use the current fragment's box for box-decoration-break:clone | `836f5d7206` |
| 1385239 (S) | svg: a filtered element is painted at the right place when its transform is not a pure scale | `2dec397c6c` |
| 1349388 (C) | svg: part 1: AutoReferenceLimiter reports long reference chains and reference loops to the console | `3867c35f26` |
| 1349388 (C) | svg: part 2: AutoReferenceLimiter cannot be used as a temporary | `dd2854f1db` |
| 1349388 (C) | svg: part 3: AutoReferenceLimiter gets a default maximum reference chain length of 10 | `affdf3706c` |
| 1349388 (C) | svg: parts 4 and 5: AutoReferenceChainGuard guards against reference loops and long chains with one instance | `082bd07b04` |
| 1392235 (C) | svg: parts 1 and 2: AutoReferenceChainGuard flags the guarded frame as in use and leaves state alone when it breaks a chain | `909a742a49` |
| 1349477 (C) | svg: part 1: nsSVGFilterFrame uses AutoReferenceChainGuard | `f8de863b8e` |
| 1349477 (C) | svg: part 2: nsSVGGradientFrame uses AutoReferenceChainGuard | `edbbc0d18b` |
| 1349477 (C) | svg: part 3: nsSVGPatternFrame uses AutoReferenceChainGuard | `6fde1b4ece` |
| 1349477 (C) | svg: part 4: nsSVGMaskFrame uses AutoReferenceChainGuard | `7bdf77a7e5` |
| 1349477 (C) | svg: crashtests for long SVG reference chains and reference loops | `b3a6007d0d` |
| 1349388 (C) | svg: fixup: AutoReferenceChainGuard::Reference uses [[nodiscard]] | `b02c624ace` |
| 1376693 (S) | layout: a print engine cannot be deleted or half-initialised while Print() or PrintPreview() runs | `4f79019435` |
| 1382118 (S) | layout: nsPrintEngine::AfterNetworkPrint does nothing after the engine was destroyed | `e139fe5b13` |
| 1391645 (S) | layout: printing single frames of a frameset is not refused by the bug 1376693 check | `6c82ef8cae` |
| 1326686 | layout: a smooth scroll starts at the current time, not at the last refresh tick | `dd8d0d9a05` |
| 1359834 | layout: changing shape-outside on a float re-wraps the text beside it | `716cff6fc4` |
| 1364260 | css: @supports needs no white space between ")" and and/or, or after not/and/or | `5d3c22e373` |
| 1368094 | layout: an arrow panel that was slid at the screen edge stays slid when its window moves or resizes | `4e42e35d50` |
| 1369488 | layout: popups anchored inside a deck page are repositioned when the deck switches page | `96eaabbdc8` |
| 1382918 | layout: a popup's view is not resized beyond the popup's minimum and maximum size | `b7d86af945` |
| 1372488 | css: @counter-style cannot redefine 'disc' | `8bf5cdf826` |
| 1373232 | layout: focus-ring width, box-shadow spread and inset-shadow border sizes keep their fraction of a device pixel | `54e9ea74b7` |
| 1374564 | css: animated text-shadow and drop-shadow() values serialise without a spread length | `42819e3359` |
| 1379334 | layout: a XUL scroll box that gains a horizontal scrollbar also gets the vertical one it then needs | `a50360b63f` |
| 1380258 | layout: a CSS animation on ::before/::after stops when the pseudo-element goes away | `f30830f5f2` |
| 1380521 | layout: a list box whose rows are 0 high at first is laid out again when the row height changes | `74ebed474f` |
| 1381083 | css: getComputedStyle() inside a ::first-line/::first-letter keeps giving used values | `41f85a6677` |
| 1383662 | layout: TextZoomChange is only sent to chrome when the text zoom really changed | `1d8bb60538` |
| 1387059 | layout: hit testing through a perspective item asks the transformed frame whether it extends the 3D context | `4fb9d1a416` |
| 667079 | layout: an inner table uses the containing block of its wrapper, so percentage heights of positioned and quirks-mode tables resolve | `28ecd161c9` |
| 1308876 (L) | layout: lines whose reflow is abandoned for page-break-inside:avoid are marked dirty | `1a457e04e1` |
| 1308876 (L) | layout: a block stops reflowing lines once it decides to retry on the next page | `2979b65970` |
| 1308876 (L) | layout: remove a block assertion that non-dirty resize reflows trip | `4257e690ae` |
| 1308876 (L) | layout: a column set reflows a clean column that no longer fits a smaller block size | `7a109e3acd` |
| 1308876 (L) | layout: a column set with column-fill:auto reflows all columns when its block size changes | `e2f20efb9f` |
| 1308876 (L) | layout: a paginated table always reflows all of its parts | `1d20fed3ce` |
| 1308876 (L) | layout: a paginated table does not start a special block-size reflow from a stale relative-size flag | `fc8b1adeff` |
| 1308876 (L) | layout: children are marked dirty once, when the parent's reflow starts | `c8e5042c62` |
| 1308876 (L) | layout: column groups still do not inherit the table's dirty bit | `11a2231e66` |
| 1308876 (L) | layout: crashtest with 37 nested inline-blocks that used to hang | `074f7dc54f` |
| 1318542 (C) | dom: an element created by script as a pseudo-element is flagged native anonymous when bound | `51cf45d2d5` |
| 1318542 (C) | webvtt: WebVTT cues are the ::cue pseudo-element (pref media.webvtt.pseudo.enabled, on) | `e589c1108e` |
| 1380521 | layout: remove an assertion that repeats the test around it | `a476822753` |
| 1361550 (C) | css: font-size: larger / smaller is the parent size times 1.2 (or divided by it) | `ba87f9aed6` |
| 1350663 (C) | layout: a cached CSS mask layer is not reused when the mask moved relative to it | `a883fb78de` |
| 1365831 (X) | svg: a non-display SVG container reflowed without NS_FRAME_IS_DIRTY leaves its text frames alone | `a42c358ab5` |
| 1318542 (C) | devtools: ::cue is in the DevTools list of pseudo-elements | `078edb4bb3` |
| 1361550 (C) | css: review follow-up: remove the declarations of FindNextSmallerFontSize and FindNextLargerFontSize | `f05f881784` |

#### Media

17 audit rows: 12 do now, 3 larger, 1 skip, 1 owner decision. Ported: 15 rows in 23
commits; one more bug (1378518) in 1 commit.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1360334 (S) | media: an audio driver in error state does not start a fallback driver when its successor is already scheduled (CVE-2017-7810 set) | `c8747c7603` |
| 1384243 (S) | media: MediaResourceIndex rejects negative and overflowing offsets | `9f74983762` |
| 1378518 (X) | media: MediaCache checks stream offsets before turning them into block indexes | `9df56792af` |
| 1335029 | webaudio: AudioContext.suspend()/close() complete when the graph runs on the fallback clock driver | `51e789ad2b` |
| 1347518 | media: an H.264 sample with a recovery-point SEI counts as a keyframe | `d516681ce6` |
| 1364866 | media: the MP3 demuxer's "bytes without a frame" limit depends on what it is looking for | `5a61b882bc` |
| 1372715 | webvtt: a WebVTT cue is no longer active at exactly its end time | `09d59ed0be` |
| 1373314 | media: "mp4a.40.02" and "mp4a.40.05" are accepted as AAC codec strings | `86587ba0f7` |
| 1374189 | media: the last video frame is drawn and counted before playback is reported as ended | `92085c0efb` |
| 1375922 | media: a video frame that is not due yet is handed over by timer, not at once | `24e5d082c1` |
| 1382557 | media: media.duration is finite when the file's metadata gives a duration, also without Content-Length | `2ed27355a5` |
| 1388660 | media: audio below -100 dBFS does not count as audible | `53e8898912` |
| 1389844 | media: MSE counts the next frame as buffered when currentTime is a hair before the buffered range | `9c2a199d76` |
| 1371188 (L) | media: the reader alone decides when video skips to the next key frame | `5d4463e2b4` |
| 1371188 (L) | media: the state machine no longer works out a skip-to-key-frame request | `456829a0fd` |
| 1371188 (L) | media: pref media.decoder.skip-to-next-key-frame.enabled (default true) | `9dc77c81ba` |
| 1378691 (L) | media: a video-only seek drops video up to the playback position | `c1c947d0bd` |
| 1378691 (L) | media: a video-only seek lets the reader skip to the next key frame | `2502669f81` |
| 1378691 (L) | media: each decoded video frame carries the time of the next key frame | `f82e03cc33` |
| 1378691 (L) | media: a video-only seek skips to a key frame the playback position is about to reach | `100f8842de` |
| 1380244 (L) | media: skip to the next key frame as soon as the playback position reaches it | `06c35b56cb` |
| 1380244 (L) | media: review follow-up: a video request without a time threshold never skips to a key frame | `f72d12b51c` |
| 1378691 (L) | media: review follow-up: a video-only seek decodes its first frame without a threshold and ends on a late key frame | `cbb5de0f88` |
| 1371188 (L) | media: review follow-up: the comment at LOW_VIDEO_FRAMES describes what the constant does now | `f1475c5052` |

#### Graphics, image and canvas

14 audit rows: 12 do now, 2 skip. Ported: 12 rows in 14 commits.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1305085 (S) | skia: Skia's SkScalerContextRec::computeMatrices never produces a zero text scale | `8d86f0dcf1` |
| 1322537 (S) | gfx: flattening a huge Bezier curve terminates | `53ea530b51` |
| 1379029 (S) | gfx: the box-blur buffer is owned by its draw target | `88ea846bcc` |
| 1380341 (S) | image: a document's private-browsing state falls back to its channel when the load group has no load context | `f1296ec244` |
| 1385409 (S) | ico: the ICO decoder ignores directory entries that are too small to contain an image | `3588ca2c4c` |
| 1397223 (S) | image: the image surface cache handles a failure to start tracking a surface | `2c35737a89` |
| 1360415 | canvas: canvas drawImage() smooths when it scales down, also with imageSmoothingEnabled = false | `6a042b5dfa` |
| 1325080 | image: the size of a data: URI image is known as soon as its data is in | `0c62149766` |
| 1364465 | gfx: a failed allocation in a font's shaped-word cache gives missing text, not an abort | `ea2cf9056b` |
| 1369904 | gfx: path bounds no longer include Bezier control points (SVG getBBox, stroked bounds) | `47795eac89` |
| 1388733 | image: an animated image resumes when its frames were discarded while it was still decoding | `8bd97f1769` |
| 1374548 | layers: the basic image layer paints the video frame that is due at paint time, not always the first queued one | `24492f67ba` |
| 1369904 | gfx: review follow-up: stroked bounds of a path that overflows when stroked are empty again | `9dd4f13b6a` |
| 1369904 | gfx: review follow-up: PathCairo::GetStrokedBounds gives empty bounds when they are not finite | `cbfafaa131` |

#### Networking

13 audit rows: 10 do now, 2 larger, 1 skip. Ported: 10 rows in 13 commits.
`network.standard-url.punycode-host` stays false, as in the 56 release; it is read
once when the first URL is made, before the profile is read, so only the `all.js`
default decides (`85ac6bc97f`).

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1377681 (S) | cache2: CacheFileInputStream::GetChunkIdx returns -1, not 4294967295, when the stream has no chunk | `301a06917d` |
| 1382178 (S) | http: nsHttpChannel checks mTransaction before asking whether the proxy CONNECT failed | `021da55d25` |
| 1374818 (S) | cookie: nsCookieService::AddCookieToList ignores a null cookie | `aa8c9b1a66` |
| 1351462 | http: a connection in the middle of an NTLM handshake is closed when its request is cancelled | `cfc9f2016b` |
| 1368080 | http2: cleaning up a pushed HTTP/2 stream only removes its own entry from the push cache | `25cd7431fb` |
| 1373582 | http: the HSTS / upgrade-insecure-requests upgrade is only tried for http: URIs | `0e70cecbfb` |
| 277367 | necko: opening a file output stream with PR_CREATE_FILE creates the missing parent directory | `723717bb3b` |
| 1385816 | necko: the parent directory created by a file stream open gets mode 0755 | `0fdb8b62e7` |
| 251428 | pac: PAC isInNet() returns false for a malformed pattern or mask | `17acf29726` |
| 945240 (L) | necko: URLs store an internationalized host as punycode; nsIURI.displayHost, displayHostPort, displaySpec | `200e5e97f7` |
| 945240 (L) | necko: review follow-up: network.standard-url.punycode-host is read once at start-up | `3ee016b42e` |
| 945240 (L) | necko: review follow-up: Read() validates the segments, getCommonBaseSpec() keeps one host form, a full-width percent sign stays malformed | `4446054725` |
| 945240 (L) | necko: review follow-up: say that network.standard-url.punycode-host is a build-time default a profile cannot change (review B10-1) | `85ac6bc97f` |

#### XPCOM, editor, storage, intl and other

26 audit rows (xpcom 1, editor 5, storage 5, parser 1, intl 2, other 12): 20 do now,
5 larger, 1 skip. Ported: 20 rows in 27 commits; carried from v55 or companions: 7
bugs in 15 commits (Hunspell 1.4.1 → 1.6.1; `defaultParagraphSeparator` with
`editor.defaultParagraphSeparator.enabled` false, and 1353695).

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1345015 (S) | editor: HTMLEditRules::PromoteRange leaves the range alone for text operations when an end point is not content | `565f0675bd` |
| 1375131 (S) | editor: editor loops over the selection's ranges work on a snapshot of the ranges | `70b89712ff` |
| 1381541 (S) | editor: queryCommandState/Value for the highlight colour handles a selection node without a parent | `4a60d7e68f` |
| 1388584 (S) | storage: a cloned storage connection re-attaches databases with the path bound as a parameter | `d55e455211` |
| 1389279 (S) | storage: the storage service keeps itself alive while it handles xpcom-shutdown-threads | `fa1af8192a` |
| 1381410 (S) | intl: nsStringBundle::FormatStringFromName reads the bundle under its monitor | `d5ddaf2dfd` |
| 1396290 (S) | xpcom: nsStringInputStream copies its data fallibly and reports out-of-memory | `c2f18ddae4` |
| 1363723 (S) | a11y: DocAccessible::MoveChild refuses an unacceptable child before it touches the aria-owns table (CVE-2017-7818) | `8ee775ca99` |
| 1376754 (S) | a11y: a dropped accessible hide event clears the hide-event-target flag of its accessible | `63ec5b324b` |
| 1380821 (S) | psm: no EV treatment for the UTN-USERFirst-Hardware root | `bab2b196fa` |
| 1380872 (S) | psm: no EV treatment for the CNNIC EV root | `f04a99f8b9` |
| 1318955 (C) | hunspell: Update Hunspell to 1.5.4 | `197f54865e` |
| 1326277 (C) | hunspell: Update Hunspell to 1.6.0 | `18c6ad2bf2` |
| 1350908 (C) | hunspell: Update Hunspell to 1.6.1 | `fe09c00b66` |
| 1371945 (S) (L) | storage: a storage statement cannot be finalized twice when its connection closes on another thread (core of the fix) | `44fb6acc0c` |
| 1291886 (S) (L) | psm: nsNSSComponent does not wait for other threads' NSS activity while it holds its mutex | `9c67f37736` |
| 1328865 | jar: a jar: URL with a fragment is split at the last "!/" before the "#" | `c0f777722b` |
| 1354641 | spellcheck: inline spell checking yields to the event loop after 1 ms (and at least 5 words) instead of 50 ms | `c7b5875633` |
| 1370754 | spellcheck: inline spell-check rounds run from the idle queue, at the latest after one second | `176931786b` |
| 1362858 | spellcheck: the inline spell checker skips the text of <script> and <style> elements | `0d48a87a0a` |
| 1375709 | psm: threads that ask for NSS during NSS shutdown are turned away instead of blocked | `227141c01f` |
| 1381702 | docshell: a forced reload stays a forced reload when the page is reloaded for a late charset declaration | `439da90311` |
| 1382866 | psm: changing certificate trust asks for the master password instead of failing silently | `de4db1fb59` |
| 1371945 (S) (L) | storage: the opener thread cannot step or prepare a statement once Close()/AsyncClose() has started | `7536615c60` |
| 1371945 (S) (L) | storage: the "connection is valid" assertions of Statement and AsyncStatement take no lock | `848b843439` |
| 1362858 | spellcheck: the spell checker's backward scan stops at real word boundaries (part 1) | `90b8b1e782` |
| 1354641 | spellcheck: review follow-up: a spell-check round is 15 ms and its budget includes the set-up | `a57d09e83b` |
| 1370754 | spellcheck: review follow-up: a spell-check resumption releases its payload once it has run | `d3e91ec386` |
| 1375709 | psm: review follow-up: NSS shutdown never deletes a user certificate from its token | `fb685f717d` |
| 1297414 (C) | editor: part 1: Shift+Enter in a plaintext HTML editor inserts a <br> (pref editor.defaultParagraphSeparator.enabled, off) | `eded8512d7` |
| 1297414 (C) | editor: part 2: document.execCommand("defaultParagraphSeparator") (pref off) | `10af751da2` |
| 1297414 (C) | editor: part 3: Enter in a <div> is handled like Enter in a <p> (pref off) | `faedade457` |
| 1297414 (C) | editor: part 4: formatBlock and Enter move non-editable nodes with their neighbours (pref off) | `5b5c5c92a7` |
| 1297414 (C) | editor: part 5: Enter in the editing host makes a <div> or <p> when that is the paragraph separator (pref off) | `f1718c69ff` |
| 1297414 (C) | editor: part 6: Enter at the end of a heading or in an empty list item makes a <div> when that is the separator (pref off) | `d09bd45e26` |
| 1297414 (C) | editor: part 7: the default paragraph separator is <div> (pref off) | `5121394b59` |
| 1353695 (C) | editor: Enter is not ignored on a line that only holds a <br> (pref off) | `74350fe4f5` |
| 1354060 (X) | editor: the <div> default of defaultParagraphSeparator is behind editor.use_div_for_default_newlines | `b98be42870` |
| 1357482 (X) | prefs: editor.use_div_for_default_newlines is false | `5466609e96` |
| 1297414 (C) | editor: tests for the defaultParagraphSeparator set and its pref | `b386640188` |
| 1354641 | spellcheck: review follow-up: the 15 ms of a spell-check round cover the checking only | `a8d3e680bd` |
| 1297414 (C) | editor: review follow-up: ApplyBlockStyle() fails for a detached node only with the master pref on (review B10-3) | `f8acd78d6a` |

#### Taken from the Firefox 57 advisories

Owner: "yes, take all three into v56" (2026-11-15); 1383019 "stays only if the stress
run passes on both lanes". Met with the accepted page `timer-accept.html` on both lanes:
QEMU G4 (`timer-accept/VERDICT.txt`, rc3: 10 min, 15.76 M timers fired, no failure, no
bad free) and the X5000 (`x5000-rc11/RESULTS.md` gate 4, rc11: 10 min, 11.50 M fired,
5.46 M cleared, no failure, free memory flat at 989–1064 MB, clean quit). The earlier
X5000 run of the old `timer-stress.html` on rc3 was stopped by the memory rule at +112 s
(`x5000-rc3/log.txt`); that page is no longer used. 1383019 is in rc11. Reviewed in `../bluefox57-audit-2026-11-15/REVIEW-sec3.md`.

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1383019 | xpcom: two threads can no longer free an nsTimer under each other when its last owner lets go while it fires | `a16b34a736` |
| 1407375 | dom: an element whose adoption is rolled back is told that its node info changed back | `d6f86cf3b9` |
| 1399540 | necko: one undecodable xn-- label no longer turns the whole displayed host into punycode | `a686edeea3` |
| 1383019 | xpcom: review follow-up: the timer comments say which race is left and that the assertion can be reached by correct callers (review D1, D2) | `5f8dc246b2` |
| 1383019 | xpcom: follow-up: drop the gtest Timers.ReleaseRacesWithFire (review D3) | `599d8858ac` |

#### Not ported

No engine code change for these audit rows. The reasons are the batch notes' rulings,
confirmed by the batch reviews.

| Bug | Audit area | Disposition |
| --- | --- | --- |
| 1374797 (S) | js | Not applicable: `JSRuntime::keepAtoms()` already includes `exclusiveThreadsPresent()`; the older, consistent logic (REVIEW-batch1-3) |
| 1390087 (S) | js | Not applicable: `Zone::isGCScheduled()` still tests `canCollect()`; upstream needed it only after 1374797 |
| 1379936 | js | Not applicable: Ion clones RegExp literals through a VM call; no inline template copy (batch4-5) |
| 1381408 | xpconnect | Skipped: the specification withdrew enumerable cross-origin properties in November 2017; this tree's behaviour is the later one (batch4-5) |
| 1345457 | dom | Skipped: later Gecko and the current XHR standard have the old condition again (batch4-5) |
| 1372371 | dom | Already present: the window enumerate hook resolves each name, so `Object.keys(window)` never had the fault; only the two mochitests added (`bb93ae7a4b`) |
| 1372207 | dom | Already present in another form: `ScriptLoader::MaybeTriggerBytecodeEncoding()` defers encoding after the load event (batch4-5) |
| 1383791 | layout | Already present: `nsReferencedElement::Reset()` returns before any request for a URL without a fragment (batch6-7) |
| 1384300 | layout | Not applicable: `SwapRefreshDrivers()` runs in content processes only (batch6-7) |
| 1384542 | layout | Not applicable: this tree resolves legacy `justify-items` lazily (batch6-7) |
| 1374591 | netwerk | Not applicable: `GetContentLength()` is not overridden for alt-data here (batch6-7) |
| 1377256 (S) | editor | Not applicable: no `manualNACProperty` in this tree (REVIEW-batch1-3) |
| 1386110 (S) | editor (L) | Not applicable: no ManualNAC, same base as 1377256 (batch4-5) |
| 1378683 | intl | Not applicable: `nsUnicodeNormalizer_ICU.cpp` does not exist; the table-based normaliser has no such loop (batch4-5) |
| 1319111 (S) | netwerk (L) | Moved to 57 with 1378760, 1380012, 1388192: 572 lines in 39 files; needs its own branch and the owner's ruling on `LOAD_REPLACE` (batch4-5) |
| 1355561, 1376202 | storage (L) | Moved to 57 with the `sharedDBMutex` part of 1371945 (DECISIONS, batches 4-5 and 6-7) |
| 1333641 | media (owner) | Skipped: not applicable (no speech synthesis voices on MorphOS); owner 2026-11-17 (`DECISIONS.md`, "Known issues for the v56 tag") |

Also left out on purpose, as partial ports: part 2 of 1372116 (changes an off-state
path for no behaviour), the test-infrastructure parts of 1286717 and 1268804, part 2
of 1371188 (parameter removal, no behaviour), the `UniquePtr` conversion of 1354641,
P3 of 1378586, the member cleanup of 1377101, the tripwire of 1383591, and the
`sharedDBMutex` scope of 1371945.

#### Skipped

The eleven rows the audit proposed to skip stay skipped, with the audit's reasons. The
owner-decision row 1333641 is skipped as not applicable (see "Not ported").

| Bug | Item | Reason |
| --- | --- | --- |
| 1384299 | Better `yield` syntax error text | Cosmetic |
| 1221148 | `blob:` URLs for `mozIJSSubScriptLoader` | Privileged front end, add-ons only |
| 1279218 | `HTMLSharedObjectElement` renamed, `<applet>` removed | Owner decision 5 of the audit: harmless, kept |
| 1367814 | Redirect check against the final channel URI | Only matters for custom protocol handlers |
| 1375816 | `Gamepad.displayId` | VR, pref-gated upstream |
| 1375825 | Cluster boundaries in `ContentEventHandler` | Needs a 12-file `PeekOffsetCharacter` refactor |
| 1330360 | One MediaStreamGraph per window | Architectural; low value in a single-process build |
| 1377252 | `RasterImage::IsUnlocked` | Small tweak, low value |
| 1378771 | Minimum painted layer width 8 | Row alignment risk on PPC, negligible gain |
| 1367551 | Cancel HTTP/2 pushes already in the cache | Performance only |
| 1266495 | `<isindex>` removed | Keep `<isindex>` (developer's recommendation, owner said go with the recommendations) |

Of the v55 rows carried to 56, two are skipped on the developer's recommendation
(DECISIONS, batches 8-9: "proceeding on the developer's recommendations unless the
owner says otherwise"): 1365782 (backed out of Firefox 55 upstream and in no
release) and 1232043 (VP8 encoder reconfiguration for MediaRecorder, low value).

#### Larger items and owner decisions

| Item | Bugs | Disposition |
| --- | --- | --- |
| JIT inline-cache (CacheIR) migration | 30 bugs from the 55 audit, 17 from the 56 audit | Developer's recommendation, owner said go with the recommendations: tag v56 without it; the milestone starts from the v56 tag |
| Skia m55 → m59 | 1340627, 1364774 | Standing decision: no import; 1305085 cherry-picked (`8d86f0dcf1`) |
| GC edges on deleting a GC-managed object | 1371234 | Ported in a local form (malloc fallback) instead of upstream's `ClearEdgesTracer` (developer's recommendation; owner: "keep going" after the recommendations were listed, DECISIONS, batches 4-5) |
| Storage thread safety | 1371945, 1355561, 1376202 | Core and two follow-up parts of 1371945 ported; the rest moved to 57 |
| NSS component locking | 1291886 | Ported in part: the two lock-order fixes (batch4-5) |
| Reflow dirty-bit rework | 1308876 (ten commits), with 1365831 | Ported. Developer's recommendation (DECISIONS, batches 8-9): keep only if the layout run is clean on both lanes, else revert as a set. Partial evidence: G4 (g4-p14: lwn.net and a 3000-row table identical after relayout, Wikipedia 1-5 px short, then the guest hung) and X5000 on p13, which contains the ten commits (`x5000-p13/log.txt`: window resized to 820 px, lwn 0 px differ, Wikipedia 2500 boxes equal, 26 px differ in one 12x12 icon). The layout-pull pages were not run. Kept (owner 2026-11-17, `DECISIONS.md`, "Known issues for the v56 tag"); X5000 layout check clean, G4 incomplete |
| Skip to the next key frame | 1371188, 1378691, 1380244 | Ported, adapted to `AccurateSeekTask`. Theora loses skip-to-key-frame, as in Firefox 56 (developer's recommendation, DECISIONS, batches 8-9) |
| Bad date input | 1372369 | Ported behind a local pref `dom.forms.datetime.bad-input`, false until a run (developer's recommendation, DECISIONS, batches 8-9) |
| Punycode hosts | 945240 | Ported with upstream's pref (developer's recommendation, owner said go with the recommendations); `network.standard-url.punycode-host` false, as the 56 release, until a URL-bar audit (developer's recommendation, DECISIONS, batches 8-9) |
| StorageManager `persist()` | 1286717, 1348874, 1358767, 1268804, 1298329, with 1339081 and 1372116 part 1 | Ported with `dom.storageManager.enabled` false (developer's recommendation, owner said go with the recommendations). The permission prompt 1309123 (application front end) and 1372116 part 2 moved to 57 |
| `defaultParagraphSeparator` | 1297414, 1353695, 1354060, 1357482 | Ported with `editor.defaultParagraphSeparator.enabled` false (developer's recommendation, owner said go with the recommendations) |
| `::cue` | 1318542 | Ported; `media.webvtt.pseudo.enabled` true |
| SVG reference chains | 1349388, 1392235, 1349477 | Ported, moved into the v56 security batch (developer's recommendation, owner said go with the recommendations); owner: "the proper upstream fix, not a local depth counter" |
| Hunspell | 1318955, 1326277, 1350908 | 1.4.1 → 1.6.1 (owner: "has to be done"), with local hardening; allocation hooks stay off (owner: "ok, leave it off") |
| Print hardening | 1376693, 1382118, 1391645 | Ported; printing is a separate milestone (developer's recommendation, owner said go with the recommendations) |
| EV roots, accessibility rows | 1380821, 1380872, 1363723, 1376754 | Ported (developer's recommendation, owner said go with the recommendations) |
| `<isindex>` | 1266495 | Kept (developer's recommendation, owner said go with the recommendations) |
| Typed-array sort | local | All three fixes taken, including sorting a copy with a comparator (owner: "take the sort fix") |
| DOS requesters | local | On by default; `MOZ_MORPHOS_DOS_REQUESTERS=0` turns them off (`1cb915c12a`) |
| WebGL | local | Merged into the v56 candidate, off by default, with the "WebGL examples" bookmark folder and its migration (owner, DECISIONS 2026-11-15: merged "as discussed", bookmarks folder on the owner's request) |
| Video overlay on by default | local | Owner (DECISIONS.md, "Owner decisions 2026-11-16/17"): "make overlay the default for video", "overlay is a winner, big one" (`2f9c07bd60`) |
| Frames pushed to the plane | local | Owner (DECISIONS.md): "Also push frames" (`5c533fae0b`) |
| High frame rates | local | Owner (DECISIONS.md): "Engine fixes too" (`07134e9cf5`, `4411467a17`, `b8c76b49b9`, with application commit `2b50e2a`) |
| TinyGLR500Fix (outside the browser) | - | Owner (DECISIONS.md): "Resident patch + report". The X5000 runs it from User-Startup; the TinyGL bug report is not sent |
| Firefox 57 advisories | 1383019, 1399540, 1407375 | Taken into v56 (owner: "yes, take all three into v56"); 1383019's condition met on both lanes, see above |

### Deviations from Firefox 56

Behaviour that differs from the Firefox 56 release on purpose, beyond the pref
values in the table above:

| Deviation | Bugs | Commit | Reason |
| --- | --- | --- | --- |
| A video request without a time threshold never skips to a key frame | 1380244 | `f72d12b51c` | A video starting at 0 began with a skip to its first key frame; Firefox 56 has the defect (REVIEW-batch8-9 finding 1) |
| A video-only seek decodes its first frame without a threshold and may end on a late key frame | 1378691 | `cbb5de0f88`, `91bbf07a25` | Lanes slower than real time chased the clock to end of stream; the rule applies only without random access information (REVIEW-batch8-9 finding 2, REVIEW-batch10 B10-2) |
| A spell-check round is 15 ms, not 1 ms, and its budget covers the checking only | 1354641 | `a57d09e83b`, `a8d3e680bd` | REVIEW-batch6-7 finding 2; REVIEW-batch8-9 finding 4 |
| NSS shutdown never deletes a user certificate from its token | 1375709 | `fb685f717d` | REVIEW-batch6-7 finding 3; a deleted certificate may stay if its object is alive at quit (developer's recommendation, DECISIONS, batches 8-9) |
| Stroked bounds of a path that overflows when stroked are empty | 1369904 | `9dd4f13b6a`, `cbfafaa131` | REVIEW-batch6-7 finding 6 (Skia, `9dd4f13b6a`) and REVIEW-batch8-9 finding 10 (Cairo, `cbfafaa131`); 1369904 itself is the sixth local Skia change (developer's recommendation, DECISIONS, batches 6-7) |
| `setInterval` clamping ported into `nsGlobalWindow` | 1378586 | `ee0b2bbf7d` | No `TimeoutManager` here |
| Float32Array sort works on the view, not from byte 0 of the buffer; NaNs sort last | local | `0a823a4119` | `JS-investigation.md` item 1; Firefox 56 has the defect |
| A typed-array sort with a comparator sorts a copy up to 2^20 elements | local | `2bc0f1b2de`, `44ef3a4f6b` | `JS-investigation.md` item 3, REVIEW-t8 D4; above 2^20 in place as before |
| A word the dictionary encoding cannot represent is misspelled | local | `72a37a60c5` | DECISIONS.md (2026-11-15, no owner quote) |
| The punycode pref cannot be set from a profile | 945240 | `3ee016b42e`, `85ac6bc97f` | Read before the profile; no re-read on purpose (REVIEW-batch10 B10-1) |

### Fixes from review and from testing

None of these comes from an audit row. "Review" names the review file; "test" names
the log that showed the problem; an investigation names its file.

| Fix | Commit | Source | Content |
| --- | --- | --- | --- |
| Pattern and marker nesting | `7924e0acba` | local, not upstream (commit message: nested pattern and marker paints are not bounded by 1349477); reviewed in REVIEW-svg-guard item 4 | `AutoReferenceChainGuard` limits nested pattern and marker painting |
| Platform build ID | `e93d5b739b` | test (v55 binaries carried an old platform build ID; commit message) | `nsAppRunner.o` is rebuilt when `buildid.h` changes |
| User-agent build date | `81a221394e` | follows `88fd24f` (BlueFox/56.0 application token; commit message) | The Basilisk compatibility token always carries the build date |
| Hunspell parsing | `98afc902e2` | host run of the 1.6.1 import under ASan/UBSan (commit message) | Malformed dictionaries are refused instead of read past their end |
| Hunspell byte order | `c9a733f844` | host check of the 1.6.1 import (commit message) | UTF-8 flags independent of byte order; over-long words skipped |
| `-moz-element()` depth | `24c5ce559e` | REVIEW-svg-guard finding 1 | Nesting of paint-server paints limited to 10 |
| Nested SVG images | `877b392f77` | REVIEW-svg-guard finding 1 | Nested SVG image drawing limited to 10 levels |
| MediaCache `Content-Range` | `7230b6c1f0` | REVIEW-svg-guard finding 4 | A start the cache cannot address is refused |
| Clip-path bbox loop | `1ca60323f3` | REVIEW-svg-guard finding 5 | `GetBBoxForClipPathFrame` guarded against reference loops |
| 52.9.0 add-ons | `d6d5a1b85b` | REVIEW-versioning finding 1 | Add-ons made for 52.9.0 stay compatible at 56.0 on the strict path |
| User-agent default | `63b16d9b91` | REVIEW-versioning finding 4 | The default Basilisk token date is kept when app-info gives none |
| MediaCache offsets | `0605df903f` | REVIEW-hardening finding 1 | Stream offsets limited to 2^38 bytes |
| Hunspell PHONE hash | `f981a1e694` | REVIEW-hunspell D1 | Initialised when the table is created |
| Hunspell NUL lines | `619ddd75c0` | REVIEW-hunspell D2 | A line ends at a NUL in `FileMgr::getline()` |
| Hunspell leak | `1362ac1f7a` | REVIEW-hunspell D3 | Hidden-capitalised flags freed when a long word is skipped |
| Hunspell abort | `a56c477170` | REVIEW-hunspell D4 | The SUGSWITHDOTS dot count is clamped |
| Hunspell encoder | `b702edc9c8`, `72a37a60c5` | REVIEW-hunspell D5 | Encoder reset per word; a word that does not convert is misspelled |
| Fragment mask origin | `ba44132fea` | REVIEW-svg-guard finding 2 | One user-space origin for mask and clip-path; basic shapes placed per fragment |
| Spell-check underline | `f85fde8ffa` | test (g4-t2, g4-t4: no underline painted) | LookAndFeel gives the underline colour, style and size |
| Clip-path reference box | `3d5251989e` | REVIEW-fragments | Collected in one pass instead of n² frame walks |
| Mask invalidation | `c126eeb21f` | REVIEW-fragments | A clone fragment's mask item is keyed on its own box |
| System colours | `947fe1621b` | REVIEW-fragments | Form-control and CSS2 system colours, context-menu offset, select-on-key-focus |
| DOS requesters and path guard | `de147be917`, `9ae2262e20` | REQUESTER-investigation, test (x5000-t4) | Requesters off, path guard logging non-paths (`de147be917`); bytes 0x80-0xff in a volume name are left to DOS (`9ae2262e20`) |
| Skia GPU padded rows | `b375a49990` | PAINT-investigation bug 1, test (g4-t1) | No unpack row length on MorphOS; rows trimmed on the CPU: no stripes on first paint |
| Nested SVG image repaint | `631c547562` | PAINT-investigation bug 2 | Invalidation bits cleared after an image document is painted |
| Float32Array sort | `0a823a4119` | JS-investigation item 1, test (x5000-t6) | Radix sort over the view's own elements; NaNs last |
| Sort with a comparator | `2bc0f1b2de` | JS-investigation item 3, owner | Sorts a copy; a throwing comparator changes nothing |
| mmap table | `ce60f34dd9` | JS-investigation item 2 | 4096 mmap slots instead of 512; GC heap limit 768 MB (448 MB since `9dc58e059f`) |
| Soft shadows | `ae2fc056fc` | not recorded | Soft shadow colours and a grey GrayText instead of the black shadow pen |
| Requester net | `151ff93415` | REVIEW-requester | `pr_WindowPtr` restored at exit, environment names guarded, fair log budget, bounded log wait |
| Path guard off by default | `211b6583b8` | test (x5000-t7: freeze at the first start) | Guard only with `MOZ_MORPHOS_PATH_GUARD=1`; no DosList access |
| Requesters on by default | `1cb915c12a` | test (x5000-t7) | Off only with `MOZ_MORPHOS_DOS_REQUESTERS=0` |
| Two comments | `4f5528f400` | REVIEW-batch4-5 finding 4 | Comments only |
| Video paint counter | `2fed59200e` | VIDEO-investigation | `mozPaintedFrames` counts frames painted by basic layers |
| Video repaint per frame | `8863969e67` | VIDEO-investigation | A video is repainted when its current frame changes, not on the 40 ms position update |
| Video repaint cap | `e9fe06b10c` | VIDEO-investigation | `media.morphos.min-repaint-interval-ms`, default 0 (off) |
| Frame due by time | `e503020136` | REVIEW-video V-D1 | A frame that becomes due by time alone repaints the video |
| Failed invalidate dispatch | `535782715b` | REVIEW-video V-D2 | Does not block later repaints |
| Heap limits | `9dc58e059f` | REVIEW-t8 T8-D1 | `javascript.options.mem.max` 448 MB, `dom.workers.options.mem.max` 128 MB |
| Last-ditch GC | `87aaeade55` | REVIEW-t8 T8-D2 | At most one futile LAST_DITCH GC per 30 s at the heap limit |
| Nursery | `d30aa4b472` | REVIEW-t8 T8-D3 | The nursery comes back after a major GC that brings the heap below its limit |
| Large comparator sorts | `44ef3a4f6b` | REVIEW-t8 T8-D4 | Arrays above 2^20 elements sorted in place |
| Path guard details | `a328b98355` | REVIEW-t8 T8-D5/D6 | No stale `IoErr()`, fair log budget, accurate `nsLocalFile` line |
| Late key frame | `91bbf07a25` | REVIEW-batch10 B10-2 | See "Deviations" |
| Script observer | `a6d50634ae` | test (x5000-rc1: `AN_BadFreeAddr` in DOM Worker; `badfree/log.txt`) | `CycleCollectedJSContext` becomes the thread's script observer only once its JS context exists; a worker whose `JS_NewContext` fails under memory exhaustion no longer leaves a dangling observer. An old bug, also in t6 |
| ENXIO | `43565cedea` | G4-findings-investigation F3 | A volume that is not mounted gives "File not found" instead of an empty tab |
| Skia GPU row trim | `2b8175e4fb` | test (x5000-rc2: default-lane video paints about 9 ms slower each than t6, 48.5 against 39.5 ms) | The CPU row trim of `b375a49990` only for `glTexImage2D` with data |

Application commits:

| Fix | App commit | Source | Content |
| --- | --- | --- | --- |
| Version 56.0 | `6798dda` | owner | Application and display version follow the release number |
| Configure on version change | `0b14045` | VERSIONING | A changed version file or branding `configure.sh` re-runs configure |
| User agent | `88fd24f` | VERSIONING | Ends in `Basilisk/<build date> BlueFox/56.0` |
| No compatibility window | `645c4be` | VERSIONING | `extensions.showMismatchUI` false on MorphOS |
| Version files only | `187b1c5` | REVIEW-versioning finding 5 | An exported `BASILISK_VERSION` no longer makes the version 52.9.x |
| Requesters off, path wrappers | `8e7e51f` | REQUESTER-investigation | `main()` turns requesters off; libnix path calls go through the guard |
| `getenv` through the guard | `19e471c` | REVIEW-requester | A variable name with ':' is a path |
| Wrappers report failures | `c6b0945` | test (x5000-t7) | The guard decides "unknown volume" after a failed call instead of asking the DosList |
| Comment | `22d153c` | follows `1cb915c12a` | Requesters are off only with `MOZ_MORPHOS_DOS_REQUESTERS=0` |
| WebGL examples folder | `ded4fef` | owner | Default bookmark folder "WebGL examples" (the jsfiddle sphere) |
| Folder for older profiles | `66bbdd3` | owner | Profiles from before 56 get the folder once (`_migrateUI` 46) |
| Folder description | `f9c92ea` | REVIEW-10 B1 | "Third-party demo page. Needs morphos.webgl.enabled." |
| Overlay sheet | `54b1991` | REVIEW-overlay-default H1 | The YouTube gradient sheet follows the overlay's default, so a default launch shows no dark bands over the plane |
| 30 fps cap and step-down | `2b50e2a` | VIDEO-720p-investigation | `powerfox.youtube.max-fps` (30 on one core, 0 elsewhere): `MediaSource.isTypeSupported` and `canPlayType` refuse `framerate=` above it on YouTube pages; `powerfox.youtube.auto-step-down` (true): one quality level down when more than half the frames drop over 5 s, at most once per 10 s, never below 360p |
| Rational framerate | `d174e97` | REVIEW-highfps L3 | `framerate=a/b` is read as the fraction |
| Step-down grace | `c78460a` | test (x5000-rc17: a step-down at every YouTube start) | 10 s grace after start, seek, new source, size change or its own step; more than 50 % dropped over 5 s, over its last 2 s and in all but one 1-s interval |

### Video overlay and high frame rates (after rc11)

The cgxvideo overlay plane carries the video by default from rc12; `MOZ_MORPHOS_OVERLAY=0`
(or `off`, `no`) or `morphos.video.overlay` false turns it off, read once per launch.
New prefs, engine (`all.js`) and application (`basilisk.js`):

| Pref | Default | Effect |
| --- | --- | --- |
| `morphos.video.overlay` | true | Video on the overlay plane |
| `media.morphos.show-late-frames` | true | An overloaded decoder shows its newest late frame instead of none |
| `media.morphos.skip-nonref-above-fps` | 30 | H.264 above this rate is decoded without its non-reference frames; 0 = never |
| `media.morphos.skip-loop-filter-above-height` | 480 | Video whose short side is above this is decoded without the loop filter except on key frames, unless `media.ffvpx.skip-loop-filter` sets a level; 0 = never |
| `powerfox.youtube.max-fps` | 0 (`powerfox-youtube.js` raises the default to 30 when `cpucount` ≤ 1) | YouTube renditions above this frame rate are refused; 0 = no limit |
| `powerfox.youtube.auto-step-down` | true | Step the YouTube quality down on lasting overload |

| Fix | Commit | Source | Content |
| --- | --- | --- | --- |
| Overlay on by default | `2f9c07bd60` | owner ("make overlay the default for video"); x5000-rc2 and x5000-rc11: overlay 27-28 paints/s against 13-16 on the default lane | `morphos.video.overlay`, off with `MOZ_MORPHOS_OVERLAY=0`; `overlay.log` only when the variable is set |
| Edge padding | `e2456fe063` | test (Mac rc11 install: 1-2 px strip at the right edge of 854-wide video, magenta or green by row; cause likely, not proven) | The plane's row padding repeats the edge pixel |
| Plane freed, repeats skipped | `7062672fc8` | REVIEW-overlay-default M1, L1; OVERLAY-speedups-morphos finding 1, OVERLAY-speedups-fable item 2 | The plane handle is deleted in the first paint that no layer owns it; the pref is declared; a frame the plane already shows is not copied again |
| Frames pushed to the plane | `5c533fae0b` | owner ("Also push frames"); OVERLAY-speedups-fable item 1 | A new frame goes straight to the live plane from `VideoFrameContainer`, without a window paint |
| Push liveness | `cf6e4e168a` | REVIEW-overlay-push M1, L1 | The plane goes live only after a present that covered its whole rect; a failed upload clears liveness |
| Late frames shown | `07134e9cf5` | VIDEO-720p-investigation; owner ("Engine fixes too") | `media.morphos.show-late-frames` |
| Non-reference skip | `4411467a17` | VIDEO-720p-investigation | `media.morphos.skip-nonref-above-fps` |
| Loop-filter skip | `b8c76b49b9` | VIDEO-720p-investigation | `media.morphos.skip-loop-filter-above-height` |
| Late frame counted dropped | `23a3ac4081` | REVIEW-highfps M2 | The late frame kept on screen counts as dropped, not presented |
| Short side | `a0c6d70dcc` | REVIEW-highfps L1 | The loop-filter test uses the short side; portrait 480p and 360p keep the filter |
| No overflow | `babd6b7c99` | REVIEW-highfps L2 | The skip-nonref rate test cannot overflow |
| NullData for skipped samples | `1c28d4c529` | REVIEW-highfps M1 | A sample whose slices are all skipped yields a NullData, so skip-to-key-frame reports no phantom drops |
| Late skip target | `620a94a2d4` | test (x5000-rc17: 720p60 picture frozen for about 5 s, +534 dropped in one second) | With show-late-frames a skip lands on the late key frame, not the next future one |
| Internal seek | `0b042fa9d0` | REVIEW-highfps R1 | A NullData at the head of the output never ends an internal seek |
| Skip target reset | `c22d9cf282` | REVIEW-highfps L4 | Every demuxer reset forgets the last late-skip target |
| Re-create after a memory refusal | `18384697df` | REVIEW-rc13-rc19-unreviewed M1 | A plane create refused with `VOERR_NOOVLMEMORY` or `VOERR_NOMEMORY` is retried no sooner than 1 s later instead of turning the overlay off for the window's life; frames in between take the CPU path; other refusals latch as before |
| Re-create after a refusal without a code | `8e28d190a4` | REVIEW-rc13-rc19-unreviewed, rc20 fix L1 | A refusal that leaves `VOA_Error` at `VOERR_OK` is retried the same way; named non-memory codes still latch |

### WebGL (off by default)

WebGL on TinyGL, pref `morphos.webgl.enabled` false. Design and reviews:
`../bluefox-webgl-2026-11-14/DESIGN.md` §27-§34 and `REVIEW*.md`. The 73 commits of
rc1 were picked from the WebGL clone; groups in commit order:

| Commits | Count | Content |
| --- | ---: | --- |
| `94f717c710`..`3368cefc08` | 9 | TinyGL `GLContext` provider; big-endian readback; TinyGL texture units and context limits (4 per principal, 8 in all); quirk layer from the X5000 probe; frames published without a swap; uniforms and attributes from the validators |
| `8206a72b66`..`e4e0e26c75` | 8 | Review C1, W1-W4, L1, L2, K2-K5: bounds, scissor, texture sizes, release at exit |
| `e05e54800c`..`a6c17ffa82` | 9 | Index widening, stencil and colour clears, front face in FBOs, big-endian uploads as RGBA (REVIEW-3 D1, D2, D4) |
| `1c6b991bc8`..`b693d63a6f` | 7 | Defensive quirk layer: stencil, mipmaps, `EXT_blend_minmax`, error latch, call trace, draw limit |
| `08f4816b8a`..`c7ed5dc7f0` | 6 | REVIEW-4: min filter, error latch, stencil test, back-face queries, trace |
| `2f038e0809`..`7afe39c353` | 5 | X5000 p4b: `glDrawArrays` with `first` > 0, constant attributes, re-attachment, time-stamped trace |
| `c396918cd9`..`8c8f7e2db9` | 3 | REVIEW-5: failed scratch uploads, index range, present lines |
| `64f47e19d9`..`06db1fcb91` | 4 | X5000 p5b/p5c: framebuffer during re-specification, attribute 0, vertex budget (REVIEW-6) |
| `3f06969a11`..`5a372d0c7b` | 5 | Upload budget, `morphos.webgl.budget-sync` (REVIEW-7, REVIEW-8) |
| `65cd69ffac`..`a3a8d4b808` | 7 | Large `glDrawArrays` through indices; oversized drawing buffer clamped and stretched (REVIEW-9) |
| `f99a837346`, `ba519c9339` | 2 | With the pref false the branch changes nothing (p12); stall watchdog and link-time refusal of shaders known to stall (p13) |
| `faf8e9d2b3`..`d2767e453e` | 8 | REVIEW-10 D1-D6, O1, O2: stall limit 1000 ms, no context restored after a stall |

After rc1:

| Commit | Build | Content |
| --- | --- | --- |
| `a6335d0cf3` | rc2 | Uploads with padded rows reach TinyGL as tight rows (`GL_UNPACK_ALIGNMENT` ignored by the driver) |
| `80710899ae` | rc4 | On R500 boards a fragment shader computing with more than one varying is refused at link (`morphos.webgl.max-arith-varyings` 1) |
| `f823e589d8` | rc5 | The rule counts every interpolated input the fragment shader reads |
| `9e2f97743d` | rc6 | On R500 fragment shaders lose the varyings they never read (DESIGN §32) |
| `7f6ce810f0` | rc7 | The strip keeps line numbers; the driver gets the whole text (REVIEW-11) |
| `8f3fdac98f` | rc8 | The varying refusal steps aside while TinyGLR500Fix runs (`morphos.webgl.trust-r500fix`, DESIGN §33) |
| `c8fc56a30f` | rc9 | On R500 a keep-alive term reads every declared fragment varying (`morphos.webgl.keep-varyings`, default true, DESIGN §34); owner (DECISIONS.md): "Yes, build rc9" |
| `5e269a8eca` | rc10 | The term gives way to the vertex shader and switches no program (REVIEW-13) |
| `cd2353305f` | rc11 | A link that fails with the term is retried without it (REVIEW-14 N1; N2 not fixed) |

### Web-visible behaviour changes

For users:

- The browser reports version 56.0 and the user agent ends in
  `Basilisk/<build date> BlueFox/56.0`; no add-on compatibility window after the
  version change, and add-ons made for 52.9.0 stay enabled (`6798dda`, `88fd24f`,
  `645c4be`, `d6d5a1b85b`).
- Spell checking uses Hunspell 1.6.1 and misspelled words get their red wavy
  underline; spell checking yields to typing in 15 ms rounds and skips `<script>` and
  `<style>` text (`fe09c00b66`, `f85fde8ffa`, `c7b5875633`, `a57d09e83b`,
  `0d48a87a0a`).
- Chrome colours: list and drop-down highlights, combobox faces, soft shadows and
  grey disabled text (`947fe1621b`, `ae2fc056fc`).
- No diagonal stripes on the first paint of filtered or masked content on the GPU
  lane; nested SVG images appear on a cold first draw (`b375a49990`, `631c547562`).
- Video is repainted when its frame changes, not only on the 40 ms position update;
  video decoding that falls behind skips to the next key frame (`8863969e67`,
  `5d4463e2b4` to `06c35b56cb`). WebVTT cues are `::cue`
  (`e589c1108e`).
- `file:///NoSuchVol:x` shows "File not found" after the DOS requester is cancelled
  (`43565cedea`). DOS requesters are
  still shown by default (`1cb915c12a`).
- Video plays on the overlay plane by default; new frames go to the plane without a
  window paint (X5000, 854x480 30 fps: 28.45 frames/s and 21 % main-task CPU on
  rc15, at 1.50 ms per push, against 27.06/s and 35.6 % for rc11's overlay lane, at
  8.03 ms per window paint) (`2f9c07bd60`, `5c533fae0b`).
- On a single-core machine YouTube offers no rendition above 30 fps (for the Big Buck
  Bunny 60 fps upload, 720p stays as 720p30 and 1080p60 is not listed). When more than half
  the frames drop for a lasting period, the player is stepped down one quality level
  and the Browser Console says so (`2b50e2a`, `c78460a`).
- An overloaded video shows its newest late frame instead of standing still; H.264
  above 30 fps is decoded without its non-reference frames, and video above 480p
  without the loop filter on non-key frames (`07134e9cf5`, `4411467a17`,
  `b8c76b49b9`).
- A "WebGL examples" bookmark folder is added once; WebGL itself stays off
  (`ded4fef`, `66bbdd3`).
- Sites chained to the UTN-USERFirst-Hardware or CNNIC EV roots are no longer shown
  as EV (`bab2b196fa`, `f04a99f8b9`). Dragging a link out of a `<browser>` is
  checked against the content principal (`f191cc2753`).

For site authors:

- `setInterval` is clamped to 4 ms only from its fifth repetition (`ee0b2bbf7d`);
  `HTMLMediaElement.playbackRate` accepts 1/16 to 16 (`d46d7d7c96`); `form.action`
  returns the document URL when missing or empty (`644b131373`); `onwheel` is in
  `GlobalEventHandlers` (`35fa59f628`); `DOMException` accessors without
  `[LenientThis]` (`2281642c35`); `URL.searchParams` for non-`nsIURL` URLs and
  `delete()` of a missing name (`434d883842`, `775796fe0f`).
- Synchronous XHR fires its events after the request (`582ebaae6c`); no upload
  progress events for listeners added after `send()` (`6536adb854`).
- `autocomplete` accepts `section-*` tokens (`15cd077200`); `DOMMatrix.toString()`
  never uses a locale decimal separator (`c659c52065`).
- JavaScript: `fn.caller`/`fn.arguments` throw for non-sloppy functions
  (`65bc708150`); `super.x` passes a primitive `this` unboxed (`a54a2bef5c`); typed-array
  `sort` throws for a non-callable comparator and leaves the array unchanged when the
  comparator throws (`c8ec439b1e`, `2bc0f1b2de`); class constructors called without
  `new` from JIT code throw (`7a0717254b`).
- CSS: `@supports` without white space around `and`/`or`/`not` (`5d3c22e373`);
  `@counter-style` cannot redefine `disc` (`8bf5cdf826`); `font-size: larger/smaller`
  is a 1.2 ratio (`ba87f9aed6`); dynamic `shape-outside` changes re-wrap text
  (`716cff6fc4`); percentage heights of inner tables (`28ecd161c9`); clip-path and
  mask per fragment of `box-decoration-break: clone` (`cf48249a49`, `ba44132fea`).
- Canvas `drawImage()` smooths when scaling down even with `imageSmoothingEnabled`
  false (`6a042b5dfa`); SVG `getBBox()` excludes Bezier control points
  (`47795eac89`).
- Media: `mp4a.40.02`/`mp4a.40.05` accepted (`86587ba0f7`); `duration` finite from
  metadata without Content-Length (`2ed27355a5`); a cue is not active at exactly its
  end time (`09d59ed0be`).
- Networking: PAC `isInNet()` false for malformed input (`17acf29726`); HSTS only for
  `http:` (`0e70cecbfb`); file output streams create a missing parent directory with
  mode 0755 (`723717bb3b`, `0fdb8b62e7`). `nsIURI` gains `displayHost`,
  `displayHostPort` and `displaySpec`; with the punycode pref false
  `new URL("http://ält.example.org/").host` still gives `ält.example.org`
  (`200e5e97f7`). One undecodable `xn--` label no longer turns the whole displayed
  host into punycode (`a686edeea3`).
- On YouTube pages on a single-core machine, `MediaSource.isTypeSupported` and
  `canPlayType` refuse a type whose `framerate=` is above 30 (`2b50e2a`, `d174e97`).
- Behind prefs that are off: `StorageManager.persist()`/`persisted()`,
  `defaultParagraphSeparator`, `validity.badInput` for an impossible date.

### Test record

No upstream test suite was run. Machines: X5000 (e5500 build, through the dev
bridge) and QEMU G4 on the desktop or the laptop (G4 build, on a clone of the disk
image). "PASS" and the figures are the testers' words from `x5000-*/log.txt`,
`g4-*/log.txt` or `RESULTS.md`, `badfree/log.txt`, `timer-accept/VERDICT.txt`,
`install-*/` and, for WebGL, `../bluefox-webgl-2026-11-14/x5000-*/`.

| Run | Lane | Build | Result |
| --- | --- | --- | --- |
| g4-t1 | QEMU G4 | t1 | Install 33/33. JS shell: 97 runs as expected. Check page 18 PASS 0 FAIL. Filtered and masked samples striped on the first paint of each session (3 of 3). html5test.co 477/588; TLS 1.3 and 1.2 only; click seek and K pass |
| g4-t2 | QEMU G4 | t2, v55 | First-paint stripes on v55 too. Full SVG reference-chain page killed the guest 2 of 2 (stack overflow in the `-moz-element` chain, TLSF wrong-size free). Upgrade from a v55 profile: no compatibility window, tabs, bookmarks and add-ons kept. No spell-check underline (v55 the same). html5test.co 477/588 |
| g4-t4 | QEMU G4 | t4 | Full SVG reference-chain page: no crash, `-moz-element` limit acts; one nested image fails on the first load of a session only. Spell: four ranges found, no underline painted |
| g4-t6 | QEMU G4 | t6 | JS shell 97/97. Check page 18/0; first-paint stripes still on five samples. Wavy underline painted under four words. LookAndFeel page 38/0 |
| g4-t7 | QEMU G4 | t7 | html5test.co 477/588. Save As to a missing volume: no requester, dialog stays open. GPU lane: the 94 px masked sample solid red; software lane clean |
| g4-t8 | QEMU G4 | t8 | JS shell 97/97; sort fixes pass; `sort_snans` fails (as x5000-t6). LookAndFeel 39/0; html5test.co 477/588. Padded-row and first-paint stripes gone; SVG reference chains pass on first load. 94 and 97 px masked samples solid red at some positions (GPU lane). The 7th start from one Shell rc=1; with Run 8 of 8 |
| g4-p14 | QEMU G4 | p14 (WebGL off), t8, v55 | JS shell 97/97; heap test ends at 688 MB, not at 448 MB. WebGL null as designed. html5test.co 477/588. "WebGL examples" once on fresh and upgraded profiles. Video painted/presented 0.995, dropped 0. Heap page: the page stops at the 448 MB limit but the chrome's JavaScript is out of memory too; Ctrl-Q and File > Quit fail, the close gadget ends it. One guest hang in a relayout script, cause not known |
| badfree | QEMU G4 | rc1, t9, t8, t6, rc2 | rc1, t9, t8 and t6 give TLSF wrong-size frees in DOM Worker within about 75-105 s on the timer stress page (old bug). rc2: 0. rc2 at memory exhaustion: worker `[unhandlable oom]` traps; Ctrl-Q without effect for 4.5 min |
| timer-accept | QEMU G4 | rc3, t9 | Bug 1383019 accepted: 10 min, 15.76 M fired, no FAIL, 0 TLSF lines, 0 exceptions; memory 570-689 MB (±50 MB target missed: worker-held creep freed when the workers end); media loop 10/10; Ctrl-Q rc 0. t9 (without the timer fix and without the script-observer fix `a6d50634ae`): OOM trap, bad free, never exited; the bad free is the script-observer bug (rc1, which has the timer fix, bad-frees too, badfree). X5000 not run here |
| g4-rc6 to g4-rc9 | QEMU G4 | rc5-rc9 | WebGL pages in each rule mode: PASS, no STALL; smoke run with WebGL off pass. The 7th launch from one guest script exits rc=1 (rc5 and rc6 alike) |
| g4-rc11 | QEMU G4 | rc11 | PASS, identical to rc9 in all three modes, no STALL; check page 18/0; 20 launches rc 0. The retry-without-term path was not triggered |
| x5000-t1 | X5000 | t1, v55 | JS shell 97/97. Install 33/33. Launch a: Wikipedia never finished, Socket Thread blocked, quit did not end the task; reset. v55 control: hang and an out-of-memory requester; reset. Second t1 launch: five Wikipedia loads clean. html5test.co 477/588 |
| x5000-t4 | X5000 | t4, v55 | SVG reference chains 49/50 on first load, 50/50 on reloads. html5test.co 477/588. YouTube: the main task raised "Please insert volume <8 garbage bytes>"; after Cancel, click seek, K and L pass. Upgrade from a v55 profile pass |
| x5000-t5 | X5000 | t5, v55 | Wavy underline painted. Fragment samples and reftests pass. Requester: 0 of 4 YouTube loads (v55 0 of 3) |
| x5000-t6 | X5000 | t6 | JS: batch 4/5 tests pass; `sort_snans` fails (byte order of the test); interpreter `sort_small` traps "[unhandlable oom]" (old shell too), reset. Browser: check page 18/0, LookAndFeel 38/0, html5test.co 477/588, click seek, K, L pass. Print preview does not open |
| x5000-t7 | X5000 | t7, t6 | The first t7 launch froze the machine at 15:49, before the window target existed; reset; t7 not run again. t6 three times clean; overlay 21.5 paints/s |
| x5000-t8 | X5000 | t8 | Four launches, none froze (default, `PATH_GUARD=1`, `DOS_REQUESTERS=0`, both). Padded rows clean; SVG reference chains 50/50; LookAndFeel 39/0; html5test.co 477/588; 8 YouTube loads without a requester |
| x5000-p13 | X5000 | p13, t8, t6 | 11 launches, none froze. Requester "Please insert volume ,"id"" once, about 4 min into playback. html5test.co 477/588; IDN display; upgrade pass. Default lane 13.3-16.2 paints/s, overlay 25.9/s. WebGL stall watchdog pass |
| x5000-rc1 | X5000 | rc1 | Timer stress page: `AN_BadFreeAddr` in DOM Worker throughout; after Ctrl-Q four Illegal Instruction alerts; machine froze 19:23-19:25. Cause found in QEMU (badfree) and fixed in rc2 |
| x5000-rc2 | X5000 | rc2, t6 | Regression gate passed: check page 18/0, SVG reference chains 50/50, html5test.co 477/588, upgrade from v55, `NoSuchVol:` gives a requester then "File not found". Machine died at 07:58 on YouTube (default GPU lane), 3-12 s after a click seek; not repeated in about 19 min of later playback. Start with `PATH_GUARD=1` and `DOS_REQUESTERS=0` froze at 08:39; run ended. Timer, requester and benchmark gates not run |
| x5000-rc3 | X5000 | rc3, v55, t6, t8, p13, rc1 | Regression launch clean. The second start of a profile on the default lane froze at start at 09:30; cold start; then 19 of 19 starts clean, three overlay→plain pairs among them. Timer stress stopped by the memory rule at +112 s. Far seeks missed in 7 of 10 rounds. Benchmark: see below |
| x5000 WebGL rc3-rc11 | X5000 | rc3 (x5000-p15), rc4, rc5, rc6, rc7 (r7P in x5000-rc6), rc8, rc9, rc11 | rc11 with TinyGLR500Fix stopped (`x5000-rc11/RESULTS.md`): all pages PASS, toon page and toon-shading draw (8-10 frames/s), jsfiddle sphere 43.6 frames/s, p18 cases PASS, 0 STALL, clean quits. With `max-arith-varyings` 0 (not the default) rc6 and rc7 crashed the machine on the full toon page |
| install-rc2 | Mac, desktop VM | rc2 | 33/33 on both; owner's profile on the Mac starts and quits (1.0 s, rc 0) |
| install-rc11 | Mac | rc11 | 33/33; BuildID 20261116172506 in about:support; Ctrl-Q rc 0. Later the same day, on the owner's request: `morphos.webgl.enabled` true in the owner's profile and `ENVARC:MOZ_MORPHOS_OVERLAY` 1 saved (`install-rc11/mac/log.txt`) |
| x5000-rc11 regression | X5000 | rc11 | All five gates PASS (`x5000-rc11/RESULTS.md`, 2026-11-16, TinyGLR500Fix resident): v55-profile upgrade and fresh profile (t1page 22/0, bf56check 18/0, html5test 477, ENXIO page, quit 2.3–2.6 s); 16 starts, no freeze, incl. starts right after overlay sessions; video 854x480: default lane 15.97 paints/s 41.2 ms, overlay 27.06/s 8.03 ms 0 dropped, seeks fine; timer-accept 10 min clean; benchmark equal to v55 (+0.0 to +0.2 %) |
| g4-rc13 | QEMU G4 (laptop) | rc13 | PASS: check page 18/0, probe done. Local 640x360 clip plays on the plane by default (picture and placement correct); with `MOZ_MORPHOS_OVERLAY=1` the `overlay.log` shows create, attach, about 30 frames/s and no veto (a default launch writes no log); the plane is created again after the tab returns; `MOZ_MORPHOS_OVERLAY=0` plays without a plane; WebGL pages equal to rc11. The page area around the plane is black (QEMU only) |
| x5000-rc13 | X5000 | rc13 | The warm reboot before the run hung in the firmware after its boot menu; the owner reset the machine. The default env is now the overlay lane: 27.60 paints/s, 7.38 ms per window paint, 34.1 % main-task CPU (rc11 overlay 27.06, 8.03 ms per window paint, 35.6 %); a click seek played on. The owner tried 720p by hand and saw it stutter and stop. `VIDEO-720p-investigation.md`: 720p60, decode-bound at 27-28 of 60 frames/s; the video did not stop: the picture stood still while the sound played to the end (currentTime = duration, no error). The owner saw the page around the video drawn correctly. Remaining steps moved to rc15 |
| g4-rc15 | QEMU G4 (laptop) | rc15, rc13 | PASS, no regression against rc13: clip 29.9 painted/s (rc13 29.5); 2045 pushes with 129 window paints, against 2070 paints with the plane off; tab away and back creates the plane again; WebGL pages equal |
| x5000-rc15 | X5000 | rc15 | Four launches, no start freeze. Default env: 28.45 frames/s pushed to the plane, 1.50 ms per push, 21.0 % main-task CPU (rc11 overlay lane 27.06/s, 8.03 ms per window paint, 35.6 %); `MOZ_MORPHOS_OVERLAY=0` equals rc11's default lane (17.88 paints/s, 40.12 ms, 58 %). Seek, pause (the frame stays), close and reopen (plane created again), the gradient sheet follows the overlay rule, `morphos.video.overlay` listed true. `video-paint.html` 0.909 FAIL, loaded next to a closing YouTube tab (rc17: PASS on its own). A frozen part under fading controls could not be judged without eyes on the screen |
| mac-rc16 | QEMU G4 (desktop, not the Mac) | rc16 | `powerfox.youtube.max-fps` works: hd1080 not listed, 720p plays as 720p30 (itag 136); with max-fps 0, 720p60 moves for 2.5 min. One step-down on clean 720p30 (rc16's counters were skewed). `show-late-frames` cannot be judged: QEMU decodes 720p60 in real time. QEMU only: spinner stalls of YouTube loads, one boot with streaks |
| x5000-rc17 | X5000 | rc17 | Four launches, no start freeze, no reset. On YouTube 720p60 is refused and 720p30 offered; 720p30 does not hold on one core and steps down to 480p ("115 of 161 frames dropped in 5.0 s"). 720p60 with max-fps 0: picture frozen about 5 s, +534 dropped in one second, step-down after 8 s. Every YouTube start stepped 480p down to 360p (page-start jank; fixed by `c78460a`). At 360p: 29.19 pushes/s, 0.83 ms per push, 17.7 %. `video-paint.html` PASS 0.987 (overlay), 0.965 (`MOZ_MORPHOS_OVERLAY=0`). Largest block 434 → 338 MB |
| x5000-rc19 | X5000 | rc19 | 480p30 default start: no step-down in the first 30 s; 28.69 pushes/s, 1.60 ms per push, 21.3 % main-task CPU; one step-down at +130 s, after the harness opened the Browser Console. 720p60 with max-fps 0: the picture moves, 12-16 painted/s most seconds, drops in bursts of at most +121, no +500 jump, step-down at 24 s, then 480p clean; back buffer never under one GOP. Background tab: picture back within 2 s, one +312 drop step. Seek back 10 s: no stall. Launch 3: the machine hung at 07:10 while a 480p YouTube load ran; the owner reset it. Two reruns with the serial log on: no hang; 720p30 plays as a lagging, moving picture and is stepped down after 22 s. Directly loaded embed: the click did not start playback (it hit the button's edge) |
| g4-rc19 | QEMU G4 (laptop) | rc19, rc15 | PASS, no regression against rc15: check page 18/0, probe done; clip 29.3 painted/s (rc15 29.9), 1888 pushes with 124 window paints (1902 paints with the plane off); `overlay.log` with `MOZ_MORPHOS_OVERLAY=1` as rc15; `MOZ_MORPHOS_OVERLAY=0` plays without a plane; WebGL logs identical to rc15, rates equal to rc15 run back to back in the same session |
| g4-rc21 | QEMU G4 (desktop) | rc21, rc15 | PASS for video and overlay: check page 18/0, probe done; clip 29.5 painted/s, 1986 pushes with 124 window paints; tab away and back and a relaunch create the plane again; `MOZ_MORPHOS_OVERLAY=0` PASS 0.977 on the second run (the first, at a host load average of about 16, 0.457). WebGL logs identical to rc15, but 4 of 9 runs of w07-w09 hit the 1 s stall guard while the desktop host was heavily loaded (rc15: 0 of 6 on the same host); the tester asks for a recheck on the X5000. The 1 s re-create retry was not exercised (no refusal) |
| x5000-rc21 regression | X5000 | rc21, v55 | All five gates PASS (`x5000-rc21/RESULTS.md`, two boots, both by the owner). Gate 1: v55-profile upgrade and fresh profile (t1page 22/0, bf56check 18/0, SVG chains 50/50, html5test 477/588, ENXIO page after one Cancel). Gate 2: 18 starts, 0 freezes, including starts right after overlay sessions and two YouTube launches in a row. Gate 3, 854x480: default lane 29.59 pushes/s, 1.44 ms per push, 19.8 % main-task CPU, 0 dropped; `MOZ_MORPHOS_OVERLAY=0` 17.24 paints/s, 40.64 ms per window paint, 57.3 %; with default prefs the step-down took 480p to 360p within 1-1.5 min of the load (Browser Console open). Gate 4: timer acceptance 10 min, 13.33 M fired, no FAIL, memory flat. Gate 5: see Benchmark |

Not tested, or not tested as intended:

- The G4 layout run for 1308876 (incomplete, g4-p14) and the layout-pull pages of
  REVIEW-batch8-9 finding 5. 1308876 is kept (owner 2026-11-17); the X5000 layout check
  was clean.
- `dom.forms.datetime.bad-input` true; the StorageManager and
  `defaultParagraphSeparator` pages with their prefs on.
- The spell-check word-boundary cases A and B of `pages/spell-loop.html` (typing by
  hand).
- The full regression gate ran on rc11 and on rc21 only; the X5000 runs of rc13,
  rc15, rc17 and rc19 tested video only. On rc21: WebGL on the X5000 (g4-rc21 asks
  for a recheck of the stall guard), the 1 s plane re-create retry (no refusal
  occurred in any run), playback of a directly loaded embed, the kevlar watch page
  (`?lite=0`) and a visual check of controls fading over the plane.
- rc10, rc12, rc14, rc18 and rc20 as builds; rc11's retry path in QEMU (no page
  triggers it). rc17 and rc18 on the G4 lane.
- The mochitests, xpcshell tests and gtests added by the batches; the full jit-test
  suite.
- The native checks carried from v55 (1161312, 1364648, 1359844) and the untested v55
  changes (slow-script prompt, held-button drag, `ece15e7`, the failure branch of
  `9770624704`, `97edf76`): not run in v56.
- The audit's "present but worth a native test" list. The feature probe page ran
  (g4-rc11 "PROBE done"); its comparison with v55: not recorded.
- The timer-precision check named in the v55 SharedArrayBuffer decision: not
  recorded.

### Benchmark against v55

X5000, rc11 against v55 (`Work:home/BF55t12`), same day, ABBA order, software paint
lane (`MOZ_MORPHOS_SKIA_GPU=0`), `benchmark.html`, copies of each build's cached
profile, 2026-11-16 (`x5000-rc11/RESULTS.md`, Gate 5). Every run ended "Pixman
browser PASS". Repeated for rc21 on 2026-11-17 (second table).

| Workload | v55 mean ms | rc11 mean ms | Difference |
| --- | ---: | ---: | ---: |
| Canvas `copy`, active ms | 15506 | 15533 | +0.2 % |
| Canvas `source-over`, active ms | 38479 | 38492 | +0.0 % |
| Canvas `lighter` (add), active ms | 40206 | 40235 | +0.1 % |
| DOM scroll, wall ms | 8529 | 8528 | 0.0 % |

| Start and quit, s | v55 | rc11 |
| --- | --- | --- |
| Window, fresh profile | 10.08 | 9.84 |
| Window, cached start | 4.24 | 4.56 |
| Ctrl-Q to task gone | 2.28-2.50 | 2.28-2.50 |

rc11 is equal to v55 within +0.0 to +0.2 %; the spread within one build was at most
0.9 %. Both builds ran `copy` slower than in earlier records that day (the tester:
"the machine's state today, not the build").

X5000, rc21 against v55, same procedure, ABBA, 2026-11-17 on a freshly booted machine
(`x5000-rc21/RESULTS.md`, Gate 5); all four runs "Pixman browser PASS":

| Workload | v55 mean ms | rc21 mean ms | Difference |
| --- | ---: | ---: | ---: |
| Canvas `copy`, active ms | 9919 | 9930 | +0.1 % |
| Canvas `source-over`, active ms | 37349 | 37467 | +0.3 % |
| Canvas `lighter` (add), active ms | 39121 | 40342 | +3.1 % |
| DOM scroll, wall ms | 8518 | 8523 | +0.1 % |

Starts, rc21 / v55: fresh +9.41 / +9.77 s, cached +4.35 / +4.31 s; Ctrl-Q 2.27-2.33 s
for both. The `lighter` difference is larger than the spread within each build (v55
0.7 %, rc21 2.2 %); rc12 to rc21 changed only video code and rc11 was equal to v55
within 0.1 %, so the tester reads it as run noise, from one ABBA set, not proven.
`copy` took about 9.9 s on both builds on the fresh boot against about 15.5 s on the
used machine of the rc11 run: machine state, not build.

Earlier, single-run figures:

X5000, software paint lane (`MOZ_MORPHOS_SKIA_GPU=0`), `Pixman browser` page,
2026-11-16 (`x5000-rc3/log.txt`, step 4). The two columns come from different
procedures: v55 figures are the medians of eight interleaved runs in the v55 section;
rc3 is a single run (rc3Q) on a used profile, not a same-day comparison.

| Workload | v55 median ms | rc3 ms (one run) | Difference |
| --- | ---: | ---: | ---: |
| Canvas `copy`, active ms | 9885 | 12296 | +24 % |
| Canvas `source-over`, active ms | 34712 | 39582 | +14 % |
| Canvas `lighter` (add), active ms | 36828 | 41918 | +14 % |
| DOM scroll, wall ms | 8589 | 8520 | −1 % |

A same-day series on fresh profiles, one launch per build (active ms
`copy`/`source-over`/`lighter`): v55 11788/36798/40180, t6 12736/39922/43144, t8
10176/37326/40656, p13 12738/39898/43100, rc1 10122/37270/40662, rc3
12690/39878/43124. The tester: "Bimodal, alternating with launch order … not
ordered by build". v55 itself ran +19/+6/+9 % above its own ledger figures that day.
No slowdown is shown that belongs to a build; the rc11 ABBA run above shows none.

| Start and quit, s | v55 | rc3 |
| --- | --- | --- |
| Window, fresh profile | 9.74, 9.99 | 10.01 |
| Window, cached start | 4.50, 4.33 | 4.38 |
| Ctrl-Q to task gone | 2.30, 2.28 (cached start) | 2.55 (fresh profile, rc3Bf), 2.28 (cached start, rc3Bc), 2.32 (after the benchmark, rc3Q) |

Video, 854x480 30 fps embed, paints per second (x5000-rc2, x5000-rc3): rc2 default
GPU lane 13.18 (48.5 ms a paint), software lane 9.90, overlay lane
(`MOZ_MORPHOS_OVERLAY=1`) 28.32; t6 default lane 16.42; rc3 default lane 17.97 (39.27
ms a paint, 0.30 dropped/s). Overlay lane, same embed, frames/s and main-task CPU:
rc11 27.06 (35.6 %), rc13 27.60 (34.1 %), rc15 with pushed frames 28.45 (21.0 %), rc19
with pushed frames 28.69 (21.3 %), rc21 with pushed frames 29.59 (19.8 %, 0 dropped).
The time figures are different measures: rc11 8.03
and rc13 7.38 ms per window paint, rc15 1.50, rc19 1.60 and rc21 1.44 ms per push. No v55 control was run for video. html5test.co: 477 of
588 wherever measured (t1 to t8, p13, p14, rc2), as v55. The JS shell timings and G4
start times against v55: not recorded.

### Known problems carried forward

Shipped as known issues; owner: "Agree" (2026-11-17, `DECISIONS.md`, "Known issues for the
v56 tag"):

- A rare freeze of the X5000 at browser start (black or empty window, bridge dead,
  ICMP alive): three occurrences (x5000-t7 15:49, x5000-rc2 08:39, x5000-rc3 09:30),
  the last with default settings except `MOZ_MORPHOS_PAINT_WALL=1`, on the second
  start of a profile, right after an overlay (`MOZ_MORPHOS_OVERLAY=1`) session
  (`x5000-rc3/log.txt`; HANDOVER). Cause unknown; not known whether v55 can do it.
  Known issue, shipped (owner, 2026-11-17; `DECISIONS.md`, "Known issues for the v56 tag").
- One full crash of the X5000 during video on the default GPU lane, 3-12 s after a
  click seek (x5000-rc2 07:58); not repeated. Known issue, shipped (owner, 2026-11-17; `DECISIONS.md`, "Known issues for the v56 tag").
- One X5000 hang on rc19, the candidate, at 07:10 on 2026-11-17, 6-19 s after a
  YouTube watch URL was loaded at the default 480p30 in the third launch of the boot;
  the owner reset the machine. Not reproduced in two reruns of the same sequence with
  the serial log on; no serial evidence for the hang itself (adapter missing). Cause
  unknown (`x5000-rc19/RESULTS.md`). Known issue, shipped (owner, 2026-11-17; `DECISIONS.md`, "Known issues for the v56 tag").
- After a worker failed to start under memory exhaustion, Ctrl-Q hangs (badfree,
  rc2); at the heap limit the chrome's own JavaScript runs out of memory and only the
  close gadget ends the browser (g4-p14). Known issue, shipped (owner, 2026-11-17; `DECISIONS.md`, "Known issues for the v56 tag").
- The seventh browser start from one Shell without Run exits with rc=1 (g4-t7,
  g4-t8, g4-rc6); best fit: the Shell task runs out of signal bits
  (`G4-findings-investigation.md` F1). Known issue, shipped (owner, 2026-11-17; `DECISIONS.md`, "Known issues for the v56 tag").
- Masked SVG drawn solid red on the GPU lane for widths where float32
  W × (1/W) ≠ 1 (94, 97 px; F2); code site not found. Known issue, shipped (owner, 2026-11-17; `DECISIONS.md`, "Known issues for the v56 tag").
- Spell-check word boundaries as Firefox 56 (e-mail addresses, URLs, contractions;
  REVIEW-batch8-9 finding 3). Known issue, shipped (owner, 2026-11-17; `DECISIONS.md`, "Known issues for the v56 tag").
- Printing does not work (print preview does not open, x5000-t6). Known issue, shipped (owner, 2026-11-17; `DECISIONS.md`, "Known issues for the v56 tag").
- The largest free memory block shrinks with each launch (x5000-rc2, x5000-rc3);
  the owner reset the X5000 once during x5000-rc3 to restore it. On rc21 the first
  launch of a boot took 700-816 MB off the largest block, and every YouTube launch
  took 120-296 MB more (the most, -296 MB, by an 854x480 overlay session), while free
  memory came back within 5 MB each time (`x5000-rc21/RESULTS.md`, `frag-table.md`).
  `MEMORY-fragmentation-rc21.md`: every build from rc3 to rc21 shows the same pattern;
  the overlay is not needed for a cut. Ranked suspects: clipboard text held by the
  harness and the dev bridge, system resources that stay loaded after their first use,
  and `cgxvideo.library`, which the browser opens and never closes. Not settled. Known issue, shipped (owner, 2026-11-17; `DECISIONS.md`, "Known issues for the v56 tag": "total returns; reboot after many videos").

Also seen and not fixed:

- After a long IndexedDB worker churn page, the browser window closes at once on Ctrl-Q
  but the process stays alive about 40 s (57.5 s once on the X5000), and the largest free
  block shrinks. Same on rc21 and v57 t3 (G4), so not new in v57
  (`../bluefox57-port-2026-11-17/` x5000-t2 and G4 t3 results).
- Once on 2026-11-17 (v57 t2 on the X5000, profile t2a), a `file:///Work:bf57/pages/…`
  address typed into the URL bar loaded as `//////Work:bf57/pages/…` ("Problem loading
  page"). Not reproduced: five typed `file:///Work:` addresses each on rc21 and t2,
  fresh profiles, autocomplete open at every Enter, all loaded as typed
  (`../bluefox57-port-2026-11-17/x5000-t2/RESULTS.md`, "URL bar file: rewrite"). Where
  to look if it recurs: URL-bar autofill (`UnifiedComplete.js`, whose prefix stripping
  knows only http, https and ftp).
- The YouTube step-down watchdog cannot tell main-thread load from decode overload:
  on rc19 it stepped 480p down to 360p after the Browser Console was opened (a 7 s
  main-thread overload). Late frames shown count as dropped, so 720p30, which plays
  as a lagging, moving picture on one e5500 core, is stepped down after 22-40 s
  (`x5000-rc19/RESULTS.md`). On rc21 with default prefs the step-down took a 480p30
  YouTube load to 360p within 1-1.5 min of the load, after a drop burst early in the
  load, also on the overlay lane, which plays 854x480 cleanly once loaded; the Browser
  Console was open in the harness and its share was not separated
  (`x5000-rc21/RESULTS.md`, Gate 3).
- Seen in QEMU only: the page area around the plane is black (g4-rc13, g4-rc15; the
  owner saw the page correct on the X5000); YouTube loads from a tab with a playing
  video stalled on a spinner in 4 of 5 tries, a reload played; one boot of three
  showed green and yellow streaks over the toolbar and a wrong still in the video
  area (`mac-rc16/RESULTS.md`, desktop QEMU).
- The TinyGL bug report (TinyGL-Bugs-3.lha) has not been sent
  (`dev/notes/tinygl-submit-logger/FINDINGS.md`).
- The garbage-volume DOS requester (x5000-t4, x5000-p13; v55 too); the path guard
  that would name the caller is off by default. After the rc2 08:39 freeze the
  coordinator's rule (HANDOVER) is that neither `MOZ_MORPHOS_PATH_GUARD=1` nor
  `MOZ_MORPHOS_DOS_REQUESTERS=0` may be used on the X5000, although x5000-t8 had run
  `PATH_GUARD=1` twice without trouble.
- The JS shell's GC heap is not stopped at the 448 MB limit (688 MB, g4-p14; t8 had
  no 448 MB limit and ended at the same point, before its 768 MB limit).
- `sort_snans` fails (byte order of the test); interpreter `sort_small` traps
  "[unhandlable oom]" (x5000-t6).
- Far seeks missed in 7 of 10 rounds (x5000-rc3); K does not pause after a
  progress-bar click (g4-t8).
- `Failed to create temporary copy of destination texture.` on GPU-lane launches.
- WebGL: rc11 N2 (shared fragment shader, order-dependent give-back) not fixed in v56 (fixed in v57.3 follow-up);
  `max-arith-varyings` 0 can crash the X5000.
- Seen once: the X5000 Socket Thread stop (x5000-t1), the G4 guest hang in a
  relayout script and Wikipedia pages 1-5 px short after a resize (g4-p14, no
  control run; on the X5000 with p13 the Wikipedia boxes were equal after a resize,
  `x5000-p13/log.txt`).
- From v55 and not re-examined: the grey window on cached starts, binary IndexedDB
  keys, no CJK font, `shape-outside: polygon()` ignored.

### Moved to Firefox 57 or later

| Item | Bugs | Target |
| --- | --- | --- |
| `resultPrincipalURI` for about: redirects | 1319111, 1378760, 1380012, 1388192 | 57, own branch after the `LOAD_REPLACE` ruling |
| Storage thread safety | 1355561, 1376202, `sharedDBMutex` part of 1371945 | 57 |
| StorageManager front end and flip | 1309123, 1372116 part 2 | 57, with the pref flip |
| Punycode display flip | 945240 pref | 57, after the URL-bar audit |
| Console spec batch | 1357473, 1363288 | 57 |
| TypedArray constructor; ToLength in Array methods | 1345115, 924058 | 57 |
| Annex B function hoisting | 1361317, 1363191, 1359575 | 57 |
| Drag events with modifiers | 606885 | With a native drag source |
| Layout prerequisites | 1346618 (needs 1323912), 1346124 (needs 1345853) | 57, only with their prerequisites |
| `preserve-3d` through `display:contents` | 1387059 remainder | Larger-items list |
| IPv6 normalisation | 1324243 | 57 (moved from v55 to 56, not taken up in v56) |
| `DOMTokenList` ordered set | 869788, 1359780 | 57 (moved from v55 to 56, not taken up in v56) |
| Delayed events before focus events | 1358926, 1316330 | 57 (moved from v55 to 56, not taken up in v56) |
| `document.createEvent()` names | 1251198 | 57 (moved from v55 to 56, not taken up in v56), after a chrome-caller audit |
| Worker `name` | 1364297, 1375457 | 57 (moved from v55 to 56, not taken up in v56), relanded form only |
| `mozCaptureStream()` suspend taint | 1349456 | 57 (moved from v55 to 56, not taken up in v56), after the check |
| MediaRecorder pause timestamps | 1354457 | 57 (moved from v55 to 56, not taken up in v56) |
| Service-worker MessageEvent | 1311324 | 57 (moved from v55 to 56, not taken up in v56); skip while service workers are off |
| Larger items from v55 | 1343037, 812687, 1315874, 1345853, 1347409, 1056516, 1353000, 1346674 (with 1356066, 1358543, 1359294), 1358025, 943287, 1326409 | Larger-items list, not scheduled |
| Native checks carried from v55 | 1161312, 1364648, 1359844 | 57: not run in v56 |
| Untested v55 changes | slow-script prompt, held-button drag, `ece15e7`, `9770624704` failure branch, `97edf76` | 57: not run in v56 |
| Speech synthesis fingerprinting | 1333641 | Skipped: not applicable (no speech synthesis voices on MorphOS); owner 2026-11-17 |
| JIT inline-cache migration | CacheIR bugs of the 55 and 56 audits | Own milestone from the v56 tag |
| Skia | 1340627, with 1364774 | Standing decision: no import |
| Timer-precision check with SharedArrayBuffer off | - | Not recorded as done |
| Printing | - | Separate milestone, not scheduled |

## Firefox 57 (v57)

Closed 2026-11-18 under the release rule (`dev/notes/bluefox57-audit-2026-11-15/PLAN.md` §8).

The examined interval is pinned Mozilla `FIREFOX_56_0_RELEASE` to `FIREFOX_57_0_RELEASE`, plus the 57.0.1 media row
1417869. This section covers engine branch `bluefox57`, range `5bfff7f7bd..508f4a6cd7` (198 commits on top of the v56
tag; the last three, after t9, change tests and one comment only), and the three application commits `21c10f6..755f045` on branch `bluefox57-app`. Every gap row of the 56 → 57
source audit (`dev/notes/bluefox57-audit-2026-11-15/AUDIT.md`, `final.tsv`: 171 rows) is recorded below as ported,
reverted after measurement, done in v56, skipped with a reason, an owner decision, or moved to a named milestone; so are
the rows carried from v55 and v56 (`PLAN.md` §4). It does not claim Firefox 57 parity (no Stylo, no WebRender, no
multi-process, no WebExtensions), a security audit of the interval, or a speed gain; the engine remains UXP/Goanna.
Batch notes, reviews, rulings and test results are in `dev/notes/bluefox57-port-2026-11-17/` (`batch0.md` to
`batch9-js.md`, `batch-storage.md`, `REVIEW-*.md`, `DECISIONS.md`, `g4-t*/` and `x5000-t*/RESULTS.md`).

Tag: v57 (owner, 2026-11-18: "Yes, tag v57"). Released build: engine `508f4a6cd7` (= test build t9 `bc5aba2895`
plus three test-only commits: two jit-tests and one comment, and an xpcshell test update), application with the
57.0 version bump, BuildIDs e5500 / g4 20261118090552; packages `dev/notes/bluefox57-port-2026-11-17/builds/v57/`
(zip sha256 e5500 `1824e7f5…`, g4 `1a72463a…`). The release build passed install, fresh/cached start, about:support
(Version 57.0, BuildID, UA `BlueFox/57.0`) and Ctrl-Q on the X5000 (`x5000-v57/RESULTS.md`) and on G4
(`g4-v57/RESULTS.md`). Benchmark against v56 rc23 on the X5000 (ABBA, gate-5 procedure, `x5000-t9b/RESULTS.md`):
add/lighter and scroll within rc23's run spread, over +0.04 %, copy −1.45 %; starts and quits equal. Not part of v57:
the WASM/CanvasKit side branch `bluefox57-wasm` (owner: 57.1).
Pushed to Gitea 2026-11-18 (owner: "Yes, push v57"): uxp-morphos and powerfox-morphos, branch `morphos` and tag v57.

Tag: v57.1 (owner, 2026-11-18: "Yes, 57.1 now"). Point release: v57 plus one application pref; engine unchanged at
`508f4a6cd7`. Cause: the Back/Forward page cache was always off on MorphOS. `browser.sessionhistory.max_total_viewers`
is -1 (automatic), and the automatic size comes from `PR_GetPhysicalMemorySize()`, which has no MorphOS branch and
returns 0, so `nsSHistory::CalcMaxTotalViewers()` gave 0 viewers and every Back/Forward reloaded the page (v56 and
v57). Fix: `browser.sessionhistory.max_total_viewers` = 2 for MorphOS in `basilisk.js` (no NSPR change). Measured
against v57, A/B/B/A on fresh profiles (`dev/notes/bluefox57-port-2026-11-17/g4-bfc/`, `x5000-bfc/RESULTS.md`): the two
kept pages cost 8–20 MB of free memory on the X5000 (run-to-run noise 10–19 MB) and 16–29 MB on G4, all returned at
quit; the X5000's largest free block did not move while the cache was used; quit time equal; Back/Forward to a cached
page 20–51 ms instead of 280–1780 ms (a heavy page about 50 times faster). Pages further back than the two nearest
load fresh, as before. Release build: Version 57.1, BuildIDs e5500 / g4 20261118121831, packages
`dev/notes/bluefox57-port-2026-11-17/builds/v57.1/`; final check on both lanes (`g4-v57.1/`, `x5000-v57.1/RESULTS.md`).
Not part of 57.1: the WASM/CanvasKit side branch (a later 57.x).
Pushed to Gitea 2026-11-18 (owner: "Yes, push v57.1"): powerfox-morphos branch `morphos` and tag v57.1, uxp-morphos
tag v57.1 (engine unchanged).

Tag: v57.2 (owner, 2026-11-18: "57.2, WebGL on", after the 8 Gecko-56 items of the Quantum CSS probe were explained:
"Well I would go 57 route"). Release: v57.1 plus the Firefox 57 behaviour for the 8 Quantum CSS items and WebGL on by
default. Engine `bluefox57.2` `b68c22302f` = v57.1 `508f4a6cd7` + one local commit per item (no Gecko-side upstream
patch exists; Firefox 57 got these from Stylo): Q01 1383323 `radial-gradient()` needs the comma after shape/size
(`19d890d633`); Q11 1376019 `calc()` as a radial-gradient radius (`e65d45ee44`); Q08 1362333 `@-moz-document
url-prefix()`/`domain()` keep a quote in an unquoted URL (`86058efa00`); Q10 1374994 `getComputedStyle()` does not
blockify a detached element (`1752dbdfdb`); Q09 1374885 canvas `font` set to a system font reads back as the keyword
(`df605e1627`); Q04 726550 a colourless shadow animates from currentcolor (`cf2dd52a08`, follow-up `f33a4aa202`: a
colour-only change starts no shadow transition); Q15 1390446 background/mask position lists of different length
interpolate over their LCM (`66dc093931`, follow-up `b68c22302f`: cap 4096); Q05 1192592 adding or removing an
animation does not start a transition (`a6c5f546c4`). Reviewed (`dev/notes/bluefox57-port-2026-11-17/REVIEW-qcss.md`,
notes `batch-qcss.md`). WebGL: `morphos.webgl.enabled` true in `basilisk.js` (the engine default in `all.js` stays
false); the WebGL examples bookmark text now says "on by default". Test build t-57.2a on both lanes
(`g4-t57.2a/`, `x5000-t57.2a/RESULTS.md`): feature probe 75/75 with the 8 now Firefox 57 and no other line changed,
html5test 477 (as v57), canvas hash 87/87, a colour-only change starts no shadow transition, starts and quits as
v57.1. Release build: Version 57.2, BuildIDs e5500 20261118203159 / g4 20261118202709, packages
`dev/notes/bluefox57-port-2026-11-17/builds/v57.2/`; final check on both lanes (`g4-v57.2/`, `x5000-v57.2/RESULTS.md`).
Known: on the G4/r300 path (the emulated Radeon 9700) some WebGL shaders are refused ("Unsupported fragment opcode
82"), and that page's WebGL context fails. On the same path `p2-draw.html` case #19 (viewport-bottom-left) fails, as before (it
passes on the X5000; `bluefox-webgl-2026-11-14/DESIGN.md`). Q08's exact Firefox 57 tokenizing is not confirmed (the probe's rule is
met; newer Stylo also keeps the rule). Not part of 57.2: the WASM/CanvasKit side branch (a later 57.x).
Pushed to Gitea 2026-11-18 (owner: "Yes, push v57.2"): powerfox-morphos and uxp-morphos, branch `morphos` and tag
v57.2.

Tag: v57.3 (owner, 2026-11-19: "Go ahead for 57.3"; Vendor "BlueFox"; release: "Yes, release 57.3"). Three parts on
v57.2; engine `bluefox57.3` `76d96c8775`. (A) PowerFox → BlueFox below the surface: binary `bluefox`, Name/Vendor
BlueFox, RemotingName `bluefox` (`dc99e0b`, `07aff49`); the OOM requester says BlueFox (`beb08d3e07`); prefs
`powerfox.*` → `bluefox.*` (`a021f160ff`, `cc67ee2`), old user values copied once at pref load and marked with
`bluefox.prefs.migrated57_3` (`9b51877e23`; to be removed in 58.x); launch scripts RunBlueFox and UpdateBlueFox
(`dev/scripts`; package script `faaa2b6`), default drawer `Work:Apps/BlueFox`. UpdateBlueFox renames the old drawer and its
icon and never writes or deletes `Profiles`. Profiles do not move: the profile root is `PROGDIR:Profiles` whatever the
names; `MOZ_APP_PROFILE=jazzzny/powerfox` keeps the legacy `$HOME` fallback. The user-agent bytes are unchanged
(`MOZ_APP_UA_NAME`). Credits and the branding LICENSE are unchanged. (B) Charset: window titles and native file names
use the system charset through charsets.library (`aeed177916`, `102a1bfeb4`). The system charset comes from the
keymap (charsets.doc; ENV:CODEPAGE has no effect on 3.21). File names are written in the system charset when every
character fits, else as UTF-8; valid UTF-8 names (as v57.2 wrote them) are read as UTF-8. The clipboard is unchanged.
(C) Build-machine paths removed: `-ffile-prefix-map`/`-fmacro-prefix-map` in both lanes' mozconfigs (`64a1dbd`), and
about:buildconfig shows compiler names only (`e74eca49d0`). The stripped binaries contain no build-host `$HOME` path. Fixed
after testing: a download left its data under the UTF-8 name plus an empty Latin-2 file, because OS.File reaches libc
through js-ctypes with UTF-8 paths; the ctypes libc table now applies the same rule (`6563546f2a`). v57.2 UTF-8 names
did not open by file: URL, because the fallback probed the raw `/Work:...` argument (`76d96c8775`). RunBlueFox did not
start from UpdateBlueFox, because PROGDIR: under Execute is not the script's drawer; the old PowerFox scripts had the
same flaw. Reviewed (`dev/notes/bluefox57-port-2026-11-17/REVIEW-57.3.md`; notes `batch-57.3.md`). Test builds
t-57.3a/b/c on both lanes (`x5000-t57.3a/RESULTS.md`, `g4-t57.3a/RESULTS.md`): canvas hash 87/87 equal to v57.2. Known
limits: a path mixing a v57.2 UTF-8 drawer name with a new Latin-2 file name is not found; UpdateBlueFox cannot move a
drawer to another volume (it changes nothing and prints the command to use); RunBlueFox needs a CD to its drawer, as
RunPowerFox did; titles show `?` for characters the system charset lacks, and a screen font that does not match the
keymap's charset draws them wrongly. Release build: Version 57.3, BuildIDs e5500 20261119092335 / g4 20261119091848,
packages `dev/notes/bluefox57-port-2026-11-17/builds/v57.3/` (scripts in `scripts/`), no build-host `$HOME` path in either
stripped binary. Final check on both lanes (`g4-v57.3/`, `x5000-v57.3/RESULTS.md`): UpdateBlueFox over a v57.2
drawer (Profiles identical, prefs migrated, starts on the old profile; the script's own closing launch exercised on
G4), about:support 57.3 / Name BlueFox, Polish title (X5000; G4 with the Latin-1 screen font as above), one Polish
download as a single ISO-8859-2 file that reopens, Ctrl-Q.
Pushed to Gitea 2026-11-19 (owner: "Yes, add and push"): powerfox-morphos and uxp-morphos, branch `morphos` and tag
v57.3; the launch scripts are in `morphos/scripts/` since `ae9a3c1`.

### Summary

- Audit: 11,187 upstream commits (10,395 non-merge commits outside the imported Servo history), 1,709 in-scope bugs, 171 gap rows (136 "do now",
  22 larger, 7 owner, 6 skip); 41 rows carry a security flag, 34 of them "do now". 65 rows remove legacy XUL, XPCOM or
  JavaScript facilities and are never ported (`AUDIT.md`, "What Firefox 57 removed"; `legacy-removals.tsv`).
- Engine: 198 commits, author dates 2026-11-17 08:04 to 2026-11-18 09:07 (+0100). 150 carry a bug number as their
  subject (one behaviour each), 18 are follow-ups of those from review or testing, 20 are reverts, 10 are local
  (blob nesting hardening, private-browsing `estimate()`, four review fixes of pre-existing code, and the MorphOS
  fcntl/close race fix with its review follow-up). The batch
  branches `bluefox57-b1` to `-b9j` and `-bsa` were reviewed under their own hashes; `bluefox57` carries their
  commits under new hashes.
- Application: 3 commits on `da30188` (the v56 ledger commit): the `persist()` doorhanger (1309123) and two review
  fixes.
- Ledger result by audit row (171): 114 ported and kept (110 "do now", 3 larger: 1345891, 1359017, 1385699; the owner
  row 1399038), 1 already present with its test added (1361639, `668889ee9a`), 18 reverted after measurement (17 "do now" and
  the owner row 1378092), 4 done in v56 (1383019, 1399540, 1399939, 1407375), 3 not ported as not measurable
  (1386476, 1388631, 1400598) and 1 not applicable (1390274), 8 skipped (the audit's 6, and the owner rows 1354633
  and 1382545), 3 owner rows not taken in v57 (863246, 1324406, 1380617), 19 larger rows not scheduled (18, and
  1393597, ported but not integrated). The 57.0.1 row 1417869 is ported.
- Carried rows (`PLAN.md` §4, batch 9): 1361317, 1363191 (test only), 1359575, 1345115, 1376202 with the
  `sharedDBMutex` part of 1371945, 1357473 with 1363288, 1324243, 1316330, 1358926, 1251198 (local form), 1364297
  with 1375457, 1399038 with 1309123 ported; 869788 ported and reverted; 1349456 present; 1311324 skipped;
  1355561 and 1354457 moved to the larger-items list (lead), 924058 too (porter's proposal, accepted by the lead); 1359780 not taken (backed out upstream); the rest stay
  where the v56 section put them (table "Carried rows" below).
- Owner decisions: `DECISIONS.md` next to the port notes. 2026-11-17: question 1 (b), v57 is the last full interval
  audit; questions 2 to 11 as recommended ("Yes, all"). Developer rulings with the owner's right to overrule are
  quoted where they decide a row.
- Reviews: every batch was reviewed read-only by `morphos-reviewer`: `REVIEW-batch1.md` to `REVIEW-batch9-js.md`,
  `REVIEW-batch9-dom.md` (with its re-check), `REVIEW-storage.md`, `REVIEW-fcntl.md`; the section itself in
  `REVIEW-ledger.md`, and the seven follow-ups no batch review named (`55ccdb2de1`, `20765df25b`, `66b2d8ca7f`,
  `258f03325b`, `d7d04ac344`, `7418dc1f07`, `bc5aba2895`) in `REVIEW-followups.md`: all ok except the 1397026 test,
  which did not reach the guarded path (F3), and a stale xpcshell assertion left by 1389664 (F4). Three test follow-ups
  answer F1, F3 and F4 (`26cd901cc1`, `508f4a6cd7`, `2d5a402b06`); test added, **native run pending**. One medium finding is
  accepted, not fixed: REVIEW-batch5 finding 1 (1289049 cost, owner "Keep it"). The low findings that were left as
  they are are listed under "Known problems carried forward".

Test builds, both lanes (e5500 and G4). Packages and sha256 in `builds/<name>/README.txt`:

| Build | Engine tip | App tip | BuildID | Content beyond the previous build |
| --- | --- | --- | --- | --- |
| t1 | `e0fc2819ab` | `c78460a` | 20261117073557 | batches 1-3 and the batch-1 review fixes, on v56 `8e28d190a4` (rc21); G4 only |
| t2 | `40b1530656` | `c78460a` | 20261117075228 | batch-2 review fixes (1301863 size, 910207 lock, crashtest newline) |
| t3 | `054ad5cf45` | `a96eec4` | 20261117105121 | rebased onto the v56 tip `5bfff7f7bd`; blob nesting hardening |
| t4 | `7b44934455` | `a96eec4` | 20261117163802 | 1360306 reverted (X5000 measurement) |
| t5 | `bae488ef9e` | `da30188` | 20261117184345 | batches 4-7 with their review follow-ups (1388656 reverted) |
| t6 | `f0c43e7f5f` | `da30188` | 20261118001434 | 15 rows reverted (16 revert commits) after the t5 measurements |
| t7 | `e2a563e3f8` | `755f045` | 20261118020039 | Storage API on with the `persist()` prompt; batch 8 (without 1393597); batch 9 JS and DOM; the 1378092 trial; review fixes |
| t7n | `124d878e63` | `755f045` | 20261118020529 | t7 without 1378092, for the G4 memory A/B only (temporary branch `bluefox57-t7n`) |
| t8 | `ee21451f56` | `755f045` | 20261118052513 | t7 with 1378092 and 869788 reverted (t7 measurements; numbers in the revert commits and `DECISIONS.md`) |
| t9 | `bc5aba2895` | `755f045` | 20261118065850 | t8 + the MorphOS fcntl/close race fix (`66c6d25b6e`, `bc5aba2895`) |

After t9, `bluefox57` adds `2d5a402b06`, `26cd901cc1` and `508f4a6cd7`: two jit-tests, one xpcshell test and a
comment in `Interpreter.cpp`; no build carries them yet, and no browser binary changes with them.

t1 and t2 were built on the earlier base; their hashes are on the batch branches, not on `bluefox57` after the rebase.

### Audit ledger

One table per audit area, one line per audit row, in `final.tsv` order. "Audit" is the audit's disposition. "(S)"
marks a row with a security flag, "(L)" a larger row that was ported. Ported rows give the commit subject without its
`Bug NNNN:` prefix; adaptations and parts not taken are in the commit messages and the batch notes. Reverted rows give
the measurement from the revert commit (lanes: G4 = QEMU on the laptop, X5000 = e5500); every reverted row moves to the
larger-items list with those numbers.

#### JavaScript

26 audit rows: 19 do now, 4 larger, 3 skip. Kept: 16; reverted after measurement: 3.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 1303335 | larger | Not scheduled: larger-items (441 lines; only if profiling shows descriptor-heavy pages) | - |
| 1347984 (S) | do now | a dead wrapper in a promise's reactions slot is enqueued as one reaction, not read as a list | `a0ea0a2ca6` |
| 1364566 | larger | Not scheduled: larger-items (one line, but delazification of add-on subscripts must be verified first) | - |
| 1377349 | do now | object rest properties no longer accept a nested pattern | `4a3a85512a` |
| 1381433 | do now | Date.prototype.toString throws a TypeError for a non-Date this | `93c16dd75a` |
| 1382209 | do now | "let" followed by yield or await on the next line is a declaration | `f2c49e45da` |
| 1383393 | do now | a null Symbol.toPrimitive method is ignored like an undefined one | `6c28a2e058` |
| 1383630 | skip | Skipped (audit, PLAN §3): test262 corner case, ~250 lines | - |
| 1383647 | do now | toLowerCase/toUpperCase are called directly from Ion and test Latin-1 characters without the Unicode table | `8db04bc3cb` |
| 1384737 | do now | an Ion property cache that has only seen null or undefined keeps its result type set | `7fc54ecc51` |
| 1385165 | do now | REVERTED after measurement: register-allocator bench (with --ion-limit-script-size=off): G4 4302/4258 vs 4275/4351 ms, X5000 no change. Moved to larger-items. Was: Ion's register allocator keeps each live range's use weight up to date instead of recounting it | `aa90a0e6c8`, revert `234439ba0c` |
| 1386199 | do now | REVERTED after measurement: regexp-under-GC bench: G4 2644/2595 vs 2626/2597 ms, X5000 no change (one usable core: no interrupts to skip). Moved to larger-items. Was: regexp JIT code stops only for urgent interrupts, not for every GC or Ion-compile interrupt (follow-up: handleInterrupt also clears a regexp interrupt flag that arrived late) | `30cd732792`, follow-up `d7d04ac344`, revert `175df53f30`, `dcb2ee963b` |
| 1386572 | do now | REVERTED after measurement: Baseline compile bench: G4 ranges touch (718/697 vs 761/716 ms), X5000 within noise. Moved to larger-items. Was: Baseline compiles take their scratch memory from the context's temp LifoAlloc | `a982a7298b`, revert `3b6aa6b9ac` |
| 1387394 | do now | the irregexp bytecode interpreter keeps up to 8 registers on the stack | `72f8378481` |
| 1387400 | do now | String.replace with a function replacer checks the element-base shortcut only on long strings | `f7dbe0a13a` |
| 1388375 | do now | a Symbol object used as a property key goes through ToPrimitive | `8c3b6ae97e` |
| 1391519 | do now | "for await" outside an async function gets its own SyntaxError message | `8d7cfd24e6` |
| 1391773 | do now | defining a module namespace property with its own descriptor succeeds | `3bd61f0f0f` |
| 1391780 | skip | Skipped (audit, PLAN §3): test262 corner case | - |
| 1393597 (S) | larger | Ported with prerequisite 1371908 but NOT integrated (`1c045aa0b5`, branch `bluefox57-b8` only): the owner's condition (full jit-test suite and gczeal on both lanes) cannot be met (no gczeal in UXP), and with one CPU the browser never parses off-thread (`0a881beaa4`), so the code is unreachable. Moved: larger-items / SMP MorphOS | - |
| 1395900 | larger | Not scheduled: larger-items (new bytecode op: interpreter, Baseline on PPC, Ion, XDR) | - |
| 1396261 | skip | Skipped (audit, PLAN §3): test262 corner case | - |
| 1396936 | do now | minor GCs move unique IDs only for the objects that have one | `b31f6cec79` |
| 1397026 | do now | Baseline init-op ICs only overwrite plain data properties in place (follow-up: jit-test for the legacy Baseline setter stub on an init op (review 1)) | `859d32075b`, follow-up `66b2d8ca7f` |
| 1397385 (S) | do now | an unqualified call never receives an internal environment object as this (follow-up: a frame script's top-level functions keep the frame-script global as implicit this (review 1)) | `9b71ff3acc`, follow-up `55ccdb2de1` |
| 1398507 (S) | do now | Ion alias analysis returns false on out of memory instead of crashing | `17dc9ec0f4` |

#### XPConnect

2 audit rows: 2 do now. Kept: 1; reverted after measurement: 0.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 1388631 | do now | Not ported: not measurable (9 callers; far below start-time noise) (batch 7 rule) | - |
| 1404107 | do now | chrome Xray expandos on a DOM node survive adoption into another compartment (follow-up: cloning an expando chain fails cleanly when the new expando cannot be allocated (review 1)) | `f1fe3d243c`, follow-up `20765df25b` |

#### DOM

43 audit rows: 34 do now, 5 larger, 3 owner, 1 skip. Kept: 34; reverted after measurement: 1.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 834209 | do now | document.<name> with several matches returns an HTMLCollection (follow-up: SimpleHTMLCollection::Item uses the element accessor) | `9bd3b56bcc`, follow-up `1f45d80745` |
| 918780 | do now | a trusted user event opens the file and color pickers even when it is not a popup-allowed event (follow-up: only presses, clicks and touch start/end open pickers) | `a10947ce51`, follow-up `bae488ef9e` |
| 919391 | do now | performance.timing.responseStart is never earlier than requestStart | `d007be5b62` |
| 1290481 (S) | larger | Not scheduled: larger-items (~1,700 lines with a QuotaManager schema upgrade; owner decision 8: not in v57) | - |
| 1301863 (S) | do now | blob reflectors report the memory they hold to the GC scheduler (follow-up: a multipart blob's allocation size is computed once and saturates (review H1, M1)) | `077d5bb74f`, follow-up `0e4f36220c` |
| 1348073 | larger | Not scheduled: larger-items (needs the caret fallback and follow-ups) | - |
| 1354633 (S) | owner | Owner decision 10: skipped; no `nsRFPService` here; revisit with a fingerprinting-resistance mode | - |
| 1359017 (L) | larger | a message that cannot be deserialized fires messageerror | `1b751370c4` |
| 1359397 | do now | Selection ignores nodes outside its document and rejects doctypes and bad offsets | `89acc42a2b` |
| 1362075 | do now | window.open() with an unparsable URL throws a SyntaxError | `3fb3a57785` |
| 1363658 | do now | serializing an XML doctype omits the internal subset | `b4c578efeb` |
| 1369072 | do now | keyboard scrolling climbs to a scrollable ancestor when the root cannot scroll; key events aimed at a document without a presentation go to its nearest visible ancestor document; key commands use the controller of the visible window | `c62e78e1e8`, `5857d245d9`, `eb868adeb9` |
| 1370835 | do now | col.span and colgroup.span clamp to 1..1000 | `dfd73c7a5c` |
| 1378092 | owner | REVERTED after measurement: owner rule (keep only if the largest free block does not shrink): G4 median largest block t7 846/846/863 MB vs t7n 866/866/898 MB at page 10/30/after quit. Moved to larger-items. Was: leaving a script entry point no longer forces a JS_MaybeGC() check | `27e970ed03`, revert `531b6aa5ed` |
| 1380323 | do now | a fragment is looked up as written before it is percent-decoded | `73d29729df` |
| 1381282 | larger | Not scheduled: larger-items (cheap local alternative noted in the audit) | - |
| 1381710 | do now | Selection.addRange on a just-inserted table cell flushes frames first | `67ffd6e7d2` |
| 1382545 (S) | owner | Owner decision 10: skipped; no resistFingerprinting mode here | - |
| 1382780 | do now | a negative playbackRate throws NotSupportedError and the attribute keeps the value set | `58fd830dc5` |
| 1382869 (S) | do now | a meta CSP inside a data document is ignored | `d87076a83b` |
| 1384561 | do now | ClearPreserveAspectRatioProperty does not use the pointer after deleting it | `9404157d1a` |
| 1387684 (S) | do now | CSP 'self' matches nothing when the protected document's URI has no host | `459380d212` |
| 1387828 | do now | KeyboardEvent.initKeyboardEvent() is available again | `da3d123038` |
| 1387903 (S) | do now | base64 state data for session history and notifications is built fallibly | `39a3002b35` |
| 1388119 | skip | Skipped (audit, PLAN §3): only gains a test; 1251198 (local form) now refuses the obsolete names for web content | - |
| 1388746 | do now | Range deleteContents/extractContents no longer split the boundary text nodes | `2201cd3b3d` |
| 1388775 | do now | Range extractContents/deleteContents move nodes in tree order | `593795e81d` |
| 1389207 | do now | document.<id> no longer returns an <embed> found by its id | `30ecd4b915` |
| 1395071 | do now | IndexedDB get/delete/count/openCursor accept binary keys | `0df9c753e6` |
| 1395146 | larger | Not scheduled: larger-items (three parts; check upstream cache-invalidation follow-ups first) | - |
| 1395868 | do now | IDBCursor.continuePrimaryKey finds the right record | `2e77b2f35c` |
| 1398074 | do now | old Flash YouTube embeds from youtube-nocookie.com are rewritten to the HTML5 player | `900d4b00c9` |
| 1398102 | do now | canPlayType answers "maybe", not "probably", when no codecs are given | `129df06723` |
| 1399091 (S) | do now | a range added to a second selection is first removed from the first one | `2478553180` |
| 1399322 (S) | do now | an IndexedDB transaction is refused in a worker that is shutting down (with its debug follow-up 1403023 in the same commit) | `2ac7845ba2` |
| 1399942 | do now | feTurbulence with one zero baseFrequency still renders noise | `92a0642f10` |
| 1401366 (S) | do now | a media element's shutdown observer ignores notifications after it unsubscribed | `38249ccac9` |
| 1401726 (S) | do now | a labels list whose root node was destroyed reports no labels (follow-up: crashtests.list ends with a newline again (review N2)) | `5f41fd43b8`, follow-up `ef704da971` |
| 1402025 | do now | removing a form's action or target after submit() keeps the pending submission's target | `94a2b83546` |
| 1405696 | do now | XMLHttpRequest.open() encodes the URL query in the document's encoding | `88f22406cf` |
| 1407375 (S) | do now | Done in v56 (taken from the 57 advisories) | - |
| 1409649 | do now | a user-aborted media load shuts its decoder down | `a6b32fe0db` |
| 1410420 (S) | do now | a failed IndexedDB open releases the database it created | `31e66c7796` |

#### Editor

3 audit rows: 3 do now. Kept: 3; reverted after measurement: 0.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 1385905 | do now | Enter that leaves an empty paragraph puts a normal <br> in it | `296c2a08c1` |
| 1394758 | do now | a non-editable text node bounds a whitespace run instead of joining it; Enter before a leading space keeps the space visible | `08269d825c`, `c04f4de2f1` |
| 1402469 (S) | do now | a failed list conversion in the editor returns no list instead of a null one | `5ce5d77f25` |

#### Layout and CSS

37 audit rows: 33 do now, 3 larger, 1 skip. Kept: 24, plus 1 already present (1361639, test added); reverted after
measurement: 8.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 1229979 | do now | text-shadow paints underlines and line-throughs in the shadow colour | `17b8f0ddba` |
| 1263503 | do now | printing to a file no longer leaks the file name | `043ea7f4bc` |
| 1289049 | do now | shape-outside basic shapes animate and transition | `d689761780` |
| 1290782 | do now | an SVG border-image without a viewBox keeps its viewport under a transform | `b4260ad5a8` |
| 1321960 (S) | skip | Skipped (audit, PLAN §3): needs an active accessibility service | - |
| 1340684 | do now | REVERTED after measurement: scroll order unchanged on both lanes (2.00 style flushes per scroll event on t4 and t5); scroll-cost page within noise. Moved to larger-items. Was: scroll events fire before the style flush of the same tick | `e04c912213`, revert `aefc48a410` |
| 1342951 | larger | Not scheduled: larger-items (~300 lines, SVG text reflow) | - |
| 1352453 (S) | do now | border-image-repeat: space with a zero-size image no longer divides by zero | `b956f58cf0` |
| 1356114 | do now | opposite dashed/dotted borders are drawn symmetrically; free ends get a full dash | `10b7ab8c88` |
| 1356705 | do now | an interrupted CSS smooth scroll updates its clamping range | `887511bb3e` |
| 1360306 (S) | do now | REVERTED after measurement: X5000 t3 vs rc21: script-driven scale 32.7 vs 36.5 fps, 37 vs 31 frames over 50 ms; G4 faster (36.4 vs 34.2); keep rule was equal or better on both lanes. Moved to larger-items. Was: a layer whose scale is animated keeps a clamped power-of-two scale | `a46d9be4e2`, revert `7b44934455` |
| 1361639 | do now | Already present; its mochitest for getBBox() on <use> added | `668889ee9a` |
| 1363922 | larger | Not scheduled: larger-items (landed, backed out, relanded upstream) | - |
| 1368852 | do now | REVERTED after measurement: remove 200 iframes: G4 no gain (8116/8062 vs 8726/8008 ms), X5000 -1.4 % (noise). Moved to larger-items. Was: removing an iframe that is already out of the document no longer flushes frames | `d2ec9be73e`, revert `3ed56671ee` |
| 1374112 | larger | Not scheduled: larger-items (touches every FrameConstructionItem allocation site) | - |
| 1377188 | do now | <hr> uses box-sizing: content-box like other browsers | `3af98bf3c9` |
| 1377541 | do now | specified box-shadow, text-shadow and drop-shadow() serialize colour first | `0c9d4546a7` |
| 1385013 | do now | REVERTED after measurement: idle invisible animation: G4 paints/s 0.1 -> 54.1, QEMU CPU 16 -> 32 %; X5000 browser CPU 1-3 % -> 8-12 %. A cost on both lanes. Moved to larger-items. Was: a CSS animation on a zero-height element is not throttled as scrolled out of view | `fd4ed4a496`, revert `f0c43e7f5f` |
| 1385178 (S) | do now | a huge synchronously loaded web font fails to load instead of aborting | `dc8ae11af4` |
| 1385395 | do now | text node edits skip the property-table lookups when the text frame never cached anything | `612a347555` |
| 1386468 | do now | REVERTED after measurement: text-edits B: no gain on G4 (6/6 vs 6/4 ms) or the X5000. Moved to larger-items. Was: text inputs and textareas get no selectionchange listener while selection events on text controls are off | `38990bd461`, revert `78ce375522` |
| 1387152 | do now | flex-basis no longer sizes the children of a -webkit-box | `678ac821e5` |
| 1389215 | do now | REVERTED after measurement: margin animation: G4 weak (50.1/48.9 vs 48.8/44.8 fps, within noise), X5000 no change. Moved to larger-items. Was: elements whose margin is changed by script no longer get their own layer | `ba77a811ce`, revert `311df7f6c3` |
| 1389295 | do now | border-collapse damage area of an appended row-spanning cell stays inside the table | `a51580de7e` |
| 1391500 | do now | nsCSSShadowArray has a matching operator delete | `73343c8625` |
| 1391534 | do now | getComputedStyle of a prefixed linear gradient keeps a "bottom" direction | `798371755f` |
| 1393098 | do now | repeated text node changes before a reflow ask for that reflow only once (follow-up: note at the generic frame-state bits that bit 55 belongs to text frames) | `1870a0e009`, follow-up `7418dc1f07` |
| 1395439 | do now | REVERTED after measurement: SVG gradient bbox: G4 worse (14.9/15.5 vs 16.2/13.9 fps, 75/92 vs 67/68 long frames), X5000 no change. Moved to larger-items. Was: getBBox for gradient, pattern, mask and filter units reuses the cached fill-geometry box | `4c78adca8a`, revert `1a95ef40bc` |
| 1396058 | do now | GetLastRealColGroup looks at the last two colgroups instead of walking all of them | `4f7c44d798` |
| 1396586 | do now | CSS serialization and CSS.escape() no longer escape U+0080 to U+009F | `d45aa0f9eb` |
| 1397060 | do now | REVERTED after measurement: layer build: G4 equal (46.2/46.3 vs 46.1/42.5 fps), X5000 within noise. Moved to larger-items. Was: layer building computes an item's opaque region only when the layer still needs it | `57863f9d26`, revert `280bf2300d` |
| 1397671 | do now | an SVG transform no longer joins a preserve-3d context | `9a3397b9ec` |
| 1398500 (S) | do now | a body that takes over the viewport scrollbars is reframed without its own scrollframe (one commit with 1400599 and 1401840) | `93b62462f8` |
| 1400341 (S) | do now | a XUL popup's alignment offset starts at zero | `2b41a9e336` |
| 1400599 (S) | do now | a body that takes over the viewport scrollbars is reframed without its own scrollframe (one commit with 1398500 and 1401840) | `93b62462f8` |
| 1401807 | do now | a video's poster image is reflowed with unconstrained block size | `e22d59fce0` |
| 1402798 (S) | do now | SVG text checks the fill/stroke paint type on the frame it reads the paint from | `350baf914e` |

#### Graphics

6 audit rows: 3 larger, 3 do now. Kept: 4; reverted after measurement: 0.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 835204 | larger | Not scheduled: larger-items (needs MorphOS font-entry cloning and 1397238/1398458; no site seen to need it) | - |
| 1345891 (L) | larger | layer-tree invalidation falls back to a full repaint when 3D bounds overflow | `a3b33ff63d` |
| 1368531 | larger | Not scheduled: larger-items (font list rework) | - |
| 1373852 | do now | font-kerning maps to vkrn in vertical text | `7d3a1689b1` |
| 1388332 (S) | do now | an unconfigured SurfacePipe holds no shared singleton, so late decoders cannot double free it | `99c28443f0` |
| 1390109 (S) | do now | a failed image surface cache insert fails the decode instead of aborting | `0e194c5ae9` |

#### Media

21 audit rows: 18 do now, 3 larger. Kept: 16; reverted after measurement: 2.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 1024182 | do now | a convolver impulse response shorter than 128 frames is normalized on its own length | `020fc9ab7a` |
| 1172979 | do now | REVERTED after measurement: Web Audio chain: no clear gain on either lane (G4 486/460 vs 482/656 ms; X5000 within noise). Moved to larger-items. Was: audio chunks keep up to two channel pointers inline instead of on the heap | `219a044d7a`, revert `674a053f41` |
| 1275856 | larger | Not scheduled: larger-items (~300 lines; MediaRecorder error event type only) | - |
| 1336367 | do now | MediaRecorder on a track that starts silent starts encoding after 1 s | `775681696d` |
| 1385699 (L) | larger | a media file without a duration gets a finite duration from its data (follow-up: a track duration of 0 means "unknown", not a metadata duration of 0; an Ogg live stream keeps its finite duration after it ends) | `714aaaefd8`, follow-up `bc31b2445c`, `44362d10b8` |
| 1387801 | do now | an H.264 sample converted from Annex B carries an AVCC header; H.264 samples without an AVCC header fail with a decode error | `57187a1105`, `5de5da1835` |
| 1388591 | do now | new OfflineAudioContext({length, sampleRate, numberOfChannels}) works | `841fe83cce` |
| 1388656 | do now | REVERTED after measurement: not measurable: this tree already built the Reverb once per buffer and the AudioBuffer keeps the channels (REVIEW-batch7 finding 3). Moved to larger-items. Was: ConvolverNode builds its Reverb once per new buffer and drops the impulse response after building it | `65fc218668`, revert `69bd76d9eb` |
| 1388909 | do now | a MediaRecorder is inactive when its error event fires | `fce8ac38bc` |
| 1389299 (S) | do now | crafted MP4 sample-group and aux-info counts fail the parse instead of aborting | `321b5c3b78` |
| 1389304 | do now | a fragmented MP4 sample of size zero is left out of the index | `73c55a2eb7` |
| 1389641 | do now | the convolver normalization gain is the spec's 0.00125 | `2bb29a820d` |
| 1391482 | larger | Not scheduled: larger-items (~1,400 lines; take only if decodeAudioData memory shows up on the 448 MB heap) | - |
| 1391556 (S) | do now | the stagefright fake log device stays inside its table of open logs | `b44c8db140` |
| 1394341 | do now | an AudioBlock buffer is allocated with operator new, matching its delete | `824ca44142` |
| 1398139 | do now | chained Ogg audio keeps counting time across links | `776e2920d1` |
| 1400254 | do now | MSE keeps the append window as set when only its end is moved | `461c7ddbbc` |
| 1400598 | do now | Not ported: not measurable (an MSE media segment has 2-3 top-level boxes; the old scan already stopped after them; the port was dropped) (batch 7 rule) | - |
| 1400674 | do now | an audio gap is filled with silence through the resampler (follow-up: the silence buffer size for an audio gap is overflow-checked) | `26ce20a131`, follow-up `0e33ee8665` |
| 1402681 (S) | do now | a SourceBuffer detached a second time queues no task on a gone task queue | `197fc0931f` |
| 1407243 | do now | a live MSE stream reaches HAVE_ENOUGH_DATA only with data buffered ahead | `8eb3e16334` |

#### Networking

9 audit rows: 7 do now, 2 owner. Kept: 4; reverted after measurement: 1.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 863246 (S) | owner | Owner decision 7: no upstream lockdown (breaks add-ons that expose resources); a local `contentaccessible` rule later, after an inventory of users | - |
| 910207 (S) | do now | no speculative TLS connects while client certificates or smart cards are present (follow-up: the client-certificate check does not hold the component mutex across NSS (review L2)) | `ba6f3dbec0`, follow-up `b156253fc3` |
| 1306646 | do now | Resource Timing accepts a Timing-Allow-Origin list | `84eea96d39` |
| 1369051 | do now | the disk cache index skips files deleted while it scans the directory | `f53bf25ff6` |
| 1369317 | do now | REVERTED after measurement: the measurement page stopped before a result on both builds and both lanes; no gain shown. Moved to larger-items. Was: data: and other simple URIs are filtered and escaped in one pass and not escaped again when read | `ace508de26`, revert `238aed52c7` |
| 1380617 | owner | Owner decision 5: `network.standard-url.punycode-host` stays false; flip only after the URL-bar audit and a Places/logins key check | - |
| 1390274 | do now | Not applicable: the application turns the predictor off (`network.predictor.enabled` false) | - |
| 1397686 (S) | do now | HTTP/2 streams that could not send 0-RTT data are written once 0-RTT ends | `f20fa4f537` |
| 1399540 (S) | do now | Done in v56 (taken from the 57 advisories) | - |

#### Parser

1 audit row: 1 do now. Kept: 1; reverted after measurement: 0.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 1405568 | do now | <!DOCTYPE html PUBLIC "" ""> no longer puts a page in quirks mode | `51693561f3` |

#### Intl

2 audit rows: 1 do now, 1 larger. Kept: 1; reverted after measurement: 0.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 815077 | do now | lines break at the Ethiopic word space (U+1361) | `47f2a94327` |
| 1387780 | larger | Not scheduled: larger-items (Places SQL function) | - |

#### XPCOM

8 audit rows: 6 do now, 2 larger. Kept: 2; reverted after measurement: 2.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 1373371 (S) | do now | nsTArray::RemoveElementsAt checks its range in release builds | `a60f98c40e` |
| 1383019 (S) | do now | Done in v56 (taken from the 57 advisories; condition met on both lanes, see the v56 section) | - |
| 1386476 | do now | Not ported: not measurable (one compare per `AppendElement`; rebuilds everything) (batch 7 rule) | - |
| 1391423 | larger | Not scheduled: larger-items (refcount hot path; with 1392564 and a measurement) | - |
| 1392564 | larger | Not scheduled: larger-items (needs 1391423) | - |
| 1397595 (S) | do now | a drained pipe input stream is empty and leaves the pipe's list at once | `22b9ce2eb8` |
| 1399160 | do now | REVERTED after measurement: CC-slice page equal on both lanes. Moved to larger-items. Was: cycle-collector graph building charges its time budget per edge, not per node | `1488e05c90`, revert `e36241e683` |
| 1400520 | do now | REVERTED after measurement: CC-slice page equal on both lanes (G4 max 904/989 vs 950/1017 ms). Moved to larger-items. Was: the purple buffer drops all empty entries after a CanSkip pass | `d2823ad4e4`, revert `20ac0f4ac6` |

#### Other (security manager, NSS, docshell, printing, data)

13 audit rows: 9 do now, 2 owner, 1 skip, 1 larger. Kept: 8; reverted after measurement: 1.

| Upstream bug | Audit | Result | Commit |
| --- | --- | --- | --- |
| 306730 | skip | Skipped (audit, PLAN §3): a language pack without the new string loses the prompt | - |
| 705755 | do now | REVERTED after measurement: not measurable on either lane without a certificate exception set up; no gain shown. Moved to larger-items. Was: an NSS short write makes HTTPS sends wait and retry instead of sending 1-byte follow-ups | `a59655c4fa`, revert `bfc1edf068` |
| 1324406 (S) | owner | Owner decision 4: not in v57; later behind its pref (off) with 1381761 and 1387684. Top-level data: navigation is already blocked (advisory page 1358009 passed on both lanes) | - |
| 1356623 | do now | drop the CNNIC certificate whitelist; the CNNIC roots are gone from NSS | `f0518ac7cd` |
| 1372656 | larger | Not scheduled: larger-items (13 files, threading; needs 1397471 and 1406396 with it) | - |
| 1389303 | do now | an HTTP redirect to mailto: and other external protocols leaves the page alone | `1d8e39b599` |
| 1389664 | do now | a fresh NSS database gets its empty password at start-up (follow-up: Reset Master Password leaves the token with the empty PIN; only the internal key token gets the empty PIN back after a reset (review re-check)) | `2bd320d2f2`, follow-up `45a750e3df`, `258f03325b` |
| 1391011 (S) | do now | upgrade-insecure-requests also upgrades same-site http navigations from an https page | `dc8e4e03cf` |
| 1398196 | do now | a click right after a hover change hits the updated layout | `54b4431daf` |
| 1399038 | owner | the Storage API is on by default; the service-worker interface list expects StorageManager | `045dbe7d4a`, `b6d030a3f7` |
| 1399336 | do now | saving print settings no longer leaks the paper, header, footer and printer name strings | `04a95c66a1` |
| 1399939 (S) | do now | Done in v56 (`d6e4ae8f5a`, from this branch; with the IDN script-table fix `6b6c2d2fc4`) | - |
| 1406396 | do now | a "Root Certs" module in the profile cannot block the built-in roots | `240473467d` |

#### Firefox 57.0.1

| Upstream bug | Result | Commit |
| --- | --- | --- |
| 1417869 | P2: the media load algorithm stops at once when the docshell does not allow media. P1 not needed (it fixes 58-only code) | `c374426202` |

#### Carried rows (PLAN §4, batch 9) and other bugs ported with them

| Item | Bugs | Result | Commit |
| --- | --- | --- | --- |
| Annex B function hoisting | 1361317, 1363191, 1359575 | Ported together: Annex B.3.3 decided on scope exit; 1363191 was already fixed in this tree (UXP), its jit-test added; a generator or async function redeclared in a block is a SyntaxError | `a645fc22ef`, `f65877b861`, `b1aa115c7e` |
| TypedArray constructor | 1345115 | Ported (parts 1-3, engine): spec order of the `(buffer, offset, length)` checks; errors in the caller's global; 11 global slots removed | `f3fd28ee87` |
| ToLength in Array methods | 924058 | Moved: larger-items, the porter's proposal (`batch9-js.md`), accepted by the lead (583 lines over every slow array path, 26 of ~70 hunks fail on this tree's own fixes; only array-likes with length ≥ 2^32 see it). Take with the CacheIR milestone's full jit-test run or when a site needs it | - |
| Storage thread safety | 1376202, `sharedDBMutex` part of 1371945 | Ported in one commit | `f18232092a` |
| Storage thread safety | 1355561 | Moved: larger-items (needs `SpinEventLoopUntil`; double delete from `~Connection()`; nested event loop for add-ons; no gain for this tree's only user) | - |
| Console spec batch | 1357473, 1363288 | Ported in one commit; group stack kept on the owning thread (current Gecko's form) | `8ea453ba1f` |
| IPv6 normalisation | 1324243 | Ported, local implementation (upstream calls the Rust url crate) | `9dbe513e10` |
| `DOMTokenList` ordered set | 869788 | Ported, then REVERTED: `classList` length+item with 200 classes 1188/1198/1180 ms against 12/14/12 ms (~90× slower); with 20 classes 28-30 against 22 ms (g4-t7). Moved: larger-items | `0198d157dd`, revert `ee21451f56` |
| `DOMTokenList` ordered set | 1359780 | Not taken: backed out upstream (1360230), not relanded in 55-57 | - |
| Delayed events around modal prompts | 1316330, 1358926 | Ported; 1316330 adapted (the unsuppress call in `ChangeStateToDone()` stays out, as Firefox 56's 1370819 removed it again) | `bd47871bdd`, `1747664b0e` |
| `document.createEvent()` names | 1251198 | Ported in a local form after the caller audit: the 14 obsolete names throw only for web content; chrome, C++ and legacy add-ons keep them (standing add-on decision) | `1b542e9f15` |
| Worker `name` | 1364297, 1375457 | Ported, relanded form | `2b7239a585` |
| `mozCaptureStream()` taint | 1349456 | Present: ported with 1345403 in v56 (`1b26ffa59a`) | - |
| MediaRecorder pause timestamps | 1354457 | Moved: larger-items (assumes the timestamp-based encoder of Firefox 55; this tree's VP8 encoder is duration based) | - |
| Service-worker MessageEvent | 1311324 | Skipped: service workers are off | - |
| StorageManager front end and flip | 1399038 (audit owner row), 1309123 | Owner decision 3: on in v57. Engine pref flip, its service-worker interface list, and local hardening (`estimate()` refused in private browsing); application doorhanger with two review fixes | engine `045dbe7d4a`, `b6d030a3f7`, `74a8ef7756`; app `21c10f6`, `8238ff8`, `755f045` |
| StorageManager | 1372116 part 2 | Not taken: saves one directory read per new origin, no behaviour (lead) | - |
| StorageManager settings UI | 1399398 (`browser.storageManager.enabled`) | Not applicable: gates Firefox's Site Data preferences, which Basilisk does not have; one pref (`dom.storageManager.enabled`) switches the whole feature here | - |
| Prerequisite for 1387801 | 1365227 part 1 | Ported | `57187a1105` |
| `resultPrincipalURI` for about: redirects | 1319111, 1378760, 1380012, 1388192; 57: 1403998, 1405199 | Owner decision 6: keep `LOAD_REPLACE` semantics for add-on protocol and about: handlers; not in v57 | - |
| Punycode display flip | 945240 pref; 57: 1380617 | Owner decision 5: stays false; 1399540 and the "high" restriction profile 1399939 are in (v56) | - |
| Drag events with modifiers | 606885 | Stays with a native drag source (`nsDragServiceMorphOS.cpp` starts no session) | - |
| Layout prerequisites | 1346618 (needs 1323912), 1346124 (needs 1345853) | Stay moved: neither prerequisite taken | - |
| `preserve-3d` through `display:contents` | 1387059 remainder | Larger-items | - |
| Larger items from v55 | 1343037, 812687, 1315874, 1345853, 1347409, 1056516, 1353000, 1346674 (with 1356066, 1358543, 1359294), 1358025, 943287, 1326409 | Larger-items list, not scheduled | - |
| CacheIR milestone | 55 and 56 audit lists; 57 adds 1384121 (advisory; unreachable while Ion CacheIR is off) | Owner decision 2: its own milestone; v57 batches went first | - |
| Skia | 1340627 | Standing decision: no import | - |
| Timer-precision check (v55 SharedArrayBuffer decision) | MFSA 2018-01 | Done (batch 0): `performance.now()` grain 2 ms in window and worker, `SharedArrayBuffer` undefined in both, PASS on G4 (t2, `g4-t1`) and the X5000 (t2) | - |

#### Advisory checks without a port (batch 0)

| Advisory | Page | Result |
| --- | --- | --- |
| CVE-2017-7834 / 1358009 | `a1358009-data-newtab-csp.html` | PASS both lanes: a `data:` window from a CSP page never runs its script |
| CVE-2017-7842 / 1397064 | `refsrv.py`, `?mode=meta` and `?mode=header` | PASS both lanes: no Referer on any stylesheet request under `no-referrer` |
| CVE-2017-7844 / 1420001 | `a1420001-visited-svg.html` | PASS both lanes: `:visited` not applied inside an SVG image |
| MFSA 2018-01 | `a2018-01-timer-precision.html` | PASS both lanes (row above) |

#### Larger items and owner decisions

| Item | Bugs | Disposition |
| --- | --- | --- |
| Batch 8 scope | 1345891, 1359017, 1385699, 1393597 | Owner decision 8. The first three ported with adaptations; 1393597 not integrated (lead, 2026-11-18): the condition "full jit-test suite and gczeal on both lanes" cannot be met because UXP removed gczeal, and the code is unreachable on one CPU. `batch8.md` lists the shell runs an SMP build would need |
| Layer-tree invalidation overflow | 1345891 | Parts 1, 2, 4, 5 on this tree's older file; part 3 (MLGPU) not applicable; the composite fallback is `mRenderBounds` (BasicLayers) |
| `messageerror` | 1359017 | Ported on window, `<body>`/`<frameset>`, MessagePort, BroadcastChannel, Worker, DedicatedWorkerGlobalScope |
| Media duration without metadata | 1385699 | P1, P2 core, P3, P5 core with two review follow-ups; P4 not taken (MSE keeps its duration mirror, so YouTube is untouched) |
| Storage API on | 1399038, 1309123 | Owner decision 3, see "Carried rows" |
| `data:` documents as opaque origins | 1324406, 1381761 | Owner decision 4: not in v57; later behind its pref (off) |
| Punycode hosts | 1380617 | Owner decision 5: false |
| `resource://` lockdown | 863246 | Owner decision 7: not the upstream form; a local `contentaccessible` rule later |
| resistFingerprinting rows | 1354633, 1382545 | Owner decision 10: skipped |
| No forced `JS_MaybeGC()` at script-entry exit | 1378092 | Owner decision 11: tried on G4 with the memory protocol, reverted by the owner's rule (median largest block 846/846/863 MB with it against 866/866/898 MB without, at page 10, page 30 and after quit; the position in the boot moved the block more than the build did) |
| Quantum CSS behaviours | 1383323, 1383239, 1382124, 726550, 1192592, 1254424, 1391341, 1362333, 1374885, 1374994, 1376019, 1379467, 1350857, 1387931, 1390446 | Owner decision 9: probe first, no porting without the result. All 15 are on the feature-probe page (`pages/feature-probe.html`, part Q). G4 t8 result and the decision asked for each item: "Quantum CSS probe result" below |
| shape-outside animation | 1289049 | Kept, owner 2026-11-18: "Keep it". A shape-outside animation on a float with 500 descendants runs at about 20 fps instead of 58, but before the port such animations did not run at all |

### Deviations from Firefox 57

Behaviour that differs from the Firefox 57 release on purpose, beyond the owner decisions above:

| Deviation | Bugs | Commit | Reason |
| --- | --- | --- | --- |
| Top-level functions of a frame script keep the frame-script global as their implicit `this` | 1397385 | `55ccdb2de1` | The NonSyntacticVariablesObject part is bug 1394490, not needed for the security fix; kept as Firefox 56 for legacy add-ons (REVIEW-batch1 finding 1, lead) |
| File and colour pickers open only from presses, clicks and touch start/end, not from `mousemove` or `touchmove` | 918780 | `bae488ef9e` | Local hardening (REVIEW-batch4 finding 3); upstream 57 accepts any trusted left-button event |
| A Blob built from a multipart blob takes its parts; nesting deeper than 256 levels throws QuotaExceededError | local | `89a3e17929`, `019fa5407b`, `054ad5cf45` | The nested-blob page froze the whole machine at quit on v56 and on t2 (G4 kernel fault). Side effect: `acc = new Blob([acc, chunk])` throws after about 65,000 appends (REVIEW-batch2 L4) |
| A fragment is looked up raw, then UTF-8-decoded, then in the document charset | 1380323 | `73d29729df` | Fragments are always escaped as UTF-8 here; upstream's form would stop `#ü` scrolling on non-UTF-8 pages |
| feTurbulence keeps its offset when an axis period is not finite | 1399942 | `92a0642f10` | Local hardening: with one zero frequency upstream computes `0 * inf = NaN` offsets |
| `document.createEvent()` keeps the obsolete names for chrome and add-ons | 1251198 | `1b542e9f15` | Standing add-on decision; upstream removed them for everyone |
| `navigator.storage.estimate()` rejects with a TypeError in private browsing | local | `74a8ef7756` | Firefox 56/57 create the private origin's directory on disk, naming the site after the session (REVIEW-storage E1) |
| The `persist()` doorhanger has no "remember" checkbox; both answers are remembered for http(s), a `file:` answer lasts until quit | 1309123 | app `21c10f6`, `8238ff8` | This app's `PermissionUI` stores every answer; a `file:` permission is invisible in every permission UI here (REVIEW-storage A1) |
| A permission request from a window without doorhangers is cancelled | local | app `755f045` | Was left pending for good (REVIEW-storage A2); Firefox 55+ behaves this way |
| An MSE stream keeps its duration mirror | 1385699 | `714aaaefd8` | P4 not taken; YouTube path untouched. An Ogg radio stream stays Infinity while it plays |
| IPv6 hosts are normalised by a C++ parser | 1324243 | `9dbe513e10` | No Rust url crate in this tree; results checked against the WHATWG URL parser |
| Console group stack on the owning thread, capped at 10,000 | 1357473 | `8ea453ba1f`, `fd1534ffd7` | Upstream's 55 form ran it on the main thread for worker consoles (batch9-dom) |
| BasicLayers keeps the v56 scale handling for animated scale | 1360306 | revert `7b44934455` | Measured slower on the X5000 |
| Scroll events still fire after the style flush of the tick; animations on zero-height elements stay throttled; `DOMTokenList` keeps duplicates | 1340684, 1385013, 869788 | reverts `aefc48a410`, `f0c43e7f5f`, `ee21451f56` | Reverted by the keep rules: no visible effect, idle CPU cost on both lanes, and a ~90× slowdown |
| No off-thread parse merge change | 1393597 | - | Not integrated; unreachable on one CPU |
| A "Root Certs" PKCS#11 module is refused with the generic Device Manager failure | 1406396 | `240473467d` | The upstream dialog validation and strings were not taken (no `load_device.js` here) |

Recorded, as Firefox 57 (no change): 1387684 changes hostless `self` URIs only (`file:` pages were never under CSP
here); 1391011 also upgrades a same-site link that redirects cross-site; 910207 does not refresh when a PKCS#11 module is
added at runtime; a second `persist()` before the user answers replaces the doorhanger and leaves the first promise
pending (REVIEW-storage A3).

### Fixes from review and from testing

None of these is an audit row of its own. "Review" names the review file and finding.

| Fix | Commit | Source | Content |
| --- | --- | --- | --- |
| IDN script-mix table searched in full | v56 `6b6c2d2fc4` (from v57 `7555fbc828`) | test (x5000-t2, IDN snippet) | An old UXP defect searched half the table, so Han+kana, Han+Hangul and Latin+Han hosts showed as punycode; taken into v56 rc23 |
| Nested-blob freeze | `89a3e17929`, `019fa5407b`, `054ad5cf45` | test (g4-t1, also on v56 rc19), REVIEW-batch2 H1, M2, N3, L3 | See "Deviations"; G4 and X5000 t3/t4: the page stops at 127 pairs, clean quit, machine alive 60 s later |
| Blob size computed once and saturating | `0e4f36220c` | REVIEW-batch2 H1, M1 | The GC accounting recursed through nested blobs on every reflector, and a large size disabled malloc-triggered GC on 32-bit |
| Client-certificate check outside the component mutex | `b156253fc3` | REVIEW-batch2 L2 | 910207 held the mutex across an NSS enumeration |
| crashtests.list newline | `ef704da971` | REVIEW-batch2 N2 | - |
| Frame-script `this` | `55ccdb2de1` | REVIEW-batch1 finding 1 | See "Deviations" |
| Expando chain clone on OOM | `20765df25b` | REVIEW-batch1 finding 4 | 1404107 fails cleanly when the new expando cannot be allocated |
| Tests for the follow-ups | `26cd901cc1`, `508f4a6cd7`, `2d5a402b06` | REVIEW-followups F1, F2, F3, F4 | A jit-test for the frame-script implicit `this` (1397385 deviation, security-flagged row) and its function comment; the 1397026 legacy-setter jit-test rewritten so it reaches the guarded Baseline path; `test_pkcs11_token.js` expects the empty password after a reset (1389664). Test added, native run pending |
| jit-test for the legacy Baseline setter stub | `66b2d8ca7f` | REVIEW-batch1 finding 2 | 1397026 had no test reaching the change |
| Reset Master Password keeps the empty PIN | `45a750e3df`, `258f03325b` | REVIEW-batch6 L3 and its re-check | After 1389664 a reset left the token without its empty PIN; only the internal key token gets it back |
| Overflow check for the silence buffer | `0e33ee8665` | REVIEW-batch6 N1 | 1400674's gap filler truncated a huge gap to the 32-bit `size_t` |
| Keyboard commands follow the visible window | `eb868adeb9` (1369072 part 3) | REVIEW-batch4 finding 1 | Without it the hidden-iframe key fix could not pass |
| `SimpleHTMLCollection::Item` | `1f45d80745` | REVIEW-batch4 finding 2 | Compiled only because of `-fpermissive` |
| Pickers from presses and clicks only | `bae488ef9e` | REVIEW-batch4 finding 3 | See "Deviations" |
| Bit 55 note | `7418dc1f07` | REVIEW-batch7 finding 6 | 1393098 keeps its flag in Text frame-state bit 55, from the generic range |
| Media duration follow-ups | `bc31b2445c`, `44362d10b8` | REVIEW-batch8 findings 1, 2 | Without the first, a WebM without duration got duration 0 in this tree; the second keeps an ended Ogg live stream finite |
| Tab-modal prompt enters the modal state inside its `try` | `4559cf5f0d` | REVIEW-batch9-dom finding 4 | Since 1316330 a throw would have suppressed the page's events until reload |
| Console call data dropped on early returns; group stack capped | `fd1534ffd7` | REVIEW-batch9-dom findings 1, 2 | - |
| Duplicate `console.time()` warning without its string | `45b2a382f0` | REVIEW-batch9-dom finding 3 | Devtools langpacks |
| Failed storage open closed under the close discipline | `e2a563e3f8` | REVIEW-batch9-dom finding 6 (pre-existing) | Closes an about:memory use-after-free window on a failing IndexedDB/Cache open and a handle leak |
| `estimate()` in private browsing | `74a8ef7756` | REVIEW-storage E1 | See "Deviations" |
| Service-worker interface list | `b6d030a3f7` | REVIEW-storage E2 | A service worker is always a secure context |
| `file:` storage answers until quit; no-doorhanger windows cancel | app `8238ff8`, `755f045` | REVIEW-storage A1, A2 | See "Deviations" |
| MorphOS fcntl/close race | `66c6d25b6e`, `bc5aba2895` | test (X5000 t8, 07:08: the IndexedDB close-loop page hung the browser), `IDB-HANG-investigation.md`, `FCNTL-race.md`, REVIEW-fcntl ("Ship it"; L1-L3 in the second commit) | `RecordFcntl()` made DOS calls under `sRecordsLock` on descriptors that SQLite closed with plain `close()` on another thread. SQLite now closes through `MorphOS_close()`, which drops that descriptor's lock records under the lock; the foreign `fstat()` is gone. Pre-existing since `f46db52677` (PowerFox; in v56 too). What is proven (`x5000-t9`): the unfixed stress binary `fcntlrace-cur` crashed on the X5000 (ABox exception 08:15:23, 1 of 2 runs; backtrace not decoded), the fixed one passed 7 of 7 runs on RAM: and the profile volume, and the IndexedDB close-loop page passed 2 of 2 on t9 (125 s, 211-218 rounds per worker, Ctrl-Q 2.5 / 2.3 s). The t8 07:08 hang is consistent with this race: `IDB-HANG-investigation.md` rates both "crashed inside the `sRecordsLock` section in a DOS call" and "the main thread waits on `sRecordsLock`" as **medium** (garbled innermost frames; filtered thread sample). G4: 16 of 16 stress runs PASS for both binaries (the race did not show on this lane). Whether v56 takes the fix is an owner decision, pending |

Two pre-existing problems found by testing are not fixed: the 64 MB step of the huge-font page aborts on out of memory
while building the string (before 1385178's code runs), and on G4 (QEMU) the seventh browser start in one boot fails
(see "Known problems").

### Web-visible behaviour changes

For users:

- `navigator.storage` is on: sites can ask for persistent storage, and the browser asks with a doorhanger (storage icon
  in the URL bar; Page Info → Permissions "Store Data in Persistent Storage").
- Hosts with one bad `xn--` label and mixed-script hosts follow the v56 IDN fixes (1399540, 1399939, from v56).
- Keyboard scrolling works with the focus in a hidden iframe (1369072; only ArrowDown on the test page was run, the
  YouTube shortcuts k/j/l/f were not).
- A page cannot open a file or colour picker from a mouse move (918780 with local hardening).
- No speculative TLS connections while client certificates or smart cards are present (910207); a fresh profile's
  certificate database gets its empty password, so importing certificates works without a master password (1389664).
- A click right after a hover change hits the new layout (1398196); an HTTP redirect to `mailto:` leaves the page as
  it is (1389303); Flash YouTube embeds from youtube-nocookie.com are rewritten to the HTML5 player (1398074; not run
  on either lane).
- Media: chained Ogg radio keeps its time across links (1398139); MP3/ADTS web radio and WebM, WAV, FLAC or
  fragmented MP4 without a duration show a finite, growing duration (1385699); MSE audio stays in sync across gaps and
  with an append window (1400674, 1400254); a live MSE stream waits for buffered data before playing (1407243).
- Events that arrive during `alert()`/`confirm()`/`prompt()` are replayed afterwards, and CSS animations keep running
  behind an alert (1316330, 1358926).
- Text edits by script on long pages are faster (1393098, 1385395); some string and regexp work is faster (1387400,
  1383647, 1387394).

For site authors:

- JavaScript: `({...{a}} = o)` is a SyntaxError (1377349); `Date.prototype.toString` throws for a non-Date (1381433);
  `let` + newline + `yield`/`await` (1382209); a null `Symbol.toPrimitive` is ignored (1383393); `obj[Object(sym)]`
  goes through ToPrimitive (1388375); `defineProperty` on a module namespace with its own descriptor succeeds (1391773);
  Annex B block functions are decided on scope exit, and a generator or async function redeclared in a block is a
  SyntaxError in sloppy code (1361317, 1359575); `new TypedArray(buffer, offset, length)` checks in spec order and
  throws in the caller's global (1345115).
- DOM: `document.<name>` with several matches is an HTMLCollection and no longer finds `<embed>` by id (834209,
  1389207); `window.open()` with a bad URL throws SyntaxError (1362075); XML doctype serialization omits the internal
  subset (1363658); `col.span` clamps to 1..1000 (1370835); Selection ignores foreign nodes and rejects doctypes and bad
  offsets (1359397, 1381710); Range delete/extract no longer splits boundary text nodes and moves nodes in tree order
  (1388746, 1388775); `KeyboardEvent.initKeyboardEvent()` (1387828); `performance.timing.responseStart` ≥
  `requestStart` (919391); `#%xx` fragments scroll (1380323); `messageerror`/`onmessageerror` (1359017);
  `new Worker(url, {name})` and `self.name` (1364297); Console methods take the Console standard's arguments
  (1357473); `document.createEvent()` refuses 14 obsolete names for web content (1251198); removing `action`/`target`
  after `submit()` keeps the pending target (1402025); `XMLHttpRequest.open()` encodes the query in the document's
  encoding (1405696).
- IndexedDB: binary keys in `get`/`delete`/`count`/`openCursor` (1395071; the v54 known failure is fixed);
  `continuePrimaryKey` (1395868).
- Media: negative `playbackRate` throws NotSupportedError and the attribute keeps the set value (1382780);
  `canPlayType` with `codecs=""` answers "maybe" (1398102); `new OfflineAudioContext({...})` (1388591); convolver
  normalization (1024182, 1389641); MediaRecorder is inactive when `error` fires (1388909) and starts on a silent track
  (1336367); malformed H.264 samples fail with a decode error (1387801).
- CSS and layout: `<hr>` is `box-sizing: content-box` (1377188); specified shadows serialize colour first (1377541);
  prefixed linear gradients keep "bottom" in `getComputedStyle` (1391534); `CSS.escape()` keeps U+0080-U+009F
  (1396586); `flex-basis` no longer sizes `-webkit-box` children (1387152); text-shadow of decorations uses the shadow
  colour (1229979); symmetric dashed/dotted borders (1356114); shape-outside basic shapes animate (1289049); SVG in
  `preserve-3d` is visible (1397671); SVG border-image without viewBox under a transform (1290782); line breaks at the
  Ethiopic word space (815077); `font-kerning` maps to `vkrn` in vertical text (1373852); feTurbulence with one zero
  frequency (1399942); `<!DOCTYPE html PUBLIC "" "">` is standards mode (1405568).
- Networking and URLs: canonical IPv6 hosts (1324243; records stored under a non-canonical form no longer match);
  Resource Timing accepts a Timing-Allow-Origin list (1306646); CSP `'self'` matches nothing for a hostless self URI
  (1387684); a `<meta>` CSP inside a data document is ignored (1382869); upgrade-insecure-requests upgrades same-site
  navigations (1391011; manual check, not run on either lane).
- Storage API on (secure contexts): `navigator.storage.estimate()`, `persisted()`, `persist()` (1399038).

### Test record

No upstream test suite was run beyond the JS shell's jit-tests and the jstests named below. Machines: X5000 (e5500
build, through the dev bridge) and QEMU G4 on the laptop (G4 build, on a reflink clone of the disk image). "PASS" and
the figures are the testers' words from `g4-t*/RESULTS.md` and `x5000-t*/RESULTS.md`.

| Build | Lane | Result |
| --- | --- | --- |
| t1 + t2 | G4 (`g4-t1`) | PASS against rc19: every batch 1-3 case that rc19 fails passes; advisory pages PASS; jit-tests of batch 1 PASS in three modes. Found: the nested-blob freeze (also rc19), the 64 MB huge-font abort and the seventh-start failure (both also rc19) |
| t2 | X5000 (`x5000-t2`) | Install, starts and quit PASS; jit-tests 30/30 in three modes (rc19 fails its 12 expected); advisory pages and crash-class pages PASS. FAIL 1387684 `file:` (the expectation was wrong, DECISIONS 2026-11-17) and the IDN snippet (found the script-table defect). Stopped at the memory floor after the IndexedDB-worker page (57.5 s quit) |
| t3 | G4 (`g4-t3`), X5000 (`x5000-t3`) | PASS both: install, nested-blob freeze gone, blob-gc, IDN snippet PASS, 1347984 snippet PASS, huge-font 16 MB, video 854×480 equal to rc21; G4 also the slow IndexedDB page and smoke pages. X5000 only: big-state (1387903), image-OOM (1390109), quit while decoding (1388332), benchmark equal, 1360306 script scale 32.7 vs 36.5 fps (revert) |
| t4 | G4 (`g4-t4`), X5000 (`x5000-t4`) | PASS both: scale animation = rc21 after the revert; nested blobs; layout smoke; video (X5000 second run 28.79 pushes/s, 0 dropped) |
| t5 | G4 (`g4-t5`), X5000 (`x5000-t5`) | Functional PASS both: v56 check page 18/0; canvas hash 87/87 on the GPU and software lanes (X5000); 45 page rows of batches 4-6 incl. IndexedDB binary keys, hidden-iframe keys and the picker check; batch-4 shell tests 24/24. Full jit-test suite: **0 t5-only failures** on either lane (G4: 146 failures, all also on t4; X5000: 5378 of 5437 pass, 58 fail as on t4, one OOM test trapped the shell). The measurements of batches 5 and 7 decided the reverts |
| t6 | G4 (`g4-t6`), X5000 (`x5000-t6`) | PASS both: kept rows measure as t5, the reverted 1385013 is back to t4's idle CPU, crash-class pages, batch-4 shell tests 24/24, canvas GPU lane 87/87 (software lane not rerun), video 28.75-30.9 pushes/s with 0 dropped |
| t7 | G4 (`g4-t7`) | No functional regression: batch 9 JS tests (fixed cases PASS in three modes), full jit-test suite 0 t7-only failures, batch 8 pages (1359017 part A PASS, 1385699 four cases PASS, 1345891 clean but not discriminating), batch 9 pages PASS, IndexedDB 200 MB quota page PASS, the persist doorhanger appears; video equal. Measurements: 869788 and 1378092 fail their keep rules (reverted in t8) |
| t7 | X5000 (`x5000-t7`) | Install, fresh start (+9.94 s) and quit PASS; batch 9 JS tests t6 vs t7: 12 runs fixed, 0 t7-only failures; full jit-test suite without the OOM class: 5082 of 5127 pass, the 45 failures fail identically on t6. Browser pages **not run**: after the fresh start the largest free block stayed at 299.8 MB, under the 300 MB launch floor (a t5 shell trapped since the OOM test held about 230 MB) |
| t8 | G4 (`g4-t8`) | PASS: install, starts, quit; 869788 timing back at the t6 level (200 classes 12 ms); 1385699 four cases PASS; 1359017 parts A and B PASS; batch 9 smoke pages PASS; video equal to t7. Storage API over http (`localhost:8057` Allow, `localhost:8066` Don't Allow, both kept after a restart, private window with no `^privateBrowsingId=1` directory, Page Info rows, v56 `storage-persist.html` STORAGE ON PASS, `file:` answers session-only). Feature probe `PROBE DONE 75/75` (results below). html5test.co **474 of 588** (v56 on G4: 477; the differing points were not logged). IndexedDB close-loop repro: 6 clean runs (3 t8, 3 t6). `fcntlrace` stress: 16 of 16 PASS |
| t8 | X5000 (`x5000-t8`) | Install, fresh (+9.65 s) and cached (+4.34 s) start, quit 2.30 s PASS; Storage API items over the guest's own page server PASS (`localhost` Allow, `127.0.0.1` Don't Allow, both kept after a restart, private window, 200 MB quota page on the persisted origin, v56 page); canvas hash GPU lane 87/87; v56 check page 18/0; batch 9 pages, 1359017 A and B, 1316330 part B (real keys), 1385699 four clips PASS; 1345891 clean edges. **Two stops:** at 06:56:43 the whole machine left the LAN about 3 s after the DOMTokenList page loaded (no serial output; a rerun of the same page with the heartbeat tasks running at 07:21 survived, so not reproduced); at 07:08 the IndexedDB close-loop page hung the browser (main thread blocked, inferred: waiting on `sRecordsLock`; no quit in 200 s; then the machine left the LAN at 07:17), consistent with the fcntl race fixed in t9. The same page passed on t6 in the same slot |
| t9 | X5000 (`x5000-t9`) | Install PASS; `fcntlrace-fix` 7/7 PASS, `fcntlrace-cur` crashed on its second run; IndexedDB close-loop page 2/2 PASS. Then one cached launch (+4.33 s): the canvas hash page finished its six loads (comparison not fetched); `feature-probe.html` loaded at 08:38:20, the browser window was gone at 08:38:39 while the bridge still answered, and the bridge stopped at 08:40:25 while ICMP kept answering; serial showed no exception. **Open problem of the candidate** (see "Known problems"). After the owner's cold start (08:48-09:16, heartbeat tasks running, section 4): canvas hash **87/87 on the GPU and the software lane**; html5test.co **477 of 588** (first attempt: the console did not answer while the page worked and Ctrl-Q took **129.5 s**, no hang or exception; second attempt read at +30 s, quit 2.36 s); video 854×480 **PASS** (29.78 pushes/s, 1.54 ms per push, 19.2 % main-task CPU, 0 dropped/s in the window, 274 drops during the load and none after); feature probe **`PROBE DONE 75/75`** (54 supported, 6 unsupported, 5 Firefox 57, 8 Gecko 56, 2 manual), this time without a stop; Q02 visual INCONCLUSIVE (the stage was not in the screenshot) |
| t9 | G4 (`g4-t9`) | **PASS, no regression against t8**: install, starts (13.5 s fresh), quit; IndexedDB close-loop page PASS with the heartbeat advancing; crash smoke pages; video 29.9 / 30.2 pushes/s. html5test.co in one boot t9 / rc23 / rc23 / t9: **477, 477 against 477, 474**; of 419 feature rows only `security.csp10` (CSP 1) differs, and it failed in v56 rc23's second run (`g4-t9/html5test-diff.md`), so t8's 474 was most likely the same flaky row (t8 left no per-feature dump). Feature probe 74/75, 75/75, 75/75: W37 (`fetch` of a `data:` URL) timed out once; the fetch-path page shows the first few `data:` fetches stall 1-6.5 s on t8 and t9 alike (known problem below). Q02 judged by eye: the green box is fully painted at its end position, **Firefox 57 behaviour** |

Not tested, or not tested as intended:

- Storage API UI: Page Info "Use Default" followed by a new doorhanger, and the identity-panel X (both lanes);
  the 127.0.0.1 host on G4 (no Python on the G4 image; `localhost:8066` took its role). The manual Web Console part of
  the console page; about:memory during the IndexedDB close loop.
- By hand, on no lane: Reset Master Password and client-certificate flows (1389664, 910207), a "Root Certs" module
  (1406396), the 10-minute A/V sync by ear (1400674), a real YouTube live stream (1407243), real-mouse
  click-after-hover (1398196), Icecast MP3/Ogg radio (1385699), print preview and print dialog (1401807, 1399336,
  1263503), the popups of 1400341, a vertical-kerning font (1373852), the YouTube shortcuts k/j/l/f (1369072), the
  youtube-nocookie rewrite (1398074), same-site upgrade-insecure-requests (1391011, security-flagged), stop before
  metadata (1409649), Clear Recent History during a load (1369051).
- 1389303: the page PASS on G4 t5 (the "Launch Application" dialog then blocks Ctrl-Q); X5000 not run (a protocol
  handler on the shared machine needs the owner).
- INCONCLUSIVE or not discriminating: 1290782 PASS on the X5000 (t5), INCONCLUSIVE on G4 (viewport); 1356114
  INCONCLUSIVE on both lanes; 1400254 INCONCLUSIVE on both builds; 1336367 fails on both builds of each lane (QEMU
  without audio; X5000 not discriminating); 1340684's order check failed on both (row reverted).
- The spell-loop page of the standing regression set (PLAN §5.4, §7): PASS on t9 and v56 rc23 on G4, ABBA, `teh`
  marked at the first poll (`g4-t9b/RESULTS.md`); not run on the X5000.
- Q02 on the X5000: not judged by eye (the stage was not in the screenshot); G4 t9: Firefox 57 behaviour.
- The three test follow-ups after t9: on the G4 t9 shell `508f4a6cd7`'s 1397026 test PASS (rc19 FAIL, as intended) and
  `26cd901cc1`'s 1397385 test PASS on t9 and rc19 in three modes (`g4-t9b/RESULTS.md`); not run on the X5000;
  `2d5a402b06` (xpcshell) cannot run on MorphOS builds (no xpcshell).
- The native checks carried from v55 (1161312, 1364648, 1359844) and the untested v55 changes (slow-script prompt,
  held-button drag, `ece15e7`, the failure branch of `9770624704`, `97edf76`): not run in v57 either.

### Quantum CSS probe result (G4 t8)

`pages/feature-probe.html` on G4 t8 from `file:` (`g4-t8/probe.txt`): `PROBE DONE 75/75`; part Q gives 5 items with
Firefox 57 behaviour, 8 with Gecko 56 behaviour and 2 manual; part W gives 56 of 60 web features supported. The X5000
run on t9 (`x5000-t9/probe.txt`) gives the same result for every part Q item; part W gives 54 supported and 6
unsupported: the five above plus `navigator.storage` (W42) and `navigator.clipboard` (W50). Both are secure-context
APIs; the G4 runs loaded the page from `file:`, while the X5000 load origin is not recorded in section 4 (the 08:38
load came from the desktop page server over http, which is not a secure context), so W42 and W50 were an origin effect: the
rerun from `file:` on the X5000 (`x5000-t9b/RESULTS.md`, `isSecureContext` true) gives both supported. G4 t9 judged Q02 by eye as Firefox 57
behaviour. Owner decision 9 asks for a ruling per item; nothing is ported without one. None of the 8 has a
Gecko-side upstream patch (Firefox 57 changed them by switching to Stylo), so "change" means a local change.

| Item | Bug | What the probe saw | Behaviour | Decision asked |
| --- | --- | --- | --- | --- |
| Q01 | 1383323 | `radial-gradient(circle gold,red)` (missing comma) is accepted | Gecko 56 | Keep accepting, or reject as Firefox 57 |
| Q02 | 1383239 | Delayed animation into view: layout ends at 21 px (20 expected); on G4 t9 the box is fully painted at its end position (X5000 not judged) | Firefox 57 (G4, by eye) | None |
| Q03 | 1382124 | `<details open>` with an animation shows its content | Firefox 57 | None |
| Q04 | 726550 | A transition from `2px 2px red` to `4px 4px` (no colour) jumps to the end | Gecko 56 | Keep, or make the transition run |
| Q05 | 1192592 | Removing a filling animation starts a transition (opacity 0.5 half-way) | Gecko 56 | Keep, or suppress the transition |
| Q06 | 1254424 | An em-based animation follows the parent's font-size (100 → 200 px) | Firefox 57 | None |
| Q07 | 1391341 | `lang=zh-CN` and `lang=en` inherit the same size (13 px, serif and monospace) | manual | None: no difference seen here |
| Q08 | 1362333 | `@-moz-document url-prefix(fi'le)` is dropped | Gecko 56 | Keep (content use of `@-moz-document` ended in Firefox 61) |
| Q09 | 1374885 | `ctx.font = "menu"` reads back as an empty string | Gecko 56 | Keep, or return the resolved system font |
| Q10 | 1374994 | A detached `<span>` computes `display: block` | Gecko 56 | Keep, or compute `inline` as Firefox 57 |
| Q11 | 1376019 | `calc()` as a `radial-gradient()` radius is rejected | Gecko 56 | Keep, or accept as Firefox 57 |
| Q12 | 1379467 | `calc(1px * 2 * 3)` is accepted (6 px) | Firefox 57 | None |
| Q13 | 1350857 | `calc()` in 8 number, integer and angle properties is accepted | Firefox 57 | None |
| Q14 | 1387931 | `::before`/`::after` with `content: none`/`normal` are not generated | Firefox 57 | None |
| Q15 | 1390446 | `background-position` between lists of different length does not transition | Gecko 56 | Keep, or make it transition |

Web features missing on G4 t8: `Intl.NumberFormat` style `unit` (RangeError), `img loading=lazy`, CSS `container-type`,
`scroll-snap-type` and `backdrop-filter`. Everything else of part W is supported, including ES modules, optional
chaining, class fields, BigInt, `structuredClone`, the observers, `navigator.storage`, `messageerror`, WebP, grid,
flexbox `gap` and `:has()`.

### Benchmark

What was measured (X5000 unless stated; `benchmark.html?mode=scalar&run=1`, `MOZ_MORPHOS_SKIA_GPU=0`, `-offline`, all
runs "Pixman browser PASS"):

| Comparison | copy (active ms) | over | lighter | scroll (wall ms) | Reading |
| --- | ---: | ---: | ---: | ---: | --- |
| t3 / v56 rc21, ABBA, 2026-11-17 (`x5000-t3`) | 12278 / 12376 | 39704 / 37186 | 42530 / 39526 | 8518 / 8524 | Equal within noise: one fast rc21 run pulls its mean down; rc21's second run equals t3's first |
| t5 / t4, ABBABA, 2026-11-17 (`x5000-t5`) | 11696 / 11459 | 37581 / 38681 | 39640 / 41051 | 8520 / 8522 | No regression and no gain shown; spread within each build far larger than the differences |

Starts and quit (window listed after the launch; X5000): fresh +9.86 (t2), +9.90 (t3), +10.19 (t4), +9.60 (t5), +10.06
(t6), +9.94 (t7), +9.65 and +9.36 (t8), +9.59 and +9.54 s (t9) against rc21 +9.41 s; cached +4.21 to +4.41 s (t3 to
t9) against +4.35 s. Ctrl-Q after a plain session 2.28-2.55 s (t2 to t9) against 2.27-2.33 s; after a video launch t4
4.60 s, t5 2.89 s, t6 4.56 s against rc21's 2.40-2.65 s, and once 102 s (t4, during the t5 slot). G4 (guest clock to onload): fresh 13.1-14.8 s against rc21 16.2 s, cached within the run spread.

Batch 7 rows kept, t4 → t5 (shell or page; X5000 / G4): 1387400 `replace(fn)` −13 % / −14 %; 1383647 case mapping −8 %
/ −12 %; 1387394 regexp interpreter (native regexp off) −12 % / −11 %; text edits (1393098 with 1385395) −29 % / −19 %;
1396058 colgroups −7 % / equal; 1396936 minor GC noise / about −10 %. t6 measured equal to t5 on all of them except 1396058 (not measured again).

Video, 854×480 30 fps YouTube embed on the overlay lane (X5000): t3 29.63 pushes/s, 1.49 ms per push, 20.0 % main-task
CPU, 0 dropped; t6 28.75, 1.54 ms, 21.6 %, 0 dropped; rc21 29.59, 1.44 ms, 19.8 %, 0 dropped. G4: t7 30.1-30.4 pushes/s
against t6 29.6-29.7.

html5test.co: G4 t9 477, 477 against v56 rc23 477, 474 in one boot (the one differing row is the flaky
`security.csp10`); X5000 t9 477 (rc21: 477).

Not measured: the release-rule comparison of the candidate (t9) against the v56 tag (rc23) on the X5000 with
interleaved runs and the start/quit timings. What exists: t3 against rc21 (ABBA, means within about 1 % on copy and
scroll; over and lighter +7 % from one fast rc21 run) and t5 against t4 (within noise); nothing compares t9 or any
build after t5 with v56. Also not measured: the full jit-test result list of the candidate (t5 and t7 lists are stored under each
lane's `ev/` and `suite7/`).

### Known problems carried forward

Fixed in v57 (pre-existing): the MorphOS fcntl/close race that hung the browser on the IndexedDB close-loop page on
the X5000 (t8, 07:08) and could hit any SQLite user with several threads (see "Fixes from review and from testing").

Seen on the X5000 during v57 testing, cause unknown:

- t8, 06:56:43: the whole machine left the LAN (ICMP and bridge) about 3 s after `b869788-domtokenlist.html` loaded;
  no serial output. The same page with the heartbeat tasks running at 07:21 survived; not reproduced.
- **Open problem of the candidate.** t9, 08:38: the browser window was gone 19 s after `feature-probe.html` loaded,
  while the bridge still answered; the bridge stopped at 08:40:25, ICMP kept answering, serial showed no exception, and
  the machine needed the owner's cold start. This was the only launch of t9 beyond the IndexedDB page. Needs a rerun
  with serial capture.

Seen on v57 builds, not a regression of the candidate:

- The first few `fetch()` calls of a `data:` URL in a session stall for 1 to 6.5 s, on t8 and t9 alike (G4
  `fetchpath.html`: the slow calls are among the first five; later ones take about 36 ms; `blob:` and http do not
  stall). This is why the probe's W37 can time out. Not compared with v56 yet.
- X5000 t9: Ctrl-Q took 129.5 s once after html5test.co, with no hang or exception; the next html5test session quit in
  2.36 s.

Not caused by v57 (same on v56 rc19/rc21 where checked):

- Ctrl-Q can take 30-100 s after a long IndexedDB-worker page, a 30-page session or a video session, and the largest
  free block shrinks (rc21, t3, t7, with and without 1378092).
- The largest free block shrinks at the first launch of a boot or of a fresh profile and does not come back until
  something else allocates (x5000-t7: 455.1 → 299.8 MB; v56 `MEMORY-fragmentation-rc21.md`).
- The 64 MB step of the huge-font page aborts on out of memory while building the string; on G4 (QEMU) the seventh
  browser start in one boot fails with rc=1 (the X5000 ran 19 launches in one boot during t5 without it).
- On the X5000 a JS shell stuck after the deliberate OOM jit-test `auto-regress/bug1263857.js` holds about 230 MB until
  a reboot; suite runs now skip the OOM class. On G4 a `MOZ_CRASH` hangs the js task; two jit-tests hang on every build
  (`cacheir/native-getter.js`, `self-test/assertRecoveredOnBailout-1.js`).
- Printing does not work; WebGL is off (on by default from v57.2); YouTube VP9 and the v56 known issues continue as in the v56 section.

Accepted after review (medium): REVIEW-batch5 finding 1, the cost of 1289049 (each tick of a shape-outside animation
rebuilds the float's frames); owner "Keep it"; possible mitigation named in `DECISIONS.md`: no ScrollbarChange hint for
floats.

Left as they are after review (low or nit): REVIEW-batch1 3 (`dependentPromises` reads a dead reaction as native; same
in upstream 57); REVIEW-batch3 1 and 2 (OOM aborts remain in the CENC entry copies of the MP4 parser, and the
per-image surface-cache insert stays infallible); REVIEW-batch3 3 (nested reframes run synchronously here); the
Ogg-radio duration stays Infinity while playing (REVIEW-batch8 finding 3, as t6); REVIEW-batch6 L1 (1388909: `start()`
inside `onerror` loses the new MediaRecorder session; as upstream 57) and L2 (1407243: `<video autoplay>` or a page
waiting for `canplaythrough` on an infinite-duration MSE stream with less than 30 s buffered never starts; as upstream
57; YouTube not affected).

Rulings: 1289049 kept (owner, "Keep it"); 1393597 not integrated (`DECISIONS.md` 2026-11-18, recorded there as the
lead's decision). Decisions of the lead that the owner may overrule: 1251198 in the local form (chrome and add-ons keep
the obsolete names); 1355561 and 1354457 moved to the larger-items list; 1372116 part 2 not taken; remembering
"Don't Allow" for http(s) without a checkbox. 924058 moved to the larger-items list: the porter's proposal
(`batch9-js.md`), accepted by the lead.

### WASM side branch (not part of v57)

On the owner's word ("Yes, side branch", `DECISIONS.md` 2026-11-18) the WASM/Pulley/CanvasKit work (engine
`24979d008b`, application `cfb202b`) was merged onto side branches `bluefox57-wasm` in both repositories, from the t9
heads (engine merge `172319bda7`, application merge `7f878a9`), and built as test build w1. It is **not part of v57**:
nothing of it is on `bluefox57` or `bluefox57-app`, and no row above depends on it. `REVIEW-wasm-merge.md` finds the
merge itself correct but three high findings in the owner's runtime: H1, a compacting GC inside a JS import leaves a
stale stack copy of the instance (use after move); H2, the Pulley interpreter never polls the JS interrupt, so any page
can hang the browser, and `WebAssembly` is exposed even with `wasm_pulley_aot` off; H3, the Rust heap sits outside the
448 MB GC budget (up to 768 MiB per page) and an infallible allocation failure traps. Also M1, a static 64 MiB
`.bss` heap in every launch. The lead's recommendation went to the owner through the coordinator: w1 stays a
side-branch test build, not in v57 before the tag; 57.1 after H1 to H3 and M1 are fixed. Until the owner answers: G4
tests only, no X5000, no edits to the owner's code.

### Moved to Firefox 58 or later

Owner decision 2026-11-17 (PLAN §9 question 1, option (b), `DECISIONS.md`): v57 is the last full bug-by-bug interval
audit. From Firefox 58 on, each Firefox release is handled by the advisory-based process:

1. every bug of the release's MFSA advisory, and every `sec-*`, `crash` or uplift (`a=`) bug of the interval, is checked
   against the tree (present, ported, not applicable, or gap), with the advisory method of `AUDIT.md`;
2. the ESR 52 and ESR 60 advisories and the UXP, Pale Moon and Basilisk release notes are a second source for fixes to
   the shared 52-era code;
3. web-compatibility features are taken only on evidence: the feature-probe page (`pages/feature-probe.html`),
   html5test, or a real site that breaks. The v56 plan's ranked feature worklist (`bluefox56-audit-2026-11-15/PLAN.md`
   §6) is re-ranked from the probe page's results once the X5000 run exists (the lead's procedure, not part of the
   owner's decision).

This table is the hand-over to that process: what v57 leaves open and where it goes.

| Item | Bugs | Target |
| --- | --- | --- |
| t9 browser exit at 08:38 | X5000, 19 s after `feature-probe.html` | Rerun with serial capture before the v57 tag |
| Release-rule benchmark | candidate (t9) against v56 rc23 on the X5000, interleaved, with start/quit timings (only t3 against rc21 and t5 against t4 exist) | Before the v57 tag |
| `data:` fetch start-up stall | first few `fetch()` of a `data:` URL stall 1-6.5 s (t8, t9) | Compare with v56 rc23 and with a warm-up fetch; known problem until then |
| Test follow-ups, X5000 run | `26cd901cc1`, `508f4a6cd7` (G4 done), `2d5a402b06` (xpcshell, needs a host build) | With the next X5000 JS-shell run |
| WASM side branch | `bluefox57-wasm` (w2: H1 fixed, H2 stopgap), REVIEW-wasm-merge H2 interrupt, H3, M1, M3, L1 | Owner decision 2026-11-18: 57.1, after the owner's runtime fixes |
| Full jit-test result list of the release | release rule §8.3: t5 and t7 lists stored on both lanes; since t7 `js/src` changed only by one comment and two jit-tests (the other changes are outside `js/src`) | Rerun on the release shells with the next suite run |
| Spell-loop page on the X5000 | standing regression set (G4 PASS) | With the next X5000 regression run |
| Quantum CSS behaviours | the 8 items with Gecko 56 behaviour on both lanes (1383323, 726550, 1192592, 1362333, 1374885, 1374994, 1376019, 1390446) | Owner decision per item ("Quantum CSS probe result"); a change would be local, as no Gecko-side upstream patch exists |
| Web features the probe found missing | `Intl.NumberFormat` unit style, `img loading=lazy`, `container-type`, `scroll-snap-type`, `backdrop-filter` | First entries of the re-ranked web-feature worklist; taken only on evidence |
| CacheIR milestone | 55 and 56 lists; 1384121 (S, advisory) | Own milestone (owner decision 2), with a full jit-test baseline; 924058 is filed under "Carried larger items" and suggested for the same run |
| Security hang fix reverted for speed | 1360306 (S) | Retake only with a measurement that shows no X5000 loss (security hang fix); the reverted form cost 10 % on the e5500 script-scale path |
| Reverted after measurement | 1340684, 1385013, 1386199, 1385165, 1386572, 1386468, 1389215, 1395439, 1397060, 1368852, 1399160, 1400520, 1172979, 1369317, 705755, 1388656, 869788, 1378092 | Larger-items list with the numbers above; retake only with a new measurement that shows a gain (or, for 869788, a non-quadratic form) |
| Not integrated | 1393597 (S) with 1371908 (`1c045aa0b5` on `bluefox57-b8`) | SMP MorphOS: needs off-thread parsing and the shell runs of `batch8.md` |
| Larger rows of the 57 audit, not scheduled | 835204, 1275856, 1290481 (S), 1303335, 1342951, 1348073, 1363922, 1364566, 1368531, 1372656, 1374112, 1381282, 1387780, 1391423 with 1392564, 1391482, 1395146, 1395900 | Larger-items list; taken only when a site or a measurement asks |
| Carried larger items | 924058 (with the CacheIR milestone's jit-test run, or when a site needs it), 1355561, 1354457, 1387059 remainder, 1346618, 1346124, and the v55 list (1343037, 812687, 1315874, 1345853, 1347409, 1056516, 1353000, 1346674, 1358025, 943287, 1326409) | Larger-items list |
| Owner decisions not taken in v57 | 1324406 (S) with 1381761 (data: opaque origins, behind a pref later); 863246 (S) (local `contentaccessible` rule after an inventory); 1380617 (punycode flip after the URL-bar audit and a Places/logins check); 1319111, 1378760, 1380012, 1388192, 1403998, 1405199 (`LOAD_REPLACE` kept) | As decided; the advisory process flags any later advisory that depends on them |
| Skipped | 306730, 1321960 (S), 1383630, 1388119, 1391780, 1396261, 1354633 (S), 1382545 (S), 1311324, 1372116 part 2 | Closed; revisit only if a site needs it, a fingerprinting-resistance mode is adopted (1354633, 1382545) or service workers are turned on (1311324) |
| Never port | the 65 removal rows of the 57 audit, the JSM shared global (1381961, 1400489), the front-end half of 1356705, the add-on-visible renumberings (1393348, 1391110, 1386600, 1376651) | Never (legacy add-ons) |
| Undetermined in the 57 audit | 1397128 (Cache API lazy body loading), 1388669 (media buffering heuristic) | Only with evidence: a Cache API descriptor stress page; a G4 playback run with spurious buffering |
| Drag and drop | 606885 | With a native drag source |
| Not ported, not applicable or not taken | 1386476, 1388631, 1400598 (not measurable), 1390274 (predictor off), 1359780 (backed out upstream), 1399398 (no Site Data UI) | Closed; retake only with a measurement, or if the predictor is turned on (1390274) |
| Manual and lane-limited checks | Reset Master Password and client certificates (1389664, 910207), Root Certs module (1406396), 10-minute A/V sync (1400674), YouTube live (1407243), mailto on the X5000 (1389303), real-mouse clicks (1398196), Icecast radio (1385699), vertical kerning (1373852), print preview (1401807), the 1400341 popups, YouTube k/j/l/f (1369072), youtube-nocookie rewrite (1398074), same-site upgrade-insecure-requests (1391011, S), stop before metadata (1409649), Clear Recent History during a load (1369051); INCONCLUSIVE or not discriminating 1356114, 1400254, 1336367; Storage UI (Use Default, identity-panel X, 127.0.0.1 on G4); about:memory during the IndexedDB loop; the console page's manual part; the native checks carried from v55 (1161312, 1364648, 1359844) and the untested v55 changes | Native regression list of the advisory process; run when a person or the setup is available |
| Known problems | the t8 06:56 X5000 machine drop; slow Ctrl-Q after long sessions; the largest-block shrink; the 64 MB font abort; the G4 seventh start; the G4 `MOZ_CRASH` hang and two hanging jit-tests ("Known problems carried forward") | Carried; investigated when they block a test or a user reports them |
| 1289049 cost | REVIEW-batch5 finding 1 | Kept (owner); mitigation "no ScrollbarChange hint for floats" when a site animates shape-outside |
| fcntl/close race fix for v56 | `66c6d25b6e`, `bc5aba2895` | Owner decision pending: offered to the v56 session for the v56 tag |
| Printing | 1263503, 1399336 (leak fixes ported) | Separate milestone, not scheduled |
| Skia | 1340627 | Standing decision: no import |

Open at the tag: the owner's answers on the Quantum CSS items and on the fcntl fix for v56; a rerun of the t9
browser exit at 08:38 with serial capture; the X5000 halves of the spell-loop page and the two jit-test follow-ups.

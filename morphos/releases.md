# PowerFox releases

`morphos` is the canonical development/release line in both repositories. The
application is the entry point; its `platform` gitlink pins the engine. Preserve
the merged history and existing later backports rather than replacing the engine
with stock Firefox. Work on a separate branch, validate, then advance `morphos`.

```sh
git clone --branch morphos --recurse-submodules https://github.com/wiktorglowacki/powerfox-morphos.git
```

Use the same immutable annotated `powerfox-rNN` release tag in both repositories.
The application tag must pin exactly the engine tag's commit. Publish the engine
first, then the application. Record source/configuration/compiler/CPU/package
hashes, actual qualification and limits. Never move a published release tag.
Keep the G4/e5500 lanes, libnix/no-ixemul ABI and existing optimization defaults.

`powerfox-ff53-checkpoint`, `powerfox-ff54-checkpoint` and later FFNN milestones
are separate selective compatibility audits. Neither those tags nor RNN release
numbers imply complete Firefox equivalence. UXP branding remains separate.

## R69 baseline and R70 differences

The retrospective `powerfox-r69` tags pin published application
`07318d2c5ebfd7c9d6e6f4dbde3df2a9bb8a8a08` and engine
`0a123ffe9380c6117c55ff45c5d97271d3ac925b`; that tag alone asserts no new runtime
qualification. R69 supplies graphics attribute/link checks, retained-buffer
repaint/per-rectangle composition, optional GPU scroll copy, longer AHI queues
and bounded priority boosting, SQLite temporary-file cleanup, optional allocation
tracing and identical-inline-style sharing. Path-mask caching actually defaults
on; an older commit-message description saying otherwise is stale. GPU copyrect
remains opt-in with its self-test.

R70 is a consolidated development checkpoint merging R69 with the selective53/54
histories. Both original tips remain ancestors. Later resizable/growable buffers,
transfer/grouping/resolver APIs, top-level await and grid work are retained.

Compared with R69, the selected53 changes repair typed/shared-buffer rules,
event/file/URL behavior, worker lifetime/network interfaces, referrer policy,
Web Audio interfaces, masking and Greek casing. The later IteratorClose
prerequisite is explicitly recorded as a Firefox66 repair. Selected54 adds JS
coercion/source tests, transparent-color serialization, custom-control layout,
worker/client behavior, Web Audio errors and disabled HTTP/TLS pipelining.
Existing implementations, provenance and exclusions are in
[the upgrade ledger](firefox-upgrade.md).

Review also repairs tracer initialization cleanup and duplicate realloc
accounting. Inline-style sharing now checks sheet URI and excludes imports so
later loads reevaluate content policy. Ordinary repeated styles keep the sharing
path. Tracing stays opt-in. No Rust, assembly or dependency was added.

Engine code is `14f141cf3c7bb01e072da580fe9a482f9a9a3bbd`; application code/pin
is `acde3a51ec16806eb5e5d048cb039f749aedf4c8`. Later application commits contain
documentation/evidence only. Both built CPU lanes match the committed production
bytes through the archived source-to-Git attestation.

## Qualification and timing

G4 native admission passes36 cases/995 assertions,9 exact pixel pairs and86
strict JS receipts. Four CSS controls admit164 assertions: original cached R69
has five expected failures, original uncached passes41, fixed cached/uncached
pass82/82. Host graphics/AHI and tracer red/green failure checks pass. Cache-hit
diagnostics were not observed; no measured runtime hit count is claimed.

Physical X5000 independently passes36 cases/995 assertions,9 exact pixel pairs
and native browser exit0. Its forced-interpreter JS comparison has five samples
per arm and86 strict receipts. A fresh isolated browser passes the full original
candidate06 workload, pixel checks and native exit0.

| Native X5000 JS metric | R69 median ms | R70 median ms | Time change |
| --- | ---: | ---: | ---: |
| Dispatch compile |2893.314|2881.183|-0.419%|
| Dispatch execute |2124.871|2127.182|+0.109%|
| Representative compile |6065.630|6062.135|-0.058%|
| Representative execute |13978.187|14086.719|+0.776%|

All native ranges overlap; no broad speedup is claimed. The independent G4/QEMU
cohort changes execute medians+0.447%/+4.254% and compile-0.386%/-0.034%, also
with overlapping ranges. Its single browser pair is diagnostic only. Keep the
earlier53/54 five-boot Mac/laptop cohorts separate; never pool cross-host timings.

The long physical browser cohort is incomplete at5of10. Those five samples
complete their workloads/checksums/native exits; later launches return1 before
requesting the page, and browserBenchmarkRC20 is recorded. No full browser
aggregate is accepted. Free memory/largest block exclude gross OOM. A fresh
Shell and profile subsequently pass the same candidate06 workload and exit.
Exact cause of the long-batch execution/profile-context failure remains open.

DOS Quit exits a nested Execute wrapper, preventing its later callback. Actual
completion requires process state, sealed files and individual native return
codes; the bridge's60-second reply explicitly does not mean completion. Rejected
attempts remain preserved. One approved reboot cleared an earlier interrupted
test stall. Final cleanup proves X5000 idle/released, no owned process, PFKIT
assign or RAM helper, and no normal installation/profile changes.

Both native binaries fully pass eight retained-feature groups: RAB views,
buffer transfer, GSAB growth, Object/Map.groupBy, Promise.withResolvers,
Object.hasOwn, logical assignments and top-level await. Promise.any passes14
checks each before the same missing isSameCompartment/SpecialPowers test helper.
Its raw false group flag remains; do not claim complete Promise.any conformance
or a product regression from that helper limit.

Evidence: `benchmarks/baselines/r70-candidate-20261113/` holds source/build/G4/CSS;
`benchmarks/baselines/r70-x5000-20261113/` holds physical raw receipts, diagnostic,
helper limits and cleanup. Native binaries/disks stay outside Git. The known
later60/61 grid dependency gap, physical audio output, exhaustive compatibility
and a complete security audit remain outside this checkpoint.

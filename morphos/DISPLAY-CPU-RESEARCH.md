# Reducing display CPU on MorphOS: research, 30 October 2026

This is a prioritised investigation, not a newly measured browser speedup.
Keep the e5500 scalar and G4 AltiVec build lanes separate. Audio tests are
stopped; the last X5000 browser comparison froze and produced no case results.

## First measure where the work goes

Use the existing [paint/present diagnostic](experiments/skia-scalar-row/paint-wall/README.md)
with task CPU sampling on a fixed page/Canvas workload, in fresh processes at
default and large window sizes. Record an idle page as well as fixed work,
paint/present wall time, dirty rectangle count and area, per-task CPU, actual
elapsed time, normal exit and pixel correctness. Keep workload, profile, build,
window and clock conditions matched; attribute the dominant worker separately.
An earlier instrumented X5000 run recorded paint/present wall totals, but mixed
startup and window sizes and did not include task CPU attribution. A matched
current idle/default/large comparison remains undone. Wall brackets are not CPU
counters and exclude Canvas JavaScript/raster performed before composition.
Avoid a single unbounded multi-case hardware run.

The earlier X5000 Aquarium measurement recorded approximately 20.34% for the
main task and 73.40% for an unidentified worker over 30.1 seconds. VNC overlapped
the tail; there was no idle baseline or worker stack. This does not establish
that presentation is the dominant CPU cost, or identify the worker as audio.
Larger tracker windows can also cause the page to draw and calculate more.

## Candidate changes, ordered by likely applicability

1. **Avoid unnecessary presentation work.** Normal presentation already uses
   dirty rectangles. `WindowSurfaceMorphOS::UploadRect` currently acquires the
   drawing pixels and waits before and after each friend-bitmap upload; measure
   rectangle count and present cost before testing a batched upload. Preserve
   source lifetime, native synchronization, errors, alpha and clipping. The
   private batching candidate is on hold: nested resize or destruction could
   replace or free the borrowed Cairo source or bitmap during native calls,
   before the generation guard checks them. A no-reentry guarantee is not
   established; batching extends an existing unproven per-rectangle risk.
   See the [workspace batch review](../../../notes/friend-batch-2026-10-30/README.md).
   Engine `bc695b5505` now reuses the cached bitmap for exposure only when it
   is current; otherwise it re-uploads. Its G4 correctness tests passed. A
   later [matched G4 pair](experiments/refresh-exposure-20261030/README.md)
   measured 11.42% fewer browser-main-task CPU ticks across 32 cover/restore
   cycles; this is one ordered pair, not a general or X5000 result. It targets
   exposure, not necessarily continuously animated pages. The earlier failed
   G4 CPU comparison remains separate and yielded no admissible result.
2. **Use the X1950 overlay for eligible video.** The actual X5000 test created,
   attached and cleanly detached a planar YUV420 overlay. See the [hardware
   evidence](experiments/cairo-x1950-20261029/README.md). A browser integration
   still needs color/range and visible pixel checks, clipping, resize, snapshots,
   lifetime and software fallback. A binary color key cannot correctly blend
   translucent DOM controls. This could reduce video conversion/scaling work;
   it does not accelerate ordinary HTML, JavaScript or Canvas, and no hardware
   CPU saving has yet been measured.
3. **Investigate native 2D primitives for bounded operations.** MorphOS documents
   hardware acceleration for supported bitmap alpha blits and scaling, with
   hardware-dependent behavior ([CyberGraphX SDK](https://morphos-team.net/sdk/cybergraphics.html)).
   Test exact premultiplied-alpha pixels, clipping, filters, source residency,
   upload and synchronization cost against Cairo on the actual card. Gecko's
   CPU-owned surfaces, readbacks and snapshots require coherence; these APIs do
   not automatically accelerate existing Cairo calls. Discard the approach if
   representative full-path CPU or correctness does not improve.

   The earlier X5000 alpha check was run before the X1950 swap, on the reported
   Radeon HD 5450/Cedar with ATIRadeon 52.48; its result file does not itself
   record the card identity. A premultiplied source `0x80402010` over zero
   produced RGB `0x201008` instead of `0x402010`, and the check reported 46
   destination-alpha policy mismatches. This rules out substituting that tested
   native blend for general Cairo premultiplied OVER, not every CGX operation or
   the later X1950. The check was not a timing benchmark. Opaque
   `ScalePixelArray` is also not a drop-in: its output would bypass the
   authoritative Cairo RAM surface, and the documented filter/rounding contract
   is insufficient for general web drawing. No complete browser scaling path
   or speed comparison has been demonstrated. See the [workspace alpha and scaling
   evidence](../../../notes/cgx-opaque-scale-2026-10-30/README.md).
4. **Investigate a TinyGL compositor as a larger project.** MorphOS TinyGL uses
   hardware acceleration ([TinyGL SDK](https://morphos-team.net/sdk/tinygl.html)).
   A G4 VM native-window presentation prototype passed pixels and resize, but
   its Skia GPU target failed a renderbuffer-limit query. X1950 browser GPU
   capability has not been established. A texture upload/composition prototype
   must prove real-device capabilities, alpha, clipping, resize, fallbacks and
   end-to-end CPU cost; it does not itself remove CPU JavaScript or rasterization.

## Results that constrain the choices

The shipped friend-bitmap upload improved the mixed X5000 test's callback rate
by 7.73% and conceptual Canvas work by 7.68% in two runs per arm; these are not
CPU usage, displayed FPS or a guarantee for websites. A direct-to-window upload
pair on G4 did not improve the measured fixture. SIMPLE refresh plus a coherent
snapshot improved fixed-work throughput on G4, but CPU utilization did not go
down; neither experiment proves an X5000 win.

Separate bundled/system Cairo image-domain tests on G4 produced mixed results
and were confounded by concurrent LAN staging and different vendor builds.
System Cairo is not a drop-in ABI-compatible replacement for Gecko's bundled
Cairo, and no whole-browser or X5000 benefit is established. The active OWB
path also uses Cairo image surfaces and native upload; it is not proof of an
already available hardware Cairo backend. See the [Cairo comparison](experiments/cairo-x1950-20261029/README.md)
and [TinyGL/overlay assessment](experiments/tinygl-2d-admission-20261029/README.md).

The existing [large-window Skia experiment](experiments/skia-scalar-row/browser-large-20261029/README.md)
showed no credible end-to-end gain in its single X5000 pair. Do not claim any
candidate lowers browser CPU until a matched hardware comparison demonstrates
it and retains exact-pixel and normal-exit checks.

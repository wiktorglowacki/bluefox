# NOTES-FONT-INTEGRATION.md — MorphOS gfxFT2 font backend (maintainer checklist)

Companion to `NOTES-FONTS.md` (§3(a), §5). The implementation is already in the
tree: `platform/gfx/thebes/gfxMorphOSFontList.{h,cpp}` (Android `gfxFT2FontList.*`
minus omnijar/IPC/face-cache; scans `MOSSYS:Fonts/_ttf` + `SYS:Fonts/_ttf`).
Each item is **file → anchor → replacement**; anchor = the exact (unique) text to
find. `$_topsrcdir` is old-configure.in's line-83 variable (the `platform/` tree);
`$_topsrcdir/../../..` is the dev/ workspace holding `vendor/freetype`.

## 1. platform/old-configure.in — FreeType without pkg-config

anchor:
```sh
AC_SUBST_LIST(GLIB_GMODULE_LIBS)

if test "$USE_FC_FREETYPE"; then
```
replacement:
```sh
AC_SUBST_LIST(GLIB_GMODULE_LIBS)

dnl MorphOS: FreeType is not in the SDK; static cross-built tree under
dnl dev/vendor/freetype (no cross pkg-config; a .pc for a later switch is at
dnl dev/vendor/pkgconfig/freetype2.pc).  Must stay above the cairo block
dnl (~4470) that derives FT_FONT_FEATURE/MOZ_ENABLE_CAIRO_FT/CAIRO_FT_CFLAGS.
case "$target" in
*-morphos*)
    FT2_CFLAGS="-I$_topsrcdir/../../../vendor/freetype/include"
    FT2_LIBS="-L$_topsrcdir/../../../vendor/freetype/lib -lfreetype"
    _HAVE_FREETYPE2=1
    AC_SUBST_LIST(FT2_CFLAGS)
    AC_SUBST_LIST(FT2_LIBS)
    dnl cross build cannot link tests; set by hand (2.13.3 has both)
    AC_DEFINE(HAVE_FT_GLYPHSLOT_EMBOLDEN)
    AC_DEFINE(HAVE_FT_LOAD_SFNT_TABLE)
    ;;
esac

if test "$USE_FC_FREETYPE"; then
```
This makes the existing in-tree-cairo code put `CAIRO_HAS_FT_FONT 1` into
`cairo-features.h` and set `MOZ_ENABLE_CAIRO_FT=1`, `CAIRO_FT_CFLAGS=$FT2_CFLAGS`.
cairo reads `HAVE_FT_*` via `#if`; `HAVE_FT_BITMAP_SIZE_Y_PPEM` is unused here.

## 2. platform/old-configure.in — link libfreetype

anchor:
```sh
  OS_LIBS="$OS_LIBS -ldl"
```
replacement (FreeType must stay last, after the cairo/pixman static libs that
reference FT_*; `OS_LIBS` ends the shared-library link line, rules.mk:772-775):
```sh
  OS_LIBS="$OS_LIBS -ldl -L$_topsrcdir/../../../vendor/freetype/lib -lfreetype"
```

## 3. platform/gfx/thebes/moz.build — build the sources

anchor:
```python
elif CONFIG['MOZ_WIDGET_TOOLKIT'] == 'morphos':
    EXPORTS += [
        'gfxPlatformMorphOS.h',
    ]
    SOURCES += [
        'gfxPlatformMorphOS.cpp',
    ]
```
replacement:
```python
elif CONFIG['MOZ_WIDGET_TOOLKIT'] == 'morphos':
    EXPORTS += [
        'gfxFT2FontBase.h',
        'gfxPlatformMorphOS.h',
    ]
    SOURCES += [
        'gfxFT2FontBase.cpp',
        'gfxFT2Utils.cpp',
        'gfxMorphOSFontList.cpp',
        'gfxPlatformMorphOS.cpp',
    ]
    CXXFLAGS += CONFIG['CAIRO_FT_CFLAGS']
```
Do not add `gfxFT2Fonts.cpp`/`gfxFT2FontList.cpp` (Android-bound).
`CAIRO_FT_CFLAGS` supplies `-I…freetype/include` for `cairo-ft.h`→`<ft2build.h>`.

## 4. platform/gfx/thebes/gfxPlatformMorphOS.cpp — use the real list

anchor:
```cpp
#include "gfxPlatformFontList.h"
```
replacement:
```cpp
#include "gfxMorphOSFontList.h"
#include "gfxPlatformFontList.h"
```

anchor: delete the placeholder `gfxMorphOSFontList` class (lines 20-66), from
`/*` + ` * Placeholder font list: no font backend is wired up yet (FreeType /`
through the class-closing `};` whose last method body is `return nullptr;`.
`CreatePlatformFontList()` below is unchanged (`new gfxMorphOSFontList()` now
resolves to the real class); optionally update the stub paragraph in
gfxPlatformMorphOS.h the same way.

## 5. platform/widget/morphos/nsLookAndFeel.cpp — GetFontImpl (proposal only)

anchor:
```cpp
bool
nsLookAndFeel::GetFontImpl(FontID aID, nsString& aName,
                           gfxFontStyle& aStyle,
                           float aDevPixPerCSSPixel)
{
    return false;
}
```
replacement (sizes are CSS px; the caller scales by aDevPixPerCSSPixel):
```cpp
bool
nsLookAndFeel::GetFontImpl(FontID aID, nsString& aName,
                           gfxFontStyle& aStyle,
                           float aDevPixPerCSSPixel)
{
    /* DejaVu is in the MorphOS base system, and all.js already maps the
     * x-western generics to it under XP_MORPHOS.  Refine per FontID later. */
    aName.AssignLiteral("DejaVu Sans");
    aStyle.style = NS_FONT_STYLE_NORMAL;
    aStyle.weight = NS_FONT_WEIGHT_NORMAL;
    aStyle.stretch = NS_FONT_STRETCH_NORMAL;
    aStyle.size = 12.0f;
    aStyle.systemFont = true;
    return true;
}
```

## 6. After configure: verify, and things not to do

- `grep -w MOZ_ENABLE_CAIRO_FT obj-morphos/config.status` → `'1'` (and
  `FT_FONT_FEATURE` → the `CAIRO_HAS_FT_FONT` define); the generated
  `obj-morphos/gfx/cairo/cairo/src/cairo-features.h` has `CAIRO_HAS_FT_FONT 1`;
  `dist/include/cairo/cairo-ft.h` exists; libxul's link ends with `-lfreetype`.
- Do **not** define `MOZ_ENABLE_FREETYPE` for morphos: it pulls `SkInitCairoFT()`
  (gfxPlatform.cpp:604) and `SkTypeface_cairo.h` (:100), but Skia's FT host is
  gtk-only (gfx/skia/moz.build:534-545) → undefined symbols at link. Text does
  not need it. Keep `HAVE_FONTCONFIG_FCFREETYPE_H` unset (else gfxFT2Utils.cpp
  prefers `FcFreeTypeCharIndex`). gfx/2d already defines `USE_CAIRO` and builds
  `ScaledFontCairo.cpp`, which `gfxMorphOSFont::GetScaledFont()` relies on.

## 7. Risks / deliberate choices

- **FT library lifetime**: `GetFTLibrary()` is lazy and is *not* shut down once a
  face has reached cairo (cairo's face caches outlive `gfxPlatformFontList::
  Shutdown()`, their destroy callback calls `FT_Done_Face`; `cairo_debug_reset_
  static_data()` runs later, in `~gfxPlatform`). `ShutdownFTLibrary()` fires from
  `~gfxMorphOSFontList` only while no cairo face exists — do not call it from
  `~gfxPlatformMorphOS`.
- **UVS**: `FT_Face_GetCharVariantIndex` is looked up with
  `PR_FindFunctionSymbolAndLibrary` (gfxFT2Utils.cpp:364-392); with a statically
  linked FreeType it may not be found → variation sequences fall back to the
  base glyph (no crash).
- **Single process only**: no `FontListEntry`/ContentChild IPC, no StartupCache
  face cache; enabling e10s later needs a content-process path.
- **Guest test required** (FT 2.13.3 is newer than FF52 expects): default text,
  Arial→Arimo, monospace, bold/italic, `@font-face`, a complex script.
- Empty/missing font dirs are tolerated (no abort); `PROGDIR:Fonts` not scanned.

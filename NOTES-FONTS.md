# NOTES-FONTS.md — MorphOS font backend research (Gecko 52 / Basilisk, powerfox-classic)

Research-only note (no builds, no code touched). Date: 2026-10-16.

**TL;DR** — The MorphOS SDK ships **no FreeType** (no headers, no `.fd`, no lib), so the
only usable FreeType is one we build from source and link statically. Together with the
in-tree cairo already linked into `gkmedias`, that makes the **gfxFT2 route (a)** the sane
plan: enable cairo's FT backend, add the existing `gfxFT2*` sources, and write a small
`gfxMorphOSFontList` that scans `MOSSYS:Fonts/_ttf` + `SYS:Fonts/_ttf` (OWB's dirs) and uses
`FT_New_Face` + `cairo_ft_font_face_create_for_ft_face`. Path (b) (cairo user-font API with
our own rasterizer) is a fallback with no advantage while FreeType is available.

## 1. What MorphOS offers, and what it does not

SDK = `dev/toolchain/.pkg/gg` (`MORPHOS_SDK`; `includestd/`, `os-include/`, `ppc-morphos/lib/`).

**FreeType: absent.** `find gg -iname '*ft2*'` → nothing; the SDK's only "freetype" is
`includestd/fontconfig/fcfreetype.h`. `pkgsrc/cross/ppc-morphos-sdk/PLIST` (sdk-20260529) has
exactly one freetype match (that same header) — no `freetype*.h`, no `freetype_lib.fd`, no `.a`.
`ppc-morphos/lib/libnix/libauto.a` provides `FontConfigBase.o`, `DiskfontBase.o`,
`HarfbuzzBase.o` but no FreeType/Cairo base and no `FT_*` symbols (`nm`).
Caveat: `obj-morphos/config/system_wrappers/{freetype/,ft2build.h,fontconfig/}` proves
nothing — `nsprpub/config/make-system-wrappers.pl` writes a wrapper for *every* line of
`config/system-headers` with no existence check (`config/Makefile.in:41-49`).

**OS font libraries that do have headers + fds**
- `os-include/fd/diskfont_lib.fd` (OpenDiskFont, AvailFonts, NewScaledDiskFont,
  Get/SetDiskFontCtrl); `os-include/diskfont/{diskfont.h,diskfonttag.h}` (OT_* tags),
  `libraries/diskfont.h`.
- `os-include/fd/bullet_lib.fd` (OpenEngine/CloseEngine/SetInfoA/ObtainInfoA/ReleaseInfoA);
  `proto|clib/bullet*`.
- `os-include/fd/glyph_lib.fd` (`GLYPH_GetClass()` only); `diskfont/glyph.h`.
- `os-include/fd/getfont_lib.fd`, `gadgets/getfont.h` (font requester).
- System fonts `iso/MorphOS/Fonts/*.otag|.font` are **not** TTFs: `file(1)` says "AmigaOS
  outline tag"; `Arimo.otag` is 340 bytes of big-endian tag list (`diskfonttag.h` OT_* codes,
  `OT_Indirect` values), no `cmap/glyf/head`. Rendered by diskfont/bullet, not by FreeType.

**Fontconfig — usable at API level.** Headers `includestd/fontconfig/{fontconfig.h,fcfreetype.h}`;
`os-include/fd/fontconfig_lib.fd` (246 entries: FcFreeTypeQuery*, FcFontMatch, FcFontList,
FcConfigSubstitute…); proto/clib/ppcinline headers (`ppcinline/fontconfig.h:642` = inline
`FcInit()`). The port builds with `-D_NO_PPCINLINE` (`old-configure.in:526-527`), so those
inline stubs are off; calling fontconfig.library needs fd2stub-generated stubs (like cairo).

**Harfbuzz**: `fd/harfbuzz_lib.fd` + `libraries/harfbuzz.h` exist, unused (tree harfbuzz is built).

**Cairo: not in the SDK** (no header, no fd). Only the 2010 kit:
`dev/vendor/morphos-cairo-kit/Cairo/usr/local/include/cairo/{cairo.h,cairo-ft.h,…}` +
`.../include/fd/cairo_lib.fd`; kit `cairo-features.h` = `CAIRO_HAS_FT_FONT 1`,
`CAIRO_HAS_USER_FONT 1`; fd exports `cairo_ft_*` (fd:245-249) and `cairo_user_font_face_*`
(139-147). The port already regenerates LVO stubs (`dev/scripts/fd2stub.py` →
`dev/vendor/morphos-libs/libcairo.a`); `nm` confirms `cairo_ft_font_face_create_for_ft_face`,
`cairo_ft_scaled_font_lock_face`, `cairo_scaled_font_create`, `cairo_user_font_face_*` are
present as stubs. **Cannot be verified from here** whether the guest's cairo.library v8.3
still exports those LVOs (2010 fd order) or has an FT backend — the `.library` files in
`iso/MorphOS/Libs/` are packed blobs (`file` = data; `readelf/nm` fail). Needs a guest test.

**Runtime (ISO)**: `Libs/` has `cairo.library`, `fontconfig.library`, `freetype.library`,
`ft2.library` (`$VER: ft2.library 1.16 (19.11.2019)`), `harfbuzz.library`,
`diskfont.library`; `Fonts/_ttf/` holds real TTFs (`Arimo-Regular.ttf`, `arl2*.ttf`, …).

**Current port state (context only)**: `MOZ_TREE_CAIRO=1`
(`obj-morphos/config/autoconf.mk:150`), in-tree cairo 1.10.28 compiled into `gkmedias`
(`gfx/cairo/cairo/src/moz.build:181`), `MOZ_ENABLE_CAIRO_FT` empty (`config.status`). The
system-cairo.library stub path is proven for the kit demo only (`PORTING-NOTES.md:195-203`).
The plan below works either way and does not depend on settling that question.

## 2. How OWB rendered text on MorphOS

OWB 1.23 = WebKit + BAL; `USE_GRAPHICS_MORPHOS` → `WTF_USE_FREETYPE=1`
(`cmake/AddGlobalCompilerFlags.cmake:225-231`); it built its own FreeType
(`cmake/SetCMakeVars.cmake:71` adds `../../libs/freetype/include`; the pkg-config freetype
check is commented out in `cmake/CheckPlatformFonts.cmake:69-77`). Backend = FreeType +
fontconfig + cairo-ft:
- Font dirs: `dist/Conf/font/fonts.conf:26-27` — `<dir>SYS:fonts/_ttf</dir>`,
  `<dir>MOSSYS:fonts/_ttf</dir>`; cache dir `SYS:Fonts/Fontconfig` (:31). `dist/OWB.readme:118-128`
  documents first-run indexing (`conf/font/fonts-<hash>.cache`) and the bundled "Download
  Fonts" script that unpacks MS core fonts into `sys:fonts/_ttf`.
- Matching: one-time `FcInit()` (`BAL/Fonts/WebCore/MorphOS/BCFontPlatformDataMorphOS.cpp:167-178`),
  then FcPatternCreate/Add*/FcConfigSubstitute/FcDefaultSubstitute/FcFontMatch (:60-104),
  `cairo_ft_font_face_create_for_pattern` (:105), `cairo_scaled_font_create` (:121).
- Glyphs: `cairo_ft_scaled_font_lock_face` + `FcFreeTypeCharIndex`
  (`BCSimpleFontDataMorphOS.cpp:100-118`, `BCGlyphPageTreeNodeMorphOS.cpp:45-60`), advances via
  `cairo_scaled_font_glyph_extents` (`BCSimpleFontDataMorphOS.cpp:127-141`), fallbacks via
  FcFontSort + FcFontRenderPrepare (`BCFontCacheMorphOS.cpp:43-56`).
- Drawing: `cairo_show_glyphs` (`BCFontMorphOS.cpp:106,132`), `cairo_glyph_path` (:157).
- Web fonts: `FT_Init_FreeType` + `FT_New_Memory_Face`
  (`BCFontCustomPlatformDataMorphOS.cpp:50-60`).
Takeaway: OWB needed no diskfont/bullet for web text — TTFs from `fonts/_ttf` matched by
fontconfig, rasterized by cairo-ft. That is our template.

## 3. The two realistic Gecko 52 paths

All of Gecko 52's cairo/freetype font code still exists (GTK/Android simply aren't selected):
`gfxFT2FontBase.{h,cpp}` (platform-neutral: `gfxFT2FontBase::gfxFT2FontBase` :15, `GetGlyph`
:33, `GetGlyphExtents` :95, `GetHorizontalMetrics` :112, `GetGlyphWidth` :172,
`SetupCairoFont` :181); `gfxFT2Utils.{h,cpp}` (`gfxFT2LockedFace` locks via
`cairo_ft_scaled_font_lock_face`, `gfxFT2Utils.h:27`; `GetMetrics` :51, `GetGlyph` :297,
`GetUVSGlyph` :325, `PR_FindFunctionSymbolAndLibrary` variant lookup :364-380);
`gfxFT2FontList.{h,cpp}` (Android flavour); `gfxFT2Fonts.{h,cpp}` (Android's `gfxFT2Font`,
optional).

### (a) gfxFT2FontBase/gfxFT2FontList route — recommended
Prerequisites:
1. A FreeType 2 dev tree for ppc-morphos (not in SDK; build from source, §4). FF52 needs
   little: `FT_New_Face`/`FT_New_Memory_Face`, `FT_Select_Charmap`, `FT_Set_Char_Size`/
   `FT_Set_Pixel_Sizes`, `FT_Get_Char_Index`, `FT_Load_Glyph`, `FT_Get_Kerning`,
   `FT_Get_Sfnt_Table` (+`TT_Header/TT_OS2/TT_Postscript`), `FT_MulFix`, optionally
   `FT_GlyphSlot_Embolden`, `FT_Load_Sfnt_Table`, `FT_Face_GetCharVariantIndex`.
2. A cairo with cairo-ft. Two variants:
   - **(a-in-tree, recommended)** enable the in-tree cairo FT backend: set
     `MOZ_ENABLE_CAIRO_FT` for morphos so `gfx/cairo/cairo/src/moz.build:93-100` compiles
     `cairo-ft-font.c` + `cairo-type1-subset.c` and exports `cairo-ft.h`, with
     `@FT_FONT_FEATURE@` substituted in `cairo-features.h.in:48`. In-tree cairo 1.10.28's FT
     backend needs **no** fontconfig: Fc use is inside `#if CAIRO_HAS_FC_FONT`
     (`cairo-ft-font.c:168-190`) and `cairo-fontconfig-private.h` supplies fallback constants.
     Everything stays inside libxul: no LVO guessing, no FT_Face/ABI mixing.
   - **(a-system)** reuse system cairo.library `cairo_ft_*` via the existing stubs and the
     kit's `cairo-ft.h`. Only valid if v8.3 kept the 2010 LVOs (unverifiable here), and it
     passes **our** `FT_Face` (static FreeType) into **their** cairo, built against some other
     FreeType. The tree warns about exactly this: "FT_Face is not good for sharing between
     libraries" (`gfx/2d/ScaledFontFontconfig.cpp:17-19`). Not recommended.
3. Plumbing already written for Android/GTK: `FT2FontEntry::CairoFontFace()`
   (`gfxFT2FontList.cpp:423-440`) calls `cairo_ft_font_face_create_for_ft_face` and attaches
   `FTUserFontData` via `cairo_font_face_set_user_data` (:386-397; class :284, destroy hook
   :307); `FT2FontEntry::CreateScaledFont()` (:170-221) builds `cairo_scaled_font_create`
   (synthetic oblique via the font matrix), `CreateFontInstance` :234, memory-face
   `CreateFontEntry` :247 (web fonts), `CreateFontEntry(FontListEntry)` :315,
   `CreateFontEntry(FT_Face…)` :373. The font object can be
   `class gfxMorphOSFont : public gfxFT2FontBase` — copy GTK's
   `gfxFontconfigFont : gfxFT2FontBase` (`gfxFcPlatformFontList.h:208-220`, created at
   `gfxFcPlatformFontList.cpp:865`) — which keeps the generic shaper chain (HarfBuzz/Graphite)
   instead of Android's FT-kerning-only `gfxFT2Font::ShapeText` (`gfxFT2Fonts.cpp:45-130`).
   `gfxFT2FontBase`/`gfxFT2Utils` compile as-is; only `gfxFT2Fonts.cpp:13-14`
   (`#include "gfxAndroidPlatform.h"`) is Android-bound, and `gfxAndroidPlatform.*` isn't
   even in this tree. FT library object: mirror `gfxFcPlatformFontList::GetFTLibrary()`
   (`gfxFcPlatformFontList.cpp:1676-1700`) but with `FT_Init_FreeType`/`FT_Done_FreeType`.
4. Enumeration. Android's `gfxFT2FontList.cpp` is the model but Android-specific
   (`gfxAndroidPlatform.h` :11, omnijar :996-1090, IPC `XRE_IsParentProcess()` +
   `ContentChild::SendReadFontList` :1179-1182, `FontListEntry`, StartupCache
   `FontNameCache`). Keep: `AppendFacesFromFontFile` (:951-993, `FT_New_Face` loop),
   `FindFontsInDir` (:1291-1352, scans `.ttf/.ttc/.otf`), `FT2FontEntry`/`FT2FontFamily`,
   `LookupLocalFont` :1483, `MakePlatformFont` :1561, `InitFontListForPlatform` :1462,
   `GetDefaultFontForPlatform` :1553 (Android returns nullptr — we must return a real
   family). For MorphOS: direct dir scan of `MOSSYS:Fonts/_ttf` + `SYS:Fonts/_ttf` (libnix
   `opendir/readdir` handles the assigns; `HAVE_DIRENT_H=1` already set), or
   `fontconfig.library` via fd2stub later. Family names from `FT_Face::family_name`/
   `style_name` (`CreateNamedFontEntry` :400-414).
5. Prefs: `font.name.*` generics in `modules/libpref/init/all.js` are all under `#ifdef
   XP_WIN` (:3191-…), so MorphOS gets no generic mapping; add an `#ifdef XP_MORPHOS` block
   (sans-serif → "Arimo", serif → "Bitstream Vera Serif", monospace → "Bitstream Vera Sans
   Mono") and/or return the first real family from `GetDefaultFontForPlatform`.
6. UI font: `widget/morphos/nsLookAndFeel.cpp:28-34` returns `false` from `GetFontImpl`.

Risks: FreeType version drift (§4); `AC_CHECK_FUNCS`-based `HAVE_FT_*` defines can't be
trusted cross-compiling — set them by hand; deleted Android paths must stay unreferenced;
the generic-family/default-font design decides whether `font-family:Arial` resolves (Arimo
is metric-compatible — a good default).

### (b) From-scratch font list + cairo user-font rasterizer
Only if (a) is impossible. Stubs exist (`cairo_user_font_face_create` + `set_init_func`/
`set_render_glyph_func`/`set_text_to_glyphs_func`; `…/fd/cairo_lib.fd:139-147`; present in the
port's `libcairo.a`). Needs our own rasterizer/glyph plumbing: FreeType's
`FT_Load_Glyph`+`FT_Render_Glyph` blitted into the ARGB32 image cairo passes to
`render_glyph` (then (a) is strictly simpler), or the OS bullet/glyph engine for `.otag`
fonts (5-function fd, no docs, tag-list format) — high risk, no benefit. Last resort only.

## 4. Build config: in-tree FreeType feasibility

- `platform/modules/` has **no** `freetype2` (UXP removed it); FF52 ESR upstream vendored
  FreeType there under `MOZ_TREE_FREETYPE`. No `MOZ_TREE_FREETYPE` reference exists anywhere
  in this tree's configure.
- What exists (`old-configure.in`): `:4384-4422` (inside `USE_FC_FREETYPE`, i.e. GTK)
  `PKG_CHECK_MODULES(FT2, freetype2 >= 6.1.0)` (:4389), `FT_Bitmap_Size.y_ppem` check and
  `AC_CHECK_FUNCS(FT_GlyphSlot_Embolden FT_Load_Sfnt_Table)` (:4396-4414); `:4487-4494` sets
  `FT_FONT_FEATURE`/`MOZ_ENABLE_CAIRO_FT`/`CAIRO_FT_CFLAGS` when `MOZ_TREE_CAIRO` (current
  state: `MOZ_TREE_CAIRO=1`, `MOZ_ENABLE_CAIRO_FT` empty). For MorphOS, `pkg-config
  freetype2` can never find anything (no `.pc`, no lib) — inject `FT2_CFLAGS`/`FT2_LIBS`.
- Feasible: FreeType is portable ANSI-C with an autotools build; `ppc-morphos-gcc`
  (pkgsrc `cross/ppc-morphos-gcc`) is a normal GCC cross target, and pkgsrc carries
  `graphics/freetype2` 2.15.0 for this toolchain family. Two consumption options:
  1. **Side-built static lib (recommended first)**: fetch source, build `libfreetype.a`
     with the cross GCC into `dev/vendor/morphos-libs/` (+ `include/`) via a
     `scripts/build-freetype.sh`; link via `OS_LIBS` for `*-morphos*` (hook exists,
     `old-configure.in:4946-4952`). Minimal build-system churn.
  2. **Restore `modules/freetype2`** (upstream FF52 layout) with a `moz.build` — normal
     dependency tracking, but must reproduce freetype's generated `ftmodule.h`/config;
     bigger platform-tree diff.
- Version: FF52-era code compiles against FreeType 2.6–2.10 (it even has
  `#ifndef FT_FACE_FLAG_COLOR` fallback, `gfxFT2Utils.cpp:13-15`); pin 2.9.1/2.10.4 if in
  doubt, or try pkgsrc's 2.15.0 and fall back. OWB's commented check asked for
  `freetype2>=9.0` (pkg-config libtool numbering; an ancient floor, any modern 2.x passes).

## 5. Recommended path, files, tasks

Recommend **(a)+(a-in-tree)**: static FreeType from source + in-tree cairo FT backend + the
existing `gfxFT2FontBase`/`gfxFT2Utils` + a new MorphOS font list scanning the TTF dirs OWB
uses. No dependency on unverified system-library LVOs; if the port later switches drawing to
system cairo.library, fonts keep working (they only need cairo-ft inside libxul).

Create:
- `platform/gfx/thebes/gfxMorphOSFontList.{h,cpp}` — adapted from `gfxFT2FontList.{h,cpp}`
  (`FT2FontEntry`-style entry, `gfxMorphOSFont : gfxFT2FontBase`,
  `InitFontListForPlatform` scanning `MOSSYS:Fonts/_ttf` + `SYS:Fonts/_ttf`, no omnijar/IPC,
  `LookupLocalFont`, `MakePlatformFont`, `GetDefaultFontForPlatform`).
- `scripts/build-freetype.sh` → `dev/vendor/morphos-libs/libfreetype.a` + `include/`.

Edit (small, gated on MorphOS):
- `platform/old-configure.in` (+`toolkit/moz.configure` if needed): for MorphOS set
  `FT2_CFLAGS`/`FT2_LIBS`, `FT_FONT_FEATURE="#define CAIRO_HAS_FT_FONT 1"`,
  `MOZ_ENABLE_CAIRO_FT=1`, `CAIRO_FT_CFLAGS`; define `HAVE_FT_GLYPHSLOT_EMBOLDEN`,
  `HAVE_FT_LOAD_SFNT_TABLE`; add `-L…morphos-libs -lfreetype` to `OS_LIBS`.
- `platform/gfx/thebes/moz.build` (morphos branch ~:107): add `gfxFT2FontBase.cpp`,
  `gfxFT2Utils.cpp`, `gfxMorphOSFontList.cpp`; export `gfxFT2FontBase.h`; add
  `CXXFLAGS += CONFIG['CAIRO_FT_CFLAGS']`. Only set `MOZ_ENABLE_FREETYPE` if the Skia-FT
  path (`skia/include/ports/SkTypeface_cairo.h` exists) is actually wanted.
- `platform/gfx/thebes/gfxPlatformMorphOS.{h,cpp}`: `CreatePlatformFontList()` → new list;
  add `GetFTLibrary()` + shutdown.
- `platform/modules/libpref/init/all.js`: `#ifdef XP_MORPHOS` font generics.
- `platform/widget/morphos/nsLookAndFeel.cpp`: real `GetFontImpl`.

Ordered tasks:
1. Build static FreeType for ppc-morphos; guest smoke test (`FT_Init_FreeType`,
   `FT_New_Face("MOSSYS:Fonts/_ttf/Arimo-Regular.ttf")`).
2. Wire FreeType into configure/`OS_LIBS`; enable `MOZ_ENABLE_CAIRO_FT` for morphos;
   confirm `dist/include/cairo/cairo-ft.h` appears and `gkmedias` links.
3. Add `gfxFT2FontBase.cpp`/`gfxFT2Utils.cpp` to the morphos thebes sources; fix fallout.
4. Write `gfxMorphOSFontList`; hook into `gfxPlatformMorphOS::CreatePlatformFontList`.
5. Prefs + `nsLookAndFeel::GetFontImpl`; verify generic families resolve.
6. Guest test: default text, Arial→Arimo, monospace, bold/italic, `@font-face`, complex
   script (HarfBuzz path).
7. Optional later: `fontconfig.library` substitution/fallback (fd + fd2stub), or the
   system-cairo.library switch (independent decision).

## 6. Open questions

1. **Font source**: rely on `SYS:Fonts/_ttf` + `MOSSYS:Fonts/_ttf` (Arimo/Bitstream Vera in
   the ISO) or also ship a font with Firefox (a bare install must render text)? Scan
   `PROGDIR:Fonts` too?
2. **FreeType provenance**: side-build (option 1) vs vendored `modules/freetype2`
   (option 2); which version — and does the user have a FreeType dev kit preference?
3. **cairo endgame**: in-tree cairo or system cairo.library? If system, `cairo_ft_*` LVOs
   must be guest-verified (the `(a-system)` risk).
4. **fontconfig.library** for OWB-style matching/substitution instead of scan+prefs: worth
   the fd2stub work?
5. **e10s/IPC**: confirm single-process so no `FontListEntry`/IPC plumbing is needed.
6. **System OTAG/bullet fonts**: ever needed (e.g. if `_ttf` is empty), or is "TTF only,
   like OWB" acceptable?
7. **Font cache**: scan each startup vs a names cache (OWB's `fonts-<hash>.cache`); measure
   first-run cost of ~150 faces on-device.

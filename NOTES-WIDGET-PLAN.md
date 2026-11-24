# PowerFox Classic → MorphOS — minimal widget layer plan (M4)

Scope: one `NS_WINDOW_CID` Intuition window that opens, attaches a docshell, loads a URL and paints
it through the **software** path (BasicLayerManager + cairo into a memory buffer). No chrome, no tabs,
no GL, no e10s. Plan only — nothing here is implemented. Paths are under `platform/` unless noted.

## 0. Decisions taken here (evidence in §3/§6)

- **OMTC off**: pref `layers.offmainthreadcomposition.force-disabled=true` → `nsBaseWidget` falls
  back to `BasicLayerManager`; no IPDL compositor, no GL.
- **One back buffer** (`AllocBitMap` 32-bit, locked via `LockBitMapTags`) per top-level window; each
  paint draws into it, each `IDCMP_REFRESHWINDOW` blits it to `win->RPort` inside
  `BeginRefresh/EndRefresh`.
- **Simple-refresh, non-GZZ windows** (MorphOS style guide `Tutorials/intuition.txt`).
- **No native child windows in M4**: the content document shares the top-level widget
  (`nsDocShell::GetMainWidget` returns the parent widget, `docshell/base/nsDocShell.cpp:6461`;
  in-process subdocuments paint into the same context, `layout/generic/nsSubDocumentFrame.cpp:376-399`).
- **Ports**: one `MsgPort` for all IDCMP (`WA_UserPort`) + one `MsgPort` as cross-thread wake-up.
  libnix has no `pipe()` (`MORPHOS-LIBNIX-GAP-SWEEP.md:38,211,245`), so
  `ScheduleNativeEventCallback` = `PutMsg`, loop = `Wait()` on both `mp_SigBit`s.

## 1. What the tree ships today

- `widget/moz.build:59-60` already does `DIRS += ['morphos']`; `:275-282` adds
  `LOCAL_INCLUDES ['/widget/morphos']`, which is how `widget/nsXPLookAndFeel.cpp:12`
  (`#include "nsLookAndFeel.h"`) picks up our stub; `:265` does `new nsLookAndFeel()` directly —
  **LookAndFeel needs no factory registration**.
- `widget/morphos/moz.build` compiles `nsLookAndFeel.cpp` only; `NativeGetColor` returns
  `NS_ERROR_NOT_IMPLEMENTED`, `GetFontImpl` false → XP defaults apply.
- `gfx/thebes/gfxPlatform.cpp:582-583` already selects `gfxPlatformMorphOS`; offscreen surfaces are
  `gfxImageSurface` (`gfxPlatformMorphOS.cpp:80-92`); content backend `CAIRO`
  (`gfxPlatform.cpp:458-465`, data draw targets at `:1324-1339`); in-tree cairo/pixman
  (`MOZ_TREE_CAIRO=1`) → no system cairo.library and no `cairo_morphos_surface` (OWB's backend).
- Native app support needs no work: `toolkit/xre/moz.build:31-34` falls back to
  `nsNativeAppSupportDefault.cpp` for unknown toolkits; a missing theme service is tolerated
  (`layout/base/nsPresContext.cpp:1622-1632`, `sNoTheme`) → M4 renders with XP/CSS theming.
- Startup **always** creates a hidden XUL window (`toolkit/xre/nsAppRunner.cpp:3724`,
  `xpfe/appshell/nsAppShellService.cpp:110-140`, `CHROME_ALL` 100×100 on non-Mac) — the first real
  user of `nsWindow`.
- Real-window path: `xpfe/appshell/nsWebShellWindow.cpp:153-206` (`do_CreateInstance(NS_WINDOW_CID)`
  → `SetWidgetListener` → `Create(parentWidget,nullptr,deskRect,&widgetInitData)` → chrome docshell
  `InitWindow(nullptr, mWindow, …)`), i.e. one widget per top-level window; `mBorderStyle`/
  `mWindowType` (`nsAppShellService.cpp:655-720`) select the native decoration.

## 2. Required vs stubbed

`nsBaseWidget` implements nearly everything; a subclass must still provide the 16 methods pure in
`widget/nsIWidget.h` and absent from `nsBaseWidget.h/.cpp` (audited by name): `Create, Show,
IsVisible, Move, Resize, Enable, IsEnabled, SetFocus, ConfigureChildren, Invalidate, SetTitle,
WidgetToScreenOffset, GetNativeData, DispatchEvent, SetInputContext, GetInputContext`.

| Component | M4 | Note |
|---|---|---|
| `nsWindow` NS_WINDOW_CID + NS_CHILD_CID | required | child = virtual area, no native window |
| `nsAppShell` NS_APPSHELL_CID | required | `do_GetService(kAppShellCID)` `toolkit/xre/nsEmbedFunctions.cpp:634` |
| `nsScreenManager` + `nsScreen` | required | `gfxPlatform::PopulateScreenInfo` `gfxPlatform.cpp:1094-1108`; `nsBaseWidget::GetWidgetScreen` |
| `nsLookAndFeel` | exists, extend | colors/fonts cosmetic in M4 |
| `nsIdleService` | trivial subclass | base is concrete (`widget/nsIdleService.h:113-149`), pattern `widget/gtk/nsIdleServiceGTK.h` |
| clipboard, DnD, transferable, format converter | stub/skip | callers tolerate absence; `nsBaseClipboard.cpp` not built for morphos (`widget/moz.build:230-233`) → stub self-contained |
| file/color picker, IME, menus, taskbar/dock, printing, theme, GfxInfo | skip / stub | not on the M4 path; printing already off; theme optional (§1); `services::GetGfxInfo()` optional (`gfxPlatform.cpp:570-572`) |
| `nsSound` (AHI) | stub `NS_OK` | `@mozilla.org/sound;1` create is checked by callers |
| `nsBidiKeyboard` | stub LTR | `nsContentUtils::GetBidiKeyboard()` handles failure; model `widget/PuppetBidiKeyboard.cpp` |

## 3. Compositor / paint path in this Gecko (52-era UXP)

- `nsBaseWidget::GetLayerManager` (`widget/nsBaseWidget.cpp:1410-1432`): if
  `ShouldUseOffMainThreadCompositing()` (`:1405-1408` → `gfxPlatform::UsesOffMainThreadCompositing`,
  `gfx/thebes/gfxPlatform.cpp:2156-2178`; pref name `gfx/thebes/gfxPrefs.h:498`) → `CreateCompositor()`
  (`:1292-1397`, `GPUProcessManager`, needs a `CompositorWidgetDelegate`), else
  `CreateBasicLayerManager()` (`:1434-1437`) → `BasicLayerManager(this)`.
  **Decision**: set the pref → BasicLayerManager; no `CompositorSession`, so gtk's
  `mCompositorWidgetDelegate` calls (`widget/gtk/nsWindow.cpp:2531,4143`) have no counterpart.
- The **widget drives painting**; Gecko only requests it via `nsIWidget::Invalidate`
  (`view/nsViewManager.cpp:626-631`). gtk's sequence: `StartRemoteDrawingInRegion` → `DrawTarget`
  (`widget/gtk/nsWindow.cpp:2266`, override `:6610-6613`), `gfxUtils::ClipToRegion` +
  `gfxContext::CreatePreservingTransformOrNull` (`:2297-2298`), `AutoLayerManagerSetup`
  + `listener->PaintWindow` (`:2317-2339`), `EndRemoteDrawingInRegion` + `DidPaintWindow`
  (`:2363-2365`). Minimal version of the same: `widget/PuppetWidget.cpp:1088-1101`.
- Base hooks to override: `StartRemoteDrawing` returns nullptr (`nsBaseWidget.cpp:1444-1448`);
  `EndRemoteDrawingInRegion`/`CleanupRemoteDrawing` are empty virtuals (`nsBaseWidget.h:410-423`).
  `AutoLayerManagerSetup` (`nsBaseWidget.h:373-382`, body `nsBaseWidget.cpp:918-933`) asserts
  `LAYERS_BASIC` and sets the layer manager's default target → a `gfxContext` over our `DrawTarget`
  is the whole requirement for the software backend.
- Listener plumbing: `nsIWidgetListener::WillPaintWindow/PaintWindow/DidPaintWindow`
  (`widget/nsIWidgetListener.h:130-145`) ← `nsViewManager::PaintWindow` (`view/nsViewManager.cpp:736-753`)
  ← `nsView::PaintWindow` (`view/nsView.cpp:1044-1051`); the view sets itself as widget listener in
  `nsView::AttachToTopLevelWidget` (`view/nsView.cpp:767`) from `nsDocumentViewer`
  (`layout/base/nsDocumentViewer.cpp:1494,2488,4641`). The `CreateCompositor`/`PCompositorWidget`
  IPC path (`widget/moz.build:264-273`) compiles but stays idle.

## 4. Files under `platform/widget/morphos/`

### `moz.build`
- `SOURCES += ['nsWindow.cpp','nsAppShell.cpp']` (**not** unified: `struct Window/List/Node` and
  `MsgPort` collisions — same reason gtk keeps `nsWindow.cpp` out of `UNIFIED_SOURCES`).
- `UNIFIED_SOURCES += ['nsScreenMorphOS.cpp','nsScreenManagerMorphOS.cpp','nsWidgetFactory.cpp',
  'nsIdleServiceMorphOS.cpp','nsSound.cpp']` (+ existing `nsLookAndFeel.cpp`).
- `LOCAL_INCLUDES += ['/widget','/widget/morphos']`; `FINAL_LIBRARY='xul'`.

### `nsAppShell.h/.cpp` — `class nsAppShell : public nsBaseAppShell`
- `Init()`: `mIDCMPPort=CreateMsgPort()`, `mWakePort=CreateMsgPort()`,
  `mSignalMask=(1<<mp_SigBit(a))|(1<<mp_SigBit(b))`; `return nsBaseAppShell::Init();`
- `ScheduleNativeEventCallback()` *(any thread)*: `PutMsg(mWakePort,&mWakeMsg)` — replaces gtk's
  pipe write (`widget/gtk/nsAppShell.cpp:258-263`).
- `ProcessNextNativeEvent(mayWait)`: `if (mayWait) Wait(mSignalMask);` drain wake port
  (`GetMsg`→`ReplyMsg`+`NativeEventCallback()`), drain IDCMP port (`GetMsg` → route by
  `imsg->IDCMPWindow` to `nsWindow::OnIDCMPMessage` → `ReplyMsg`), then paint each dirty window;
  return whether anything was handled.
- `GetMsgPort()` for `WA_UserPort`; `nsAppShellSingleton.h` provides init/shutdown/ctor.

### `nsWindow.h/.cpp` — `class nsWindow : public nsBaseWidget`
- `Create(aParent,aNativeParent,aRect,aInitData)`: toplevel/dialog/popup →
  `OpenWindowTags(WA_Left,WA_Top,WA_InnerWidth,WA_InnerHeight,WA_Title,WA_SkinInfo,
  WA_UserPort=appShellPort, WA_IDCMP=IDCMP_REFRESHWINDOW|NEWSIZE|MOUSEBUTTONS|MOUSEMOVE|RAWKEY|
  VANILLAKEY|INTUITICKS|ACTIVEWINDOW|INACTIVEWINDOW|CHANGEWINDOW|CLOSEWINDOW,
  WA_Flags=WFLG_SIMPLE_REFRESH|DRAGBAR|DEPTHGADGET|CLOSEGADGET|SIZEGADGET|ACTIVATE from
  mBorderStyle/mWindowType, TAG_DONE)` + back buffer; child → no native window, parent + offset.
- `Destroy()`: drop this window's messages from the port, `CloseWindow`, free buffer, unregister.
- `Show/IsVisible/IsEnabled/Enable/SetFocus`: booleans; `Show` → `HideWindow`/`ShowWindow`,
  `SetFocus` → `ActivateWindow`. `Move(x,y)`: `MoveWindow(mWindow,dx,dy)` from `GetScreenBounds()`.
- `Resize(x,y,w,h,repaint)`: `SizeWindow`/`ChangeWindowBox`, realloc buffer on size change, then
  `mWidgetListener->WindowResized(...)` + invalidate all.
- `GetBounds/GetClientBounds` → `(0,0,inner w,inner h)`; `GetScreenBounds`/`WidgetToScreenOffset` →
  client origin `(win->Left+win->BorderLeft, win->Top+win->BorderTop)`; `GetDPI` → 96 (base default).
- `Invalidate(rect)`: union into `mDirtyRegion`; `PutMsg` a paint request to the app shell.
- `ConfigureChildren(...)`: store clip rects only (`StoreWindowClipRegion`).
- `SetTitle(s)`: `SetWindowTitles(mWindow, utf8, NULL)`. `SetInputContext/GetInputContext`: store and
  return `InputContext` (no native IME).
- `GetNativeData(t)`: `NS_NATIVE_WINDOW`/`NS_NATIVE_WIDGET` → `mWindow` (native handle, as on
  gtk/Windows); `NS_NATIVE_DISPLAY` → pub screen; `NS_NATIVE_SHELLWIDGET` → toplevel; else nullptr.
- `DispatchEvent(e,st)`: `st=eIgnore; listener=GetListener(); if (listener) st=listener->
  HandleEvent(e,mUseAttachedEvents); return NS_OK;` (gtk verbatim).
- `StartRemoteDrawingInRegion(region,&mode)`: `*mode=BufferMode::BUFFER_NONE`; return the cached
  `DrawTarget` over the locked buffer, translated to the client origin.
  `EndRemoteDrawingInRegion(dt,region)`: `dt->Flush()` only — the blit happens on refresh.
- `OnIDCMPMessage(imsg)`: `REFRESHWINDOW` → `BeginRefresh(win); BltBitMapRastPort(bm,0,0,win->RPort,
  BorderLeft,BorderTop,w,h,0xC0); EndRefresh(win,TRUE);` (fallback `ClipBlit`, §8/Q2);
  `NEWSIZE` → resize buffer + full repaint; `CHANGEWINDOW` → `WindowMoved`; `CLOSEWINDOW` →
  `RequestWindowClose`; `ACTIVEWINDOW/INACTIVEWINDOW` → `WindowActivated/Deactivated`;
  `MOUSEBUTTONS` → down/up `WidgetMouseEvent` (Code `IECODE_LBUTTON/RBUTTON/MBUTTON`);
  `MOUSEMOVE` → move event (minus `BorderLeft/Top`, relative if `IEQUALIFIER_RELATIVEMOUSE`);
  `RAWKEY/VANILLAKEY` → keys (M4b `nsMorphOSKeymap`), wheel `NM_WHEEL_UP/DOWN` → `eWheel`;
  `INTUITICKS` → let Gecko flush.
- `Paint(region)` (driven by the app shell): `WillPaintWindow` → `gfxContext` over the DrawTarget →
  `AutoLayerManagerSetup(this,ctx,BufferMode::NONE)` → `listener->PaintWindow(this,region)` →
  `EndRemoteDrawingInRegion` → `DidPaintWindow` → blit the region.

### `WindowSurfaceMorphOS.h/.cpp` — gtk `WindowSurfaceProvider` analogue
- `Allocate(w,h)`: `AllocBitMap(w,h,32,BMF_DISPLAYABLE|BMF_MINPLANES|BMF_SPECIALFMT|
  (PIXFMT_*<<24), screen->RastPort.BitMap)`; `LockBitMapTags(LBMI_BASEADDRESS,&mBase,
  LBMI_BYTESPERROW,&mStride,TAG_DONE)`; build the `DrawTarget` once (cached; children get it offset;
  open question 1). `Free()`: `UnLockBitMap` + `FreeBitMap`.

### `nsScreenMorphOS.h/.cpp` (`nsBaseScreen`) + `nsScreenManagerMorphOS.h/.cpp`
- Screen: `LockPubScreen(NULL)` → copy `Width/Height`/depth → `UnlockPubScreen`; implement
  `GetId/GetRect/GetAvailRect/GetPixelDepth/GetColorDepth`.
- Manager: one cached screen; `ScreenForRect`/`GetPrimaryScreen` → it; `GetNumberOfScreens`=1;
  `ScreenForNativeWidget(void*)` → screen; `GetSystemDefaultScale`=1.0.

### `nsWidgetFactory.cpp`
- Ctors `NS_GENERIC_FACTORY_CONSTRUCTOR(nsWindow)`, `…_SINGLETON_CONSTRUCTOR(nsIdleServiceMorphOS,
  …::GetInstance)`, `…_CONSTRUCTOR(nsScreenManagerMorphOS)` (+ stubs later).
- CIDs: `NS_WINDOW_CID`, `NS_CHILD_CID` (both → nsWindow), `NS_APPSHELL_CID`,
  `NS_SCREENMANAGER_CID`, `NS_IDLE_SERVICE_CID`; later `NS_SOUND_CID`, `NS_CLIPBOARD_CID`,
  `NS_TRANSFERABLE_CID`, `NS_HTMLFORMATCONVERTER_CID`, `NS_BIDIKEYBOARD_CID`.
- Contracts (string lookups): `@mozilla.org/gfx/screenmanager;1`, `…/widget/idleservice;1`,
  `…/widget/clipboard;1`, `…/sound;1`, plus cosmetic `…/widget/appshell/morphos;1`,
  `…/widgets/window/morphos;1` (nothing cross-platform uses those — verified).
- Module `NSMODULE_DEFN(nsWidgetMorphOSModule)=&kWidgetModule;`, ctor `nsAppShellInit`
  (`nsAppShellSingleton.h`), dtor `nsLookAndFeel::Shutdown(); nsAppShellShutdown();` (uikit
  `widget/uikit/nsWidgetFactory.mm:54-71`).

### `nsIdleServiceMorphOS.h/.cpp`
- `class nsIdleServiceMorphOS : public nsIdleService` with `GetInstance()` and `PollIdleTime()` returning false.

### `nsLookAndFeel` (extend; optional for M4)
- `NativeGetColor`: a handful of IDs from `screen->DrawInfo->dri_Pens[PEN_*]` + `GetRGB32`; the rest
  keeps returning NOT_IMPLEMENTED so XP defaults stay in charge.

## 5. Build-system / config touch points

- `widget/morphos/moz.build`: new source list (§4). No change needed in `widget/moz.build`.
- Later: add `'morphos'` to `widget/moz.build:230-239` (or reference `../nsBaseClipboard.cpp`)
  when the clipboard stub becomes a real `nsBaseClipboard` subclass.
- Default prefs (app prefs file, guarded): `layers.offmainthreadcomposition.force-disabled=true`,
  `layers.acceleration.disabled=true`, `gfx.canvas.azure.accelerated=false`, `webgl.disabled=true`,
  `layers.tiles.adjust=false`.
- **Module registration risk**: `NSMODULE_DEFN` uses the `.kPStaticModules` section
  (`xpcom/components/Module.h:135-150`), ordering checked in `toolkit/library/libxul.mk:38`
  (`config/expandlibs_exec.py:48` merges it). `gg/ppc-morphos/lib/ldscripts/morphos.x` has **no**
  rule for it → orphan section; verify with `nm` on libxul, else add the section to `morphos.x`
  (toolchain patch under `dev/toolchain/patches/`).
- No changes needed: `toolkit/xre/moz.build`, `gfx/thebes/*` (XP_MORPHOS branch exists),
  `widget/nsXPLookAndFeel.cpp`, `widget/moz.build` IPDL list. Use `MOZ_WIDGET_MORPHOS` (set by
  `toolkit/moz.configure`) for widget-layer conditionals in shared code.

## 6. Intuition/SDK call map

- Window: `OpenWindowTags/CloseWindow/HideWindow/ShowWindow/ChangeWindowBox/SizeWindow/MoveWindow/
  SetWindowTitles/ModifyIDCMP`; tags `WA_Left/Top/InnerWidth/InnerHeight/Title/Flags/IDCMP/
  SkinInfo/UserPort` (`intuition.h:756` — "ModifyIDCMP(win,NULL) will not free it"), `WA_Parent`
  (`:786`, popups later); flags `WFLG_SIMPLE_REFRESH|DRAGBAR|DEPTHGADGET|CLOSEGADGET|SIZEGADGET|
  ACTIVATE` (`intuition.h:546-564`).
- Events: `Wait`/`SetSignal` on the two `mp_SigBit`s, `GetMsg`/`ReplyMsg`; `struct IntuiMessage`
  {Class,Code,Qualifier,MouseX,MouseY,IDCMPWindow}; `IDCMP_*` (`intuition.h:411-442`).
  `IDCMP_SIZEVERIFY` deliberately **not** subscribed (no reply protocol needed).
- Refresh/blit: `BeginRefresh`/`EndRefresh(win,TRUE)`; `BltBitMapRastPort` (minterm 0xC0),
  fallback `ClipBlit`; `AllocBitMap/FreeBitMap/GetBitMapAttr`; `LockBitMapTags(LBMI_BASEADDRESS,
  LBMI_BYTESPERROW,…)`+`UnLockBitMap` (`cybergraphx/cybergraphics.h:168-174`);
  screen format via `GetCyberMapAttr(…,CYBRMATTR_PIXFMT/DEPTH)`.
- Screen: `LockPubScreen(NULL)`/`UnlockPubScreen(NULL,screen)`; `Screen->Width/Height/
  RastPort.BitMap/DrawInfo` (`intuition/screens.h:106-150`).
- Keys later (M4b): `IDCMP_VANILLAKEY` (ASCII), `IDCMP_RAWKEY` + `devices/rawkeycodes.h`,
  `MapRawKey` (keymap.library), wheel `NM_WHEEL_UP/DOWN` 0x7A/0x7B (`devices/inputevent.h:167-177`).
  Clipboard later (M6): `clipboard.library` (`os-include/libraries/clipboard.h`).

## 7. How M4 is proven (no chrome needed)

1. **Widget-only harness (recommended first)**: create the widget via
   `do_CreateInstance(NS_WINDOW_CID)` at 800×600, then `nsWebBrowser` +
   `InitWindow(0, widget, …)` + `Create()` + `LoadURI(about:mozilla)` (the parent-widget path of
   `embedding/browser/nsWebBrowser.cpp:1150-1168`, so no internal child widget) and run
   `nsAppShell::Run()`. Expected: window appears, white blit, then the page paints.
2. **Regression**: the hidden window XRE creates at startup must open, paint and survive;
   diagnostics via `MOZ_LOG=WidgetDraw:5`, an env var to dump the buffer, `kprintf` on open/size.

## 8. Open questions

1. **Format/endianness**: which `SurfaceFormat` matches `PIXFMT_ARGB32`/`PIXFMT_BGRA32` on
   big-endian PPC for `Factory::CreateDrawTargetForData` (cairo ARGB32 byte order vs
   `B8G8R8A8`/`R8G8B8A8`)? Test with known colours; keep an R/B-swap fallback in the blit.
2. **Blit clipping**: does `BltBitMapRastPort` honour the layer clip region installed by
   `BeginRefresh`, or must the DamageList be walked / `ClipBlit` used? (flicker/overdraw on resize).
3. `LockBitMapTags` on a non-screen `AllocBitMap` bitmap: is `LBMI_BASEADDRESS` direct memory for
   the bitmap's lifetime, or copy-in/copy-out (lock per paint)? Decides DrawTarget caching.
4. Client↔outer geometry semantics of `WA_Left/Top` + `WA_InnerWidth/Height` and of
   `ChangeWindowBox`/`SizeWindow` (with/without GZZ) — SDK prose is thin; confirm against
   `win->BorderLeft/Top/Right/Bottom`.
5. `.kPStaticModules` ordering with `morphos.x` (§5): is the widget module registered at all
   without a linker-script change?
6. Does the `Wait()`-based loop coexist with NSPR timers / main-thread `PR_Poll` users (profile
   lock, `nsITimer`)? Same contract as gtk's pipe, but `nsBaseAppShell`'s starvation/dummy-event
   logic must be re-verified in-guest.
7. First paint before `IDCMP_NEWSIZE`: Intuition may resize/fit the window after creation (skins,
   `WA_SkinInfo`) — plan a full repaint after the first `NEWSIZE`.
8. `GetNativeData(NS_NATIVE_WIDGET)`: `struct Window*` (native handle, as gtk/Windows; then
   `nsBaseWidget::CreateChild` passes it as `nsNativeWidget`) or `this`? Child widgets depend on it.
9. Debug assertion "Only plugin or popup widgets can be children!" (`view/nsViewManager.cpp:599`)
   fires for any non-plugin child widget — decide in M5 whether NS_CHILD_CID becomes a real
   `WA_Parent` Intuition window (needed for plugins and menus).

## Resolution (maintainer note, 2026-10-16)

- **`.kPStaticModules` / linker script (open question 5): no toolchain patch needed.**
  The MorphOS `ld` accepts both mechanisms (`ppc-morphos-ld --help` →
  `--section-ordering-file FILE  Sort sections by statements in FILE`; GNU
  `INSERT BEFORE` scripts work too — the probe in `build/autoconf/expandlibs.m4` is
  what set `EXPAND_LIBS_ORDER_STYLE=section-ordering-file`).  In this tree
  `SYMBOL_ORDER` is never assigned, so `expandlibs_exec.py`'s ordering file is
  inert and the module pointers are ordered purely by *link order* (the
  `StaticXULComponentsStart`/`End` sentinel objects plus the deterministic
  `.desc` object order from `expandlibs_exec --uselist`).  `ld` merges all
  `.kPStaticModules` input fragments into one output section in input order, so
  the sentinel-first/last invariant holds; `toolkit/library/libxul.mk`'s
  `LOCAL_CHECKS` (`nm -g | grep _NSModule$`) verifies it at link time and will
  fail loudly if that ever changes.
- **Synthetic check** (2026-10-16, `/tmp/opencode/kp`): four objects placing
  pointers in `.kPStaticModules` (start, two middles, end) link into one
  `PROGBITS` section with contents `00000011 00000022 00000033 00000044` —
  i.e. exactly the link order — and `ld` does not warn about the orphan
  section.

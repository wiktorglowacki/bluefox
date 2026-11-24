# BlueFox branding and artwork

BlueFox is the user-visible browser name. The window/menu branding, About,
Preferences category, default user-agent choice label and network messages use
that name; original PowerFox developer Jazzzny remains credited. The approved
BlueFox artwork is now copied unchanged into the existing branding filenames.

## Supplied artwork and installed files

The supplied collection is `$MORPHOS_WORK/bluefox-artwork/README.md`.
Its approved Blender model, packed texture, 1024px front-render master and source
scripts remain unchanged there. No artwork was regenerated or redrawn. The
master logo SVG embeds the exact 1024px raster; the wordmark and monochrome
marks are true vector paths without font or external resource dependencies.

All browser paths below are relative to `basilisk/branding/powerfox/`. Dimensions
were measured from the supplied files and verified after copying.

| Installed destination | Current format and dimensions | Consumer |
| --- | --- | --- |
| `default16.png`, `default32.png`, `default48.png`, `content/icon48.png`, `content/icon64.png`, `mozicon128.png` | RGBA PNG, 16²/32²/48²/48²/64²/128², transparent padding | Browser chrome icons; GTK native copies also remain matched. |
| `content/about-logo.png`, `content/about-logo@2x.png` | Transparent RGBA PNG, 192² and 384² | Home logo at 192 CSS pixels, normal/high-DPI; first file also supplies notifications. |
| `content/about-logo-bloom.png` | Transparent RGBA PNG, 384² | About logo at 192 CSS pixels; supplied export has no added bloom. |
| `content/about-wordmark.svg` | Outlined SVG, 212×48 / viewBox `0 0 212 48` | Light BlueFox wordmark above the About version, on the dark backdrop. |
| `content/about-background.png` | Opaque RGB PNG, 2002×1100 | About backdrop, preserving existing CSS layout and white text. |
| `content/identity-icons-brand.svg` | SVG 32×32, viewBox `0 0 40 40`, `currentColor` paths | Identity UI and custom Preferences category emblem. |
| `content/silhouette-40.svg` | SVG 40×40, viewBox `0 0 40 40`, `currentColor` paths | Packaged silhouette; no active direct consumer found. |
| `content/about.png` | Retained legacy 300×236 RGBA PNG | Packaged legacy PowerFox asset; no active direct consumer found, and no replacement was supplied in the filename mapping. |

`content/jar.mn` keeps the chrome paths stable on MorphOS. It maps
`default16.png`/`default32.png`/`mozicon128.png` to chrome
`icon16.png`/`icon32.png`/`icon128.png`. The About layout remains in
`content/aboutDialog.css`; home normal/high-DPI consumers remain in
`basilisk/base/content/abouthome/aboutHome.css`. The 13 replaced browser files
total 695,365 bytes, compared with 1,227,325 before replacement; this is asset
payload size, not a measured startup or rendering speedup.

The supplied collection also includes dark/light 212×64 "for MorphOS" lockups,
the 1024px detailed logo and the editable Blender source. These are available
for later packaging or site use; the existing About UI consumes the 212×48
wordmark. No new domain, update service, layout or installer is introduced.

## MorphOS desktop icon

Normal/selected Ambient sources are preserved in `morphos/branding/bluefox/` as
`bluefox-{normal,selected}-{64,128}.png`. All four are transparent RGBA PNGs.
The selected export adds the supplied cyan backplate. These are supplied images,
not encoded native `.info` icons. No `.info` was supplied, tracked in the app or
packaged by the existing MorphOS branding rule.

Native `.info` encoding/launcher integration and visual checks are still needed:
normal/selected state, tool types, launcher target and protections. The current
launcher paths and build identity stay compatible. No further art exports are
needed for active browser consumers; native icon packaging remains separate.

## Other-platform files already in the branding directory

The shared build rule gates these to Windows, Cocoa or GTK; they are not extra
MorphOS art requirements. Retain them until those platforms are deliberately
rebranded. They can be generated from the same masters later.

| Platform/assets | Current file sizes |
| --- | --- |
| GTK `default16.png`, `default32.png`, `default48.png`, `mozicon128.png` | 16², 32², 48², 128² PNG |
| Windows `firefox.ico`; `document.ico` | App: 48²; document: 16²/32²/48²/256² ICO entries |
| Windows `VisualElements_70.png`, `VisualElements_150.png` | Actual pixel dimensions **126² and 270²**, not the sizes suggested by the filenames |
| Windows `appname.bmp`, `wizHeader.bmp`, `wizHeaderRTL.bmp`, `wizWatermark.bmp` | 479×184, 150×57, 150×57, 164×314 BMP |
| Cocoa `firefox.icns` | 16²/32²/128²/256²/512² ICNS entries |
| Cocoa `document.icns`, `disk.icns` | 16²/32²/128²/256²/512² plus 512px@2× (1024²) ICNS entries |
| Cocoa `background.png` | 512×320 RGB PNG disk-image background |

## Compatibility and remaining rename work

The branding directory remains named `powerfox`, as do the `powerfox` executable,
internal app name/basename, application ID, vendor, remoting name, profile paths,
pref keys, chrome URLs, JS object names and historical release evidence. This
keeps installed profiles, extensions and launchers compatible. In particular,
`platform/netwerk/protocol/http/nsHttpHandler.cpp` has a PowerFox-specific
Cloudflare compatibility token branch; changing the internal app name would
change network-visible behavior. The default user-agent **choice label** changes;
the user-agent bytes and override values do not.

`configure.sh` sets the visible display name to BlueFox; the app's existing
`application.ini` generation can emit it as `CodeName`, while `Name=PowerFox`
remains the compatibility identity. Both CPU lanes must still select this brand
with `--with-branding=basilisk/branding/powerfox` (the e5500 recipe does; private
G4 validation recipes must also pass it).

Repository names, release tag history, package/drawer names, `RunPowerFox`,
`UpdatePowerFox`, their external templates, and the existing
`https://powerfox.morphos.me` vendor link are not changed here. No BlueFox domain,
update service or URL has been invented. Automatic updating remains disabled.
A later packaging change can add a BlueFox launcher while preserving old paths.
The supplied assets and source hashes are recorded in
`morphos/branding/bluefox/artwork-provenance.json`. Existing PowerFox artwork
licence notices remain with the retained legacy and other-platform assets.
`basilisk/branding/powerfox/BLUEFOX-ARTWORK.md` describes the new artwork
provenance and includes the supplied Red Hat Display/OFL attribution link.
The handoff did not specify a separate author/licence for the new logo and marks.

Static checks verify all 73 supplied manifest hashes, unchanged copies of the 13
browser assets, PNG dimensions/alpha and vector-only SVG content, unchanged
compatibility identity and branding-manifest source resolution. Mac visual
verification and native packaging are part of the enclosing release validation;
they are not established by this source integration. No native desktop icon has
been installed.

### 57.3 update

57.3 renames the identity below the surface: `MOZ_APP_BASENAME=BlueFox`, so the
binary, `dist/bluefox`, `MOZ_APP_NAME` and RemotingName are `bluefox`;
`MOZ_APP_VENDOR=BlueFox` (owner, 2026-11-19) is the one place that feeds
`application.ini` `Vendor=` and `brand.properties` `vendorShortName`/
`vendorFullName`. The user-agent bytes are unchanged: the UA token comes from
`MOZ_APP_UA_NAME=BlueFox` (branding `configure.sh`), not from `Name=`, and the
`nsHttpHandler.cpp` Basilisk token branch already accepts `BlueFox`.
Profiles stay in `PROGDIR:Profiles` (no name in that path); `MOZ_APP_PROFILE=
jazzzny/powerfox` keeps the legacy `$HOME/.jazzzny/powerfox` fallback where
57.2 had it. Prefs `powerfox.*` are now `bluefox.*`; libpref copies an old
user value once at load until 58.x. The branding directory, chrome URLs,
JS object names, component contract IDs, log file names and diagnostic stderr
prefixes still say PowerFox. `RunPowerFox`/`UpdatePowerFox` live outside this
repo (`dev/scripts`) and are not renamed here.

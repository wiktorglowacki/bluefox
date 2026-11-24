# BlueFox artwork

The active browser PNG/SVG artwork was supplied in the approved BlueFox for
MorphOS collection. Files were copied unchanged from its `browser-assets/`
directory; the detailed logo is derived from the approved Blender front render.
The wordmark and monochrome marks are vector paths; no font download or font
installation is required. The wordmark uses outlines of Red Hat Display; its
supplied attribution and SIL Open Font License are in
[BLUEFOX-WORDMARK-OFL.txt](BLUEFOX-WORDMARK-OFL.txt).

The handoff did not state a separate artwork author or licence for the new logo
and marks. This notice records their supplied provenance without assigning a new
licence. The existing `LICENSE` describes retained PowerFox artwork, including
non-MorphOS platform icons/installers;
it does not assign that licence to the new BlueFox assets.

The original collection, Blender model and texture remain unchanged at
`$MORPHOS_WORK/bluefox-artwork/`. The repository records the master
and installed-file hashes in `morphos/branding/bluefox/artwork-provenance.json`.
Native Ambient normal/selected PNG sources are retained alongside that receipt;
encoding and testing a native `.info` launcher remains packaging work.

`content/about.png` (300x236, shown by the `about:` page) is composed from the
approved assets only: a centre crop of `about-background.png`, `about-logo@2x.png`
scaled to 150 px and `about-wordmark.svg` at its native 212x48. It replaces the
PowerFox logo-and-wordmark image that the first BlueFox build still showed there.

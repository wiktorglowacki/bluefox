# Bundled add-ons

`uBlock0@raymondhill.net.xpi` is locally patched: `bootstrap.js` waits for
`browser-delayed-startup-finished` before creating the windowless browser and
background page (30 s fallback; immediate start if a browser window already
exists; if the notification is missed, the same poll starts after 5 minutes).
`js/vapi-background.js`: the legacy toolbar-button path, which this
application takes because its platform version is the UXP milestone (6.x),
places the button through CustomizableUI (`addWidgetToArea` once, then
`ensureWidgetPlacedInWindow`), so its position is saved; appended by hand it
showed for one session only. Nothing else changed; upstream 1.16.6.1 is
otherwise intact. Repack: `zip -X` of the two changed members into the
existing archive, member order and all other members unchanged.
A start that is still pending (observer and timer armed, background page not
yet created) is cancelled by `shutdown()`, so disabling or removing uBlock in
that window does not start it later; a second `startup()` does not arm a
second start.
`install.rdf`: version 1.16.6.1.2 (above upstream 1.16.6.1 and the earlier
bundled 1.16.6.1.1, below any 1.16.6.2), so a profile that already has either is upgraded to the bundled copy on the
first start of a new build (the engine checks the bundled add-ons whenever the
build ID changes).

None of the three is checked for updates: `basilisk.js` sets
`extensions.<id>.update.enabled` to `false` for each (background and manual
checks), so the patched uBlock is not replaced by an upstream release. The
XPIs are unchanged by this; to update one, replace the bundled file.

| File | Version | Upstream release | SHA-256 | License |
| --- | --- | --- | --- | --- |
| `extensions/uBlock0@raymondhill.net.xpi` | 1.16.6.1.2 (1.16.6.1 patched) | <https://github.com/UCyborg/uBlock-for-firefox-legacy/releases/tag/1.16.6.1> | `1d2045716634ebc1f18201a274aa87cf2f470c988dce6c06f0211be4a9cbe7bb` | GPL-3.0-or-later |
| `extensions/jid1-TSgSxBhncsPBWQ@jetpack.xpi` | 1.2.0 | <https://github.com/WindClan/h264ify-legacy-firefox/releases/tag/1.2.0> | `10c9ec60ba4d575cb87f6184fea3236917e6838e606e4a91a9688919f91b2de7` | MIT |
| `extensions/privelem@adoxa.xpi` | 0.4 | <https://forum.palemoon.org/viewtopic.php?f=46&p=277531> | `e189e39cf1e83fabae445c1dc7bc92f78b5b25b9933fb45c43b1978408983469` | MIT |

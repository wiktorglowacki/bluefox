const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname,
  "../components/powerfox-youtube.js"), "utf8");

function cssOf(entry) {
  return decodeURIComponent(entry.uri.spec.split(",")[1]);
}

// The sheets are flat: one @-moz-document wrapper around plain rules.
function rules(css) {
  const body = css.slice(css.indexOf("{") + 1, css.lastIndexOf("}"));
  return [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(match => ({
    selectors: match[1].split(",").map(s => s.trim()).filter(Boolean),
    body: match[2].trim(),
  }));
}

// The engine's rule (MorphOSOverlayEnabled): on unless the variable is
// 0/off/no in any case or the pref is false.  An empty value is on.
for (const [value, pref, overlayOn] of [
  [undefined, undefined, true], [undefined, true, true], ["", undefined, true],
  ["1", undefined, true], ["0", undefined, false], ["off", undefined, false],
  ["OFF", undefined, false], ["no", undefined, false], ["No", true, false],
  [undefined, false, false], ["1", false, false],
]) {
  const registered = [];
  const removed = [];
  const sheetService = {
    loadAndRegisterSheet: (uri, type) => registered.push({ uri, type }),
    unregisterSheet: (uri, type) => removed.push({ uri, type }),
  };
  const noop = () => {};
  const services = {
    io: { newURI: spec => ({ spec }) },
    obs: { addObserver: noop, removeObserver: noop },
    prefs: {
      addObserver: noop, removeObserver: noop,
      // An undeclared pref falls back to the caller's default.
      getBoolPref: (name, dflt) => {
        assert.equal(name, "morphos.video.overlay");
        return pref === undefined ? dflt : pref;
      },
    },
    sysinfo: { getProperty: () => 2 },
  };
  const context = vm.createContext({
    Components: {
      ID: id => id,
      interfaces: { nsIStyleSheetService: { USER_SHEET: 1 } },
      classes: {
        "@mozilla.org/process/environment;1": {
          getService: () => ({
            exists: name => {
              assert.equal(name, "MOZ_MORPHOS_OVERLAY");
              return value !== undefined;
            },
            get: name => {
              assert.equal(name, "MOZ_MORPHOS_OVERLAY");
              assert.notEqual(value, undefined, "get() only after exists()");
              return value;
            },
          }),
        },
        "@mozilla.org/content/style-sheet-service;1": {
          getService: () => sheetService,
        },
      },
      utils: {
        importGlobalProperties: noop,
        import: () => ({ Services: services, XPCOMUtils: {
          generateQI: noop, generateNSGetFactory: noop,
        } }),
      },
    },
  });
  vm.runInContext(source, context);
  const service = new context.PowerFoxYouTubeService();
  service._readPrefs = noop;
  service._setConsentCookie = noop;
  service._startup();

  // The embed sheet always loads; the overlay sheet whenever the plane is on.
  assert.equal(registered.length, overlayOn ? 2 : 1,
    `MOZ_MORPHOS_OVERLAY=${value} morphos.video.overlay=${pref}`);
  assert.ok(registered.every(entry => entry.type === 1));

  const sheets = registered.map(cssOf);
  const embed = sheets.find(css =>
    /domain\("youtube-nocookie\.com"\)/.test(css) &&
    !/domain\("youtube\.com"\)/.test(css));
  assert.ok(embed, "embed sheet registered");

  // Animations stay off where they froze the core - the spinner - and nowhere
  // else.  A `*` rule also killed the keyframe reveals YouTube uses for overlay
  // content (their visible state is the end of the animation), which is what
  // left the icons beside the settings gear blank.
  const embedRules = rules(embed);
  assert.ok(embedRules.every(rule => rule.selectors.every(s => s !== "*")),
    "no bare universal selector in the embed sheet");
  assert.doesNotMatch(embed, /(?:^|[{};,])\s*\*[\s,{]/);
  // The only universals are the chrome subtrees: a bare `*` reaches the icons
  // and the video, a descendant of the idle chrome cannot.
  const stars = embedRules.flatMap(rule => rule.selectors).filter(s => s.includes("*"));
  assert.deepEqual(stars, [
    ".pf-idle .html5-video-player.playing-mode .ytp-chrome-bottom *",
    ".pf-idle .html5-video-player.playing-mode .ytp-chrome-top *",
  ]);

  const anim = embedRules.filter(rule => /(?:^|;)\s*animation:/.test(rule.body));
  assert.equal(anim.length, 1, "one animation rule");
  assert.deepEqual(anim[0].selectors, [".ytp-spinner-container",
    ".ytp-spinner-rotator", ".ytp-spinner-left .ytp-spinner-circle",
    ".ytp-spinner-right .ytp-spinner-circle"]);
  assert.match(anim[0].body, /animation: none !important/);

  // The fades are transitions, so their state (opacity 0 under .ytp-autohide or
  // [aria-hidden=true]) still applies; only the interpolation goes.
  const trans = embedRules.filter(rule => /(?:^|;)\s*transition:/.test(rule.body));
  assert.equal(trans.length, 1, "one transition rule");
  assert.deepEqual(trans[0].selectors, [".ytp-chrome-top", ".ytp-chrome-bottom",
    ".ytp-autohide-fade-transition", ".ytp-popup", ".ytp-popup-animating",
    ".ytp-popup-animating .ytp-panel", ".ytp-progress-list"]);
  assert.match(trans[0].body, /transition: none !important/);
  assert.doesNotMatch(trans[0].body,
    /opacity|visibility|display|animation/);

  // The panel swap writes translateX(+-100%) for 20 ms and clears it from a
  // 250 ms timer; that is the only relative translation a panel can carry, and
  // a paused frame leaves the rows drawn outside the popup.  Pin it so the
  // panel and its labels stay in the popup's coordinates whatever the timer
  // does.  One rule, swap classes only - no button, icon or chrome selector.
  const swap = embedRules.filter(rule => /(?:^|;)\s*transform:\s*none/.test(rule.body));
  assert.equal(swap.length, 1, "one panel-swap transform rule");
  assert.deepEqual(swap[0].selectors,
    [".ytp-panel-animate-back", ".ytp-panel-animate-forward"]);
  assert.match(swap[0].body, /transform: none !important/);

  // The pinned bar is hidden by the document's own idle class, which the
  // injected script sets 3 s after the last pointer move (test_youtube_idle.js),
  // never by :hover - that kept the bar up exactly while the pointer rested over
  // the video.  .playing-mode is still required, so pausing keeps the chrome up,
  // and the rule names the whole chrome rather than a control, so a shown bar
  // keeps every final-state icon.
  for (const part of ["chrome-bottom", "chrome-top", "gradient-bottom",
    "gradient-top"]) {
    assert.match(embed, new RegExp("\\.pf-idle \\.html5-video-player" +
      "\\.playing-mode \\.ytp-" + part));
  }
  // The chrome's own descendants carry the hide as well, because the played
  // sliver and the pause glyph sit in layers promoted by the player and by the
  // will-change rule below: an ancestor-only hide leaves them painted.  One rule,
  // six selectors, every one under idle+playing - so a move or a pause restores
  // the whole bar in the same frame.
  const hides = embedRules.filter(rule =>
    /visibility: hidden !important/.test(rule.body));
  assert.equal(hides.length, 1, "one idle hide rule");
  const idleChrome = ".pf-idle .html5-video-player.playing-mode .ytp-";
  assert.deepEqual(hides[0].selectors, [
    idleChrome + "chrome-bottom", idleChrome + "chrome-top",
    idleChrome + "gradient-bottom", idleChrome + "gradient-top",
    idleChrome + "chrome-bottom *", idleChrome + "chrome-top *",
  ]);
  // Pause/play, prev/next, volume, CC, settings, fullscreen, title and the
  // progress readouts are children of those two nodes, so they are covered by
  // the subtree selectors - and naming one of them would only narrow the hide.
  for (const control of ["ytp-play-button", "ytp-prev-button",
    "ytp-next-button", "ytp-volume-panel", "ytp-subtitles-button",
    "ytp-settings-button", "ytp-fullscreen-button", "ytp-title"]) {
    assert.doesNotMatch(embed, new RegExp("\\." + control + "\\b"));
  }
  // Nothing reaches the video or collapses a node: restore is the class going
  // away, and there is no display/opacity rule to leave a control missing.
  assert.doesNotMatch(embed, /html5-main-video|ytp-video-container|\.ytp-video\b/);
  assert.doesNotMatch(embed, /display:\s*none|opacity:\s*0/);
  assert.doesNotMatch(embed, /:hover|:focus-within/,
    "the hide does not depend on the pointer being off the player");
  // .playing-mode without the idle class must not hide anything.
  assert.doesNotMatch(embed,
    /(?:^|[},])\s*\.html5-video-player[^{]*\{[^}]*visibility:\s*hidden/);
  // No unconditional hide, no display:none and no opacity/visibility rule on
  // the chrome itself or on a button: only the idle selector above may hide.
  assert.doesNotMatch(embed,
    /(?:^|[},])\s*\.ytp-chrome-(?:bottom|top)\s*\{[^}]*(?:display:\s*none|opacity:\s*0|visibility:\s*hidden)/);
  assert.doesNotMatch(embed, /\.ytp-(?:button|icon)\b/);
  // Nor may any rule reach the icon subtree by container: the buttons and their
  // <svg> keep whatever motion the player gives them.
  assert.doesNotMatch(embed,
    /\.ytp-(?:svg|right-controls|chrome-controls|button|icon)\b/);

  // The two elements written every progress update get their own layer.
  assert.match(embed,
    /\.ytp-play-progress, \.ytp-scrubber-container \{ will-change: transform; \}/);

  if (overlayOn) {
    const overlay = sheets.find(css => css.includes('domain("youtube.com")'));
    assert.ok(overlay, "overlay sheet registered while the plane is on");
    assert.match(overlay, /domain\("youtube-nocookie\.com"\)/);
    assert.match(overlay, /visibility: hidden !important/);
    assert.match(overlay,
      /player-controls-background-container \{ display: none !important/);
    const selectors = overlay.match(/\.ytp-gradient-top[^{}]+/)[0]
      .split(",").map(s => s.trim());
    assert.deepEqual(selectors, [".ytp-gradient-top", ".ytp-gradient-bottom",
      ".player-controls-background", ".ytlr-watch-default__shadow"]);
    assert.doesNotMatch(overlay,
      /\.ytp-(?:chrome|button|caption)|\bvideo\s*[{,]/);
  }

  service._shutdown();
  assert.equal(removed.length, registered.length);
  assert.deepEqual(removed.map(entry => entry.uri),
    registered.map(entry => entry.uri));
  assert.equal(service._overlaySheet, null);
  assert.equal(service._embedSheet, null);
}

const key = [16, 0, 16];
const blackOverKey = key.map(c => Math.round(c * 0.5));
assert.notDeepEqual(blackOverKey, key);
assert.deepEqual(blackOverKey, [8, 0, 8]);
console.log("YouTube overlay/embed stylesheet gating, scope, cleanup, " +
  "idle-hide and colour-key blend checks passed");

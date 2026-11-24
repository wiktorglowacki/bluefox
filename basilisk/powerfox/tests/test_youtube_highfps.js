const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname,
  "../components/powerfox-youtube.js"), "utf8");

const noop = () => {};
const logged = [];
function load(cpus, userPrefs) {
  const defaults = new Map();
  const services = {
    io: { newURI: spec => ({ spec }) },
    obs: { addObserver: noop, removeObserver: noop },
    console: { logStringMessage: m => logged.push(m) },
    cookies: { getCookiesFromHost: () => ({ hasMoreElements: () => false }), add: noop },
    sysinfo: { getProperty: name => { assert.equal(name, "cpucount"); return cpus; } },
    prefs: {
      addObserver: noop, removeObserver: noop,
      getDefaultBranch: () => ({
        setBoolPref: (n, v) => defaults.set(n, v),
        setIntPref: (n, v) => defaults.set(n, v),
      }),
      getBoolPref: (n, d) => userPrefs.has(n) ? userPrefs.get(n) : defaults.has(n) ? defaults.get(n) : d,
      getIntPref: (n, d) => userPrefs.has(n) ? userPrefs.get(n) : defaults.has(n) ? defaults.get(n) : d,
      getCharPref: (n, d) => d,
    },
  };
  const context = vm.createContext({
    Components: {
      ID: id => id,
      interfaces: { nsIStyleSheetService: { USER_SHEET: 1 } },
      classes: {
        "@mozilla.org/process/environment;1": { getService: () => ({ exists: () => false }) },
        "@mozilla.org/content/style-sheet-service;1": { getService: () => ({ loadAndRegisterSheet: noop }) },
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
  service._startup();
  return { context, service };
}

// --- max-fps defaults: 30 on one core, 0 elsewhere; a user value wins. ---
assert.equal(load(1, new Map()).service._want.maxFps, 30);
assert.equal(load(2, new Map()).service._want.maxFps, 0);
assert.equal(load(1, new Map([["bluefox.youtube.max-fps", 0]])).service._want.maxFps, 0);
assert.equal(load(4, new Map([["bluefox.youtube.max-fps", 25]])).service._want.maxFps, 25);
assert.equal(load(1, new Map()).service._want.stepDown, true);
assert.equal(load(1, new Map([["bluefox.youtube.auto-step-down", false]])).service._want.stepDown, false);

// --- The page script, together with the bundled h264ify, in both orders. ---
// A page with a native isTypeSupported/canPlayType that accept everything
// mp4 and webm, so any refusal comes from a wrapper.
function contentWindow() {
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(`
    function HTMLMediaElement() {}
    HTMLMediaElement.prototype.canPlayType = function (t) { return /mp4|webm/.test(t) ? "probably" : ""; };
    function HTMLVideoElement() {}
    HTMLVideoElement.prototype = Object.create(HTMLMediaElement.prototype);
    var MediaSource = { isTypeSupported: function (t) { return /mp4|webm/.test(t); } };
    var window = this;
    var document = { createElement: function () { return new HTMLVideoElement(); } };
  `, sandbox);
  return sandbox;
}
// h264ify Legacy 1.2.0's data/inject.js, as bundled (wrapping pattern only).
const H264IFY = `(function() {
  var videoElem = document.createElement('video');
  var origCanPlayType = videoElem.canPlayType.bind(videoElem);
  videoElem.__proto__.canPlayType = function(type) {
    if (type === undefined) return '';
    if (type.indexOf('webm') != -1 || type.indexOf('av01') != -1 ||
      type.indexOf('vp8') != -1 || type.indexOf('vp9') != -1) return '';
    return origCanPlayType(type);
  }
  var mse = window.MediaSource;
  if (mse === undefined) return;
  var origIsTypeSupported = mse.isTypeSupported.bind(mse);
  mse.isTypeSupported = function(type) {
    if (type === undefined) return '';
    if (type.indexOf('webm') != -1 || type.indexOf('av01') != -1 ||
      type.indexOf('vp8') != -1 || type.indexOf('vp9') != -1) return '';
    return origIsTypeSupported(type);
  }
})();`;

const { context, service } = load(1, new Map());
const fpsScript = vm.runInContext("fpsScript", context);
const T720p60 = 'video/mp4; codecs="avc1.4d4020"; width=1280; height=720; framerate=60';
const T720p30 = 'video/mp4; codecs="avc1.4d401f"; width=1280; height=720; framerate=30';
const T480p = 'video/mp4; codecs="avc1.4d401e"; width=854; height=480; framerate=29.97';
const T480p50 = 'video/mp4; codecs="avc1.4d401e"; width=854; height=480; framerate=50';
const TNOFPS = 'video/mp4; codecs="avc1.4d401f"';
const TVP9 = 'video/webm; codecs="vp9"; framerate=30';
const TNTSC = 'video/mp4; codecs="avc1.4d401f"; width=1280; height=720; framerate=30000/1001';
const TNTSC60 = 'video/mp4; codecs="avc1.4d4020"; width=1280; height=720; framerate=60000/1001';
const T5994 = 'video/mp4; codecs="avc1.4d4020"; width=1280; height=720; framerate=59.94';
const TBAD = 'video/mp4; codecs="avc1.4d401f"; framerate=1.2.3';
for (const order of [["pf", "h264ify"], ["h264ify", "pf"]]) {
  const win = contentWindow();
  for (const who of order) {
    vm.runInContext(who === "pf" ? fpsScript(30) : H264IFY, win);
  }
  const its = t => vm.runInContext("MediaSource.isTypeSupported", win)(t);
  const cpt = t => vm.runInContext("document.createElement('video')", win).canPlayType(t);
  const tag = order.join(" then ");
  assert.equal(its(T720p60), false, tag);
  assert.equal(its(T480p50), false, tag);
  assert.equal(!!its(T720p30), true, tag);
  assert.equal(!!its(T480p), true, tag);
  assert.equal(!!its(TNOFPS), true, tag);
  assert.equal(!!its(TVP9), false, tag + ": h264ify still refuses VP9");
  assert.equal(!!its(TNTSC), true, tag + ": 30000/1001 is 29.97");
  assert.equal(its(TNTSC60), false, tag + ": 60000/1001 is 59.94");
  assert.equal(its(T5994), false, tag);
  assert.equal(!!its(TBAD), true, tag + ": not a number fails open");
  assert.equal(cpt(TNTSC), "probably", tag);
  assert.equal(cpt(TNTSC60), "", tag);
  assert.equal(cpt(T720p60), "", tag);
  assert.equal(cpt(T720p30), "probably", tag);
  assert.equal(cpt(TVP9), "", tag);
}
// Only an integer reaches the source.
assert.match(fpsScript("30; alert(1)"), /var max = 0;/);

// _capFps: evaluated in the page only with a limit.
function evalDoc() {
  const evals = [];
  return { evals, doc: { defaultView: { eval: s => evals.push(s) } } };
}
let d = evalDoc();
service._capFps(d.doc);
assert.equal(d.evals.length, 1);
assert.match(d.evals[0], /var max = 30;/);
service._want.maxFps = 0;
d = evalDoc();
service._capFps(d.doc);
assert.equal(d.evals.length, 0);

// --- The step-down watchdog on the stats sampler. ---
function page(levels, quality) {
  const timers = new Map();
  let nextTimer = 0;
  const win = {
    location: { pathname: "/embed/abcdefghijk" },
    performance: { now: () => win.mono }, mono: 0,
    setInterval: (fn, ms) => { assert.equal(ms, 1000); timers.set(++nextTimer, fn); return nextTimer; },
    clearInterval: id => timers.delete(id),
    addEventListener: noop,
  };
  win.top = win;
  const HEIGHT = { hd1080: 1080, hd720: 720, large: 480, medium: 360, small: 240 };
  const video = {
    paused: false, ended: false, seeking: false, readyState: 4, currentTime: 0,
    videoWidth: 0, videoHeight: HEIGHT[quality] || 0,
    total: 0, dropped: 0,
    getVideoPlaybackQuality: () => ({ totalVideoFrames: video.total, droppedVideoFrames: video.dropped }),
  };
  const asked = [];
  const player = { wrappedJSObject: {
    q: quality,
    getPlaybackQuality: () => player.wrappedJSObject.q,
    getAvailableQualityLevels: () => levels,
    setPlaybackQualityRange: (a, b) => {
      asked.push([a, b, win.mono]); player.wrappedJSObject.q = a; video.videoHeight = HEIGHT[a];
    },
  } };
  const doc = {
    defaultView: win, hidden: false, title: "",
    querySelector: () => video,
    getElementById: id => id === "movie_player" ? player : null,
    addEventListener: noop,
  };
  // One second of playback: `shown` frames reached the sink, `lost` of them dropped.
  const second = (shown, lost) => {
    win.mono += 1000; video.currentTime += 1;
    video.total += shown; video.dropped += lost;
    [...timers.values()].forEach(fn => fn());
  };
  return { win, doc, video, asked, timers, second };
}

const LEVELS = ["hd1080", "hd720", "large", "medium", "small", "tiny", "auto"];
const steps = p => p.asked.map(x => x[0]);
const run = (p, n, shown, lost) => { for (let i = 0; i < n; i++) p.second(shown, lost); };
service._want.stats = false;
service._want.stepDown = false;
let p = page(LEVELS, "hd720");
service._applyStats(p.doc);
assert.equal(p.timers.size, 0, "neither stats nor step-down: no sampler");
service._want.stepDown = true;

// Grace: 30 s after playback starts or restarts (pause, seek, end), 10 s
// after buffering, a new source, a size change or a step of ours. The grace
// counts from the first clean sample (tick 1 here), so samples count from
// tick START + 1 and the first window can be judged at tick START + 6.
const START = 30, SHORT = 10;

// rc17 g17F-video-stats.jsonl, 480p30 start: the page stalls the main thread
// 1-3 s in its first seconds, ~3 s of late frames count dropped, then clean.
// rc17 stepped to 360p here; the grace period covers it.
p = page(LEVELS, "large");
service._applyStats(p.doc);
for (const [t, d] of [[21, 2], [45, 45], [27, 27], [20, 20], [24, 14], [27, 0], [4, 0], [32, 0]]) {
  p.second(t, d);
}
run(p, 40, 30, 0);
assert.deepEqual(steps(p), [], "start-up jank must not step down");
// rc21: a long drop burst during the page load (Browser Console open): 25 s
// of 100 % right after the start, then clean. Still inside the start grace.
p = page(LEVELS, "large");
service._applyStats(p.doc);
run(p, 25, 30, 30);
run(p, 40, 30, 0);
assert.deepEqual(steps(p), [], "a 25 s burst after the start must not step down");
// The player's own quality switch early in the start does not shorten the
// start grace to the size-change grace.
p = page(LEVELS, "hd720");
service._applyStats(p.doc);
run(p, 4, 30, 21);
p.video.videoHeight = 1080;
run(p, START + 1, 30, 21);
assert.deepEqual(steps(p), [], "start grace kept through an early size change");
run(p, 5, 30, 21);
assert.equal(p.asked.length, 1, "then the overload steps");

// The same burst after the grace period: 3 s fully dropped then 2 s clean is
// 60 % over the window but 0 % at its end, so no step, now or later.
p = page(LEVELS, "large");
service._applyStats(p.doc);
run(p, START + 2, 30, 0);
run(p, 3, 30, 30);
run(p, 2, 30, 0);
run(p, 20, 30, 0);
assert.deepEqual(steps(p), [], "a burst that is over must not step down");
// In steady state, after a long clean run: a 3 s burst of 100 % fills the
// end of the window (60 % over 5 s, 100 % over the last 2 s) but leaves two
// clean seconds in it, so no step; a 4 s burst does step.
p = page(LEVELS, "large");
service._applyStats(p.doc);
run(p, START + 15, 30, 0);
run(p, 3, 30, 30);
run(p, 10, 30, 0);
assert.deepEqual(steps(p), [], "a 3 s burst must not step down");
p = page(LEVELS, "large");
service._applyStats(p.doc);
run(p, START + 15, 30, 0);
run(p, 4, 30, 30);
assert.deepEqual(steps(p), ["medium"], "a 4 s burst steps down");
// Overload that is easing, seen through a late tick (the main thread held
// the sampler 2 s): 3 s at 100 %, then one 2 s interval at 30 %. Only one
// interval is under the limit and the window is 72 %, but its last 2 s are
// 30 %: no step.
p = page(LEVELS, "large");
service._applyStats(p.doc);
run(p, START + 15, 30, 0);
run(p, 3, 30, 30);
p.win.mono += 1000;
p.second(60, 18);
assert.deepEqual(steps(p), [], "end of the window under the limit");

// Sustained 70 % from the start: one step once the start grace and a window
// are over, the next only after the step's own grace + window (>= 10 s),
// never below 360p.
p = page(LEVELS, "hd720");
service._applyStats(p.doc);
run(p, START + 30, 30, 21);
assert.deepEqual(steps(p), ["large", "medium"]);
assert.equal(p.asked[0][2], (START + 6) * 1000, "first step at start grace + window");
// The step starts a 10 s grace, and the new size (here one tick later)
// starts it again: grace + window + 1 s.
assert.equal(p.asked[1][2] - p.asked[0][2], (SHORT + 6) * 1000, "short grace + window after the new size");
run(p, 30, 30, 21);
assert.equal(p.asked.length, 2, "never below 360p");
let line = logged.find(m => /hd720 -> large/.test(m));
assert.match(line, /: 105 of 150 frames dropped in 5\.0 s, 42 of 60 in the last 2\.0 s/);
logged.length = 0;

// Exactly half dropped is not more than half.
p = page(LEVELS, "hd720");
service._applyStats(p.doc);
run(p, START + 30, 30, 15);
assert.equal(p.asked.length, 0, "50 % is not > 50 %");

// A pause or a seek restarts the 30 s grace, buffering the 10 s one.
for (const [cut, grace] of [["paused", START], ["seeking", START], ["buffering", SHORT]]) {
  p = page(LEVELS, "hd720");
  service._applyStats(p.doc);
  run(p, START + 4, 30, 25);           // grace over, 3 s of window
  if (cut === "buffering") p.video.readyState = 2; else p.video[cut] = true;
  p.second(0, 0);
  if (cut === "buffering") p.video.readyState = 4; else p.video[cut] = false;
  run(p, grace + 5, 30, 25);           // new grace + 4 s of window
  assert.equal(p.asked.length, 0, cut);
  run(p, 1, 30, 25);
  assert.equal(p.asked.length, 1, cut);
}
// Counters going back (a new source) and a size change (the player's own
// switch) restart the 10 s grace.
p = page(LEVELS, "hd720");
service._applyStats(p.doc);
run(p, START + 4, 30, 25);
p.video.total = 0; p.video.dropped = 0;
run(p, SHORT + 5, 30, 25);
assert.equal(p.asked.length, 0, "new source");
run(p, 1, 30, 25);
assert.equal(p.asked.length, 1, "new source");
p = page(LEVELS, "hd720");
service._applyStats(p.doc);
run(p, START + 4, 30, 25);
p.video.videoHeight = 1080;
run(p, SHORT + 5, 30, 25);
assert.equal(p.asked.length, 0, "size change");
run(p, 1, 30, 25);
assert.equal(p.asked.length, 1, "size change");
// Current level unknown to the player's list: nothing asked.
p = page(LEVELS, "auto");
service._applyStats(p.doc);
run(p, START + 30, 30, 25);
assert.equal(p.asked.length, 0);
// A player that throws costs nothing but the step.
p = page(LEVELS, "hd720");
p.doc.getElementById = () => ({ wrappedJSObject: { getPlaybackQuality: () => { throw new Error("half built"); } } });
service._applyStats(p.doc);
run(p, 30, 30, 25);
// Pref off while running: the next tick stops the sampler.
service._want.stepDown = false;
p.second(30, 25);
assert.equal(p.timers.size, 0);
// With debugStats as well, the sample feeds both (title still written).
service._want.stats = true;
service._want.stepDown = true;
p = page(LEVELS, "hd1080");
p.video.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1, height: 1 });
p.video.buffered = { length: 0 };
p.win.innerWidth = 1; p.win.innerHeight = 1;
context.Components.classes["@mozilla.org/file/local;1"] = { createInstance: () => ({ initWithPath: noop }) };
context.Components.classes["@mozilla.org/network/file-output-stream;1"] = { createInstance: () => ({ init: noop, write: noop, close: noop }) };
service._applyStats(p.doc);
run(p, START + 6, 60, 50);
assert.deepEqual(steps(p), ["hd720"]);
assert.match(p.doc.title, /^f=2160 d=1800 /);

console.log("YouTube high-fps: max-fps defaults, page script with h264ify in both orders, step-down grace (30 s start/seek, 10 s otherwise), sustained window (rc17 start-up burst, rc21 25 s load burst, ended burst, 70 %), gap, floor, seek/buffer/pause, new-source and size-change checks passed");

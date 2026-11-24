const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname,
  "../components/powerfox-youtube.js"), "utf8");

const io = [];
const noop = () => {};
const context = vm.createContext({
  Components: {
    ID: id => id,
    interfaces: {},
    classes: {
      "@mozilla.org/file/local;1": { createInstance: () => ({
        initWithPath: p => io.push("path " + p),
      }) },
      "@mozilla.org/network/file-output-stream;1": { createInstance: () => ({
        init: (file, flags) => io.push("open " + flags),
        write: (s, n) => io.push(s.slice(0, n)),
        close: () => io.push("close"),
      }) },
    },
    utils: {
      importGlobalProperties: noop,
      import: () => ({ Services: {}, XPCOMUtils: {
        generateQI: noop, generateNSGetFactory: noop,
      } }),
    },
  },
});
vm.runInContext(source, context);

function page(pathname) {
  const timers = new Map();
  let nextTimer = 0;
  const listeners = [];
  const win = {
    location: { pathname },
    innerWidth: 1024, innerHeight: 768,
    performance: { now: () => win.mono },
    mono: 0,
    setInterval: (fn, ms) => { assert.equal(ms, 1000); timers.set(++nextTimer, fn); return nextTimer; },
    clearInterval: id => timers.delete(id),
    addEventListener: (type, fn, capture) => listeners.push({ type, fn, capture }),
  };
  win.top = win;
  const video = {
    localName: "video",
    currentTime: 12.5, playbackRate: 1, paused: false, ended: false,
    readyState: 4, videoWidth: 854, videoHeight: 480,
    buffered: { length: 2, start: i => [0, 30][i], end: i => [20, 40][i] },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1024, height: 576 }),
    mozDecodedFrames: 400, mozPresentedFrames: 300,
    mozHasAudio: true, muted: false, volume: 0.5, error: null,
    getVideoPlaybackQuality: () => ({ totalVideoFrames: 360, droppedVideoFrames: 60 }),
  };
  const doc = {
    defaultView: win, hidden: false, title: "",
    querySelector: () => video,
    addEventListener: (type, fn, capture) => listeners.push({ type, fn, capture }),
  };
  const fire = type => listeners.filter(l => l.type === type).forEach(l => l.fn({ type, target: video }));
  const tick = () => [...timers.values()].forEach(fn => fn());
  return { win, doc, video, timers, listeners, fire, tick };
}

const records = () => io.filter(s => s.startsWith("{")).map(s => JSON.parse(s));
const service = new context.PowerFoxYouTubeService();

// Disabled: no timer, no listener, no file.
let p = page("/embed/x");
service._applyStats(p.doc);
p.tick();
assert.equal(p.timers.size, 0);
assert.equal(io.length, 0);

service._want.stats = true;
p = page("/embed/x");
service._applyStats(p.doc);
service._applyStats(p.doc);
assert.equal(p.timers.size, 1);
for (const name of ["waiting", "stalled", "playing", "pause", "seeking", "seeked", "ended"]) {
  const l = p.listeners.filter(x => x.type === name);
  assert.equal(l.length, 1, name);
  assert.equal(l[0].capture, true, name);
}
assert.equal(p.listeners.filter(l => l.type === "pagehide").length, 1);

p.win.mono = 1000.25;
p.tick();
p.win.mono = 3500.75;  // late callback: 2.5 s, not an assumed 1 s
p.tick();
p.fire("waiting");
let r = records();
assert.equal(r.length, 3);
assert.deepEqual(r.map(x => x.event), ["sample", "sample", "waiting"]);
assert.equal(r[1].monoMs - r[0].monoMs, 2500.5);
assert.equal(typeof r[0].wallMs, "number");
assert.equal(r[0].videoHeight, 480);
assert.equal(r[0].bufferedAhead, 7.5);
assert.equal(r[0].decoderFrames, 400);
assert.equal(r[0].sentToPipelineFrames, 300);
assert.equal(r[0].qualityTotalFrames, 360);
assert.equal(r[0].qualityDroppedFrames, 60);
assert.deepEqual(r[0].viewport, [1024, 768]);
assert.equal(r[0].hasAudio, true);
assert.equal(r[0].muted, false);
assert.equal(r[0].volume, 0.5);
assert.equal(r[0].mediaError, null);
p.video.mozHasAudio = false;
p.video.muted = true;
p.video.error = { code: 3, message: "decode failed at https://example.invalid/x" };
p.fire("stalled");
const last = records().pop();
assert.deepEqual([last.event, last.hasAudio, last.muted, last.mediaError],
  ["stalled", false, true, 3]);
assert.ok(!io.join("").includes("https:"));
assert.ok(!/embed|youtube|http/.test(io.filter(s => s.startsWith("{")).join("")));
assert.equal(p.doc.title, "f=360 d=60 t=12.5");
// Every record: open with WRONLY|CREATE|APPEND, one write, close.
assert.deepEqual(io.slice(0, 4), ["path PROGDIR:powerfox-video-stats.jsonl", "open 26", io[2], "close"]);
assert.equal(io.filter(s => s === "close").length, 4);

// pagehide stops the timer and the events.
p.listeners.find(l => l.type === "pagehide").fn();
assert.equal(p.timers.size, 0);
p.fire("playing");
assert.equal(records().length, 4);

// Pref going false: the next tick stops; events write nothing.
p = page("/watch");
service._applyStats(p.doc);
service._want.stats = false;
p.fire("stalled");
p.tick();
assert.equal(p.timers.size, 0);
assert.equal(records().length, 4);

// A feed page has no stats.
service._want.stats = true;
p = page("/");
service._applyStats(p.doc);
p.tick();
p.fire("waiting");
assert.equal(records().length, 4);
// Seen hidden first: hooks installed, no timer, no writes until shown.
p = page("/embed/x");
p.doc.hidden = true;
service._applyStats(p.doc);
assert.equal(p.timers.size, 0);
p.tick();
p.fire("playing");
assert.equal(records().length, 4);
const visibility = () => p.listeners.filter(l => l.type === "visibilitychange").forEach(l => l.fn());
p.doc.hidden = false;
visibility();
assert.equal(p.timers.size, 1);
p.tick();
assert.equal(records().length, 5);
p.doc.hidden = true;
visibility();
assert.equal(p.timers.size, 0);
p.tick();
p.fire("waiting");
assert.equal(records().length, 5);
p.doc.hidden = false;
visibility();
assert.equal(p.timers.size, 1);
p.tick();
p.fire("seeking");
assert.deepEqual(records().slice(5).map(x => x.event), ["sample", "seeking"]);
for (const name of ["visibilitychange", "pagehide", "waiting", "stalled", "playing", "pause", "seeking", "seeked", "ended"]) {
  assert.equal(p.listeners.filter(l => l.type === name).length, 1, name);
}

console.log("YouTube video stats: embed sample, labels, timestamps, events and file lifecycle checks passed");

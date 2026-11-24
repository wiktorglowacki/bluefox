const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname,
  "../components/powerfox-youtube.js"), "utf8");

const noop = () => {};
const context = vm.createContext({
  Components: {
    ID: id => id,
    interfaces: {},
    classes: {},
    utils: {
      importGlobalProperties: noop,
      import: () => ({ Services: {
        obs: { addObserver: noop, removeObserver: noop },
        prefs: { addObserver: noop, removeObserver: noop },
      }, XPCOMUtils: { generateQI: noop, generateNSGetFactory: noop } }),
    },
  },
});
vm.runInContext(source, context);
const IDLE_SCRIPT = vm.runInContext("IDLE_SCRIPT", context);

// A content window with its own javascript (win.eval), its own timers, and a
// controllable clock, so the injected script runs exactly as it would there.
function page(pathname, opts) {
  const listeners = [];
  const classes = new Set();
  const timers = new Map();
  const state = { now: 1000, menu: null, onChrome: false, evals: 0,
    listenersAtEval: -1 };
  let nextTimer = 0;
  const root = {
    classList: {
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name),
    },
  };
  const sandbox = {
    PointerEvent: undefined,
    location: { pathname },
    Date: { now: () => state.now },
    document: { documentElement: root, querySelector: sel => {
      if (/(?:chrome-bottom|chrome-top):hover/.test(sel) && state.onChrome) {
        return {};
      }
      return /ytp-popup/.test(sel) && state.menu ? state.menu : null;
    } },
    setTimeout: (fn, ms) => {
      timers.set(++nextTimer, { fn, ms });
      return nextTimer;
    },
    clearTimeout: id => timers.delete(id),
    addEventListener: (type, fn, capture) => listeners.push({ type, fn, capture }),
    removeEventListener: (type, fn, capture) => {
      const i = listeners.findIndex(l =>
        l.type === type && l.fn === fn && l.capture === capture);
      if (i >= 0) {
        listeners.splice(i, 1);
      }
    },
  };
  if (opts.pointer) {
    sandbox.PointerEvent = function () {};
  }
  const ctx = vm.createContext(sandbox);
  sandbox.window = sandbox;
  sandbox.eval = code => {
    state.evals++;
    state.listenersAtEval = listeners.length;
    return vm.runInContext(code, ctx, { filename: "pf-idle" });
  };
  const win = sandbox;
  const doc = {
    defaultView: win,
    documentURIObject: {
      host: opts.host || "www.youtube-nocookie.com",
      schemeIs: scheme => scheme === "https",
    },
  };
  const fire = type => listeners.filter(l => l.type === type)
    .forEach(l => l.fn({ type }));
  const fireOn = (type, fn) => fn({ type });
  // Advance the clock and run whatever is due, earliest first.
  const advance = ms => {
    state.now += ms;
    [...timers.entries()].forEach(([id, t]) => {
      timers.delete(id);
      fireOn("timer", t.fn);
    });
  };
  return { win, doc, state, classes, timers, listeners, root, fire, advance };
}

function service() {
  const svc = new context.PowerFoxYouTubeService();
  for (const name of ["_setPrefCookie", "_setConsentCookie", "_hookWatchClicks",
    "_sync", "_applyQuality", "_applyStats", "_captionsOff"]) {
    svc[name] = noop;
  }
  return svc;
}

// --- domain scope: only the embed document on youtube-nocookie.com ----------
for (const [host, pathname, installed] of [
  ["www.youtube-nocookie.com", "/embed/abc123", true],
  ["www.youtube-nocookie.com", "/", false],
  ["www.youtube.com", "/embed/abc123", false],
  ["m.youtube.com", "/watch", false],
  ["example.com", "/embed/abc123", false],
]) {
  const svc = service();
  const p = page(pathname, { host });
  svc._onDocument(p.doc);
  assert.equal(p.state.evals, installed ? 1 : 0, host + pathname);
  assert.equal(p.listeners.filter(l => l.type === "keydown").length,
    installed ? 1 : 0, host + pathname);
}

// --- idle after 3 s of no input, restored by the next move ------------------
{
  const svc = service();
  const p = page("/embed/abc123", { pointer: true });
  svc._onDocument(p.doc);

  // One eval, and the move/key listeners came from the script itself: chrome
  // registered nothing before compiling it, so no event crosses the Xray.
  assert.equal(p.state.evals, 1);
  assert.equal(p.state.listenersAtEval, 0);
  assert.equal(p.timers.size, 1, "the first idle pass is armed by the script");
  assert.equal([...p.timers.values()][0].ms, 3000);
  assert.deepEqual(p.listeners.map(l => l.type), ["pointermove", "keydown",
    "pagehide"]);
  assert.ok(p.listeners.every(l => l.capture === false ||
    l.type !== "pagehide"));

  p.advance(1000);
  assert.equal(p.classes.has("pf-idle"), false, "nothing idle before 3 s");
  assert.equal([...p.timers.values()][0].ms, 2000, "the rest of the wait");

  p.advance(2000);
  assert.ok(p.classes.has("pf-idle"), "idle after 3 s over a still pointer");

  // A move shows the chrome again at once, without waiting for a transition,
  // and re-arms the timer.
  p.fire("pointermove");
  assert.equal(p.classes.has("pf-idle"), false);
  assert.equal(p.timers.size, 1);

  // Paused with the pointer resting: the class comes back, the sheet's
  // .playing-mode still keeps the chrome up (checked in the overlay test).
  p.advance(3000);
  assert.ok(p.classes.has("pf-idle"));

  // A key restores it too.
  p.fire("keydown");
  assert.equal(p.classes.has("pf-idle"), false);

  // Mousemove pages take mousemove, not pointermove.
  const q = page("/embed/abc123", {});
  svc._onDocument(q.doc);
  assert.deepEqual(q.listeners.map(l => l.type).filter(t => t.endsWith("move")),
    ["mousemove"]);
}

// --- chrome and menus are activity: progress and quality stay reachable ----
{
  const svc = service();
  const p = page("/embed/abc123", {});
  svc._onDocument(p.doc);
  p.state.menu = { name: "ytp-popup" };
  p.advance(3000);
  assert.equal(p.classes.has("pf-idle"), false, "menu open: not idle");
  assert.equal(p.timers.size, 1, "and the check runs again in 3 s");
  p.state.menu = null;
  // Pointer resting on the bottom bar, e.g. on the progress readout.
  p.state.onChrome = true;
  p.advance(3000);
  assert.equal(p.classes.has("pf-idle"), false, "pointer on the chrome: not idle");
  p.state.onChrome = false;
  p.advance(3000);
  assert.ok(p.classes.has("pf-idle"), "nothing under the pointer: idle again");
  // The guard is a hover test on the chrome only, not on the player.
  assert.match(IDLE_SCRIPT, /\.ytp-chrome-bottom:hover/);
  assert.doesNotMatch(IDLE_SCRIPT, /html5-video-player:hover/);
}

// --- once per document, removed at quit ------------------------------------
{
  const svc = service();
  const p = page("/embed/abc123", {});
  svc._onDocument(p.doc);
  svc._onDocument(p.doc);
  svc._installIdle(p.doc);
  assert.equal(p.state.evals, 1, "one install per document");
  assert.equal(p.listeners.filter(l => l.type === "keydown").length, 1);

  p.advance(3000);
  assert.ok(p.classes.has("pf-idle"));
  svc._shutdown();
  assert.equal(svc._idleOffs.size, 0);
  assert.equal(p.listeners.length, 0, "listeners gone");
  assert.equal(p.classes.has("pf-idle"), false, "no class left behind");
  assert.equal(p.timers.size, 0, "timer cleared");

  // A page that unloads drops its own entry, so a long session does not keep
  // dead windows alive in the set.
  const q = page("/embed/abc123", {});
  svc._onDocument(q.doc);
  assert.equal(svc._idleOffs.size, 1);
  q.fire("pagehide");
  assert.equal(svc._idleOffs.size, 0);
  assert.equal(q.listeners.length, 0);
}

// --- the injected source is a constant, and carries nothing from the page ---
{
  const svc = service();
  const a = page("/embed/aaaaaaaaaaa", { host: "www.youtube-nocookie.com" });
  const b = page("/embed/bbbbbbbbbbb", { host: "www.youtube-nocookie.com" });
  let first = null;
  const realEval = a.win.eval;
  a.win.eval = code => {
    first = code;
    return realEval(code);
  };
  svc._onDocument(a.doc);
  let second = null;
  const realEvalB = b.win.eval;
  b.win.eval = code => {
    second = code;
    return realEvalB(code);
  };
  svc._onDocument(b.doc);
  assert.equal(first, IDLE_SCRIPT);
  assert.equal(second, IDLE_SCRIPT, "same script for a different video");
  // Chrome-privileged eval: nothing page-derived may be interpolated, and the
  // script may not touch the video, the controls or their styling.
  assert.doesNotMatch(IDLE_SCRIPT, /location|cookie|href|innerHTML/);
  assert.doesNotMatch(IDLE_SCRIPT, /video|style|opacity|display|visibility/);
  assert.match(IDLE_SCRIPT, /document\.documentElement/);
  assert.match(IDLE_SCRIPT, /classList\.add\("pf-idle"\)/);
  assert.match(IDLE_SCRIPT, /classList\.remove\("pf-idle"\)/);
}

console.log("YouTube embed idle chrome: 3 s idle add/remove, menu hold, " +
  "domain scope, idempotence and quit cleanup checks passed");

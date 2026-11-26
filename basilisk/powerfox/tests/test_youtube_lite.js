const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname,
  "../components/powerfox-youtube.js"), "utf8");

const noop = () => {};

function load(userPrefs) {
  const registered = [];
  const unregistered = [];
  const sheetService = {
    loadAndRegisterSheet: (uri, type) => registered.push({ uri, type }),
    unregisterSheet: (uri, type) => unregistered.push({ uri, type }),
  };
  const prefs = new Map(userPrefs || []);
  const services = {
    io: { newURI: spec => ({ spec }) },
    obs: { addObserver: noop, removeObserver: noop },
    cookies: { getCookiesFromHost: () => ({ hasMoreElements: () => false }), add: noop },
    sysinfo: { getProperty: () => 2 },
    wm: { getEnumerator: () => ({ hasMoreElements: () => false }) },
    prefs: {
      addObserver: noop, removeObserver: noop,
      getDefaultBranch: () => ({ setBoolPref: noop, setIntPref: noop }),
      getBoolPref: (n, d) => prefs.has(n) ? prefs.get(n) : d,
      getIntPref: (n, d) => prefs.has(n) ? prefs.get(n) : d,
      getCharPref: (n, d) => prefs.has(n) ? prefs.get(n) : d,
    },
  };
  const context = vm.createContext({
    Components: {
      ID: id => id,
      interfaces: { nsIStyleSheetService: { USER_SHEET: 1 } },
      classes: {
        "@mozilla.org/process/environment;1": { getService: () => ({ exists: () => false }) },
        "@mozilla.org/content/style-sheet-service;1": { getService: () => sheetService },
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
  return { context, service, prefs, registered, unregistered };
}

function cssOf(entry) {
  return decodeURIComponent(entry.uri.spec.split(",")[1]);
}

// --- Pref defaults & Ambient/Live Chat stylesheet lifecycle ---
{
  const env = load();
  assert.equal(env.service._want.liveChat, true);
  assert.equal(env.service._want.blockPings, true);
  const liteSheet = env.registered.map(cssOf).find(c => c.includes("#cinematics"));
  assert.ok(liteSheet, "ambient mode stylesheet registered");
  assert.match(liteSheet, /#cinematics, #cinematic-container \{ display: none !important; \}/);
  assert.match(liteSheet, /ytd-live-chat-frame, #chat \{ display: none !important; \}/);

  const ytmSheet = env.registered.map(cssOf).find(c => c.includes('domain("music.youtube.com")'));
  assert.ok(ytmSheet, "YouTube Music stylesheet registered");
  assert.match(ytmSheet, /tp-yt-paper-ripple, paper-ripple \{ display: none !important; \}/);
  assert.match(ytmSheet, /tp-yt-paper-spinner, tp-yt-paper-spinner-lite.*animation: none !important;/);
  assert.match(ytmSheet, /ytmusic-app \*, ytmusic-player-bar \*, ytmusic-player-page \* \{ transition: none !important; \}/);
  assert.match(ytmSheet, /\.background-gradient, ytmusic-fullbleed-thumbnail-renderer, #background-image \{ backdrop-filter: none !important; filter: none !important; \}/);

  // Toggling skipLiveChat off swaps to the cinematics-only stylesheet.
  env.prefs.set("bluefox.youtube.skipLiveChat", false);
  env.service.observe(null, "nsPref:changed", "bluefox.youtube.skipLiveChat");
  assert.equal(env.service._want.liveChat, false);
  assert.equal(env.unregistered.length, 1);
  const swapped = cssOf(env.registered[env.registered.length - 1]);
  assert.match(swapped, /#cinematics, #cinematic-container \{ display: none !important; \}/);
  assert.doesNotMatch(swapped, /ytd-live-chat-frame/);

  // Shutdown unregisters all active sheets including YTM_CSS.
  env.service._shutdown();
  assert.equal(env.unregistered.length, env.registered.length);
  assert.equal(env.service._liteSheet, null);
  assert.equal(env.service._ytmSheet, null);
}

// --- Helper: page compartment with fetch, Response, sendBeacon, XMLHttpRequest ---
function makePage(want, isMusic) {
  const { context } = load();
  const pageHooksScript = vm.runInContext("pageHooksScript", context);
  const script = pageHooksScript(want, !!isMusic);

  const calls = { fetch: [], beacon: [], xhrOpen: [], xhrSend: [], xhrHeader: [] };
  const timers = [];

  class FakeResponse {
    constructor(body, init) {
      const status = (init && init.status) || 200;
      if ((status === 204 || status === 205 || status === 304) && body !== undefined) {
        throw new TypeError("Response constructor: Invalid response status code " + status);
      }
      this.body = body;
      this.status = status;
    }
    json() {
      return Promise.resolve(JSON.parse(this.body));
    }
  }

  class FakeEvent {
    constructor(type) {
      this.type = type;
    }
  }

  class FakeXHR {
    constructor() {
      this._listeners = {};
      this.readyState = 0;
      this.status = 0;
    }
    addEventListener(type, fn) {
      (this._listeners[type] = this._listeners[type] || []).push(fn);
    }
    dispatchEvent(ev) {
      const h = this["on" + ev.type];
      if (typeof h === "function") h.call(this, ev);
      for (const fn of (this._listeners[ev.type] || [])) {
        fn.call(this, ev);
      }
    }
    open(method, url, async) {
      calls.xhrOpen.push({ method, url, async });
      this.readyState = 1;
    }
    setRequestHeader(k, v) {
      if (this.readyState !== 1) throw new Error("InvalidStateError");
      calls.xhrHeader.push([k, v]);
    }
    abort() {}
    send(body) {
      calls.xhrSend.push(body);
      this.readyState = 4;
      this.status = 200;
    }
  }

  const sandbox = {
    Response: FakeResponse,
    Event: FakeEvent,
    XMLHttpRequest: FakeXHR,
    fetch: (input, init) => {
      calls.fetch.push(input);
      return Promise.resolve(new FakeResponse('{"ok":true}', { status: 200 }));
    },
    navigator: {
      sendBeacon: (url, data) => {
        calls.beacon.push(url);
        return false;
      },
    },
    setTimeout: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length;
    },
  };
  const ctx = vm.createContext(sandbox);
  sandbox.window = sandbox;
  vm.runInContext(script, ctx, { filename: "pf-page-hooks" });
  return { ctx, sandbox, calls, timers, script };
}

function sampleInnertube() {
  return {
    responseContext: { serviceTrackingParams: [] },
    pageVisualEffects: { cinematicContainerRenderer: {} },
    contents: {
      twoColumnWatchNextResults: {
        results: {
          results: {
            contents: [
              { videoPrimaryInfoRenderer: { title: "Keep me" } },
              {
                itemSectionRenderer: {
                  sectionIdentifier: "comment-item-section",
                  contents: [{ continuationItemRenderer: {} }],
                },
              },
              {
                itemSectionRenderer: {
                  sectionIdentifier: "related-items",
                  contents: [{ compactVideoRenderer: {} }],
                },
              },
              {
                itemSectionRenderer: {
                  sectionIdentifier: "video-description",
                  contents: [{ videoSecondaryInfoRenderer: {} }],
                },
              },
              {
                videoMetadataCarouselViewModel: {
                  carouselItems: [
                    { teaserType: "WATCH_UI_TEASER_TYPE_COMMENT", label: "Comments" },
                    { teaserType: "WATCH_UI_TEASER_TYPE_DESCRIPTION", label: "Desc" },
                  ],
                },
              },
            ],
          },
        },
        secondaryResults: { secondaryResults: { results: [{ compactVideoRenderer: {} }] } },
        conversationBar: { liveChatRenderer: { initialDisplayState: "EXPANDED" } },
      },
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            richGridRenderer: {
              contents: [
                {
                  richItemRenderer: {
                    content: {
                      videoRenderer: {
                        videoId: "abc12345678",
                        richThumbnail: { movingThumbnailRenderer: {} },
                        movingThumbnailRenderer: {},
                        inlinePlaybackEndpoint: { watchEndpoint: {} },
                      },
                    },
                  },
                },
                {
                  richItemRenderer: {
                    content: { shortsLockupViewModel: { entityId: "s1" } },
                  },
                },
                { reelShelfRenderer: { items: [{ reelItemRenderer: {} }] } },
                {
                  richSectionRenderer: {
                    content: {
                      richShelfRenderer: {
                        icon: { iconType: "YOUTUBE_SHORTS_BRAND_24" },
                        contents: [{ richItemRenderer: { content: { reelItemRenderer: {} } } }],
                      },
                    },
                  },
                },
                {
                  richSectionRenderer: {
                    content: {
                      richShelfRenderer: {
                        icon: { iconType: "BREAKING_NEWS" },
                        contents: [{ richItemRenderer: { content: { videoRenderer: { videoId: "news1" } } } }],
                      },
                    },
                  },
                },
                {
                  gridShelfViewModel: {
                    contents: [{ shortsLockupViewModel: { entityId: "s2" } }],
                  },
                },
              ],
            },
          },
        ],
      },
    },
    engagementPanels: [
      {
        engagementPanelSectionListRenderer: {
          panelIdentifier: "engagement-panel-comments-section",
          content: {},
        },
      },
      {
        engagementPanelSectionListRenderer: {
          targetId: "engagement-panel-comments-section",
          content: {},
        },
      },
      {
        engagementPanelSectionListRenderer: {
          panelIdentifier: "engagement-panel-searchable-transcript",
          content: {},
        },
      },
    ],
  };
}

// --- Full pruning via ytInitialData setter, WeakSet dedup, JSON.parse, Response.json ---
(async () => {
  const allOn = {
    comments: true, related: true, shorts: true,
    hover: true, liveChat: true, blockPings: true,
  };
  const p = makePage(allOn);

  // Only booleans interpolated into the chrome-evaluated script.
  assert.match(p.script, /var cfg = \{"comments":true,"related":true,"shorts":true,"hover":true,"liveChat":true,"blockPings":true,"isMusic":false\};/);

  // 1. Direct assignment to ytInitialData (via var declaration, as YouTube does).
  p.sandbox._sample = sampleInnertube();
  vm.runInContext("var ytInitialData = _sample;", p.ctx);
  const d = p.sandbox.ytInitialData;

  assert.equal("pageVisualEffects" in d, false, "ambient mode stripped");
  const watch = d.contents.twoColumnWatchNextResults;
  assert.equal("secondaryResults" in watch, false, "desktop related stripped");
  assert.equal("conversationBar" in watch, false, "live chat stripped");

  const watchContents = watch.results.results.contents;
  assert.equal(watchContents.length, 3, "comment + related itemSections dropped, primary + description + carousel kept");
  assert.ok(watchContents[0].videoPrimaryInfoRenderer);
  assert.equal(watchContents[1].itemSectionRenderer.sectionIdentifier, "video-description");
  const carousel = watchContents[2].videoMetadataCarouselViewModel.carouselItems;
  assert.equal(carousel.length, 1, "mobile comment teaser dropped");
  assert.equal(carousel[0].teaserType, "WATCH_UI_TEASER_TYPE_DESCRIPTION");

  assert.equal(d.engagementPanels.length, 1, "comment engagement panels dropped");
  assert.equal(d.engagementPanels[0].engagementPanelSectionListRenderer.panelIdentifier,
    "engagement-panel-searchable-transcript");

  const grid = d.contents.twoColumnBrowseResultsRenderer.tabs[0].richGridRenderer.contents;
  assert.equal(grid.length, 2, "regular video + Breaking News shelf kept; all Shorts dropped");
  const vr = grid[0].richItemRenderer.content.videoRenderer;
  assert.equal(vr.videoId, "abc12345678");
  assert.equal("richThumbnail" in vr, false, "richThumbnail stripped");
  assert.equal("movingThumbnailRenderer" in vr, false, "movingThumbnailRenderer stripped");
  assert.equal("inlinePlaybackEndpoint" in vr, false, "inlinePlaybackEndpoint stripped");
  assert.equal(grid[1].richSectionRenderer.content.richShelfRenderer.icon.iconType,
    "BREAKING_NEWS", "non-Shorts richShelfRenderer preserved");

  // 2. WeakSet guard: re-assigning the same object (m.youtube.com double-assign)
  // does not re-walk it.
  d.pageVisualEffects = { sentinel: true };
  vm.runInContext("window.ytInitialData = window.ytInitialData;", p.ctx);
  assert.deepEqual(p.sandbox.ytInitialData.pageVisualEffects, { sentinel: true },
    "WeakSet prevented re-walk on double assignment");

  // 3. ytInitialPlayerResponse setter + cyclic object safety.
  vm.runInContext(`
    var cyc = { responseContext: {}, pageVisualEffects: { glow: 1 } };
    cyc.self = cyc;
    window.ytInitialPlayerResponse = cyc;
  `, p.ctx);
  assert.equal("pageVisualEffects" in p.sandbox.ytInitialPlayerResponse, false);

  // 4. JSON.parse: prunes Innertube JSON, leaves non-YouTube JSON untouched.
  const rawYT = JSON.stringify(sampleInnertube());
  const parsedYT = vm.runInContext("JSON.parse(" + JSON.stringify(rawYT) + ")", p.ctx);
  assert.equal("pageVisualEffects" in parsedYT, false);
  assert.equal("conversationBar" in parsedYT.contents.twoColumnWatchNextResults, false);

  const nonYT = JSON.stringify({
    pageVisualEffects: { keep: 1 },
    conversationBar: { keep: 2 },
    richThumbnail: { keep: 3 },
  });
  const parsedNonYT = vm.runInContext("JSON.parse(" + JSON.stringify(nonYT) + ")", p.ctx);
  assert.equal(JSON.stringify(parsedNonYT), nonYT, "non-Innertube JSON untouched");

  // 5. Response.prototype.json: prunes Innertube response, preserves non-Innertube.
  const respYT = new p.sandbox.Response(rawYT, { status: 200 });
  const rJson = await respYT.json();
  assert.equal("pageVisualEffects" in rJson, false);
  assert.equal("secondaryResults" in rJson.contents.twoColumnWatchNextResults, false);

  const respOther = new p.sandbox.Response(nonYT, { status: 200 });
  const oJson = await respOther.json();
  assert.deepEqual(oJson.pageVisualEffects, { keep: 1 });

  // 6. Selective prefs off: only pageVisualEffects is deleted when all skip* are false.
  const pOff = makePage({
    comments: false, related: false, shorts: false,
    hover: false, liveChat: false, blockPings: false,
  });
  pOff.sandbox._sample = sampleInnertube();
  vm.runInContext("window.ytInitialData = _sample;", pOff.ctx);
  const dOff = pOff.sandbox.ytInitialData;
  assert.equal("pageVisualEffects" in dOff, false, "ambient mode always pruned");
  assert.ok(dOff.contents.twoColumnWatchNextResults.secondaryResults, "related kept");
  assert.ok(dOff.contents.twoColumnWatchNextResults.conversationBar, "liveChat kept");
  assert.equal(dOff.engagementPanels.length, 3, "comments kept");
  assert.equal(dOff.contents.twoColumnBrowseResultsRenderer.tabs[0].richGridRenderer.contents.length, 6, "shorts kept");

  // 7. Synthetic 204 telemetry interception (blockPings: true).
  const blockedUrls = [
    "https://www.youtube.com/api/stats/ads?a=1",
    "https://www.youtube.com/api/stats/qoe?fmt=135",
    "https://www.youtube.com/api/stats/atr?el=detailpage",
    "https://www.youtube.com/ptracking?html5=1",
    "https://www.youtube.com/pagead/interaction/?ai=1",
    "https://www.youtube.com/youtubei/v1/log_event?alt=json",
    "https://www.youtube.com/generate_204?a=1",
    "https://www.youtube.com/csi_204?s=youtube",
    "https://googleads.g.doubleclick.net/pagead/id",
  ];
  const allowedUrls = [
    "https://www.youtube.com/api/stats/watchtime?docid=dQw4w9WgXcQ",
    "https://www.youtube.com/api/stats/playback?docid=dQw4w9WgXcQ",
    "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
    "https://www.youtube.com/youtubei/v1/next?prettyPrint=false",
    "https://www.youtube.com/results?search_query=doubleclick.net",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ#doubleclick.net",
  ];

  for (const url of blockedUrls) {
    const r1 = await p.sandbox.fetch(url);
    assert.equal(r1.status, 204, "fetch string 204: " + url);
    assert.equal(r1.body, undefined);
    const r2 = await p.sandbox.fetch({ url });
    assert.equal(r2.status, 204, "fetch Request 204: " + url);
    assert.equal(p.sandbox.navigator.sendBeacon(url, "x"), true, "sendBeacon 204: " + url);
  }
  assert.equal(p.calls.fetch.length, 0, "blocked fetch never reached network");
  assert.equal(p.calls.beacon.length, 0, "blocked sendBeacon never reached network");

  for (const url of allowedUrls) {
    const r = await p.sandbox.fetch(url);
    assert.equal(r.status, 200, "allowed fetch passes: " + url);
    assert.equal(p.sandbox.navigator.sendBeacon(url, "x"), false, "allowed sendBeacon passes: " + url);
  }
  assert.equal(p.calls.fetch.length, allowedUrls.length);
  assert.equal(p.calls.beacon.length, allowedUrls.length);

  // isPingUrl handles null-proto and throwing toString objects without throwing.
  const badObj = Object.create(null);
  const rBad = await p.sandbox.fetch(badObj);
  assert.equal(rBad.status, 200);
  const throwObj = { toString() { throw new Error("boom"); } };
  const rThrow = await p.sandbox.fetch(throwObj);
  assert.equal(rThrow.status, 200);

  // XMLHttpRequest: blocked ping synthesizes readyState 1 on open, then 4 / 204 async.
  const xhr = new p.sandbox.XMLHttpRequest();
  const events = [];
  xhr.onreadystatechange = () => events.push(["rs", xhr.readyState, xhr.status]);
  xhr.onload = () => events.push(["load", xhr.readyState, xhr.status]);
  xhr.onloadend = () => events.push(["loadend", xhr.readyState, xhr.status]);
  xhr.open("POST", "https://www.youtube.com/youtubei/v1/log_event?alt=json", true);
  assert.equal(xhr.readyState, 1, "blocked open shadows readyState=1");
  xhr.setRequestHeader("Content-Type", "application/json");
  xhr.send("{}");
  assert.equal(p.calls.xhrOpen.length, 0, "blocked XHR did not open network");
  assert.equal(p.calls.xhrSend.length, 0, "blocked XHR did not send network");
  assert.equal(events.length, 0, "async dispatch deferred via setTimeout(0)");
  assert.equal(p.timers.length, 1);
  assert.equal(p.timers[0].ms, 0);
  p.timers.shift().fn();
  assert.deepEqual(events, [["rs", 4, 204], ["load", 4, 204], ["loadend", 4, 204]]);

  // Reusing the same XHR for watchtime clears shadowed getters and delegates.
  xhr.open("GET", "https://www.youtube.com/api/stats/watchtime?docid=abc", true);
  xhr.setRequestHeader("X-Test", "1");
  xhr.send();
  assert.equal(p.calls.xhrOpen.length, 1);
  assert.equal(p.calls.xhrSend.length, 1);
  assert.equal(xhr.status, 200);

  // Aborting a blocked XHR before timer fires suppresses events.
  const xhrAbort = new p.sandbox.XMLHttpRequest();
  let abortFired = false;
  xhrAbort.onload = () => { abortFired = true; };
  xhrAbort.open("POST", "https://www.youtube.com/api/stats/qoe?x=1", true);
  xhrAbort.send();
  xhrAbort.abort();
  p.timers.shift().fn();
  assert.equal(abortFired, false, "aborted ping XHR does not fire load");

  // Blocked open+send -> immediate open(realUrl) before timer fires: stale timer is a no-op.
  const xhrRace = new p.sandbox.XMLHttpRequest();
  const raceEv = [];
  xhrRace.onreadystatechange = () => raceEv.push("rs");
  xhrRace.onload = () => raceEv.push("load");
  xhrRace.open("POST", "https://www.youtube.com/api/stats/qoe?race=1", true);
  xhrRace.send();
  xhrRace.open("GET", "https://www.youtube.com/api/stats/watchtime?race=2", true);
  xhrRace.send();
  assert.equal(xhrRace.status, 200);
  p.timers.shift().fn();
  assert.deepEqual(raceEv, [], "stale blocked timer did not fire after open(realUrl)");
  assert.equal(xhrRace.status, 200, "stale blocked timer did not clobber real status");

  // onreadystatechange calling abort() stops load/loadend.
  const xhrReentAbort = new p.sandbox.XMLHttpRequest();
  const reentAbortEv = [];
  xhrReentAbort.onreadystatechange = () => {
    reentAbortEv.push("rs");
    xhrReentAbort.abort();
  };
  xhrReentAbort.onload = () => reentAbortEv.push("load");
  xhrReentAbort.onloadend = () => reentAbortEv.push("loadend");
  xhrReentAbort.open("POST", "https://www.youtube.com/generate_204?r=1", true);
  xhrReentAbort.send();
  p.timers.shift().fn();
  assert.deepEqual(reentAbortEv, ["rs"], "abort() inside readystatechange stops load/loadend");

  // onreadystatechange calling open(realUrl) stops load/loadend and clears shadows.
  const xhrReentOpen = new p.sandbox.XMLHttpRequest();
  const reentOpenEv = [];
  xhrReentOpen.onreadystatechange = () => {
    reentOpenEv.push("rs");
    xhrReentOpen.open("GET", "https://www.youtube.com/api/stats/watchtime?reent=1", true);
  };
  xhrReentOpen.onload = () => reentOpenEv.push("load");
  xhrReentOpen.onloadend = () => reentOpenEv.push("loadend");
  xhrReentOpen.open("POST", "https://www.youtube.com/csi_204?r=2", true);
  xhrReentOpen.send();
  p.timers.shift().fn();
  assert.deepEqual(reentOpenEv, ["rs"], "open(realUrl) inside readystatechange stops load/loadend");
  assert.equal(xhrReentOpen.readyState, 1, "shadow cleared for real open()");
  xhrReentOpen.send();
  assert.equal(xhrReentOpen.status, 200);

  // Blocked -> blocked reuse: first timer ignored, second completes with second URL.
  const xhrB2B = new p.sandbox.XMLHttpRequest();
  const b2bEv = [];
  xhrB2B.onload = () => b2bEv.push([xhrB2B.status, xhrB2B.responseURL]);
  xhrB2B.open("POST", "https://www.youtube.com/api/stats/qoe?first=1", true);
  xhrB2B.send();
  xhrB2B.open("POST", "https://www.youtube.com/api/stats/atr?second=2", true);
  assert.equal(xhrB2B.readyState, 1, "blocked->blocked open resets readyState=1");
  xhrB2B.send();
  p.timers.shift().fn();
  assert.deepEqual(b2bEv, [], "first blocked timer ignored after blocked reuse");
  p.timers.shift().fn();
  assert.deepEqual(b2bEv, [[204, "https://www.youtube.com/api/stats/atr?second=2"]]);

  // Strict-mode prune() safety: frozen objects/arrays & throwing getters never
  // abort pruning or leave ytInitialData unassigned.
  vm.runInContext(`
    var frozenChild = Object.freeze({ pageVisualEffects: { glow: 1 } });
    var frozenArr = Object.freeze([{ reelShelfRenderer: {} }]);
    var throwingObj = { get bad() { throw new Error("getter"); }, conversationBar: { x: 1 } };
    var tough = {
      responseContext: {},
      frozenChild: frozenChild,
      frozenArr: frozenArr,
      throwingObj: throwingObj,
      pageVisualEffects: { removeMe: true },
      contents: [
        { commentTeaser: { teaserType: "WATCH_UI_TEASER_TYPE_COMMENT" }, keepMe: { title: "Keep" } },
        { soleTeaser: { teaserType: "WATCH_UI_TEASER_TYPE_COMMENT" } }
      ]
    };
    window.ytInitialData = tough;
  `, p.ctx);
  assert.ok(p.sandbox.ytInitialData, "ytInitialData assigned even with frozen/throwing nodes");
  assert.equal("pageVisualEffects" in p.sandbox.ytInitialData, false, "mutable sibling still pruned");
  assert.equal("conversationBar" in p.sandbox.ytInitialData.throwingObj, false, "mutable key beside throwing getter pruned");
  assert.equal(p.sandbox.ytInitialData.contents.length, 1, "multi-key container kept, single-key comment teaser dropped");
  assert.equal("commentTeaser" in p.sandbox.ytInitialData.contents[0], false, "comment teaser key deleted inside multi-key container");
  assert.equal(p.sandbox.ytInitialData.contents[0].keepMe.title, "Keep");

  // _pageEval Cu.Sandbox fallback when win.eval throws under CSP.
  {
    let sandboxOpts = null;
    const { context: c2, service: s2 } = load();
    c2.Components.utils.Sandbox = (principal, opts) => {
      sandboxOpts = { principal, opts };
      return { principal };
    };
    c2.Components.utils.evalInSandbox = (src, sb) => {
      assert.equal(sb.principal, sandboxOpts.principal);
      return "from-sandbox:" + src.length;
    };
    const cspWin = { eval: () => { throw new Error("EvalError: call to eval() blocked by CSP"); } };
    const res = s2._pageEval(cspWin, "(function(){})()");
    assert.equal(res, "from-sandbox:16");
    assert.equal(sandboxOpts.principal, cspWin);
    assert.equal(sandboxOpts.opts.sandboxPrototype, cspWin);
    assert.equal(sandboxOpts.opts.wantXrays, false);
    assert.equal(sandboxOpts.opts.sameZoneAs, cspWin);
  }

  // blockPings: false leaves fetch/sendBeacon/XHR untouched.
  const rOff = await pOff.sandbox.fetch("https://www.youtube.com/api/stats/qoe?fmt=135");
  assert.equal(rOff.status, 200, "blockPings=false does not intercept fetch");
  assert.equal(pOff.sandbox.navigator.sendBeacon("https://www.youtube.com/generate_204", ""), false);

  // --- YouTube Music (music.youtube.com) targeted optimizations ---
  // 1. _onDocument skips _sync and _hookWatchClicks on music.youtube.com.
  {
    const { service: sM } = load();
    const calls = [];
    for (const m of ["_capFps", "_installPageHooks", "_setPrefCookie",
      "_setConsentCookie", "_hookWatchClicks", "_sync", "_applyQuality", "_applyStats"]) {
      sM[m] = (...args) => calls.push([m, args[1]]);
    }
    const ytmDoc = {
      defaultView: { location: { hostname: "music.youtube.com", pathname: "/" } },
      documentURIObject: { host: "music.youtube.com", schemeIs: s => s === "https" },
    };
    sM._onDocument(ytmDoc);
    assert.deepEqual(calls.map(c => c[0]), [
      "_capFps", "_installPageHooks", "_setPrefCookie",
      "_setConsentCookie", "_applyQuality", "_applyStats",
    ], "music.youtube.com skips _hookWatchClicks and _sync");
    assert.equal(calls.find(c => c[0] === "_installPageHooks")[1], true);

    calls.length = 0;
    const ytDoc = {
      defaultView: { location: { hostname: "www.youtube.com", pathname: "/" } },
      documentURIObject: { host: "www.youtube.com", schemeIs: s => s === "https" },
    };
    sM._onDocument(ytDoc);
    assert.ok(calls.some(c => c[0] === "_sync"), "www.youtube.com runs _sync");
    assert.ok(calls.some(c => c[0] === "_hookWatchClicks"), "www.youtube.com runs _hookWatchClicks");
    assert.equal(calls.find(c => c[0] === "_installPageHooks")[1], false);
  }

  // 2. _qualityFor & _applyQuality: "tiny" (144p) on music.youtube.com under "auto",
  //    even on multi-core; explicit pref overrides; regular YouTube unchanged.
  {
    const { service: sQ } = load();
    const stored = new Map();
    const asked = [];
    const ytmDoc = {
      documentURIObject: { host: "music.youtube.com" },
      defaultView: {
        location: { hostname: "music.youtube.com", pathname: "/" },
        navigator: { hardwareConcurrency: 4 },
        localStorage: { setItem: (k, v) => stored.set(k, v) },
      },
      addEventListener: noop,
      getElementById: id => id === "movie_player" ? {
        wrappedJSObject: { setPlaybackQualityRange: (a, b) => asked.push([a, b]) },
      } : null,
    };
    assert.equal(sQ._qualityFor(ytmDoc), "tiny", "YTM defaults to tiny even on 4 cores");
    sQ._applyQuality(ytmDoc);
    const rec = JSON.parse(stored.get("yt-player-quality"));
    assert.equal(JSON.parse(rec.data).quality, 144);
    assert.deepEqual(asked, [["tiny", "tiny"]]);

    const ytMultiDoc = {
      documentURIObject: { host: "www.youtube.com" },
      defaultView: {
        location: { hostname: "www.youtube.com", pathname: "/watch" },
        navigator: { hardwareConcurrency: 4 },
      },
    };
    assert.equal(sQ._qualityFor(ytMultiDoc), null, "regular YT multi-core still uncapped");

    // Explicit pref overrides "tiny" on music.youtube.com.
    const { service: sMed } = load([["bluefox.youtube.maxQuality", "medium"]]);
    assert.equal(sMed._qualityFor(ytmDoc), "medium");
    const { service: sBest } = load([["bluefox.youtube.maxQuality", "best"]]);
    assert.equal(sBest._qualityFor(ytmDoc), null);
  }

  // 3. YTM pageHooksScript: shallow pruneMusic + blockPings.
  {
    const pm = makePage(allOn, true);
    assert.match(pm.script, /"isMusic":true/);

    // Home browse: strips ads/visuals/background, caps 5 shelves -> 3, 12 items -> 8,
    // and does NOT deep-walk nested desktop keys like richThumbnail/conversationBar.
    const mkItems = n => Array.from({ length: n }, (_, i) => ({
      musicTwoRowItemRenderer: { id: i, richThumbnail: { keep: true } },
    }));
    const homeBrowse = {
      responseContext: {},
      adPlacements: [{}],
      playerAds: [{}],
      adSlots: [{}],
      pageVisualEffects: { glow: 1 },
      background: { musicThumbnailRenderer: { huge: true } },
      contents: {
        singleColumnBrowseResultsRenderer: {
          tabs: [{
            tabRenderer: {
              content: {
                sectionListRenderer: {
                  contents: [
                    { musicCarouselShelfRenderer: { contents: mkItems(12) } },
                    { musicImmersiveCarouselShelfRenderer: { contents: mkItems(10) } },
                    { musicCarouselShelfRenderer: { contents: mkItems(5) } },
                    { musicCarouselShelfRenderer: { contents: mkItems(12) } },
                    { musicCarouselShelfRenderer: { contents: mkItems(12) } },
                  ],
                },
              },
            },
          }],
        },
      },
    };
    const parsedHome = vm.runInContext("JSON.parse(" + JSON.stringify(JSON.stringify(homeBrowse)) + ")", pm.ctx);
    assert.equal("adPlacements" in parsedHome, false);
    assert.equal("playerAds" in parsedHome, false);
    assert.equal("adSlots" in parsedHome, false);
    assert.equal("pageVisualEffects" in parsedHome, false);
    assert.equal("background" in parsedHome, false, "home blurred background deleted");
    const shelves = parsedHome.contents.singleColumnBrowseResultsRenderer.tabs[0].tabRenderer.content.sectionListRenderer.contents;
    assert.equal(shelves.length, 3, "home browse capped to 3 shelves");
    assert.equal(shelves[0].musicCarouselShelfRenderer.contents.length, 8, "shelf 0 capped to 8 items");
    assert.equal(shelves[1].musicImmersiveCarouselShelfRenderer.contents.length, 8, "immersive shelf capped to 8 items");
    assert.equal(shelves[2].musicCarouselShelfRenderer.contents.length, 5, "short shelf preserved");
    assert.equal(shelves[0].musicCarouselShelfRenderer.contents[0].musicTwoRowItemRenderer.richThumbnail.keep, true,
      "shallow pruneMusic did not deep-walk desktop keys");

    // Search, watchNext, playlist, and artist pages are NOT trimmed.
    const searchRes = {
      responseContext: {},
      contents: {
        tabbedSearchResultsRenderer: {
          tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: Array(6).fill({ musicShelfRenderer: { contents: mkItems(15) } }) } } } }],
        },
      },
    };
    const parsedSearch = vm.runInContext("JSON.parse(" + JSON.stringify(JSON.stringify(searchRes)) + ")", pm.ctx);
    assert.equal(parsedSearch.contents.tabbedSearchResultsRenderer.tabs[0].tabRenderer.content.sectionListRenderer.contents.length, 6);

    const watchNext = {
      responseContext: {},
      contents: {
        singleColumnMusicWatchNextResultsRenderer: {
          tabbedRenderer: { watchNextTabbedResultsRenderer: { tabs: [{ tabRenderer: { content: { musicQueueRenderer: { contents: mkItems(25) } } } }] } },
        },
      },
    };
    const parsedQueue = vm.runInContext("JSON.parse(" + JSON.stringify(JSON.stringify(watchNext)) + ")", pm.ctx);
    assert.equal(parsedQueue.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer.watchNextTabbedResultsRenderer.tabs[0].tabRenderer.content.musicQueueRenderer.contents.length, 25);

    const artistBrowse = {
      responseContext: {},
      background: { musicThumbnailRenderer: { artist: true } },
      contents: {
        singleColumnBrowseResultsRenderer: {
          tabs: [{
            tabRenderer: {
              content: {
                sectionListRenderer: {
                  contents: [
                    { musicShelfRenderer: { contents: mkItems(10) } },
                    { musicCarouselShelfRenderer: { contents: mkItems(12) } },
                    { musicCarouselShelfRenderer: { contents: mkItems(12) } },
                    { musicCarouselShelfRenderer: { contents: mkItems(12) } },
                  ],
                },
              },
            },
          }],
        },
      },
    };
    const parsedArtist = vm.runInContext("JSON.parse(" + JSON.stringify(JSON.stringify(artistBrowse)) + ")", pm.ctx);
    const artistShelves = parsedArtist.contents.singleColumnBrowseResultsRenderer.tabs[0].tabRenderer.content.sectionListRenderer.contents;
    assert.equal(artistShelves.length, 4, "artist page shelves untouched");
    assert.equal(artistShelves[1].musicCarouselShelfRenderer.contents.length, 12, "artist carousel items untouched");
    assert.ok(parsedArtist.background, "artist background preserved");

    // Player response: keeps ALL audio formats, caps video adaptiveFormats <=240p
    // and muxed formats <=360p when adaptiveFormats present.
    const playerResp = {
      responseContext: {},
      adPlacements: [{}],
      streamingData: {
        formats: [
          { itag: 18, mimeType: 'video/mp4; codecs="avc1"', height: 360 },
          { itag: 22, mimeType: 'video/mp4; codecs="avc1"', height: 720 },
        ],
        adaptiveFormats: [
          { itag: 251, mimeType: 'audio/webm; codecs="opus"', bitrate: 160000 },
          { itag: 140, mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 128000 },
          { itag: 160, mimeType: 'video/mp4; codecs="avc1"', height: 144 },
          { itag: 133, mimeType: 'video/mp4; codecs="avc1"', height: 240 },
          { itag: 134, mimeType: 'video/mp4; codecs="avc1"', height: 360 },
          { itag: 136, mimeType: 'video/mp4; codecs="avc1"', height: 720 },
          { itag: 137, mimeType: 'video/mp4; codecs="avc1"', height: 1080 },
        ],
      },
    };
    const parsedPlayer = vm.runInContext("JSON.parse(" + JSON.stringify(JSON.stringify(playerResp)) + ")", pm.ctx);
    assert.equal("adPlacements" in parsedPlayer, false);
    assert.deepEqual(Array.from(parsedPlayer.streamingData.adaptiveFormats, f => f.itag), [251, 140, 160, 133],
      "all audio kept + video capped at <=240p");
    assert.deepEqual(Array.from(parsedPlayer.streamingData.formats, f => f.itag), [18],
      "muxed formats capped at <=360p when adaptiveFormats exist");

    // Fallback when ALL video adaptiveFormats are >240p: keep single lowest video + all audio.
    const highOnly = {
      responseContext: {},
      playerResponse: {
        adSlots: [{}],
        streamingData: {
          formats: [
            { itag: 22, mimeType: 'video/mp4', height: 720 },
            { itag: 59, mimeType: 'video/mp4', height: 480 },
          ],
          adaptiveFormats: [
            { itag: 251, mimeType: 'audio/webm', bitrate: 160000 },
            { itag: 136, mimeType: 'video/mp4', height: 720 },
            { itag: 134, mimeType: 'video/mp4', height: 360 },
            { itag: 137, mimeType: 'video/mp4', height: 1080 },
          ],
        },
      },
    };
    const parsedHigh = vm.runInContext("JSON.parse(" + JSON.stringify(JSON.stringify(highOnly)) + ")", pm.ctx);
    assert.equal("adSlots" in parsedHigh.playerResponse, false);
    assert.deepEqual(Array.from(parsedHigh.playerResponse.streamingData.adaptiveFormats, f => f.itag), [251, 134],
      "single lowest-height video (360p) kept as fallback alongside all audio");
    assert.deepEqual(Array.from(parsedHigh.playerResponse.streamingData.formats, f => f.itag), [59],
      "single lowest muxed format (480p) kept when all >360p");

    // Muxed-only fallback (no adaptiveFormats): leave formats intact.
    const muxedOnly = {
      responseContext: {},
      streamingData: {
        formats: [
          { itag: 18, mimeType: 'video/mp4', height: 360 },
          { itag: 22, mimeType: 'video/mp4', height: 720 },
        ],
      },
    };
    const parsedMuxed = vm.runInContext("JSON.parse(" + JSON.stringify(JSON.stringify(muxedOnly)) + ")", pm.ctx);
    assert.deepEqual(Array.from(parsedMuxed.streamingData.formats, f => f.itag), [18, 22],
      "muxed formats left intact when no adaptiveFormats exist");

    // blockPings still active on music.youtube.com.
    const ytmPing = await pm.sandbox.fetch("https://music.youtube.com/youtubei/v1/log_event?alt=json");
    assert.equal(ytmPing.status, 204);
    assert.equal(pm.sandbox.navigator.sendBeacon("https://music.youtube.com/api/stats/qoe?fmt=251", ""), true);
    const ytmWatchtime = await pm.sandbox.fetch("https://music.youtube.com/api/stats/watchtime?docid=abc");
    assert.equal(ytmWatchtime.status, 200);
  }

  console.log("YouTube lite: pref defaults, Ambient/Live Chat + YTM CSS lifecycle, " +
    "pre-render Innertube pruning, frozen/throwing safety, WeakSet dedup, " +
    "non-YouTube JSON guard, CSP Sandbox fallback, synthetic-204 " +
    "(Gecko 57 Response(undefined,204) + XHR reuse/re-entrancy), and " +
    "YouTube Music optimizations passed");
})().catch(err => {
  console.error(err);
  process.exit(1);
});

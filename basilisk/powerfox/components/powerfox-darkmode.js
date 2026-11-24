/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * PowerFox: force dark mode on websites.
 *
 * The engine has no prefers-color-scheme and no colour scheme machinery, so
 * the effect is a user sheet that inverts the page and inverts media back
 * (see chrome://browser/content/darkmode.css).  This component owns the
 * sheet's lifetime and one piece of document state:
 *
 *   - the sheet is registered as a USER_SHEET while the pref is true, and
 *     registering/unregistering restyles already-open documents, so the
 *     change is live;
 *   - a page measured light is tagged [powerfox-light] on <html>, and the
 *     sheet keys the inversion off that attribute.  A page that is never
 *     measured (about:, file:, view-source:) and a page that paints its own
 *     dark background are therefore not touched at all, instead of being
 *     inverted and having to be un-inverted again.
 *
 * Measurement is the awkward part.  The sheet paints its own #131313 on the
 * root element, so while a page is tagged getComputedStyle(html) no longer
 * reports the page's own colour; and a dark background is often resolved
 * after DOMContentLoaded (a stylesheet further down, a wrapper element, a
 * theme script).  So the classification is taken from the painted area:
 *
 *   body's background if it paints one, else html's (read with the tag lifted
 *   inside a single task, so no frame is painted in between), else whatever
 *   element actually covers the viewport at four corners and the centre.
 *   A transparent background is unknown at every step, not white.
 *
 * and it is repeated: at DOMContentLoaded and again in the animation frame
 * that follows (after the first layout, before the first paint), one second
 * after DOMContentLoaded, at load, one second after load, on a same-document
 * navigation, on resize and when the tab becomes visible.  A page that flips
 * its own theme is caught by the attribute observer on <html>/<body>.
 */

// Component scripts get no Cc/Ci/Cu aliases; everything else in the tree
// spells them out the same way.
var Cc = Components.classes, Ci = Components.interfaces, Cu = Components.utils;

const { Services } = Cu.import("resource://gre/modules/Services.jsm", {});
const { XPCOMUtils } = Cu.import("resource://gre/modules/XPCOMUtils.jsm", {});
// Chrome-side timers: a component must not depend on a content window's timer
// queue surviving its document.
const { setTimeout: setTimer, clearTimeout: clearTimer,
        setInterval: setRepeating, clearInterval: clearRepeating } =
  Cu.import("resource://gre/modules/Timer.jsm", {});

const PREF_DARK = "bluefox.content.darkMode";
const DARK_CSS = "chrome://browser/content/darkmode.css";

// Set on <html> once the page is measured light; darkmode.css keys off it.
const LIGHT_ATTR = "powerfox-light";

// Below this perceived luminance (0-255) the page counts as dark already.
const DARK_LUMA = 96;

// Attributes whose value can name the page's own colour scheme.  GitHub uses
// data-color-mode, Bootstrap data-bs-theme, Docusaurus data-theme, MkDocs
// Material data-md-color-scheme.
const SCHEME_ATTRS = ["data-theme", "data-color-mode", "data-bs-theme",
                      "data-md-color-scheme"];

// Matched against a class list or one of the values above.
const SCHEME_DARK = /(^|[\s_-])(dark|night|black|dim|slate|midnight)($|[\s_-])/i;

const STYLESHEET_SERVICE = "@mozilla.org/content/style-sheet-service;1";

function PowerFoxDarkModeService() {
  this.wrappedJSObject = this;
  this._sheet = null;
  this._docs = new WeakMap();
}

PowerFoxDarkModeService.prototype = {
  classDescription: "PowerFox website dark mode",
  classID: Components.ID("{7c2e5b41-9d84-4f6a-b3c7-2e9180d4a6f3}"),
  contractID: "@powerfox.morphos.org/darkmode;1",

  QueryInterface: XPCOMUtils.generateQI([Ci.nsIObserver]),

  observe: function (subject, topic, data) {
    switch (topic) {
      case "profile-after-change":
        this._startup();
        break;
      case "quit-application":
        this._shutdown();
        break;
      case "document-element-inserted":
        if (this._sheet) {
          this._watch(subject);
        }
        break;
      case "nsPref:changed":
        if (data === PREF_DARK) {
          this._apply();
        }
        break;
    }
  },

  _startup: function () {
    Services.obs.addObserver(this, "quit-application", false);
    Services.obs.addObserver(this, "document-element-inserted", false);
    Services.prefs.addObserver(PREF_DARK, this, false);
    this._apply();
  },

  // Both topics were registered in _startup, so their observer lists exist and
  // removing an observer that is not in them is not an error.
  _shutdown: function () {
    Services.obs.removeObserver(this, "quit-application");
    Services.obs.removeObserver(this, "document-element-inserted");
    Services.prefs.removeObserver(PREF_DARK, this);
    this._forEachDoc(this._detach);
    this._unload();
  },

  _apply: function () {
    if (!Services.prefs.getBoolPref(PREF_DARK, false)) {
      this._unload();
      // The tag would otherwise survive into a later pref-on as a stale
      // verdict for a page that has since changed.
      this._forEachDoc(this._detach);
      return;
    }
    this._load();
    // Pages opened while the pref was off have no tag yet: measure them now
    // instead of leaving a dark page inverted until it is reloaded.
    this._forEachDoc(this._watch);
  },

  _forEachDoc: function (fn) {
    let windows = Services.wm.getEnumerator("navigator:browser");
    while (windows.hasMoreElements()) {
      let win = windows.getNext();
      let tabs;
      try {
        tabs = win.gBrowser.tabs;
      } catch (e) {
        continue;
      }
      for (let i = 0; tabs && i < tabs.length; i++) {
        let doc;
        try {
          doc = win.gBrowser.getBrowserForTab(tabs[i]).contentDocument;
        } catch (e) {
          continue;
        }
        if (doc) {
          fn.call(this, doc);
        }
      }
    }
  },

  // _sheet is the record of what is registered, so no sheetRegistered() query
  // is needed: it is null exactly while the sheet is not loaded.
  _load: function () {
    if (this._sheet) {
      return;
    }
    let uri = Services.io.newURI(DARK_CSS, null, null);
    Cc[STYLESHEET_SERVICE].getService(Ci.nsIStyleSheetService)
      .loadAndRegisterSheet(uri, Ci.nsIStyleSheetService.USER_SHEET);
    this._sheet = uri;
  },

  _unload: function () {
    if (!this._sheet) {
      return;
    }
    let uri = this._sheet;
    this._sheet = null;
    Cc[STYLESHEET_SERVICE].getService(Ci.nsIStyleSheetService)
      .unregisterSheet(uri, Ci.nsIStyleSheetService.USER_SHEET);
  },

  // document-element-inserted runs before the page has a body, so the first
  // measurement waits for DOMContentLoaded; the listeners installed here keep
  // following the document afterwards.
  _watch: function (doc) {
    let win, root;
    try {
      win = doc.defaultView;
      root = doc.documentElement;
    } catch (e) {
      return;
    }
    if (!win || win.top !== win || !root || root.localName !== "html") {
      return;
    }
    // about:, file: and view-source: documents are outside the sheet's
    // @-moz-document scope, so there is nothing to decide for them.
    let scheme = "";
    try {
      scheme = doc.documentURIObject.scheme;
    } catch (e) {}
    if (scheme !== "http" && scheme !== "https") {
      return;
    }
    if (this._docs.has(doc)) {
      this._classify(doc, "pref");
      return;
    }

    let self = this;
    let st = { timer: 0, observer: null, poll: 0, url: null, sig: "",
               last: "", loaded: false, onDCL: null, onLoad: null,
               onResize: null, onVis: null };
    this._docs.set(doc, st);

    st.onDCL = function () {
      doc.removeEventListener("DOMContentLoaded", st.onDCL, true);
      self._classify(doc, "domcontentloaded");
      // The frame after the first layout: element positions are final, and no
      // paint has happened yet, so a dark page is un-inverted before it shows.
      try {
        win.requestAnimationFrame(function () {
          self._classify(doc, "firstpaint");
        });
      } catch (e) {}
      self._observe(doc, st);
      // A page whose load never completes (a hanging subresource) still gets
      // one re-measure, and a theme applied 0.6 s after load is caught here
      // even if the load event is handled late.
      self._later(doc, st, 1000, "domcontentloaded+1s");
    };
    // The load event is fired at the document in this engine and at the
    // window in others; whichever arrives first wins.
    st.onLoad = function () {
      if (st.loaded) {
        return;
      }
      st.loaded = true;
      doc.removeEventListener("load", st.onLoad, true);
      win.removeEventListener("load", st.onLoad, true);
      self._classify(doc, "load");
      self._later(doc, st, 1000, "load+1s");
    };
    st.onResize = function () {
      self._later(doc, st, 150, "resize");
    };
    st.onVis = function () {
      if (doc.visibilityState !== "visible") {
        // A background tab is not painted; stop paying for the URL poll.
        self._stopPoll(st);
        return;
      }
      // A background tab is not painted and rAF does not run in it, so this is
      // the first chance to look at a page loaded in the background.
      self._classify(doc, "visible");
      self._poll(doc, st);
    };

    doc.addEventListener("DOMContentLoaded", st.onDCL, true);
    doc.addEventListener("load", st.onLoad, true);
    win.addEventListener("load", st.onLoad, true);
    doc.addEventListener("visibilitychange", st.onVis, false);
    win.addEventListener("resize", st.onResize, false);
    if (doc.visibilityState === "visible") {
      this._poll(doc, st);
    }

    if (doc.readyState !== "loading") {
      // Loaded before the pref was turned on (or before this document existed
      // in a tab): no DOMContentLoaded is coming.
      this._observe(doc, st);
      this._classify(doc, "existing");
      this._later(doc, st, 1000, "existing+1s");
    }
  },

  // A same-document navigation (pushState, replaceState, a hash change) fires
  // no event the chrome side can see: this engine's docShell does not report
  // one to an nsIWebProgress location listener, and wrapping the page's
  // history functions from chrome makes the page's own pushState throw
  // "Not enough arguments".  So the URL is compared once a second instead --
  // one string compare per visible tab, nothing at all in a background tab.
  _poll: function (doc, st) {
    if (this._docs.get(doc) !== st) {
      return;                       // torn down (pref off) while queued
    }
    let url;
    try {
      url = doc.documentURI;
    } catch (e) {
      return;
    }
    if (st.url === null) {
      st.url = url;
    } else if (url !== st.url) {
      st.url = url;
      this._later(doc, st, 0, "navigation");
    }
    if (!st.poll) {
      let self = this;
      st.poll = setRepeating(function () {
        self._poll(doc, st);
      }, 1000);
    }
  },

  _stopPoll: function (st) {
    if (st.poll) {
      clearRepeating(st.poll);
      st.poll = 0;
    }
  },

  _teardown: function (doc, st) {
    if (st.timer) {
      clearTimer(st.timer);
      st.timer = 0;
    }
    if (st.observer) {
      try {
        st.observer.disconnect();
      } catch (e) {}
      st.observer = null;
    }
    this._stopPoll(st);
    let win = null;
    try {
      win = doc.defaultView;
    } catch (e) {}
    try {
      doc.removeEventListener("DOMContentLoaded", st.onDCL, true);
      doc.removeEventListener("load", st.onLoad, true);
      doc.removeEventListener("visibilitychange", st.onVis, false);
      if (win) {
        win.removeEventListener("load", st.onLoad, true);
        win.removeEventListener("resize", st.onResize, false);
      }
    } catch (e) {}
  },

  _detach: function (doc) {
    let st = this._docs.get(doc);
    if (st) {
      this._docs.delete(doc);
      this._teardown(doc, st);
    }
    let root = doc.documentElement;
    if (root) {
      root.removeAttribute(LIGHT_ATTR);
    }
  },

  // One timer per document: a later re-measure supersedes an earlier one, so
  // a burst of resize or mutation events costs one classification.
  _later: function (doc, st, delay, why) {
    if (st.timer) {
      clearTimer(st.timer);
    }
    let self = this;
    st.timer = setTimer(function () {
      st.timer = 0;
      if (self._docs.get(doc) !== st) {
        return;
      }
      self._classify(doc, why);
    }, delay);
  },

  // <html> and <body> attributes only, shallow: page scripts reclass whole
  // subtrees and watching those is far too expensive on a G4.  The signature
  // check keeps our own tag (and our own tag lifting) from re-triggering.
  _observe: function (doc, st) {
    if (st.observer) {
      return;
    }
    let win = null;
    try {
      win = doc.defaultView;
    } catch (e) {}
    let MO = win && win.MutationObserver;
    if (!MO || !doc.documentElement) {
      return;
    }
    let self = this;
    st.sig = this._signature(doc);
    st.observer = new MO(function () {
      if (self._docs.get(doc) !== st) {
        return;
      }
      let sig;
      try {
        sig = self._signature(doc);
      } catch (e) {
        return;
      }
      if (sig === st.sig) {
        return;
      }
      st.sig = sig;
      self._later(doc, st, 100, "theme-change");
    });
    st.observer.observe(doc.documentElement, { attributes: true });
    if (doc.body) {
      st.observer.observe(doc.body, { attributes: true });
    }
  },

  _signature: function (doc) {
    let parts = [];
    let els = [doc.documentElement, doc.body];
    for (let i = 0; i < els.length; i++) {
      let el = els[i];
      if (!el) {
        continue;
      }
      parts.push(el.getAttribute("class") || "");
      for (let j = 0; j < SCHEME_ATTRS.length; j++) {
        parts.push(el.getAttribute(SCHEME_ATTRS[j]) || "");
      }
    }
    return parts.join("\u0001");
  },

  // Tag <html> when the page is light, so the sheet's [powerfox-light] rules
  // apply; a dark page keeps no tag and is left alone.
  _classify: function (doc, why) {
    let root;
    try {
      root = doc.documentElement;
    } catch (e) {
      return;
    }
    if (!root || root.localName !== "html" || !doc.defaultView) {
      return;
    }
    // A filter on <html> renders the whole page offscreen, which takes the
    // video off the overlay plane; a page with video keeps its own colours.
    let verdict = doc.querySelector("video") ? "dark" : this._measure(doc);
    if (verdict === "dark") {
      root.removeAttribute(LIGHT_ATTR);
    } else {
      root.setAttribute(LIGHT_ATTR, "1");
    }
    let st = this._docs.get(doc);
    if (st && st.last !== verdict) {
      st.last = verdict;
      let uri = "";
      try {
        uri = doc.documentURI;
      } catch (e) {}
      Services.console.logStringMessage("powerfox-darkmode: " + verdict +
                                        " (" + why + ") " + uri);
    }
  },

  _measure: function (doc) {
    let win, root;
    try {
      win = doc.defaultView;
      root = doc.documentElement;
    } catch (e) {
      return "light";
    }
    if (!win || !root) {
      return "light";
    }

    // A page that declares its own dark scheme is left alone even when
    // nothing measurable is painted yet.  This engine never matches the media
    // query, but the attribute and class forms are how sites do it here.
    if (this._declaresDark(doc, root, win)) {
      return "dark";
    }

    // The visible colour: body paints over its own box, which is normally the
    // whole viewport, and only then does the canvas (html) show through.
    let body = doc.body;
    let luma = body ? this._elementLuma(win, body) : null;
    if (luma === null) {
      luma = this._rootLuma(win, root);
    }
    if (luma !== null) {
      return luma < DARK_LUMA ? "dark" : "light";
    }

    // Neither paints: what the user sees comes from whatever covers the
    // viewport (a wrapper element, an image, a gradient).  Ask the layout.
    let dark = 0, light = 0;
    let w = win.innerWidth, h = win.innerHeight;
    let pts = [[6, 6], [w - 7, 6], [6, h - 7], [w - 7, h - 7], [w >> 1, h >> 1]];
    for (let i = 0; i < pts.length; i++) {
      if (pts[i][0] < 0 || pts[i][1] < 0) {
        continue;
      }
      let l = this._pointLuma(win, doc, pts[i][0], pts[i][1]);
      if (l === null) {
        continue;
      }
      if (l < DARK_LUMA) {
        dark++;
      } else {
        light++;
      }
    }
    // A page that paints nothing anywhere is the browser's white canvas.
    return dark > light ? "dark" : "light";
  },

  _declaresDark: function (doc, root, win) {
    try {
      let mm = win.matchMedia && win.matchMedia("(prefers-color-scheme: dark)");
      if (mm && mm.matches) {
        return true;
      }
    } catch (e) {}
    let els = [root, doc.body];
    for (let i = 0; i < els.length; i++) {
      let el = els[i];
      if (!el) {
        continue;
      }
      // YouTube marks its own dark theme with a bare <html dark>.
      if (el.hasAttribute("dark")) {
        return true;
      }
      let cls = el.getAttribute("class");
      if (cls && SCHEME_DARK.test(cls)) {
        return true;
      }
      for (let j = 0; j < SCHEME_ATTRS.length; j++) {
        let v = el.getAttribute(SCHEME_ATTRS[j]);
        if (v && SCHEME_DARK.test(v)) {
          return true;
        }
      }
    }
    return false;
  },

  // html's own background.  While the page is tagged the sheet has painted
  // #131313 on it, so the tag is lifted for the length of one style
  // resolution and restored in the same task: no frame is painted in between,
  // and the page's own class list is untouched.
  _rootLuma: function (win, root) {
    let tagged = root.hasAttribute(LIGHT_ATTR);
    if (tagged) {
      root.removeAttribute(LIGHT_ATTR);
    }
    let luma = this._elementLuma(win, root);
    if (tagged) {
      root.setAttribute(LIGHT_ATTR, "1");
    }
    return luma;
  },

  // Perceived luminance of an element's resolved background, or null when it
  // does not paint one (transparent, or mostly transparent).
  _elementLuma: function (win, el) {
    let color;
    try {
      color = win.getComputedStyle(el).backgroundColor;
    } catch (e) {
      return null;
    }
    return this._lumaOfColor(color);
  },

  _lumaOfColor: function (color) {
    if (!color) {
      return null;
    }
    let m = /^rgba?\(([^)]+)\)$/.exec(color);
    if (!m) {
      return null;
    }
    let p = m[1].split(",");
    if (p.length < 3) {
      return null;
    }
    let alpha = p.length > 3 ? parseFloat(p[3]) : 1;
    if (!(alpha >= 0.5)) {
      return null;
    }
    return 0.299 * parseFloat(p[0]) + 0.587 * parseFloat(p[1]) +
           0.114 * parseFloat(p[2]);
  },

  // Luminance of the first ancestor of the element at a point that actually
  // paints, or null when nothing in the chain does.
  _pointLuma: function (win, doc, x, y) {
    let el;
    try {
      el = doc.elementFromPoint(x, y);
    } catch (e) {
      return null;
    }
    for (let i = 0; el && i < 12; i++) {
      let luma = this._elementLuma(win, el);
      if (luma !== null) {
        return luma;
      }
      if (el === doc.documentElement) {
        break;
      }
      el = el.parentElement;
    }
    return null;
  },
};

var NSGetFactory = XPCOMUtils.generateNSGetFactory([PowerFoxDarkModeService]);

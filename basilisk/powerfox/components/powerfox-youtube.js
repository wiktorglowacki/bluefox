/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * PowerFox: skip the optional work YouTube starts on watch and feed pages.
 *
 * The comments section and the related-video sidebar are not part of the
 * watch response: YouTube creates their containers afterwards and asks for
 * the comments continuation (and stamps the sidebar's renderers) once they
 * become visible.  Removing those containers from the document means the
 * request and the renderer work never happen instead of being hidden.
 *
 * The Shorts shelf and the inline hover player are removed for the same
 * reason: the shelf renderer stamps every reel item as it inserts it, and the
 * hover player starts a media request as soon as it appears.  With
 * noInfiniteScroll the ytd-continuation-item-renderer at the end of the home
 * feed, the search results and the related list goes too, so scrolling never
 * stamps a next page.
 *
 * YouTube's own PREF cookie flags also turn off Ambient Mode and the hover
 * preview (_setPrefCookie), written before the page's script parses the
 * cookie.  The hover flag alone is not enough: a search page served with it
 * still carried 23 inlinePlaybackEndpoints, so the removal stays.
 *
 * Removals run from one coalesced walk per frame rather than one per observer
 * batch.  YouTube builds a container a level per task, and one callback then
 * carries a record per level; walking each record's subtree at callback time
 * revisited the already-filled part of the subtree once per level.  The
 * callback now only queues, and the frame walks each queued root once and
 * skips anything it has already reached.  A container can therefore stay
 * connected until the next frame, which is still ahead of the
 * IntersectionObserver delivery that starts the comments request.
 *
 * bluefox.youtube.maxQuality is not a saving but a decoder budget: 854x480
 * decodes at ~29 fps on the e5500 where 1280x720 gives 13
 * (reviews-20261031/VP9-E5500-IDEA.md).  The cap is written to the player's
 * own yt-player-quality record before the player reads it, so the first
 * segment already comes at the cap; setPlaybackQualityRange() on each
 * navigation is the fallback.  The default "auto" caps at "large" (480p) when
 * the page's navigator.hardwareConcurrency is 1 - every MorphOS machine
 * measured so far - and leaves the player alone otherwise; "best" always
 * leaves it alone.
 *
 * bluefox.youtube.litePlayer replaces the watch page with YouTube's embed
 * player, full window, in the same tab.  On the X5000 the watch page spends
 * 67-70 % of the core in main-thread JS while loading and trips the
 * slow-script dialog in kevlar_base_sync_mod_chunk; the embed page loads the
 * embed player and the ytembeds modules, none of ytmainappweb (kevlar).  A
 * top-level load is redirected in _onRequest; a click inside the site, which
 * kevlar would turn into an in-page navigation, becomes a full load first.
 * ?lite=0, or the player's own YouTube link, still opens the full page.
 *
 * The skip prefs and litePlayer default to "auto" the same way: on a
 * single-core machine _startup raises their default to true, so an explicit
 * true/false in the prefs window or user.js still wins.
 *
 * The height cap alone let one click in the gear menu pick 720p60, which one
 * e5500 core decodes at ~27 frames/s: every frame came out late and the
 * picture stood still (VIDEO-720p-investigation.md).  Two more guards:
 * bluefox.youtube.max-fps (default 30 on one core, 0 = no limit elsewhere)
 * makes MediaSource.isTypeSupported and canPlayType refuse any type whose
 * framerate= is above it, the way upstream h264ify's "block 60fps" option
 * does, so the player never lists those renditions; and
 * bluefox.youtube.auto-step-down
 * steps the quality down one level when more than half of the frames were
 * dropped over 5 s of settled playback, and still are (see _watchdog).
 *
 * The prefs are read here (chrome side) and re-applied to documents that are
 * already open when they change, so no restart is needed.
 */

// Component scripts get no Cc/Ci/Cu aliases; everything else in the tree
// spells them out the same way.
var Cc = Components.classes, Ci = Components.interfaces, Cu = Components.utils;

const { Services } = Cu.import("resource://gre/modules/Services.jsm", {});
const { XPCOMUtils } = Cu.import("resource://gre/modules/XPCOMUtils.jsm", {});
Cu.importGlobalProperties(["URL"]);

const PREF_COMMENTS = "bluefox.youtube.skipComments";
const PREF_RELATED = "bluefox.youtube.skipRelated";
const PREF_SHORTS = "bluefox.youtube.skipShorts";
const PREF_HOVER = "bluefox.youtube.skipHoverPreview";
const PREF_LIVE_CHAT = "bluefox.youtube.skipLiveChat";
const PREF_BLOCK_PINGS = "bluefox.youtube.blockPings";
const PREF_SCROLL = "bluefox.youtube.noInfiniteScroll";
const PREF_QUALITY = "bluefox.youtube.maxQuality";
const PREF_STATS = "bluefox.youtube.debugStats";
const PREF_CONSENT = "bluefox.youtube.skipConsent";
const PREF_LITE = "bluefox.youtube.litePlayer";
const PREF_MAX_FPS = "bluefox.youtube.max-fps";
const PREF_STEP_DOWN = "bluefox.youtube.auto-step-down";
const PREFS = [PREF_COMMENTS, PREF_RELATED, PREF_SHORTS, PREF_HOVER,
  PREF_LIVE_CHAT, PREF_BLOCK_PINGS, PREF_SCROLL, PREF_QUALITY, PREF_STATS,
  PREF_CONSENT, PREF_LITE, PREF_MAX_FPS, PREF_STEP_DOWN];
// Default true on a single-core machine (see _startup).
const PREFS_AUTO = [PREF_COMMENTS, PREF_RELATED, PREF_SHORTS, PREF_HOVER,
  PREF_SCROLL, PREF_LITE];
// max-fps on a single-core machine; 0 (no limit) otherwise.
const MAX_FPS_SINGLE_CORE = 30;

// YouTube's own privacy-enhanced embed host.  The embed player keeps its
// quality menu and captions button by default.
const EMBED = "https://www.youtube-nocookie.com/embed/";
const EMBED_PARAMS = "autoplay=1&rel=0&playsinline=1&enablejsapi=0&cc_load_policy=0";
const LITE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const MUSIC_HOST = "music.youtube.com";
// Reserved TLD (RFC 2606): names the browser, borrows no one's domain.
const EMBEDDER = "https://powerfox.invalid/";

// Blending a translucent gradient over the colour key hides the hardware video.
// Wayfarer's remove_youtube_gradients script targets these backgrounds, not controls.
const OVERLAY_CSS = "data:text/css;charset=utf-8," + encodeURIComponent(
  '@-moz-document domain("youtube.com"), domain("youtube-nocookie.com") {' +
  ".ytp-gradient-top, .ytp-gradient-bottom, .player-controls-background," +
  ".ytlr-watch-default__shadow { visibility: hidden !important; }" +
  "player-controls-background-container { display: none !important; }" +
  "}");
const STYLESHEET_SERVICE = "@mozilla.org/content/style-sheet-service;1";

// Hard-hide Ambient Mode blur layers (and live chat when skipLiveChat is on)
// regardless of overlay mode or DOM recreation.
const LITE_CSS_BASE = "data:text/css;charset=utf-8," + encodeURIComponent(
  '@-moz-document domain("youtube.com") {' +
  "#cinematics, #cinematic-container { display: none !important; }" +
  "}");
const LITE_CSS_CHAT = "data:text/css;charset=utf-8," + encodeURIComponent(
  '@-moz-document domain("youtube.com") {' +
  "#cinematics, #cinematic-container { display: none !important; }" +
  "ytd-live-chat-frame, #chat { display: none !important; }" +
  "}");

// Disable CPU-heavy Polymer ripples, spinners, transitions and full-bleed
// blurs on YouTube Music without hiding controls, album art or progress bar.
const YTM_CSS = "data:text/css;charset=utf-8," + encodeURIComponent(
  '@-moz-document domain("music.youtube.com") {' +
  "tp-yt-paper-ripple, paper-ripple { display: none !important; }" +
  "tp-yt-paper-spinner, tp-yt-paper-spinner-lite," +
  ".ytp-spinner-container, .ytp-spinner-rotator," +
  ".ytp-spinner-left .ytp-spinner-circle," +
  ".ytp-spinner-right .ytp-spinner-circle" +
  " { animation: none !important; }" +
  "ytmusic-app *, ytmusic-player-bar *, ytmusic-player-page *" +
  " { transition: none !important; }" +
  ".background-gradient, ytmusic-fullbleed-thumbnail-renderer, #background-image" +
  " { backdrop-filter: none !important; filter: none !important; }" +
  "}");

// The embed player animates its control bar, menus and spinner on the main
// thread (CSS transitions plus the keyframe spinner), which saturates the
// single core once the overlay is visible: the app title becomes "Application
// is meditating" and the video stalls.  Only the motion that costs the core is
// removed, and only on the nodes that run it - read off www-player.css of the
// player the embed host serves (build a5c2aafe):
//   animation: the spinner is four nested infinite keyframes, and the only
//     infinite ones that run while a video plays: ytp-spinner-linspin on
//     .ytp-spinner-container, ytp-spinner-easespin on .ytp-spinner-rotator, and
//     the left/right spin pair on the two .ytp-spinner-circle arcs.  The player
//     inserts and hides the spinner itself, so a frozen ring shows while
//     buffering and goes away exactly as before.  Left alone: the equalizer
//     bars, the cued-screen jump-spin and the ytp-color-party set, whose loops
//     only run on the audio, ended and easter-egg screens.
//   transition: the chrome, the settings popup and the popup's panel swap fade
//     with opacity/geometry transitions.  Their state comes from classes
//     (.ytp-autohide, [aria-hidden=true], and the swap writes the panel size
//     inline before animating), so dropping the interpolation snaps to the same
//     end state and cannot leave a node hidden.  The swap classes are removed
//     by a 250 ms timer in the player, not by transitionend, so a menu cannot
//     stick half open either.  The settings menu is the popup element itself
//     (the player creates it as class "ytp-popup ytp-settings-menu"), so
//     .ytp-popup covers it and is not repeated.
//
// A `*` rule here was too wide, and is what blanked the icons beside the
// settings gear: YouTube also reveals overlay content with animations whose
// visible state is the end of the keyframes (ytp-title-expanded-fade-in,
// ytp-unmute-alpha-anim, the bezel fades), and `animation: none` leaves those
// at keyframe 0 - hidden.  Nothing below matches a button: the icons are inline
// <svg> in .ytp-button nodes with no animation of their own, and a transition
// on a container does not reach its children.
//
// The panel swap is the one motion that can move a control out of its box.
// Opening a submenu puts ytp-panel-animate-forward on the incoming panel and,
// 20 ms later, ytp-popup-animating plus animate-back on the outgoing one; both
// classes resolve to translateX(+-100%), a pixel offset against the panel width
// of that instant, and only the 250 ms timer clears them.  A frame taken while
// that value is in effect paints the rows outside the popup - measured on the
// X5000 quality menu: rows and check marks at x 279, the popup box and its
// scrollbar at 452..678, rows still 48 px and labels still +65 px inside them,
// so the layout is intact and only the panel's contents carry the offset.
// Pinning the transform keeps every panel in its popup's own coordinates, with
// no translated panel layer to composite, and the swap still lands on the final
// state because that state is transform:none.  Nothing else is affected: the
// classes exist only for those 20 ms and no button ever carries them.
//
// The played progress bar needs no rule: the player writes transform:scaleX()
// inline on every progress update, so it has no transition to remove.
// .ytp-progress-list is listed for the only transition it has, the hover grow.
// The sheet stays scoped to the embed host, which only the lite player loads as
// a top-level document.
//
// With the animations gone the bar is still pinned.  ytp-autohide is only set
// by the player's autohide state machine (kY/jY/SE in player_ias base.js), and
// the embed carries web_player_default_autohide off: the only route left is the
// video-change bit 512 and its 3 s timer, which the measured player never
// clears (the bar stays up even with the pointer on the desktop).  A visible bar
// paints over the video every frame, which defeats phase 2a of the cgxvideo
// plane: the key rect is uploaded and recomposited per frame ("~10 ms per
// frame at 1280x720", nsWindow.cpp) and the clock alone repaints the bar once
// a second.  A :hover test was the wrong predicate for that: it keeps the bar
// up exactly where it hurts most, with the pointer parked over the video, which
// is where nobody moves it and it paints over the plane for good.  The hide is
// driven by the document's own idle state instead - IDLE_SCRIPT marks it 3 s
// after the last pointer move or key, and .playing-mode still has to be present
// - so moving the pointer shows the unchanged, final-state icons, pausing keeps
// them up, and a pointer resting on the chrome itself or an open menu counts as
// activity, so the progress readout and the quality choice stay reachable.
//
// The progress fill and scrubber are written with transform:scaleX()/
// translateX() on every progress update, so they get their own layer and no
// longer repaint the bar.
//
// That layer, and the one under the play button, are also why hiding the chrome
// containers alone left parts of the bar on screen (the played sliver in the
// bottom-left, the pause glyph) once idle - a promoted layer keeps painting when
// only an ancestor is hidden.  So the hide reaches the chrome's descendants too,
// as two descendant universals under the same idle+playing scope: every control
// in .ytp-chrome-bottom/.ytp-chrome-top - play/pause, prev/next, volume, CC,
// settings, fullscreen, title, time, progress - is covered by its ancestor, and
// nothing outside those two nodes can match.  This is not the R34 blanket `*`:
// it carries visibility only (no animation, no transition), it exists only while
// .pf-idle is set, and the first move drops it in the same frame.
const EMBED_CSS = "data:text/css;charset=utf-8," + encodeURIComponent(
  '@-moz-document domain("youtube-nocookie.com") {' +
  ".ytp-spinner-container, .ytp-spinner-rotator," +
  ".ytp-spinner-left .ytp-spinner-circle," +
  ".ytp-spinner-right .ytp-spinner-circle" +
  " { animation: none !important; }" +
  ".ytp-chrome-top, .ytp-chrome-bottom, .ytp-autohide-fade-transition," +
  ".ytp-popup, .ytp-popup-animating," +
  ".ytp-popup-animating .ytp-panel, .ytp-progress-list" +
  " { transition: none !important; }" +
  ".ytp-panel-animate-back, .ytp-panel-animate-forward" +
  " { transform: none !important; }" +
  ".pf-idle .html5-video-player.playing-mode .ytp-chrome-bottom," +
  ".pf-idle .html5-video-player.playing-mode .ytp-chrome-top," +
  ".pf-idle .html5-video-player.playing-mode .ytp-gradient-bottom," +
  ".pf-idle .html5-video-player.playing-mode .ytp-gradient-top," +
  ".pf-idle .html5-video-player.playing-mode .ytp-chrome-bottom *," +
  ".pf-idle .html5-video-player.playing-mode .ytp-chrome-top *" +
  " { visibility: hidden !important; }" +
  ".ytp-play-progress, .ytp-scrubber-container { will-change: transform; }" +
  "}");

// The idle script for the embed document.  The player's autohide is off in its
// own flags, so nothing else lowers the chrome; this is the only state that
// does.  It is compiled by win.eval() with chrome privileges (see _installIdle)
// and runs in the page's compartment, so a mousemove costs one number store and
// no Xray crossing, and both the timer and the listeners belong to the page
// window and go away with the document.  A timer chain rather than a
// clear-and-rearm: at most one timeout exists, and a move only writes `last`.
const IDLE_MS = 3000;
const IDLE_SCRIPT = `(function () {
  var last = Date.now(), timer = 0;
  var move = window.PointerEvent ? "pointermove" : "mousemove";
  function tick() {
    timer = 0;
    var wait = ${IDLE_MS} - (Date.now() - last);
    if (wait > 0) { timer = setTimeout(tick, wait); return; }
    // A pointer resting on the chrome or on an open menu is aiming at a
    // control, not idle: the progress hover readout and the quality menu must
    // not vanish under it.  Checked here, once per expiry, not per move.
    if (document.querySelector(".ytp-chrome-bottom:hover, " +
        ".ytp-chrome-top:hover, .ytp-popup:not([aria-hidden=true])")) {
      last = Date.now(); timer = setTimeout(tick, ${IDLE_MS}); return;
    }
    document.documentElement.classList.add("pf-idle");
  }
  function input() {
    last = Date.now();
    var root = document.documentElement;
    if (root && root.classList.contains("pf-idle")) {
      root.classList.remove("pf-idle");
    }
    if (!timer) { timer = setTimeout(tick, ${IDLE_MS}); }
  }
  window.addEventListener(move, input, true);
  window.addEventListener("keydown", input, true);
  input();
  return function () {
    clearTimeout(timer); timer = 0;
    window.removeEventListener(move, input, true);
    window.removeEventListener("keydown", input, true);
    var root = document.documentElement;
    if (root) { root.classList.remove("pf-idle"); }
  };
})()`;

// The frame-rate cap for the page (see _capFps).  Built from an integer only,
// never from document text: it is compiled with chrome privileges.  The
// bundled h264ify (Legacy 1.2.0) has no 60 fps option; it wraps the same two
// functions to refuse VP8/VP9/AV1, keeping the function it found and calling
// it for everything else.  So does this, which makes the order irrelevant:
// whichever runs second wraps the first, and a type passes only if both
// accept it.  canPlayType is wrapped on HTMLVideoElement.prototype because
// that is where h264ify puts its own (videoElem.__proto__), which would shadow
// one on HTMLMediaElement.prototype.  YouTube puts framerate= in the
// isTypeSupported strings it asks about each rendition, as an integer or a
// decimal; a rational a/b (30000/1001) is read as the fraction.  A type
// without it, or with a value that is not a number, passes untouched.
function fpsScript(max) {
  return `(function () {
  var max = ${max | 0};
  function over(type) {
    var m = /framerate=([0-9.]+)(?:[/]([0-9.]+))?/.exec(String(type));
    return !!m && (m[2] ? m[1] / m[2] : +m[1]) > max;
  }
  var ms = window.MediaSource;
  if (ms && typeof ms.isTypeSupported === "function") {
    var isTypeSupported = ms.isTypeSupported;
    ms.isTypeSupported = function (type) {
      return over(type) ? false : isTypeSupported.call(ms, type);
    };
  }
  var video = window.HTMLVideoElement && window.HTMLVideoElement.prototype;
  if (video && typeof video.canPlayType === "function") {
    var canPlayType = video.canPlayType;
    video.canPlayType = function (type) {
      return over(type) ? "" : canPlayType.call(this, type);
    };
  }
})()`;
}

// Page-world Innertube JSON pruning and synthetic-204 telemetry interception.
// Only strict booleans are interpolated: evaluated via _pageEval in the page's
// principal (Cu.Sandbox fallback when CSP omits 'unsafe-eval') before inline
// scripts define ytInitialData or send pings.
function pageHooksScript(want, isMusic) {
  let cfg = {
    comments: !!want.comments,
    related: !!want.related,
    shorts: !!want.shorts,
    hover: !!want.hover,
    liveChat: !!want.liveChat,
    blockPings: !!want.blockPings,
    isMusic: !!isMusic,
  };
  return `(function () {
  "use strict";
  var cfg = ${JSON.stringify(cfg)};
  var pruned = typeof WeakSet === "function" ? new WeakSet() : null;

  function safeDel(obj, key) {
    try {
      if (obj[key] !== undefined) {
        delete obj[key];
      }
    } catch (e) {}
  }

  function isInnertube(r) {
    return !!(r && typeof r === "object" &&
      (r.responseContext || r.playerResponse || (cfg.isMusic && r.streamingData)));
  }

  function filterVideoFormats(list, maxHeight) {
    var kept = [];
    var hasLowVideo = false;
    var minVideo = null;
    var minH = Infinity;
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      var mime = (f && typeof f.mimeType === "string") ? f.mimeType : "";
      if (mime.indexOf("video/") !== 0) {
        kept.push(f);
        continue;
      }
      var h = (typeof f.height === "number" && f.height > 0) ? f.height : Infinity;
      if (h <= maxHeight) {
        hasLowVideo = true;
        kept.push(f);
      }
      if (minVideo === null || h < minH) {
        minH = h;
        minVideo = f;
      }
    }
    if (!hasLowVideo && minVideo) {
      kept.push(minVideo);
    }
    return kept;
  }

  function pruneStreamingData(sd) {
    if (!sd || typeof sd !== "object") {
      return;
    }
    var hasAdaptive = Array.isArray(sd.adaptiveFormats) && sd.adaptiveFormats.length > 0;
    if (hasAdaptive) {
      try {
        sd.adaptiveFormats = filterVideoFormats(sd.adaptiveFormats, 240);
      } catch (e) {}
      if (Array.isArray(sd.formats) && sd.formats.length > 0) {
        try {
          sd.formats = filterVideoFormats(sd.formats, 360);
        } catch (e) {}
      }
    }
  }

  // Shallow YouTube Music pruner: avoids deep-walking 460+ KB YTM JSON for
  // desktop ytd-* keys while trimming ads, home carousels and high-res video.
  function pruneMusic(res) {
    if (!res || typeof res !== "object") {
      return res;
    }
    if (pruned) {
      if (pruned.has(res)) {
        return res;
      }
      pruned.add(res);
    }
    safeDel(res, "adPlacements");
    safeDel(res, "playerAds");
    safeDel(res, "adSlots");
    safeDel(res, "pageVisualEffects");

    try {
      var scbrr = res.contents && res.contents.singleColumnBrowseResultsRenderer;
      var tabs = scbrr && scbrr.tabs;
      var slr = Array.isArray(tabs) && tabs[0] && tabs[0].tabRenderer &&
        tabs[0].tabRenderer.content && tabs[0].tabRenderer.content.sectionListRenderer;
      if (slr && Array.isArray(slr.contents) && slr.contents.length > 0) {
        var hasCarousel = false;
        var hasTracklist = false;
        for (var i = 0; i < slr.contents.length; i++) {
          var s = slr.contents[i];
          if (!s || typeof s !== "object") {
            continue;
          }
          if (s.musicCarouselShelfRenderer || s.musicImmersiveCarouselShelfRenderer) {
            hasCarousel = true;
          }
          if (s.musicShelfRenderer || s.musicPlaylistShelfRenderer) {
            hasTracklist = true;
          }
        }
        // Only trim home carousel feeds; leave albums, playlists, artists and
        // search/watchNext queues untouched.
        if (hasCarousel && !hasTracklist) {
          safeDel(res, "background");
          if (slr.contents.length > 3) {
            try { slr.contents.length = 3; } catch (e) {}
          }
          for (var j = 0; j < slr.contents.length; j++) {
            var shelf = slr.contents[j];
            var cs = shelf && (shelf.musicCarouselShelfRenderer ||
              shelf.musicImmersiveCarouselShelfRenderer);
            if (cs && Array.isArray(cs.contents) && cs.contents.length > 8) {
              try { cs.contents.length = 8; } catch (e) {}
            }
          }
        }
      }
    } catch (e) {}

    try {
      if (res.streamingData) {
        pruneStreamingData(res.streamingData);
      }
      if (res.playerResponse && typeof res.playerResponse === "object") {
        safeDel(res.playerResponse, "adPlacements");
        safeDel(res.playerResponse, "playerAds");
        safeDel(res.playerResponse, "adSlots");
        safeDel(res.playerResponse, "pageVisualEffects");
        if (res.playerResponse.streamingData) {
          pruneStreamingData(res.playerResponse.streamingData);
        }
      }
    } catch (e) {}

    return res;
  }

  function isCommentsPanel(ep) {
    return ep.panelIdentifier === "engagement-panel-comments-section" ||
      ep.targetId === "engagement-panel-comments-section";
  }

  function isCommentTeaser(obj) {
    if (obj.teaserType === "WATCH_UI_TEASER_TYPE_COMMENT") {
      return true;
    }
    if (obj.commentsEntryPointHeaderRenderer !== undefined ||
        obj.commentsEntryPointTeaserRenderer !== undefined) {
      return true;
    }
    var ks = Object.keys(obj);
    if (ks.length === 1) {
      var v = obj[ks[0]];
      if (v && typeof v === "object" &&
          v.teaserType === "WATCH_UI_TEASER_TYPE_COMMENT") {
        return true;
      }
    }
    return false;
  }

  function isShortsShelf(rsr) {
    if (!rsr || typeof rsr !== "object") {
      return false;
    }
    if (rsr.isShorts) {
      return true;
    }
    if (rsr.icon && typeof rsr.icon.iconType === "string" &&
        /shorts/i.test(rsr.icon.iconType)) {
      return true;
    }
    var list = rsr.contents;
    if (Array.isArray(list) && list.length > 0) {
      var c = list[0];
      if (c && typeof c === "object") {
        if (c.reelItemRenderer !== undefined ||
            c.shortsLockupViewModel !== undefined) {
          return true;
        }
        var ri = c.richItemRenderer && c.richItemRenderer.content;
        if (ri && (ri.reelItemRenderer !== undefined ||
            ri.shortsLockupViewModel !== undefined)) {
          return true;
        }
      }
    }
    return false;
  }

  function shouldDropItem(item) {
    if (!item || typeof item !== "object") {
      return false;
    }
    var isr = item.itemSectionRenderer;
    if (cfg.comments) {
      if (isr && isr.sectionIdentifier === "comment-item-section") {
        return true;
      }
      if (item.engagementPanelSectionListRenderer &&
          isCommentsPanel(item.engagementPanelSectionListRenderer)) {
        return true;
      }
      if (isCommentTeaser(item)) {
        return true;
      }
    }
    if (cfg.related) {
      if (isr && isr.sectionIdentifier === "related-items") {
        return true;
      }
    }
    if (cfg.shorts) {
      if (item.reelShelfRenderer !== undefined ||
          item.shortsLockupViewModel !== undefined) {
        return true;
      }
      var ri = item.richItemRenderer && item.richItemRenderer.content;
      if (ri && (ri.shortsLockupViewModel !== undefined ||
          ri.reelItemRenderer !== undefined)) {
        return true;
      }
      if (item.richShelfRenderer && isShortsShelf(item.richShelfRenderer)) {
        return true;
      }
      var rsr = item.richSectionRenderer && item.richSectionRenderer.content &&
        item.richSectionRenderer.content.richShelfRenderer;
      if (rsr && isShortsShelf(rsr)) {
        return true;
      }
      var gs = item.gridShelfViewModel;
      if (gs && Array.isArray(gs.contents) && gs.contents.length > 0 &&
          gs.contents[0] && gs.contents[0].shortsLockupViewModel !== undefined) {
        return true;
      }
    }
    return false;
  }

  // Single-pass iterative walk; WeakSet prevents re-walking shared objects or
  // double-assigned ytInitialData (m.youtube.com).
  function prune(root) {
    if (cfg.isMusic) {
      return pruneMusic(root);
    }
    if (!root || typeof root !== "object") {
      return root;
    }
    if (pruned && pruned.has(root)) {
      return root;
    }
    var stack = [root];
    while (stack.length) {
      var node = stack.pop();
      if (!node || typeof node !== "object") {
        continue;
      }
      if (pruned) {
        if (pruned.has(node)) {
          continue;
        }
        pruned.add(node);
      }
      if (Array.isArray(node)) {
        var w = 0;
        var mutated = false;
        for (var i = 0; i < node.length; i++) {
          var item;
          try {
            item = node[i];
          } catch (e) {
            continue;
          }
          var drop = false;
          try {
            drop = shouldDropItem(item);
          } catch (e) {}
          if (drop) {
            mutated = true;
            continue;
          }
          if (w !== i) {
            try {
              node[w] = item;
            } catch (e) {
              mutated = false;
              break;
            }
          }
          w++;
          if (item && typeof item === "object") {
            stack.push(item);
          }
        }
        if (mutated && w !== node.length) {
          try {
            node.length = w;
          } catch (e) {}
        }
        continue;
      }
      safeDel(node, "pageVisualEffects");
      if (cfg.hover) {
        safeDel(node, "richThumbnail");
        safeDel(node, "movingThumbnailRenderer");
        safeDel(node, "inlinePlaybackEndpoint");
      }
      if (cfg.liveChat) {
        safeDel(node, "conversationBar");
      }
      if (cfg.related) {
        try {
          if (node.twoColumnWatchNextResults &&
              typeof node.twoColumnWatchNextResults === "object") {
            safeDel(node.twoColumnWatchNextResults, "secondaryResults");
          }
          if (node.itemSectionRenderer &&
              node.itemSectionRenderer.sectionIdentifier === "related-items") {
            safeDel(node, "itemSectionRenderer");
          }
        } catch (e) {}
      }
      if (cfg.comments) {
        try {
          if (node.itemSectionRenderer &&
              node.itemSectionRenderer.sectionIdentifier === "comment-item-section") {
            safeDel(node, "itemSectionRenderer");
          }
          if (node.engagementPanelSectionListRenderer &&
              isCommentsPanel(node.engagementPanelSectionListRenderer)) {
            safeDel(node, "engagementPanelSectionListRenderer");
          }
        } catch (e) {}
      }
      if (cfg.shorts) {
        safeDel(node, "reelShelfRenderer");
        safeDel(node, "shortsLockupViewModel");
        try {
          if (node.richShelfRenderer && isShortsShelf(node.richShelfRenderer)) {
            safeDel(node, "richShelfRenderer");
          }
        } catch (e) {}
      }
      var keys;
      try {
        keys = Object.keys(node);
      } catch (e) {
        continue;
      }
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        var val;
        try {
          val = node[key];
        } catch (e) {
          continue;
        }
        if (val && typeof val === "object") {
          var isTeaser = false;
          try {
            isTeaser = cfg.comments && val.teaserType === "WATCH_UI_TEASER_TYPE_COMMENT";
          } catch (e) {}
          if (isTeaser) {
            safeDel(node, key);
            continue;
          }
          stack.push(val);
        }
      }
    }
    return root;
  }

  function hookGlobal(name) {
    try {
      var cur = window[name];
      if (cur && typeof cur === "object") {
        try { prune(cur); } catch (e) {}
      }
      Object.defineProperty(window, name, {
        configurable: true,
        enumerable: true,
        get: function () { return cur; },
        set: function (v) {
          cur = v;
          if (v && typeof v === "object") {
            try { prune(v); } catch (e) {}
          }
        }
      });
    } catch (e) {}
  }
  hookGlobal("ytInitialData");
  hookGlobal("ytInitialPlayerResponse");

  if (window.JSON && typeof window.JSON.parse === "function") {
    var origParse = window.JSON.parse;
    window.JSON.parse = function (text, reviver) {
      var res = arguments.length > 1
        ? origParse.call(window.JSON, text, reviver)
        : origParse.call(window.JSON, text);
      try {
        if (isInnertube(res)) {
          prune(res);
        }
      } catch (e) {}
      return res;
    };
  }

  if (window.Response && window.Response.prototype &&
      typeof window.Response.prototype.json === "function") {
    var origRespJson = window.Response.prototype.json;
    window.Response.prototype.json = function () {
      return origRespJson.apply(this, arguments).then(function (res) {
        try {
          if (isInnertube(res)) {
            prune(res);
          }
        } catch (e) {}
        return res;
      });
    };
  }

  if (cfg.blockPings) {
    // Watch history (api/stats/watchtime) is intentionally left unmatched.
    var PING_RE = /\\/(api\\/stats\\/(ads|qoe|atr)|ptracking|pagead\\/|youtubei\\/v1\\/log_event|generate_204|csi_204)|(?:^|\\/\\/)[^\\/?#]*doubleclick\\.net(?:[:\\/?#]|$)/;
    function safeString(u) {
      try {
        return typeof u === "string" ? u : (u && typeof u.url === "string" ? u.url : String(u));
      } catch (e) {
        return "";
      }
    }
    function isPingUrl(u) {
      if (!u) {
        return false;
      }
      var s = safeString(u);
      return !!s && PING_RE.test(s);
    }

    if (typeof window.fetch === "function" && typeof window.Response === "function") {
      var origFetch = window.fetch;
      window.fetch = function (input) {
        if (isPingUrl(input)) {
          // Gecko 57 Response.webidl coerces null to "null", throwing on 204.
          var P = window.Promise || Promise;
          return P.resolve(new window.Response(undefined, { status: 204 }));
        }
        return origFetch.apply(this, arguments);
      };
    }

    if (window.navigator && typeof window.navigator.sendBeacon === "function") {
      var nav = window.navigator;
      var origBeacon = nav.sendBeacon;
      var wrappedBeacon = function (url) {
        if (isPingUrl(url)) {
          return true;
        }
        return origBeacon.apply(this, arguments);
      };
      try {
        Object.defineProperty(nav, "sendBeacon", {
          configurable: true,
          writable: true,
          value: wrappedBeacon
        });
      } catch (e) {
        try {
          window.Navigator.prototype.sendBeacon = wrappedBeacon;
        } catch (e2) {}
      }
    }

    if (window.XMLHttpRequest && window.XMLHttpRequest.prototype) {
      var xp = window.XMLHttpRequest.prototype;
      var origOpen = xp.open;
      var origSend = xp.send;
      var origSetHeader = xp.setRequestHeader;
      var origAbort = xp.abort;
      var blockedXhr = typeof WeakMap === "function" ? new WeakMap() : null;
      var shadowProps = ["readyState", "status", "statusText", "responseText",
        "response", "responseURL"];

      xp.open = function (method, url, async) {
        var prev = blockedXhr ? blockedXhr.get(this) : this._pfPing;
        if (prev) {
          prev.aborted = true;
          for (var p = 0; p < shadowProps.length; p++) {
            try { delete this[shadowProps[p]]; } catch (e) {}
          }
        }
        var hit = isPingUrl(url);
        var next = hit ? { async: async !== false, aborted: false, url: safeString(url) } : null;
        if (blockedXhr) {
          if (next) {
            blockedXhr.set(this, next);
          } else {
            blockedXhr.delete(this);
          }
        } else {
          this._pfPing = next;
        }
        if (hit) {
          try {
            Object.defineProperty(this, "readyState", { configurable: true, get: function () { return 1; } });
          } catch (e) {}
          return;
        }
        return origOpen.apply(this, arguments);
      };

      if (typeof origSetHeader === "function") {
        xp.setRequestHeader = function () {
          if (blockedXhr ? blockedXhr.get(this) : this._pfPing) {
            return;
          }
          return origSetHeader.apply(this, arguments);
        };
      }

      if (typeof origAbort === "function") {
        xp.abort = function () {
          var info = blockedXhr ? blockedXhr.get(this) : this._pfPing;
          if (info) {
            info.aborted = true;
            return;
          }
          return origAbort.apply(this, arguments);
        };
      }

      xp.send = function () {
        var info = blockedXhr ? blockedXhr.get(this) : this._pfPing;
        if (!info) {
          return origSend.apply(this, arguments);
        }
        var xhr = this;
        function isCurrent() {
          return !info.aborted && (blockedXhr ? blockedXhr.get(xhr) : xhr._pfPing) === info;
        }
        function finish() {
          if (!isCurrent()) {
            return;
          }
          try {
            Object.defineProperty(xhr, "readyState", { configurable: true, get: function () { return 4; } });
            Object.defineProperty(xhr, "status", { configurable: true, get: function () { return 204; } });
            Object.defineProperty(xhr, "statusText", { configurable: true, get: function () { return "No Content"; } });
            Object.defineProperty(xhr, "responseText", { configurable: true, get: function () { return ""; } });
            Object.defineProperty(xhr, "response", { configurable: true, get: function () { return ""; } });
            Object.defineProperty(xhr, "responseURL", { configurable: true, get: function () { return info.url; } });
          } catch (e) {}
          var types = ["readystatechange", "load", "loadend"];
          for (var i = 0; i < types.length; i++) {
            if (!isCurrent()) {
              break;
            }
            var ev;
            try {
              ev = new window.Event(types[i]);
            } catch (e) {
              ev = { type: types[i], target: xhr, currentTarget: xhr };
            }
            try {
              if (typeof xhr.dispatchEvent === "function") {
                xhr.dispatchEvent(ev);
              } else {
                var h = xhr["on" + types[i]];
                if (typeof h === "function") {
                  h.call(xhr, ev);
                }
              }
            } catch (e) {}
          }
        }
        if (info.async) {
          window.setTimeout(finish, 0);
        } else {
          finish();
        }
      };
    }
  }
})()`;
}

// auto-step-down: the window that is judged, the least time between two
// steps, and the lowest level a step may go to.  Heights are YouTube's own
// level names; a level not in the map (auto, unknown) is never a target.
// STEP_GRACE_START_MS: no sample counts for this long after playback starts
// or restarts (first play, after a pause, a seek or the end): on the X5000
// the embed page stalls the main thread for seconds while it loads, and late
// frames counted then are page start-up, not the decoder (rc17: 480p30 stepped
// to 360p ~6 s into every start; rc21, 10 s grace: still within 1-1.5 min with
// the Browser Console open during the load).  STEP_GRACE_MS: the shorter
// grace after buffering, a new source, a size change and a step of ours,
// which never shortens a start grace still running.  Within the window
// the overload has to last: the end of it (STEP_RECENT_MS) must be over the
// limit too, and at most one of its per-second intervals may be under it, so
// a burst of up to 3 s (a stall, a tab loading) does not step.
const STEP_GRACE_START_MS = 30000;
const STEP_GRACE_MS = 10000;
const STEP_WINDOW_MS = 5000;
const STEP_RECENT_MS = 2000;
const STEP_GAP_MS = 10000;
const STEP_FLOOR = 360;
const LEVEL_HEIGHTS = new Map([["highres", 4320], ["hd2160", 2160],
  ["hd1440", 1440], ["hd1080", 1080], ["hd720", 720], ["large", 480],
  ["medium", 360], ["small", 240], ["tiny", 144]]);

// The pref value is the string the player's setPlaybackQualityRange() takes:
// large is 480p, medium 360p, small 240p in YouTube's own naming.  The number
// is the height the yt-player-quality record holds.  "auto" picks per document
// (see _qualityFor); anything else - "best", a typo - means no cap.
const QUALITIES = new Map([["hd720", 720], ["large", 480], ["medium", 360],
  ["small", 240], ["tiny", 144]]);
const QUALITY_AUTO = "auto";
const QUALITY_SINGLE_CORE = "large";
const QUALITY_MUSIC = "tiny";
// The player only trusts a yt-player-quality record created within the last
// 30 days (FH() in the player); it writes its own with this lifetime.
const QUALITY_LIFETIME_MS = 31104000 * 1000;
// The player writes its caption record with this lifetime (~99 years).
const CAPTION_RECORD = "yt-player-caption-persistence";
const CAPTION_LIFETIME_MS = 3122064000 * 1000;

// PREF cookie field f7 holds YouTube's flags 186..216, flag n at bit n - 186
// (Ys() in the player).  186 is flagDisableInlinePreview; 190/192 are watch
// Ambient Mode on / set by the user, 201/202 the same for Shorts.
const F7_HOVER_OFF = 0x1;
const F7_AMBIENT_SET = 0x10040;
const F7_AMBIENT_ON = 0x8010;
const PREF_COOKIE_MAX_AGE = 63072000;

// SOCS as YouTube's own "Reject all" button writes it (socsCookie in the
// wall's data, echoed by consent.youtube.com/save; captured 2026-11-07):
// protobuf {1: 1 (reject; accept is 2), 2: {1: 3, 2: build, 3: "en", 4: 1},
// 3: {1: day, Unix seconds}}.  The day is today's, so the record never looks
// older than the 13 months after which consent is asked again; a 2022-dated
// copy still got the wall.  Nothing else is needed: a fresh profile with
// only this cookie gets no wall.
const SOCS_REJECT_PREFIX = [0x08, 0x01, 0x12, 0x14, 0x08, 0x03, 0x12, 0x0a,
  0x31, 0x30, 0x31, 0x35, 0x32, 0x33, 0x37, 0x38, 0x31, 0x37, // "1015237817"
  0x1a, 0x02, 0x65, 0x6e, 0x20, 0x01, 0x1a, 0x06, 0x08];
// Lifetime as YouTube writes it itself (mainapp ekz()).
const SOCS_MAX_AGE = 34128000;
// The 2022-dated value pf-pb2 wrote; not a user's choice, so it is replaced.
const SOCS_STALE = "CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg";

Cu.importGlobalProperties(["btoa"]);

function socsRejectAll() {
  let bytes = SOCS_REJECT_PREFIX.slice();
  let day = Math.floor(Date.now() / 86400000) * 86400;
  for (; day >= 0x80; day = Math.floor(day / 0x80)) {
    bytes.push(day % 0x80 | 0x80);
  }
  bytes.push(day);
  return btoa(String.fromCharCode.apply(null, bytes))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// YouTube's own navigation event (kevlar's fireEvent, dispatched with bubbles
// and composed set), which is how a watch page arrives inside one document.
const NAVIGATE_EVENT = "yt-navigate-finish";

// ytd-comments carries the ytd-item-section-renderer that requests the first
// comments page #comments is the plain-div form of the same container.
const SELECTORS_COMMENTS = ["ytd-comments", "#comments"];
// #secondary holds ytd-watch-next-secondary-results-renderer.
const SELECTORS_RELATED = ["#secondary", "ytd-watch-next-secondary-results-renderer"];
// The shelf renderer creates and stamps its reel items, so the shelf itself is
// removed as well as any item inserted somewhere else on the feed.
const SELECTORS_SHORTS = ["ytd-rich-shelf-renderer[is-shorts]",
  "ytd-reel-shelf-renderer", "ytd-reel-item-renderer"];
// The inline hover player, which starts a media request as soon as it exists.
const SELECTORS_HOVER = ["ytd-video-preview"];
// Live chat iframe container on watch/live pages.
const SELECTORS_LIVE_CHAT = ["ytd-live-chat-frame"];
// The element that requests the next page once it scrolls into view.  On a
// watch page only the related list's: the comments section loads its first
// page through one too.
const CONTINUATION = "ytd-continuation-item-renderer";
const RELATED_LIST = "ytd-watch-next-secondary-results-renderer";

// Only watch pages have the comments and related containers; #secondary also
// exists on channel pages, which must be left alone.
const WATCH_PATH = /^\/(watch|live)(\/|$)/;
// Home and search, where noInfiniteScroll applies outside a watch page.
const FEED_PATH = /^\/(results)?$/;
// debugStats also measures the embed player, on youtube.com and nocookie alike.
const EMBED_PATH = /^\/embed\//;
// Disk, not RAM: the file is read after the browser is gone, and on a 2 GB
// machine a JSONL log in RAM: competes with the heap. PROGDIR is the installed
// application drawer; a copy running from a read-only CD simply writes nothing
// (the stream open fails and is swallowed below).
const STATS_FILE = "PROGDIR:powerfox-video-stats.jsonl";
// None of these bubble; the listeners take them in the capture phase.
const STATS_EVENTS = ["waiting", "stalled", "playing", "pause", "seeking",
  "seeked", "ended"];

function PowerFoxYouTubeService() {
  this.wrappedJSObject = this;
  this._overlaySheet = null;
  this._embedSheet = null;
  this._liteSheet = null;
  this._liteSheetChat = null;
  this._ytmSheet = null;
  this._docs = new WeakMap();
  this._plans = new WeakMap();
  // doc -> { roots: Set of elements added since the last flush, scheduled }
  this._queues = new WeakMap();
  // Documents that already carry the navigation listener.
  this._navigated = new WeakSet();
  // doc -> { win, timer } while the debug title writer runs.
  this._stats = new WeakMap();
  // Documents that already carry the visibility listener.
  this._statDocs = new WeakSet();
  // Documents that already carry the idle script.
  this._idleDocs = new WeakSet();
  // Documents that already carry the Innertube prune / ping hooks.
  this._pageHookDocs = new WeakSet();
  // The scripts' own cleanup functions, run at quit so no listener outlives
  // the service.  A page that goes away drops its own entry on pagehide.
  this._idleOffs = new Set();
  // doc -> performance.now() of the last auto step down.
  this._stepped = new WeakMap();
  this._ready = false;
  this._want = { comments: false, related: false, shorts: false, hover: false,
    liveChat: false, blockPings: false, scroll: false, quality: null,
    stats: false, maxFps: 0, stepDown: false };
}

PowerFoxYouTubeService.prototype = {
  classDescription: "PowerFox YouTube page savings",
  classID: Components.ID("{5f0b9c1e-6a43-4d3e-8a0f-1b7a2f9c5d10}"),
  contractID: "@powerfox.morphos.org/youtube;1",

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
        this._onDocument(subject);
        break;
      case "http-on-modify-request":
        this._onRequest(subject);
        break;
      case "nsPref:changed":
        if (PREFS.includes(data)) {
          this._readPrefs();
          this._applyToOpenDocuments();
        }
        break;
    }
  },

  _startup: function () {
    // The engine's rule (MorphOSOverlayEnabled, nsWindow.cpp): the plane is on
    // unless MOZ_MORPHOS_OVERLAY is 0/off/no or morphos.video.overlay is false.
    let env = Cc["@mozilla.org/process/environment;1"]
      .getService(Ci.nsIEnvironment);
    let v = env.exists("MOZ_MORPHOS_OVERLAY") ?
      env.get("MOZ_MORPHOS_OVERLAY") : null;
    let off = v !== null && /^(0|off|no)$/i.test(v);
    if (!off && Services.prefs.getBoolPref("morphos.video.overlay", true)) {
      let uri = Services.io.newURI(OVERLAY_CSS, null, null);
      Cc[STYLESHEET_SERVICE].getService(Ci.nsIStyleSheetService)
        .loadAndRegisterSheet(uri, Ci.nsIStyleSheetService.USER_SHEET);
      this._overlaySheet = uri;
    }
    {
      let uri = Services.io.newURI(EMBED_CSS, null, null);
      Cc[STYLESHEET_SERVICE].getService(Ci.nsIStyleSheetService)
        .loadAndRegisterSheet(uri, Ci.nsIStyleSheetService.USER_SHEET);
      this._embedSheet = uri;
    }
    Services.obs.addObserver(this, "quit-application", false);
    Services.obs.addObserver(this, "document-element-inserted", false);
    Services.obs.addObserver(this, "http-on-modify-request", false);
    // Same source as navigator.hardwareConcurrency (PR_GetNumberOfProcessors).
    // Only the default moves, so a user value still overrides and is kept in
    // prefs.js; nothing here is written to disk.
    if (Services.sysinfo.getProperty("cpucount") <= 1) {
      let defaults = Services.prefs.getDefaultBranch("");
      for (let pref of PREFS_AUTO) {
        defaults.setBoolPref(pref, true);
      }
      defaults.setIntPref(PREF_MAX_FPS, MAX_FPS_SINGLE_CORE);
    }
    for (let pref of PREFS) {
      Services.prefs.addObserver(pref, this, false);
    }
    this._readPrefs();
    this._setConsentCookie();
  },

  _shutdown: function () {
    for (let entry of Array.from(this._idleOffs)) {
      this._stopIdle(entry);
    }
    if (this._overlaySheet) {
      Cc[STYLESHEET_SERVICE].getService(Ci.nsIStyleSheetService)
        .unregisterSheet(this._overlaySheet, Ci.nsIStyleSheetService.USER_SHEET);
      this._overlaySheet = null;
    }
    if (this._embedSheet) {
      Cc[STYLESHEET_SERVICE].getService(Ci.nsIStyleSheetService)
        .unregisterSheet(this._embedSheet, Ci.nsIStyleSheetService.USER_SHEET);
      this._embedSheet = null;
    }
    if (this._liteSheet) {
      Cc[STYLESHEET_SERVICE].getService(Ci.nsIStyleSheetService)
        .unregisterSheet(this._liteSheet, Ci.nsIStyleSheetService.USER_SHEET);
      this._liteSheet = null;
      this._liteSheetChat = null;
    }
    if (this._ytmSheet) {
      Cc[STYLESHEET_SERVICE].getService(Ci.nsIStyleSheetService)
        .unregisterSheet(this._ytmSheet, Ci.nsIStyleSheetService.USER_SHEET);
      this._ytmSheet = null;
    }
    for (let topic of ["quit-application", "document-element-inserted",
        "http-on-modify-request"]) {
      try {
        Services.obs.removeObserver(this, topic);
      } catch (e) {}
    }
    for (let pref of PREFS) {
      try {
        Services.prefs.removeObserver(pref, this);
      } catch (e) {}
    }
  },

  _readPrefs: function () {
    // quality: QUALITY_AUTO, one of QUALITIES, or null for no cap ("best", a
    // typo, or the int an earlier 480/360 idea would have left in user.js, for
    // which getCharPref already answers with the default).
    let quality = Services.prefs.getCharPref(PREF_QUALITY, QUALITY_AUTO);
    this._want = {
      comments: Services.prefs.getBoolPref(PREF_COMMENTS, false),
      related: Services.prefs.getBoolPref(PREF_RELATED, false),
      shorts: Services.prefs.getBoolPref(PREF_SHORTS, false),
      hover: Services.prefs.getBoolPref(PREF_HOVER, false),
      liveChat: Services.prefs.getBoolPref(PREF_LIVE_CHAT, true),
      blockPings: Services.prefs.getBoolPref(PREF_BLOCK_PINGS, true),
      scroll: Services.prefs.getBoolPref(PREF_SCROLL, false),
      quality: quality === QUALITY_AUTO || QUALITIES.has(quality) ? quality : null,
      stats: Services.prefs.getBoolPref(PREF_STATS, false),
      consent: Services.prefs.getBoolPref(PREF_CONSENT, true),
      lite: Services.prefs.getBoolPref(PREF_LITE, false),
      maxFps: Services.prefs.getIntPref(PREF_MAX_FPS, 0),
      stepDown: Services.prefs.getBoolPref(PREF_STEP_DOWN, true),
    };
    this._ready = true;
    this._syncLiteSheet();
  },

  _syncLiteSheet: function () {
    let wantChat = !!this._want.liveChat;
    try {
      let sss = Cc[STYLESHEET_SERVICE].getService(Ci.nsIStyleSheetService);
      if (!this._liteSheet || this._liteSheetChat !== wantChat) {
        if (this._liteSheet) {
          sss.unregisterSheet(this._liteSheet, Ci.nsIStyleSheetService.USER_SHEET);
          this._liteSheet = null;
        }
        let uri = Services.io.newURI(wantChat ? LITE_CSS_CHAT : LITE_CSS_BASE, null, null);
        sss.loadAndRegisterSheet(uri, Ci.nsIStyleSheetService.USER_SHEET);
        this._liteSheet = uri;
        this._liteSheetChat = wantChat;
      }
      if (!this._ytmSheet) {
        let ytmUri = Services.io.newURI(YTM_CSS, null, null);
        sss.loadAndRegisterSheet(ytmUri, Ci.nsIStyleSheetService.USER_SHEET);
        this._ytmSheet = ytmUri;
      }
    } catch (e) {}
  },

  // A top-level load of a watch URL becomes the embed player.  Frames are left
  // alone, and so is a load whose referrer is an embed page: that is the
  // player's own YouTube link, the way back to the full page.
  _onRequest: function (subject) {
    if (!this._want.lite) {
      return;
    }
    try {
      let channel = subject.QueryInterface(Ci.nsIHttpChannel);
      if (channel.loadInfo.externalContentPolicyType !==
            Ci.nsIContentPolicy.TYPE_DOCUMENT) {
        return;
      }
      let referrer = channel.referrer;
      if (channel.URI.spec.startsWith(EMBED)) {
        // The embed wants an embedding site: with no referrer it shows
        // "Error 153", with youtube.com "152-4"; a third-party name plays
        // (measured 2026-11-07).  A real site's own referrer is kept.
        if (!referrer || LITE_HOSTS.has(referrer.host)) {
          channel.setReferrerWithPolicy(
            Services.io.newURI(EMBEDDER, null, null),
            Ci.nsIHttpChannel.REFERRER_POLICY_UNSET);
        }
        return;
      }
      if (referrer && referrer.spec.startsWith(EMBED)) {
        return;
      }
      let embed = this._embedFor(channel.URI.spec);
      if (embed) {
        channel.redirectTo(Services.io.newURI(embed, null, null));
      }
    } catch (e) {}
  },

  // The embed URL for a watch URL, or null.  ?lite=0 keeps the full page.
  _embedFor: function (spec) {
    let url;
    try {
      url = new URL(spec);
    } catch (e) {
      return null;
    }
    let p = url.searchParams;
    let id = p.get("v") || "";
    if (!LITE_HOSTS.has(url.hostname) || url.pathname !== "/watch" ||
        !/^[\w-]{11}$/.test(id) || p.get("lite") === "0") {
      return null;
    }
    let embed = EMBED + id + "?" + EMBED_PARAMS;
    // t=90, t=90s or t=1m30s.
    let t = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(p.get("t") || "");
    let start = t ? (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0) : 0;
    if (start) {
      embed += "&start=" + start;
    }
    if (p.get("list")) {
      embed += "&list=" + encodeURIComponent(p.get("list"));
    }
    return embed;
  },

  // A click inside the site never reaches _onRequest: kevlar fetches the watch
  // page itself.  A plain left click on a watch link becomes a full load
  // instead, which _onRequest then rewrites.  Not on the embed page, whose
  // links are the way back.
  _hookWatchClicks: function (doc) {
    let win = doc.defaultView;
    if (win !== win.top || win.location.pathname.startsWith("/embed/")) {
      return;
    }
    let self = this;
    win.addEventListener("click", function (e) {
      if (!self._want.lite || e.button || e.ctrlKey || e.shiftKey ||
          e.metaKey || e.altKey || !e.target.closest) {
        return;
      }
      let a = e.target.closest("a[href]");
      if (a && self._embedFor(a.href)) {
        e.preventDefault();
        e.stopPropagation();
        win.location.href = a.href;
      }
    }, true);
  },

  // document-element-inserted runs while the parser has only the root
  // element, so the observer is in place before any page script can insert
  // the containers.
  _onDocument: function (doc) {
    let win, uri;
    try {
      win = doc.defaultView;
      uri = doc.documentURIObject;
    } catch (e) {
      return;
    }
    if (!win || !uri) {
      return;
    }
    if (!uri.schemeIs("http") && !uri.schemeIs("https")) {
      return;
    }
    let host;
    try {
      host = uri.host;
    } catch (e) {
      return;
    }
    // youtube-nocookie.com: the lite player, which takes the quality cap too.
    if (host !== "youtube.com" && !host.endsWith(".youtube.com") &&
        host !== "www.youtube-nocookie.com") {
      return;
    }
    const isMusic = host === MUSIC_HOST;
    this._capFps(doc);
    this._installPageHooks(doc, isMusic);
    this._setPrefCookie(doc);
    this._setConsentCookie();
    if (!isMusic) {
      this._hookWatchClicks(doc);
      this._sync(doc);
    }
    this._applyQuality(doc);
    this._applyStats(doc);
    if (this._want.lite && host === "www.youtube-nocookie.com") {
      this._captionsOff(doc);
    }
    // The embed player only: the sheet's idle rule needs the document class,
    // and it is the embed that runs with the player's own autohide off.
    if (host === "www.youtube-nocookie.com" &&
        EMBED_PATH.test(this._pathOf(doc))) {
      this._installIdle(doc);
    }
  },

  // The embed document's own idle state (see IDLE_SCRIPT).  Once per document:
  // a navigation inside the player keeps the window and its listeners, and a
  // full load is a new document with a new window.  The eval is compiled with
  // chrome privileges, so nothing from the page may reach it: the source is the
  // constant above, never built from document text.
  _installIdle: function (doc) {
    if (this._idleDocs.has(doc)) {
      return;
    }
    let win = doc.defaultView;
    if (!win) {
      return;
    }
    this._idleDocs.add(doc);
    let off = this._pageEval(win, IDLE_SCRIPT);
    if (typeof off !== "function") {
      return;
    }
    let self = this;
    let entry = { win: win, off: off, hide: null };
    entry.hide = function () {
      self._stopIdle(entry);
    };
    win.addEventListener("pagehide", entry.hide, false);
    this._idleOffs.add(entry);
  },

  // Run a constant script in the page's compartment; its result, or undefined.
  // When page CSP omits 'unsafe-eval', win.eval throws; fall back to a
  // same-principal Cu.Sandbox (wantXrays: false), which bypasses page CSP
  // while mutating the content window directly.
  _pageEval: function (win, source) {
    try {
      return win.eval(source);
    } catch (e) {
      try {
        if (Cu && typeof Cu.Sandbox === "function" &&
            typeof Cu.evalInSandbox === "function") {
          let sb = Cu.Sandbox(win, {
            sandboxPrototype: win,
            wantXrays: false,
            sameZoneAs: win,
          });
          return Cu.evalInSandbox(source, sb);
        }
      } catch (e2) {}
      try {
        return win.wrappedJSObject.eval(source);
      } catch (e3) {}
    }
    return undefined;
  },

  // bluefox.youtube.max-fps: at document-element-inserted, before any page
  // script, so the player's first format query already gets the answer.  Every
  // YouTube document, frames too: an embed in another site's page is one.  A
  // pref change reaches the next document; one already wrapped stays wrapped.
  _capFps: function (doc) {
    let max = this._want.maxFps;
    let win = doc.defaultView;
    if (max > 0 && win) {
      this._pageEval(win, fpsScript(max));
    }
  },

  // Pre-render JSON pruning and telemetry 204 hooks, installed once per
  // document at document-element-inserted before inline scripts execute.
  _installPageHooks: function (doc, isMusic) {
    if (this._pageHookDocs.has(doc)) {
      return;
    }
    let want = this._want;
    let any = want.comments || want.related || want.shorts || want.hover ||
      want.liveChat || want.blockPings || !!isMusic;
    if (!this._ready && !any) {
      return;
    }
    let win = doc.defaultView;
    if (!win) {
      return;
    }
    this._pageHookDocs.add(doc);
    this._pageEval(win, pageHooksScript(want, !!isMusic));
  },

  // Undo _installIdle for one document: the listeners, the timer, the class.
  _stopIdle: function (entry) {
    this._idleOffs.delete(entry);
    try {
      entry.win.removeEventListener("pagehide", entry.hide, false);
    } catch (e) {}
    try {
      entry.off();
    } catch (e) {}
  },

  // The embed player turns captions on for a new profile by itself: at first
  // play it writes yt-player-caption-persistence "true", whatever
  // cc_load_policy says, and no cookie or header changes that (measured
  // 2026-11-07).  A "false" record written before the player reads it starts
  // the player with captions off.  A record already there, e.g. from the CC
  // button, is the user's and stays.
  _captionsOff: function (doc) {
    try {
      let storage = doc.defaultView.localStorage;
      if (storage.getItem(CAPTION_RECORD) === null) {
        let now = Date.now();
        storage.setItem(CAPTION_RECORD, JSON.stringify({
          data: "false",
          expiration: now + CAPTION_LIFETIME_MS,
          creation: now,
        }));
      }
    } catch (e) {}
  },

  // YouTube parses PREF once, when its script first asks for a flag, and saves
  // back what it parsed, so flags set here before that stay set.  The server
  // only sees them from the next request on; the browse and search requests
  // the page makes carry flag 186 itself (inlineSettingStatus).  Hover off
  // follows skipHoverPreview and is never cleared here: turning the pref off
  // leaves YouTube's own "Playback in feeds" setting where it is.
  _setPrefCookie: function (doc) {
    let set = F7_AMBIENT_SET | (this._want.hover ? F7_HOVER_OFF : 0);
    try {
      let m = /(?:^|;\s*)PREF=([^;]*)/.exec(doc.cookie);
      // mla.parse(): decodeURIComponent, then &-separated name=hex fields.
      let fields = m ? decodeURIComponent(m[1]).split("&").filter(Boolean) : [];
      let i = fields.findIndex(f => f.startsWith("f7="));
      let f7 = i < 0 ? 0 : parseInt(fields[i].slice(3), 16) || 0;
      let next = "f7=" + ((f7 | set) & ~F7_AMBIENT_ON).toString(16);
      if (fields[i] === next) {
        return;
      }
      fields[i < 0 ? fields.length : i] = next;
      doc.cookie = "PREF=" + fields.join("&") + "; domain=.youtube.com; path=/" +
        "; max-age=" + PREF_COOKIE_MAX_AGE + "; secure";
    } catch (e) {}
  },

  // The "Before you continue" wall is in the server's first response
  // (consentBumpV2Renderer in the topbar), decided by the cookies that request
  // carried, so a cookie set at document start is too late for a fresh
  // profile's first page.  Hence also at startup, before any request; the
  // document-start call covers cookies cleared during the session.  Any SOCS
  // already there, accepted or rejected, is the user's and stays.
  _setConsentCookie: function () {
    if (!this._want.consent) {
      return;
    }
    try {
      let cookies = Services.cookies.getCookiesFromHost("youtube.com", {});
      while (cookies.hasMoreElements()) {
        let c = cookies.getNext().QueryInterface(Ci.nsICookie2);
        if (c.name === "SOCS" && c.value !== SOCS_STALE) {
          return;
        }
      }
      Services.cookies.add(".youtube.com", "/", "SOCS", socsRejectAll(), true,
        false, false, Math.floor(Date.now() / 1000) + SOCS_MAX_AGE, {});
    } catch (e) {}
  },

  _applyToOpenDocuments: function () {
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
        if (!doc) {
          continue;
        }
        let host = "";
        try {
          host = doc.location.host;
        } catch (e) {}
        if (host !== "youtube.com" && !host.endsWith(".youtube.com") &&
            host !== "www.youtube-nocookie.com") {
          continue;
        }
        if (host !== MUSIC_HOST) {
          this._sync(doc);
        }
        this._applyQuality(doc);
        this._applyStats(doc);
      }
    }
  },

  _sync: function (doc) {
    let observer = this._docs.get(doc);
    let wanted = this._want.comments || this._want.related ||
        this._want.shorts || this._want.hover || this._want.liveChat ||
        this._want.scroll;
    if (!wanted) {
      if (observer) {
        observer.disconnect();
        this._docs.delete(doc);
      }
      return;
    }
    if (!observer) {
      let win = doc.defaultView;
      if (!win) {
        return;
      }
      let self = this;
      let Observer = win.MutationObserver || win.WebKitMutationObserver;
      if (!Observer) {
        return;
      }
      observer = new Observer(function (records) {
        self._onMutations(records, doc);
      });
      observer.observe(doc, { childList: true, subtree: true });
      this._docs.set(doc, observer);
    }
    // Prefs changed, or this document is new: drop the cached tag test so the
    // next mutation batch rebuilds it from _want.
    this._plans.delete(doc);
    // Anything queued for a flush is covered by the scan below, which runs
    // with the new plan; a frame already requested then finds no queue.
    this._queues.delete(doc);
    // Apply to whatever is already there (pref enabled on an open page).
    let selector = this._selector(doc);
    if (selector) {
      this._removeAll(doc, selector);
    }
  },

  _isWatchPage: function (doc) {
    return this._kind(doc) === "watch";
  },

  // The page's own path, or "" when the document is on its way out.
  _pathOf: function (doc) {
    try {
      return doc.defaultView.location.pathname || "";
    } catch (e) {
      return "";
    }
  },

  // "watch", "feed" (home, search) or "" for the rest of the site.
  _kind: function (doc) {
    let path = this._pathOf(doc);
    return WATCH_PATH.test(path) ? "watch" : FEED_PATH.test(path) ? "feed" : "";
  },

  // bluefox.youtube.debugStats: once a second the title becomes
  // f=<total> d=<dropped> t=<seconds> (total = sent to pipeline + dropped,
  // getVideoPlaybackQuality), so a screenshot of the tab is the
  // measurement, and the same sample is appended to STATS_FILE as one JSON
  // line, plus a line per STATS_EVENTS event of the video.  Installed on every
  // youtube.com document and not only watch pages, because a feed navigated
  // into a video is the same document: the tick is what checks the page type,
  // and it writes nothing until a video is there.
  // The codec is not in the line: currentSrc is a blob: URL on YouTube, and the
  // player's own codec fields cost a second content call.
  // Stopped by the pref going false, by a hidden document and by the page going
  // away; the interval belongs to the page window, so a closed tab takes it with
  // it.  A pref change reaches open documents through _applyToOpenDocuments, and
  // a returning tab through the visibility listener.
  // The same once-a-second sampler also runs the auto-step-down watchdog,
  // with or without debugStats.
  _applyStats: function (doc) {
    this._stopStats(doc);
    let win = doc.defaultView;
    if (!win || win !== win.top || !(this._want.stats || this._want.stepDown)) {
      return;
    }
    let self = this;
    if (!this._statDocs.has(doc)) {
      this._statDocs.add(doc);
      doc.addEventListener("visibilitychange", function () {
        self._applyStats(doc);
      }, false);
      win.addEventListener("pagehide", function () {
        self._stopStats(doc);
      }, false);
      let onEvent = function (e) {
        if (self._want.stats && self._stats.has(doc) &&
            e.target.localName === "video" && self._isStatsPage(doc)) {
          self._statSample(doc, e.target, e.type);
        }
      };
      for (let name of STATS_EVENTS) {
        doc.addEventListener(name, onEvent, true);
      }
    }
    if (doc.hidden) {
      return;
    }
    // The watchdog's state (see _watchdog); a new run (shown again, prefs
    // changed) starts with a new grace period.
    let run = { win: win, timer: 0, armed: false, start: true, until: 0,
      size: "", samples: [] };
    run.timer = win.setInterval(function () {
      let video = doc.querySelector("video");
      if (!(self._want.stats || self._want.stepDown) || doc.hidden) {
        self._stopStats(doc);
        return;
      }
      if (!video || !self._isStatsPage(doc) ||
          typeof video.getVideoPlaybackQuality !== "function") {
        return;
      }
      let q;
      if (self._want.stats) {
        q = self._statSample(doc, video, "sample");
        doc.title = "f=" + q.totalVideoFrames + " d=" + q.droppedVideoFrames +
          " t=" + video.currentTime.toFixed(1);
      }
      if (self._want.stepDown) {
        self._watchdog(doc, run, video, q || video.getVideoPlaybackQuality());
      }
    }, 1000);
    this._stats.set(doc, run);
  },

  _stopStats: function (doc) {
    let run = this._stats.get(doc);
    if (run) {
      run.win.clearInterval(run.timer);
      this._stats.delete(doc);
    }
  },

  // bluefox.youtube.auto-step-down, once a second.  Clean playback (playing,
  // not seeking, readyState HAVE_FUTURE_DATA or more) starts a grace period,
  // and so does anything that changes what the counters mean.  Playback that
  // starts or restarts (the first clean sample of a run, or one after a pause,
  // seek or end) gets STEP_GRACE_START_MS; buffering in between, counters that
  // went back (a new source) and a new video size (a quality change, ours or
  // the player's) get STEP_GRACE_MS.  After the grace the per-second samples (getVideoPlaybackQuality: total =
  // presented + dropped) are kept for the last STEP_WINDOW_MS.  The player is
  // asked for the next lower level of its own list only when more than half
  // of the frames were dropped in the whole window, in its last
  // STEP_RECENT_MS, and in all but at most one of its per-second intervals: a
  // burst that has stopped, or one of 3 s or less, does not step.  At most once per
  // STEP_GAP_MS per document, never below STEP_FLOOR; a step starts a new
  // grace period.  Frames the decoder skips itself are in neither count.
  _watchdog: function (doc, run, video, q) {
    let now = doc.defaultView.performance.now();
    if (video.paused || video.ended || video.seeking || video.readyState < 3) {
      if (video.paused || video.ended || video.seeking) {
        run.start = true;
      }
      run.armed = false;
      return;
    }
    let size = video.videoWidth + "x" + video.videoHeight;
    let s = run.samples;
    let prev = s.length ? s[s.length - 1] : null;
    if (!run.armed || run.size !== size || (prev &&
        (q.totalVideoFrames < prev.total || q.droppedVideoFrames < prev.dropped))) {
      run.until = Math.max(run.until,
        now + (run.start ? STEP_GRACE_START_MS : STEP_GRACE_MS));
      run.start = false;
      run.armed = true;
      run.size = size;
      run.samples = [];
      return;
    }
    if (now < run.until) {
      return;
    }
    s.push({ total: q.totalVideoFrames, dropped: q.droppedVideoFrames, at: now });
    // s[0] is the newest sample at least STEP_WINDOW_MS old, once there is one.
    while (s.length > 1 && now - s[1].at >= STEP_WINDOW_MS) {
      s.shift();
    }
    let base = s[0];
    if (now - base.at < STEP_WINDOW_MS) {
      return;
    }
    let recent = base;
    for (let i = 0; i < s.length && now - s[i].at >= STEP_RECENT_MS; i++) {
      recent = s[i];
    }
    let total = q.totalVideoFrames - base.total;
    let dropped = q.droppedVideoFrames - base.dropped;
    let recentTotal = q.totalVideoFrames - recent.total;
    let recentDropped = q.droppedVideoFrames - recent.dropped;
    if (dropped * 2 <= total || recentDropped * 2 <= recentTotal) {
      return;
    }
    let under = 0;
    for (let i = 1; i < s.length; i++) {
      let t = s[i].total - s[i - 1].total;
      if ((s[i].dropped - s[i - 1].dropped) * 2 <= t) {
        under++;
      }
    }
    if (under > 1) {
      return;
    }
    let last = this._stepped.get(doc);
    if (last !== undefined && now - last < STEP_GAP_MS) {
      return;
    }
    // Content code, possibly half built: any of it can throw.
    let from, to;
    try {
      let player = doc.getElementById("movie_player");
      player = player && player.wrappedJSObject;
      if (!player || typeof player.getPlaybackQuality !== "function") {
        return;
      }
      from = player.getPlaybackQuality();
      let levels = Array.from(player.getAvailableQualityLevels());
      let i = levels.indexOf(from);
      to = i < 0 ? undefined : levels[i + 1];
      if (!LEVEL_HEIGHTS.has(from) || !(LEVEL_HEIGHTS.get(to) >= STEP_FLOOR)) {
        return;
      }
      player.setPlaybackQualityRange(to, to);
    } catch (e) {
      return;
    }
    this._stepped.set(doc, now);
    run.until = Math.max(run.until, now + STEP_GRACE_MS);
    run.samples = [];
    Services.console.logStringMessage("PowerFox YouTube: quality stepped down " +
      from + " -> " + to + ": " + dropped + " of " + total +
      " frames dropped in " + ((now - base.at) / 1000).toFixed(1) + " s, " +
      recentDropped + " of " + recentTotal + " in the last " +
      ((now - recent.at) / 1000).toFixed(1) +
      " s (bluefox.youtube.auto-step-down)");
  },

  _isStatsPage: function (doc) {
    return this._isWatchPage(doc) || EMBED_PATH.test(this._pathOf(doc));
  },

  // One line, opened and closed here, on the main thread.  No URL, id or
  // cookie goes in.  moz*Frames read 0 with media.video_stats.enabled false.
  // decoderFrames: frames out of the decoder; sentToPipelineFrames: frames
  // handed to the compositor, not proof of a physical display;
  // qualityTotalFrames = sentToPipeline + qualityDroppedFrames
  // (HTMLVideoElement::GetVideoPlaybackQuality).  mozPaintedFrames is left
  // out: the basic overlay path does not count paints.
  _statSample: function (doc, video, event) {
    let win = doc.defaultView;
    let q = video.getVideoPlaybackQuality();
    let t = video.currentTime;
    let ahead = 0;
    let ranges = video.buffered;
    for (let i = 0; i < ranges.length; i++) {
      if (ranges.start(i) <= t && t <= ranges.end(i)) {
        ahead = ranges.end(i) - t;
        break;
      }
    }
    let box = video.getBoundingClientRect();
    let line = JSON.stringify({
      event: event,
      wallMs: Date.now(),
      monoMs: win.performance.now(),
      currentTime: t,
      playbackRate: video.playbackRate,
      paused: video.paused,
      ended: video.ended,
      readyState: video.readyState,
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      viewport: [win.innerWidth, win.innerHeight],
      box: [box.left, box.top, box.width, box.height],
      bufferedAhead: ahead,
      decoderFrames: video.mozDecodedFrames,
      sentToPipelineFrames: video.mozPresentedFrames,
      qualityTotalFrames: q.totalVideoFrames,
      qualityDroppedFrames: q.droppedVideoFrames,
      hasAudio: video.mozHasAudio,
      muted: video.muted,
      volume: video.volume,
      // The code only; the message text can carry details of the source.
      mediaError: video.error ? video.error.code : null,
    }) + "\n";
    try {
      let file = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
      file.initWithPath(STATS_FILE);
      let out = Cc["@mozilla.org/network/file-output-stream;1"]
        .createInstance(Ci.nsIFileOutputStream);
      // PR_WRONLY | PR_CREATE_FILE | PR_APPEND
      out.init(file, 0x02 | 0x08 | 0x10, 0o600, 0);
      try {
        out.write(line, line.length);
      } finally {
        out.close();
      }
    } catch (e) {}
    return q;
  },

  // Hold the quality ceiling.  Runs on every youtube.com document at
  // document-element-inserted (a document can start on the feed and navigate
  // into a watch page), and again on each navigation inside the SPA.  The
  // yt-player-quality record, in the player's own storage layout, is what the
  // player reads for its first format choice; setPlaybackQualityRange() is the
  // fallback for a player that is already running.  With no cap this returns
  // after reading it, and leaves YouTube's record alone.
  _applyQuality: function (doc) {
    let target = this._qualityFor(doc);
    if (!target) {
      return;
    }
    try {
      let height = QUALITIES.get(target);
      let now = Date.now();
      doc.defaultView.localStorage.setItem("yt-player-quality", JSON.stringify({
        data: JSON.stringify({ quality: height, previousQuality: height }),
        expiration: now + QUALITY_LIFETIME_MS,
        creation: now,
      }));
    } catch (e) {}
    if (!this._navigated.has(doc)) {
      this._navigated.add(doc);
      let self = this;
      // kevlar's fireEvent dispatches yt-navigate-finish from an element inside
      // the document with bubbles and composed set, so the bubble phase here
      // sees it.
      doc.addEventListener(NAVIGATE_EVENT, function () {
        self._applyQuality(doc);
      }, false);
    }
    if (this._isWatchPage(doc) || this._isMusicDoc(doc)) {
      this._askPlayer(doc, target);
    }
  },

  _isMusicDoc: function (doc) {
    try {
      if (doc.documentURIObject && doc.documentURIObject.host === MUSIC_HOST) {
        return true;
      }
    } catch (e) {}
    try {
      if (doc.defaultView && doc.defaultView.location &&
          doc.defaultView.location.hostname === MUSIC_HOST) {
        return true;
      }
    } catch (e) {}
    return false;
  },

  // The ceiling for this document, or null.  "auto" caps music.youtube.com at
  // 144p ("tiny") everywhere; elsewhere one core gets QUALITY_SINGLE_CORE,
  // more cores (or no answer) get no cap.
  _qualityFor: function (doc) {
    if (this._want.quality !== QUALITY_AUTO) {
      return this._want.quality;
    }
    if (this._isMusicDoc(doc)) {
      return QUALITY_MUSIC;
    }
    let cores;
    try {
      cores = doc.defaultView.navigator.hardwareConcurrency;
    } catch (e) {}
    return cores <= 1 ? QUALITY_SINGLE_CORE : null;
  },

  // No #movie_player yet, or one whose methods are not defined yet, is the
  // ordinary case at document start and does nothing.  The method is reached
  // through wrappedJSObject because Xray hides the page's own properties, and
  // it is content code, so it can throw at any point of a half-built player.
  _askPlayer: function (doc, quality) {
    try {
      let player = doc.getElementById("movie_player");
      player = player && player.wrappedJSObject;
      if (player && typeof player.setPlaybackQualityRange === "function") {
        player.setPlaybackQualityRange(quality, quality);
      }
    } catch (e) {}
  },

  _onMutations: function (records, doc) {
    // A batch that adds no element - which is what every flush of our own
    // removals reports - has nothing to look at and returns here, before the
    // pathname test.
    let any = false;
    for (let r = 0; r < records.length && !any; r++) {
      let added = records[r].addedNodes;
      for (let i = 0; i < added.length; i++) {
        if (added[i].nodeType === 1) {
          any = true;
          break;
        }
      }
    }
    if (!any) {
      return;
    }
    // One pathname test per batch, exactly what the pre-4b28a78 gate cost: it
    // decides whether the watch containers or the feed targets apply here.
    let plan = this._planFor(doc);
    if (!plan) {
      return;
    }
    let q = this._queues.get(doc);
    if (!q) {
      q = { roots: new Set(), scheduled: false };
      this._queues.set(doc, q);
    }
    for (let r = 0; r < records.length; r++) {
      let added = records[r].addedNodes;
      for (let i = 0; i < added.length; i++) {
        let node = added[i];
        if (node.nodeType !== 1) {
          continue;
        }
        // A root that is a target itself is removed here, while the page is
        // still in the task that inserted it: the hover player starts a media
        // request as soon as it is in the document, so holding it until the
        // frame would lose the saving.  One tag test, no descent.
        if (this._matches(node, plan)) {
          node.remove();
        } else {
          q.roots.add(node);
        }
      }
    }
    if (!q.roots.size) {
      this._queues.delete(doc);
      return;
    }
    if (q.scheduled) {
      return;
    }
    q.scheduled = true;
    let self = this;
    let flush = function () {
      self._flush(doc);
    };
    let win = doc.defaultView;
    if (win && win.requestAnimationFrame) {
      win.requestAnimationFrame(flush);
    } else if (win && win.setTimeout) {
      win.setTimeout(flush, 0);
    } else {
      flush();
    }
  },

  // The targets for this page type, rebuilt when the prefs or the page type
  // changed since the last call.  One pathname test per call, and a call
  // happens once per batch or once per flush.
  _planFor: function (doc) {
    let kind = this._kind(doc);
    let state = this._plans.get(doc);
    if (!state || state.kind !== kind) {
      state = { kind: kind, plan: this._plan(kind) };
      this._plans.set(doc, state);
    }
    return state.plan;
  },

  // Everything queued since the last frame, walked once.  A parent queued
  // before its children covers them: a child is then either in `visited` or no
  // longer connected, because the parent's removal took it out of the
  // document.  Either way nothing below it is read.
  _flush: function (doc) {
    let q = this._queues.get(doc);
    if (!q) {
      return;
    }
    this._queues.delete(doc);
    let roots = q.roots;
    // The URL can have changed since the batch was queued, and a page-type
    // flip on this SPA arrives no other way than this test.
    let plan = this._planFor(doc);
    let rootEl = doc.documentElement;
    if (!plan || !rootEl) {
      return;
    }
    let visited = new WeakSet();
    for (let node of roots) {
      if (rootEl.contains(node)) {
        this._prune(node, plan, visited);
      }
    }
  },

  // The targets for this page type, built once per document instead of a CSS
  // selector per batch: a selector string costs a parse/cache hash and four
  // selector matches on every inserted node, a set membership test does not.
  // Same targets as SELECTORS_* above - keep the two in step.  null when no
  // pref applies here, which is the whole cost on a page like /results with
  // only skipComments and skipRelated on.
  _plan: function (kind) {
    let want = this._want;
    let tags = new Set();
    let ids = new Set();
    let watch = kind === "watch";
    if (watch) {
      if (want.comments) {
        tags.add("ytd-comments");
        ids.add("comments");
      }
      if (want.related) {
        tags.add(RELATED_LIST);
        ids.add("secondary");
      }
      if (want.liveChat) {
        tags.add("ytd-live-chat-frame");
      }
    } else if (want.shorts) {
      tags.add("ytd-rich-shelf-renderer");
      tags.add("ytd-reel-shelf-renderer");
      tags.add("ytd-reel-item-renderer");
    }
    if (want.scroll && kind) {
      tags.add(CONTINUATION);
    }
    if (want.hover) {
      tags.add("ytd-video-preview");
    }
    return tags.size ? { tags: tags, ids: ids, watch: watch } : null;
  },

  // Does this one element match the plan?  The tag test and the id test were
  // inlined in _prune; both paths that remove - the synchronous root test in
  // _onMutations and the walk in _prune - go through here so they cannot
  // drift apart.
  _matches: function (node, plan) {
    let name = node.localName;
    if (plan.tags.has(name)) {
      // The shelf selector is ytd-rich-shelf-renderer[is-shorts]; a rich shelf
      // without the attribute is left alone, as are its contents.
      if (name === "ytd-rich-shelf-renderer") {
        return node.hasAttribute("is-shorts");
      }
      if (name === CONTINUATION && plan.watch) {
        return !!node.closest(RELATED_LIST);
      }
      return true;
    }
    return plan.ids.size > 0 && plan.ids.has(node.id);
  },

  // Depth-first over one queued subtree.  nextElementSibling is read before
  // the recursive call because removing a child detaches it.  A match is not
  // descended into, so nothing below a removed node is tested - the same set
  // of nodes comes out as the querySelectorAll it replaces.  `visited` spans
  // all roots of one flush, so a node reached as a descendant of an earlier
  // root is not looked at again.
  _prune: function (node, plan, visited) {
    if (visited.has(node)) {
      return;
    }
    visited.add(node);
    if (this._matches(node, plan)) {
      node.remove();
      return;
    }
    let child = node.firstElementChild;
    while (child) {
      let next = child.nextElementSibling;
      this._prune(child, plan, visited);
      child = next;
    }
  },

  // Combined selector for the prefs that are on and for this page: the watch
  // containers only exist on /watch and /live, the Shorts shelf only on the
  // rest of the site.  "" when nothing applies.  Only the attach-time /
  // pref-change scan uses this; the mutation path uses _plan's localName sets.
  _selector: function (doc) {
    let kind = this._kind(doc);
    let selectors = [];
    if (kind === "watch") {
      if (this._want.comments) {
        selectors = selectors.concat(SELECTORS_COMMENTS);
      }
      if (this._want.related) {
        selectors = selectors.concat(SELECTORS_RELATED);
      }
      if (this._want.liveChat) {
        selectors = selectors.concat(SELECTORS_LIVE_CHAT);
      }
      if (this._want.scroll) {
        selectors.push(RELATED_LIST + " " + CONTINUATION);
      }
    } else {
      if (this._want.shorts) {
        selectors = selectors.concat(SELECTORS_SHORTS);
      }
      if (this._want.scroll && kind) {
        selectors.push(CONTINUATION);
      }
    }
    if (this._want.hover) {
      selectors = selectors.concat(SELECTORS_HOVER);
    }
    return selectors.join(",");
  },

  _removeAll: function (root, selector) {
    let nodes = root.querySelectorAll(selector);
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].remove();
    }
  },
};

var NSGetFactory = XPCOMUtils.generateNSGetFactory([PowerFoxYouTubeService]);

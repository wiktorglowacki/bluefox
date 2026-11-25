/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#filter substitution
#filter emptyLines

// Set defines to construct URLs
#define BRANDING_BASEURL bluefox.morphos.me
#define BRANDING_SITEURL @BRANDING_BASEURL@
#define POWERFOX_UPDATER_BASEURL https://bluefox.morphos.me

// Shared Branding Preferences
// XXX: These should REALLY go back to application preferences
#include ../../shared/preferences.inc

// Branding Specific Preferences
pref("startup.homepage_override_url", "");
// "about:blank" reads as "no override tab" in nsBrowserContentHandler.
pref("startup.homepage_welcome_url", "about:blank");
pref("startup.homepage_welcome_url.additional", "");

// Version release notes (About dialog "What's new" link)
pref("app.releaseNotesURL", "https://bluefox.morphos.me/releases/");

// Vendor home page
pref("app.vendorURL", "https://bluefox.morphos.me");

// Application update is off. The empty URL is what stops a check: without it
// this file would inherit the aus5.mozilla.org default from basilisk.js, which
// loads before this file (defaults/preferences/*.js is read
// reverse-alphabetically) but is overridden by whatever this file defines.
pref("app.update.url", "");

// The AUS endpoints are kept commented out so no build performs automatic
// background update checks.
//pref("app.update.url", "@POWERFOX_UPDATER_BASEURL@/update/6/%PRODUCT%/%VERSION%/%BUILD_ID%/%BUILD_TARGET%/%LOCALE%/%CHANNEL%/%OS_VERSION%/%DISTRIBUTION%/%DISTRIBUTION_VERSION%/update.xml");
pref("app.update.url.manual", "https://bluefox.morphos.me/#downloads");
pref("app.update.url.details", "https://bluefox.morphos.me/releases/");

// PowerFox updates are presented as manual downloads from GitHub releases, and
// this package ships no updater binary, so application update stays off. The
// About dialog hides its update box for the same reason.
pref("app.update.enabled", false);
pref("app.update.auto", false);
pref("app.update.staging.enabled", false);

// The add-on discovery pane loads the upstream PowerFox project's web page
// (extensions.webservice.discoverURL), with its name and logo. BlueFox has no
// page of its own for it, so the pane is hidden.
pref("extensions.getAddons.showPane", false);

// User agent: "... Basilisk/<build date> BlueFox/<version>". The shared
// preferences above make the application token a build date too; here it is
// the version, and the date stays in the Basilisk compatibility token.
pref("general.useragent.appVersionIsBuildID", false);

// Shared User Agent Overrides
#include ../../shared/uaoverrides.inc

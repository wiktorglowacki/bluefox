/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#filter substitution
#filter emptyLines

// Set defines to construct URLs
#define BRANDING_BASEURL powerfox.org
#define BRANDING_SITEURL @BRANDING_BASEURL@
// Future site and update host. Nothing is served from it yet, and this package
// carries no updater binary, so every pref below that would reach it is either
// a link only or inert.
#define POWERFOX_UPDATER_BASEURL https://powerfox.morphos.me

// Shared Branding Preferences
// XXX: These should REALLY go back to application preferences
#include ../../shared/preferences.inc

// Branding Specific Preferences
pref("startup.homepage_override_url", "");
// No first-run page: https://powerfox.morphos.me/welcome.html is not live.
// "about:blank" reads as "no override tab" in nsBrowserContentHandler.
pref("startup.homepage_welcome_url", "about:blank");
pref("startup.homepage_welcome_url.additional", "");

// Version release notes
// Nothing is published yet; about:blank leaves the About dialog link inert.
pref("app.releaseNotesURL", "about:blank");

// Vendor home page (link only; the site is not live yet)
pref("app.vendorURL", "https://powerfox.morphos.me");

// Application update is off. The empty URL is what stops a check: without it
// this file would inherit the aus5.mozilla.org default from basilisk.js, which
// loads before this file (defaults/preferences/*.js is read
// reverse-alphabetically) but is overridden by whatever this file defines.
pref("app.update.url", "");

// The AUS endpoints are kept for the channel that will serve them, commented
// out so that no build reaches a host that is not there. The 6 in the path is
// the AUS API version, not the browser version.
//pref("app.update.url", "@POWERFOX_UPDATER_BASEURL@/update/6/%PRODUCT%/%VERSION%/%BUILD_ID%/%BUILD_TARGET%/%LOCALE%/%CHANNEL%/%OS_VERSION%/%DISTRIBUTION%/%DISTRIBUTION_VERSION%/update.xml");
// URL user can browse to manually if for some reason all update installation
// attempts fail.
//pref("app.update.url.manual", "@POWERFOX_UPDATER_BASEURL@/");
// A default value for the "More information about this update" link
// supplied in the "An update is available" page of the update wizard.
//pref("app.update.url.details", "@POWERFOX_UPDATER_BASEURL@/releases/%VERSION%");
pref("app.update.url.manual", "about:");
pref("app.update.url.details", "about:");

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

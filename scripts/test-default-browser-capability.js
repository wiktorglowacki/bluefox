"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const file = process.argv[2] || path.join(__dirname,
  "../basilisk/components/nsBrowserGlue.js");
const source = fs.readFileSync(file, "utf8");
let block = source.split("// Perform default browser checking.\n")[1]
  .split("// Shut down ghost window idle observer.")[0];
// Exercise the release startup code; DEBUG deliberately disables the prompt.
block = block.replace(/#ifdef DEBUG\n[\s\S]*?#else\n([\s\S]*?)#endif/, "$1");
assert.ok(!block.includes("#"), "unexpected preprocessor branch in startup check");

function check(options, expectedPrompts) {
  let prompts = 0, shellReads = 0;
  const prefs = {
    "browser.shell.skipDefaultBrowserCheckOnFirstRun": !!options.skip,
    "browser.shell.skipDefaultBrowserCheck": !!options.skip,
    "browser.shell.defaultBrowserCheckCount": options.count || 0
  };
  const Cc = {
    "@mozilla.org/browser/sessionstartup;1": {
      getService() { return {sessionType: options.recover ? 1 : 0}; }
    }
  };
  if (options.supported) Cc["@mozilla.org/browser/shell-service;1"] = {};
  const context = {
    Cc, Ci: {nsISessionStartup: {RECOVER_SESSION: 1}, nsIThread: {DISPATCH_NORMAL: 0}},
    Services: {
      prefs: {
        getBoolPref(name) { assert.ok(name in prefs); return prefs[name]; },
        getIntPref(name) { assert.ok(name in prefs); return prefs[name]; },
        setBoolPref(name, value) { prefs[name] = value; },
        setIntPref(name, value) { prefs[name] = value; },
        setCharPref(name, value) { prefs[name] = value; }
      },
      tm: {mainThread: {dispatch(callback) { callback(); }}}
    },
    RecentWindow: {getMostRecentBrowserWindow() { return "browser"; }},
    DefaultBrowserCheck: {prompt(win) { assert.equal(win, "browser"); ++prompts; }}
  };
  Object.defineProperty(context, "ShellService", {get() {
    ++shellReads;
    assert.ok(options.supported, "unsupported startup touched the shell wrapper");
    return {
      shouldCheckDefaultBrowser: options.check !== false,
      isDefaultBrowser(startup, allTypes) {
        assert.equal(startup, true); assert.equal(allTypes, false);
        return !!options.isDefault;
      }
    };
  }});
  vm.runInNewContext(block, context, {filename: file});
  assert.equal(prompts, expectedPrompts);
  if (!options.supported) {
    assert.equal(shellReads, 0);
    assert.equal(prefs["browser.shell.defaultBrowserCheckCount"], 0);
  }
  return prefs;
}

check({supported: false}, 0);
assert.equal(check({supported: true}, 1)["browser.shell.defaultBrowserCheckCount"], 1);
check({supported: true, check: false}, 0);
check({supported: true, isDefault: true}, 0);
check({supported: true, recover: true}, 0);
assert.equal(check({supported: true, skip: true}, 0)["browser.shell.skipDefaultBrowserCheck"], false);
check({supported: true, count: 3}, 0);
console.log("PASS actual release startup: unsupported service and six supported-service paths");

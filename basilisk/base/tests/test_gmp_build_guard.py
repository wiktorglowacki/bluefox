#!/usr/bin/env python3
"""Check browser GMP startup against both real preprocessor configurations."""

from io import StringIO
from pathlib import Path
import re
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "platform/python/mozbuild"))
from mozbuild.preprocessor import Preprocessor


def browser_source(gmp):
    output = StringIO()
    pp = Preprocessor(defines={"MOZ_GMP": 1} if gmp else {})
    pp.out = output
    pp.do_include(str(ROOT / "basilisk/base/content/browser.js"))
    return output.getvalue()


class GMPBuildGuardTest(unittest.TestCase):
    def test_disabled_build_has_no_gmp_dependency(self):
        source = browser_source(False)
        self.assertNotIn("GMPInstallManager", source)
        self.assertNotIn("gmpInstallManager", source)
        self.assertIn("SessionStore.promiseInitialized.then", source)
        self.assertIn("BrowserOffline.uninit()", source)

    def test_enabled_build_keeps_install_and_teardown(self):
        source = browser_source(True)
        self.assertIn('["GMPInstallManager", "resource://gre/modules/GMPInstallManager.jsm"]', source)
        startup = re.search(
            r"setTimeout\(\(\) => \{\s*this\.gmpInstallManager = new GMPInstallManager\(\);"
            r".*?\}, 1000 \* 60\);", source, re.S)
        teardown = re.search(
            r"if \(this\.gmpInstallManager\) \{\s*this\.gmpInstallManager\.uninit\(\);\s*\}", source)
        self.assertIsNotNone(startup)
        self.assertIsNotNone(teardown)
        # Execute the actual preprocessed lifecycle blocks, without starting a
        # browser or importing the unavailable module in the no-GMP case.
        script = r"""
const assert = require('assert');
const events = [], owner = {};
let callback;
function setTimeout(fn, delay) {
  assert.strictEqual(delay, 60000);
  callback = fn;
}
function GMPInstallManager() {
  events.push('construct');
  this.simpleCheckAndInstall = function() {
    events.push('install');
    return {then:function(success, failure) {
      assert.strictEqual(success, null);
      assert.strictEqual(typeof failure, 'function');
    }};
  };
  this.uninit = function() { events.push('uninit'); };
}
"""
        script += "\n(function() {\n" + startup[0] + "\n}).call(owner);\n"
        script += "assert.deepStrictEqual(events, []); callback();\n"
        script += "assert.deepStrictEqual(events, ['construct', 'install']);\n"
        script += "(function() {\n" + teardown[0] + "\n}).call(owner);\n"
        script += "assert.deepStrictEqual(events, ['construct', 'install', 'uninit']);\n"
        subprocess.run(["node", "-e", script], check=True)


if __name__ == "__main__":
    unittest.main()

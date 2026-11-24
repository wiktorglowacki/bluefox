#!/usr/bin/env python3
"""Run actual URL-bar XBL and ReaderMode bodies with host URI-service adapters.

This checks display/copy routing, not native XPCOM URI parsing or chrome events.
"""
import json
from pathlib import Path
import re
import subprocess
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[3]
XBL = "{http://www.mozilla.org/xbl}"


def check(binding):
    tree = ET.fromstring(re.sub(r"&[A-Za-z][A-Za-z0-9_.:-]*;", "", binding))
    names = {"onBeforeValueSet", "_getSelectedValueForClipboard"}
    methods = {}
    for method in tree.iter(XBL + "method"):
        name = method.get("name")
        if name in names:
            methods[name] = {
                "args": [p.get("name") for p in method.findall(XBL + "parameter")],
                "body": method.find(XBL + "body").text,
            }
    assert set(methods) == names
    reader = (ROOT / "platform/toolkit/components/reader/ReaderMode.jsm").read_text()
    start = reader.index("  getOriginalUrl(url) {")
    end = reader.index("\n  /**", reader.index("  getOriginalUrlObjectForDisplay(url) {", start))
    source = JS.replace("@METHODS@", json.dumps(methods))
    source = source.replace("@READER@", json.dumps(reader[start:end]))
    subprocess.run(["node", "-e", source], check=True)


JS = r"""
const assert = require('assert');
function uri(spec, base) {
  const url = new URL(spec, base && base.spec);
  return {get spec() { return url.href; }, get ref() { return url.hash.slice(1); },
    get specIgnoringRef() { const copy = new URL(url); copy.hash = ''; return copy.href; },
    schemeIs(scheme) { return url.protocol == scheme + ':'; }};
}
const fixup = {
  FIXUP_FLAG_NONE: 0,
  createFixupURI(spec) { return uri(spec); },
  createExposableURI(original) {
    const url = new URL(original.spec);
    url.username = ''; url.password = '';
    return uri(url.href);
  }
};
const Services = {io:{newURI(spec, charset, base) { return uri(spec, base); }}, uriFixup:fixup};
const ReaderMode = new Function('Services', 'URLSearchParams', 'return ({' + @READER@ + '});')(Services, URLSearchParams);
const Cc = {'@mozilla.org/docshell/urifixup;1':{getService() { return fixup; }}};
const Ci = {nsIURIFixup:fixup};
const gBrowser = {};
const methods = {};
for (const [name, def] of Object.entries(@METHODS@))
  methods[name] = new Function('ReaderMode', 'Cc', 'Ci', 'gBrowser', ...def.args, def.body);
function call(name, self, ...args) { return methods[name].call(self, ReaderMode, Cc, Ci, gBrowser, ...args); }
function readerURL(original) { return 'about:reader?url=' + encodeURIComponent(original); }
function display(value) {
  const self = {_parseActionUrl() { return null; }, removeAttribute() {}};
  return call('onBeforeValueSet', self, value);
}
const clean = 'https://example.invalid/article?q=1#part';
const privateURL = 'https://example.com:secret@example.invalid/article?q=1#part';
const wrapped = readerURL(privateURL);
assert.strictEqual(display(wrapped), clean, 'Reader display must remove misleading credentials');
assert.strictEqual(display(readerURL('https://us%65r:p%40ss@example.invalid/article?q=1#part')), clean);
assert.strictEqual(display(readerURL('https://u:p@example.invalid/article?q=1') + '#part'), clean);
assert.strictEqual(display(readerURL(clean)), clean);
assert.strictEqual(display('https://example.invalid/plain'), 'https://example.invalid/plain');
assert.strictEqual(display('about:reader?url='), 'about:reader?url=');
assert.strictEqual(display('about:reader?url=not%20a%20URL'), 'about:reader?url=not%20a%20URL');
function copy(value, current, start = 0, end = value.length, typed = false, valid = true) {
  gBrowser.currentURI = uri(current);
  return call('_getSelectedValueForClipboard', {
    inputField:{value}, selectionStart:start, selectionEnd:end, valueIsTyped:typed,
    getAttribute() { return valid ? 'valid' : 'invalid'; }, trimValue(s) { return s; }
  });
}
assert.strictEqual(copy(clean, wrapped), clean, 'Full Reader copy must expose sanitized original');
assert.strictEqual(copy(clean, wrapped, 0, 'https://example.invalid/'.length), 'https://example.invalid/');
assert.strictEqual(copy(clean, wrapped, 8, 15), clean.slice(8, 15));
assert.strictEqual(copy(privateURL, wrapped, 0, privateURL.length, true), privateURL, 'Typed text stays user text');
assert.strictEqual(copy(clean, clean, 0, clean.length, false, false), clean, 'Autocomplete remains exposable');
assert.strictEqual(copy('https://example.invalid/plain', 'https://example.invalid/plain'), 'https://example.invalid/plain');
console.log('PASS: Reader URL display and copy strip credentials; ordinary URLs and selection guards preserved');
"""


class ReaderDisplayTest(unittest.TestCase):
    def test_display_and_copy(self):
        check((ROOT / "basilisk/base/content/urlbarBindings.xml").read_text())


if __name__ == "__main__":
    unittest.main()

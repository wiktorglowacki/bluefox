#!/usr/bin/env python3
"""Regress hidden retained autocomplete selection with actual C++/XBL bodies.

The small host adapters model XPCOM and search delivery, not native focus or
Intuition events. Native keyboard/browser coverage is still required.
"""
import json
import re
from pathlib import Path
import subprocess
import tempfile
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[3]
CPP = ROOT / "platform/toolkit/components/autocomplete/nsAutoCompleteController.cpp"
BINDING = ROOT / "basilisk/base/content/urlbarBindings.xml"
XBL = "{http://www.mozilla.org/xbl}"


def close_body(source):
    start = source.index("nsAutoCompleteController::ClosePopup()")
    start = source.index("{", start)
    depth = 1
    end = start + 1
    while depth:
        depth += (source[end] == "{") - (source[end] == "}")
        end += 1
    return source[start:end]


def binding_methods():
    tree = ET.fromstring(re.sub(r"&[A-Za-z][A-Za-z0-9_.:-]*;", "", BINDING.read_text()))
    names = {"onInput", "handleEnter", "_onSearchBegin", "onResultsAdded"}
    result = {}
    for method in tree.iter(XBL + "method"):
        name = method.get("name")
        if name in names:
            result[name] = {
                "args": [p.get("name") for p in method.findall(XBL + "parameter")],
                "body": method.find(XBL + "body").text,
            }
    assert set(result) == names
    return result


CPP_ADAPTER = r"""
#include <cstdlib>
#include <iostream>
#define NS_OK 0
#define NS_ERROR_FAILURE 1
#define NS_ENSURE_TRUE(c, r) do { if (!(c)) return (r); } while (0)
template<class T> struct nsCOMPtr {
  T* p = nullptr;
  nsCOMPtr() = default;
  nsCOMPtr(T* v): p(v) {}
  T* operator->() const { return p; }
  bool operator!=(std::nullptr_t) const { return p != nullptr; }
};
template<class T> T** getter_AddRefs(nsCOMPtr<T>& p) { return &p.p; }
struct nsIAutoCompletePopup {
  int selectedIndex;
  void SetSelectedIndex(int i) { selectedIndex = i; }
};
struct nsIAutoCompleteInput {
  nsIAutoCompletePopup* popup;
  bool open;
  int hideCalls = 0;
  void GetPopupOpen(bool* v) { *v = open; }
  void GetPopup(nsIAutoCompletePopup** v) { *v = popup; }
  int SetPopupOpen(bool v) { open = v; ++hideCalls; return NS_OK; }
};
struct nsAutoCompleteController {
  nsIAutoCompleteInput* mInput;
  int ClosePopup();
};
int nsAutoCompleteController::ClosePopup()
@BODY@
int main(int argc, char** argv) {
  if (argc != 3) return 2;
  nsIAutoCompletePopup popup{std::atoi(argv[2])};
  nsIAutoCompleteInput input;
  input.popup = &popup; input.open = std::atoi(argv[1]);
  nsAutoCompleteController controller{&input};
  int rc = controller.ClosePopup();
  std::cout << "{\"rc\":" << rc << ",\"selectedIndex\":" << popup.selectedIndex
            << ",\"open\":" << input.open << ",\"hideCalls\":" << input.hideCalls << "}";
}
"""

JS_CHECK = r"""
const assert = require("assert");
const definitions = @METHODS@;
const closeResults = @CLOSE_RESULTS@;
const tasks = [];
function setTimeout(fn) { tasks.push(fn); }
const gBrowser = {};
const functions = {};
for (const [name, def] of Object.entries(definitions))
  functions[name] = new Function("gBrowser", "setTimeout", ...def.args, def.body);
function invoke(name, self, ...args) {
  return functions[name].call(self, gBrowser, setTimeout, ...args);
}
function close(popup) {
  const result = closeResults[[Number(popup.open), popup.selectedIndex].join(":")];
  assert.equal(result.rc, 0);
  popup.selectedIndex = result.selectedIndex;
  popup.open = !!result.open;
  return result;
}
function setup() {
  const popup = {selectedIndex:0, open:true, overrideValue:null,
                 _isFirstResultHeuristic:true, richlistbox:{}};
  const input = {popup, value:"https://example.invalid/finalQ", inputField:{value:""},
    gotResultForCurrentQuery:true, resetActionType(){}, maybeCanonizeURL(){}};
  const controller = {input, searchString:"", matchCount:1, enters:[],
    setInitiallySelectedIndex(i) { popup.selectedIndex = i; },
    handleEnter(selected, event) {
      this.enters.push({text:input.value, selectedIndex:popup.selectedIndex, event});
      close(popup);
      return false;
    }};
  input.mController = input.controller = controller;
  popup.input = input;
  input.inputField.value = input.value;
  return {input, popup, controller};
}
// Retained rows survive closing. A disabled UnifiedComplete still begins a
// search and returns a synchronous empty result. ClearResults only clears the
// selected row when its previous logical row count was nonzero.
const disabled = setup();
assert.equal(close(disabled.popup).hideCalls, 1);
disabled.controller.handleText = function() {
  this.searchString = disabled.input.inputField.value;
  invoke("_onSearchBegin", disabled.popup);
  if (this.matchCount) disabled.popup.selectedIndex = -1;
  this.matchCount = 0;
  close(disabled.popup); // ProcessResult
  close(disabled.popup); // PostSearchCleanup
  return true;
};
for (const suffix of ["a", "b"]) {
  disabled.input.value += suffix;
  disabled.input.inputField.value = disabled.input.value;
  invoke("onInput", disabled.input, {});
}
assert.equal(disabled.input.gotResultForCurrentQuery, false);
assert.equal(disabled.popup.selectedIndex, -1, "empty completed search clears retained row");
const enterEvent = {keyCode:13};
invoke("handleEnter", disabled.input, enterEvent);
assert.equal(disabled.controller.enters.length, 1, "Enter must not wait forever");
assert.equal(disabled.controller.enters[0].text, "https://example.invalid/finalQab");
assert.equal(disabled.controller.enters[0].selectedIndex, -1);
assert.equal(disabled.controller.enters[0].event, enterEvent);
assert.equal(disabled.input.handleEnterInstance, null);
assert.equal(close(disabled.popup).hideCalls, 0, "already closed is not hidden again");

// A real asynchronous search still waits, then uses the first returned result.
const async = setup();
async.controller.handleText = function() {
  this.searchString = async.input.value;
  invoke("_onSearchBegin", async.popup);
  return true;
};
invoke("onInput", async.input, {});
assert.equal(invoke("handleEnter", async.input, enterEvent), true);
assert.equal(async.controller.enters.length, 0);
invoke("onResultsAdded", async.popup);
assert.equal(async.controller.enters.length, 0);
tasks.shift()();
assert.equal(async.controller.enters.length, 1);
assert.equal(async.controller.enters[0].selectedIndex, 0);

// A completed nonempty result and a manually selected pending result still go.
for (const [index, gotResult] of [[0,true], [2,false]]) {
  const found = setup();
  found.popup.selectedIndex = index;
  found.input.gotResultForCurrentQuery = gotResult;
  invoke("handleEnter", found.input, enterEvent);
  assert.equal(found.controller.enters.length, 1);
  assert.equal(found.controller.enters[0].selectedIndex, index);
}
console.log("PASS: disabled repeated empty search, delayed and selected Enter");
"""


class EmptySearchTest(unittest.TestCase):
    def test_retained_rows_and_enter(self):
        with tempfile.TemporaryDirectory(prefix="urlbar-empty-") as temp:
            temp = Path(temp)
            cpp = temp / "close.cpp"
            binary = temp / "close"
            cpp.write_text(CPP_ADAPTER.replace("@BODY@", close_body(CPP.read_text())))
            subprocess.run(["c++", "-std=c++11", "-Wall", "-Wextra", "-Werror",
                            str(cpp), "-o", str(binary)], check=True)
            script = JS_CHECK.replace("@METHODS@", json.dumps(binding_methods()))
            results = {}
            for opened in (0, 1):
                for index in (-1, 0, 2):
                    result = subprocess.check_output([str(binary), str(opened), str(index)], text=True)
                    results[f"{opened}:{index}"] = json.loads(result)
            script = script.replace("@CLOSE_RESULTS@", json.dumps(results))
            subprocess.run(["node", "-e", script], check=True)


if __name__ == "__main__":
    unittest.main()

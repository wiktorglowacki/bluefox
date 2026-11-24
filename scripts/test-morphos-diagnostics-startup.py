#!/usr/bin/env python3
"""Compile and exercise the actual MorphOS main-startup block, not a copy."""
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "basilisk/app/nsBrowserApp.cpp"
text = source.read_text()
main = text.split("int main(int argc, char* argv[], char* envp[])\n{\n", 1)[1]
block = main.split("  mozilla::TimeStamp start", 1)[0]
assert block.startswith("#if defined(XP_MORPHOS)\n") and block.endswith("#endif\n")

test = r'''
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cassert>
static const char* value;
static int reads, starts, stops, redirects, traces;
static const char* testGetenv(const char* key) {
  assert(!strcmp(key, "MOZ_MORPHOS_DIAGNOSTICS")); ++reads; return value;
}
static FILE* testFreopen(const char*, const char*, FILE* f) { ++redirects; return f; }
static void MorphOSTrace(const char*) { ++traces; }
static void MorphOSStartWatchdog() { ++starts; }
static void MorphOSStopWatchdog() { ++stops; }
#define getenv testGetenv
#define freopen testFreopen
static void startup() {
''' + block + r'''
}
int main() {
  const char* values[] = {nullptr, "", "0", "false", "anything", "1", "01", "10", "1\n", " 1"};
  for (const char* candidate : values) {
    value = candidate; reads = starts = stops = redirects = traces = 0;
    startup();
#ifdef XP_MORPHOS
    assert(reads == 1);
    assert(starts == (candidate && !strcmp(candidate, "1")));
    assert(stops == 1 && redirects == 2 && traces == 1);
#else
    assert(reads == 0 && starts == 0 && stops == 0 && redirects == 0 && traces == 0);
#endif
  }
}
'''
# Workspace scratch avoids the host's quota-limited /tmp mount.
with tempfile.TemporaryDirectory(prefix="diagnostics-startup-", dir=root) as scratch:
    folder = Path(scratch)
    cpp = folder / "startup.cpp"
    cpp.write_text(test)
    for morphos in (False, True):
        exe = folder / ("morphos" if morphos else "other")
        flags = ["-DXP_MORPHOS"] if morphos else []
        subprocess.run(["c++", "-std=c++11", *flags, str(cpp), "-o", str(exe)], check=True)
        subprocess.run([str(exe)], check=True)
print("PASS: actual startup block, 10 values per platform; exact opt-in/read-once and unchanged cleanup/trace")

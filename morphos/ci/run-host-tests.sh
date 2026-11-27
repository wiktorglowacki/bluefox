#!/usr/bin/env bash
# Fast Linux host checks for BlueFox on MorphOS (no MorphOS SDK required).
set -euo pipefail

app_dir=$(cd "$(dirname "$0")/../.." && pwd)
cd "$app_dir"

echo "==> Checking submodule pin and whitespace"
pin=$(git rev-parse HEAD:platform)
actual=$(git -C platform rev-parse HEAD)
if [ "$pin" != "$actual" ]; then
    echo "ERROR: platform HEAD ($actual) does not match committed gitlink ($pin)" >&2
    exit 1
fi
git diff --check
git -C platform diff --check

echo "==> Checking CI shell scripts"
for s in morphos/ci/*.sh; do
    bash -n "$s"
done

echo "==> Checking MorphOS JS source-label stripping (FileFinder line_source_root)"
python3 - <<'PY'
import os
import sys
import tempfile

plat_py = os.path.join(os.getcwd(), "platform", "python")
sys.path.insert(0, os.path.join(plat_py, "mozbuild"))
sys.path.insert(0, os.path.join(plat_py, "jsmin"))
from mozpack.files import FileFinder

with tempfile.TemporaryDirectory() as td:
    root = os.path.abspath(td)
    directive = f'//@line 17 "{root}/browser/tab.js"\n'.encode()
    sibling = f'//@line 18 "{root}-other/browser/tab.js"\n'.encode()
    literal = f'const checkout = "{root}";\n'.encode()
    original = directive + sibling + literal
    expected = b'//@line 17 "browser/tab.js"\n' + sibling + literal
    for name in ("app.js", "app.jsm", "app.txt"):
        with open(os.path.join(td, name), "wb") as stream:
            stream.write(original)
    plain = FileFinder(td, find_executables=False)
    packaged = FileFinder(td, find_executables=False, line_source_root=root)
    for name in ("app.js", "app.jsm"):
        assert plain.get(name).open().read() == original
        assert packaged.get(name).open().read() == expected
    assert dict(packaged.find("*.js"))["app.js"].open().read() == expected
    assert packaged.get("app.txt").open().read() == original
print("  PASS FileFinder(line_source_root) strips checkout-relative //@line paths")
PY

echo "==> Running MorphOS host unit and contract tests"
tests=(
    platform/mfbt/tests/check-morphos-env-is-one.py
    platform/mfbt/tests/check-morphos-gpu-lane.py
    platform/mfbt/tests/check-morphos-mmap-full-trace.py
    platform/mfbt/tests/test_morphos_aligned_memory.py
    platform/mfbt/tests/test_morphos_compat.py
    platform/mfbt/tests/test_morphos_fastmem.py
    platform/mfbt/tests/test_morphos_pump_wake.py
    platform/mfbt/tests/test_morphos_stage.py
    platform/widget/morphos/tests/test_clipboard.py
    platform/widget/morphos/tests/test_fullscreen.py
    platform/widget/morphos/tests/test_native_event_budget.py
    platform/widget/morphos/tests/test_native_resize.py
    platform/widget/morphos/tests/test_native_snapshot.py
    platform/widget/morphos/tests/test_native_wheel.py
    platform/widget/morphos/tests/test_overlay_create.py
    platform/widget/morphos/tests/test_overlay_push.py
    platform/widget/morphos/tests/test_paint_trace.py
    platform/widget/morphos/tests/test_popup_alpha.py
    platform/widget/morphos/tests/test_surface_format.py
    platform/widget/morphos/tests/test_system_pen_color.py
    platform/widget/morphos/tests/test_window_gpu.py
    scripts/test-package-morphos.py
)

pass=0
for t in "${tests[@]}"; do
    echo "  RUN  $t"
    python3 "$t"
    pass=$((pass + 1))
done

echo "==> PASS: $pass/${#tests[@]} MorphOS host checks passed"

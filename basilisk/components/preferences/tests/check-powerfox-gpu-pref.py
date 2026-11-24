#!/usr/bin/env python3
"""Is the hardware-acceleration checkbox wired to the pref the engine reads?

The checkbox lives in the PowerFox pane (in-content/powerfox.xul), the string
in PowerFox.dtd, the default in the engine's all.js, and the reader in
gfxPlatformMorphOS.cpp. A mismatch anywhere is silent: the checkbox would
toggle a pref nothing reads, or read one nothing writes.

What this cannot check on the host: the preference binding itself. That is the
XBL `preference` element in a running browser, so a real toggle is a machine
test (see the report). This only proves the names match and that nothing
overrides the binding.
"""

import re
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
app = here.parents[2]  # basilisk/
root = here.parents[3]  # the checkout, which holds the engine submodule

PREF = "morphos.gpu.acceleration"
LABEL = "Use hardware acceleration when available"

xul = (app / "components/preferences/in-content/powerfox.xul").read_text()
dtd = (app / "locales/en-US/chrome/browser/PowerFox.dtd").read_text()
js = (app / "components/preferences/in-content/powerfox.js").read_text()
alljs = (root / "platform/modules/libpref/init/all.js").read_text()
platform = (root / "platform/gfx/thebes/gfxPlatformMorphOS.cpp").read_text()

failures = []


def check(condition, message):
    if not condition:
        failures.append(message)


# 1. The preference element: the id is what a checkbox points at, the name is
#    the pref the engine reads.
elements = re.findall(
    r'<preference\s+id="([^"]+)"\s+name="([^"]+)"\s+type="bool"\s*/>', xul
)
check(
    elements.count((PREF, PREF)) == 1,
    'powerfox.xul must declare <preference id="%s" name="%s" type="bool"/> once, got %r'
    % (PREF, PREF, elements),
)

# 2. The checkbox: a plain two-way binding, so the generic preference handler
#    both reads it into the checkbox and writes the checkbox back.  An
#    onsyncfrompreference/onsynctopreference override here would have to
#    implement both directions itself.
box = re.search(r'<checkbox\s+id="gpuAccelerationCheckbox"(.*?)/>', xul, re.S)
check(box is not None, "powerfox.xul has no gpuAccelerationCheckbox")
if box:
    attrs = box.group(1)
    check(
        'preference="%s"' % PREF in attrs,
        'gpuAccelerationCheckbox must bind preference="%s", got:%s' % (PREF, attrs),
    )
    check(
        "onsyncfrompreference" not in attrs and "onsynctopreference" not in attrs,
        "gpuAccelerationCheckbox must use the default binding, not its own sync",
    )
    check(
        "disabled=" not in attrs and "hidden=" not in attrs,
        "gpuAccelerationCheckbox must be visible and enabled",
    )
    check(
        'label="&TFFgpuAcceleration.label;"' in attrs,
        "gpuAccelerationCheckbox must use the TFFgpuAcceleration.label entity",
    )
    check(
        "gpuAcceleration" not in js,
        "powerfox.js must not need a handler for the checkbox",
    )

# 3. The string, worded as the user-visible request.
check(
    '<!ENTITY TFFgpuAcceleration.label\t"%s">' % LABEL in dtd,
    'PowerFox.dtd must define TFFgpuAcceleration.label as "%s"' % LABEL,
)
check(
    "restart" in dtd and "Falls back to software" in dtd,
    "PowerFox.dtd must say the change needs a restart and falls back to software",
)
check(
    "<!ENTITY TFFgraphics.title" in dtd and "&TFFgraphics.title;" in xul,
    "the groupbox caption must have its entity",
)

# 4. The default: on, and inside the MorphOS block so no other platform ships it.
block = alljs[alljs.index("#ifdef XP_MORPHOS") :]
block = block[: block.index("#endif")]
check(
    'pref("%s", true);' % PREF in block,
    "all.js must default %s to true in the XP_MORPHOS block" % PREF,
)

# 5. The reader: the same name, and the same default as all.js.
check(
    'Preferences::GetBool("%s", true)' % PREF in platform,
    "gfxPlatformMorphOS.cpp must read %s with the shipped default" % PREF,
)

if failures:
    sys.exit("gpu pref wiring FAILED:\n  " + "\n  ".join(failures))
print("PASS checkbox, string, default and engine reader all name %s" % PREF)

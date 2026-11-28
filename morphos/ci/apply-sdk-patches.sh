#!/usr/bin/env bash
# Apply the idempotent MorphOS SDK header patches required by UXP/BlueFox.
# Usage: MORPHOS_PREFIX=/path/to/pkg morphos/ci/apply-sdk-patches.sh
set -euo pipefail

pkg="${MORPHOS_PREFIX:?set MORPHOS_PREFIX to the pkgsrc prefix containing gg/}"
gg="$pkg/gg"
[ -d "$gg" ] || { echo "ERROR: MorphOS SDK not found under $gg" >&2; exit 1; }

python3 - "$gg" <<'PY'
from pathlib import Path
import sys

gg = Path(sys.argv[1])

def patch_once(rel: str, marker: str, replacements: list[tuple[str, str]], exact_counts=None):
    p = gg / rel
    if not p.is_file():
        raise SystemExit(f"missing SDK header: {p}")
    s = p.read_text(encoding="latin-1")
    if marker in s:
        print(f"already patched: {rel}")
        return
    for idx, (old, new) in enumerate(replacements):
        count = s.count(old)
        want = exact_counts[idx] if exact_counts else 1
        if count != want:
            raise SystemExit(f"{rel}: expected {want} match(es) for patch #{idx}, found {count}")
        s = s.replace(old, new)
    p.write_text(s, encoding="latin-1")
    print(f"patched: {rel}")

# 1. exec/types.h: guard legacy GLOBAL/IMPORT/STATIC/REGISTER aliases
patch_once(
    "os-include/exec/types.h",
    "MORPHOS_PORT_NO_LEGACY_MACROS",
    [(
        "#define GLOBAL      extern\n"
        "#define IMPORT      extern\n"
        "#define STATIC      static\n"
        "#define REGISTER    register",
        "#if !defined(MORPHOS_PORT_NO_LEGACY_MACROS)\n"
        "#define GLOBAL      extern\n"
        "#define IMPORT      extern\n"
        "#define STATIC      static\n"
        "#define REGISTER    register\n"
        "#endif",
    )],
)

# 2. sys/fcntl.h: expose F_GETLK/F_SETLK/F_SETLKW constants for compile
patch_once(
    "includestd/sys/fcntl.h",
    "MORPHOS_PORT_RECORD_LOCKING",
    [(
        "#if 0 /* RECORD_LOCKING_NOT_IMPLEMENTED */",
        "#if 1 /* RECORD_LOCKING_NOT_IMPLEMENTED - MORPHOS_PORT_RECORD_LOCKING */",
    )],
    exact_counts=[2],
)

# 3. sys/select.h: function-like select() macro + opt-out to MorphOSCompat.c
patch_once(
    "includestd/sys/select.h",
    "MORPHOS_PORT_SELECT_MACRO",
    [
        (
            "#define select _static_inline_select\nstatic __inline int\nselect(",
            "/* MORPHOS_PORT_SELECT_MACRO */\nstatic __inline int\n_static_inline_select(",
        ),
        (
            "  return WaitSelect(nfds, readfds, writefds, exeptfds, timeout, NULL);\n}\n",
            "  return WaitSelect(nfds, readfds, writefds, exeptfds, timeout, NULL);\n}\n"
            "#define select(nfds, readfds, writefds, exeptfds, timeout) \\\n"
            "  _static_inline_select(nfds, readfds, writefds, exeptfds, timeout)\n",
        ),
    ],
)

patch_once(
    "includestd/sys/select.h",
    "MORPHOS_PORT_NO_SELECT_MACRO",
    [(
        "#define select(nfds, readfds, writefds, exeptfds, timeout) \\\n"
        "  _static_inline_select(nfds, readfds, writefds, exeptfds, timeout)\n",
        "#if !defined(MORPHOS_PORT_NO_SELECT_MACRO)\n"
        "#define select(nfds, readfds, writefds, exeptfds, timeout) \\\n"
        "  _static_inline_select(nfds, readfds, writefds, exeptfds, timeout)\n"
        "#else\n"
        "extern int select(int nfds, fd_set *readfds, fd_set *writefds,\n"
        "                  fd_set *exeptfds, struct timeval *timeout);\n"
        "#endif\n",
    )],
)

# 4. unistd.h: guard tell(x) macro colliding with TokenStream::tell
patch_once(
    "includestd/unistd.h",
    "MORPHOS_PORT_NO_LEGACY_MACROS",
    [(
        "#define tell(x)    lseek(x, 0L, 1)\n",
        "#if !defined(MORPHOS_PORT_NO_LEGACY_MACROS)\n"
        "#define tell(x)    lseek(x, 0L, 1)\n"
        "#endif\n",
    )],
)

# 5. inttypes.h: match GCC's long int uintptr_t/intptr_t under -Wformat
patch_once(
    "include/inttypes.h",
    "MORPHOS_PORT_NO_LEGACY_MACROS",
    [(
        "#define PRIdPTR PRId32\n"
        "#define PRIiPTR PRIi32\n"
        "#define PRIoPTR PRIo32\n"
        "#define PRIuPTR PRIu32\n"
        "#define PRIxPTR PRIx32\n"
        "#define PRIXPTR PRIX32\n",
        "#if defined(MORPHOS_PORT_NO_LEGACY_MACROS)\n"
        "#define PRIdPTR \"ld\"\n"
        "#define PRIiPTR \"li\"\n"
        "#define PRIoPTR \"lo\"\n"
        "#define PRIuPTR \"lu\"\n"
        "#define PRIxPTR \"lx\"\n"
        "#define PRIXPTR \"lX\"\n"
        "#else\n"
        "#define PRIdPTR PRId32\n"
        "#define PRIiPTR PRIi32\n"
        "#define PRIoPTR PRIo32\n"
        "#define PRIuPTR PRIu32\n"
        "#define PRIxPTR PRIx32\n"
        "#define PRIXPTR PRIX32\n"
        "#endif\n",
    )],
)
PY

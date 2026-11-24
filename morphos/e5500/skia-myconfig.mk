# Private e5500 O3NV build.
# -mlongcall was removed after the R45 relink experiment: gfx/skia links with
# direct calls (ld inserts 16-byte stubs for the few out-of-range targets), so
# the override cost 40,331 bctrl and ~475 KB of .text for nothing.
# The file is kept flag-free so older recipes that copy it still work.

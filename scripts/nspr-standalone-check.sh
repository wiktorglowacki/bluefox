#!/bin/bash
# Compile every in-tree NSPR source that the MorphOS build actually uses,
# with the same defines as config/external/nspr/pr/moz.build.  Fast
# iteration while porting NSPR; the real build is ./mach build.
set -uo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
cd "$here/platform"
# shellcheck source=../../env.sh
. "${MORPHOS_WORK:-$here/../../..}/dev/env.sh"

CFLAGS=(-c -noixemul -O2 -Wall -Wno-unused-parameter -fno-strict-aliasing
        -D_PR_PTHREADS -DHAVE_BSD_FLOCK -DMORPHOS
        -I config/external/nspr -I nsprpub/pr/include -I nsprpub/pr/include/private)

objs=$here/obj-probe
mkdir -p "$objs"

# The set the tree builds for a pthread-based unix: the common sources,
# the shared unix md files, the pthreads implementation, plus morphos.c.
srcs=$(
    grep -oE "/nsprpub/pr/src/[A-Za-z0-9_/.]+\.c" config/external/nspr/pr/moz.build | sort -u |
    grep -E '^/nsprpub/pr/src/(io|linking|malloc|memory|misc|pthreads)/|^/nsprpub/pr/src/md/prosdep\.c$|^/nsprpub/pr/src/md/unix/(unix|unix_errors|uxproces|uxrng|uxshm|uxwrap|morphos)\.c$|^/nsprpub/pr/src/threads/(prcmon|prrwlock|prtpd)\.c$' |
    grep -vE '^/nsprpub/pr/src/io/(prdir|prfile|prio|prsocket)\.c$|^/nsprpub/pr/src/misc/pripcsem\.c$'
)
fail=0
n=0
for s in $srcs; do
    src=${s#/}
    n=$((n+1))
    out=$objs/$(echo "$src" | tr '/' '_').o
    if ! ppc-morphos-gcc "${CFLAGS[@]}" -o "$out" "$src" 2>"$objs/err.log"; then
        echo "FAIL: $src"
        sed -n '1,8p' "$objs/err.log" | sed 's/^/    /'
        fail=$((fail+1))
    fi
done
echo "----"
echo "sources: $n, failed: $fail"
[ "$fail" = 0 ]

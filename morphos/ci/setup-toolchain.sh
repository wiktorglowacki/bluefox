#!/usr/bin/env bash
# Provision ppc-morphos-gcc (via NetBSD pkgsrc) and static vendor libs
# (FreeType 2.13.3 + libffi 3.1) for MorphOS cross-builds.
#
# Fetches the MorphOS SDK directly from morphos-team.net at build time; no SDK
# binaries are redistributed in git or container images.
#
# Environment:
#   MORPHOS_PREFIX   pkgsrc prefix containing gg/bin/ppc-morphos-gcc
#   MORPHOS_VENDOR   vendor root containing freetype/, libffi/, pkgconfig/
#   MAKE_JOBS        parallel jobs for pkgsrc/freetype builds (default: nproc)
set -euo pipefail

app_dir=$(cd "$(dirname "$0")/../.." && pwd)
prefix="${MORPHOS_PREFIX:?set MORPHOS_PREFIX}"
vendor="${MORPHOS_VENDOR:?set MORPHOS_VENDOR}"
jobs="${MAKE_JOBS:-$(nproc)}"

export PATH="$prefix/gg/bin:$prefix/bin:$prefix/sbin:$PATH"

# 1. Cross-compiler + MorphOS SDK via NetBSD pkgsrc
if [ ! -x "$prefix/gg/bin/ppc-morphos-gcc" ]; then
    pkgsrc_dir="${MORPHOS_PKGSRC_DIR:-$prefix/../pkgsrc}"
    if [ ! -d "$pkgsrc_dir/.git" ]; then
        echo "==> Cloning NetBSD pkgsrc (shallow)"
        git clone --depth 1 https://github.com/NetBSD/pkgsrc "$pkgsrc_dir"
    fi
    if [ ! -x "$prefix/bin/bmake" ]; then
        echo "==> Bootstrapping pkgsrc into $prefix"
        (cd "$pkgsrc_dir/bootstrap" && ./bootstrap --prefix "$prefix" \
            --unprivileged --make-jobs "$jobs")
        {
            echo ""
            echo "# MorphOS cross toolchain"
            echo "ACCEPTABLE_LICENSES+=	lha-license"
            echo "ACCEPTABLE_LICENSES+=	morphos-sdk-license"
            echo "MAKE_JOBS=		$jobs"
        } >>"$prefix/etc/mk.conf"
    fi
    echo "==> Building cross/ppc-morphos-gcc"
    (cd "$pkgsrc_dir/cross/ppc-morphos-gcc" && bmake install clean-depends clean)
fi

ppc-morphos-gcc --version | head -n 1

# 2. Idempotent SDK header patches
MORPHOS_PREFIX="$prefix" "$app_dir/morphos/ci/apply-sdk-patches.sh"

# 3. Static FreeType 2.13.3 (-noixemul)
if [ ! -f "$vendor/freetype/lib/libfreetype.a" ]; then
    ft_ver="2.13.3"
    ft_sha="0550350666d427c74daeb85d5ac7bb353acba5f76956395995311a9c6f063289"
    ft_url="https://download.savannah.gnu.org/releases/freetype/freetype-${ft_ver}.tar.xz"
    work=$(mktemp -d)
    trap 'rm -rf "$work"' EXIT
    echo "==> Building static FreeType $ft_ver"
    curl -fsSL -o "$work/freetype.tar.xz" "$ft_url"
    echo "$ft_sha  $work/freetype.tar.xz" | sha256sum -c --quiet -
    tar -xJf "$work/freetype.tar.xz" -C "$work"
    (
        cd "$work/freetype-$ft_ver"
        ./configure \
            --host=ppc-morphos \
            --enable-static --disable-shared \
            --without-zlib --without-bzip2 --without-png \
            --without-harfbuzz --without-brotli \
            CC=ppc-morphos-gcc AR=ppc-morphos-ar RANLIB=ppc-morphos-ranlib \
            CFLAGS="-O2 -noixemul"
        sed -i 's/ -pthread \\$/ \\/' builds/unix/unix-cc.mk
        sed -i 's/^LDFLAGS :=  -pthread -lpthread$/LDFLAGS :=/' builds/unix/unix-cc.mk
        make -j"$jobs"
        make install DESTDIR="$work/stage"
    )
    mkdir -p "$vendor/freetype/include" "$vendor/freetype/lib"
    cp -f "$work/stage/usr/local/include/freetype2/ft2build.h" "$vendor/freetype/include/"
    rm -rf "$vendor/freetype/include/freetype"
    cp -r "$work/stage/usr/local/include/freetype2/freetype" "$vendor/freetype/include/"
    cp -f "$work/stage/usr/local/lib/libfreetype.a" "$vendor/freetype/lib/"
    rm -rf "$work"
    trap - EXIT
fi

# 4. Static libffi 3.1 (-noixemul, from in-tree UXP snapshot)
if [ ! -f "$vendor/libffi/lib/libffi.a" ]; then
    ffi_src="$app_dir/platform/js/src/ctypes/libffi"
    work=$(mktemp -d)
    trap 'rm -rf "$work"' EXIT
    echo "==> Building static libffi 3.1"
    (
        cd "$work"
        "$ffi_src/configure" \
            --host=powerpc-unknown-amigaos \
            --prefix="$vendor/libffi" \
            --enable-static --disable-shared \
            CC=ppc-morphos-gcc AR=ppc-morphos-ar RANLIB=ppc-morphos-ranlib \
            CFLAGS="-O2 -noixemul -std=gnu89"
        make -j"$jobs"
        make install
    )
    rm -rf "$work"
    trap - EXIT
fi

# 5. Portable pkg-config shims (libffi 3.1 installs headers under lib/libffi-3.1/include)
if [ -d "$vendor/libffi/lib/libffi-3.1/include" ]; then
    mkdir -p "$vendor/libffi/include"
    cp -f "$vendor/libffi/lib/libffi-3.1/include/"*.h "$vendor/libffi/include/"
fi
mkdir -p "$vendor/pkgconfig"
cat >"$vendor/pkgconfig/libffi.pc" <<'PC'
prefix=${pcfiledir}/../libffi
exec_prefix=${prefix}
libdir=${exec_prefix}/lib
includedir=${libdir}/libffi-3.1/include

Name: libffi
Description: Foreign Function Interface library (MorphOS cross build)
Version: 3.1
Libs: -L${libdir} -lffi
Cflags: -I${includedir}
PC

cat >"$vendor/pkgconfig/freetype2.pc" <<'PC'
prefix=${pcfiledir}/../freetype
exec_prefix=${prefix}
libdir=${prefix}/lib
includedir=${prefix}/include

Name: FreeType 2
Description: FreeType 2.13.3 static (MorphOS -noixemul)
Version: 26.2.20
Libs: -L${libdir} -lfreetype
Cflags: -I${includedir}
PC

echo "==> Toolchain and vendor libraries ready under $prefix and $vendor"

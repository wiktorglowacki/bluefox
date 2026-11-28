#!/usr/bin/env bash
# Build, verify, and package a single BlueFox MorphOS CPU lane (g4 or e5500).
#
# Usage:
#   MORPHOS_PREFIX=/path/to/pkg MORPHOS_VENDOR=/path/to/vendor \
#     morphos/ci/build-and-package.sh --lane g4|e5500 --version 57.4 --out dist/
set -euo pipefail

lane=""
version=""
out_dir=""
jobs="${MAKE_JOBS:-$(nproc)}"

while [ $# -gt 0 ]; do
    case "$1" in
        --lane) lane="$2"; shift 2 ;;
        --version) version="$2"; shift 2 ;;
        --out) out_dir="$2"; shift 2 ;;
        --jobs) jobs="$2"; shift 2 ;;
        *) echo "unknown arg: $1" >&2; exit 2 ;;
    esac
done

case "$lane" in
    g4|e5500) ;;
    *) echo "usage: $0 --lane g4|e5500 --version VER --out DIR" >&2; exit 2 ;;
esac
[ -n "$version" ] || version=$(cat "$(dirname "$0")/../../basilisk/config/version.txt")
[ -n "$out_dir" ] || { echo "missing --out DIR" >&2; exit 2; }

app_dir=$(cd "$(dirname "$0")/../.." && pwd)
prefix="${MORPHOS_PREFIX:?set MORPHOS_PREFIX}"
vendor="${MORPHOS_VENDOR:?set MORPHOS_VENDOR}"
out_dir=$(realpath -m "$out_dir")
mkdir -p "$out_dir"

export PATH="$prefix/gg/bin:$prefix/bin:$prefix/sbin:$PATH"

# platform/old-configure.in resolves FreeType via $_topsrcdir/../../../vendor/freetype.
# Ensure that path points at $vendor cleanly without modifying the platform repo.
ft_expect=$(realpath -m "$app_dir/platform/../../../vendor")
if [ "$ft_expect" != "$(realpath -m "$vendor")" ] && [ ! -e "$ft_expect" ]; then
    ln -s "$(realpath -m "$vendor")" "$ft_expect"
fi

if [ "$lane" = "e5500" ]; then
    objdir="$app_dir/obj-e5500-o3nv"
    pkg_name="BlueFox-${version}-MorphOS-X5000-e5500"
    cpu_desc="X5000 / P5040 / e5500 (no AltiVec/VSX)"
    lane_flags="-noixemul -mcpu=e5500 -mtune=e5500 -m32 -mno-powerpc64 -mno-altivec -mno-vsx -DJS_CODEGEN_PPC_ISEL=1 -DJS_CODEGEN_PPC_FCFID=1 -DJS_CODEGEN_PPC_NO_MCRXR=1 -DJS_CODEGEN_PPC_CACHELINE64=1"
else
    objdir="$app_dir/obj-morphos"
    pkg_name="BlueFox-${version}-MorphOS-G4"
    cpu_desc="G4 / AltiVec (PowerMac G4/G5, PowerBook, Mac mini, iBook, Pegasos II)"
    lane_flags="-noixemul -fno-asynchronous-unwind-tables -fno-unwind-tables"
fi

prefix_map="-ffile-prefix-map=$app_dir=. -fmacro-prefix-map=$app_dir=. -ffile-prefix-map=$prefix/gg=. -fmacro-prefix-map=$prefix/gg=. -ffile-prefix-map=$objdir=. -fmacro-prefix-map=$objdir=."
mozconfig="$out_dir/mozconfig-$lane"

cat >"$mozconfig" <<EOF
mk_add_options MOZ_OBJDIR=$objdir
ac_add_options --target=powerpc-morphos
ac_add_options --enable-application=basilisk
ac_add_options --with-branding=basilisk/branding/powerfox
ac_add_options --enable-bundled-fonts
ac_add_options --enable-js-shell
ac_add_options --enable-ctypes
ac_add_options --enable-optimize="-O3 -fno-tree-vectorize -fno-unroll-loops"
export PKG_CONFIG_PATH=$vendor/pkgconfig
export CC=ppc-morphos-gcc
export CXX=ppc-morphos-g++
export CFLAGS="$lane_flags $prefix_map"
export CXXFLAGS="$lane_flags $prefix_map"
export LDFLAGS="-noixemul"
export ac_cv_header_sys_statvfs_h=no
export ac_cv_header_sys_mount_h=no
export ac_cv_search_dlopen=no
export ac_cv_func_dladdr=no
EOF

if command -v ccache >/dev/null 2>&1; then
    echo "ac_add_options --with-ccache" >>"$mozconfig"
fi

cd "$app_dir"
echo "==> Building BlueFox $version ($lane) with -j$jobs"
MOZCONFIG="$mozconfig" python3 -c \
    "import multiprocessing, runpy, sys; multiprocessing.set_start_method('fork'); sys.argv=['platform/mach', 'build', '-j$jobs']; runpy.run_path('platform/mach', run_name='__main__')"

echo "==> Staging package ($lane)"
gmake -C "$objdir/basilisk/installer" -j1 stage-package

echo "==> Packaging and verifying $pkg_name"
python3 - "$app_dir" "$objdir" "$out_dir" "$pkg_name" "$lane" "$version" "$cpu_desc" "$prefix" <<'PY'
from pathlib import Path
import hashlib
import json
import re
import shutil
import struct
import subprocess
import sys
import zipfile

app_dir, obj_dir, out_dir, pkg_name, lane, version, cpu_desc, prefix = sys.argv[1:9]
app = Path(app_dir)
obj = Path(obj_dir)
out = Path(out_dir)
gg_bin = Path(prefix) / "gg/bin"

def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()

def text_section(p: Path) -> dict:
    with p.open("rb") as f:
        hdr = f.read(52)
        assert hdr[:6] == b"\x7fELF\x01\x02", "not PPC32 big-endian ELF"
        assert struct.unpack_from(">HH", hdr, 16) == (1, 20), "not ET_REL PPC32"
        shoff = struct.unpack_from(">I", hdr, 32)[0]
        shent, shnum, shstr = struct.unpack_from(">HHH", hdr, 46)
        f.seek(shoff)
        secs = [struct.unpack(">10I", f.read(40)) for _ in range(shnum)]
        f.seek(secs[shstr][4])
        names = f.read(secs[shstr][5])
        matches = [s for s in secs if names[s[0]:].split(b"\0", 1)[0] == b".text"]
        assert len(matches) == 1, "expected single .text section"
        sec = matches[0]
        f.seek(sec[4])
        data = f.read(sec[5])
        return {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}

stage = obj / "dist/bluefox"
assert stage.is_dir(), f"missing stage directory: {stage}"

# Verify configure invariants
autoconf = (obj / "config/autoconf.mk").read_text()
jsconf = (obj / "js/src/js-confdefs.h").read_text()
mozconf = (obj / "mozilla-config.h").read_text()
assert "#define JS_CODEGEN_PPC_OSX 1" in jsconf, "PPC JIT backend missing"
assert "#define HAVE_DLADDR 1" not in mozconf, "dladdr must stay disabled on MorphOS"
if lane == "e5500":
    assert "-mcpu=e5500" in autoconf and "-mno-altivec" in autoconf and "HAVE_ALTIVEC = 1" not in autoconf
else:
    assert "-mcpu=e5500" not in autoconf

drawer_name = "BlueFox"
pkg_dir = out / drawer_name
if pkg_dir.exists():
    shutil.rmtree(pkg_dir)
shutil.copytree(stage, pkg_dir, copy_function=shutil.copy2)

# Add launcher, icon, notices & licenses
shutil.copy2(app / "morphos/scripts/RunBlueFox", pkg_dir / "RunBlueFox")
(pkg_dir / "RunBlueFox").chmod(0o755)
shutil.copy2(app / "morphos/scripts/RunBlueFox.info", pkg_dir / "RunBlueFox.info")
shutil.copy2(app / "scripts/morphos/NOTICES.txt", pkg_dir / "NOTICES.txt")
lic_dir = pkg_dir / "LICENSES"
lic_dir.mkdir(exist_ok=True)
for lic_name in ("Branding.txt", "FFmpeg-LGPL-2.1.txt", "PowerFox.txt", "ThirdParty.html"):
    shutil.copy2(app / "morphos/licenses" / lic_name, lic_dir / lic_name)

# Strip copy & verify .text invariance + MorphOS ABI markers
native = obj / "dist/bin/bluefox"
assert sha256(stage / "bluefox") == sha256(native), "staged binary differs from dist/bin/bluefox"
before_text = text_section(native)
subprocess.run(
    [str(gg_bin / "ppc-morphos-strip"), "--strip-unneeded", "--remove-section=.comment", str(pkg_dir / "bluefox")],
    check=True,
)
after_text = text_section(pkg_dir / "bluefox")
assert after_text == before_text, ".text changed after stripping"

syms = subprocess.check_output([str(gg_bin / "ppc-morphos-nm"), "-g", str(pkg_dir / "bluefox")], text=True)
assert "__abox__" in syms and "__amigappc__" in syms, "MorphOS loader markers missing"
raw_bin = (pkg_dir / "bluefox").read_bytes()
assert b"ixemul.library" not in raw_bin, "unexpected ixemul.library dependency"

app_ini = (pkg_dir / "application.ini").read_text()
plat_ini = (pkg_dir / "platform.ini").read_text()
build_id = re.search(r"^BuildID=(\d+)$", app_ini, re.M).group(1)
assert f"BuildID={build_id}" in plat_ini, "BuildID mismatch between application.ini and platform.ini"

app_sha = subprocess.check_output(["git", "-C", str(app), "rev-parse", "HEAD"], text=True).strip()
plat_sha = subprocess.check_output(["git", "-C", str(app / "platform"), "rev-parse", "HEAD"], text=True).strip()
info = {
    "version": version,
    "lane": lane,
    "targetCPU": cpu_desc,
    "buildID": build_id,
    "commits": {"application": app_sha, "platform": plat_sha},
    "browserSHA256": sha256(pkg_dir / "bluefox"),
    "browserBytes": (pkg_dir / "bluefox").stat().st_size,
    "textSection": after_text,
}
info_text = json.dumps(info, indent=2) + "\n"
for host_path in (str(app), str(obj), str(out), str(Path.home())):
    assert host_path not in info_text, f"host path leaked into BUILD-INFO.json: {host_path}"
(pkg_dir / "BUILD-INFO.json").write_text(info_text)
(pkg_dir / "README.txt").write_text(
    f"BlueFox {version} for MorphOS ({lane.upper()})\n\n"
    f"Target CPU: {cpu_desc}\n"
    f"BuildID:    {build_id}\n\n"
    "Extract into a writable drawer on MorphOS and start BlueFox from its icon\n"
    "or Execute RunBlueFox. Do not mix G4 and X5000/e5500 binaries.\n"
)

files = {p.relative_to(pkg_dir).as_posix(): p for p in pkg_dir.rglob("*") if p.is_file()}
assert not any(n.startswith("Profiles/") for n in files), "profile leaked into package"
(pkg_dir / "SHA256SUMS").write_text("".join(f"{sha256(files[n])}  {n}\n" for n in sorted(files)))
files["SHA256SUMS"] = pkg_dir / "SHA256SUMS"

# Create and verify .zip
zip_path = out / f"{pkg_name}.zip"
if zip_path.exists():
    zip_path.unlink()
with zipfile.ZipFile(zip_path, "x", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for rel, path in sorted(files.items()):
        zf.write(path, arcname=f"{drawer_name}/{rel}")
with zipfile.ZipFile(zip_path) as zf:
    assert zf.testzip() is None
    for rel, path in files.items():
        assert hashlib.sha256(zf.read(f"{drawer_name}/{rel}")).hexdigest() == sha256(path)

# Create and verify .lha (required for MorphOS release archives)
lha_path = out / f"{pkg_name}.lha"
if lha_path.exists():
    lha_path.unlink()
lha_bin = shutil.which("lha")
assert lha_bin, "lha archiver required on PATH"
subprocess.run([lha_bin, "ao5q", str(lha_path), drawer_name], cwd=str(out), check=True)
subprocess.run([lha_bin, "t", str(lha_path)], check=True, stdout=subprocess.DEVNULL)

# Write lane checksums file
sums = []
for arc in (lha_path, zip_path):
    if arc.is_file():
        sums.append(f"{sha256(arc)}  {arc.name}\n")
(out / f"{pkg_name}.sha256").write_text("".join(sums))
shutil.rmtree(pkg_dir)
print(json.dumps({"package": pkg_name, "buildID": build_id, "archives": [s.strip() for s in sums]}, indent=2))
PY

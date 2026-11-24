#!/usr/bin/env python3
"""Package an existing MorphOS build for writable, independent native testing."""
import argparse
import configparser
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile


APP = Path(__file__).resolve().parents[1]
FORBIDDEN = {"profiles", "profile", "nativecontrols", "jitprobe", "idbcursorprobe"}


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def validate_payload(tree):
    for path in tree.rglob("*"):
        if path.is_symlink() or FORBIDDEN.intersection(p.lower() for p in path.relative_to(tree).parts):
            raise ValueError("Non-distribution file: " + str(path))
    for name in ("powerfox", "omni.ja", "browser/omni.ja", "icudt78b.dat",
                 "application.ini", "platform.ini", "fonts/TwemojiMozilla.ttf"):
        if not (tree / name).is_file():
            raise ValueError("Missing runtime file: " + name)
    for name in ("chrome.manifest", "browser/chrome.manifest"):
        if (tree / name).read_bytes().strip():
            raise ValueError("Unexpected application observer manifest: " + name)


def validate_backend(header, mode):
    expected = "JS_CODEGEN_PPC_OSX" if mode == "JIT" else "JS_CODEGEN_NONE"
    opposite = "JS_CODEGEN_NONE" if mode == "JIT" else "JS_CODEGEN_PPC_OSX"
    lines = header.splitlines()
    if "#define " + expected + " 1" not in lines or "#define " + opposite + " 1" in lines:
        raise ValueError("Build backend does not match " + mode)
    return expected


def launcher(mode):
    check = (
        'If EXISTS "ENV:PF_NOJIT" NOREQ\n'
        '    Echo "PF_NOJIT disables JIT. Run UnSetEnv PF_NOJIT, then retry."\n'
        '    Quit 20\nEndIf\nUnSet PF_NOJIT\nSet PF_JIT 2\n'
        if mode == "JIT" else 'Set PF_NOJIT 1\nSet PF_JIT 0\n'
    )
    return (
        '; From the extracted drawer: Execute RunPowerFox\nFailAt 5\n'
        'If NOT EXISTS "powerfox" NOREQ\n'
        '    Echo "CD to the extracted PowerFox drawer first. See README.txt."\n'
        '    Quit 20\nEndIf\n' + check +
        'If NOT EXISTS "Profiles" NOREQ\n    MakeDir "Profiles"\nEndIf\n'
        'If NOT EXISTS "Profiles/Testing" NOREQ\n'
        '    MakeDir "Profiles/Testing"\nEndIf\n'
        '"powerfox" -no-remote -profile "PROGDIR:Profiles/Testing"\n'
    )


def create_zip(tree, destination):
    files = sorted(path for path in tree.rglob("*") if path.is_file())
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for path in files:
            archive.write(path, tree.name + "/" + path.relative_to(tree).as_posix())
    with zipfile.ZipFile(destination) as archive:
        expected = {tree.name + "/" + path.relative_to(tree).as_posix(): sha256(path) for path in files}
        actual = {name: hashlib.sha256(archive.read(name)).hexdigest() for name in archive.namelist()}
        if actual != expected:
            raise ValueError("Archive content verification failed")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", required=True, choices=("JIT", "NoJIT"))
    parser.add_argument("--objdir", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    objdir = args.objdir.resolve()
    source = objdir / "dist/powerfox"
    validate_payload(source)
    backend = validate_backend((objdir / "js/src/js-confdefs.h").read_text(), args.mode)
    revisions = {}
    for label, repository in (("application", APP), ("platform", APP / "platform")):
        if subprocess.check_output(["git", "status", "--porcelain"], cwd=repository):
            raise ValueError("Commit source changes before packaging: " + str(repository))
        revisions[label] = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repository, text=True).strip()
    config = configparser.ConfigParser()
    config.read(source / "application.ini")
    build_id = config["App"]["BuildID"]
    name = "PowerFox-MorphOS-" + args.mode + "-" + revisions["platform"][:9]
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    if (output / name).exists() or (output / (name + ".zip")).exists():
        raise FileExistsError("Refusing to replace an existing test distribution: " + name)
    license_html = objdir / "dist/bin/chrome/toolkit/content/global/license.html"
    if 'id="twemoji"' not in license_html.read_text():
        raise ValueError("Built license page is missing bundled emoji attribution")
    with tempfile.TemporaryDirectory(prefix=".morphos-package-", dir=output) as directory:
        tree = Path(directory) / name
        shutil.copytree(source, tree)
        strip = APP.parents[1] / "toolchain/.pkg/gg/bin/ppc-morphos-strip"
        subprocess.run([str(strip), "--strip-unneeded", "--remove-section=.comment", str(tree / "powerfox")], check=True)
        with (tree / "powerfox").open("rb") as executable:
            if executable.read(6) != b"\x7fELF\x01\x02":
                raise ValueError("Expected a 32-bit big-endian native executable")
        docs = APP / "scripts/morphos"
        (tree / "README.txt").write_text((docs / "README.txt.in").read_text().format(
            MODE=args.mode, BUILD_ID=build_id, APPLICATION_COMMIT=revisions["application"],
            PLATFORM_COMMIT=revisions["platform"], BACKEND=backend))
        shutil.copy2(docs / "NOTICES.txt", tree / "NOTICES.txt")
        licenses = tree / "LICENSES"
        licenses.mkdir()
        for source_file, target in ((APP / "LICENSE", "PowerFox.txt"),
                                    (APP / "basilisk/branding/powerfox/LICENSE", "Branding.txt"),
                                    (APP / "platform/media/ffvpx/COPYING.LGPLv2.1", "FFmpeg-LGPL-2.1.txt"),
                                    (license_html, "ThirdParty.html")):
            shutil.copy2(source_file, licenses / target)
        (tree / "RunPowerFox").write_text(launcher(args.mode))
        (tree / "RunPowerFox").chmod(0o755)
        info = {"mode": args.mode, "backend": backend, "buildID": build_id,
                "commits": revisions, "browserSHA256": sha256(tree / "powerfox"),
                "fontSHA256": sha256(tree / "fonts/TwemojiMozilla.ttf"),
                "profile": "PROGDIR:Profiles/Testing", "experimentalArena": False}
        (tree / "BUILD-INFO.json").write_text(json.dumps(info, indent=2) + "\n")
        manifest = "".join(sha256(path) + "  " + path.relative_to(tree).as_posix() + "\n"
                           for path in sorted(tree.rglob("*")) if path.is_file())
        (tree / "SHA256SUMS").write_text(manifest)
        archive = Path(directory) / (name + ".zip")
        create_zip(tree, archive)
        digest = sha256(archive)
        shutil.move(str(tree), output / name)
        shutil.move(str(archive), output / archive.name)
        (output / (archive.name + ".sha256")).write_text(digest + "  " + archive.name + "\n")
        print(json.dumps({"archive": str(output / archive.name), "sha256": digest,
                          "bytes": (output / archive.name).stat().st_size, **info}))


if __name__ == "__main__":
    main()

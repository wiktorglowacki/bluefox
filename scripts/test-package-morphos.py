#!/usr/bin/env python3
"""Small packaging checks: wrong backend, injected profile and exact ZIP bytes."""
import importlib.util
from pathlib import Path
import tempfile
import zipfile

spec = importlib.util.spec_from_file_location("package_morphos", Path(__file__).with_name("package-morphos-tests.py"))
package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(package)

assert package.validate_backend("#define JS_CODEGEN_PPC_OSX 1\n", "JIT") == "JS_CODEGEN_PPC_OSX"
assert package.validate_backend("#define JS_CODEGEN_NONE 1\n", "NoJIT") == "JS_CODEGEN_NONE"
for mode, header in (("JIT", "#define JS_CODEGEN_NONE 1"), ("NoJIT", "#define JS_CODEGEN_PPC_OSX 1"),
                     ("NoJIT", "#define JS_CODEGEN_NONE 10")):
    try:
        package.validate_backend(header, mode)
    except ValueError:
        pass
    else:
        raise AssertionError("Wrong backend accepted")

for mode in ("JIT", "NoJIT"):
    script = package.launcher(mode)
    commands = "\n".join(line for line in script.splitlines() if not line.strip().startswith("Echo "))
    assert "SetEnv " not in commands and "UnSetEnv " not in commands
    assert '"powerfox" -no-remote -profile "PROGDIR:Profiles/Testing"' in script
    assert not any(line.lstrip().startswith("Run ") for line in script.splitlines())

with tempfile.TemporaryDirectory() as directory:
    tree = Path(directory) / "PowerFox-test"
    tree.mkdir()
    for name in ("powerfox", "omni.ja", "browser/omni.ja", "icudt78b.dat", "application.ini",
                 "platform.ini", "fonts/TwemojiMozilla.ttf", "chrome.manifest", "browser/chrome.manifest"):
        path = tree / name
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(b"" if name.endswith("manifest") else bytes(range(256)))
    package.validate_payload(tree)
    injected = tree / "Profiles"
    injected.mkdir()
    try:
        package.validate_payload(tree)
    except ValueError:
        pass
    else:
        raise AssertionError("Shipped user profile accepted")
    injected.rmdir()
    injected.symlink_to(tree / "browser", target_is_directory=True)
    try:
        package.validate_payload(tree)
    except ValueError:
        pass
    else:
        raise AssertionError("Symlink accepted")
    injected.unlink()
    archive = Path(directory) / "test.zip"
    package.create_zip(tree, archive)
    with zipfile.ZipFile(archive) as reader:
        reader.extractall(Path(directory) / "extracted")
    for path in tree.rglob("*"):
        if path.is_file():
            assert path.read_bytes() == (Path(directory) / "extracted" / tree.name / path.relative_to(tree)).read_bytes()
print("PASS: backend selection, clean payload, local launcher, ZIP round trip")

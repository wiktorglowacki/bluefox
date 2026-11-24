#!/usr/bin/env python3
"""Package the two existing, staged MorphOS CPU builds; never overwrite a release."""
from pathlib import Path
import argparse
import hashlib
import json
import re
import shutil
import struct
import subprocess
import time
import zipfile

APP = Path(__file__).resolve().parents[2]
WORKSPACE = APP.parents[2]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('output', type=Path, help='New release directory beneath the workspace')
args = parser.parse_args()
OUT = args.output.resolve()
assert OUT.is_relative_to(WORKSPACE) and not OUT.exists()
DONOR = WORKSPACE / 'dev/releases/2026-10-28-thread-audio/PowerFox-MorphOS-JIT-66db3c83d.zip'
DONOR_SHA = 'bbbb9900102e07e7568b0b6f4c1a2d60b88c63380b9dd589aa4deddeea8361c9'
SCAFFOLD = ['NOTICES.txt', 'LICENSES/Branding.txt',
            'LICENSES/FFmpeg-LGPL-2.1.txt', 'LICENSES/PowerFox.txt', 'LICENSES/ThirdParty.html']

def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def git(path, *argv):
    return subprocess.check_output(['git', '-C', str(path), *argv], text=True).strip()

def text_section(path):
    with path.open('rb') as stream:
        header = stream.read(52)
        assert header[:6] == b'\x7fELF\x01\x02'
        assert struct.unpack_from('>HH', header, 16) == (1, 20)  # ET_REL / PPC32
        offset = struct.unpack_from('>I', header, 32)[0]
        entry, count, names = struct.unpack_from('>HHH', header, 46)
        assert entry == 40 and 0 < names < count and offset + count * entry <= path.stat().st_size
        stream.seek(offset)
        sections = [struct.unpack('>10I', stream.read(40)) for _ in range(count)]
        stream.seek(sections[names][4])
        strings = stream.read(sections[names][5])
        matches = [s for s in sections if strings[s[0]:].split(b'\0', 1)[0] == b'.text']
        assert len(matches) == 1 and any(s[1] in (4, 9) for s in sections)
        section = matches[0]
        stream.seek(section[4])
        data = stream.read(section[5])
        assert len(data) == section[5]
        return {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}

assert sha(DONOR) == DONOR_SHA
commits = {'application': git(APP, 'rev-parse', 'HEAD'),
           'platform': git(APP / 'platform', 'rev-parse', 'HEAD')}
assert git(APP, 'rev-parse', 'HEAD:platform') == commits['platform']
assert not git(APP, 'status', '--porcelain')
assert not git(APP / 'platform', 'status', '--porcelain')
OUT.mkdir()
records = {}
with zipfile.ZipFile(DONOR) as donor:
    prefix = DONOR.stem + '/'
    for lane, objname, cpu in [('x5000', 'obj-e5500-o3nv', 'e5500/P5040; no AltiVec/VSX; not G4'),
                              ('qemu', 'obj-morphos', 'current mac99/G4 VM; AltiVec-capable runtime dispatch')]:
        start = time.monotonic()
        obj = APP / objname
        stage = obj / 'dist/bluefox'
        staged = {p.relative_to(stage).as_posix(): p for p in stage.rglob('*') if p.is_file()}
        assert len(staged) == 33 and all(not p.is_symlink() for p in staged.values())
        config = (obj / 'config/autoconf.mk').read_text()
        jsconfig = (obj / 'js/src/js-confdefs.h').read_text()
        assert '#define JS_CODEGEN_PPC_OSX 1' in jsconfig
        assert '#define HAVE_THREAD_TLS_KEYWORD 1' in jsconfig and '#define HAVE_DLOPEN' not in jsconfig
        flags = {key: re.search(r'^' + key + r' = (.*)$', config, re.M).group(1)
                 for key in ['OS_CFLAGS', 'OS_CXXFLAGS', 'MOZ_OPTIMIZE_FLAGS']}
        if lane == 'x5000':
            assert '-mcpu=e5500' in flags['OS_CFLAGS'] and '-mno-altivec' in flags['OS_CFLAGS']
            assert '-mno-vsx' in flags['OS_CFLAGS'] and 'HAVE_ALTIVEC = 1' not in config
            assert flags['MOZ_OPTIMIZE_FLAGS'] == '-O3 -fno-tree-vectorize -fno-unroll-loops'
        else:
            assert '-mcpu=e5500' not in flags['OS_CFLAGS'] and 'HAVE_ALTIVEC = 1' in config
        name = 'BlueFox-' + ('X5000-e5500' if lane == 'x5000' else 'QEMU-G4') + '-JIT-' + commits['platform'][:10]
        package = OUT / name
        shutil.copytree(stage, package, copy_function=shutil.copy2)
        for relative in SCAFFOLD:
            member = donor.getinfo(prefix + relative)
            path = package / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(donor.read(member))
            path.chmod((member.external_attr >> 16) & 0o777)
        # 57.3: the launcher runs bluefox; it comes from dev/scripts, not the donor.
        shutil.copy2(WORKSPACE / 'dev/scripts/RunBlueFox', package / 'RunBlueFox')
        (package / 'RunBlueFox').chmod(0o755)
        native = obj / 'dist/bin/bluefox'
        assert sha(stage / 'bluefox') == sha(native), 'staged binary differs from built binary'
        before = text_section(native)
        subprocess.run([str(WORKSPACE / 'dev/scripts/strip-powerfox.sh'), str(package / 'bluefox')], check=True, stdout=subprocess.PIPE)
        assert text_section(package / 'bluefox') == before
        symbols = subprocess.check_output([str(WORKSPACE / 'dev/toolchain/.pkg/gg/bin/ppc-morphos-nm'), '-g', str(package / 'bluefox')], text=True)
        assert '__abox__' in symbols and '__amigappc__' in symbols
        build_id = re.search(r'^BuildID=(\d+)$', (package / 'application.ini').read_text(), re.M).group(1)
        assert 'BuildID=' + build_id in (package / 'platform.ini').read_text()
        native_sha = sha(package / 'bluefox')
        validation = 'Build and package checks pass; this exact package has not been runtime-tested'
        info = {'mode': 'JIT', 'backend': 'JS_CODEGEN_PPC_OSX', 'commits': commits,
                'buildID': build_id, 'targetCPU': cpu, 'compilerFlags': flags,
                'browserSHA256': native_sha, 'browserBytes': (package / 'bluefox').stat().st_size,
                'textSection': before, 'profile': 'PROGDIR:Profiles/Testing',
                'nativeValidation': validation, 'source': 'Committed application and platform revisions recorded above',
                'staticScaffoldArchiveSHA256': DONOR_SHA, 'runtimeAssets': 'Fresh standard stage-package output',
                'jitPolicy': 'Existing Baseline and Ion defaults; CPU capability is independent of JIT/NONE',
                'symbolFile': str(native.relative_to(WORKSPACE))}
        (package / 'BUILD-INFO.json').write_text(json.dumps(info, indent=2) + '\n')
        (package / 'README.txt').write_text('BlueFox MorphOS - ' + lane.upper() + '\n\nCPU: ' + cpu + '\n'
            'X5000 uses e5500 O3NV flags; QEMU uses the G4-compatible CPU lane.\n'
            'Both use the PPC JIT. Exact flags and source/native hashes: BUILD-INFO.json.\n\n'
            'Extract into a NEW writable drawer. CD there, then Execute RunBlueFox.\n'
            'Each drawer uses its own PROGDIR:Profiles/Testing; no RAM: profile.\n'
            'Do not copy the e5500 executable into the G4 package.\n\n' + validation + '.\n'
            'Physical speed, sustained music and live YouTube remain unverified.\n'
            'These packages do not claim to solve reCAPTCHA, WebGL or Wasm.\n')
        files = {p.relative_to(package).as_posix(): p for p in package.rglob('*') if p.is_file()}
        assert len(files) == 41 and not any(n.startswith('Profiles/') for n in files)
        (package / 'SHA256SUMS').write_text(''.join(sha(files[n]) + '  ' + n + '\n' for n in sorted(files)))
        files['SHA256SUMS'] = package / 'SHA256SUMS'
        archive = OUT / (name + '.zip')
        with zipfile.ZipFile(archive, 'x', zipfile.ZIP_DEFLATED, compresslevel=6) as bundle:
            for relative, path in sorted(files.items()):
                bundle.write(path, arcname=name + '/' + relative)
        with zipfile.ZipFile(archive) as bundle:
            assert bundle.testzip() is None and len(bundle.namelist()) == len(set(bundle.namelist())) == 42
            for relative, path in files.items():
                member = bundle.getinfo(name + '/' + relative)
                assert hashlib.sha256(bundle.read(member)).hexdigest() == sha(path)
                assert ((member.external_attr >> 16) & 0o777) == path.stat().st_mode & 0o777
        records[lane] = {'archive': str(archive), 'archiveSHA256': sha(archive), 'archiveBytes': archive.stat().st_size,
                         'package': str(package), 'fileCount': 42, 'manifestEntries': 41,
                         'seconds': time.monotonic() - start, 'build': info}
(OUT / 'packages.json').write_text(json.dumps(records, indent=2) + '\n')
print(json.dumps(records, indent=2))

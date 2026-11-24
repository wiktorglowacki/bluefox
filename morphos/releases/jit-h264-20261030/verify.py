#!/usr/bin/env python3
"""Verify saved package receipts and optionally actual ZIP files; no hardware."""
from pathlib import Path
import argparse,hashlib,json,zipfile
D=Path(__file__).resolve().parent
arg=argparse.ArgumentParser();arg.add_argument('--archives',type=Path);args=arg.parse_args()
m=json.loads((D/'MANIFEST.json').read_text());files={str(p.relative_to(D)) for p in D.rglob('*') if p.is_file() and p.name!='MANIFEST.json' and '__pycache__' not in p.parts};assert files==set(m)
for n,v in m.items():
 b=(D/n).read_bytes();assert len(b)==v['bytes'] and hashlib.sha256(b).hexdigest()==v['sha256'],n
j=json.loads((D/'packages.json').read_text());assert set(j)=={'x5000','qemu'}
expected={'x5000':('pfx-x5000-jit-h264-20261030.zip','08b687b694bd6542e5ef448d5fda128fa8e5b46e53df15d747686b338f8f06df','19446fef7a8cc9a72784d466925d2061e2af41633a5426aa19dd35b620f8340b'),'qemu':('pfx-qemu-jit-h264-20261030.zip','2fe380a6b505b6d2a068b3db0513788fab8fc66e6704973dad8cbe8c641a72f4','c5052c6e6d9e74cebd8e45b0d4252c3ffa0064283c06cff6dbcf38784824ffb0')}
for lane,(name,archive_hash,native_hash) in expected.items():
 p=j[lane];b=p['build'];assert p['archiveSHA256']==archive_hash and b['browserSHA256']==native_hash and p['fileCount']==42 and p['manifestEntries']==41
 assert b['commits']=={'application':'fe18cda35b4f229db11ea6ac384943275951d392','platform':'8dda29ef327b87f152075f300e56959fa099f02c'}
 assert b['mode']=='JIT' and b['backend']=='JS_CODEGEN_PPC_OSX' and b['profile']=='PROGDIR:Profiles/Testing'
 assert 'has not been independently run' in b['nativeValidation']
 assert 'Your build was successful!' in (D/('build-'+('e5500' if lane=='x5000' else 'g4')+'-host.log')).read_text()
 assert 'Leaving directory' in (D/('stage-'+('e5500' if lane=='x5000' else 'g4')+'.log')).read_text()
 if lane=='x5000':assert '-mcpu=e5500' in b['compilerFlags']['OS_CFLAGS'] and '-mno-altivec' in b['compilerFlags']['OS_CFLAGS'] and '-mno-vsx' in b['compilerFlags']['OS_CFLAGS']
 if args.archives:
  f=args.archives/name;assert f.stat().st_size==p['archiveBytes']
  with f.open('rb') as stream:assert hashlib.file_digest(stream,'sha256').hexdigest()==archive_hash
  with zipfile.ZipFile(f) as z:
   ns=z.namelist();assert len(ns)==len(set(ns))==42 and z.testzip() is None
   root=ns[0].split('/')[0]+'/';assert all(x.startswith(root) for x in ns)
   assert hashlib.sha256(z.read(root+'powerfox')).hexdigest()==native_hash
   launcher=z.read(root+'RunPowerFox').decode();assert 'Set PF_JIT 2' in launcher and 'PROGDIR:Profiles/Testing' in launcher and not any(x.startswith(root+'Profiles/') for x in ns)
   manifest=z.read(root+'SHA256SUMS').decode().splitlines();assert len(manifest)==41
   seen=set()
   for line in manifest:
    digest,relative=line.split('  ',1);assert relative not in seen and root+relative in ns;seen.add(relative);assert hashlib.sha256(z.read(root+relative)).hexdigest()==digest
   assert len(seen)==len(ns)-1
print('PASS saved package receipts'+(' and exact ZIP contents/CRC' if args.archives else '')+'; this package replay does not execute a native binary')

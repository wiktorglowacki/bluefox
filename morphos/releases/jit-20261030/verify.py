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
expected={'x5000':('pfx-x5000-jit-20261030.zip','ac0e2dbce568e7c3d85251da15f9741c7ca2e5e6c9f79b415aa6ef7a16a00291','488a7ab1d007b454e8a56ff0fdc92f40838f4aaa7316c93a17124ce31ef54414'),'qemu':('pfx-qemu-jit-20261030.zip','cdc88877433b8389e84cc0c78956cd2f0b1d3a2b5eae89bb26b09cee963a3471','9b4972e763fd31778e6edb5732748bdc956a8b70064099c23df9811b2b7e20d5')}
for lane,(name,archive_hash,native_hash) in expected.items():
 p=j[lane];b=p['build'];assert p['archiveSHA256']==archive_hash and b['browserSHA256']==native_hash and p['fileCount']==42 and p['manifestEntries']==41
 assert b['commits']=={'application':'2010fa07fd8a79f5ffb0411448799fa0410c7806','platform':'86d8a5b286a3c50bf46f68b59564ab3b03e76444'}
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
print('PASS saved package receipts'+(' and exact ZIP contents/CRC' if args.archives else '')+'; exact native execution not claimed')

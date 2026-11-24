#!/usr/bin/env python3
"""Replay compact published observations, optionally the original full readers."""
from pathlib import Path
import argparse,hashlib,json,subprocess,sys
N=Path(__file__).resolve().parent;A=N.parents[2]
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--raw',type=Path);args=p.parse_args()
def pin(p):return {'bytes':p.stat().st_size,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
def load(p):return json.loads(p.read_text())
for f,v in load(N/'PINS.json').items():assert pin(N/f)==v,f
sources=load(N/'SOURCE-PINS.json')
for f,v in sources['existingOracles'].items():assert pin(A/f)==v,f
result=load(N/'FINAL-RESULT.json');native=result['nativeSHA256'];assert native=='a3fea4c5ce7ce4479d4ee19c2047b2c08c92337e1252008b1b5b779456078b16'
assert result['releaseZIP']['sha256']=='471297e0fd083efebe513b51c9239483669d8993de9d168b8218c4e9d47db0ad'
for role in ('canvas','visible'):
 closed=load(N/'raw'/(role+'-closed-proof.json'))
 assert all(closed[k]==0 for k in ('qemuRC','controllerRC','guardRC','nativeRC'))
 assert all(closed[k]is True for k in ('imagesIdle','donorMetadataUnchanged','nativeCompletionMarkerObserved','guardCancelled'))
 assert load(N/'raw'/(role+'-leaf-host-bound.json'))['state']=='cancelled'
 assert (N/'raw'/(role+'-browser.exit')).read_text().strip()=='browser rc=0'
 assert (N/'raw'/(role+'-cohort.exit')).read_text().strip()=='SKIA-BROWSER-RETURN rc=0'
 ident=load(N/'raw'/(role+'-build-identities.json'));stage=ident['stage']
 assert sum(f.startswith('package/')for f in stage)==45 and stage['package/powerfox']['sha256']==native
 assert stage['batch']==pin(N/'raw'/(role+'-batch')) and 'Set PF_JIT 2' in (N/'raw'/(role+'-batch')).read_text()
 assert stage['user.js']==pin(N/'raw'/(role+'-user.js'))
 vm=load(N/'raw'/(role+'-vm-identity.json'));assert(vm['cpu'],vm['network'],vm['audio'])==('G4','none','none')
canvas=load(N/'raw/canvas-result.json');assert canvas['pass']and canvas['reason']is None and canvas['failures']==0
assert(canvas['count'],canvas['bytesCompared'],canvas['animationFrameCallbacks'])==(12,36864,2)
assert canvas['backend']==dict(canvasPreference='skia',acceleratedPreference=False,layerManagerType='Basic')
labels=['full-point','full-linear','integer-translation','cropped-source','global-alpha','fractional-position','scale-transform','opaque-source','integer-clip','self-source','held-source-snapshot','held-target-snapshot']
assert[c['name']for c in canvas['cases']]==labels
expected=load(A/'morphos/experiments/skia-whole-image/browser-smoke/expected-hashes.json')
for c in canvas['cases']:
 assert c['pass']is True and c['bytes']==3072
 if c['name']in expected:assert c['hash']==expected[c['name']]
old=load(A/'morphos/experiments/ram-cairo-upload/vm/visible/color-samples.json');actual=load(N/'raw/visible-color-samples.json');assert len(actual)==len(old)==3
for x,y in zip(actual,old):
 assert x['phase']==y['phase'] and set(x['samples'])==set(y['samples'])
 for name,r in x['samples'].items():assert r['point']==y['samples'][name]['point'] and r['actual']==r['expected']==y['samples'][name]['expected'] and r['pass']is True
for name in ['resize-initial','resize-shrink','resize-grow','popup']:
 c=load(N/'raw'/(name+'-capture.json'));assert c['actualRC']==0 and json.loads(c['argv'][-1])==dict(action='shot',name=name)
v=result['actualVisualReview'];assert v['viewportText']==[[900,603],[708,447],[1116,727]]and v['clickCountText']==[0,1,3]and v['finalInputText']=='resizepass'and v['popupReadable']and v['popupCleanSurroundingFrame']
if args.raw:
 for name,image in result['images'].items():assert pin(args.raw/'visible-native/native-r1'/(name+'.ppm'))==image['PPM'],name
 for f,v in sources['privateReaders'].items():assert pin(args.raw/f)==v,f
 subprocess.run([sys.executable,str(args.raw/'review-full-run.py'),'native-r1'],check=True)
 subprocess.run([sys.executable,str(args.raw/'visible-native/review-visible.py'),'native-r1'],check=True)
print('PASS compact exact-native Canvas12/36864B/eight hashes, visible12 recorded RGB points, identities/native0/closures/four capture receipts; omitted images/payload need --raw; manual visual observations remain explicit')

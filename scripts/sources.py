"""Read-only integrity check of all three source trees, including untracked sources.
Only digests are stored locally. Never index credentials or database contents.
"""
from pathlib import Path
import hashlib, json, os, sys
root = Path(__file__).resolve().parent.parent
snapshot = root / 'artifacts/source-hashes.json'
ignored = set('.git node_modules .android-user .gradle-local .gradle-cache .gradle .kotlin .playwright-cli .demo-tools artifacts dist test-results build .vite .cache .idea playwright-report'.split())
digest={}
for project in ['PhysioManager','physio-manager-platform','CustomerAutomation']:
    for folder,children,files in os.walk(root.parent/project):
        children[:]=[c for c in children if c not in ignored and not Path(folder,c).is_symlink()]
        for name in files:
            p=Path(folder,name)
            if p.is_symlink():continue
            key=p.relative_to(root.parent).as_posix()
            if name.startswith('.env') or '.db' in name or name.endswith(('.log','.jks','.keystore','.pem','.key')):
                digest[key]=[p.stat().st_size,p.stat().st_mtime_ns]
            else:
                with p.open('rb') as data:digest[key]=hashlib.file_digest(data,'sha256').hexdigest()
print('Source tree files checked:',len(digest))
if '--capture' in sys.argv:
    with snapshot.open('x') as file: json.dump(digest,file,sort_keys=True)
else:
    expected=json.loads(snapshot.read_text())
    changed=[k for k in expected.keys()|digest.keys() if expected.get(k)!=digest.get(k)]
    if changed:
        print('Differences:',len(changed),sorted(changed)[:12])
        sys.exit(1)
    print('No changes detected.')

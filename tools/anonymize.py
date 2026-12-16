"""Replace individual farmer and lessor names with stable codes (ชาวไร่ #n, ผู้ให้เช่า #n).

Usage: python3 tools/anonymize.py <raw_dir>
<raw_dir> holds the original data/ and cut/ folders (kept outside the repo).
Writes the anonymized copies into this repo's data/ and cut/.
The same name always gets the same code across all files, so counts and grouping stay correct.
Company names and staff/group-leader names are kept.
"""
import csv, io, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = Path(sys.argv[1]).resolve()
ORG = re.compile(r'บริษัท|ไร่บริษัท|ห้าง|MLFN|จำกัด|รัฐ|โรงงาน', re.I)
maps = {'farmer': {}, 'lessor': {}}
LABEL = {'farmer': 'ชาวไร่', 'lessor': 'ผู้ให้เช่า'}

def code(kind, name):
    if name is None:
        return None
    s = re.sub(r'\s+', ' ', str(name)).strip()
    if s in ('', '-', '—') or ORG.search(s):
        return name
    m = maps[kind]
    if s not in m:
        m[s] = f'{LABEL[kind]} #{len(m) + 1:04d}'
    return m[s]

CSV_FILES = ['harvest/plots-2627-joined-v6.csv', 'export/plots.csv', 'plant_all/abc.csv',
             'plant_all/pending.csv', 'plant_all/missing.csv', 'plant/changes.csv']

def do_csv(rel):
    text = (RAW / 'data' / rel).read_text(encoding='utf-8')
    rows = list(csv.reader(io.StringIO(text)))
    i = rows[0].index('farmer')
    for r in rows[1:]:
        if len(r) > i:
            r[i] = code('farmer', r[i] or None) or ''
    out = io.StringIO()
    csv.writer(out, lineterminator='\n').writerows(rows)
    s = out.getvalue()
    if not text.endswith('\n'):
        s = s.rstrip('\n')
    (ROOT / 'data' / rel).write_text(s, encoding='utf-8')

def do_json(src, dst, fn):
    d = json.loads(src.read_text(encoding='utf-8'))
    fn(d)
    dst.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')

def lease(d):
    for r in d:
        r['farmer'] = code('farmer', r.get('farmer'))
        r['lessor'] = code('lessor', r.get('lessor'))

def plots(d):
    for p in d:
        p['fm'] = code('farmer', p.get('fm'))

def seed(d):
    for p in d.get('unmatched', []):
        if 'fm' in p:
            p['fm'] = code('farmer', p['fm'])

for rel in CSV_FILES:
    do_csv(rel)
do_json(RAW / 'data/lease/lease_plots.json', ROOT / 'data/lease/lease_plots.json', lease)
do_json(RAW / 'cut/plots.json', ROOT / 'cut/plots.json', plots)
do_json(RAW / 'cut/seed.json', ROOT / 'cut/seed.json', seed)
print({k: len(v) for k, v in maps.items()})

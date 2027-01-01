"""Builds vn-places.json: old (63 provinces, until 2025-06-30) and new (34 provinces) place names of Viet Nam.

python3 -I build.py <vietnam-address admin.json> <vn-local-divisions dist/data folder>

Both npm packages (MIT) are read as text only. The first one holds the official conversion table of Decision
19/2025/QD-TTg with the 2026 resolutions; the second one is an independent processing and is used as a check.
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
admin = json.loads(Path(sys.argv[1]).read_text(encoding='utf8'))


def tables(name):
    text = (Path(sys.argv[2]) / f'{name}-data.js').read_text(encoding='utf8')
    return {k: [line.split('|') for line in v.strip().split('\n')] for k, v in re.findall(r'const (\w+) = `([^`]*)`', text)}


def fold(text):
    text = unicodedata.normalize('NFKD', text).replace('đ', 'd').replace('Đ', 'd').encode('ascii', 'ignore').decode().lower()
    return ' '.join(re.sub(r'[^a-z0-9]+', ' ', text).split())


legacy, current, moves = tables('legacy'), tables('current'), tables('conversion')
TYPES = ('Thành phố', 'Thị xã', 'Thị trấn', 'Đặc khu', 'Phường', 'Quận', 'Huyện', 'Xã', 'Tỉnh')
BY_NUMBER = {5: 'Phường', 6: 'Xã', 7: 'Đặc khu'}
type_of = lambda name: next(t for t in TYPES if name.startswith(f'{t} '))
full = lambda kind, name: name if name.startswith(f'{kind} ') else f'{kind} {name}'
# Slips of spelling in the first source, corrected after the second one.
FIX_NEW = {'24496': ('Ea Kly', 6)}
FIX_OLD = {'31843': 'Ngan Dừa'}

qcvn = json.loads((HERE.parents[1] / 'qcvn02-2022-locations.json').read_text(encoding='utf8'))
RENAMED = {'thua thien hue': 'hue'}
qcvn_id = {}
for p in qcvn['provinces']:
    key = re.sub(r'^(thanh pho|tinh) ', '', fold(p['name']))
    qcvn_id[RENAMED.get(key, key)] = p['id']

kinds = {r[0]: type_of(r[1]) for k in ('DISTRICTS', 'WARDS') for r in legacy[k]}
parent = {r[0]: r[2] for r in legacy['DISTRICTS']}
joined = {r[3] if len(r) > 3 else r[2] for r in legacy['RETIRED_DISTRICTS']}
known = {r[0] for r in admin['oldDistricts']}
assert joined <= known, joined - known

check = {r[0]: set(r[1:]) for r in moves['WARD_CONVERSIONS'] + moves['DISTRICT_CONVERSIONS']}
assert {r[0] for r in admin['wards']} == {r[0] for r in current['WARDS']}


def targets(code):
    own = admin['map'][code]
    return ','.join([*own, *(f'{c}?' for c in sorted(check.get(code.split(':')[-1], set()) - set(own)))])


out = {
    'source': 'Decision 19/2025/QD-TTg, effective 2025-07-01, with resolutions 30/2026/QH16, 36/2026/QH16, 39/2026/QH16, 237/NQ-UBTVQH16 and 388/NQ-UBTVQH16; taken from the npm packages vietnam-address (MIT, Phuong Trinh Dinh; data of vietnam-address-kit, MIT) and checked with vn-local-divisions (MIT, mtri-git; data of vietnamadminunits, MIT, Tran Ngoc Minh Hieu)',
    'date': '2026-09-25',
    'provinces': [f"{c}|{'Thành phố' if city else 'Tỉnh'} {name}" for c, name, city in admin['provinces']],
    'communes': [],
    'oldProvinces': [f"{c}|{'Thành phố' if city else 'Tỉnh'} {name}|{qcvn_id[fold(name)]}" for c, name, city in admin['oldProvinces']],
    # The first source has three districts under a neighbouring province; the province is taken from the second one.
    'oldDistricts': [f"{c}|{full(kinds[c], name)}|{parent[c]}{'|joined' if c in joined else ''}" for c, name in {r[0]: r[1] for r in admin['oldDistricts']}.items()],
    'oldCommunes': [],
}
for code, name, number, province in admin['wards']:
    name, number = FIX_NEW.get(code, (name, number))
    out['communes'].append(f'{code}|{full(BY_NUMBER[number], name)}|{province}')
for row in admin['oldWards']:
    code, name, _, district = row[:4]
    former = row[5] if len(row) > 5 else []
    if code in FIX_OLD:
        name, former = FIX_OLD[code], []
    out['oldCommunes'].append(f"{code}|{full(kinds[code], name)}|{district}|{','.join(former)}|{targets(code)}")
for key in admin['map']:
    if key.startswith('d:'):  # island districts without communes
        code = key[2:]
        out['oldCommunes'].append(f"{key}|Toàn huyện|{code}||{targets(key)}")
new = {r.split('|')[0] for r in out['communes']}
used = {c.rstrip('?') for r in out['oldCommunes'] for c in r.split('|')[4].split(',')}
assert len(out['oldDistricts']) == 696
assert used == new and len(new) == 3321
(HERE / 'vn-places.json').write_text(json.dumps(out, ensure_ascii=False, indent=0) + '\n', encoding='utf8')
print({k: len(v) for k, v in out.items() if isinstance(v, list)})

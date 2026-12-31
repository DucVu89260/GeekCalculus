"""Writes frontend/vue/tests/fixtures/sap-portal.json: connector replies of the synthetic portal for the workspace tests."""
import json
from pathlib import Path
from sap_portal_fixture import COMBOS, FRAMES
from test_sap_v2_inventory import run

if __name__ == '__main__':
    model = r'C:\Fixtures\Portal.sdb'
    data = {'model': run('model'), 'inventory': run('inventory'), 'combinations': run('combinations'),
            'snapshot': run('snapshot', {'frames': list(FRAMES), 'expected_model': model, 'groups': ['sections', 'materials', 'geometry', 'assignments', 'design_overwrites']}),
            'forces': run('extract', {'frames': list(FRAMES), 'output_cases': [{'name': n, 'kind': 'combination'} for n in COMBOS]})}
    def slim(value):
        # API trace fields are not used by the workspace; the fixture keeps only values and status.
        if isinstance(value, dict): return {k: slim(v) for k, v in value.items() if k not in ('source', 'signature', 'reference', 'field_units', 'code', 'return_code', 'coverage', 'name_en', 'description')}
        if isinstance(value, list): return [slim(v) for v in value]
        return round(value, 9) if isinstance(value, float) else value
    for m in data['snapshot']['members']: m['data']['design_overwrites'] = [o for o in m['data']['design_overwrites'] if o['item'] in (18, 19, 20)]
    target = Path(__file__).resolve().parents[2]/'frontend/vue/tests/fixtures/sap-portal.json'
    target.write_text(json.dumps(slim(data), ensure_ascii=False, separators=(',', ':'))+'\n')
    print(target, target.stat().st_size)

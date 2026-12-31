"""Frame list and synthetic portal used by the design workspace."""
import pytest
from fastapi.testclient import TestClient
from sap_portal_fixture import FRAMES, PortalModel, PortalRuntime, portal
from structural_engine.member_forces.dotnet import ConnectionSettings
from structural_engine.member_forces.sap2000 import SapError
from structural_engine.sap2000_v2.connector import create_app
from structural_engine.sap2000_v2.contract import API_PREFIX
from structural_engine.sap2000_v2.worker import execute


def run(operation, payload=None, model=None):
    return execute(operation, ConnectionSettings(pid=45678), payload, opener=lambda s: portal(model), runtime_factory=PortalRuntime)


def test_lists_every_frame_with_section_ends_and_supports():
    model = PortalModel(); result = run('inventory', model=model)
    assert [f['frame'] for f in result['frames']] == list(FRAMES)
    column = result['frames'][0]
    assert (column['section'], column['point_i'], column['point_j'], column['length_m']) == ('SC1', 'A', 'B', 8.)
    assert result['points']['B']['xyz'] == [0., 0., 8.] and result['points']['A']['restraint'] == [True]*6
    assert result['sections']['SC1'] == {'type': 'nonprismatic', 'label': 'Nonprismatic Section', 'components': ['H400x250', 'H700x250']}
    assert result['sections']['T200']['type'] == 'tee' and result['sections']['BOX200']['type'] == 'tube'
    assert result['selected'] == ['1', '3'] and model.units == 9


def test_missing_support_data_is_reported_and_units_return_after_an_error():
    model = PortalModel(); model.PointObj.GetRestraint = lambda p: ([], 1)
    assert run('inventory', model=model)['points']['A']['restraint'] is None
    model.FrameObj.GetSection = lambda name: ('', '', 1)
    with pytest.raises(SapError): run('inventory', model=model)
    assert model.units == 9


def test_endpoint_needs_the_token():
    client = TestClient(create_app('x'*32, operation_runner=lambda command, *_: {'operation': command}))
    assert client.get(API_PREFIX+'/frames').status_code == 401
    assert client.get(API_PREFIX+'/frames', headers={'Authorization': 'Bearer '+'x'*32}).json() == {'operation': 'inventory'}


def test_portal_fixture_supplies_snapshot_forces_and_combinations():
    snapshot = run('snapshot', {'frames': list(FRAMES), 'expected_model': r'C:\Fixtures\Portal.sdb', 'groups': ['sections', 'materials', 'geometry', 'assignments', 'design_overwrites']})
    assert snapshot['sections']['SC1']['segments'][0]['end_section'] == 'H700x250'
    assert snapshot['members'][0]['data']['materials']['effective_material'] == 'SteelA'
    forces = run('extract', {'frames': ['1'], 'output_cases': [{'name': 'LRFD2', 'kind': 'combination'}, {'name': 'ENV', 'kind': 'combination'}]})
    assert [r['station'] for r in forces['rows'] if r['output_case'] == 'LRFD2'].count(5.) == 2
    assert {r['concurrency'] for r in forces['rows'] if r['output_case'] == 'ENV'} == {'nonconcurrent'}
    methods = {c['name']: c['method'] for c in run('combinations')['data']}
    assert methods['LRFD3'] == 'LRFD' and methods['ASD2'] == 'ASD'


def test_null_frames_unreadable_sections_and_empty_selection_do_not_stop_the_list():
    model = PortalModel(); section, kind = model.FrameObj.GetSection, model.PropFrame.GetTypeOAPI
    model.FrameObj.GetSection = lambda name: ('None', '', 0) if name == '8' else section(name)
    def typed(name):
        assert name != 'None', 'SAP2000 has no type for the null property'
        return (0, 1) if name == 'PA1' else kind(name)
    model.PropFrame.GetTypeOAPI = typed
    model.SelectObj.GetSelected = lambda: (0, None, None, 1)
    result = run('inventory', model=model)
    assert result['skipped'] == [{'frame': '8', 'section': 'None', 'reason': 'no_section'}, {'frame': '5', 'section': 'PA1', 'reason': 'unreadable_section'}]
    assert [f['frame'] for f in result['frames']] == [f for f in FRAMES if f not in ('5', '8')]
    assert 'return code 1' in result['sections']['PA1']['error'] and result['selected'] == []


def test_failed_calls_name_the_api_call():
    import pytest
    from structural_engine.member_forces.dotnet import api_result
    from structural_engine.member_forces.sap2000 import SapError, outputs
    assert outputs(api_result(('a', 0), 'PropFrame.X()'), 1) == ('a',)
    with pytest.raises(SapError, match=r"PropFrame.GetTypeOAPI\('None'\) failed \(return code 1\)"):
        outputs(api_result((0, 1), "PropFrame.GetTypeOAPI('None')"), 1)
    with pytest.raises(SapError, match='returned 2 values, expected 4'):
        outputs(api_result((0, 0), 'X'), 3)

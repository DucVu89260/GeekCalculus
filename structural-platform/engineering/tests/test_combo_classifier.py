"""ASCE 7-10 recognition: expected methods are written by hand from the printed combinations."""
import json
import pytest
from fastapi.testclient import TestClient
from sap_v2_fixtures import FixtureRuntime, SteelModel, gateway
from structural_engine.member_forces.sap2000 import ExtractionRequest, Sap2000, SapError
from structural_engine.sap2000_v2.combo_classifier import Resolver, classify, classify_all, matches, name_method
from structural_engine.sap2000_v2.connector import create_app
from structural_engine.sap2000_v2.contract import API_PREFIX
from structural_engine.sap2000_v2.reader import SteelReader
from structural_engine.sap2000_v2.reflection import block
from structural_engine.sap2000_v2.registry import GETTERS

TYPES = {'D': 1, 'SDL': 2, 'L': 3, 'Lr': 11, 'S': 7, 'W': 6, 'WY': 6, 'E': 5, 'EY': 5, 'H': 20, 'T': 10, 'N': 12, 'X': 8}


def model(combos, cases=None, **extra):
    """combos: name -> {load: factor} or a full definition."""
    base = {k: {'type': 1, 'subtype': 0, 'loads': [['Load', k, 1.]]} for k in TYPES}
    full = {name: (value if 'components' in value else
                   {'type': 0, 'note': '', 'components': [['case', k, f] for k, f in value.items()]})
            for name, value in combos.items()}
    return {'combos': full, 'cases': {**base, **(cases or {})}, 'patterns': TYPES, **extra}


def one(factors, name='C1', **extra):
    return next(i for i in classify_all(model({name: factors}, **extra))['data'] if i['name'] == name)


def linear(*components, kind=0):
    return {'type': kind, 'note': '', 'components': [list(c) for c in components]}


@pytest.mark.parametrize('factors', [
    {'D': 1.4}, {'D': 1.4, 'SDL': 1.4},
    {'D': 1.2, 'L': 1.6}, {'D': 1.2, 'L': 1.6, 'Lr': .5}, {'D': 1.2, 'L': 1.6, 'S': .5},
    {'D': 1.2, 'Lr': 1.6, 'L': 1.}, {'D': 1.2, 'S': 1.6, 'L': .5}, {'D': 1.2, 'S': 1.6, 'W': -.5},
    {'D': 1.2, 'W': 1., 'L': 1., 'Lr': .5}, {'D': 1.2, 'W': -1., 'L': .5, 'S': .5},
    {'D': 1.2, 'E': 1., 'L': 1., 'S': .2}, {'D': .9, 'W': 1.}, {'D': .9, 'E': -1.},
    {'D': 1.4, 'E': 1.3, 'L': .5}, {'D': .7, 'E': 1.3}, {'D': 1.4, 'E': 3., 'L': .5},
    {'D': 1.2, 'E': 1., 'EY': .3, 'L': .5}, {'D': .9, 'W': 1., 'H': 1.6}, {'D': 1.2, 'L': 1.6, 'N': .002},
])
def test_strength_combinations(factors):
    assert one(factors)['method'] == 'LRFD'


@pytest.mark.parametrize('factors', [
    {'D': 1., 'L': .75, 'Lr': .75}, {'D': 1., 'L': .75, 'S': .75}, {'D': 1., 'W': .6}, {'D': 1., 'E': .7},
    {'D': 1., 'L': .75, 'W': .45, 'S': .75}, {'D': 1., 'L': .75, 'E': .525, 'S': .75}, {'D': 1., 'L': .75, 'E': .53},
    {'D': .6, 'W': .6, 'H': .6}, {'D': 1., 'W': .6, 'H': 1.}, {'D': .6, 'W': -.6}, {'D': .6, 'E': .7}, {'D': 1.14, 'E': .91}, {'D': .46, 'E': .91},
    {'D': 1.105, 'E': 1.575, 'L': .75, 'S': .75}, {'D': 1., 'E': .7, 'EY': .21},
])
def test_allowable_stress_combinations(factors):
    assert one(factors)['method'] == 'ASD'


@pytest.mark.parametrize('factors', [{'D': 1.}, {'D': 1., 'L': 1.}, {'D': 1., 'S': 1.}])
def test_sets_shared_by_asd_and_service_need_evidence(factors):
    assert one(factors)['method'] == 'REVIEW'
    assert one(factors, 'ASD-1')['method'] == 'ASD'
    assert one(factors, 'SLS1')['method'] == 'SERVICE'
    assert one(factors, strength=['C1'], provision='ASD')['method'] == 'ASD'
    assert one(factors, strength=['C1'], provision='LRFD')['method'] == 'REVIEW'
    assert one(factors, deflection=['C1'], provision='ASD')['method'] == 'SERVICE'
    assert one(factors, strength=['C1'], deflection=['C1'], provision='ASD')['method'] == 'REVIEW'
    assert one(factors, 'ASD-1', deflection=['ASD-1'])['method'] == 'REVIEW'
    assert one(factors, 'LRFD1')['method'] == 'REVIEW'


@pytest.mark.parametrize('factors', [
    {'W': 1.}, {'D': 1.2, 'L': 1.2}, {'D': 1.2, 'SDL': 1.4, 'L': 1.6}, {'D': 1.35, 'L': 1.5}, {'D': 1.2, 'X': 1.6},
    {'D': 1.2, 'L': 1.6, 'Lr': .5, 'S': .5}, {'D': 1.2, 'W': 1., 'E': 1.}, {'D': 1.3, 'L': 1.6},
    {'D': 1.2, 'L': 1.6, 'H': 1.}, {'D': .9, 'W': 1., 'H': 1.2}, {'D': 1., 'L': .75, 'S': .75, 'H': .75}, {'D': 1., 'W': .6, 'H': .8},
    {'D': 1.2, 'L': .5, 'W': .5, 'S': 1.6}, {'D': 1.2, 'E': 1., 'EY': .5}, {'D': -1.2, 'L': 1.6}, {'D': 1., 'L': 1., 'W': 1.},
])
def test_unmatched_sets_are_never_guessed(factors):
    item = one(factors)
    assert item['method'] == 'REVIEW' and item['reasons']


ALL, OLD, NEW = ['7-10', '7-16', '7-22'], ['7-10', '7-16'], ['7-22']


@pytest.mark.parametrize('factors, method, editions', [
    # Sets without snow are printed identically in the three editions.
    ({'D': 1.4}, 'LRFD', ALL), ({'D': 1.2, 'L': 1.6, 'Lr': .5}, 'LRFD', ALL), ({'D': 1.2, 'W': 1., 'L': .5, 'Lr': .5}, 'LRFD', ALL),
    ({'D': .9, 'W': 1.}, 'LRFD', ALL), ({'D': 1., 'W': .6}, 'ASD', ALL), ({'D': .6, 'W': .6}, 'ASD', ALL), ({'D': .6, 'E': .7}, 'ASD', ALL),
    ({'D': 1., 'L': .75, 'W': .45, 'Lr': .75}, 'ASD', ALL), ({'D': 1., 'L': .75, 'E': .525}, 'ASD', ALL),
    ({'D': 1.2, 'L': 1.6, 'S': .5}, 'LRFD', OLD), ({'D': 1.2, 'S': 1.6, 'L': 1.}, 'LRFD', OLD), ({'D': 1.2, 'E': 1., 'L': .5, 'S': .2}, 'LRFD', OLD),
    ({'D': 1., 'L': .75, 'S': .75}, 'ASD', OLD), ({'D': 1., 'L': .75, 'E': .525, 'S': .75}, 'ASD', OLD),
    # ICC EC-85122 part 1, slides 62-64
    ({'D': 1.2, 'L': 1.6, 'S': .3}, 'LRFD', NEW), ({'D': 1.2, 'S': 1., 'L': 1.}, 'LRFD', NEW), ({'D': 1.2, 'S': 1., 'W': .5}, 'LRFD', NEW),
    ({'D': 1.2, 'W': 1., 'L': 1., 'S': .3}, 'LRFD', NEW), ({'D': 1.2, 'E': 1., 'L': 1., 'S': .15}, 'LRFD', NEW),
    ({'D': 1., 'S': .7}, 'ASD', NEW), ({'D': 1., 'L': .75, 'S': .525}, 'ASD', NEW), ({'D': 1., 'L': .75, 'W': .45, 'S': .525}, 'ASD', NEW),
    ({'D': 1., 'L': .75, 'E': .525, 'S': .1}, 'ASD', NEW),
    # Roof live load with 0.525E is in 7-10 section 12.4.2.3 only.
    ({'D': 1.1, 'L': .75, 'E': .525, 'Lr': .75}, 'ASD', ['7-10']),
])
def test_editions_are_reported_only_as_far_as_the_factors_prove(factors, method, editions):
    item = one(factors)
    assert item['method'] == method and item['editions'][method] == editions


def test_snow_factors_of_different_editions_do_not_mix_in_one_set():
    for factors in ({'D': 1.2, 'L': 1.6, 'S': 1.}, {'D': 1.2, 'S': .3, 'L': 1.2}, {'D': 1., 'L': .75, 'E': .525, 'S': .7}):
        assert one(factors)['method'] == 'REVIEW'
    combos = {'A': {'D': 1.2, 'L': 1.6, 'S': .5}, 'B': {'D': 1.2, 'L': 1.6, 'S': .3}, 'ENV': linear(('combination', 'A', 1.), ('combination', 'B', 1.), kind=1)}
    result = classify_all(model(combos))
    env = next(i for i in result['data'] if i['name'] == 'ENV')
    assert env['method'] == 'LRFD' and env['editions'] == {'LRFD': []}
    assert result['wind_patterns'] == ['W', 'WY']


def test_reason_names_the_clause_of_each_edition():
    assert one({'D': 1.2, 'L': 1.6})['reasons'][0]['en'] == 'Factors match ASCE 7-10 2.3.2-2; 7-16/7-22 2.3.1-2'


def test_name_conflicting_with_factors_needs_review():
    item = one({'D': 1.2, 'L': 1.6}, 'ASD-3')
    assert item['method'] == 'REVIEW' and item['suggested'] == 'ASD' and 'LRFD' in item['reasons'][0]['en']
    assert one({'D': 1., 'W': .6}, 'SLS-W')['method'] == 'REVIEW'
    assert name_method('ULS12') == 'LRFD' and name_method('COMBASD') is None and name_method('ASD', 'LRFD') is None


def test_seismic_set_shared_by_two_methods_is_ambiguous():
    # (1.2+0.2SDS)D + 1.75E and (1.0+0.14SDS)D + 0.7(2.5)E overlap.
    assert set(matches({'D': 1.3, 'E': 1.75})) == {'LRFD', 'ASD'}
    assert one({'D': 1.3, 'E': 1.75})['method'] == 'REVIEW'
    assert one({'D': 1.3, 'E': 1.75}, 'LRFD9')['method'] == 'LRFD'


def test_direct_analysis_case_at_factor_one_uses_its_own_loads():
    cases = {'NL1': {'type': 2, 'subtype': 1, 'initial': '', 'loads': [['Load', 'D', 1.2], ['Load', 'L', 1.6]]},
             'NL2': {'type': 2, 'subtype': 1, 'initial': 'NL0', 'loads': [['Load', 'W', 1.]]},
             'NL0': {'type': 2, 'subtype': 1, 'initial': 'None', 'loads': [['Load', 'D', .9]]},
             'A16': {'type': 2, 'subtype': 1, 'initial': '', 'loads': [['Load', 'D', 1.6], ['Load', 'L', 1.2], ['Load', 'S', 1.2]]}}
    data = {i['name']: i for i in classify_all(model({
        'C1': linear(('case', 'NL1', 1.)), 'C2': linear(('case', 'NL2', 1.)),
        'C3': linear(('case', 'A16', 1.)), 'C4': linear(('case', 'A16', .625))}, cases))['data']}
    assert data['C1']['method'] == 'LRFD' and data['C2']['method'] == 'LRFD'
    assert data['C3']['method'] == 'REVIEW' and data['C3']['amplified_asd'] and data['C3']['suggested'] is None
    assert data['C4']['method'] == 'ASD'


def test_linear_initial_case_adds_stiffness_not_loads():
    cases = {'P': {'type': 1, 'subtype': 0, 'initial': 'NL0', 'loads': [['Load', 'D', 1.]]}}
    assert one(linear(('case', 'P', 1.4)), cases=cases)['method'] == 'LRFD'


def test_nested_envelope_and_spectrum():
    cases = {'RSX': {'type': 4, 'subtype': 0}, 'RSY': {'type': 4, 'subtype': 0}}
    data = {i['name']: i for i in classify_all(model({
        'G': linear(('case', 'D', 1.), ('case', 'SDL', 1.)), 'NEST': linear(('combination', 'G', 1.2), ('case', 'L', 1.6)),
        'WENV': linear(('case', 'W', 1.), ('case', 'WY', -1.), kind=1),
        'LENV': linear(('combination', 'NEST', 1.), ('combination', 'WL', 1.), kind=1),
        'WL': linear(('combination', 'G', .9), ('combination', 'WENV', 1.)),
        'MIX': linear(('combination', 'NEST', 1.), ('combination', 'AW', 1.), kind=1), 'AW': {**linear(('case', 'D', 1.), ('case', 'W', .6))},
        'SR': linear(('case', 'RSX', 1.), ('case', 'RSY', 1.), kind=3), 'QE': linear(('case', 'D', 1.4), ('combination', 'SR', 1.), ('case', 'L', .5)),
        'BADSR': linear(('case', 'D', 1.2), ('case', 'L', 1.6), kind=3), 'RNG': linear(('case', 'D', 1.4), kind=4),
    }, cases))['data']}
    assert data['NEST']['method'] == 'LRFD' and not data['NEST']['envelope']
    assert data['WL']['method'] == data['LENV']['method'] == 'LRFD' and data['WL']['envelope'] and data['LENV']['envelope']
    assert data['MIX']['method'] == 'REVIEW'
    assert data['QE']['method'] == 'LRFD' and not data['QE']['envelope']
    assert data['BADSR']['method'] == data['RNG']['method'] == data['WENV']['method'] == 'REVIEW'


@pytest.mark.parametrize('case', [
    None, {'type': None, 'error': True}, {'type': 9, 'subtype': 0}, {'type': 16, 'subtype': 0}, {'type': 1, 'loads': None},
    {'type': 2, 'subtype': 2, 'initial': '', 'loads': []}, {'type': 2, 'subtype': 1, 'initial': None, 'loads': [['Load', 'D', 1.4]]},
    {'type': 2, 'subtype': 1, 'initial': 'Q', 'loads': [['Load', 'D', 1.4]]}, {'type': 1, 'loads': [['Accel', 'UX', 1.]]},
    {'type': 1, 'loads': [['Load', 'missing', 1.4]]}, {'type': 2, 'subtype': 1, 'initial': 'gone', 'loads': [['Load', 'D', 1.4]]},
])
def test_unreadable_or_unsupported_case_is_review(case):
    item = one(linear(('case', 'Q', 1.)), cases={'Q': case} if case else {})
    assert item['method'] == 'REVIEW' and set(item['reasons'][0]) == {'vi', 'en'}


@pytest.mark.parametrize('initial', [None, {'type': None, 'error': True}, {'type': 17, 'subtype': 0}, {'type': 1, 'loads': []},
                                     {'type': 2, 'subtype': 1, 'initial': '', 'loads': None}])
def test_unknown_inherited_loads_are_never_ignored(initial):
    cases = {'NL': {'type': 2, 'subtype': 1, 'initial': 'I0', 'loads': [['Load', 'D', 1.2], ['Load', 'L', 1.6]]}, **({'I0': initial} if initial else {})}
    assert one(linear(('case', 'NL', 1.)), cases=cases)['method'] == 'REVIEW'


def test_unread_design_list_is_not_evidence():
    for lists in ({'strength': None, 'deflection': ['C1']}, {'strength': ['C1'], 'deflection': None}):
        assert one({'D': 1.}, provision='ASD', **lists)['method'] == 'REVIEW'
    assert one({'D': 1.}, 'ASD-1', strength=None, deflection=None)['method'] == 'ASD'


def test_definition_reports_whether_every_load_was_read():
    assert one({'D': 1.2, 'L': 1.6})['complete'] and one({'D': 1.35, 'L': 1.5})['complete']
    unread = {'MS': {'type': 13, 'subtype': 0}, 'NOLOADS': {'type': 1, 'subtype': 0, 'loads': None}}
    for case in (*unread, 'gone'):
        assert one(linear(('case', case, 1.)), cases=unread)['complete'] is False


def test_combo_cycles_and_zero_factor():
    data = classify_all(model({'A': linear(('combination', 'B', 1.)), 'B': linear(('combination', 'A', 1.)),
                               'Z': linear(('case', 'D', 1.4), ('case', 'missing', 0.)), 'NONE': linear(('case', 'D', 0.))}))
    assert data['counts'] == {'LRFD': 1, 'ASD': 0, 'SERVICE': 0, 'REVIEW': 3}


def test_fingerprint_changes_with_definition_not_with_note():
    first = one({'D': 1.2, 'L': 1.6})['fingerprint']
    assert one({'D': 1.2, 'L': 1.6})['fingerprint'] == first != one({'D': 1.2, 'L': 1.})['fingerprint']
    changed = model({'C1': {'D': 1.2, 'L': 1.6}}); changed['patterns'] = {**TYPES, 'L': 6}
    assert classify('C1', Resolver(changed['combos'], changed['cases'], changed['patterns']))['fingerprint'] != first


class ComboRuntime(FixtureRuntime):
    failed = ()

    def read(self, key, **inputs):
        name = inputs.get('Name')
        self.model.v2_calls.append((key, inputs, self.model.units))
        if (key, name) in self.failed:
            return block('unavailable', GETTERS[key].path, code=1, reason='fixture')
        data = {
            'combo_components': {'ULS': {'NumberItems': 2, 'CNameType': [0, 0], 'CName': ['DEAD', 'NL'], 'SF': [1.2, 1.]},
                                 'ENV': {'NumberItems': 1, 'CNameType': [0], 'CName': ['DEAD'], 'SF': [1.]}}.get(name),
            'combo_note': {'Note': 'ASD' if name == 'ENV' else ''}, 'combo_type': {'ComboType': 0},
            'case_type': {'CaseType': 2 if name == 'NL' else 1, 'SubType': 1},
            'linear_loads': {'NumberLoads': 1, 'LoadType': ['Load'], 'LoadName': ['D'], 'SF': [1.]},
            'nonlinear_loads': {'NumberLoads': 1, 'LoadType': ['Load'], 'LoadName': ['L'], 'SF': [1.6]},
            'nonlinear_initial': {'InitialCase': ''}, 'pattern_type': {'MyType': {'D': 1, 'L': 3}.get(name)},
            'combo_auto_generate': {'AutoGenerate': False}, 'preference': {'Value': 1.},
        }.get(key)
        return super().read(key, **inputs) if data is None else block('ok', GETTERS[key].path, data=data, code=0, signature=[])


def test_reader_classifies_without_touching_sap_state():
    sap_model = SteelModel(); before = (sap_model.units, dict(sap_model.case_selected), dict(sap_model.combo_selected))
    with gateway(sap_model) as sap:
        result = SteelReader(sap, ComboRuntime(sap_model)).load_combinations()
    found = {i['name']: i for i in result['data']}
    assert found['ULS']['method'] == 'LRFD' and found['ULS']['factors'] == [{'D': 1.2, 'L': 1.6}]
    assert found['ENV']['method'] == 'ASD' and result['design_method'] == 'LRFD' and result['auto_generate'] is False
    assert (sap_model.units, sap_model.case_selected, sap_model.combo_selected) == before
    json.dumps(result, allow_nan=False)


@pytest.mark.parametrize('failure', [('combo_components', 'ULS'), ('case_type', 'NL'), ('nonlinear_loads', 'NL'),
                                     ('nonlinear_initial', 'NL'), ('pattern_type', 'L'), ('combo_type', 'ULS')])
def test_failed_getter_affects_only_its_combination(failure):
    class Broken(ComboRuntime):
        failed = (failure,)
    sap_model = SteelModel()
    with gateway(sap_model) as sap:
        found = {i['name']: i['method'] for i in SteelReader(sap, Broken(sap_model)).load_combinations()['data']}
    assert found == {'ULS': 'REVIEW', 'ENV': 'ASD'}


def test_other_design_code_does_not_read_aisc_preference():
    sap_model = SteelModel(); sap_model.design_code = 'AISC 360-16'
    with gateway(sap_model) as sap:
        assert SteelReader(sap, ComboRuntime(sap_model)).load_combinations()['design_method'] is None
    assert not any(key == 'preference' for key, _, _ in sap_model.v2_calls)


def test_endpoint_requires_token():
    client = TestClient(create_app('x'*32, operation_runner=lambda op, *_: {'operation': op}))
    assert client.get(API_PREFIX+'/load-combinations').status_code == 401
    assert client.get(API_PREFIX+'/load-combinations', headers={'Authorization': 'Bearer '+'x'*32}).json() == {'operation': 'combinations'}


def _request(**extra):
    return ExtractionRequest(output_cases=[{'name': 'ULS', 'kind': 'combination'}], frames=['F1'], **extra)


def test_ends_only_keeps_original_vectors_per_step_and_both_sides_of_a_joint():
    sap_model = SteelModel()
    station, step = [.2, 2., 2., 3.8, .2, 3.8, 3.8], ['Max']*4+['Min']*3
    force = [float(i) for i in range(7)]
    sap_model.Results.FrameForce = lambda frame, _: (7, [frame]*7, station, ['e']*7, station, ['ULS']*7, step, [0.]*7, *[force]*6, 0)
    rows = Sap2000(sap_model).extract(_request(stations='ends')).rows
    assert [(r.station, r.step_type, r.P, r.M3) for r in rows] == [
        (.2, 'Max', 0., 0.), (3.8, 'Max', 3., 3.), (.2, 'Min', 4., 4.), (3.8, 'Min', 5., 5.), (3.8, 'Min', 6., 6.)]
    assert len(Sap2000(sap_model).extract(_request()).rows) == 7 and sap_model.units == 9


def test_row_limit_counts_returned_rows_and_restores_state():
    sap_model = SteelModel(); size = 60000; empty = set()

    def force(frame, _):
        name = next(n for n, v in {**sap_model.case_selected, **sap_model.combo_selected}.items() if v)
        if name in empty:
            return (0, *[None]*13, 0)
        return (size, [frame]*size, [i/size for i in range(size)], ['e']*size, [0.]*size, [name]*size, ['']*size, [0.]*size, *[[1.]*size]*6, 0)
    sap_model.Results.FrameForce = force
    both = [{'name': 'ULS', 'kind': 'combination'}, {'name': 'DEAD', 'kind': 'case'}]
    with pytest.raises(SapError, match='exceeds 100000 rows'):
        Sap2000(sap_model).extract(ExtractionRequest(output_cases=both, frames=['F1']))
    assert sap_model.units == 9 and sap_model.combo_selected['ENV'] is True
    assert len(Sap2000(sap_model).extract(ExtractionRequest(output_cases=both, frames=['F1'], stations='ends')).rows) == 4
    empty.add('DEAD')  # an output without results must not count towards the limit
    assert len(Sap2000(sap_model).extract(ExtractionRequest(output_cases=both, frames=['F1'])).rows) == size


def test_connection_export_records_method_only_when_given():
    from structural_engine.member_forces.models import ExportRequest
    from structural_engine.member_forces.processing import connection_export
    data = Sap2000(SteelModel()).extract(_request(stations='ends'))
    assert connection_export(ExportRequest(dataset=data, design_method='ASD'))['design_method'] == 'ASD'
    assert 'design_method' not in connection_export(ExportRequest(dataset=data))
    assert 'design_method' in connection_export(ExportRequest(dataset=data, design_method='LRFD', format='csv')).splitlines()[0]

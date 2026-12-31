"""Synthetic portal frame: columns, rafters, parapet, canopy, box column and brace, sections named by prefix."""
from contextlib import contextmanager
from types import SimpleNamespace
from structural_engine.member_forces.sap2000 import Sap2000
from structural_engine.sap2000_v2.reflection import block
from structural_engine.sap2000_v2.registry import GETTERS
from sap_v2_fixtures import FixtureRuntime
from test_sap2000_connector import CaseNames, FakeModel, Names

TYPES = {1: 'I', 2: 'BOX', 3: 'T', 4: 'PIPE', 99: 'Variable'}
POINTS = {'A': (0., 0., 0.), 'B': (0., 0., 8.), 'C': (12., 0., 9.2), 'D': (24., 0., 8.), 'E': (24., 0., 0.),
          'F': (12., 0., 0.), 'P': (0., 0., 9.5), 'Q': (0., 0., 5.), 'K': (-2.5, 0., 5.)}
FIXED, PINNED = [True]*6, [True]*3+[False]*3
SUPPORTS = {'A': FIXED, 'E': FIXED, 'F': PINNED}
# frame: section, I, J, interior mesh stations
FRAMES = {'1': ('SC1', 'A', 'B', [5.]), '2': ('SC1', 'E', 'D', []), '3': ('RF1', 'C', 'B', []), '4': ('RF1', 'C', 'D', []),
          '5': ('PA1', 'B', 'P', []), '6': ('CN1', 'Q', 'K', []), '7': ('C1', 'F', 'C', []), '8': ('BR1', 'A', 'D', [])}
I = lambda h, b, tf, tw: ('I', dict(T3=h, T2=b, Tf=tf, Tw=tw, T2b=b, Tfb=tf))
PRISMATIC = {'H400x250': I(.4, .25, .014, .008), 'H700x250': I(.7, .25, .014, .008), 'H600x200': I(.6, .2, .012, .008),
             'H350x200': I(.35, .2, .012, .008), 'H200x150': I(.2, .15, .009, .006), 'BOX200': ('BOX', dict(T3=.2, T2=.2, Tf=.008, Tw=.008)),
             'T200': ('T', dict(T3=.2, T2=.2, Tf=.012, Tw=.008)), 'BR1': ('PIPE', dict(T3=.1143, Tw=.006))}
NONPRISMATIC = {'SC1': [('H400x250', 'H700x250', 1.)], 'RF1': [('H350x200', 'H350x200', 1.), ('H350x200', 'H600x200', 1.)],
                'PA1': [('H200x150', 'H200x150', 1.)], 'CN1': [('T200', 'T200', 1.)], 'C1': [('BOX200', 'BOX200', 1.)]}
CASES = {'DEAD': 1, 'ROOF': 11, 'WIND': 6}
COMBOS = {'LRFD1': {'DEAD': 1.4}, 'LRFD2': {'DEAD': 1.2, 'ROOF': 1.6}, 'LRFD3': {'DEAD': .9, 'WIND': 1.},
          'ASD1': {'DEAD': 1., 'ROOF': 1.}, 'ASD2': {'DEAD': .6, 'WIND': .6}, 'ENV': {'LRFD2': 1., 'LRFD3': 1.}}
# P, V2 at I, M3 at I, uniform load on 2, all per case (kN, kN·m, kN/m)
ACTIONS = {'1': (-60., 25., 90., 0.), '2': (-60., -25., -90., 0.), '3': (-22., 4., 40., -1.15), '4': (-22., 4., 40., -1.15),
           '5': (-2., 3., 4., 1.), '6': (0., -5., -6., -1.5), '7': (-80., 0., 0., 0.), '8': (15., 0., 0., 0.)}
SCALE = {'DEAD': 1., 'ROOF': 1.3, 'WIND': -1.6}


def length(frame):
    _, i, j, _ = FRAMES[frame]
    return sum((a-b)**2 for a, b in zip(POINTS[i], POINTS[j]))**.5


def factor(name):
    return SCALE[name] if name in SCALE else sum(f*factor(child) for child, f in COMBOS[name].items())


class PortalModel(FakeModel):
    def __init__(self):
        super().__init__()
        self.design_code, self.design_available, self.fail_key, self.v2_calls = 'AISC 360-10', False, None, []
        self.case_selected, self.combo_selected = dict.fromkeys(CASES, False), dict.fromkeys(COMBOS, False)
        self.FrameObj = Names(list(FRAMES))
        self.FrameObj.GetSection = lambda name: (FRAMES[name][0], '', 0)
        self.FrameObj.GetPoints = lambda name: (*FRAMES[name][1:3], 0)
        k = lambda: 1. if self.units == 6 else 1000.
        self.PointObj = SimpleNamespace(GetCoordCartesian=lambda p, csys: (*(v*k() for v in POINTS[p]), 0),
                                        GetRestraint=lambda p: (SUPPORTS.get(p, [False]*6), 0))
        code = lambda name: 99 if name in NONPRISMATIC else next(c for c, t in TYPES.items() if t == PRISMATIC[name][0])
        def nonprismatic(name):
            parts = NONPRISMATIC[name]; n = len(parts)
            return (n, [p[0] for p in parts], [p[1] for p in parts], [p[2] for p in parts], [1]*n, [2]*n, [1]*n, 0, '', '', 0)
        self.PropFrame = SimpleNamespace(GetTypeOAPI=lambda name: (code(name), 0), GetNonPrismatic=nonprismatic)
        self.LoadCases, self.RespCombo = CaseNames(list(CASES)), Names(list(COMBOS))
        self.RespCombo.GetTypeOAPI = lambda name: (1 if name == 'ENV' else 0, 0)
        def case_list(name):
            parts = COMBOS[name]
            return (len(parts), [1 if c in COMBOS else 0 for c in parts], list(parts), list(parts.values()), 0)
        self.RespCombo.GetCaseList = case_list
        self.Analyze = SimpleNamespace(GetCaseStatus=lambda: (len(CASES), list(CASES), [4]*len(CASES), 0))
        self.SelectObj = SimpleNamespace(GetSelected=lambda: (2, [2, 2], ['1', '3'], 0))
        self.coords = POINTS

    def GetModelFilename(self):
        return r'C:\Fixtures\Portal.sdb'

    def force(self, frame, item_type):
        name = next(n for n, v in {**self.case_selected, **self.combo_selected}.items() if v)
        L, (P, V, M, w) = length(frame), ACTIONS[frame]
        cuts = [0., *FRAMES[frame][3], L]; rows = []
        for e, (a, b) in enumerate(zip(cuts, cuts[1:]), 1):
            for q in range(5):
                x = a+(b-a)*q/4
                for step, f in ([('Max', 1.2), ('Min', -1.2)] if name == 'ENV' else [('', factor(name))]):
                    rows.append((frame, x, f'{frame}-{e}', x-a, name, step, 0., f*P, f*(V-w*x), 0., 0., 0., f*(M-V*x+w*x*x/2)))
        return (len(rows), *[list(c) for c in zip(*rows)], 0)


class PortalRuntime(FixtureRuntime):
    def read(self, key, **inputs):
        name = inputs.get('Name', ''); data = None; m = self.model
        ok = lambda value: block('ok', GETTERS[key].path, data=value, code=0, signature=[])
        if key == 'section_assignment': data = {'PropName': FRAMES[name][0], 'SAuto': ''}
        elif key == 'section_type': data = {'MyType': m.PropFrame.GetTypeOAPI(name)[0]}
        elif key.startswith('shape_'):
            kind = {'shape_i': 'I', 'shape_tube': 'BOX', 'shape_tee': 'T', 'shape_pipe': 'PIPE'}.get(key)
            if PRISMATIC.get(name, ('',))[0] != kind: return block('unavailable', GETTERS[key].path, code=1, reason='Other shape')
            data = {'FileName': '', 'MatProp': 'SteelA', **PRISMATIC[name][1]}
        elif key == 'section_material_file': data = {'NameInFile': '', 'FileName': '', 'MatProp': '' if name in NONPRISMATIC else 'SteelA', 'PropType': 1}
        elif key == 'nonprismatic':
            n, start, end, size, kind, ei33, ei22, *_ = m.PropFrame.GetNonPrismatic(name)
            data = {'NumberItems': n, 'StartSec': start, 'EndSec': end, 'MyLength': size, 'MyType': kind, 'EI33': ei33, 'EI22': ei22}
        elif key == 'nonprismatic_assignment': data = {'PropName': FRAMES[name][0], 'sVarTotalLength': 0., 'sVarRelStartLoc': 0.}
        elif key == 'material_overwrite': data = {'PropName': 'None'}
        elif key == 'points': data = dict(zip(('Point1', 'Point2'), FRAMES[name][1:3]))
        elif key == 'local_axes': data = {'Ang': 0., 'Advanced': False}
        elif key == 'releases': data = {'ii': [False]*6, 'jj': [False]*6, 'StartValue': [0.]*6, 'EndValue': [0.]*6}
        elif key == 'end_offsets': data = {'AutoOffset': False, 'Length1': .3 if name in '34' else 0., 'Length2': .4 if name in '34' else 0., 'RZ': 0.}
        elif key == 'combo_type': data = {'ComboType': 1 if name == 'ENV' else 0}
        elif key == 'combo_note': data = {'Note': ''}
        elif key == 'combo_components':
            n, kinds, names, factors, _ = m.RespCombo.GetCaseList(name)
            data = {'NumberItems': n, 'CNameType': kinds, 'CName': names, 'SF': factors}
        elif key == 'linear_loads': data = {'NumberLoads': 1, 'LoadType': ['Load'], 'LoadName': [name], 'SF': [1.]}
        elif key == 'pattern_type': data = {'MyType': CASES[name]}
        elif key in ('strength_combos', 'deflection_combos'): data = {'NumberItems': 0, 'MyName': []}
        # Lengths of the rafters come from SAP overwrites, every other member stays program determined.
        elif key == 'overwrite': data = {'Value': .25 if inputs['Item'] in (19, 20) else 1., 'ProgDet': name not in ('3', '4')}
        elif key == 'combo_auto_generate': data = {'AutoGenerate': False}
        return super().read(key, **inputs) if data is None else ok(data)


@contextmanager
def portal(model=None):
    yield Sap2000(model or PortalModel(), connection_pid=45678, section_type_names=TYPES)

"""Recognise LRFD / ASD / service combinations from SAP definitions. Pure data, no SAP calls.

Factors are matched as a whole set against ASCE 7-10 (PDF SHA-256
ae2997f7a31975965b33065ba54acbf4da441f4f821b2a97372d67c2bd1ca248):
2.3.2 and 2.4.1 (printed p. 7-8), 12.4.2.3 and 12.4.3.2 (p. 86-87), service CC-1..CC-3 (Appendix C).
Recognition only: a match does not verify that the model covers every required combination.
"""
from __future__ import annotations

from hashlib import sha256
from itertools import product
import json
import re

BASIS = 'ASCE 7-10 · 2.3.2 / 2.4.1 / 12.4.2.3 / 12.4.3.2'
METHODS = ('LRFD', 'ASD', 'SERVICE')
TOLERANCE = .006  # covers factors typed with two decimals, e.g. 0.53 for 0.525
MAX_BRANCHES = 200
# CSI eLoadPatternType (installed 26.2.0 DLL) -> ASCE load symbol. Everything else needs review.
SYMBOLS = {1: 'D', 2: 'D', 3: 'L', 4: 'L', 13: 'L', 5: 'E', 6: 'W', 7: 'S', 11: 'Lr',
           10: 'T', 12: 'N', 20: 'H', 21: 'H'}
SDS_MAX = 2.5
RHO = (1., 1.3)
OMEGA = (1.25, 1.5, 1.75, 2., 2.25, 2.5, 3.)
ROOF = ('Lr', 'S')

# (clause, dead range, {symbol: allowed factors}). An absent load is always allowed; roof loads are alternatives.
TEMPLATES = {
    'LRFD': [
        ('2.3.2-1', (1.4, 1.4), {}),
        ('2.3.2-2', (1.2, 1.2), {'L': (1.6,), 'Lr': (.5,), 'S': (.5,)}),
        ('2.3.2-3', (1.2, 1.2), {'L': (1., .5), 'Lr': (1.6,), 'S': (1.6,)}),
        ('2.3.2-3', (1.2, 1.2), {'W': (.5,), 'Lr': (1.6,), 'S': (1.6,)}),
        ('2.3.2-4', (1.2, 1.2), {'W': (1.,), 'L': (1., .5), 'Lr': (.5,), 'S': (.5,)}),
        ('2.3.2-6', (.9, .9), {'W': (1.,)}),
        ('2.3.2-5', (1.2, 1.2+.2*SDS_MAX), {'E': (1., 1.3, *OMEGA), 'L': (1., .5), 'S': (.2,)}),
        ('2.3.2-7', (.9-.2*SDS_MAX, .9), {'E': (1., 1.3, *OMEGA)}),
    ],
    'ASD': [
        ('2.4.1-1/2', (1., 1.), {'L': (1.,)}),
        ('2.4.1-3', (1., 1.), {'Lr': (1.,), 'S': (1.,)}),
        ('2.4.1-4', (1., 1.), {'L': (.75,), 'Lr': (.75,), 'S': (.75,)}),
        ('2.4.1-5', (1., 1.), {'W': (.6,)}),
        ('2.4.1-6a', (1., 1.), {'W': (.45,), 'L': (.75,), 'Lr': (.75,), 'S': (.75,)}),
        ('2.4.1-7', (.6, .6), {'W': (.6,)}),
        ('2.4.1-5', (1., 1.+.14*SDS_MAX), {'E': tuple(.7*x for x in (*RHO, *OMEGA))}),
        ('2.4.1-6b', (1., 1.+.105*SDS_MAX), {'E': tuple(.525*x for x in (*RHO, *OMEGA)), 'L': (.75,), 'Lr': (.75,), 'S': (.75,)}),
        ('2.4.1-8', (.6-.14*SDS_MAX, .6), {'E': tuple(.7*x for x in (*RHO, *OMEGA))}),
    ],
    'SERVICE': [
        ('1.0D + 1.0(L, Lr, S, W, E)', (1., 1.), {k: (1.,) for k in ('L', 'Lr', 'S', 'W', 'E')}),
        ('CC-1b', (1., 1.), {'S': (.5,)}),
        ('CC-2/CC-3', (1., 1.), {'L': (.5,), 'W': (1.,)}),
    ],
}
# Self-straining (2.3.5/2.4.4: bounds) and earth pressure (2.3.2/2.4.1: two values) never decide the method.
SELF_STRAINING = {'LRFD': (1., float('inf')), 'ASD': (.75, 1.), 'SERVICE': (0., 1.)}
EARTH = {'LRFD': (.9, 1.6), 'ASD': (.6, 1.), 'SERVICE': (1.,)}
NAME_TOKENS = {'LRFD': ('LRFD', 'ULS'), 'ASD': ('ASD', 'WSD'), 'SERVICE': ('SLS', 'SERV', 'SERVICE', 'DEFL', 'DEFLECTION')}


def text(vi, en):
    return {'vi': vi, 'en': en}


class Unresolved(ValueError):
    def __init__(self, vi, en):
        super().__init__(en)
        self.reason = text(vi, en)


def _near(a, b):
    return abs(a-b) <= TOLERANCE


def _add(left, right):
    result = dict(left)
    for key, value in right.items():
        result[key] = result.get(key, 0.)+value
    return result


def _scaled(branch, factor):
    return {key: value*factor for key, value in branch.items()}


def _unique(branches):
    seen = {}
    for branch in branches:
        clean = {k: v for k, v in branch.items() if abs(v) > 1e-9}
        seen.setdefault(tuple(sorted((k, round(v, 9)) for k, v in clean.items())), clean)
    if len(seen) > MAX_BRANCHES:
        raise Unresolved('Quá nhiều nhánh Envelope để kiểm tra', 'Too many envelope branches to check')
    return list(seen.values())


class Resolver:
    """Expand combos and static case loads into {(source, type): factor} branches."""
    def __init__(self, combos, cases, patterns):
        self.combos, self.cases, self.patterns = combos, cases, patterns
        self.cache = {}

    def case(self, name, trail=()):
        key = ('case', name)
        if key in trail:
            raise Unresolved(f'Load case {name}: vòng lặp Initial Case', f'Load case {name}: cyclic Initial Case')
        item = self.cases.get(name)
        if not item or item.get('error'):
            raise Unresolved(f'Không đọc được load case {name}', f'Load case {name} could not be read')
        kind = item.get('type')
        if kind == 4:  # Response spectrum: the case itself represents QE, its g-scale is not a load factor.
            return {(f'case:{name}', 5): 1.}
        if kind not in (1, 2) or (kind == 2 and item.get('subtype') == 2):
            raise Unresolved(f'Load case {name}: loại phân tích chưa hỗ trợ nhận diện', f'Load case {name}: analysis type not supported for recognition')
        total = {}
        loads = item.get('loads')
        if loads is None:
            raise Unresolved(f'Load case {name}: không đọc được tải', f'Load case {name}: loads could not be read')
        for load_type, load_name, factor in loads:
            if str(load_type).strip().casefold() != 'load':
                raise Unresolved(f'Load case {name}: có tải gia tốc {load_name}', f'Load case {name}: contains acceleration load {load_name}')
            code = self.patterns.get(load_name)
            if code is None:
                raise Unresolved(f'Không đọc được loại của load pattern {load_name}', f'Type of load pattern {load_name} could not be read')
            total = _add(total, {(f'pattern:{load_name}', code): factor})
        # Only a nonlinear static case inherits the loads of its initial case; a linear case uses stiffness alone.
        initial = str(item.get('initial') or '').strip()
        if kind == 2:
            if item.get('initial') is None:
                raise Unresolved(f'Load case {name}: không đọc được Initial Case', f'Load case {name}: Initial Case could not be read')
            if initial and initial.casefold() != 'none':
                if (self.cases.get(initial) or {}).get('type') != 2:  # unread or another type: inherited loads unknown
                    raise Unresolved(f'Load case {name}: Initial Case {initial} chưa hỗ trợ', f'Load case {name}: Initial Case {initial} not supported')
                total = _add(total, self.case(initial, (*trail, key)))
        return total

    def combo(self, name, trail=()):
        key = ('combination', name)
        if key in trail:
            raise Unresolved(f'Tổ hợp {name}: tham chiếu vòng lặp', f'Combination {name}: cyclic reference')
        if name in self.cache:
            value = self.cache[name]
            if isinstance(value, Unresolved):
                raise value
            return value
        try:
            value = self._combo(name, (*trail, key))
        except Unresolved as error:
            self.cache[name] = error
            raise
        self.cache[name] = value
        return value

    def _combo(self, name, trail):
        item = self.combos.get(name)
        if not item or item.get('error') or item.get('components') is None:
            raise Unresolved(f'Không đọc được tổ hợp {name}', f'Combination {name} could not be read')
        parts = []
        for kind, child, factor in item['components']:
            if factor == 0:
                continue
            if kind == 'case':
                branches, envelope = [self.case(child)], False
            elif kind == 'combination':
                branches, envelope = self.combo(child, trail)
            else:
                raise Unresolved(f'Tổ hợp {name}: thành phần {child} không rõ loại', f'Combination {name}: unknown component type {child}')
            parts.append(([_scaled(b, factor) for b in branches], envelope))
        if not parts:
            raise Unresolved(f'Tổ hợp {name}: không có hệ số khác 0', f'Combination {name}: no nonzero factor')
        combo_type = item.get('type')
        if combo_type == 1:
            return _unique(b for branches, _ in parts for b in branches), True
        envelope = any(flag for _, flag in parts)
        if combo_type in (2, 3):
            # Directional SRSS/ABS of one load kind keeps that kind's factor; mixed kinds have no factor set.
            if envelope or len({key[1] for branches, _ in parts for b in branches for key in b}) != 1:
                raise Unresolved(f'Tổ hợp {name}: ABS/SRSS của nhiều loại tải', f'Combination {name}: ABS/SRSS of different load kinds')
        elif combo_type != 0:
            raise Unresolved(f'Tổ hợp {name}: loại tổ hợp chưa hỗ trợ nhận diện', f'Combination {name}: combination type not supported for recognition')
        size = 1
        for branches, _ in parts:
            size *= len(branches)
        if size > MAX_BRANCHES:
            raise Unresolved('Quá nhiều nhánh Envelope để kiểm tra', 'Too many envelope branches to check')
        result = []
        for choice in product(*(branches for branches, _ in parts)):
            total = {}
            for branch in choice:
                total = _add(total, branch)
            result.append(total)
        return _unique(result), envelope

    def definition(self, name):
        """(fingerprint, complete): what the result depends on, so a saved confirmation expires when it changes.
        Incomplete means some loads were not read, so a later change could go unnoticed."""
        seen = {}
        complete = True

        def visit(kind, item_name):
            nonlocal complete
            key = kind+':'+item_name
            if key in seen:
                return
            item = (self.combos if kind == 'combination' else self.cases).get(item_name) or {}
            seen[key] = {k: v for k, v in item.items() if k != 'note'}
            code = item.get('type')
            if item.get('error') or code is None:
                complete = False
            elif kind == 'combination':
                complete = complete and item.get('components') is not None
            elif code != 4:  # a spectrum case always counts as 1.0E
                complete = (complete and code in (1, 2) and item.get('loads') is not None
                            and not (code == 2 and (item.get('subtype') == 2 or item.get('initial') is None)))
            for child_kind, child, factor in item.get('components') or ():
                if child_kind not in ('case', 'combination'):
                    complete = False
                elif factor != 0:
                    visit(child_kind, child)
            for _, load, _ in item.get('loads') or ():
                seen['pattern:'+str(load)] = self.patterns.get(load)
                complete = complete and self.patterns.get(load) is not None
            initial = str(item.get('initial') or '').strip()
            if initial and initial.casefold() != 'none':
                visit('case', initial)
        visit('combination', name)
        return sha256(json.dumps(seen, sort_keys=True, ensure_ascii=False).encode()).hexdigest(), complete


def load_factors(branch):
    """Collapse sources into one factor per ASCE symbol; differing factors are not averaged."""
    grouped = {}
    for (source, code), factor in branch.items():
        symbol = SYMBOLS.get(code)
        if symbol is None:
            load = source.split(':', 1)[1]
            raise Unresolved(f'{load}: loại load pattern chưa rõ (mã {code})', f'{load}: load pattern type not recognised (code {code})')
        grouped.setdefault(symbol, []).append(factor)
    result = {}
    for symbol, values in grouped.items():
        if symbol in ('D', 'L', 'Lr', 'S', 'H') and min(values) < 0:
            raise Unresolved(f'{symbol}: có hệ số âm', f'{symbol}: negative factor')
        sizes = [abs(v) for v in values]
        high = max(sizes)
        if symbol == 'E':
            # Orthogonal directions: 100% + 30% (12.5.3) or equal.
            if not all(_near(v, high) or _near(v, .3*high) for v in sizes):
                raise Unresolved('E: hệ số các phương không theo 100% + 30%', 'E: directional factors are not 100% + 30%')
        elif symbol != 'N' and not all(_near(v, high) for v in sizes):
            raise Unresolved(f'{symbol}: các load pattern có hệ số khác nhau', f'{symbol}: load patterns have different factors')
        result[symbol] = high
    return result


def matches(factors):
    """{method: clause} for every method whose combination contains this factor set."""
    found = {}
    dead = factors.get('D')
    if dead is None or all(factors.get(s) for s in ROOF):
        return found
    variable = {k: v for k, v in factors.items() if k not in ('D', 'N', 'T', 'H')}
    for method, templates in TEMPLATES.items():
        least, most = SELF_STRAINING[method]
        if 'T' in factors and not least-TOLERANCE <= factors['T'] <= most+TOLERANCE:
            continue
        if 'H' in factors and not any(_near(factors['H'], f) for f in EARTH[method]):
            continue
        for clause, (low, high), allowed in templates:
            if not low-TOLERANCE <= dead <= high+TOLERANCE:
                continue
            # The widened dead range exists only through Ev, i.e. together with E.
            if low != high and 'E' not in factors:
                continue
            if all(any(_near(v, f) for f in allowed.get(k, ())) for k, v in variable.items()):
                found[method] = clause
                break
    return found


def name_method(*texts):
    tokens = set()
    for text in texts:
        tokens |= set(re.findall('[A-Z]+', str(text or '').upper()))
    found = {method for method, words in NAME_TOKENS.items() if tokens & set(words)}
    return found.pop() if len(found) == 1 else None


def _unmatched_reason(sets):
    if all(matches(s) for s in sets):
        return text('Các nhánh Envelope thuộc các phương pháp khác nhau', 'Envelope branches belong to different methods')
    if any(_near(s.get('W', 0), 1.6) or _near(s.get('W', 0), .8) for s in sets):
        return text('Hệ số gió giống ASCE 7-05, không phải 7-10', 'Wind factor looks like ASCE 7-05, not 7-10')
    if any('D' not in s for s in sets):
        return text('Không có tĩnh tải: có thể là tổ hợp phụ', 'No dead load: possibly a helper combination')
    return text('Hệ số không khớp trọn tổ hợp nào của ASCE 7-10', 'Factors do not fully match any ASCE 7-10 combination')


def _used_for(method):
    return text(f'SAP đang dùng tổ hợp này cho {method}', f'SAP uses this combination for {method}')


def classify(name, resolver, *, note='', strength=(), deflection=(), provision=None):
    """strength/deflection: names in the SAP design lists, or None when SAP did not return that list."""
    fingerprint, complete = resolver.definition(name)
    item = {'name': name, 'method': 'REVIEW', 'suggested': None, 'envelope': False, 'factors': [],
            'clauses': {}, 'reasons': [], 'amplified_asd': False, 'fingerprint': fingerprint, 'complete': complete,
            'in_strength_list': None if strength is None else name in strength,
            'in_deflection_list': None if deflection is None else name in deflection}
    named = name_method(name, note)
    try:
        branches, item['envelope'] = resolver.combo(name)
        sets = [load_factors(b) for b in branches]
    except Unresolved as error:
        item['reasons'].append(error.reason)
        item['suggested'] = named
        return item
    item['factors'] = [{k: round(v, 6) for k, v in s.items()} for s in sets]
    per_branch = [matches(s) for s in sets]
    candidates = {m: per_branch[0][m] for m in METHODS if per_branch and all(m in found for found in per_branch)}
    item['clauses'] = candidates
    possible = set(candidates)
    listed = None
    if strength is None or deflection is None:
        pass  # membership of one list proves nothing while the other is unknown
    elif name in deflection and name not in strength:
        listed = 'SERVICE'
    elif name in strength and name not in deflection:
        listed = provision

    if not possible:
        # 1.6-amplified second-order ASD runs must never be offered as directly usable demands.
        if all('ASD' in matches({k: v/1.6 for k, v in s.items()}) for s in sets):
            item['amplified_asd'] = True
            item['reasons'].append(text(
                'Hệ số bằng 1.6 × tổ hợp ASD (phân tích bậc hai, AISC 360-10 C2.1(4)): nội lực phải chia 1.6 trước khi dùng',
                'Factors are 1.6 × an ASD set (second-order analysis, AISC 360-10 C2.1(4)): divide forces by 1.6 before use'))
            return item
        item['reasons'].append(_unmatched_reason(sets))
        item['suggested'] = named
        return item
    if named and named not in possible:
        kinds = ', '.join(sorted(possible))
        item['reasons'].append(text(f'Tên/ghi chú là {named} nhưng hệ số khớp {kinds}', f'Name/note says {named} but factors match {kinds}'))
        item['suggested'] = named
        return item
    if possible in ({'LRFD'}, {'ASD'}):
        item['method'] = next(iter(possible))
        clause = candidates[item['method']]
        item['reasons'].append(text(f'Hệ số khớp {clause}', f'Factors match {clause}'))
        if listed and listed != item['method']:
            item['reasons'].append(_used_for(listed))
        return item
    # D, D+L... are valid in both ASD and service, and all-1.0 sets also occur in older ASD editions.
    if named and listed and named != listed and listed in possible:
        item['reasons'].append(text(f'Tên/ghi chú là {named} nhưng SAP dùng cho {listed}', f'Name/note says {named} but SAP uses it for {listed}'))
        item['suggested'] = named
        return item
    support = named or (listed if listed in possible else None)
    if support:
        item['method'] = support
        source = text('tên/ghi chú', 'name/note') if named else text('danh sách tổ hợp thiết kế trong SAP', 'the SAP design combination list')
        clause = candidates[support]
        item['reasons'].append(text(f"Hệ số khớp {clause}; xác định nhờ {source['vi']}", f"Factors match {clause}; confirmed by {source['en']}"))
        if listed and listed != support:
            item['reasons'].append(_used_for(listed))
        return item
    if len(possible) > 1:
        kinds = sorted(possible)
        item['reasons'].append(text('Hệ số dùng được cho cả '+' và '.join(kinds), 'Factors fit both '+' and '.join(kinds)))
    else:
        item['reasons'].append(text('Hệ số giống tổ hợp sử dụng; cần xác nhận mục đích', 'Factors look like a service combination; confirm its purpose'))
    item['suggested'] = 'ASD' if 'ASD' in possible and provision == 'ASD' else None
    return item


def classify_all(definitions):
    """definitions: combos, cases, patterns, strength, deflection, provision (all already read)."""
    resolver = Resolver(definitions['combos'], definitions['cases'], definitions['patterns'])
    lists = {key: definitions.get(key, ()) for key in ('strength', 'deflection')}
    data = [classify(name, resolver, note=item.get('note') or '', provision=definitions.get('provision'), **lists)
            for name, item in definitions['combos'].items()]
    return {'data': data, 'counts': {m: sum(i['method'] == m for i in data) for m in (*METHODS, 'REVIEW')}, 'basis': BASIS}

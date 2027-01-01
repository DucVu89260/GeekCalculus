"""Second independent reference for standards/wind (ASCE 7-10): every wall, roof and parapet as a polygon in space, loaded
with pressures typed from the standard. Gives the force of each SAP2000 load pattern and the force and uplift of the report.
Nothing is read from the JavaScript modules. Run: python3 wind-surfaces.py > wind-surfaces.json"""
import json, math
FT = 0.3048; G = .85; GCPI = .18; V = 45
Y0, Y1, X0, X1, TOP = 'Y0', 'Y1', 'X0', 'X1', 'TOP'   # the side of the plan that a wall or slope belongs to

def q(z): return .613 * 2.01 * (max(z / FT, 15) / 900) ** (2 / 9.5) * .85 * V * V / 1000   # Exposure C, kPa
def line(x, xs, ys):
    if x <= xs[0]: return ys[0]
    for a, b, c, d in zip(xs, xs[1:], ys, ys[1:]):
        if x <= b: return c + (d - c) * (x - a) / (b - a)
    return ys[-1]

# ---- solids -------------------------------------------------------------------------------------------------------------
def clip(poly, axis, lo, hi):
    """Part of a polygon between two planes normal to an axis."""
    for bound, keep in ((lo, 1), (hi, -1)):
        out = []
        for p, r in zip(poly, poly[1:] + poly[:1]):
            a, b = keep * (p[axis] - bound), keep * (r[axis] - bound)
            if a >= 0: out.append(p)
            if a * b < 0: out.append(tuple(u + (w - u) * a / (a - b) for u, w in zip(p, r)))
        poly = out
        if len(poly) < 3: return []
    return poly
def area(poly):
    """Area vector of a polygon."""
    s = [0, 0, 0]
    for p, r in zip(poly, poly[1:] + poly[:1]):
        s[0] += (p[1] * r[2] - p[2] * r[1]) / 2; s[1] += (p[2] * r[0] - p[0] * r[2]) / 2; s[2] += (p[0] * r[1] - p[1] * r[0]) / 2
    return s
def size(poly): return math.sqrt(sum(v * v for v in area(poly))) if len(poly) > 2 else 0
def push(poly, p, inside):
    """Force of a pressure p that acts toward the point `inside`."""
    a = area(poly)
    if sum(u * (w - o) for u, w, o in zip(a, inside, poly[0])) < 0: a = [-v for v in a]
    return [p * v for v in a]

class Building:
    def __init__(s, roof, D, W, he, theta, run=0, hp=0):
        s.roof, s.D, s.W, s.he, s.theta, s.run, s.hp = roof, D, W, he, theta, run, hp
        t = math.tan(math.radians(theta)); H = D / 2
        s.rise = {'gable': H, 'hip': H, 'mono': D, 'mansard': run, 'flat': 0}[roof] * t; top = s.top = he + s.rise
        s.h = he + s.rise / 2 if theta > 10 else he
        e = lambda x, y: (x, y, he); r = lambda x, y: (x, y, top)
        c = [e(0, 0), e(W, 0), e(W, D), e(0, D)]
        if roof == 'flat': s.roofs = [(Y0, [e(0, 0), e(W, 0), e(W, H), e(0, H)]), (Y1, [e(0, H), e(W, H), e(W, D), e(0, D)])]
        if roof == 'gable': s.roofs = [(Y0, [c[0], c[1], r(W, H), r(0, H)]), (Y1, [c[2], c[3], r(0, H), r(W, H)])]
        if roof == 'hip': s.roofs = [(Y0, [c[0], c[1], r(W - H, H), r(H, H)]), (Y1, [c[2], c[3], r(H, H), r(W - H, H)]), (X0, [c[3], c[0], r(H, H)]), (X1, [c[1], c[2], r(W - H, H)])]
        if roof == 'mono': s.roofs = [(Y0, [c[0], c[1], r(W, D), r(0, D)])]
        if roof == 'mansard':
            k = run; i = [r(k, k), r(W - k, k), r(W - k, D - k), r(k, D - k)]
            s.roofs = [(Y0, [c[0], c[1], i[1], i[0]]), (X1, [c[1], c[2], i[2], i[1]]), (Y1, [c[2], c[3], i[3], i[2]]), (X0, [c[3], c[0], i[0], i[3]]), (TOP, i)]
        def wall(a, b, peak=()): return [(a[0], a[1], 0), (b[0], b[1], 0), b, *peak, a]
        high = [r(W, D), r(0, D)] if roof == 'mono' else [c[2], c[3]]
        ends = {'gable': ([r(W, H)], [r(0, H)])}.get(roof, ([], []))
        s.walls = {Y0: wall(c[0], c[1]), X1: wall(c[1], high[0], ends[0]), Y1: wall(*high), X0: wall(high[1], c[0], ends[1])}
        s.parapets = {Y0: [e(0, 0), e(W, 0), (W, 0, hp), (0, 0, hp)], Y1: [e(0, D), e(W, D), (W, D, hp), (0, D, hp)], X0: [e(0, 0), e(0, D), (0, D, hp), (0, 0, hp)], X1: [e(W, 0), e(W, D), (W, D, hp), (W, 0, hp)]} if hp else {}
        s.inside = (W / 2, D / 2, he / 2)
WIND = {'X+': (X0, X1, 0, 1), 'X-': (X1, X0, 0, -1), 'Y+': (Y0, Y1, 1, 1), 'Y-': (Y1, Y0, 1, -1)}   # windward side, leeward side, axis, sense

# ---- Chapter 27, Fig. 27.4-1 ----------------------------------------------------------------------------------------------
HL = [.25, .5, 1]
WINDWARD = {15: ([-.5, -.7, -1.0], [0, -.18, -.18]), 25: ([-.2, -.3, -.5], [.3, .2, 0]), 30: ([-.2, -.2, -.3], [.3, .2, .2])}
LEEWARD = {15: [-.5, -.5, -.6], 25: [-.6] * 3, 30: [-.6] * 3}
def strips(h, L):
    """Roof with wind along the ridge, or flat: (from, to, Cp)."""
    t = min(1, max(0, (h / L - .5) / .5)); mix = lambda a, b: a + t * (b - a)
    return [(0, h / 2, mix(-.9, -1.3)), (h / 2, h, mix(-.9, -.7)), (h, 2 * h, mix(-.5, -.7)), (2 * h, 1e9, mix(-.3, -.7))]
ROWS = [15, 20, 25, 30, 40, 50, 60]

def chapter27(b, wind, second=False, sign=1, sap=True):
    """Force vector. sap: one value per roof face, wall bands at the eave and the top; otherwise the strips and the height steps of the report."""
    up, down, ax, sense = WIND[wind]; L = (b.W, b.D)[ax]; B = (b.D, b.W)[ax]; qh = q(b.h); gi = -sign * qh * GCPI
    F = [0, 0, 0]; parts = {'wall': 0, 'roof': 0, 'parapet': 0}
    def add(poly, p, part):
        f = push(poly, p, b.inside); parts[part] += f[ax] * sense
        for k in range(3): F[k] += f[k]
    far = lambda p: p[ax] if sense > 0 else L - p[ax]
    for side, w in b.walls.items():
        if side == up:
            cuts = sorted({b.he, b.top}) if sap else [r * FT for r in ROWS if r * FT < b.top] + [b.top]
            z = 0
            for c in cuts:
                part = clip(w, 2, z, c)
                if part: add(part, q(min(c, max(p[2] for p in w))) * G * .8 + gi, 'wall')
                z = c
        else: add(w, qh * G * (line(L / B, [1, 2, 4], [-.5, -.3, -.2]) if side == down else -.7) + gi, 'wall')
    for side, r in b.roofs:
        if b.theta >= 10 and (ax == 1 or b.roof == 'mansard'):
            pieces = [(side, r)]
            if b.roof == 'hip' and side in (X0, X1): pieces = [(Y0, clip(r, 1, 0, b.D / 2)), (Y1, clip(r, 1, b.D / 2, b.D))]   # the windward half follows the windward slope
            for s, p in pieces: add(p, qh * G * (line(b.h / L, HL, WINDWARD[b.theta][second]) if s == up else line(b.h / L, HL, LEEWARD[b.theta])) + gi, 'roof')
        elif second: add(r, -.18 * qh * G + gi, 'roof')
        else:
            cut = [(c, clip(r, ax, *((lo, hi) if sense > 0 else (L - hi, L - lo)))) for lo, hi, c in strips(b.h, L)]; cut = [(c, p) for c, p in cut if size(p) > 1e-6]
            if sap: add(r, min(c for c, _ in cut) * qh * G + gi, 'roof')
            else:
                for c, p in cut: add(p, c * qh * G + gi, 'roof')
    for side, w in b.parapets.items():
        if side in (up, down): add(w, q(b.hp) * (1.5 if side == up else -1), 'parapet')
    return F, parts
def shadow(b, ax, sense):
    """Wall and roof areas projected on a plane normal to the wind (27.4.7)."""
    up = {(0, 1): X0, (0, -1): X1, (1, 1): Y0, (1, -1): Y1}[(ax, sense)]
    return abs(area(b.walls[up])[ax]) + (abs(area(b.parapets[up])[ax]) if b.hp else 0), sum(abs(area(r)[ax]) for s, r in b.roofs if s == up)
def report27(b, wind):
    ax, sense = WIND[wind][2:]; runs, ext = ([chapter27(b, wind, k, g, False) for k in (False, True)] for g in (1, 0)); Aw, Ar = shadow(b, ax, sense)
    rest = ext[0][1]['wall'] + ext[0][1]['parapet']; roof = max(r[1]['roof'] for r in ext)   # external pressure only
    return {'F': max(rest + max(roof, 0), .77 * Aw + .38 * Ar), 'U': max(r[0][2] for r in runs)}

# ---- Chapter 28, Fig. 28.4-1 ----------------------------------------------------------------------------------------------
A20 = {'1': .53, '2': -.69, '3': -.48, '4': -.43, '1E': .80, '2E': -1.07, '3E': -.69, '4E': -.64}
CASEB = {'1': -.45, '2': -.69, '3': -.37, '4': -.45, '5': .40, '6': -.29, '1E': -.48, '2E': -1.07, '3E': -.53, '4E': -.48, '5E': .61, '6E': -.43}
def chapter28(b, wind, sign=1):
    """Edge zones at both windward corners; the corner is at Y = 0 for +X and at Y = D for -X. Whole end slopes of a hip are edge zones at the windward end."""
    up, down, ax, sense = WIND[wind]; qh = q(b.h); gi = -sign * GCPI; C = A20 if ax == 1 else {**CASEB, **({z: A20[z] for z in ('2', '3', '2E', '3E')} if b.roof == 'hip' else {})}; low = min(b.D, b.W); a = max(min(.1 * low, .4 * b.h), .04 * low, .9)   # hip: Fig. C28.4-2, note 1
    F = [0, 0, 0]; near = Y0 if (ax == 1 and sense > 0) or (ax == 0 and sense > 0) else Y1
    def add(poly, p):
        if size(poly) < 1e-9: return
        f = push(poly, p, b.inside)
        for k in range(3): F[k] += f[k]
    def along(poly, main):
        """A face along the ridge, cut at 2a from the ends."""
        for lo, hi, edge in ((0, 2 * a, ax == 1 or sense > 0), (2 * a, b.W - 2 * a, False), (b.W - 2 * a, b.W, ax == 1 or sense < 0)): add(clip(poly, 0, lo, hi), qh * (C[main + 'E' * edge] + gi))
    for side in (Y0, Y1): along(b.walls[side], '1' if side == near else '4')
    for side, r in b.roofs:
        if side in (Y0, Y1): along(r, '2' if side == near else '3')
        else:
            edge = ax == 1 or side == up
            for s, lo in ((Y0, 0), (Y1, b.D / 2)): add(clip(r, 1, lo, lo + b.D / 2), qh * (C[('2' if s == near else '3') + 'E' * edge] + gi))
    if ax == 0:
        for side in (up, down):
            for lo, hi, edge in ((0, a, True), (a, b.D - a, False), (b.D - a, b.D, True)): add(clip(b.walls[side], 1, lo, hi), qh * (C[('5' if side == up else '6') + 'E' * edge] + gi))
    for side, w in b.parapets.items():
        if side in (up, down): add(w, q(b.hp) * (1.5 if side == up else -1))
    return F
def report28(b, wind):
    """Horizontal force with the edge zones at one windward corner; roof of a hip with the interior zones only; the roof may not reduce the total."""
    ax, sense = WIND[wind][2:]; up, down = WIND[wind][:2]; qh = q(b.h); C = A20 if ax == 1 else CASEB; low = min(b.D, b.W); a = max(min(.1 * low, .4 * b.h), .04 * low, .9)
    edge, along, front, back = (2 * a, 0, '1', '4') if ax == 1 else (a, 1, '5', '6')
    def both(pair, u, v, e):
        hit = [abs(area(clip(pair, along, lo, hi))[ax]) for lo, hi in ((0, e), (e, 1e9))] if e else [0, abs(area(pair)[ax])]
        return qh * ((C[u + 'E'] - C[v + 'E']) * hit[0] + (C[u] - C[v]) * hit[1])
    wall = both(b.walls[up], front, back, edge)
    roof = sum(both(r, '2', '3', 0 if b.roof == 'hip' else edge) for s, r in b.roofs if s == up) if ax == 1 else 0
    parapet = 2.5 * q(b.hp) * abs(area(b.parapets[up])[ax]) if b.hp else 0; Aw, Ar = shadow(b, ax, sense)
    return max(wall + max(roof, 0) + parapet, .77 * Aw + .38 * Ar)

out = {'directional-building': [], 'low-rise-envelope': []}
for args in (dict(roof='hip', D=24, W=48, he=9, theta=25), dict(roof='mono', D=12, W=30, he=8, theta=15), dict(roof='mansard', D=20, W=30, he=10, theta=30, run=3), dict(roof='flat', D=20, W=30, he=12, theta=0, hp=13.2), dict(roof='gable', D=24, W=48, he=9, theta=25, hp=10)):
    b = Building(**args)
    out['directional-building'].append({'form': args, 'report': {w: report27(b, w) for w in WIND}, 'patterns': {f'W{w[0]}{2 * s + (1 if g > 0 else 2)}{w[1]}': chapter27(b, w, bool(s), g)[0] for w in WIND for s in (0, 1) for g in (1, -1)}})
for args in (dict(roof='hip', D=24, W=48, he=7, theta=20), dict(roof='gable', D=24, W=48, he=7, theta=20, hp=8.5)):
    b = Building(**args)
    out['low-rise-envelope'].append({'form': args, 'report': {w: {'F': report28(b, w)} for w in WIND}, 'patterns': {f'W{w[0]}{1 if g > 0 else 2}{w[1]}': chapter28(b, w, g) for w in WIND for g in (1, -1)}})
print(json.dumps(out, indent=1))

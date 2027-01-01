"""Independent hand-style reference for standards/wind (ASCE 7-10). Imperial equations and tables typed from the
standard; nothing is read from the JavaScript modules. Run: python3 wind-reference.py > wind-reference.json"""
import json, math
FT, PSF, MPH = 0.3048, 0.04788026, 0.44704
KIP = 4.4482216
EXP = {'B': (7.0, 1200, .45, .25, .30, 320, 1/3, 30), 'C': (9.5, 900, .65, 1/6.5, .20, 500, .2, 15), 'D': (11.5, 700, .80, 1/9, .15, 650, .125, 7)}

def interp(x, xs, ys):
    if x <= xs[0]: return ys[0]
    for a, b, c, d in zip(xs, xs[1:], ys, ys[1:]):
        if x <= b: return c + (d - c) * (x - a) / (b - a)
    return ys[-1]

def q_psf(z_m, V, e, Kd=.85, Kzt=1.0, floor=15):
    alpha, zg = EXP[e][:2]
    z = max(z_m / FT, floor)
    # 0.613 N/m2 per (m/s)^2 is the SI constant used by the module
    return .613 * 2.01 * (z / zg) ** (2 / alpha) * Kzt * Kd * V * V / 1000   # kPa

def gust(h, B, L, V, e, n, beta):
    alpha, zg, b, a, c, l, eps, zmin = EXP[e]
    h, B, L, V = h / FT, B / FT, L / FT, V / MPH
    z = max(.6 * h, zmin); I = c * (33 / z) ** (1 / 6); Lz = l * (z / 33) ** eps
    Q2 = 1 / (1 + .63 * ((B + h) / Lz) ** .63)
    Vz = b * (z / 33) ** a * V * 88 / 60
    N = n * Lz / Vz; Rn = 7.47 * N / (1 + 10.3 * N) ** (5 / 3)
    R_ = lambda eta: 1 / eta - (1 - math.exp(-2 * eta)) / (2 * eta ** 2)
    R2 = Rn * R_(4.6 * n * h / Vz) * R_(4.6 * n * B / Vz) * (.53 + .47 * R_(15.4 * n * L / Vz)) / beta
    k = math.sqrt(2 * math.log(3600 * n)); gR = k + .577 / k
    return .925 * (1 + 1.7 * I * math.sqrt(3.4 ** 2 * Q2 + gR ** 2 * R2)) / (1 + 1.7 * 3.4 * I)

def hill(z, H, Lh, x, K1r, gamma, mu):
    k1 = K1r * min(H / Lh, .5); L = 2 * H if H / Lh > .5 else Lh
    return (1 + k1 * max(0, 1 - x / (mu * L)) * math.exp(-gamma * z / L)) ** 2

out = {}
ROWS = [15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 120, 140, 160, 180, 200]
def bands(h):
    zs = [r * FT for r in ROWS if r * FT < h - .05] + [h]
    return list(zip([0] + zs[:-1], zs))

# 1. Gable building, wind normal to the ridge (Fig. 27.4-1, h/L between 0.25 and 0.5, theta = 15)
D, W, he, V = 24, 48, 9, 45
rise = D / 2 * math.tan(math.radians(15)); h = he + rise / 2; qh = q_psf(h, V, 'C'); G = .85
ww = sum(q_psf(b, V, 'C') * G * .8 * (b - a) * W for a, b in bands(he)); lw = qh * G * .5 * he * W
cp_w = interp(h / D, [.25, .5, 1], [-.5, -.7, -1.0]); cp_w2 = interp(h / D, [.25, .5, 1], [0, -.18, -.18]); cp_l = -.5
out['gable'] = {'F': ww + lw + qh * G * (cp_w2 - cp_l) * W * rise, 'uplift': (qh * G * -(cp_w + cp_l) + 2 * qh * .18) * D / 2 * W}
# wind along the ridge: gable ends, L/B = 2
top = he + rise; F = M = 0
for a, b in bands(top):
    n = 2000; dz = (b - a) / n
    for k in range(n):
        z = a + (k + .5) * dz; w = D if z < he else D * (top - z) / rise
        F += q_psf(b, V, 'C') * G * .8 * w * dz + qh * G * .3 * w * dz
out['gable']['along'] = F

# 2. Low-rise envelope, theta = 10 (eave height), Fig. 28.4-1
D, W, he, V = 24, 48, 8, 45; q = q_psf(he, V, 'C'); a = 2.4; rise = 12 * math.tan(math.radians(10))
g = lambda x, y: x + (y - x) / 3
z1, z2, z3, z4 = g(.40, .53), -.69, g(-.37, -.48), g(-.29, -.43); e1, e2, e3, e4 = g(.61, .80), -1.07, g(-.53, -.69), g(-.43, -.64)
wall = q * ((z1 - z4) * (W - 2 * a) + (e1 - e4) * 2 * a) * he; roof = q * ((z2 - z3) * (W - 2 * a) + (e2 - e3) * 2 * a) * rise
end_area = D * he + D * rise / 2; end_edge = a * (he + a / 2 * math.tan(math.radians(10)))   # zone 5E is a wide (Fig. 28.6-1 draws the same corner)
end = q * ((.40 + .29) * (end_area - end_edge) + (.61 + .43) * end_edge)
out['envelope'] = {'normal': max(wall + max(roof, 0), .77 * W * he + .38 * W * rise), 'parallel': max(end, .77 * end_area), 'maxPressure': q * (e1 + .18), 'maxSuction': q * (-1.07 - .18)}

# 3. Cladding, low-rise, Exposure B, theta = 20, partially enclosed, purlin 5 m2, girt 3 m2
q = q_psf(7, 50, 'B', floor=30); lg = lambda A, p1, p2, A1=10, A2=100: p1 + (p2 - p1) * min(1, max(0, math.log10(A / FT ** 2 / A1) / math.log10(A2 / A1)))
out['cladding'] = {'roof3': q * (lg(5, -2.6, -2.0) - .55), 'roofPlus': q * (lg(5, .5, .3) + .55), 'wall5': q * (lg(3, -1.4, -.8, 10, 500) - .55), 'wallPlus': q * (lg(3, 1.0, .7, 10, 500) + .55)}
# 4. Cladding above 60 ft
q = q_psf(75, 48, 'B', floor=30)
out['high'] = {'wall5': q * (lg(4, -1.8, -1.0, 20, 500) - .18), 'roof3': q * (lg(4, -3.2, -2.3, 10, 500) - .18), 'plusTop': q * (lg(4, .9, .6, 20, 500) + .18)}

# 5. Solid sign 24 x 3 m on the ground up to 10 m: s/h = 0.3, B/s = 8
q = q_psf(10, 45, 'C'); cf = 1.80; regions = [(0, 1, 3.55), (1, 2, 2.30), (2, 3, 1.70), (3, 8, 1.05)]
out['sign'] = {'F': q * .85 * cf * 72, 'M': q * .85 * cf * 72 * 8.5, 'T': .2 * 24 * q * .85 * cf * 72, 'C': sum(q * .85 * c * (b - a) * 9 for a, b, c in regions)}
# wall standing on the ground, B/s = 5, 20 % openings, return corner Lr = s
q = q_psf(3, 45, 'C'); r = 1 - .2 ** 1.5
out['wall'] = {'F': q * .85 * 1.35 * r * 45, 'M': q * .85 * 1.35 * r * 45 * (1.5 + .15), 'C': q * .85 * .8 * r * 9 * (3.10 * .75 + 2.00 + 1.45 + 2 * 1.05)}

# 6. Rough round chimney, 30 m, D 3 m to 2 m
F = M = 0; ratio = 30 / 2.5; cf = interp(ratio, [1, 7, 25], [.7, .8, .9])
for a, b in bands(30):
    z = (a + b) / 2; d = 3 - z / 30; f = q_psf(z, 45, 'D', .95) * .85 * cf * d * (b - a); F += f; M += f * z
out['chimney'] = {'F': F, 'M': M}
# 7. Triangular tower of round members, 45 m, face 5 to 1 m, solidity 0.2
F = M = 0; c = (3.4 * .04 - 4.7 * .2 + 3.4) * min(1, .51 * .04 + .57)
for a, b in bands(45):
    z = (a + b) / 2; w = 5 - 4 * z / 45; f = max(q_psf(z, 45, 'C') * .85 * c, .77) * .2 * w * (b - a); F += f; M += f * z
out['tower'] = {'F': F, 'M': M}
# 8. Rooftop unit, building 12 x 15 m, h = 6 m: area ratios inside the linear range
q = q_psf(6, 45, 'C', .9); Af, Ar = 5 * 3, 5 * 6
out['rooftop'] = {'Fh': q * (1.9 - .9 * (Af / (12 * 6) - .1) / .9) * Af, 'Fv': q * (1.5 - .5 * (Ar / (12 * 15) - .1) / .9) * Ar}
# 9. Monoslope free roof, theta = 15, clear flow
q = q_psf(6, 45, 'C')
out['freeRoof'] = {'down': q * .85 * (1.3 + 1.6) / 2 * 12 * 30, 'up': q * .85 * (.9 + 1.3) / 2 * 12 * 30}
# 10. Dome D = 30, f = 7.5, hD = 6 with the plotted coefficients -0.25, -0.8833, -0.2: lift by strips normal to the wind
D, f = 30, 7.5; R = (D * D / 4 + f * f) / (2 * f); q = q_psf(13.5, 45, 'C'); lift = 0; n = 600; s = D / n
for i in range(n):
    for j in range(n):
        x = -D / 2 + (i + .5) * s; y = -D / 2 + (j + .5) * s
        if x * x + y * y > D * D / 4: continue
        z = math.sqrt(R * R - x * x) - (R - f); t = math.degrees(math.atan2(z, -x))
        lift -= interp(t, [0, 90, 180], [-.25, -.8833, -.2]) * s * s
out['dome'] = {'upliftA': q * (.85 * lift + .18 * math.pi * D * D / 4)}
# 11. Hill and flexible gust
kzt = hill(20, 40, 160, 30, 1.05, 4, 1.5); out['site'] = {'Kzt': kzt, 'q': q_psf(20, 40, 'C', .85, kzt), 'Gf': gust(120, 40, 25, 40, 'B', .3, .015)}
# 12. Chapter 26 commentary example, Tables C26.9-1 and C26.9-2 (printed Gf = 1.062): 600 x 100 x 100 ft, V = 132 ft/s, n = 0.2 Hz, beta = 0.01
out['commentary'] = {'Gf': gust(600 * FT, 100 * FT, 100 * FT, 90 * MPH, 'B', .2, .01), 'printed': 1.062}
print(json.dumps(out, indent=1))

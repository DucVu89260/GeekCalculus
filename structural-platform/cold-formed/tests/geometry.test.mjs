import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSection, grossProperties } from '../geometry.mjs';

const C = {
  type: 'C', depth: 200, flangeTop: 75, flangeBottom: 65, lipTop: 20, lipBottom: 16,
  thickness: 2, insideRadius: 4,
};
const Csym = { ...C, flangeTop: 65, lipTop: 16 };
const Z = { ...C, type: 'Z' };
const Zsym = { ...Csym, type: 'Z' };
const BOX = { type: 'BOX', depth: 150, width: 80, thickness: 3, insideRadius: 5 };

const props = (input) => {
  const section = buildSection(input);
  assert.equal(section.status, 'COMPUTED', section.reason);
  return grossProperties(section);
};
const near = (actual, expected, tolerance, label = '') => {
  const error = Math.abs(actual - expected) / Math.max(Math.abs(expected), 1e-300);
  assert.ok(error <= tolerance, `${label}: ${actual} vs ${expected}, relative error ${error}`);
};
const nearZero = (value, limit, label = '') => assert.ok(Math.abs(value) <= limit, `${label}: ${value}`);

// ---- Oracles. Coordinates are written out by hand; nothing here reads production elements.

/** Points of a circular arc, angles in degrees. */
const arc = (cx, cy, r, from, to, n = 2000) => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});

/** Lipped C or Z with 90 degree lips as a strip offset e outward from the inside faces (0..t). */
function strip(s, e) {
  const { depth: H, thickness: t, insideRadius: ri } = s;
  const R = ri + t;
  const r = ri + e; // bends concentric; for the Z bottom half the outside face is the other side
  const top = [
    ...arc(R, H - R, r, 180, 90),
    ...arc(s.flangeTop - R, H - R, r, 90, 0),
    [s.flangeTop - R + r, H - s.lipTop],
  ];
  if (s.type === 'C') {
    return [
      [s.flangeBottom - R + r, s.lipBottom],
      ...arc(s.flangeBottom - R, R, r, 0, -90),
      ...arc(R, R, r, -90, -180),
      ...top,
    ];
  }
  // Z bottom flange points to -x, web still spans x = 0..t, so the web's left face is the inside.
  const q = ri + (t - e);
  return [
    [t - s.flangeBottom + R - q, s.lipBottom],
    ...arc(t - s.flangeBottom + R, R, q, 180, 270),
    ...arc(t - R, R, q, 270, 360),
    ...top,
  ];
}

/** Green's theorem polygon properties. */
function polygon(points) {
  const m = { A: 0, x: 0, y: 0, xx: 0, yy: 0, xy: 0 };
  points.forEach(([x1, y1], i) => {
    const [x2, y2] = points[(i + 1) % points.length];
    const k = x1 * y2 - x2 * y1;
    m.A += k / 2;
    m.x += (k * (x1 + x2)) / 6;
    m.y += (k * (y1 + y2)) / 6;
    m.xx += (k * (x1 * x1 + x1 * x2 + x2 * x2)) / 12;
    m.yy += (k * (y1 * y1 + y1 * y2 + y2 * y2)) / 12;
    m.xy += (k * (x1 * y2 + 2 * x1 * y1 + 2 * x2 * y2 + x2 * y1)) / 24;
  });
  const f = Math.sign(m.A);
  const A = f * m.A;
  const xc = (f * m.x) / A;
  const yc = (f * m.y) / A;
  return { A, xc, yc, Ix: f * m.yy - A * yc * yc, Iy: f * m.xx - A * xc * xc, Ixy: f * m.xy - A * xc * yc };
}

/** Shear centre from shear-flow moment equilibrium, Cw from a midpoint sum on a dense midline. */
function thinWall(path, t) {
  const seg = [];
  for (let i = 0; i + 1 < path.length; i += 1) {
    const [a, b] = path[i];
    const [c, d] = path[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 0.05));
    for (let k = 0; k < n; k += 1) {
      const at = (f) => [a + (c - a) * f, b + (d - b) * f];
      const [x1, y1] = at(k / n);
      const [x2, y2] = at((k + 1) / n);
      seg.push({ x: (x1 + x2) / 2, y: (y1 + y2) / 2, dx: x2 - x1, dy: y2 - y1, a: t * Math.hypot(x2 - x1, y2 - y1) });
    }
  }
  const sum = (f) => seg.reduce((total, s) => total + f(s), 0);
  const A = sum((s) => s.a);
  const xc = sum((s) => s.x * s.a) / A;
  const yc = sum((s) => s.y * s.a) / A;
  for (const s of seg) { s.x -= xc; s.y -= yc; }
  const Ix = sum((s) => s.y ** 2 * s.a);
  const Iy = sum((s) => s.x ** 2 * s.a);
  const Ixy = sum((s) => s.x * s.y * s.a);
  const D = Ix * Iy - Ixy * Ixy;
  /** Resultant force and torque about the centroid of the flow for a shear (Vx, Vy). */
  const flow = (Vx, Vy) => {
    let Qx = 0;
    let Qy = 0;
    const out = { fx: 0, fy: 0, torque: 0 };
    for (const s of seg) {
      Qx += (s.y * s.a) / 2;
      Qy += (s.x * s.a) / 2;
      const q = -((Vy * Iy - Vx * Ixy) * Qx + (Vx * Ix - Vy * Ixy) * Qy) / D;
      out.fx += q * s.dx;
      out.fy += q * s.dy;
      out.torque += q * (s.x * s.dy - s.y * s.dx);
      Qx += (s.y * s.a) / 2;
      Qy += (s.x * s.a) / 2;
    }
    return out;
  };
  const vertical = flow(0, 1);
  const horizontal = flow(1, 0);
  near(vertical.fy, 1, 1e-5, 'oracle vertical equilibrium');
  near(horizontal.fx, 1, 1e-5, 'oracle horizontal equilibrium');
  const ex = vertical.torque;
  const ey = -horizontal.torque;
  let w = 0;
  for (const s of seg) {
    const dw = (s.x - ex) * s.dy - (s.y - ey) * s.dx;
    s.w = w + dw / 2;
    w += dw;
  }
  const mean = sum((s) => s.w * s.a) / A;
  return { xs: xc + ex, ys: yc + ey, Cw: sum((s) => (s.w - mean) ** 2 * s.a), length: A / t };
}

/** The production origin is the bounding box corner; the hand-written Z has its web at x = 0..t. */
const shift = (s) => (s.type === 'Z' ? s.flangeBottom - s.thickness : 0);

for (const [name, s] of Object.entries({ 'C unequal': C, 'C equal': Csym, 'Z unequal': Z, 'Z equal': Zsym })) {
  test(`${name}: area properties match a polygon outline`, () => {
    const p = props(s);
    const e = polygon([...strip(s, s.thickness), ...strip(s, 0).reverse()]);
    near(p.A, e.A, 1e-6, 'A');
    near(p.xc, e.xc + shift(s), 1e-6, 'xc');
    near(p.yc, e.yc, 1e-6, 'yc');
    near(p.Ix, e.Ix, 1e-6, 'Ix');
    near(p.Iy, e.Iy, 1e-6, 'Iy');
    if (name === 'C equal') assert.equal(p.Ixy, 0);
    else near(p.Ixy, e.Ixy, 1e-5, 'Ixy');
  });

  test(`${name}: shear centre, Cw and J match shear-flow integration`, () => {
    const p = props(s);
    const e = thinWall(strip(s, s.thickness / 2), s.thickness);
    nearZero(p.xc + p.xo - e.xs - shift(s), 1e-3, 'shear centre x');
    nearZero(p.yc + p.yo - e.ys, 1e-3, 'shear centre y');
    near(p.Cw, e.Cw, 1e-5, 'Cw');
    near(p.J, (e.length * s.thickness ** 3) / 3, 1e-6, 'J');
  });
}

test('sharp-corner limit: plain channel closed forms', () => {
  const t = 1e-3;
  const p = props({ ...Csym, lipTop: 0, lipBottom: 0, thickness: t, insideRadius: 0 });
  const b = 65 - t / 2;
  const h = 200 - t;
  near(p.A, t * (h + 2 * b), 1e-5, 'A');
  near(p.Ix, t * (h ** 3 / 12 + (b * h * h) / 2), 1e-4, 'Ix');
  near(t / 2 - (p.xc + p.xo), (3 * b * b) / (h + 6 * b), 1e-4, 'e');
  near(p.Cw, (t * b ** 3 * h * h * (3 * b + 2 * h)) / (12 * (6 * b + h)), 1e-4, 'Cw');
  // Monosymmetry integral, flanges and web taken as lines.
  const x = (b * b) / (2 * b + h);
  const cubic = 2 * t * (((b - x) ** 4 - x ** 4) / 4 + (((b - x) ** 2 - x ** 2) * h * h) / 8)
    - t * (x ** 3 * h + (x * h ** 3) / 12);
  const Iy = t * ((2 * ((b - x) ** 3 + x ** 3)) / 3 + h * x * x);
  const xo = -(x + (3 * b * b) / (h + 6 * b));
  near(p.betaY, cubic / Iy - 2 * xo, 1e-4, 'betaY');
});

test('sharp-corner limit: plain Z closed forms', () => {
  const t = 1e-3;
  const p = props({ ...Zsym, lipTop: 0, lipBottom: 0, thickness: t, insideRadius: 0 });
  const b = 65 - t / 2;
  const h = 200 - t;
  near(p.Iy, (2 * t * b ** 3) / 3, 1e-4, 'Iy');
  near(p.Ixy, (t * h * b * b) / 2, 1e-4, 'Ixy');
  near(p.Cw, (t * b ** 3 * h * h * (b + 2 * h)) / (12 * (2 * b + h)), 1e-4, 'Cw');
});

test('sharp-corner limit converges at first order in bend radius', () => {
  const b = 65;
  const h = 200;
  const error = (r) => {
    const t = 1e-6;
    const p = props({ ...Csym, lipTop: 0, lipBottom: 0, thickness: t, insideRadius: r });
    return Math.abs(p.Cw / ((t * b ** 3 * h * h * (3 * b + 2 * h)) / (12 * (6 * b + h))) - 1);
  };
  near(error(0.1) / error(0.05), 2, 0.01, 'error ratio');
});

test('box: rounded rectangle, Bredt torsion and closed warping', () => {
  const p = props(BOX);
  const { depth: H, width: B, thickness: t, insideRadius: ri } = BOX;
  // Rounded rectangle inertia: full rectangle less four corner spandrels.
  const solid = (b, h, r) => {
    const a = (1 - Math.PI / 4) * r * r;
    const own = r ** 4 * (1 / 3 - Math.PI / 16); // spandrel about the edge line through the arc centre
    const first = r ** 3 * (1 / 2 - 1 / 3);
    const inertia = (b1, h1) => (b1 * h1 ** 3) / 12
      - 4 * (own + 2 * (h1 / 2 - r) * first + (h1 / 2 - r) ** 2 * a);
    return { A: b * h - 4 * a, Ix: inertia(b, h), Iy: inertia(h, b) };
  };
  const out = solid(B, H, ri + t);
  const inn = solid(B - 2 * t, H - 2 * t, ri);
  near(p.A, out.A - inn.A, 1e-12, 'A');
  near(p.Ix, out.Ix - inn.Ix, 1e-11, 'Ix');
  near(p.Iy, out.Iy - inn.Iy, 1e-11, 'Iy');
  const rm = ri + t / 2;
  const Am = (B - t) * (H - t) - (4 - Math.PI) * rm * rm;
  const Lm = 2 * (B + H - 2 * t) - (8 - 2 * Math.PI) * rm;
  near(p.J, (4 * Am * Am * t) / Lm + (Lm * t ** 3) / 3, 1e-12, 'J');
  near(p.xc, B / 2, 1e-12);
  near(p.yc, H / 2, 1e-12);
  for (const key of ['Ixy', 'xo', 'yo', 'betaX', 'betaY', 'thetaDeg']) nearZero(p[key], 1e-9, key);

  const thin = 1e-3;
  const q = props({ ...BOX, thickness: thin, insideRadius: 0 });
  const b = B - thin;
  const h = H - thin;
  near(q.Cw, (thin * b * b * h * h * (b - h) ** 2) / (24 * (b + h)), 1e-3, 'Cw');
  // Warping vanishes for a sharp square; compare with the rectangle of the same wall.
  nearZero(props({ ...BOX, width: H, thickness: thin, insideRadius: 0 }).Cw / q.Cw, 1e-6, 'sharp square');

  // Rounded box: integrate one quadrant from the web middle (w = 0 by symmetry) to the flange middle.
  const quadrant = (width) => {
    const a = (width - t) / 2;
    const c = (H - t) / 2;
    const fw = c - rm;
    const ff = a - rm;
    const K = (2 * (4 * a * c - (4 - Math.PI) * rm * rm)) / (4 * (fw + ff) + 2 * Math.PI * rm);
    const start = (a - K) * fw;
    const corner = (u) => start + (rm - K) * rm * u + rm * (ff * Math.sin(u) + fw * (1 - Math.cos(u)));
    const end = corner(Math.PI / 2);
    nearZero(end + (c - K) * ff, 1e-9, 'w returns to zero at the flange middle');
    const n = 20000;
    const du = Math.PI / 2 / n;
    let bend = 0;
    for (let i = 0; i < n; i += 1) bend += corner((i + 0.5) * du) ** 2 * rm * du;
    return 4 * t * ((start ** 2 * fw) / 3 + bend + (end ** 2 * ff) / 3);
  };
  near(p.Cw, quadrant(B), 1e-7, 'rounded rectangle Cw');
  near(props({ ...BOX, width: H }).Cw, quadrant(H), 1e-7, 'rounded square Cw');
});

test('symmetry: equal C, equal Z and flipped unequal C', () => {
  const c = props(Csym);
  near(c.yc, 100, 1e-12);
  assert.equal(c.yo, 0);
  assert.ok(c.xo < 0, 'shear centre is behind the web');
  near(c.SxTop, c.SxBottom, 1e-12);
  nearZero(c.betaX, 1e-9);
  const z = props(Zsym);
  for (const key of ['xo', 'yo', 'betaX', 'betaY', 'beta1', 'beta2']) nearZero(z[key], 1e-8, key);
  near(z.xc, 64, 1e-12);

  const a = props(C);
  const b = props({
    ...C, flangeTop: C.flangeBottom, flangeBottom: C.flangeTop, lipTop: C.lipBottom, lipBottom: C.lipTop,
  });
  for (const key of ['A', 'Ix', 'Iy', 'I1', 'I2', 'J', 'Cw', 'xo', 'ro', 'betaY']) near(b[key], a[key], 1e-10, key);
  for (const key of ['Ixy', 'yo', 'thetaDeg', 'betaX']) near(b[key], -a[key], 1e-9, key);
});

test('scaling: each property follows its length power', () => {
  const k = 2.5;
  const powers = {
    A: 2, xc: 1, yc: 1, Ix: 4, Iy: 4, Ixy: 4, I1: 4, I2: 4, thetaDeg: 0, Sx: 3, Sy: 3, rx: 1, ry: 1,
    J: 4, Cw: 6, xo: 1, yo: 1, ro: 1, betaX: 1, betaY: 1, beta1: 1, beta2: 1,
  };
  for (const s of [C, Z]) {
    const big = Object.fromEntries(Object.entries(s).map(([key, v]) => [key, typeof v === 'number' ? v * k : v]));
    const p = props(s);
    const q = props(big);
    for (const [key, n] of Object.entries(powers)) near(q[key], p[key] * k ** n, 1e-9, key);
  }
});

test('principal axes diagonalise the inertia tensor', () => {
  for (const s of [C, Z]) {
    const p = props(s);
    const a = (p.thetaDeg * Math.PI) / 180;
    const about = p.Ix * Math.cos(a) ** 2 + p.Iy * Math.sin(a) ** 2 - 2 * p.Ixy * Math.sin(a) * Math.cos(a);
    near(about, p.I1, 1e-10, 'I about axis 1');
    near(p.I1 * p.I2, p.Ix * p.Iy - p.Ixy ** 2, 1e-10, 'determinant');
  }
});

test('elements form a continuous, tangent midline inside the bounding box', () => {
  for (const s of [C, Z, { ...Z, lipAngleDeg: 50 }, { ...C, lipAngleDeg: 120 }, BOX]) {
    const { elements, nodes, closed, bounds } = buildSection(s);
    const direction = (el, end) => {
      if (el.kind === 'flat') return [(el.x2 - el.x1) / el.length, (el.y2 - el.y1) / el.length];
      const [x, y] = end ? [el.x2, el.y2] : [el.x1, el.y1];
      near(Math.hypot(x - el.cx, y - el.cy), s.insideRadius + s.thickness / 2, 1e-12, 'arc radius');
      const f = Math.sign(el.sweepDeg) / el.radius;
      return [-(y - el.cy) * f, (x - el.cx) * f];
    };
    elements.forEach((el, i) => {
      const next = elements[i + 1] ?? (closed ? elements[0] : null);
      if (!next) return;
      nearZero(Math.hypot(el.x2 - next.x1, el.y2 - next.y1), 1e-9, 'gap');
      const [ax, ay] = direction(el, true);
      const [bx, by] = direction(next, false);
      near(ax * bx + ay * by, 1, 1e-12, 'tangent');
    });
    assert.equal(nodes.length, elements.length + (closed ? 0 : 1));
    for (const n of nodes) {
      assert.ok(n.x >= 0 && n.x <= bounds.width && n.y >= 0 && n.y <= bounds.height);
    }
  }
  const { bounds } = buildSection(C);
  near(bounds.width, 75, 1e-12);
  near(bounds.height, 200, 1e-12);
  near(buildSection(Z).bounds.width, 75 + 65 - 2, 1e-12);
});

test('sloped lip follows the outside-face intersection convention', () => {
  const t = 1e-4;
  const s = { ...Zsym, lipAngleDeg: 50, thickness: t, insideRadius: 0 };
  const p = props(s);
  const a = (50 * Math.PI) / 180;
  const reach = 16 * Math.cos(a);
  near(p.A, t * (200 + 2 * 65 + 2 * 16), 1e-5, 'A');
  near(buildSection(s).bounds.width, 2 * (65 + reach), 1e-5, 'overall width');
  const drop = 16 * Math.sin(a);
  const Ix = t * (200 ** 3 / 12 + 2 * 65 * 100 ** 2 + 2 * 16 * ((100 - drop / 2) ** 2 + drop ** 2 / 12));
  near(p.Ix, Ix, 1e-5, 'Ix');
});

test('missing and invalid input is reported, never defaulted', () => {
  const status = (s) => {
    const r = buildSection(s);
    if (r.status !== 'COMPUTED') assert.ok(r.reason);
    return r.status;
  };
  assert.equal(status(undefined), 'INPUT_REQUIRED');
  assert.equal(status({ ...C, type: undefined }), 'INPUT_REQUIRED');
  assert.equal(status({ ...C, type: 'HAT' }), 'NOT_APPLICABLE');
  for (const key of ['depth', 'flangeTop', 'flangeBottom', 'lipTop', 'lipBottom', 'thickness', 'insideRadius']) {
    assert.equal(status({ ...C, [key]: undefined }), 'INPUT_REQUIRED', key);
    assert.equal(status({ ...C, [key]: -1 }), 'INPUT_REQUIRED', key);
    assert.equal(status({ ...C, [key]: NaN }), 'INPUT_REQUIRED', key);
  }
  assert.equal(status({ ...C, thickness: 0 }), 'INPUT_REQUIRED');
  assert.equal(status({ ...BOX, width: undefined }), 'INPUT_REQUIRED');
  assert.equal(status({ ...C, lipAngleDeg: null }), 'INPUT_REQUIRED');
  assert.equal(status({ ...C, lipAngleDeg: 180 }), 'NOT_APPLICABLE');
  assert.equal(grossProperties(undefined).status, 'INPUT_REQUIRED');
  assert.equal(grossProperties(buildSection({ ...C, type: 'HAT' })).status, 'NOT_APPLICABLE');
});

test('flats must stay positive', () => {
  // Outside bend radius is 6 mm.
  assert.equal(buildSection({ ...C, lipTop: 6 }).status, 'NOT_APPLICABLE');
  assert.equal(buildSection({ ...C, lipTop: 6.01 }).status, 'COMPUTED');
  assert.equal(buildSection({ ...C, flangeTop: 12 }).status, 'NOT_APPLICABLE');
  assert.equal(buildSection({ ...C, flangeTop: 6.5, lipTop: 0 }).status, 'COMPUTED');
  assert.equal(buildSection({ ...BOX, width: 16 }).status, 'NOT_APPLICABLE');
});

test('lips must not collide', () => {
  const lips = (lipTop, lipBottom, extra) => buildSection({ ...Csym, lipTop, lipBottom, ...extra });
  assert.equal(lips(100, 100).status, 'NOT_APPLICABLE'); // tips touch
  assert.match(lips(110, 100).reason, /collide/);
  assert.equal(lips(99.9, 100).status, 'COMPUTED');
  assert.equal(lips(110, 100, { flangeTop: 75 }).status, 'COMPUTED'); // lips pass side by side
  assert.equal(lips(90, 16, { lipAngleDeg: 150 }).status, 'NOT_APPLICABLE'); // lip reaches the web
  assert.equal(buildSection({ ...Zsym, lipTop: 110, lipBottom: 100 }).status, 'COMPUTED');
});

test('unlipped sections have three flats and two bends', () => {
  for (const type of ['C', 'Z']) {
    const { elements } = buildSection({ ...C, type, lipTop: 0, lipBottom: 0 });
    assert.deepEqual(elements.map((el) => el.role), ['flange', 'corner', 'web', 'corner', 'flange']);
  }
});

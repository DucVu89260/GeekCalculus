/**
 * Cold-formed section geometry and gross properties (C, Z, closed BOX).
 *
 * Original implementation from thin-walled beam theory. Units: mm, degrees.
 * Axes: x horizontal, y vertical up, origin at the bottom-left of the bounding box.
 *
 * Input conventions
 * - depth, flange, lip and width are out-to-out; insideRadius is the inside bend radius;
 *   thickness is the uniform base steel thickness.
 * - C: web on the left, flanges point to +x. Z: top flange points to +x, bottom flange to -x.
 * - Unlipped flange: pass lip = 0 explicitly.
 * - lipAngleDeg is the bend angle from the flange line to the lip: 90 = perpendicular lip,
 *   less than 90 = lip flares outward, more than 90 = lip folds back towards the web.
 *   For angles other than 90, flange and lip are measured to the intersection of their
 *   outside faces, which reduces to the ordinary out-to-out dimension at 90.
 *
 * Property conventions
 * - A, centroid, I, S, r and the cubic moments in beta are exact for the solid shape
 *   (rectangles plus annular sectors).
 * - Shear centre, Cw and J use the midline thin-wall model.
 * - I1 >= I2; thetaDeg is the angle from +x to axis 1, counter-clockwise positive.
 * - Sx, Sy are I / (largest fibre distance) on the x-y axes. When Ixy is not zero they are
 *   not by themselves the elastic stress under unconstrained bending.
 * - xo, yo: shear centre minus centroid, signed, on the x-y axes.
 * - betaY = (1/Iy) * integral of x(x^2 + y^2) dA - 2 xo. AISI's j parameter is betaY / 2 for a
 *   section symmetric about x. beta1, beta2 are the same quantity on the principal axes and are
 *   the ones to use when Ixy is not zero.
 */

const RAD = Math.PI / 180;
const TOUCH = 1e-9;

const REFERENCES = Object.freeze([
  'Area properties: exact integration over rectangles and annular sectors',
  'Shear centre and Cw: Vlasov sectorial coordinates on the midline',
  'J open: sum of L t^3 / 3; J closed: Bredt 4 Am^2 t / Lm plus Lm t^3 / 3',
]);

const inputRequired = (reason) => ({ status: 'INPUT_REQUIRED', reason });
const notApplicable = (reason) => ({ status: 'NOT_APPLICABLE', reason });

// ---------------------------------------------------------------- section building

const FIELDS = {
  C: ['depth', 'flangeTop', 'flangeBottom', 'lipTop', 'lipBottom', 'thickness', 'insideRadius'],
  Z: ['depth', 'flangeTop', 'flangeBottom', 'lipTop', 'lipBottom', 'thickness', 'insideRadius'],
  BOX: ['depth', 'width', 'thickness', 'insideRadius'],
};
const MAY_BE_ZERO = new Set(['lipTop', 'lipBottom', 'insideRadius']);

function readInput(raw) {
  if (raw === null || typeof raw !== 'object') return inputRequired('Section input is required.');
  if (raw.type === undefined || raw.type === null || raw.type === '') {
    return inputRequired('type is required: C, Z or BOX.');
  }
  if (!Object.hasOwn(FIELDS, raw.type)) {
    return notApplicable(`Section type ${String(raw.type)} is not supported; use C, Z or BOX.`);
  }
  const input = { type: raw.type };
  for (const name of FIELDS[raw.type]) {
    const value = raw[name];
    const zeroOk = MAY_BE_ZERO.has(name);
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      const hint = name.startsWith('lip') ? ' Use 0 for an unlipped flange.' : '';
      return inputRequired(`${name} is required as a finite number in mm.${hint}`);
    }
    if (value < 0 || (value === 0 && !zeroOk)) {
      return inputRequired(`${name} must be ${zeroOk ? 'zero or positive' : 'positive'}.`);
    }
    input[name] = value;
  }
  if (raw.type !== 'BOX') {
    const angle = raw.lipAngleDeg === undefined ? 90 : raw.lipAngleDeg;
    if (typeof angle !== 'number' || !Number.isFinite(angle)) {
      return inputRequired('lipAngleDeg must be a finite number in degrees.');
    }
    if (angle <= 0 || angle >= 180) {
      return notApplicable('lipAngleDeg must be between 0 and 180 degrees.');
    }
    input.lipAngleDeg = angle;
  }
  return { status: 'COMPUTED', input };
}

/** Ordered flats; `turn` is the signed bend (degrees, CCW positive) after each flat. */
function layout(input) {
  const { type, depth, thickness, insideRadius } = input;
  const outer = insideRadius + thickness;
  if (type === 'BOX') {
    const wall = (id, role, size) => ({ id, role, flat: size - 2 * outer, turn: -90 });
    return {
      closed: true,
      heading: 90,
      flats: [
        wall('web-left', 'web', depth),
        wall('flange-top', 'flange', input.width),
        wall('web-right', 'web', depth),
        wall('flange-bottom', 'flange', input.width),
      ],
    };
  }
  const angle = input.lipAngleDeg;
  const setback = outer * Math.tan((angle / 2) * RAD);
  // Traversal: bottom lip tip, bottom flange, web, top flange, top lip tip.
  const sign = type === 'C' ? -1 : 1; // bend direction of the two bottom bends
  const flats = [];
  if (input.lipBottom > 0) {
    flats.push({ id: 'lip-bottom', role: 'lip', flat: input.lipBottom - setback, turn: sign * angle });
  }
  flats.push({
    id: 'flange-bottom', role: 'flange', turn: sign * 90,
    flat: input.flangeBottom - outer - (input.lipBottom > 0 ? setback : 0),
  });
  flats.push({ id: 'web', role: 'web', flat: depth - 2 * outer, turn: -90 });
  flats.push({
    id: 'flange-top', role: 'flange', turn: -angle,
    flat: input.flangeTop - outer - (input.lipTop > 0 ? setback : 0),
  });
  if (input.lipTop > 0) {
    flats.push({ id: 'lip-top', role: 'lip', flat: input.lipTop - setback, turn: 0 });
  }
  const flangeHeading = type === 'C' ? 180 : 0;
  return {
    closed: false,
    heading: input.lipBottom > 0 ? flangeHeading - sign * angle : flangeHeading,
    flats,
  };
}

function trace({ closed, heading, flats }, thickness, radius) {
  const elements = [];
  let x = 0;
  let y = 0;
  let direction = heading;
  flats.forEach((item, index) => {
    const x2 = x + item.flat * Math.cos(direction * RAD);
    const y2 = y + item.flat * Math.sin(direction * RAD);
    elements.push({
      id: item.id, role: item.role, kind: 'flat', thickness, length: item.flat,
      x1: x, y1: y, x2, y2,
    });
    x = x2;
    y = y2;
    if (!closed && index === flats.length - 1) return;
    const side = Math.sign(item.turn); // +1: centre on the left of travel
    const cx = x + radius * Math.cos((direction + side * 90) * RAD);
    const cy = y + radius * Math.sin((direction + side * 90) * RAD);
    const startDeg = direction - side * 90;
    const end = (startDeg + item.turn) * RAD;
    const next = flats[(index + 1) % flats.length];
    elements.push({
      id: `corner-${item.id}-${next.id}`, role: 'corner', kind: 'arc', thickness,
      length: radius * Math.abs(item.turn) * RAD,
      x1: x, y1: y, x2: cx + radius * Math.cos(end), y2: cy + radius * Math.sin(end),
      cx, cy, radius, startDeg, sweepDeg: item.turn,
    });
    x = cx + radius * Math.cos(end);
    y = cy + radius * Math.sin(end);
    direction += item.turn;
  });
  return elements;
}

/** Point at fraction u along an element, offset n to the outward/radial or left side. */
function pointAt(el, u, n = 0) {
  if (el.kind === 'flat') {
    const dx = (el.x2 - el.x1) / el.length;
    const dy = (el.y2 - el.y1) / el.length;
    return [el.x1 + u * el.length * dx - n * dy, el.y1 + u * el.length * dy + n * dx];
  }
  const phi = (el.startDeg + u * el.sweepDeg) * RAD;
  return [el.cx + (el.radius + n) * Math.cos(phi), el.cy + (el.radius + n) * Math.sin(phi)];
}

function bounds(elements) {
  const box = { xMin: Infinity, xMax: -Infinity, yMin: Infinity, yMax: -Infinity };
  const add = ([x, y]) => {
    box.xMin = Math.min(box.xMin, x);
    box.xMax = Math.max(box.xMax, x);
    box.yMin = Math.min(box.yMin, y);
    box.yMax = Math.max(box.yMax, y);
  };
  for (const el of elements) {
    const stations = [0, 1];
    if (el.kind === 'arc') {
      // Extremes of a circle are at multiples of 90 degrees.
      for (let q = -8; q <= 8; q += 1) {
        const u = (q * 90 - el.startDeg) / el.sweepDeg;
        if (u > 0 && u < 1) stations.push(u);
      }
    }
    for (const u of stations) {
      add(pointAt(el, u, el.thickness / 2));
      add(pointAt(el, u, -el.thickness / 2));
    }
  }
  return box;
}

function quads(el) {
  const count = el.kind === 'arc' ? 24 : 1;
  const h = el.thickness / 2;
  return Array.from({ length: count }, (_, i) => [
    pointAt(el, i / count, h), pointAt(el, (i + 1) / count, h),
    pointAt(el, (i + 1) / count, -h), pointAt(el, i / count, -h),
  ]);
}

/** Separating-axis test for convex polygons; contact counts as a collision. */
function overlaps(a, b) {
  for (const polygon of [a, b]) {
    for (let i = 0; i < polygon.length; i += 1) {
      const [x1, y1] = polygon[i];
      const [x2, y2] = polygon[(i + 1) % polygon.length];
      const size = Math.hypot(x2 - x1, y2 - y1);
      if (size === 0) continue; // inner edge of a bend with zero inside radius
      const nx = (y1 - y2) / size;
      const ny = (x2 - x1) / size;
      const pa = a.map(([x, y]) => x * nx + y * ny);
      const pb = b.map(([x, y]) => x * nx + y * ny);
      if (Math.max(...pa) < Math.min(...pb) - TOUCH || Math.max(...pb) < Math.min(...pa) - TOUCH) {
        return false;
      }
    }
  }
  return true;
}

function findCollision(elements) {
  const shapes = elements.map(quads);
  // Elements up to two apart share a bend or a flat and cannot overlap when flats are positive.
  for (let i = 0; i < elements.length; i += 1) {
    for (let j = i + 3; j < elements.length; j += 1) {
      if (shapes[i].some((a) => shapes[j].some((b) => overlaps(a, b)))) {
        return [elements[i].id, elements[j].id];
      }
    }
  }
  return null;
}

export function buildSection(raw) {
  const read = readInput(raw);
  if (read.status !== 'COMPUTED') return read;
  const { input } = read;
  const plan = layout(input);
  const short = plan.flats.find((item) => !(item.flat > TOUCH));
  if (short) {
    return notApplicable(
      `${short.id} has no flat length (${short.flat.toFixed(3)} mm) after deducting thickness and bend radius.`,
    );
  }
  const elements = trace(plan, input.thickness, input.insideRadius + input.thickness / 2);
  if (!plan.closed) {
    const hit = findCollision(elements);
    if (hit) return notApplicable(`Section parts collide: ${hit[0]} and ${hit[1]}.`);
  }
  const box = bounds(elements);
  for (const el of elements) {
    for (const key of ['x1', 'x2', 'cx']) if (key in el) el[key] -= box.xMin;
    for (const key of ['y1', 'y2', 'cy']) if (key in el) el[key] -= box.yMin;
  }
  const nodes = elements.map((el) => ({ x: el.x1, y: el.y1 }));
  if (!plan.closed) {
    const last = elements[elements.length - 1];
    nodes.push({ x: last.x2, y: last.y2 });
  }
  return {
    status: 'COMPUTED',
    input,
    closed: plan.closed,
    elements,
    nodes,
    bounds: { width: box.xMax - box.xMin, height: box.yMax - box.yMin },
  };
}

// ---------------------------------------------------------------- integration

/** Gauss-Legendre rule on [0, 1], nodes by Newton iteration on the Legendre polynomial. */
function gaussRule(n) {
  return Array.from({ length: n }, (_, i) => {
    let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
    let slope = 1;
    for (let pass = 0; pass < 50; pass += 1) {
      let p = 1;
      let previous = 0;
      for (let k = 1; k <= n; k += 1) {
        [p, previous] = [((2 * k - 1) * z * p - (k - 1) * previous) / k, p];
      }
      slope = (n * (z * p - previous)) / (z * z - 1);
      const step = p / slope;
      z -= step;
      if (Math.abs(step) < 1e-15) break;
    }
    return { u: (1 + z) / 2, w: 1 / ((1 - z * z) * slope * slope) };
  });
}

const ALONG = gaussRule(16);
const THROUGH = gaussRule(4);

/** Integration points over the solid area. */
function areaPoints(elements) {
  const points = [];
  for (const el of elements) {
    for (const s of ALONG) {
      for (const q of THROUGH) {
        const n = (q.u - 0.5) * el.thickness;
        const stretch = el.kind === 'arc' ? (el.radius + n) / el.radius : 1;
        const [x, y] = pointAt(el, s.u, n);
        points.push({ x, y, dA: s.w * q.w * el.length * el.thickness * stretch });
      }
    }
  }
  return points;
}

/** Sectorial coordinate swept from the element start to fraction u, about pole (px, py). */
function sweptSector(el, u, px, py) {
  if (el.kind === 'flat') {
    return u * ((el.x1 - px) * (el.y2 - el.y1) - (el.y1 - py) * (el.x2 - el.x1));
  }
  const a = el.startDeg * RAD;
  const b = (el.startDeg + u * el.sweepDeg) * RAD;
  return el.radius * (el.radius * (b - a)
    + (el.cx - px) * (Math.sin(b) - Math.sin(a))
    - (el.cy - py) * (Math.cos(b) - Math.cos(a)));
}

/** Midline points with x, y from the midline centroid and the sectorial coordinate w. */
function midlineModel(section) {
  const { elements, closed } = section;
  const length = elements.reduce((sum, el) => sum + el.length, 0);
  let cx = 0;
  let cy = 0;
  for (const el of elements) {
    for (const s of ALONG) {
      const [x, y] = pointAt(el, s.u);
      cx += (x * s.w * el.length) / length;
      cy += (y * s.w * el.length) / length;
    }
  }
  const total = elements.reduce((sum, el) => sum + sweptSector(el, 1, cx, cy), 0);
  // Closed cell of uniform thickness: remove the constant Bredt shear strain.
  const release = closed ? total / length : 0;
  const points = [];
  let w = 0;
  for (const el of elements) {
    for (const s of ALONG) {
      const [x, y] = pointAt(el, s.u);
      points.push({
        x: x - cx,
        y: y - cy,
        w: w + sweptSector(el, s.u, cx, cy) - release * s.u * el.length,
        dA: s.w * el.length * el.thickness,
      });
    }
    w += sweptSector(el, 1, cx, cy) - release * el.length;
  }
  return { cx, cy, length, points, enclosedArea: closed ? Math.abs(total) / 2 : 0 };
}

const integrate = (points, f) => points.reduce((sum, p) => sum + f(p) * p.dA, 0);
/** Remove round-off that is negligible against the natural scale of the quantity. */
const clean = (value, scale) => (Math.abs(value) <= 1e-11 * scale ? 0 : value);

function warping(section) {
  const { cx, cy, length, points, enclosedArea } = midlineModel(section);
  const Ix = integrate(points, (p) => p.y * p.y);
  const Iy = integrate(points, (p) => p.x * p.x);
  const Ixy = integrate(points, (p) => p.x * p.y);
  const Wx = integrate(points, (p) => p.w * p.x);
  const Wy = integrate(points, (p) => p.w * p.y);
  // Pole (px, py) that makes the sectorial coordinate orthogonal to x and y.
  const det = Ix * Iy - Ixy * Ixy;
  const px = (Iy * Wy - Ixy * Wx) / det;
  const py = (Ixy * Wy - Ix * Wx) / det;
  const sector = (p) => p.w - px * p.y + py * p.x;
  const mean = integrate(points, sector) / integrate(points, () => 1);
  const Cw = integrate(points, (p) => (sector(p) - mean) ** 2);
  return { xs: cx + px, ys: cy + py, Cw, length, enclosedArea };
}

export function grossProperties(section) {
  if (!section || typeof section !== 'object') return inputRequired('A built section is required.');
  if (section.status !== 'COMPUTED') {
    return {
      status: section.status ?? 'INPUT_REQUIRED',
      reason: section.reason ?? 'A section from buildSection is required.',
    };
  }
  const { elements, closed, bounds: size, input: { thickness: t } } = section;
  const points = areaPoints(elements);
  const A = integrate(points, () => 1);
  const xc = integrate(points, (p) => p.x) / A;
  const yc = integrate(points, (p) => p.y) / A;
  const Ix = integrate(points, (p) => (p.y - yc) ** 2);
  const Iy = integrate(points, (p) => (p.x - xc) ** 2);
  const Ixy = clean(integrate(points, (p) => (p.x - xc) * (p.y - yc)), Ix + Iy);

  const middle = (Ix + Iy) / 2;
  const spread = Math.hypot((Ix - Iy) / 2, Ixy);
  const I1 = middle + spread;
  const I2 = middle - spread;
  const theta = spread <= 1e-11 * middle ? 0 : 0.5 * Math.atan2(-2 * Ixy, Ix - Iy) + 0;

  const span = Math.max(size.width, size.height);
  const { xs, ys, Cw, length, enclosedArea } = warping(section);
  const xo = clean(xs - xc, span);
  const yo = clean(ys - yc, span);
  const wall = (length * t ** 3) / 3;
  const J = closed ? (4 * enclosedArea ** 2 * t) / length + wall : wall;

  // Monosymmetry on axes rotated by `angle`: betaU for bending about u, betaV about v.
  const beta = (angle, Iu, Iv) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const cubic = (pick) => clean(integrate(points, (p) => {
      const x = p.x - xc;
      const y = p.y - yc;
      return pick(x * c + y * s, y * c - x * s) * (x * x + y * y);
    }), A * span ** 3);
    return {
      betaU: cubic((u, v) => v) / Iu - 2 * (yo * c - xo * s),
      betaV: cubic((u) => u) / Iv - 2 * (xo * c + yo * s),
    };
  };
  const geometric = beta(0, Ix, Iy);
  const principal = beta(theta, I1, I2);

  const SxTop = Ix / (size.height - yc);
  const SxBottom = Ix / yc;
  const SyLeft = Iy / xc;
  const SyRight = Iy / (size.width - xc);
  const rx = Math.sqrt(Ix / A);
  const ry = Math.sqrt(Iy / A);
  return {
    status: 'COMPUTED',
    A, xc, yc, Ix, Iy, Ixy, I1, I2,
    thetaDeg: theta / RAD,
    Sx: Math.min(SxTop, SxBottom), Sy: Math.min(SyLeft, SyRight),
    SxTop, SxBottom, SyLeft, SyRight,
    rx, ry, J, Cw, xo, yo,
    ro: Math.sqrt(rx * rx + ry * ry + xo * xo + yo * yo),
    betaX: geometric.betaU, betaY: geometric.betaV,
    beta1: principal.betaU, beta2: principal.betaV,
    midlineLength: length,
    references: [...REFERENCES],
  };
}

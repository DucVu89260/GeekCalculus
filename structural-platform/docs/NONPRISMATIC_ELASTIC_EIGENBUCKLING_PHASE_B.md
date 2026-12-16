# Symmetric I/H — Nonprismatic Elastic Buckling (Phase B)

**Scope:** Research/verification workspace embedded in Steel Design > Component > Symmetric I/H, for both manual browser calculator and SAP2000 Component iframe. **Not a complete AISC Design Guide 25 member design.**

## 1. Solver

- Browser/public kernel: `structural-platform/frontend/vue/public/nonprismatic-eigenbuckling.mjs`.
- Hermite Euler–Bernoulli beam-column FE (two DOF per node: lateral displacement and rotation); numeric 4-point Gauss quadrature of variable `EI(x)` and consistent unit geometric stiffness.
- Solve generalized eigenproblem `[K - Pcr Kg]v=0`; power iteration of `K^-1 Kg` via Cholesky; return **first** positive elastic flexural eigenvalue only.
- Units: all lengths **mm**, `E` **MPa = N/mm²**, `Pcr` **kN**.
- Spline shape is **piecewise linear geometric dimensions** between user-specified station profiles; the second moment of area is recalculated at quadrature positions. It is not an interpolation of Ix, a SAP2000 EI33 variation or a verified torsional mode.
- Major and minor planes are separate. Pinned/fixed/free boundaries and intermediate **lateral displacement** braces are assumed ideal; brace rotations remain continuous across a brace node, unless the span is explicitly isolated and modeled with its own pinned ends.
- Input/profile constraints: positive geometric dimensions, strictly increasing stations, no exterior braces, at least one translational restraint. Geometric stiffness represents **constant compressive axial force**. Not valid for materially nonuniform axial load, sway frames, warping, shear deformation or torsion.

## 2. First-edition DG25 worked examples

**Source:** AISC Design Guide 25, *Frame Design Using Web-Tapered Members* (first ed. 2010/2011). These tests do **not** verify DG25 second ed. (2022).

### Example 5.2 — Tapered Column with Simple Bracing

- Geometry: web height **12 → 24 in.** over member length **144 in.**; built-up equal flanges `6 × 1/4 in.` top/bottom; web thickness `1/8 in.`. `E=29,000 ksi`, `Fy=55 ksi`.
- In-plane pinned–pinned first elastic flexural buckling eigenvalue `Pex`: published **3,980 kip** (successive approximations) and **3,990 kip** (approximate Eq 4.5-4). The FEM test uses a **2.5% tolerance** against the 3,980-kip benchmark, with mesh convergence separately checked.
- Lower **90-in. out-of-plane braced segment**, isolated PIN–PIN: published `Pey=318 kip` using middle-section `Iy=9.00 in^4`. The FE test uses the same isolated segment and compares within **2.5%**.
- For the **whole 144-in. column with a lateral brace at 90 in.**, a continuous rotational DOF across the brace increases the full-member eigenvalue relative to the isolated simply supported span. The solver reports the two different mathematical models separately; **do not mislabel** the whole-member value as the published 318-kip segment result.
- The **fixed-geometry published Example 5.2 benchmark** now also evaluates first-edition `Qs`, `Qa`, `Fcr`, and `Pn` at the critical sections for all three flexural stability modes (in-plane whole column, out-of-plane lower and upper unbraced segments). Printed nominal values **168 / 139 / 158 kip**, respectively, and lower out-of-plane buckling governs; printed LRFD/ASD ratios **0.0903 / 0.0901**. The numerical checks use explicit **2.5% strength/eigenvalue** and **2–3% ratio** relative tolerances to account for the guide's rounded intermediate values. This is a **published example-only** function; it is not generalized to arbitrary SAP members.
- For real members, compressive strength `Pn` additionally requires proper second-order analysis, inelastic buckling and slender-element reductions for the **actual** geometry and material, plus all applicable torsional and flexural-torsional stability limits, braces and other checks. No automatic PASS is claimed.

### Example 5.3 — Doubly Symmetric Section Tapered Beam

- The UI runs the prior separately validated numerical benchmark kernel `dg25-example53-ltb.mjs` (first edition) for the **lower unbraced length deep end**.
- Available published checks: stress-based `Cb`, `Rpg`, `Fe,LTB`, `Mn,LTB`, `Mn,FLB`, `Mn,TFR` and their LRFD/ASD D/C.
- It does **not** use the new *flexural* Euler eigen solver as if it were lateral-torsional buckling. LTB requires a separate coupled torsion/warping mode.
- This worked-example check is isolated from the ordinary AISC360-10 prismatic member PASS/FAIL module.

## 3. Material defaults and source integrity

| Preset | Fy (MPa) | E (MPa) | G (MPa) | Fu |
|---|---:|---:|---:|---|
| Fy 345 | 345 | 200,000 | 77,200 | user must supply from product specification |
| Fy 450 | 450 | 200,000 | 77,200 | user must supply from product specification |

- **E and G are steel modulus defaults**, not Fy-dependent strength grades; they are editable when a verified material basis differs.
- The old UI permanently forced `E=200000` and `G=77200` on repaint; this was changed to use **defaults only when blank**, allowing declared values to remain.
- **SAP2000-origin input:** preset click is disallowed rather than silently overwriting original SAP material provenance. Research taper geometry starts blank; users must explicitly enter dimensions or click 'Copy current prismatic I/H' to populate *equal* endpoints (not a fabricated taper).
- **Printed DG25 examples** explicitly use their own `E=29,000 ksi`, `Fy=55 ksi` and fixed dimensions, never the user-provided 345/450 material presets.

## 4. Test commands

```sh
node --test structural-platform/tests/nonprismatic-elastic-buckling.test.cjs
node --test structural-platform/tests/aisc-dg25-example52-compression.test.cjs
node --test structural-platform/tests/symmetric-ih-dg25-ui.test.cjs
node --test structural-platform/tests/aisc-dg25-example53-benchmark.test.cjs
node --test structural-platform/tests/aisc-dg25-station-mapping.test.cjs
```

Automated tests cover prismatic Euler pin-pin/fixed-fixed, tapered stiffness monotonicity and mesh refinement, DG25 first-edition Example 5.2 both elastic eigenvalue comparisons, initial material presets, input-safety guards, embedded UI parity, the dedicated Example 5.2 first-edition `Q/Fcr/Pn` benchmark, and the separately verified Example 5.3 resistance branch.

## 5. Mandatory engineering blockers

`ELASTIC_EIGENVALUE_ONLY` is **not a code-compliant compression capacity**. Missing checks include torsional/flexural-torsional buckling, lateral-torsional buckling, inelastic compression resistance, local plate buckling reduction, shears, P-M interactions, second-order stability, frame sway, brace stiffness/capacity and code edition parity. Do not replace the existing nonprismatic `REVIEW_REQUIRED` SAP2000 summary status with PASS based on this solver.

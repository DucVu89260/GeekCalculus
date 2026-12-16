# Steel Design — Symmetric I/H and Crane Beam AISC 360-10 Review

**Status:** targeted code change + unit tests committed; **full engineering signoff pending**. This document does not certify the two components or any field design.

## Present source audit

### Symmetric I/H
Source inspected: `frontend/vue/public/hi-doubly-symmetric-aisc360-10.html`. This existing dedicated page supports separate ASD/LRFD radio inputs and explicitly warns that switching method does not convert load combinations. The implementation contains AISC 360-10 members' sections B4, E, F, G, H and review-blocking branches. The current page is **not** a generic project-specific design model: it takes member forces and restraints as inputs, not structural actions on a complete kèo/cột/canopy/dầm.

### Crane Beam
Source inspected: `frontend/vue/src/components/CraneBeamView.vue`. Initially this page calculated gross section properties and a preliminary, interior-only J10.2 ASD web-yielding check; other checks were tagged unverified. This branch:
- aligns the page hierarchy visually with Symmetric I/H (intro / index / inputs / properties / checks / detailed traces)
- adds explicit ASD/LRFD selection (forces supplied by the caller must match method)
- separates the audited J10.2 check into a pure function with nominal resistance, φ, Ω, utilization and equation reference
- selects J10-2 for end distance > d and J10-3 for end distance ≤ d
- validates the end reaction bearing-length minimum
- expands **visible pending** limit-state rows for crane wheel bearing, top-flange minor-axis, local buckling and fatigue
- adds deterministic unit tests to the Vue npm test script.

**Do not claim** that F4/F6/G/H/J10.3+ and fatigue are completed; they remain NOT VERIFIED.

## Applicable member work categories

| Application | Required review (AISC 360-10) | Boundary conditions outside section resistance |
|---|---|---|
| Kèo / roof rafter | B4, D/E for axial, F2–F5 major-axis bending, F6 minor, G shear, H combined action, L serviceability | bracing of compression flange, effective unbraced length Lb, frame stability (C), lateral loads, taper/non-prismatic profile; canopy suction reverses flange in compression |
| Cột / column | B4, E, F, G, H; C for system stability, J as required at joints | KLx/KLy, moment gradient, second-order P-Delta/P-delta, end fixity, sway, notional loads, frame analysis |
| Dầm / beam | F, G, J10 concentrated reactions, H if combined forces; L serviceability | bearing loads, lateral restraints and Cb, deck restraint is not automatic, reaction/end zones |
| Canopy member | D/E/F/G/H depending on action; L serviceability | suction/downward reversal, uplift, local lateral-torsional buckling, cantilever end restraint, torsion from eccentric wind loads; ASCE 7-10 provides loads, not AISC member resistance |
| Crane runway beam | F4/F6 for asymmetric section as applicable, G, H, J10, Appendix 3 | moving wheel load positions, lateral forces, load combinations, rail eccentricity, fatigue cycles and category, crane serviceability criteria |

No separate AISC 360-10 `canopy design formula` is assumed: the correct member limit states depend on forces, cross-section and bracing.

## Crane Beam acceptance checklist
1. Material and section source: Fyw for web, Fy for flanges, different material grades if applicable; non-prismatic geometry and built-up welds.
2. Compression flange yielding (F4), LTB (F4), flange local buckling (F4), tension flange yielding (F4) with correct source formulas.
3. Minor-axis bending of loaded top flange (F6) using correct load distribution and lateral restraint.
4. Interaction of major/minor bending and axial if present (H); check rail eccentricity and torsion separately.
5. Shear (G), longitudinal axial effects where relevant (D/E), fatigue under repeated stress range (Appendix 3).
6. Wheel-load checks (J10.1–J10.5), bearing load transfer, near-end factors, sidesway and web compression; transverse stiffeners and doubler plates (J10.8–J10.9).
7. Serviceability: displacement/rotation and differential runway alignment according to crane/service project criteria (not a fabricated AISC numerical limit).
8. Output per limit state: Rn, phi, Omega, demand, available, D/C, section/axis/method/reference, PASS/FAIL only where all relevant prerequisites are satisfied; otherwise REVIEW_REQUIRED.

## Independent calculations and test commands

J10.2 Eq. J10-2: `Rn = Fyw * tw * (5*k + lb)`, with distance from member end > d.
J10.2 Eq. J10-3: `Rn = Fyw * tw * (2.5*k + lb)`, with distance from member end <= d.
J10.2: `phi=1.00` LRFD; `Omega=1.50` ASD. Use MPa × mm² ÷ 1000 for kN.

Worked arithmetic test: `Fyw=345 MPa, tw=8 mm, k=16 mm, lb=100 mm, d=600 mm, Pu/Pa supplied independently`. J10-2 `Rn=496.8 kN`, ASD available `331.2 kN`. J10-3 `Rn=386.4 kN`; LRFD available `386.4 kN`.

Run from `structural-platform`:

```sh
node --test tests/crane-j10.test.mjs
cd frontend/vue
npm ci
npm test
npm run typecheck
npm run build
```

Also run the existing browser smoke tests, SAP2000 handoff tests, independently worked examples and backend tests. No CI/test run was observed during this work because the repository could not be cloned or built in the current execution environment.

## Known engineering blockers

- Symmetric I/H is a doubly symmetric member solver, not a finite element structural analysis of a rafter/column/canopy. It must not infer support conditions or Lb without project input.
- Existing Crane Beam slenderness classification is a screening display, NOT a verified Table B4.1b/F4/F5 member acceptance branch; hc/hp and actual compression flange still require correct implementation.
- Current J10.2 assumes `Fy` applies to web steel (`Fyw`), and requires load transfer review.
- No complete moving-load envelope, fatigue capacity, top-flange biaxial stress or all J10 modes are currently implemented.
- Crane Beam only supports asymmetric I/H geometry as currently coded; do not market it as generally valid for symmetric, tapered or boxed crane beams.

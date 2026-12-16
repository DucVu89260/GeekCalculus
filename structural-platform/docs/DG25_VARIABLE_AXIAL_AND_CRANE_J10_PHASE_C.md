# Phase C — variable axial flexural eigenvalue and local crane wheel checks
2026-12-16 · scoped calculation only · REVIEW_REQUIRED

## Nonprismatic I/H
Reference: AISC Design Guide 25, 2nd ed. (2022, based on AISC 360-16), conceptual method explained by AISC Modern Steel Construction, March 2022, “Nonprismatic Progress”, https://www.aisc.org/globalassets/modern-steel/archives/2022/march2022.pdf (unifying concept). Not a migration of general DG25 2022 strength equations to AISC 360-10.

The existing Hermite beam solver assembles K = ∫ EI B2ᵀB2 dx. For the new explicitly supplied continuous piecewise-linear nonnegative reference compression, KG = ∫ Nref(x) B1ᵀB1 dx; solve K v = γe KG v. Geometry and axial-profile slope-change stations and brace locations are exact mesh boundaries. Nref is entered in kN, converted to N; E MPa, x mm, γe dimensionless. At each input geometry/load station Fe = γe Nref/Ag. Zero compression is not a local strength check (null Fe), not an error or fabricated positive stress. The previous uniform Pcr API remains separate and rejects an axial profile rather than ignoring it. Input is not inferred from SAP axes/envelopes. No strength-result insertion.

Validation:
- Independent Euler uniform reference: γe × Nref = π²EI/L². Doubling reference force halves γe. 
- Greenhill self-weight column (constant I, fixed-free, reference N decreasing linearly to zero): critical base force = 7.8373 EI/L². MIT Structural Mechanics lecture 10, https://ocw.mit.edu/courses/2-080j-structural-mechanics-fall-2013/68c42799d8ec61fe7933cc5f7f74f8c1_MIT2_080JF13_Lecture10.pdf; 6000 mm, E 200000 MPa, h400/bf200/tf10/tw8, base Nref 100 kN. Expected γe 82.167414, FEM 82.167912 (0.00061% difference).
- Taper with geometry station 2170 mm and load station 3170 mm: mesh 40/80, relative difference <0.1%; exact knot positions and station Fe checked.
- Previous first-edition Example 5.2 still produces 3978.52 kip major (published 3980), 318.11 kip isolated lower segment (published 318).

Limits: no axial discontinuities, signed tension-compression profiles, imperfection, partial fixity, frame-level instability, coupled twist/warping/LTB or inelastic/strength limit states. Fe is elastic reference stress, not Fcr. Full DG25 edition-specific strength and live SAP validation remain pending.

## Crane Beam: AISC 360-10 J10.2/J10.3
Source: user-supplied **AISC-360-10(4).pdf**, 609 pages, 4,908,523 bytes, physical pp. 190–191, printed 16.1-134–135; Library text directly checked on these pages. PDF byte hash not independently remeasured in this reset session. Cross-check: https://studylib.net/doc/27959788/aisc-360----web-buckling-and-bearing-checks- (2010 pages); J10.3 square-root notation cross-checked against AISC 2016 text (not used as the code edition). AISC Night School 40 Session 4, p.42, previously replayed interior J10.2. No original PDFs are distributed.

Single isolated compressive input wheel load normal to loaded top flange and centred over web. d=full depth, tw=web thickness, tf=loaded flange thickness, k=outer flange face to web toe, lb=effective bearing length, Fyw=web yield stress. Distances in mm, strength in MPa, force in kN. The user must verify geometry/rail load path and effective bearing length; no automatic rail dispersion or support reaction calculation.
- J10-2 / J10-3: nearest physical member end distance > d / ≤ d, Rn = Fyw tw (5k + lb) / Fyw tw (2.5k + lb), φ1.00 / Ω1.50.
- J10-4: end distance ≥ d/2; J10-5a/5b: end distance < d/2, lb/d ≤0.2 / >0.2. Rn = c tw² [1 + q(tw/tf)^1.5] sqrt(E Fyw tf/tw), c=.8 interior or .4 end, q=3lb/d except J10-5b q=4lb/d−.2. φ0.75 / Ω2.00. No stiffener credit.
- ASD and LRFD apply their own resistance factor to nominal Rn and require separate already-combined demand. Method switch clears the demand rather than auto-converting it. Independent local D/C and governing branch; no overall PASS.

Independent Python Decimal arithmetic reference (input d400, tw8, tf12, k16, Fyw345, E200000):
| End distance / lb (mm) | Equations | Yield Rn kN | Crippling Rn kN |
|---|---|---:|---:|
|401 / 100|J10-2 / J10-4|496.8|733.532513595|
|400 / 100|J10-3 / J10-4|386.4|733.532513595|
|199 / 80|J10-3 / J10-5a|331.2|345.501299708|
|199 / 100|J10-3 / J10-5b|386.4|373.854575827|

Tests verify exact boundary d/d/2 and lb/d=.2, factors, missing or invalid input, method and exceeded local resistance. Asymmetric section slenderness ratios are indicative only; removal of misleading compactness classifications until F4/F5 applicability is validated. J10.4/J10.5, bearing stiffeners, combined wheel fields, F4/F5/F6, H1, shear, deflection, fatigue, weld and rail load design not verified.

## Test status
Local focused Node suite 15/15 (existing Euler, first-edition DG25, UI script syntax and mirror parity; new variable axial and J10 cases). Local sparse checkout initially missed unchanged DG25 files; fetched same assets and reran successfully. Full CI and real browser smoke are separate evidence. No live Windows SAP or general AISC member approval.

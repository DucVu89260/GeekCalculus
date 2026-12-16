# Phase D — coupled elastic LTB for nonprismatic symmetric I/H

2026-12-16 | Selected bounded acceptance target: elastic LTB for straight, doubly symmetric web-depth tapered I/H under major-axis bending; separate from AISC nominal design resistance.

## Sources
- LTBWTB: A Mathematica Software to Evaluate the Lateral-Torsional Buckling Load of Web-Tapered Mono-Symmetric I-Section Beams, Applied Sciences 15(13), 7572 (2025), DOI 10.3390/app15137572, https://www.mdpi.com/2076-3417/15/13/7572. Symmetric specialization of Eqs. (4)–(6),(11),(12),(16); Tables 1,3,5 (published Ritz and shell FEA). Online HTML checked; PDF hash not measured.
- AISC Modern Steel Construction, March 2022, Nonprismatic Progress (p.17), https://www.aisc.org/globalassets/modern-steel/archives/2022/march2022.pdf: conceptual eigenvalue multiplier and local stress reference. DG25 second edition is tied to AISC 360-16; not a substitute for 360-10 strength verification.
- Existing DG25 first-edition Example 5.3 remains separate, earlier 360-05 basis, nominal example checks and J=0 slender-web convention. No assertion that this idealized elastic solver reproduces its inelastic design resistance.

## Formulation and implementation
In the doubly-symmetric thin-wall model, no Wagner monosymmetry term. Unknowns lateral deflection u and twist θ, with slope and warping DOFs. For fixed bf,tf,tw and linear h0 (flange-centreline distance) in each taper interval, let D=tf bf^3/24, Cw=D h0². The warping energy in Eq.11 is representable as E D (h0 θ'' + 2h0' θ')² locally. Weak bending energy EI_y (u'')²; torsion GJ (θ')². Reference moment coupling M θ u''; external work from signed P H θ²/2 and q H θ²/2. H positive below shear centre, downward load positive. In mm/MPa and N/N·mm, assemble cubic Hermite shape functions and four-point Gaussian quadrature into K-γKg, with nodes at geometry, force, brace and moment knots. Load input kN and kN·m converted explicitly, q kN/m = N/mm.

The first positive stability loss is bracketed with banded Cholesky SPD tests, including indefinite Kg (reverse curvature and load heights), then bisection; recovered mode checked by relative equilibrium residual. Store γe, signed critical M(x), max absolute Mcr and elastic reference bending stress at declared knots. Zero moment gives null local stress. Independently normalized lateral and twist mode coordinates. Result does not use Fy, apply resistance factors or populate prismatic PASS/FAIL. Thin-wall properties are the source model, not product canonical section properties or a rolled fillet geometry model.

Geometry continuous piecewise-linear depth, constant bf/tf/tw, straight centroid/shear-centre axis. Taper slope only differentiated within intervals; joint/local distortion effects not captured. Ideal lateral/twist/fork restraints, fixed all four end DOFs or fork lateral/twist displacement, free warping at fork. Fixed-free supported; no pin-free mechanism. No individual flange brace coupling or partial spring stiffness. No plate steps, flange width/thickness taper, axial compression/tension, biaxial bending, pre-buckling deflections, follower loads, local distortion or inelasticity. User confirms reference moment/point/distributed loads same case; no automatic support reaction/load-equilibrium or SAP basis inference. These limits require REVIEW_REQUIRED, not a full DG25/AISC nominal-strength pass.

## Independent checks
- Prismatic fork ends constant moment: classical Mcr = π/L sqrt(E Iy (GJ + π² E Cw/L²)). h500/bf200/tf12/tw8, L6000, E200000, G77200: 259.137482 kN·m (gamma 2.591374818 for 100 kN·m reference). FE 259.137483 kN·m.
- Reverse curvature for same geometry Mref +100 → -100 kN·m: independent Python NumPy/SciPy Fourier Ritz using 64 sine functions and 256-point Gauss integration with analytical diagonal elastic matrices; largest SVD of normalized coupling = inverse gamma. Gamma 7.0844056957, FE 7.0844059610 (80 elements).
- Fixed-free constant moment: independently eliminate lateral curvature using free-end natural condition, Ritz with x² × shifted Legendre polynomial functions (12 terms, Gauss 128, generalized symmetric eigenvalue): gamma 1.22072119009; FE 1.22072119424 (80 elements).
- Published WTB1/WTB3 double taper h_i=240 h_mid=300 h_j=240; bf150,tf10.7,tw7.1, E210000, G=E/2.6. Point load at midspan (reference 1 kN) with H = -144.65 / 0 / +144.65 mm:

| L mm | Load position | Ritz kN | Shell FEA kN | GeekCalculus kN |
|---:|---|---:|---:|---:|
|6000|Above SC|48.3|48.3|48.770|
|6000|SC|69.9|68.5|69.656|
|6000|Below SC|100.4|99.6|98.861|
|8000|Above SC|27.3|27.3|27.548|
|8000|SC|36.9|36.5|36.792|
|8000|Below SC|49.5|49.3|48.859|

All errors <3% to both published predictions, not exact experimental certification. Uniform moment references 76.2/53.7 kN·m vs FE 76.003/53.651. UDL through SC (33 moment stations) references 19.3/7.6 kN/m vs 19.239/7.630. Load scaling, moment sign reversal, ideal fork midspan (half-span exact uniform), distributed load-height monotonicity, mesh 32/128 agreement, explicit input guards. UI calculates both requested and refined mesh, flags difference >0.5%, never auto-promotes to nominal resistance.

## Integration
Standalone and SAP hosted steel_component mirror; existing Windows kit manifest and downloadable ZIP remain unchanged; a separate repack with all required assets is pending. UI independent new LTB inputs and published benchmark button; not a SAP live connector. An initial proposed Windows kit manifest expansion triggered Docker CI (2 failures: independent shear-area numerical tolerance and component asset HTTP 503); removed the manifest change from scope, not the tests. Docker image built, 430 passed, 7 skipped. Local Chromium executable was missing (`/usr/lib/chromium/chromium`); real browser smoke not completed. Local node:test suites (LTB 6, prior flexural 10, HTML/asset mirror 2) = 18/18; CI build and publish separately tracked. Source research benchmark is independent of AISC 360-10. Next: independently verified DG25/360-10 nominal-strength rule mapping, paired axial/bending load field, coupled flange restraint/stiffness, additional shell benchmarks, SAP validation and detailed report.

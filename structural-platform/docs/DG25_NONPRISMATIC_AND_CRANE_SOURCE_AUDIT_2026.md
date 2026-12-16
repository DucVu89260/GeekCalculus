# Technical source audit — Nonprismatic I/H & Crane Beam

Status: **REFERENCE AUDIT + SOURCE BENCHMARK IMPLEMENTED; GENERAL DESIGN STILL REVIEW_REQUIRED**.
Updated 2026-12-16.

## 1. Source hierarchy and precise editions

| Source | Domain | Edition / scope | Status in this repository |
|---|---|---|---|
| AISC Design Guide 25, *Frame Design Using Web-Tapered Members*, first edition (2010/2011) | Web-tapered I/H and earlier example methods | Earlier guidance; Example 5.2 tapered column and Example 5.3 tapered beam | **Example-specific** working benchmark in the existing DG25 JS kernels; no general member PASS |
| AISC Design Guide 25, *Frame Design Using Nonprismatic Members*, second edition (2022) | General nonprismatic I/H (taper, plate steps, varying axial compression, stability) | Based on **AISC 360-16**, not 360-10 | **Reference only; no general 2022 equations implemented**. Official table-of-contents/intro and AISC engineering summary checked; complete numerical examples not available from public preview |
| AISC 360-10 | Legacy production target for GeekCalculus | 2010 | Existing prismatic I/H strength modules; do not present DG25/2016/2022 checks as AISC360-10 compliant without an explicit accepted basis |
| AISC Design Guide 7, *Industrial Building Design*, third edition (2019), Chapter 14 | Crane runway strengths, deflections, bracing, fatigue | Based on AISC 360-16 | Technical reference for Crane Beam structure; not a copy-paste edition migration |
| AIST Technical Report No. 13 | Crane loading and combination nomenclature | Edition and contract-specific applicability must be recorded | Cds/Cdm, Cvs/Cvm, Ci, Css, Cls, Cbs mapped from Session 4 |
| AISC Night School 40, Session 4 (March 10, 2026), Craig Buechel | Worked 40-ft W + cap-angles runway and 60-ft plate girder; loads, strength, J10, weld flow | Uploaded handout, 91 PDF pages | Fixed numerical regression benchmark for selected 40-ft example checks |
| AISC Night School 40, Session 6 (March 24, 2026), Joshua Buckholt | AISC **360-22** Appendix 3 fatigue, RCSC, lifetime spectrum | Uploaded handout, 76 PDF pages | Fixed numerical regression benchmark for stress ranges, weld fatigue, and Miner example |

Important: the two Night School sessions are teaching examples, not an officially published fully generalized strength or fatigue design software specification.

### External references

- AISC official Design Guide summary: https://www.aisc.org/aisc/publications/design-guides/design-guide-summary
- DG25 2nd-ed preview (preface/table of contents): https://www.civilenghub.com/NewSamples/AISC/141567212/AISC-825-21-1.pdf
- AISC Modern Steel Construction, March 2022, *Nonprismatic Progress*: https://www.aisc.org/globalassets/modern-steel/archives/2022/march2022.pdf
- AISC Design Guide 7 review (Aug 2019): https://www.aisc.org/globalassets/modern-steel/archives/2019/aug2019.pdf
- Official AISC 360-16 Appendix 3: https://www.aisc.org/globalassets/aisc/publications/standards/a360-16-spec-and-commentary_march-2021.pdf

## 2. Symmetric I/H nonprismatic — gaps between existing prototype and DG25 2022

**Existing, verified as numerical methods only**

- Linear web-depth interpolation and varying `EI(x)`, flexural Euler–Bernoulli FE eigenvalue `[K - γKg]φ=0` for **uniform** reference compression, uncoupled major/minor planes; first eigenvalue and mesh tests against Euler formulas.
- Published first-edition Example 5.2 **constant-compression special case**, first-edition Example 5.3 deep-end LTB, FLB, TFR checks, source-unit replay; several critical section comparisons in these cases.
- `REVIEW_REQUIRED` correctly retained for unverified members.

**Requirements for a general 2022-aligned design engine**

1. **Code-edition boundary:** Design selection `DG25_2010_AISC36010` vs `DG25_2022_AISC36016` must not silently share equations or compliance flags. Preserve published reference pages, dimensions and assumptions in each result.
2. **Geometry model:** Accept independent top/bottom `bf,tf`, web `tw`, depth, fabricated vs rolled details; multiple taper segments, **plate steps**, clear web height, flange slope and discontinuity stations. Prevent a prismatic design from silently replacing a nonprismatic member's station dimensions.
3. **True stress/force field at station:** At each load case/combo/step, store **simultaneous** `P,M2,M3,V2,V3,T` rather than independent component maxima. Section `A,I,S,Z,J,Cw` and local yielding/shear limit states vary by station.
4. **Axial stability for varying compression:** DG25 2022 explicitly covers axial force changes from purlin/cross-beam/crane loading. Present implementation assumes constant compression. Need a verified **reference load pattern `N_ref(x)`**, geometric stiffness `∫ N_ref(x) B1ᵀB1 dx`, leading positive eigenvalue `γe` and local `Fe(x)=γe Pr(x)/Ag(x)` (with proper sign and effective-area/stability treatment). Never divide by zero at zero-force stations or call uniform-`Pcr` a variable-axial result.
5. **Out-of-plane stability:** Flexural-torsional, constrained-axis torsional and actual LTB require **coupled displacement, twist and warping/torsion** with end restraints and load height, and independent benchmarking. Two uncoupled flexural Euler problems do **not** compute LTB.
6. **Actual AISC strength:** (Q, A_e, F_{cr}, P_n) under current selected edition; FLB/web local buckling, tension yielding/rupture, gross/net, Vn including inclined-flange components, shear postbuckling with/without stiffeners and possible plate steps. Inelastic/elastic buckling paths must be separately tagged.
7. **Frame-level stability and SAP handoff:** Confirm SAP2000 P-Delta/P-delta, imperfections/notional loads, stiffness reductions, load combinations, member restraints and local-axis mapping; verify methods DAM/ELM/FOM applicability. An isolated member eigenvalue cannot by itself verify the global frame.
8. **Station/segment convergence:** mesh refinement on each taper/step, checks at boundaries and abrupt jumps, extrema of `D/C(x)` (not just geometric endpoints), full combination × step × station search with reproducible governing location.
9. **Output:** for every limit state store design edition, input provenance, equation ID, formula expression, units, intermediate quantities, decision scope and confidence/verification level. Generic member PASS only after all required checks and analysis basis are verified.

**Critical design note:** The AISC March 2022 engineering summary explains that general nonprismatic compression may use a *single governing buckling multiplier* `γe`, while elastic stress `Fe(x)` and nominal resistance are assessed at potentially critical cross sections. This means **station design plus system eigenvalue** — neither step can replace the other.

## 3. Crane Beam — source-derived work breakdown

Use the uploaded **Session 4 91-page PDF** as strength benchmark and the uploaded **Session 6 76-page PDF** as fatigue benchmark. They use the same 40-ft W36×441 + 2L6×6×3/4 cross section, but Session 6 also contains an independent second fatigue-spectrum example.

### 3.1 Session 4 (PDF pages / contents)

- pp.5–9: DG7 Ch14 procedure and AIST TR13 names, LRFD/ASD combinations; store load pattern and edition.
- pp.10–12: 65 ton/Class E crane, 62 kip max wheel, 25% impact = 15.5 kip, horizontal 6.5 kip/wheel, longitudinal/bumper actions.
- pp.18–21: deflection target L/1000 vertical (Class E-F for this example), L/400 lateral, section `A,Ix,Iyc,Iyt,Sxc,Sxt,Z` and composite W + angles.
- pp.23–27: rail-force height amplifies **top** lateral load by 1.198 and has a bottom restoring reaction 0.198; governing moving-wheel positions and AIST combination forces. **Do not merge unrelated case-by-case envelopes.**
- pp.30–40: axial tension/compression, major-axis F5 LTB, minor-axis F6 check at separate top/bottom effective flange, AISC H1 interaction, both shear axes.
- pp.41–44: J10.2 yielding, J10.3 crippling, J10.4 sidesway, wheel load propagation from rail, bearing stiffeners; explicit interior vs end loading and rail section geometry.
- pp.45–47: W/angle reinforcement weld `q=VQ/I` with vertical/lateral components, effective weld count, minimum weld size.
- pp.48 onward: separate **60-ft plate-girder example** — add as later independent benchmark; do not treat the 40-ft W example as verification of arbitrary plate girders.

### 3.2 Session 6 (PDF pages / contents)

- pp.15–29: Appendix 3 scope, (N>20,000) cycles, elastic stress range, detail category (C_f), threshold (F_{TH}), max applied stress less than `0.66 Fy`, bolted fatigue, NDE and fabrication rules.
- pp.30–42: same 40-ft crane girder at (N=10^6) cycles. Dead load affects whether a location ever experiences tension but **does not increase the cyclic range**. Fatigue combination in source: `Cds + Cvs + 0.5Css` **without impact**; evaluate `D + ...` separately for net tension.
- pp.42–50: bottom flange stress range 14.4 ksi; class A threshold 24 ksi; potential top-flange points A/B/C/D/E and detail-specific classes. Published top A/B/C ranges 14.8/17.1/13.8 ksi and thresholds 24/24/16; D/E never net tension in the worked load scenarios.
- pp.52–56: weld throat cycles, vertical shear 194 kip, lateral shear ±12.2 kip, `q_v + 2q_h`, effective 1.5 weld lines, stress range 5.13 ksi vs category F allowable 10.7 ksi.
- pp.57–62: variable-amplitude fatigue (28ksi × 5,000; 18/14/10 ksi × 420,000 each); equivalent range **14.837 ksi**, Miner cumulative damage **34.4%**. A spectrum with equivalent stress below threshold does **not** mean infinite life if some cycles exceed threshold.
- pp.65–68: changes in weld/detail category can move fatigue from acceptable to unacceptable even with the same stress range. Do not use higher `Fy` as a substitute for fatigue detail quality.

### 3.3 Critical corrections for the future Crane Beam UI

- Separate *Strength/ASD-LRFD* from *Serviceability* and *Fatigue/elastic service stress ranges*, and from *Wheel local effects and stiffeners*.
- Store wheel positions, time/step, axle spacing, rail elevation and top/bottom flange force pathways; show `M_major`, `M_minor_top`, `M_minor_bottom`, `V`, `P` and `T` with simultaneous source.
- For built-up top flange reinforcements calculate an authentic **combined section** including weld connectivity and shear flow; cannot apply (I_{yc}), (I_{yt}), (S_{xc}), (S_{xt}) indiscriminately to an unreinforced generic asymmetric I.
- Exhaustively check web local yielding, local crippling, sidesway buckling and end stiffener loads. Require correct interior/end wheel region; rail dispersion length is a verified design input, not a hardcoded constant.
- Compute fatigue `f_{max},f_{min},Δf` at each relevant **detail/point**, assign AISC Appendix 3 fatigue category and weld type only from actual detail, confirm `F_{TH}`, cycles/histogram, special bolted/RCSC checks and stress-state sign. Permanent D vs `Ci` must be handled correctly.
- Provide authoritative summary with independent output sections: `strength`, `wheel_web`, `deflection`, `fatigue`, `weld_fatigue`, `connection`; if any mandatory state is unverified, **REVIEW_REQUIRED** not PASS.
- Never show the W36×441 published benchmark numbers as though calculated for the user's input plate girder.

## 4. Implemented source benchmark and tests

- Pure module `structural-platform/frontend/vue/src/steel-design/crane-runway-night-school-benchmark.mjs` reproduces published selected checkpoints for the W + angles source section, plus weld shear stress and Miner. It is called **only** as the published example in the Crane Beam workspace.
- Regression tests `structural-platform/tests/crane-runway-night-school-2026.test.cjs` verify numerical outputs and explicitly require `REVIEW_REQUIRED`.
- The code avoids copying the AISC 360-22 fatigue computation into the existing AISC 360-10 user-design branch without edition/scope review.
- Use real section geometry and load patterns to develop a **separate general-purpose calculation engine** in a later version; do not confuse the availability of an example benchmark with full module completion.

## 5. Acceptance criteria for next general nonprismatic + crane implementation

1. Verified full guide text for the exact selected edition plus code clause mapping; no mixed-edition claim.
2. One prismatic limit case and at least two truly tapered/plate-step eigen, strength and convergence cases for nonprismatic.
3. SAP2000 variable-axial loading and **true** station/combination simultaneous forces with verifiable units and local axes.
4. Crane 40-ft W+angle source benchmark, 60-ft plate-girder source benchmark, wheel-local and stiffener checks, fatigue detail-category matrix and variable-cycle spectrum checked against independent handouts.
5. Report each numerical check with expected/actual/tolerance/source page and status; block member PASS until all required engineering branches verified.

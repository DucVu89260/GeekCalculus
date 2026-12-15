# Symmetric I/H — AISC 360-10 / SAP2000 verification matrix

**Purpose.** Independently verify member calculations and source provenance in GeekCalculus against worked design examples, the 2010 Specification, and CSI's software behavior. Software tests and an input declaration are not an engineering certification. This document is a *benchmark and gap audit*, not a replacement for the 2010 AISC Specification.

**Edition pin.** ANSI/AISC 360-10, June 22, 2010. GeekCalculus already maps referenced formulas in `standards/aisc360-10-ih-source.mjs` to physical page numbers and source SHA-256 `f9b15004cf51dbaec6c06588d81aa5256be268af87906e5ba863c289795f4e99`. Confirm all model comparisons use the same edition and material/section database, not an AISC 360-16/22 implementation with similar equations.

## Source hierarchy

1. **Normative source:** ANSI/AISC 360-10, including source-specific errata; source mapping from `aisc360-10-ih-source.mjs`.
2. **Primary hand calculations:** AISC *Design Examples*, Version 14.0 (2011), accessible from AISC: https://www.aisc.org/globalassets/aisc/university-programs/teaching-aids/first-semester-design-examples.pdf . LRFD/ASD share nominal strengths, but use different combinations and φ/Ω.
3. **Independent software verification:** Bentley STAAD.Pro published AISC 360-10 E.2, E.3, H.1B examples: https://docs.bentley.com/LiveContent/web/STAAD.Pro-v2026.0.1/Help/en/topics/Verification/09%20Steel%20Design/v-stpst_AISC_360-10_Built_up_I_E.3.html ; SDC Verifier https://sdcverifier.com/benchmarks/aisc-360-10-examples/ ; SkyCiv benchmark table https://skyciv.com/docs/skyciv-member-design/code-verification/aisc-360/ . Cross-check assumptions before using values from a different application.
4. **SAP2000 implementation:** CSI *Steel Frame Design AISC 360-10* (manual, SAP v19 mirror): https://studylib.net/doc/28098327/sapv19-sfd-aisc-360-10 . Read the manual of the actual installed SAP version as authoritative for defaults and overwritten options; a v19 manual cannot prove a v26 default.

## Numerical benchmark targets (AISC Design Examples V14.0)

| AISC exercise | Representative limit state | AISC LRFD target | AISC ASD target | Test coverage requirement |
| --- | --- | ---: | ---: | --- |
| E.1A | W-shape flexural compression | φPn ≈ 893 kip | Pn/Ω ≈ 594 kip | source section, major/minor lengths K, E3/E4 applicability |
| E.1B | Braced column | φPn ≈ 1,000 kip | Pn/Ω ≈ 667 kip | independent Ly and torsional restraint |
| E.1D | W14×90, Lx=30 ft Ly=Lz=15 ft | evaluate from printed example | evaluate from printed example | **critical** Fe,x ≠ Fe,y and E4 |
| E.2 | Built-up I, slender web | evaluate from printed example | evaluate from printed example | E7 Qa, Qs, effective web |
| E.3 | Built-up I, slender flanges | evaluate from printed example | evaluate from printed example | E7 Qs and kc |
| F.1-1B | W18×50 continuous bracing | φMn ≈ 379 kip-ft | Mn/Ω ≈ 252 kip-ft | F2 yielding; φ=0.90, Ω=1.67 |
| F.1-2B | W18×50, braces at third points | φMn ≈ 305 kip-ft | Mn/Ω ≈ 203 kip-ft | F1-1 Cb and F2-2 LTB |
| F.3A | Noncompact flanges, major bending | φMn ≈ 398 kip-ft | Mn/Ω ≈ 265 kip-ft | F3 FLB |
| F.5 | I-shape minor-axis flexure | φMn ≈ 122 kip-ft | Mn/Ω ≈ 81.4 kip-ft | F6 |
| G.1A | W-shape web shear | φVn ≈ 306 kip | Vn/Ω ≈ 204 kip | G2, G2.1(a) eligible vs default G1 |
| G.6 | Minor-axis shear | separate AISC worked example | separate AISC worked example | G7 flange shear and units |
| H.1A | Compression plus biaxial flexure | D/C ≈ 0.928 | D/C ≈ 0.931 | simultaneous N/M3/M2; H1 correct branch |

**SAP connector UI guard:** Advanced Cb now has two independent, unchecked confirmations: complete original moment extrema coverage and true piecewise-linearity (only if interpolating missing quarter points). Neither follows from selecting a combo or exporting a few stations. Conservative Cb=1 remains a working fallback.

**Caveat:** These AISC targets are rounded as published. **They are not values GeekCalculus has yet demonstrated for the same full input.** Do not compare rounded AISC reference targets to arbitrary welded-section geometry, different `J/Cw`, a different section database, or a different analysis basis. Lock and archive all full example inputs and the nominated source pages.

### Exact F.1-2B benchmark F1-1 → F2-2

* Middle unbraced segment: `Mmax=1.00; MA=.972; MB=1.00; MC=.972` (normalized magnitudes), `Cb=1.01`.
* End segment: `Mmax=.889; MA=.306; MB=.556; MC=.750`, `Cb=1.46`.
* `W18x50`, `Fy=50 ksi`, `Sx=88.9 in³`, `Zx=101 in³`, `Lb=11.7 ft`, `Lp=5.83 ft`, `Lr=16.9 ft`, `Mp=5,050 kip-in`.
* Per AISC F2-2 middle segment: `Mn ≈ 4,060 kip-in ≈339 kip-ft`; `φMn ≈305 kip-ft`; `Mn/Ω≈203 kip-ft`.
* These exact published ratios are covered in automated `aisc36010-sap2000-cb-benchmarks.test.js`. F2 numerical member verification **is not** automatically proven by testing only F1-1 Cb; a subsequent full-geometry test must exercise the actual F2 engine.

**Version-specific SAP2000 warning.** CSI's SAP2000 v26.1.0 release notes explicitly changed the AISC 360-10 steel-design implementation to permit sway effective-length factors (K2) below 1. The older v19 manual cannot be taken as an invariant for all v26.x revisions. Reference: https://www.csiamerica.com/software/SAP2000/26/ReleaseNotesSAP2000v2610plus2601plus2600.pdf (enhancement ticket 10936). Always record full SAP2000 and design-code version, selected analysis method and relevant overwrite before comparing K/lengths.

## Code and methodology observations from current GeekCalculus

| Item | Current finding from reviewed source | Risk / corrective action | Severity |
| --- | --- | --- | --- |
| B4/E3/E4/E7/F2–F6/G/H | There are separated canonical engine and chapter modules with clause/page provenance. E7 `be` expression and F5 `rt` use explicit dimensions. | Need independent FULL worked-example numeric tests for applicable branches, not just tests reusing the engine's own formula. **Do not flag these as errors without a verified mismatch.** | P1 |
| Cb F1-1 from SAP | `comboMomentDiagram` formerly used linear interpolation automatically at missing quarter stations and assumed max of exported stations covered all extrema. This can overstate Cb when actual moment is curved. | **Patched in this audit:** require explicitly verified full-segment extrema and exact quarter stations unless user declares truly piecewise-linear moment; otherwise block automatic Cb and choose conservative `Cb=1`. | P0 |
| Cb dataset | Same group key is [frame, case-kind, case, step-type, step-number]. Duplicated stations may occur at element boundaries. | **Patched:** reject nonconcurrent source rows, mismatched case/step and conflicting moments at same station; never splice envelope extrema into one artificial diagram. | P0 |
| Member vs SAP design report | SAP2000 computes D/C at design stations for every design combination, then the envelope. Current adapter creates station/combination packets and report groups but does not independently prove every station and combo were extracted. | Pair each result with `model, frame, element, ObjSta, ElmSta, case, combo definition, step, axis mapping`; require a coverage record and compare governing `(combo,station)`, not only maximum D/C. | P0 |
| SAP stability | Original CSI manual distinguishes Direct Analysis, effective length and amplified-first-order analysis. Current compliance uses user-declared Direct Analysis basis; the code cannot re-run the original SAP structural analysis. | Verify `P-Δ`, `P-δ`, notional loads, reduced EI/EA, K, L22/L33/LTB, `tau_b`, ASD scaling 1.6, and `B1/B2` handling against actual SAP settings. | P0 |
| PASS semantics | Current `reviewGrossIHAnalysis()` accepts declared/external `ASSUMED` analysis and `assessIHMemberCompliance()` can display `PASS` for local member scope. | Separate `MEMBER_SECTION_CHECK_PASS` from `SAP_ANALYSIS_VERIFIED`; a checked section is **not** a confirmed SAP model/code design. Keep explicit disclosure on UI and export. | P0 |
| I/H dimensions | Section Properties supports sharp-corner built-up section; rolled fillets, true clear `h`, AISC tabulated `J/Cw` can differ. | Compare `Ag,Ix,Iy,Sx,Sy,Zx,Zy,rx,ry,J,Cw,ho,kc` and fabrication with the same SAP property and AISC database before comparing member strengths. | P1 |
| Load combos / method | API V2 has a concurrency flag and selected job method. | Prove the actual combo factors and ASD/LRFD basis. Never assign a method by name heuristic and never feed independent envelope `Pmax,Mmax,Vmax` as a concurrent vector. | P0 |
| Bending vs torsion | Supported H1/G checks restrict torsion; concentrated loads, fatigue and connection design are outside this member-level scope. | Declare excluded limit states and retain `REVIEW_REQUIRED` when applicable. | P1 |

## Stepwise parity protocol

**Tier 1 — normative computation:** Freeze `section + material + lengths + bracing + method`. Compare geometrical class B4, every intermediate `Fe, Fcr, Qs, Qa, Rpg, rts/rt, Lp, Lr, Cb, Cv, Mn, Pn, Vn, φ, Ω` to hand solution. Record absolute error, relative error, active branch, AISC clause and unit.

**Tier 2 — SAP common-input test:** Set SAP2000 to the same edition/ASD-or-LRFD, material, section, local axes, restraint lengths, bracing assumptions, analysis method and design preferences. Use matching **simultaneous** `P,V2,V3,T,M2,M3` at exactly the same `Frame/Combo/Step/ObjSta`. Do not average or independently envelope forces before interaction H1.

**Tier 3 — SAP model parity:** Inspect actual SAP analysis settings and a **Steel Frame Design Details** report: `Analysis Method`, `2nd Order`, `Tau-b`, `EA/EI` reduction, `K1/K2`, `L22/L33/LTB`, `B1/B2/Cm/Cb`, source combo, station, and resulting strength ratio. Audit beam/column subdivisions and whether the source analysis/design section differs.

**Acceptance thresholds (development targets, not AISC tolerances):**
- Exact formula/calculator same inputs: relative difference ≤ `1e-6` before rounding.
- Independent AISC printed hand examples: within last reported rounding digit and same governing clause (do **not** target `1e-6` against 3-significant-digit numbers).
- SAP numerical parity: start with 1% per intermediate strength and D/C only after input/model identity has been established. Investigate >1% mismatches; differences from unverified code branches must remain REVIEW_REQUIRED.
- Do not treat `PASS` from the member screen as proof that the full SAP2000 analysis has been verified.

## References and provenance

- AISC V14.0 original https://www.aisc.org/globalassets/aisc/university-programs/teaching-aids/first-semester-design-examples.pdf (Examples E.1C/E.1D/E.2/E.3, F.1-1B, F.1-2B, F.3A, F.5, G.1A, H.1A).
- CSI v19 steel frame design manual mirror https://studylib.net/doc/28098327/sapv19-sfd-aisc-360-10 (Ch. 2: §2.2–2.5, §3.4, Appendix B/C). For SAP2000 v26 use its exact local help first.
- CSI official Design > Steel Frame Design workflow https://docs.csiamerica.com/help-files/sap/Getting_Started/Steel_Frame_Design_Procedure.htm
- SkyCiv independent rounded-value table https://skyciv.com/docs/skyciv-member-design/code-verification/aisc-360/
- SDC Verifier example collection https://sdcverifier.com/benchmarks/aisc-360-10-examples/
- Bentley official E.3 verification https://docs.bentley.com/LiveContent/web/STAAD.Pro-v2026.0.1/Help/en/topics/Verification/09%20Steel%20Design/v-stpst_AISC_360-10_Built_up_I_E.3.html

**Next necessary inputs to claim actual SAP2000 parity:** model `.sdb` or matching analysis export plus *Design Details* for the identical section/combo/station, actual steel design preferences/overwrites and local axis definition. Model files are not present as inputs to this audit; no numerical SAP2000 run is claimed.

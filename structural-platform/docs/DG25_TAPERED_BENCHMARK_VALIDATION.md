# AISC Design Guide 25 — Tapered I/H verification log

**Status:** Phase A, numerical parity verified for one published first-edition subcase. **NOT a general tapered-member design approval.**

## Source and edition

- AISC Design Guide 25, *Frame Design Using Web-Tapered Members*, **first edition (2010/2011)**, **Example 5.3** (pages 64–70), **lower unbraced segment, larger/deep end, LTB**.
- Publicly accessible source text: https://studylib.net/doc/28463768/aisc-design-guide-25-frame-design-using-web-tapered-members
- AISC DG25 **second edition (2022)**, *Frame Design Using Nonprismatic Members*, based on AISC 360-16, has a materially broader scope (plate steps and refined stability); the official public preview does not provide the full numerical example. **Do not relabel first-edition parity as second-edition validation.**
- AISC guide index: https://www.aisc.org/aisc/publications/design-guides/design-guide-summary

## Reproducible test

Run from repository root:

```bash
node --test structural-platform/tests/aisc-dg25-example53-benchmark.test.cjs
node --test structural-platform/tests/aisc-dg25-station-mapping.test.cjs
```

Kernel: `structural-platform/standards/aisc-dg25-example53-ltb.mjs`

Inputs: `Fy=55 ksi`, `Fu=70 ksi`, `E=29,000 ksi`, `Lb=90 in.`, `rt=1.58 in.`, `bf=6.00 in.`, `tf=0.25 in.`, `tw=0.125 in.`, deep-end clear-web depth `19.5 in.`, mid clear-web depth `15.8 in.` (published rounding), `Sx,mid=28.7 in³`, `Sx,deep=37.0 in³`, `Myc,deep=2,040 kip-in.`, `J=0` by the example's declared slender-web basis, and the published tension-flange brace-hole areas `Afg=1.50 in²`, `Afn=1.13 in²` (rounded).

| Checkpoint | DG25 example (printed/rounded) | GeekCalculus formula output | Tolerance in test |
|---|---:|---:|---:|
| deep web slenderness h/tw | 156 | 156.000 | 0.01 |
| a_w at deep end | 1.63 | 1.625 | 0.01 |
| R_pg at deep end | 0.976 | 0.975816 | 0.001 |
| r_t by Eq. 5.4-11 (mid) | 1.58 in. | 1.58346 in. | 0.015 in. |
| Fe,LTB for Cb=1 | 88.2 ksi | 88.2118 ksi | 0.15 ksi |
| Cb (stress based) | 1.47 | 1.47143 | 0.01 |
| Mn LTB at deep end | 1,990 kip-in. | 1,990.665 kip-in. | 3 kip-in. |
| deep-end D/C LRFD | 0.625 | 0.62514 | 0.002 |
| deep-end D/C ASD (LTB) | 0.629 | 0.62919 | 0.002 |
| FLB compact flange limit λpf | 8.73 | 8.72572 | 0.02 |
| FLB slender flange limit λrf | 15.4 | 15.42504 | 0.10 |
| Mn compression FLB, deep end | 1,690 kip-in. | 1,692.13 kip-in. | 7 kip-in. |
| deep-end D/C LRFD (FLB) | 0.736 | 0.73543 | 0.003 |
| deep-end D/C ASD (FLB) | 0.741 | 0.74019 | 0.003 |
| Mn tension flange rupture at holes | 1,950 kip-in. | 1,951.10 kip-in. | 4 kip-in. |
| Governing verified subcase at deep end | FLB | FLB (higher D/C than LTB & TFR) | exact |

For FLB, the printed worked example uses `Myc=2,030 kip-in.` in the Eq. 5.4-22 numerical substitution; its earlier rounded property table prints `2,040 kip-in.`. To preserve auditable published intermediate values, the benchmark explicitly records these as distinct source inputs instead of silently changing the table or asserting they are mathematically identical. The first-edition text also has a later rounded LTB summary (`1,980 kip-in.`) versus the detailed LTB step (`1,990 kip-in.`). The test references the **detailed LTB step** and separately checks the FLB-governing ratio.

The nominal LTB strength is limited by `Rpg × Rpc × Myc` in this worked-example branch. The test is **not** a replacement for a complete member check (the guide checks other stations and other limit states; at the deep end FLB governs over LTB).

### Input isolation

- Source moments are `560 / 1,120 kip-in.` (LRFD) or `375 / 750 kip-in.` (ASD) at mid/deep ends for this example, with all required second-order moment effects already included.
- No independently enveloped axial and bending results are combined.
- This is a published first-edition worked example with US customary units, not the SAP2000 force vector of a real member.
- The separate integration test feeds the same web taper into the existing SAP station-geometry adapter and verifies web depth `12.00 → 15.75 → 19.50 in.` and independently recomputed `Sx` against DG25 Table 5-2. The publication rounds its mid depth to `15.8 in.`.

## SI input boundary for SAP2000

The prototype exports `toDG25Example53SI()` and `calculateDG25Example53FromSI()` from the isolated standard library. A regression test converts the published example to **MPa, mm and kN·m**, computes the same benchmark, and verifies nominal strengths and LRFD D/C match the US-unit calculation. The wrapper requires an explicit unit signature and rejects mismatched units. This is only a verified **example-specific** unit boundary; a full SAP2000 tapered member designer is not yet enabled.

## Engineering gates NOT resolved yet

1. Global elastic flexural, lateral-torsional and constrained-axis torsional buckling of arbitrary nonprismatic beams and columns (including restraint and effective bracing).
2. Design Guide 25 section compression, flange local buckling, web shear including inclined-flange terms / rotated stress-field and stiffener support, axial-flexure interaction, plate steps, tension-field action.
3. Validated complete second-order analysis assumptions / geometric imperfections / stiffness reduction from SAP2000.
4. Station coverage and true governing point for all combinations/step/element boundaries, plus extraction of local section geometry where dimensions vary other than web depth.
5. First-edition vs second-edition AISC code basis and ASD/LRFD compatibility.
6. Live SAP2000 Windows connector end-to-end tests and SAP2000 Steel Design summary parity.

For any tapered nonprismatic frame, existing GeekCalculus station checks must remain **REVIEW_REQUIRED** regardless of a low calculated D/C. A verified benchmark kernel does **not** qualify the member for an engineering PASS.

# DeckSlab — SDI/FDDM2 × ASCE 7-16 verification examples (v1)

**Purpose:** Automated regression tests for **elastic M, V, reactions and N=0 scope**, plus source-referenced **SDI table checks**. A table strength/unshored limit is NOT a benchmark for the solver's elastic internal force engine. All published data is identified separately from **derived numerical scenarios**.

## Source documents
- Steel Deck Institute, *Floor Deck Design Manual*, 2nd ed. (FDDM2, June 2020), https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf — check Section 2, Table 6K, Table 6L, and the construction unshored-span tables. Source text was accessible; a visual screenshot retrieval failed, so manual page verification remains required.
- ANSI/SDI C-2017 and NC-2017 (linked in FDDM2), source context for construction and service steel deck–slab checks.
- ASCE 7-16 §2.3.1, subset combination `1.2D + 1.6L`, also summarized in ICC *Structural Load Determination: 2018 IBC and ASCE/SEI 7-16* sample: https://shop.iccsafe.org/media/wysiwyg/material/4034S18-Sample.pdf

## A. Derived benchmark A-01 — ASCE 7-16 floor slab, single span

**Not a copied ASCE worked example.** Apply a sourced load combination to a transparent numerical example.

- Strip: width = 1 m; simply supported span L = 2.500 m.
- Dead: D=2.000 kN/m² (all applicable permanent dead actions), floor live: L=3.000 kN/m².
- LRFD UDL: `w = (1.2×2+1.6×3)×1 = 7.200 kN/m`.
- Independent closed-form response: `M+ = wL²/8 = 5.625 kN·m`, `|V|= wL/2 = 9.000 kN`, `Rleft=Rright=9.000 kN`, `Mnegative=0`, `N=0` for vertical-only model.
- Acceptance: element-level M, V, reactions and force balance within `1e-8` in the specified units.

## B. Derived benchmark B-01...B-06 — Equal spans, 1–6 beams, all spans loaded

**Theory reference, not a SDI worked example.** For equal span L and full UDL w on every span, exact elastic support moments:

| Span count | Internal support moments, each divided by wL² |
|---|---|
| 1 | no internal support |
| 2 | −1/8 |
| 3 | −1/10, −1/10 |
| 4 | −3/28, −1/14, −3/28 |
| 5 | −2/19, −3/38, −3/38, −2/19 |
| 6 | −11/104, −1/13, −9/104, −1/13, −11/104 |

These independent values arise from Clapeyron's three-moment relationship with equal EI, zero settlements and free end rotations. Check end moments at every span and ΣR = ΣwL.

## C. Derived benchmark C-03...C-06 — Unequal spans and independently applied UDL

- L=[2.1, 3.2, 2.7, 4.1, 3.8, 2.4] m, truncated to 3–6 spans.
- w=[1.2, 0.9, 3.4, 1.6, 0, 2.2] kN/m, truncated likewise.
- Independent reference uses the three-moment linear equations:
  `L_i M_{i-1} + 2(L_i+L_{i+1}) M_i + L_{i+1}M_{i+1} = −(w_i L_i³+w_{i+1}L_{i+1}³)/4`.
- Compare all nodal moments and global force equilibrium against the stiffness solver.
- This verifies partial **span-by-span** UDL arrangements only; live-load pattern-envelope generation in the UI still needs a separate release gate.

## D. Source table benchmark D-01 — SDI construction unshored spans

FDDM2 unshored clear-span construction reference for `1.5 × 6, 20 ga`, slab total thickness 4.50 inches, dry sheet finish and concrete assumptions as per the table:

- 1 span: 5 ft 11 in.
- 2 spans: 6 ft 1 in.
- 3 spans: 6 ft 3 in.

**What this proves:** fixture matches values extracted from the cited FDDM2 construction table; future profile-specific unshored-span checker may use it as a golden result.

**What this does not prove:** that the present parametric trapezoidal geometry produces the same manufacturer effective section, or that the beam M/V solver predicts the table's span limit. A direct comparison requires matching BMT, Fy, Ieff, effective width, concrete weight, construction loads and resistance checks.

## E. Source table benchmark E-01 — SDI service 2 × 12 deck

FDDM2 Table 6K (LRFD factored **superimposed** load):
- `2×12, 22 ga`, Fy=40 ksi, f'c=3000 psi, normal-weight concrete 145 pcf.
- Total slab thickness 4.5 in, span 8 ft: slab weight 45 psf; **factored superimposed capacity = 315 psf**.
- Supplemental dead 20 psf + live 150 psf: `1.2×20+1.6×150=264 psf` (<315), screen PASS.
- Supplemental dead 60 psf + live 170 psf: `1.2×60+1.6×170=344 psf` (>315), screen FAIL.
- These two added load scenarios are **derived illustrations**, not published SDI example loads.
- Verify the applicable dead-load treatment and table governing assumptions before implementing any design strength verdict.

## F. Source table benchmark F-01 — SDI service 3 × 12 deck

FDDM2 Table 6L: `3×12, 22 ga`, Fy=40 ksi, f'c=3000 psi, normal-weight 145 pcf, slab 6.0 in, span 10 ft. Deck-slab weight 57 psf, **LRFD factored superimposed capacity 273 psf**.

This fixture is only for subsequent lookup/strength logic. It is intentionally not converted into a moment-resistance regression fixture.

## G. SDI quick-reference gate (legacy)

The prior quick coefficient mode is based on older NC-2010 appendix references, not yet confirmed numerically against FDDM2/C-2017. Assertions only test its **refusal** of unsupported 4–6 span and unequal-span cases; certification of coefficient values requires visual source confirmation and suitable load-pattern interpretation.

## Automated test instructions

From `structural-platform/frontend/vue`:

```bash
node --test src/deckslab/tests/sdiAsceBenchmarks.test.js
npm test
```

`npm test` includes the DeckSlab test glob. CI/node execution is still required after merge. Benchmark files:
- `src/deckslab/benchmarkReferences.js`
- `src/deckslab/tests/sdiAsceBenchmarks.test.js`

## Engineering release blockers

1. Source PDF visual verification and check exact table applicability/footnotes.
2. Element moment/shear diagrams and additional fixed-end equilibrium checks across uneven load patterns.
3. Construction dead/live load combinations and form-deck section effective resistance, local bearing and ponding.
4. Pattern live-load envelope and service-stage composite slab negative-moment capability.
5. SDI strength/shear-bond and deflection benchmarking against **actual** publication worked examples.
6. Separated input load-case classification; no silent substitution of `COL` for service live load.

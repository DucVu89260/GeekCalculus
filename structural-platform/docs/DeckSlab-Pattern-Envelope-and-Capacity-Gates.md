# DeckSlab — patterned LRFD design demands and qualified resistance screening

> Superseded for status rules: the manual confirmations and `REVIEW_REQUIRED` gates described here were replaced by automatic checks. See `DeckSlab-Complete-DC-And-Report.md`.

## Scope / standards

- SDI FDDM2: https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf (construction placement patterns and section/capacity examples).
- ANSI/SDI C-2017: see SDI floor deck composite standard, §2.4 and Appendix 1.
- ASCE 7-16 §2.3.1: simplified `1.2D + 1.6L` gravity template for service; other combinations are NOT enumerated here.
- AISI S100 (adopted edition): qualification and effective cold-formed steel strengths; composite service slab requires SDI composite provisions and manufacturer shear-bond qualifications.

## Implemented, 05.1 and 05.2

1. Retain the editable factored component strengths from `designStageActions.js`. Subdivide the total design surface load into a permanent baseline `q_G` and one variable family `q_Q`.
2. For **n=1..6** spans, enumerate all `2^n` ON/OFF patterns when `q_Q>0`. All permanent components act on every span. If `q_Q=0`, evaluate just the one permanent pattern.
3. Evaluate the full Euler–Bernoulli continuous beam (fixed vertical displacement at supports, free joint rotations, uniform positive EI, no settlements) for each pattern. Determine exact maxima/minima from station endpoints and `V=0` internal stationary points, checking **both sides** of every intermediate support for shear.
4. Report `Mmax`, `Mmin`, `Vmax`, `Vmin`, `|V|max` with governing span/station and its **loaded-span mask**. Each span has its own envelope table.
5. Display filled envelope curves (Mmax/Mmin/Vmax/Vmin) with an interactive station readout, plus a single governing load-pattern force diagram selected by M+, M−, or |V|. Preserve Vietnamese presentation (positive sagging below baseline) without changing algebraic signs.
6. Retain nominal (unfactored) values only as a collapsed comparator for the *all-loaded* condition. Principal results are factored governing demands, but they are **NOT** the governing result of a complete code combination search.

### Explicit pattern assumptions / non-covered conditions

**Service:** `D_DECK,D_CONCRETE,D_MESH,COL,SDL` are constant across all spans; `MELL` is ON/OFF across spans. This computes a classic elastic floor-live pattern family, not the complete ASCE 7/IBC set of strength combinations.

**Construction wet:** `D_DECK,D_CONST` are present on all spans; `D_CONCRETE,D_MESH,L_CONST,E_CONST` are patterned on the same spans. This is an **approximation** to wet concrete placement with construction activity co-located, not actual pour chronology. Real SDI Appendix 1 sequence, partial pours, hose loading, shoring and equipment locations must be checked before certifying design.

**Construction pre-pour:** `D_DECK,D_CONST` on all spans; `L_PREPOUR,E_CONST` patterned. Do not add wet concrete.

**No service negative moment resistance is presumed:** a continuous elastic model can develop negative support demands; service strength requires actual top steel reinforcement and qualification of continuity and bond. Nominal axial N=0 only for transverse vertical-action 1D model.

**Unsupported:** CONCEN point/line actions, support widths/flexibility/settlements, temporary shoring, long-term creep/shrinkage, ponding, discrete loads and changing EI are not included.

## Strength / D/C integration — fail closed

`deckResistanceScreen.js` accepts optional user-supplied **factored available**:
- `φMn+` (kN·m/m), `φMn−` (kN·m/m), `φVn` (kN/m)
- A source identifying the matching profile, material, method/approval and a user confirmation.
- Positive finite values required for all three strengths. Without any one, return `REVIEW_REQUIRED`, not 0, not a guessed D/C, and not a default profile capacity.

Compares positive envelope demand `max(0,Mmax)`, hogging demand `max(0,-Mmin)`, and shear demand `max(abs(Vmax),abs(Vmin))` with available strengths. Returns numeric `SCREENING_ONLY` ratios, governing ratio and whether it exceeds 1.0.

**No automatic PASS or code approval is emitted**, including if the numerical ratios are below 1.0. Checks are a limited engineering screening only, missing other SDI/AISI limit states such as web crippling, longitudinal shear-bond, punching, negative reinforcement, stiffness and serviceability.

## Regression verification

`src/deckslab/tests/loadPatternEnvelope.test.js` validates:
- 2-span independent moment reference: with one span loaded by `q`, positive maximum = `49qL²/512`, vs fully loaded `9qL²/128`; support negative full-load = `-qL²/8`.
- All 1..6 spans have `2^n` patterns and each pattern satisfies `ΣR=ΣqL`.
- Wet construction concrete/live family on/off while steel remains permanent.
- Bare-deck alternative excludes fresh concrete.
- No-pattern case when variable load=0.
- Cursor lookup at internal shear discontinuities.
- Source/capacity gating and numerical screening behavior.

This suite establishes elastic patterned loading consistency, not complete SDI code compliance.

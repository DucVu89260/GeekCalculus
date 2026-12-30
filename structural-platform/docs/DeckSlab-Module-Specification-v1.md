# DeckSlab Module Specification v1

> Superseded for status rules: the manual confirmations and `REVIEW_REQUIRED` gates described here were replaced by automatic checks. See `DeckSlab-Complete-DC-And-Report.md`.

Status: UI/geometry specification integrated in GeekCalculus; **engineering calculation remains preliminary**. Main navigation: Steel Design → Component → DeckSlab; direct route `#/modules/steel/deckslab`.

## 1. Scope and exclusions
- Steel deck as **unshored/shored permanent formwork (construction stage)**, followed by **deck–concrete slab** during service.
- **No steel beam–slab composite action**, no SAP2000 API.
- Initial structural calculations: one-way simply supported 1 m design strip; existing preliminary ASD/LRFD demands and manufacturer-input capacities only.
- Two-span and three-span continuous configurations are visually exposed as **preview only**: any calculated M/V/D/C from a simply supported beam is suppressed.
- Concentrated/line loads (`CONCEN`) are reserved for the subsequent version. Construction live and construction concentrated alternatives are tracked independently.

## 2. Reference hierarchy and scope
1. **SDI Floor Deck Design Manual, Second Edition (FDDM2, June 2020)** — workflow, steel deck profiles, unshored spans and design examples. https://sdi.org/publications/publications/design-manual/floor-deck-design-manual-second-edition-no-fddm2/
2. **ANSI/SDI C-2017** — composite steel floor deck–slabs; form during construction and reinforcement for positive moment during service. https://sdi.org/publications/publications/misc-publications/ansi-sdi-c-2017-standard-for-composite-steel-floor-deck-slabs/
3. **ANSI/SDI NC-2017** — non-composite floor deck / permanent formwork. https://sdi.org/publications/publications/misc-publications/ansi-sdi-nc-2017-standard-for-non-composite-steel-floor-deck/
4. **ANSI/SDI SD-2022 including Supplement 1 (2026)** — current consolidated steel deck standard; adopted code year must govern applicable edition. https://sdi.org/codes-standards/sdi-standards/
5. **AISI S100** for effective-width/cold-formed resistance, **ACI 318** for RC reinforcement and negative moments, **ASCE 7** for loads and code-required combinations.

FDDM2 was written around the 2017 standards; do **not** claim that copying an FDDM2 example proves SD-2022 compliance. The selected code version, supplements and load combination derivations need explicit traceability before design release.

## 3. Input schema — geometry
`profile.name`; `pitchMm = sr`; `topFlatMm = wt`; `bottomFlatMm = wb`; `deckDepthMm = hr`; `designThicknessMm = t`; `slabTotalDepthMm = tc`; `steelDensityKgM3`; `concreteUnitWeightKnM3`; `steelModulusMpa`; `meshMiscPercent`.

All geometry is in mm; optional catalogue and profile attributes (gauge, corner radii, embossments, reentrant ribs, stud diameter/spacing, sheet coating) are **out of scope for v1**, even if displayed later. Flat widths are input independently; symmetric rib web offset is
`a = (sr - wt - wb)/2 > 0`.
The centerline points for one rib are
`(0,hr) → (wt,hr) → (wt+a,0) → (wt+a+wb,0) → (sr,hr)`.
The preview displays 3 pitches. Render is an **idealized centerline**, not a fabrication drawing or SDI-approved effective section.

## 4. Geometry model and dimensional formulae
For segment `i`:
- `l_i = √(Δx_i²+Δy_i²)`; gross thin-wall strip area `A_i = t l_i`; segment centroid `y_i=(y1+y2)/2`.
- `A_steel,pitch = Σ A_i`; `ȳ = Σ(A_i y_i)/ΣA_i`.
- `Ixx,gross,pitch = Σ[A_i(y_i-ȳ)² + (A_i/12)(Δy_i² + t²(Δx_i/l_i)²)]`.
- Multiply pitch properties by `1000/sr` to convert to 1 m width (mm²/m, mm⁴/m).
- `S_top,gross = Ixx/(hr - ȳ)`, `S_bottom,gross = Ixx/ȳ`. **Do not use gross S to automatically claim moment resistance**.
- `V_concrete = [tc·sr - Σ((y_i+y_{i+1})/2 · Δx_i)]/(1000·sr)`, m³/m² (y from bottom of trough). This models deck profile displacing concrete; ignores metal volume, corner radii and embossments.
- `m_deck = A_steel,1m × density / 10^6` kg/m² (area in mm²/m).
- `g_deck = m_deck × 9.80665 / 1000` kN/m².
- `g_concrete = γ_concrete × V_concrete` kN/m².
- `MEDL = (g_deck + g_concrete) × (1 + meshMiscPercent/100)`.

**Important:** non-prismatic embossments, effective-width reductions, bending resistance, web crippling, shoring and composite bond still require separate engineering engines. Geometric `Ixx,gross` is not necessarily the effective flexural stiffness used in deflection checks.

## 5. Span/support model
- `single`: 1 simply supported span `L1`, numerical calculation allowed.
- `two`: 2 continuous spans, lengths `L1,L2`, schematic only until verified stiffness solver exists.
- `three`: 3 continuous spans `L1,L2,L3`, schematic only.
- Future: arbitrary spans, end restraints, internal support width, temporary shores and staged shoring removal, moving loads, continuity over supports, decking direction.
- Construction and service can have **different effective supports** after reshoring. Do not silently reuse a shored-stage span for service.

## 6. Load taxonomy
- **MEDL**: calculated deck steel + wet/hardened concrete + mesh/rebar/misc percentage; consistent with user terminology, with construction treatment of mesh weight.
- **COL**: suspended MEP/ceiling dead load, kN/m². Not a construction live load.
- **MELL**: floor live load, kN/m².
- **CONCEN**: point or line load; deferred, no auto distribution.
- Separate stage-specific construction loading: `L_CONST` uniform + optional `P_CONST` as an alternative with explicit distribution assumptions; verified design load combinations to be audited against SDI and ASCE 7.

## 7. Checks and release policy
- Construction: positive/negative moment (after continuous beam engine), shear, effective deflection under wet concrete, bearing/local web crippling, temporary shoring, ponding during placement.
- Service: positive-moment deck–slab flexure and longitudinal shear-bond from qualifying data, shear, negative-moment reinforcement, short/long term deflection, concentrated and line loads, vibration, fire and connection/diaphragm interfaces.
- Missing validated profile-specific bending/shear resistance → `REVIEW_REQUIRED`.
- A numeric PASS is only `PRELIMINARY_PASS` until mandatory design checks are covered.

## 8. UI specification and implementation
- Top heading and reference/status; two-stage tab, ASD/LRFD.
- 01 Profile Geometry: independently editable dimensions with responsive SVG 3-pitch profile.
- 02 Gross Sectional Properties: As, ȳ, Igross, S top/bottom, mass, concrete volume.
- 03 Analysis Model: single/2/3 span support schematic; multi-span numerical outputs are blocked.
- 04 Loads: MEDL auto, COL and MELL inputs in service card, CONCEN marked future.
- Construction and service inputs plus summary D/C and lined Engineering Notebook-style commentary continue from Phase A.
- No network/API, no database writes; Vue state only.

## 9. Validation and upcoming engineering work
- Geometry invariant checks: positive dimensions; pitch > top+bottom; `tc>hr`, `t>0`; finite numbers.
- Golden geometric bench: flat sheet limit, trapezoid area, centroid/inertia, concrete volume; representative manufacturer profile comparison.
- Beam solver: exact stiffness method with independent reaction checks, 1/2/3 spans, unequal spans, shear/moment diagrams and SDI examples.
- Only after source-specific benchmarking: capacity calculations with AISI S100 effective sections and qualifying deck–slab tests; tie outputs to clause, source year, inputs, equation and D/C in print report.


## 10. UI revision — 1–6 spans and separate loads (December 2026)

**Deployment direction:** GitHub + Cloud Codex; local-only use is reserved for SAP2000 API connector where the desktop program is necessary. The React/Vue browser UI remains a regular web app; no local backend is required for its standalone geometry preview.

**Active module path:** Steel Design → Component → DeckSlab (`#/modules/steel/deckslab`).

**Span geometry**
- Span count 1, 2, 3, 4, 5, or 6; store a fixed six-length array with the active count.
- Independent `L1..L6` in metres, support bearing width in mm, construction shoring toggle.
- SVG support/beam diagram uses relative length proportions and re-renders on editing a span.
- Span lengths are presentation inputs for *all* configurations, including the single span. Analysis solver intentionally disabled in this UI phase.
- The existing standalone `calculateDeckSlab.js` remains as a legacy preliminary module with tests but **is not called from the UI**. No M, V, delta or D/C is displayed for any span configuration until the solver and SDI load combinations are audited.

**Stage-specific loading**
- Two independent editable state objects: `construction` and `service`.
- `D` is read-only, derived from geometry and density (deck + concrete + mesh/misc percentage). Display separate values and sum in kN/m².
- For **each stage**, user may manually enter `COL` suspended load (kN/m²), `MELL` floor live (kN/m²), `L_CONST` construction uniform live load (kN/m²), `E_CONST` construction equipment (kN/m²), `D_EXTRA` extra dead load (kN/m²), `CONCEN point` (kN), and `CONCEN line` (kN/m).
- Point/line load coordinates, effective distribution width, and action combinations are **deferred**; inputs are schema placeholders, not analyzed.
- Construction `D` represents the wet-concrete placement phase. Service `D` currently uses the same gravity magnitude for cured concrete; do not infer load history or shoring-dependent stress transfer.
- A clipboard JSON export includes current spans, bearing width, shoring, computed D components and both load states. It is not a persistent database save.
- All manual loads must be finite and nonnegative; display an error when invalid.

**Future development**
- Full continuous beam solver with spans 1–6, end restraints, and staged shoring + removal.
- Per-stage explicit load cases and defensible code combinations; concentrated/line coordinates and influence area distribution; proper construction-load choice.
- Effective section, shear bond, negative-moment reinforcement and long-term deflection.
- Automated source-grounded engineering examples, browser CI tests, cloud deployment.


## 11. Elastic M/N/V solver and restricted SDI quick-reference mode (Dec 2026)

**Engineering interpretation:** FDDM2 §2.3 states that simple-span composite deck-slab design is normal unless slab continuity is specifically designed; a continuous beam analysis alone does not establish service-stage negative moment resistance. FDDM2 §4.7 refers to ANSI/SDI C-2017 / NC-2017 Appendix 1 for construction working-platform loading. The SDI FDDM2 document provides construction span tables, not a universal shortcut for 4–6 spans.

**Mode A — Elastic Solver (initial implementation):**
- 1–6 spans, independent lengths `L_i`, one uniformly distributed vertical load `w_i` per span (the UI currently supplies the same stage-selected load to all spans).
- Euler–Bernoulli displacement method; vertical displacement restrained at supports, free rotations, constant relative EI. Units: L=m, w=kN/m on 1 m slab strip, M=kN·m, V=kN, N=kN.
- Solves nodal rotations from `Kθθ=Fθ`, reconstructs end moments/shears and `M(x)=M0+V0 x - w x²/2`, `V(x)=V0-wx`.
- Calculates positive and negative extremal bending moments, shear extrema, support reactions, section samples and force equilibrium residual.
- N=0 because this 1D solver contains no axial load or horizontal DOF. No axial-capacity verdict.
- Existing 1 m deck-width numerical equivalence: q(kN/m²)×1 m=w(kN/m).
- **Not a design-load combination**, not a cross-span live-load envelope, and not a strength verification.
- The UI blocks results whenever any point/line load is nonzero or temporary construction shoring is selected: unsupported loads/supports may never be silently dropped.

**Mode B — SDI Quick Reference (deliberately restricted):**
- Construction reference coefficients for 1–3 spans of equal length and identical uniformly distributed load, from **ANSI/SDI C-2017 Appendix 1, Figures 1–2**:
  - 1 span: positive `0.125 wL²`.
  - 2 spans: positive `0.096 wL²`; interior negative `−0.125 wL²`.
  - 3 spans: positive `0.094 wL²`; interior negative `−0.117 wL²`.
  - End/support reaction reference factors are retained from the same diagrams but full shear envelopes are not produced.
- **Source mapping is not yet verified against C-2017 Appendix 1 or FDDM2.** The UI labels this `REFERENCE_ONLY`; it is not approved for service-stage composite concrete design, 4–6 spans, unequal spans, or unequal span loads.
- Coefficients from a load *envelope* can be greater than results of a single analysis with all spans fully loaded. Do not enforce numerical equality for these unlike-for-like comparisons.
- On unsupported cases, quick mode returns `NOT_APPLICABLE`, not zero or an extrapolated answer.

**Comparison / acceptance tests:**
- For one span uniform w,L: `Mmax=wL²/8; Vmax=wL/2`.
- For two equal spans, full uniform w,L: `M_support=−wL²/8`, maximum sagging `9wL²/128`; reactions `[3/8,5/4,3/8]wL`.
- For three equal spans, full uniform w,L: `M_support=−wL²/10`, maximum sagging `0.08wL²`; reactions `[0.4,1.1,1.1,0.4]wL`.
- For 1–6 spans with unequal lengths and uniform loads: `ΣR=Σ(w_iL_i)`, support bending moment continuity, finite input values, section diagram coherence.
- Staged loads and live-load patterns, effective moment of inertia for deck vs slab, negative moment steel, construction loading under SDI and load factors must be verified before enabling D/C.

**Code:** `frontend/vue/src/deckslab/beamAnalysis.js`; tests `frontend/vue/src/deckslab/tests/beamAnalysis.test.js`.


## 12. SDI construction defaults and interactive elastic M/V diagrams (Dec 2026)

**Source:** SDI FDDM2 §2.1, page 2-3 (digital PDF ~page 29), and ANSI/SDI C-2017 / NC-2017 §2.4.A. SDI official FAQ corroborates the 20 psf / 150 lb concentrated / 50 psf bare-deck alternatives.

**Default construction inputs:**
- `construction.constructionLive = 0.960 kN/m²` (**20 psf**, light-duty wet concrete placement); UI default rounded to 3 decimals.
- `construction.prePourLive = 2.400 kN/m²` (**50 psf**, platform before wet concrete).
- `construction.point = 2.190 kN` on a **1 m strip**, representing the specified **150 lb per foot of deck width** (independent concentrated loading alternative).
- These are **three separate SDI alternatives**, *not simultaneous sum*. For medium-duty/higher loads, designer increases the uniform load, commonly 50 psf or 75 psf; defaults are not a maximum.
- In wet-concrete elastic exploratory case, stage uniform load consists of computed D plus `constructionLive` and explicitly entered distributed actions; entered `point` is not silently added. Bare-deck case is **deck self-weight + prePourLive**, without wet concrete. Concentrated alternative is shown as input only and solver returns `NOT_APPLICABLE` when selected; a line load remains unsupported.
- Numeric `D` remains geometry-derived; **these elastic cases do not implement SDI construction LRFD/ASD factors or sequential concrete placement envelope**. Do not claim engineering D/C compliance.

**Interactive charts:** `DeckBeamDiagrams.vue` displays 1–6 span framing with independent moment and shear paths. For any cursor global station `X`, determine span `i`, local station `x=X-ΣL(previous)`, and calculate
`M_i(x)=M_i(0)+V_i(0)x-w_i x²/2`, `V_i(x)=V_i(0)-w_i x`, `N_i(x)=0`. Shear is discontinuous across concentrated support reactions; separate paths are rendered without connecting the jump. Hover, touch and keyboard navigation return full-precision analytic result rounded to 3 decimals for display.

**Diagram release gates:**
- Chart only displayed in `PRELIMINARY_ANALYSIS` from the Euler–Bernoulli solver. The quick SDI coefficient mode intentionally has no artificial moment/shear diagrams.
- Tooltip reads station X, local x, span, M, V, N; support boundary supports left-/right-side readout.
- On invalid geometry, unsupported line/point analysis, or temporary construction shoring, diagram is hidden along with unavailable forces.
- Benchmark tests cover exact single-span analytic values, moment continuity / shear jump across support, unequal spans and support boundary lookup.

References:
- https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf#page=29
- https://sdi.org/resources/faqs/
- https://sdi.org/codes-standards/sdi-standards/


## 13. Solver-only stage-separated diagrams and exact extrema (Dec 2026)
- The section **05 · Elastic internal actions M, N, V** exposes only Euler–Bernoulli **Stiffness Solver**; SDI quick-reference coefficients remain available as a research utility in `beamAnalysis.js` but are removed from section 05 UI.
- Construction and Service elastic analysis results are shown in **separate report sections and separate M/V diagrams**, evaluated from their own manually entered loading state. Switching the input stage does not overwrite the other diagram.
- Engineering signs unchanged: `M>0` is sagging, `M<0` hogging; **Vietnamese display convention** plots positive sagging *below* baseline and negative hogging *above*. This is a chart transform only, NOT a sign change in calculations or JSON.
- **Contour fill**: translucent filled area between the M/V curve and the zero line independently for each span. Curves are not joined across a shear jump at a support.
- Exact extrema per span: `M(x)=M0+V0*x-w*x²/2`; candidates are endpoints and stationary `x*=V0/w` if inside span and `w>0`. Shear `V(x)=V0-w*x` has endpoint extrema, including both **left and right sides of interior support**.
- Summary reports signed global `Mmax`, `Mmin`, `Vmax`, `Vmin` and `|V|max`, their span index and global coordinate X. Signed M maximum may be negative for a purely hogging load case; do not silently clip to zero.
- All numerical analysis remains preliminary: unpatterned full-span UDL, no point/line action, no real temporary support model, no SDI resistance D/C.
- Benchmarks `beamForceExtrema.test.js` cover exact peak/valley positions and support discontinuities for 1–6 spans.


## 14. H50W1000 preliminary profile, thickness hierarchy and 02.2 design properties

**English-first UI**: DeckSlab submodule renders English regardless of the parent shell locale.

**H50W1000 baseline**
- Named profile: H50W1000; nominal clear cover width 1000 mm, 3 flutes → pitch 1000/3 = 333.333 mm, deck rib depth 50 mm.
- Top and bottom flat widths are **provisional UI placeholders** of 135 mm each. The attached DWG `H50W1000.dwg` is an AutoCAD 2007-2009 binary that could not be decoded by the available CAD converter. These dimensions are **not measured from the supplied drawing**; the designer must confirm manufacturer-specific pitch cross-section, web angle, corner radii, laps and embossments before using any computed property for design.
- Manufacturer public references identify 3 ribs across 1000 mm and 50 mm height, but H50W1000 naming alone does not determine every flute flat dimension. Reference: https://pebphilippines.com/products-services/accessory-products/deck-floor-h50w1000 and https://doanminh.vn/en/product/deck-floor-h50-w1000/.
- Geometry continues to assume symmetric sharp-corner trapezoids with no lips or embossments.

**Coated vs base steel thickness**
- New independent editable fields `nominalThicknessMm`, `coatingDeductionMm`; **derived read-only design thickness** `designThicknessMm = nominalThicknessMm - coatingDeductionMm`.
- Default: `t_nominal=0.950 mm`, `deduction=0.040 mm`, `t_base=0.910 mm`.
- User wording said a `0.4mm` coating but the numeric example says `0.95−0.04=0.91 mm`. This release follows **the example 0.04 mm** and explicitly flags the inconsistency. A value of 0.4 mm would give 0.55 mm.
- AISI/SDI distinguishes coated total thickness, design base steel thickness and allowed **minimum delivered base thickness (95% of design)**. The 95% delivery tolerance is not an additional automatic thickness reduction in this geometric model.
- Verify the **actual coated nominal definition, coating mass/specification, design base thickness and mill/manufacturer properties** before engineering release.

**02.1 — gross properties:** A, x/y geometric centroid, gross Ixx, top/bottom Sx, developed steel length, deck dead weight, concrete volume and wet concrete weight.

**02.2 — SDI/AISI design property inventory:** computed gross plastic neutral axis and gross plastic modulus Zx, local-pitch Iy/Ixy/principal moments/radii, geometric web slenderness, open-section thin-wall torsion J. Quantities based on pitch-local axes are *not* a substitute for transverse one-metre panel bending rigidity.

The following are explicitly `REVIEW_REQUIRED` and **are not inferred from gross values**: positive/negative effective inertia and section modulus, local/distortional buckling capacity, web crippling, design shear resistance, composite slab shear-bond and service stiffness. Actual SDI composite resistance may require product-specific qualification/testing and effective cold-formed properties require an AISI S100 EWM/DSM implementation with verified section dimensions and plate classifications.

**References:** ANSI/SDI AISI S100-2024 effective-width method and SDI SD-2022 with Supplement 1.
- https://sdi.org/wp-content/uploads/2025/01/ANSI-SDI-AISI-S100-2024-SDI-AISI-S100-2024-C.pdf

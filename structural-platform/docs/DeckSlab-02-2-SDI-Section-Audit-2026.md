# DeckSlab §02.2 — SDI / AISI Section-Property Audit & Reference Benchmarks

**Date:** 2026-12-22. **Scope:** evaluate `extendedDeckProperties.js`, determine missing calculation inputs/properties, and benchmark genuinely published SDI/manufacturer project examples, not the provisional H50W1000 profile.

## Sources and provenance
1. SDI FDDM2 (2020, includes errata/supplement), Table 1 Bare Deck Section Properties & Flexural Resistance; examples indexed in the manual: Examples 1/2 unshored spans, Example 3 Composite Section Properties, Example 4 concentrated load, Example 8 continuous span/negative moment reinforcement. https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf
2. ANSI/SDI C-2017, `§2.4`, Appendices (composite deck-slab strength; section properties) and SD-2022 with Supplement 1 as applicable. https://sdi.org/publications/publications/misc-publications/ansi-sdi-c-2017-standard-for-composite-steel-floor-deck-slabs/
3. SDI TN-25 minimum effective section properties by profile and gage (independent source for lower-bound comparison, **not** a universal profile value). https://sdi.org/publications/publications/technical-notes/tn-25-sdi-minimum-section-properties-for-specifiers/
4. Vulcraft Deck Solutions LRFD 2023 manufacturer profile tables: real tabulated `I_d`, `φM_no`, `φV_no` and unshored spans for different deck gages/slab depths. https://vulcraft.com/catalogs/Deck/VulcraftDeckSolutions_July_2023_LRFD.pdf
5. Seattle Municipal Tower, structural calculation package, W2-36 FormLok composite deck slab, ANSI/SDI C-2017 Appendix 5 calculations (public embedded report). https://govtribe.com/file/government-file/smt-44-50-spu-ti-schedule-3-calculation-package-final-dot-pdf-1

**Publication caveat:** PDF pages could be searched/extracted with web indexes, but screenshot retrieval failed. Reconfirm manufacturer SDI table headings, applicability notes, and edition before formal engineering release. The tests validate *select verified numerical relationships*, not full code compliance.

## A. Current §02.2 audit

| Existing field | Formula/meaning | Disposition |
|---|---|---|
| `y_PNA` | median steel area line in a thin strip (equal areas above/below) | Mathematically valid as gross plastic NA. **Not** composite cracked NA `y_cc`; not enough to calculate capacity. |
| `Zx,gross` | integral `∫abs(y−y_PNA)dA` | Valid gross plastic modulus; do not use for an automatic cold-formed deck yield moment without AISI qualification. |
| `J_gross` | `Σ(l_i t³/3)` | Approximate open thin-wall Saint-Venant torsion; not a replacement for local buckling/FSM or composite shear. |
| `rx` | `sqrt(Ixx,gross/Ag)` | Gross radius of gyration; optional, not core design input for gravity deck bending. |
| `Iyy/Ixy/I1/I2` | pitch-local area moment tensor (summed segments over a representative pitch, 1 m scaling) | Auxiliary geometric descriptors only. Do NOT treat the pitch-local `Iyy` as global transverse 1-m slab bending stiffness. |
| `web flat width/t` | sloping web developed length divided by base thickness | Geometric preliminary; actual AISI clear flat width, corner radius, element restraint and buckling coefficient must be defined. |
| `effective Inertia` | no actual calculation | **Review required**. Need `I_p, I_n` or effective stiffness `I_d` from AISI, not average of gross values. |
| `effective Section Modulus Positive/Negative` | no actual calculation | **Review required**. Need `S_p, S_n`, compression side specific, sometimes stress-level-dependent. |
| `local Buckling / distortional Buckling` | strength *limit states*, not basic section properties | Move to DESIGN CHECKS and add independently validated AISI EWM/DSM (critical moments `M_crl`, `M_crd`, `M_cre`). |
| `web Crippling` | load/support dependent *limit state* | Move to CONSTRUCTION REACTIONS; needs support width, loaded edge, stiffener, end/interior bearing condition and AISI coefficients. |
| `shear Resistance` | strength check, not property | Move to DESIGN CHECKS; needs deck web geometry, material, construction condition and corresponding AISI/SDI equations. |
| `composite Shear Bond` | qualification/test-derived interface performance | Move to SERVICE CAPACITY with exact profile/embossment and `ANSI/SDI T-CD` test parameters; cannot be inferred from gross area alone. |

## B. Published engineering benchmark — SDI FDDM2 Table 1 (bare deck)

Table 1 declares effective `S_p,S_n` and `I_p,I_n` for bare steel deck. Representative rows, nominal `F_y=40 ksi` for the cited products, `Ω=1.67`, `φ=0.90`. **Strength is in lb·in/ft**, while `S` is in in³/ft.

| Profile | Gage | `S_p` | `S_n` | ASD positive | ASD negative | LRFD positive | LRFD negative |
|---|---|---|---|---|---|---|---|
| 1.5×6 | 20 | 0.2098 | 0.2244 | 5025 | 5375 | 7553 | 8078 |
| 2×12 | 20 | 0.3246 | 0.3295 | 7775 | 7892 | 11686 | 11862 |
| 3×12 | 20 | 0.5246 | 0.5734 | 12565 | 13734 | 18886 | 20642 |

Sample:
- `φM_p = 0.9 × 0.3246 × 40,000 = 11,685.6 lb·in/ft`, FDDM reports `11,686`.
- `M_p/Ω = 0.3246 × 40,000 / 1.67 = 7,774.85 lb·in/ft`, FDDM reports `7,775`.
- `φM_n = 0.9 × 0.3295 × 40,000 = 11,862 lb·in/ft`, FDDM reports `11,862`.

This **verifies resistance bookkeeping given the SDI effective section moduli**, but does **NOT** derive `S_p`/`S_n` from raw deck geometry. Those need validated effective-width or DSM analysis and specific cold-formed section details.

## C. Published construction/section benchmark — Seattle W2-36, ANSI/SDI C-2017 Appendix 5

Extracted public project calc inputs:
- `A_s=0.557 in²/ft`, steel centroid depth from concrete surface `d_c=2.97 in`; `b=12 in`; `I_sf=0.434 in⁴/ft`.
- `E_s=29,500 ksi`, `E_c=3,644 ksi`, `n≈8.10`; topping cover above crest `h_c=2.0 in`.
- Published `y_cc,cr≈1.16 in`, `I_cr≈3.03 in⁴/ft`.
- Published uncracked `I_u≈6.71 in⁴/ft`, `I_d=(I_u+I_cr)/2=4.87 in⁴/ft`.

For cracked composite section **only while the concrete compression NA remains within solid topping**:
`(b/(2n))y_cc² + A_s*y_cc − A_s*d_c=0`;
`I_cr = b*y_cc³/(3n)+I_sf+A_s*(d_c−y_cc)²`.

Independent implementation in `crackedCompositeSection.js` gives `y_cc≈1.165 in`, `I_cr≈3.030 in⁴/ft`; these agree with published rounded values. If `y_cc>h_c`, the function **refuses** this topping-only model: deck-flute concrete geometry must enter the calculation.

The numeric example is a real public project calculation, NOT a generic design approval. The source `I_u=6.71` is carried as a reference only; this PR does not implement a validated rib-aware uncracked composite transform. Neither `I_cr` nor `I_d` may be used as capacity in the absence of confirmed bond/performance.

## D. Required additional inputs to finish design

### D1. Geometry/steel, bare deck (construction)
- Actual profile centerline/polyline; cover width, pitch, top/bottom flats, web inclination, **bend radii**, lips and re-entrant features, embossments and flute details; base-metal design thickness, available gauge and galvanized coating basis.
- Material `F_y`, `F_u`, `E_s`, `ν`; optionally manufacturer certified grade/thickness and punched/bent/embossed effects.
- Geometric segment classification: internal compression flat (supported along two edges), outstand element, inclined web; plate clear width, local `k` or applicable AISI cross-section procedure.
- Loads/contact/support: exterior and interior support width, edge vs internal reaction, bearing stiffeners, construction sequence and unshored support layout.
- Calculation method with edition: AISI S100-2016 vs S100-2024 (EWM/DSM may use differing expressions), approved analysis and tests.

### D2. Composite slab (service)
- `f'_c`, `E_c` derived from selected code/material/density, `E_s/E_c`; concrete density, topping depth `h_c`, total depth `h`, exact concrete-in-rib geometry and area; steel centroid from top `d_c`.
- `A_s`, `I_sf`, steel effective reinforcement area and positive moment bond qualification, interface type/embossment and associated prequalified `K` or tested bond inputs.
- Neutral axis `y_cc` cracked/uncracked; `I_cr`, `I_u`, `I_d`, cracked steel-side section modulus, concrete compression-zone area; positive flexural nominal `M_{no}`, one-way `V_{no}`, punching capacity where required.
- Negative moment continuity: actual top reinforcing `A_{s,neg}`, bar diameter, cover, anchorage/development, `f_y(rebar)`, support region effective depth, cracking and `M_n^-`.
- Serviceability: load duration, creep/shrinkage; long-term deflection and concrete cracking; any relevant vibration/cover/fire acceptance.
- For concentrated/line/wheel actions: footprint, line orientation, position along span, effective transverse load distribution `b_m,b_e`, punching perimeter and support proximity.

## E. Recommended UI split, instead of one long '02.2' status table

1. **02.1 — Bare Deck Gross Geometry** (already exists): `A_g,y_g,I_g,S_g`, deck mass and concrete volume.
2. **02.2 — Bare Deck Effective Section (AISI)**: `S_p,S_n,I_p,I_n,I_{d,p},I_{d,n}`, `F_y`, governing local/distortional/global reduction, provenance; fail closed if missing.
3. **02.3 — Composite Deck-Slab Section (SDI)**: `A_s,d_c,n,y_cc,cr,y_cc,u,I_cr,I_u,I_d,ρ`, concrete compression measures, bond qualification.
4. **06 — Strength and Serviceability Checks**: positive/negative flexure, construction steel shear/web crippling, composite longitudinal bond/one-way shear, deflection, bearing, reinforcement, concentrated actions; D/C and code citation here, not as sectional property rows.

**Release policy:** Geometry is not the same as effective resistance. FDDM/SDI table values should be a library lookup associated with a specific profile/grade/approval; direct numerical derivation needs independent benchmarks for each limit state and report clause traceability.

## F. Test execution
Run from `structural-platform/frontend/vue`:
```bash
node --test src/deckslab/tests/sdiSectionDesignBenchmarks.test.js
npm test
```
Tests compare three actual FDDM2 Table 1 rows and a published real-project section calculation; they do not certify the AISI EWM/DSM effective-width solver (not implemented).

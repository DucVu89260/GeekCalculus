# AISC 360-10 — Steel Design / Component ASD–LRFD Audit Matrix

Status: **AUDIT SPECIFICATION ONLY**. This file does not certify any implemented formula or executed test.

## Scope
The current component picker displays 10 workspaces: Symmetric I/H, Crane Beam, Asymmetric I/H, Channel, Angle, Tee, Double Angle, Circle (solid round), CHS (round HSS), and RHS/SHS (rectangular/square HSS).

## Design method contract
- `design_method`: `ASD` or `LRFD`, explicitly selected and persisted across input, calculation, report and SAP2000 handoff.
- `code_edition`: `AISC 360-10` for this phase. Do not silently apply later-edition coefficients.
- `required_strength`: service/ASD load combination for ASD, factored/LRFD combination for LRFD. Never convert a computed ASD force to LRFD simply by applying phi or Omega.
- Per limit state, calculate nominal capacity `Rn`, `phi`, `Omega`, and available strength `phi*Rn` or `Rn/Omega` according to the cited clause. Not every limit state shares the same factors.
- Report `demand`, `available`, `utilization`, controlling limit state, clause/equation, dimensional inputs and assumptions. Refuse unsupported conditions; never report a fabricated PASS.

## Normative reference mapping (AISC 360-10)
| Topic | Primary reference |
|---|---|
| Design basis | B3 |
| Tension | D |
| Compression | E |
| Flexure | F |
| Shear | G |
| Combined forces / torsion | H |
| Concentrated loads, wheel loads, flange/web checks | J10 |
| Connection design (separate module) | J |
| HSS connections (separate module) | K |
| Fatigue, particularly crane beams | Appendix 3 |

## Workspace acceptance matrix
| Workspace | ASD | LRFD | Key limits, additional inputs |
|---|---|---|---|
| Symmetric I/H | required | required | axial, flexure major/minor, shear, H interaction; Cb, Lb, K, bracing |
| Crane Beam | required | required | F4/F6 as relevant, G, J10 wheel-load states, fatigue service stress ranges and load history |
| Asymmetric I/H | required | required | correct singly-symmetric F/H branches; shear center, LTB, section axis mapping |
| Channel | required | required | D/E/F/G/H, torsion and shear-center load eccentricity |
| Angle | required | required | D/E/F10, principal axes, eccentricity and connection assumptions |
| Tee | required | required | D/E/F9, stem/flange local limit states, torsional effects |
| Double Angle | required | required | D/E/F/H where applicable, member assembly, connection/slip/spacing and effective length assumptions |
| Circle solid | required | required | D/E/F11/G/H subject to applicable limits |
| CHS | required | required | D/E/F8/G6/H3 with actual section dimensions |
| RHS/SHS | required | required | D/E/F7/G5/H3, effective design wall thickness and slenderness |

## Test tiers (not yet executed)
1. **Golden benchmarks**: at least one independently worked AISC example per applicable limit state and per geometry; record edition/page/equation.
2. **ASD–LRFD factor test**: same Rn and same limit state, with explicitly matched force *types*; check phi and Omega per equation rather than assume uniformity.
3. **Boundary tests**: compact/noncompact/slender, Lb = Lp/Lr, KL/r applicability, shear buckling regimes, H interaction transitions, circular/tubular wall slenderness; ±eps around boundaries.
4. **Validation**: impossible dimensions, missing material strengths, unsupported Cw/J, unknown bracing, invalid fatigue cycles => review/error, never false PASS.
5. **Unit/metamorphic**: mm–MPa–N canonical; kN–m reporting; scale and unit round trips; sign/axis convention.
6. **SAP2000 workflow**: preserve selected combos/stations, design mode, section, internal-force axis mapping across stages 1→2→3; do not mix load combinations.
7. **Regression**: unchanged Section Properties snapshots, material DB, other modules, and routing across all 10 picker cards.

## Implementation checkpoints
- Inspect actual production code paths and identify existing mode support. Existing branches may already implement I/H and crane beam partly; reuse, do not duplicate.
- Add a shared method/strength contract with traceable source references.
- Migrate each workspace only after tests exist.
- Run frontend `npm test`, `npm run typecheck`, `npm run build`, backend `php artisan test --compact`, and independent engineering golden cases.
- Keep unsupported cases marked `NOT_IMPLEMENTED` or `REVIEW_REQUIRED`.

## Audit evidence
At time of drafting, repository README and engineering/README were inspected. Source solvers were **not** inspected in full and automated tests were **not** executed. Do not report the modules as complete.

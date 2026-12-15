# GeekCalculus — AISC 360-10 Symmetric I/H member design package

Status: **engineering verification release candidate; NOT approved for construction design**.

## Why this package exists

A standalone calculation API for a **prismatic, sharp-corner, doubly symmetric I/H built up from continuously welded plates**. Vue/HTML, SAP2000 API, Excel and Laravel must call the SAME engine; never reimplement strength equations in an adapter.

The build brings in these authoritative code paths:

- `section-properties/index.ts` and its H/I bridge: A, Ix, Iy, Sx, Sy, Zx, Zy, rx, ry, J and Cw.
- `standards/aisc360-10-verified-hi.mjs`: B4, E3/E4/E7, F2/F3/F5/F6, H1.
- `standards/aisc360-10-ih-flexure.mjs`: F4.
- `standards/aisc360-10-ih-tension.mjs`: D2/D3, net-section related F13/H4 checks.
- `standards/aisc360-10-ih-shear.mjs`: G2/G3/G7.
- `standards/aisc360-10-ih-compliance.mjs`: classification of declared analysis basis and member checks.
- `standards/aisc360-10-resistance.ts`: exact edition-based ASD/LRFD factors.

### Build — no second codebase

From `structural-platform` after the frontend `npm ci`:

```bash
node packages/aisc36010-member-design/scripts/build.mjs
node --test packages/aisc36010-member-design/tests/*.test.mjs
```

Distribute **only** `packages/aisc36010-member-design/dist/` once the release gate is satisfied. This directory contains a self-contained `index.mjs` and SHA-256 manifest. Source remains tracked in GitHub and can be rebuilt. The source PDF is a reference, not distributable package content.

### Material properties — single existing DB authority

In production, `Fy`, `Fu`, `E` and derived `G` come from the Laravel `materials` table, **not** hardcoded inputs:
`GET /api/v1/member-design/materials` or `GET /api/v1/member-design/materials/{id}` (both authenticated).
The server maps `properties.yield_strength`, `ultimate_strength`, `elastic_modulus`, `poisson_ratio`;
`G=E/[2(1+ν)]`, and returns record ID, source, `updated_at`, checksum and review flag.

The calculation kernel remains pure and stateless. The backend or SAP adapter
retrieves the authenticated record, then passes it through:

```js
import { applyDbMaterial, designSymmetricIH } from './dist/index.mjs'
const inputWithDbGrade = applyDbMaterial(memberInput, materialDtoFromLaravel)
const output = await designSymmetricIH(inputWithDbGrade)
```

In development use `listGitReferenceMaterials()` / `applyGitReferenceMaterial(input, code)`.
The package checks code, checksum and equality of Fy/Fu/E/G to its own bundled Git JSON.
`material_reference.source_kind=GIT_REFERENCE` always implies engineering review.
The checksum is **provenance metadata**, not a signature proving model validity.
An illustrative seed or a mismatch with nominal AISC E/G requires engineering
review, never silent substitution. On GitHub Pages without authenticated backend,
the material values remain an explicitly UNVERIFIED manual preview.

The revised Chapter G reference equations (G2/G3/G7) live in the independent
`standards/aisc360-10-ih-shear-formulas.mjs` module. The G7 source-vs-code re-audit restored **Aw=bf*tf per flange**, total **2bf*tf**, while b=bf/2 controls only slenderness. This is proved by official AISC Design Examples V14.0 G.6.
See `standards/AISC360-10-CHAPTER-G-RECHECK.md`.

### Runtime API (no SAP2000 installed)

```js
import { auditMemberInput, designSymmetricIH, cbF11 } from './dist/index.mjs'
const audit = auditMemberInput(input)  // check before any strength calculation
const report = await designSymmetricIH(input)
console.log(report.section_properties.canonical, report.member_strength?.limit_states)
console.log(report.acceptance) // never equate member PASS with verified SAP model
```

### Input contract

See [INPUT_CONTRACT.md](./INPUT_CONTRACT.md). **Do not** pass caller-supplied canonical section properties; the entry point generates them from dimensions itself. A future SAP adapter will supply *provenance*, `(frame,element,station,combo,step)`, axes, stress/geometry and six simultaneous signed force components; the package stays unaware of SAP2000.

### Member design batch handoff for SAP2000

`designSymmetricIHBatch({memberInput,cases})` checks **each** case using
all six simultaneous signed actions and preserves `frame_id`, `combination`,
`station_mm`, `step_type` and `step_num`. It reports the governing numerical
station, but never asserts that all SAP2000 combos or stations were imported.
It intentionally does not construct a fake simultaneous vector from independent
envelope maxima. `acceptance.status` remains `REVIEW_REQUIRED` until model audit.

### Chapter G2.2 physical attachments

The shear engine now exposes dimensional controls for a stiffener's
`attachment_details`: `method`, `stopped_short_tension_flange`,
`bearing_reaction_transmitted`, `weld_termination_distance_mm`,
`bolt_pitch_mm`, `clear_weld_spacing_mm`,
`compression_flange_attached`, and `web_weld_continuity_confirmed`.
Actual weld/bolt strength and Chapter J10 local effects remain separate.
`attachment_details_verified=true` **alone** may allow a legacy G2 numerical
comparison, but the full member `PASS` is blocked when enhanced kv or TFA
relies on undeclared dimensional attachment evidence.

### Present scope and release gate

- Caller explicitly chooses `ASD` or `LRFD`; no factoring or silent conversion of loads.
- Current explicit Cb input is `{mode:'CONSERVATIVE'}` or `{mode:'QUARTER_POINTS', mmax,ma,mb,mc,ends_braced:true,same_case:true,segment_maximum_confirmed:true}`. Later SAP2000 will provide exact same-case moment extrema/quarter points; Cb calculation remains **F1-1**.
- The local `member_strength.member_compliance.status` and the package `acceptance.status` are **not the same claim**. `acceptance.status` remains `REVIEW_REQUIRED` until independent analysis/combination and design-station verification.
- Rolled flanges with fillets, non-prismatic members, members with significant torsion, net-section weld/bolt details outside the declared scope, concentrated-force design, fatigue, seismic detailing and other unmodeled mechanisms need independent checks.
- Every production formula path must be reproduced with AISC V14.0 example(s), intermediate numerical traces and accepted tolerances before a 1.0 release. See `engineering/AISC36010_SAP2000_MEMBER_VERIFICATION_MATRIX.md`.

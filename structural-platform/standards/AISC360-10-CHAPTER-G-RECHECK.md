# GeekCalculus · AISC 360-10 Chapter G re-extraction and corrected calculations

**Edition pin:** ANSI/AISC 360-10, 22 June 2010, printed pages 16.1-67–72 (PDF physical pages 122–127). Canonical PDF SHA-256 `f9b15004cf51dbaec6c06588d81aa5256be268af87906e5ba863c289795f4e99`. This is **not** AISC 360-16 or 360-22.

Public source: https://design.medeek.com/resources/DOCUMENTS/AISC_360-10.pdf . Actual archived design guide sources are managed in the project's standards library. `standards/aisc360-10-ih-source.mjs` provides article-to-page provenance. All equations extracted here are normative equations; design method/loads are supplied separately.

## Original equations, coverage and gating

| Provision | Correct formula | Design inputs | Condition |
| --- | --- | --- | --- |
| G2-1 | `Vn=0.6Fy(d tw)Cv` | fy, d,tw,h,E,kv | **Aw=d tw**, but **slenderness uses clear h/tw**. Do not replace d by h in Aw |
| G2-2 | `Cv=1; φ=1; Ω=1.5` | h/tw,Fy,E,rolled section | Only **rolled I** with `h/tw≤2.24√(E/Fy)` |
| G2-3 | `Cv=1` | kv,E,Fy,h/tw | `h/tw≤1.10√(kv E/Fy)` |
| G2-4 | `Cv=1.10√(kv E/Fy)/(h/tw)` | same | `1.10√ < h/tw ≤1.37√` |
| G2-5 | `Cv=1.51kvE/[Fy(h/tw)²]` | same | `h/tw>1.37√` |
| G2-6 | `kv=5+5/(a/h)²` | spacing a, h, tw | Use kv=5 when `a/h>3` OR `a/h>[260/(h/tw)]²`; unstiffened `kv=5` requires `h/tw<260` |
| G2.2 | Stiffeners may be omitted for `h/tw≤2.46√(E/Fy)` OR when `available G2(kv=5)>Vr` | demand, h/tw | Explicit `Vr` from current combination; no invented zero |
| G2-7/G2-8 | `Ist≥b tw³ j; j=max(0.5,2.5/(a/h)²−2); b=min(a,h)` | stiffener plate geometry, web tw,a,h | Moment of inertia about **web midplane for paired**, **web contact face for single** |
| G3.1 | Eligible interior 4-sided panel, `a/h≤3`, `a/h≤[260/(h/tw)]²`, `2Aw/(Afc+Aft)≤2.5`, `h/bfc,bft≤6` | end-panel identification, neighbor geometry, flanges | No TFA for end panels or missing bounding support |
| G3-1/G3-2 | `0.6FyAw` or `0.6FyAw[Cv+(1-Cv)/(1.15√(1+(a/h)²))]` | as above | Only credit after G3.1 and G3.3/G3.4 conditions |
| G3-3 | `(b/t)st≤0.56√(E/Fyst)` | stiffener width/thickness/Fyst | Need separate stiffener grade, do not silently assume same as web |
| G3-4/G3-5 | `Ist≥Ist1+(Ist2−Ist1)(Vr−Vc1)/(Vc2−Vc1)` with `Ist2=h⁴ρst^1.3/40 (Fyw/E)^1.5` | left/right panel loads, resistances, stiffener Fy | Use **minimum** adjacent available capacities and **maximum** demands; no TFA if outside Vc1–Vc2 |
| G7 | **Each** flange shear element `Aw=b tf`, `b=bf/2`, `h/tw=b/tf`, `kv=1.2`. Total for I is **2 flange elements** | bf,tf,Fy,E; **torsion = 0** | AISC G2.1(b) Cv; φ=0.9/Ω=1.67. **Not** 2 × (bf tf) |

### Critical error found and fixed — G7

Prior code incorrectly used `Aw=bf tf` per flange and then multiplied it by two. For an I-section where Cv=1, **the old weak-axis nominal shear resistance was exactly twice the correct value**.

Independent example `bf=300mm, tf=20mm, Fy=345 MPa, E=200000MPa`:

- `b=bf/2=150mm`, `lambda=150/20=7.5`; `Cv=1` (kv=1.2).
- `Aw per shear-resisting element=150×20=3000mm²`.
- `Vn per flange = 0.6×345×3000/1000 = 621kN`.
- `Vn for two flange elements = 1242kN`.
- `φVn=0.90×1242=1117.8kN` (LRFD).
- `Vn/Ω=1242/1.67≈743.7kN` (ASD).

All original 2010 Chapter G formulas are now delegated by `aisc360-10-ih-shear.mjs` to `aisc360-10-ih-shear-formulas.mjs`. The extraction is independently regression-tested in `frontend/vue/tests/geometry/aisc36010-shear-formulas.test.js`, and the older shear tests are updated for G7.

## Stiffener construction review to retain

G2.2 still requires independent validation of **actual attachment**, weld termination (4tw to 6tw from web-to-flange weld for stopped short plates), single-stiffener attachment to compression flange when required, ≤305mm bolted connection spacing and intermittent weld clear spacing ≤16tw or ≤250mm. Existing `attachment_details_verified` is an engineering **declaration**, not proof that these dimensional requirements were checked by the package. A future geometry-driven welding / J10 module must be implemented before any blanket stiffener approval. Boundary stiffeners and concentrated loads require **Chapter J10** checks separately.

## Material Library integration

The existing Laravel `materials` table is authoritative: `properties.yield_strength → Fy`, `ultimate_strength → Fu`, `elastic_modulus → E`, `poisson_ratio → ν`; compute `G=E/[2(1+ν)]`. The API `GET /api/v1/member-design/materials` and `GET /api/v1/member-design/materials/{id}` return a versioned grade snapshot and source checksum. **Never hardcode steel grade values**, and do not conflate the AISC nominal constants E=200000 MPa, G=77200 MPa with values for a different selected material; differences must be reviewed.

The package `applyDbMaterial(input,record)` maps a server-resolved DB DTO into calculation inputs (including G) with source provenance. The offline GitHub Pages viewer may still use its legacy manual fixture; any such result is marked **REVIEW_REQUIRED** for missing DB material selection.

## Validation and release

- UI AISC 360-10 results are labelled REVIEW_REQUIRED when no DB grade is selected or the material source itself is unverified.
- Original Chapter G formula tests and existing Chapter G shear/stiffener/tension-field regression tests must all pass.
- Full member certification still requires worked examples for G3 stiffeners, real weld/bolt details, J10 and SAP2000 design-station parity; existing numerical calculations alone are insufficient.
- PR is kept Draft until all package/test/isolated-engine gates are green and engineering review is complete.

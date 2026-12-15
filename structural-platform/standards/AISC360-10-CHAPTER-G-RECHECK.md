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
| G7 | **Each full flange** `Aw=bf tf`; `b=bf/2` ONLY for `b/tf`; `kv=1.2`; total `Aw=2bf tf` | bf,tf,Fy,E; torsion = 0 | AISC 360-10 G7/G2.1(b), confirmed by official AISC Design Examples V14.0 G.6 |

### G7 re-audit — original source and worked-example correction

**AISC Design Examples V14.0, Example G.6 (W21×48)** clearly gives for the two shear resisting flanges:
`Aw=2 bf tf = 2×8.14×0.430 = 7.00 in²`.
It uses `b=bf/2` ONLY to compute the slenderness `b/tf`, not the per-flange area.
The previous patch that substituted `Aw=(bf/2)tf` **incorrectly halved the real available weak-axis shear strength**. This has been reversed, and official G.6 is the golden regression.

For the example `bf=300 mm, tf=20 mm, Fy=345 MPa, E=200,000 MPa, Cv=1`:
- `Aw per flange = 300×20 = 6,000 mm²`.
- `Vn per flange = 0.6×345×6,000/1,000 = 1,242 kN`.
- `Vn for two full flanges = 2,484 kN`.
- `φVn = 0.90×2,484 = 2,235.6 kN` (LRFD).
- `Vn/Ω = 2,484/1.67 ≈ 1,487.4 kN` (ASD).

This is a normative **correction of the preceding audit**, not an optional adjustment.
See the original AISC Design Examples V14.0 official source:
https://www.aisc.org/globalassets/aisc/university-programs/teaching-aids/first-semester-design-examples.pdf


## G2.2 dimensional attachment verification (implemented)

`g2StiffenerAttachment2010()` now checks explicit weld/bolt inputs: whether
a stiffener stops short, no bearing load in that case, termination gap 4tw–6tw,
maximum bolt pitch 305mm, intermittent weld clear spacing min(16tw,250mm),
and single-stiffener attachment to the compression flange. The Shear engine
records `attachment_review_basis = DIMENSIONAL_G2_2_CHECK` only after these
checks pass. Member Compliance blocks `PASS` if enhanced kv or G3 tension
field action used only a checkbox declaration. Full weld/bolt strength and
concentrated-force J10 checks remain separate.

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

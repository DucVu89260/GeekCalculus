# AISC 360-10 I/H — Input Contract for a standalone member package

**Units:** mm, MPa, kN, kN·m. Stress is nominal steel material strength (e.g. AISC nominal E=200,000 MPa, G=77,200 MPa); keep separate from external Direct Analysis reduced stiffness.

## Required inputs BEFORE computing member strength

| Namespace | Fields | Source | Engineering rule |
| --- | --- | --- | --- |
| `method` | `ASD` or `LRFD` | engineer + combo definition | No load conversion or guess from combo title |
| `section` | `h_mm,bf_mm,tw_mm,tf_mm` positive | SAP geometry / manual | Sharp-corner, doubly symmetric rectangular plates; h > 2tf, bf ≥ tw |
| `section` | `fabrication=BUILT_UP`, `web_attachment=WELDED` | fabrication/shop detail | Other shapes/formations need separate verified module |
| `material` | `fy_mpa,fu_mpa,e_mpa` | certified material | Fu≥Fy; AISC nominal E=200,000 MPa required for supported DAM path |
| `member` | `lx_mm,ly_mm,lz_mm,lb_mm` | brace layout | Four INDEPENDENT lengths, no automatic Lz=Lb or Ly=Lb |
| `member` | `kx,ky,kz`, `g_mpa` | analysis/design basis | Direct Analysis currently supports Kx=Ky=Kz=1; G=77,200 MPa nominal |
| `forces` | `axial_kN,moment_x_kNm,moment_y_kNm,shear_x_kN,shear_y_kN,torsion_kNm` | SAP force vector or manual | ALL six explicitly given, including zeros; same station/case/step, same local axes |
| `moment_diagram` | `mode: CONSERVATIVE` or complete `QUARTER_POINTS` | manual initially; SAP later | No signed-quarter Cb or guessed Mmax |
| `assessment` | `scope=GROSS_MEMBER` | engineering scope | Gross member strength, NOT net section, connection or full structural model |
| `analysis` | `method=DIRECT` | external analysis declaration | This package never runs SAP2000 and never verifies P-Δ/P-δ or 0.8τb itself |

### Conditional inputs & unsupported scenarios

| Condition | Further required data | Treatment |
| --- | --- | --- |
| Web shear | explicit `V2`/local shear, web thickness, stiffener detail and `web_clear_height` where relevant | G2/G3; if stiffener needed, must supply actual panel/plate geometry |
| Weak-axis shear | `V3`, zero torsion (or H3 checked outside package) | G7 |
| Tension/member with holes | `holes`: transverse critical path, nominal hole sizes, hole counts, stagger/slots if present; `tension_connection`: U, connected parts, length, eccentricity | D2/D3/F13/H4; not part of current GROSS scope |
| Intermediate transverse stiffeners | `stiffeners`: spacing, plate thickness/width, steel Fy, layout, inertia axis and attachment verification | G2.2; if missing, no invented area/stiffness |
| Tension-field action | `tension_field_action`: panel and boundary condition, adjacent panels, bounding stiffeners | G3; choose disabled unless explicitly engineered |
| SAP2000 Cb quarter points | `mmax,ma,mb,mc`, segment start/end, brace points and same case+step; verified coverage of all extrema | F1-1; user can always choose conservative Cb=1 for interim |
| Steel frame full stability | analysis model/revision, seismic/wind load combinations, DAM vs ELM, P-Delta/P-small-delta, notional load, EI/EA, Tau-b, ASD 1.6 scaling, `K` + lengths/overwrites | External model audit, NOT member package |
| Rolled W with fillets | AISC/CSI profile geometry including clear web h, true J/Cw, catalogue Fy | Dedicated ROLLED I/H module or independently verified geometry |
| Tapered/nonprismatic | station geometry and variation-based stability member theory | Separate tapered-member design package |
| Nonzero torsion | torsion and combined-stress Chapter H3 | Block / external verified module |
| Concentrated loading | web local yielding/crippling/sidesway/bearing, patch loads | Chapter J10 and its own member/connection module |
| Seismic or fatigue | AISC 341, Chapter J/R fatigue where relevant; site/project system data | Separate system checks |

## Return contract

```json
{
  "package": {"contract":"gc-aisc36010-symmetric-ih-1"},
  "review": {
    "status":"READY_FOR_MEMBER_STRENGTH",
    "blockers":[],
    "limitations":[],
    "notes":[]
  },
  "section_properties": {"canonical":{}, "geometry_hash":"...", "solver_version":"..."},
  "member_strength": {"limit_states":{}, "member_compliance":{}, "overall_status":"..."},
  "acceptance": {
    "status":"REVIEW_REQUIRED",
    "structural_model_status":"NOT_VERIFIED",
    "member_check_status":"..."
  }
}
```

The member package can return a numerical **member strength PASS**, but NEVER a verified SAP model PASS. In particular, a user declaration of DAM, K=1 and zero torsion is not evidence that the actual SAP2000 analysis had the requested settings. A future SAP adapter must preserve `frame+element+ObjSta+ElmSta+combo+step+axis map+analysis/design section+code edition` provenance.

## Independence and units

`designSymmetricIH(input)` recomputes canonical geometric values from `section` dimensions. It DOES NOT accept caller-supplied `Ag,Ix,Iy,Zx,J,Cw` as authoritative: avoids accidental mixing of different sections when comparing the design model and SAP exported geometry. Same code path must serve web UI, batch processing and SAP connector.

### Release requirements (must ALL be satisfied before 1.0)

- Each code branch benchmarked against original ANSI/AISC 360-10 equations and at least one independent AISC Design Example 14.0 / verified hand solution.
- Full critical slenderness threshold tests, all valid modes ASD/LRFD and signed forces.
- Source tracking for code revision and AISC edition; golden fixtures with real SAP model station+combo+Step details.
- Validation of Chapter C/Appendix 8 member stability and external model analysis settings before project acceptance.
- Isolated package build + Node test suite + Docker engine tests + frontend tests, all green; no outstanding verification caveats.

## Temporary Git material reference / SAP batch (offline phase)

- Git source: `packages/aisc36010-member-design/data/materials.reference.aisc36010.json`.
- DB fallback: the **same** UI uses authenticated `/api/v1/member-design/materials` when Laravel is reachable, otherwise loads static Git JSON; no Docker.
- `listGitReferenceMaterials()` lists reference grades, `applyGitReferenceMaterial(input, code)` injects Fy/Fu/E/G and provenance, and explicitly sets `review_required=true`.
- Git grade mismatch of code/checksum/Fy/Fu/E/G is `INPUT_REQUIRED`, not a valid reference grade.
- `designSymmetricIHBatch({memberInput,cases})` requires 6 concurrent signed forces, frame, combo, station and optionally step for each check; cannot claim source coverage or SAP model validity.

### G2.2 dimensional stiffener detail

```json
"stiffeners": {
  "spacing_mm": 650,
  "layout": "PAIRED",
  "thickness_mm": 10,
  "width_mm": 100,
  "attachment_details_verified": true,
  "attachment_details": {
    "method": "CONTINUOUS_FILLET_WELD",
    "stopped_short_tension_flange": false,
    "web_weld_continuity_confirmed": true
  }
}
```

AISC 360-10 §G2.2 rules: weld terminated **4tw–6tw** from web-to-flange
weld toe when stopped short (and no concentrated bearing/reaction);
single stiffener must be connected to rectangular compression flange;
bolts ≤305mm pitch; intermittent weld clear gap ≤min(16tw,250mm).
When this detail is missing, an enhanced shear calculation may be shown as
a numerical comparison but Member Compliance remains `REVIEW_REQUIRED`.
These dimensional checks **do not** verify strength of bolts/welds or J10.

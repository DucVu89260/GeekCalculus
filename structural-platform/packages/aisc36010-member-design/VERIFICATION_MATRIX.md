# Member Design AISC 360-10 — Clause-by-Clause Verification Register

Status **2026-12-15**, engineering audit of current GeekCalculus main code. All sources are explicitly version-pinned to ANSI/AISC 360-10, not AISC 360-16/22. Canonical formula source: `standards/aisc360-10-ih-source.mjs` with PDF SHA-256 `f9b15004cf51dbaec6c06588d81aa5256be268af87906e5ba863c289795f4e99`.

*Meaning of labels:* **I** = implemented in code, **U** = unit/branch tests exist, **H** = independently calculated hand sample on same sharp-corner geometry, **A** = end-to-end official AISC example reproduced with identical materials/sections/design conditions, **S** = SAP2000 design report and member stations independently reproduced. **No** is NOT a failure of a provision; it is an unresolved verification requirement.

| Source AISC | Scope and equations (2010 edition) | Input requirements | I | U | H | A | S | Release gate |
| --- | --- | --- | :---: | :---: | :---: | :---: | :---: | --- |
| B4.1a | λr compression, kc, rolled/built-up | h, bf, tw, tf, Fy, E, fabricated h | Yes | Yes | Yes | No | No | Benchmark slenderness at 2010 table thresholds |
| B4.1b | λp/λr flexure, compact/noncompact/slender | geometry, Fy, E, FL, kc, section type | Yes | Yes | Yes | No | No | Align actual clear web and flange geometry with SAP |
| C1–C3 | P-Δ, P-δ, imperfections, reduced stiffness, DAM K factors | model, analysis, notional loads, 0.8τb, K, ASD scaling | External declaration | Partial | No | No | No | **Model analysis cannot be verified by member engine** |
| D2–D3 | FyAg, FuAe, An, U and connection load transfer | Fu/Fy, net hole paths, U/connection geometry | Restricted | Yes | Partial | No | No | Stagger/slot/connection holes outside validated gross scope |
| E3/E4 | Fe,x Fe,y Fe,z; Fcr; Pn | Ix,Iy,Cw,J, Kx/Lx,Ky/Ly,Kz/Lz,G | Yes | Yes | Yes | E.3 within E7 only | No | Additional nonslender E.1/E.4 benchmark |
| E7 | Qs Qa effective width and E7 compression | Fy,E,kc, web + flange b/t, K, Cw/J | Yes | Yes | Yes (slender flange) | E.3 slender flange only | No | E.2 slender-web Qa still needs an official full-input benchmark |
| F1/F2 | Cb, Lp,Lr,rts, LTB, Mp | entire unbraced segment, Cb, Ix/Iy/J/Cw,Sx,Zx,Lb | Yes | Yes | Yes (short Lb) | Only Cb F.1-2B | No | Complete F.1-2B section strength and alternative Cb diagrams |
| F3 | noncompact/slender flange local buckling | geometry and kc, FL, Fy,E | Yes | Yes | Partial | No | No | AISC F.3A branch with tabulated rolled section |
| F4 | compact/noncompact web in major bending | Iyc/Iy, Rpc, rt, J, FL, Lb,Cb | Yes | Yes | Partial | No | No | AISC source + independent noncompact-web F4 worked example |
| F5 | slender web, Rpg, flange LTB and FLB | aw, h/tw, rt, Lb,Cb, kc, stiffeners | Yes | Yes | Partial | No | No | independent F5/13.2 benchmark |
| F6 | minor bending yielding and FLB | Sy,Zy, bf/tf, Fy,E | Yes | Yes | Yes (compact) | No | No | AISC F.5 official published W catalog benchmark |
| F13/H4 | flange holes + axial/tension interaction | top/bottom net flange, hole path, Fu, signed M | Restricted | Yes | Partial | No | No | hole/stagger/mixed flexure check before approved connection-aware scope |
| G2/G3 | Cv, kv, shear, stiffener and tension field | Vy,a/h, Ist, end-panels, bounding stiffener, Fy | Yes | Yes | Partial | No | No | official AISC G.* shear and stiffener detailed examples |
| G7 | weak-axis shear of two complete flange plates; b=bf/2 only for slenderness | Vx, bf, tf, Fy, E, zero torsion | Yes | Yes | Yes | G.6 equation benchmark only | No | rolled W21×48 end-to-end requires rolled fillet property module |
| H1 | biaxial N–M interactions | simultaneous Pr, Mrx, Mry and all available strengths | Yes | Yes | Yes (compression + bending) | No | No | AISC H.1A/H.1B identical station/combination |
| J10, seismic AISC341, fatigue | concentrated force/fatigue/seismic checks | actual wheel/patch loads, load history, framing type | Out of package | No | No | No | No | separate modules or explicit not-applicable |

## Reproducible benchmark 1 — manually fabricated sharp-corner I/H

Data: `h=800, bf=250, tw=24, tf=16, Fy=345 MPa, Fu=450 MPa, E=200000 MPa, G=77200 MPa, Kx=Ky=Kz=1, Lx=Ly=Lz=4000 mm, Lb=1000 mm`. For signed `P=-300 kN, Mx=250 kN·m, My=40 kN·m`, with Direct Analysis assumed externally and gross-member scope:

- `Ag=2bf tf+(h−2tf)tw=26432 mm²`.
- `Ix=[bf h³−(bf−tw)(h−2tf)³]/12=2.135452331×10^9 mm⁴`.
- `Iy=[2tf bf³+(h−2tf)tw³]/12=4.255140267×10^7 mm⁴`.
- `rx=284.23655 mm`, `ry=40.122864 mm`.
- `Fe,x=9967.118 MPa`, `Fe,y=198.607 MPa`; verify independent E4 `Fe,z` not governing.
- `Fcr,y=166.747 MPa` from E3-2; `Pn=4407.465 kN`.
- `Lp=1700.239 mm` from F2-5; `Lb=1000<Lp` hence `Mn,x=Mp=2302.856 kN·m`.
- `Mn,y=min(Fy Zy,1.6 Fy Sy)=187.907 kN·m` from F6-1.
- LRFD: `φPn=3966.718 kN`, `φMnx=2072.570 kN·m`, `φMny=169.116 kN·m`.
- For `Pr/Pc<0.2`, H1-1b `D/C≈0.39496` LRFD. This is a local member-strength example only.
- ASD using **identical numerical demands only to test formula/method switching** gives `Pn/Ωc=2639.200 kN`, `Mnx/Ωb=1378.955 kN·m`, `Mny/Ωb=112.519 kN·m`, `H1≈0.59363`. **These identical ASD forces are NOT a converted ASD load combination.**

The test `tests/member.test.mjs` independently recomputes geometry, E3 and F2/F6 closed forms. Remaining provision checks still require certification as listed above.

## Reproducible benchmark 2 — AISC Design Examples V14.0 F.1-2B

For a W18×50 supported at third points: same-segment *absolute* moment magnitudes give `Cb≈1.01` (center segment) and `Cb≈1.46` (end segment). These F1-1 quantities pass standalone tests. However **the W18×50 is rolled**, and the current built-up sharp-corner package intentionally rejects that fabrication: it is invalid to claim the full `Mn` is verified against this example until the rolled catalog Section Properties path is separately implemented/confirmed.

## Sap2000 future adapter: no changes to calculation math

Required source identity for every demand: `model / SAP_version / design_code / analysis_method / frame / analysis_element / station (ObjSta, ElmSta) / LoadPattern & Case / Combo factors / StepType & StepNum / local123 axis direction / design section / K/L22/L33/LTB / analysis and design overwrites / all six simultaneous forces`. Cb is a separate per-**unbraced-segment** input, not the maximum M3 at a single station. Default engineering mode may explicitly choose Cb=1 until the full same-combination moment diagram is available.

## Release decision

**NOT READY for 1.0 package certification** until all rows required by the supported scope have H, A and relevant S coverage. Source code and bundled RC package may be used for verification/development only. Keep `acceptance.status=REVIEW_REQUIRED` regardless of local strength D/C until the external structural model is independently verified.

Sources: AISC 360-10 Specification (original June 22, 2010), AISC Design Examples 14.0 (official first-semester PDF, 2011), CSI SAP2000 *Steel Frame Design AISC 360-10* (version-specific), and `structural-platform/engineering/AISC36010_SAP2000_MEMBER_VERIFICATION_MATRIX.md`.

## Added original-edition E.3 numerical fixture (slender flange built-up)

The `tests/member.test.mjs` E.3 benchmark comes from AISC Design Examples V14.1 reproduced with annotated SI values in: https://indico.cern.ch/event/656087/contributions/2672716/attachments/1510724/2356459/example_of_application_of_AISI_360_10_and_parallel__with_EC3.pdf . Dimensions in the AISC example are PL 3/8×10-1/2 flanges and PL 1/4×7-1/4 clear web, full depth 8 in, L=15 ft pinned, Fy=50ksi. The third-party file adds EC3 red annotations; only the AISC numeric equations and units are used as the benchmark.

Independent 2010 AISC hand values: `A≈9.69 in²`, `Iy≈72.4 in⁴`, `kc≈0.743`, `Fe,y≈65.9ksi`, `Fe,z≈71.2ksi`, `Qs≈0.977`, `Qa=1`, `Fcr≈35.8ksi`, `Pn≈347 kip`, `φPn≈312 kip`, `Pn/Ω≈208 kip`. The package test uses exact 25.4mm/in and ksi↔MPa conversion, and compares at tolerances consistent with the original example's published rounding. This verifies **one E7 flange branch**, not the full E7 slender web Qa implementation.

## Offline Git reference-grade workflow and engineering release review

- Temporary file `packages/aisc36010-member-design/data/materials.reference.aisc36010.json` contains A992 and A36 **reference only** grades from original AISC worked examples. Runtime does not need a Docker database. Production material selection should later use authenticated Laravel.
- `designSymmetricIHBatch()` checks separate simultaneous six-component member forces for each combination/station; it never fabricates concurrent forces from independent envelope maxima.
- The G7 source has been **re-corrected** against original AISC Design Examples V14.0 **G.6**: each flange shear element uses `Aw=bf tf`; both flanges `Aw=2 bf tf`; `b=bf/2` only defines the slenderness `b/tf`.
- G2.2 attachment details now have explicit weld/bolt dimensional checks. A legacy `attachment_details_verified` boolean may produce a numerical shear branch but cannot give global member `PASS` when stiffener-enhanced kv or TFA depends on it.
- Gross tensile yielding D2-1 alone **never** grants a full-member tension PASS without net fracture D2-2 and D3 connection transfer. Definite numerical FAIL is displayed even if other verification blockers remain.
- Still **NOT VERIFIED v1.0**: E7 slender web (Qa), F4/F5 and G3 detailed independent AISC examples, physical weld/bolt resistance, Chapter J10 concentrated loads, and SAP2000 model/station/code-edition parity.

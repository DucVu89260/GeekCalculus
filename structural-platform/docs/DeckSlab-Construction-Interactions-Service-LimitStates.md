# DeckSlab — Construction interactions and Service limit states (AISI/SDI/ACI)

> Superseded for status rules: the manual confirmations and `REVIEW_REQUIRED` gates described here were replaced by automatic checks. See `DeckSlab-Complete-DC-And-Report.md`.

## Construction (1 m strip, LRFD)
- **No concentrated construction load implemented.** Reserved for later.
- **AISI S100-16 (2020) w/S3-22, §G2.1/G2.3:** For an unreinforced, hole-free flat web, calculate `Vy=0.6htFy`, `Vcr=ht*pi² E kv/[12(1−ν²)(h/t)²]`, `kv=5.34`, `lambdaV=sqrt(Vy/Vcr)`. Eq. G2.1-1/-2: `Vn=Vy` for `lambdaV<=0.587`, otherwise `Vn=[1−0.25(Vcr/Vy)^0.65](Vcr/Vy)^0.65 Vy`. `h` is measured along the inclined web, so the vertical resistance per web is `Vn sinθ`; sum web count per metre. LRFD `φv=0.90` is only enabled when user verifies AISI B4 applicability; otherwise REVIEW_REQUIRED. Extra G2 test checks every formula and geometry restrictions.\n- **AISI S100-16 (2020), §H2 Eq H2-1** bending/shear interaction for webs without G4 transverse stiffeners: `sqrt[(Mu/Ma_lo)^2+(Vu/Va)^2] <= 1`. Importantly both forces are evaluated **at the same x and within the same design combo**; never combine unrelated Mmax and Vmax from independent patterns. For each uniform-load span exact candidates follow V(x)=0 and M(x)=w Ma²/Va² plus endpoints, and both signs of M have distinct verified Ma. The full available flexure and shear require AISI F2/F3/F4 (including local/global/distortional) and G2 confirmation. Local-only EWM generated from an ideal trapezoid is *not* an authorized full Ma.
- **AISI S100 §H3-1(b)** per independent solid unreinforced web: check both Pu <= phi_w Pn and Mu <= phi_b Mnlo plus `0.91(Pu/Pn)+(Mu/Mnlo) <= 1.33*0.9` for nonexempt support. Only after verifying web arrangement and connections; all P/M from the **same combo**, at the same support, with forces divided by the actual number of solid webs per metre. At continuous interior supports, exemption from interaction is permitted **only after** confirming compression edge transverse restraint and adjacent web spacing <=254 mm. Individual P/M checks remain necessary. There are no inferred qualifications.
- **AISI web crippling §G5/Table G5-5** from earlier module supplies per-web Pn and phi; verify EOF/IOF support and fastener connection. Support moments are extracted from the concurrent stage solution, not an unrelated moment envelope.
- Local/distortional/global resistance cannot be declared verified without source/code checks. Panel exposes each confirmation flag separately and never returns project-level PASS.

## Service
- **Main reinforcement parser:** input `D10A200`, `D12@150`, `Ø10a200` etc. to get bar diameter, center-to-center spacing, `As=πdb²/4*(1000/s)`. Main reinforcement automatically supplies the negative-moment top rebar section routine from the previous phase. No duplicate diameter+spacing controls.
- **ACI 318-19 §24.4.3** preliminary shrinkage/temperature `As,min=0.0018 bh` and spacing <= min(5h,450 mm), independently from flexural reinforcing minimum, development and concrete cover requirements. Main flexural reinforcement and shrinkage/temperature reinforcement are not necessarily the same layer or direction; verify actual reinforcement position.
- **Longitudinal shear bond:** SDI C-2017 composite section bond check requires qualified manufacturer/test-based `φV_bond` specific to profile and actual application/shear span. `D/C = |Vu| / φV_bond`. Without qualified test strength and source, returns REVIEW_REQUIRED; no invented bond constants from gross geometry.
- **ACI 318-19 Table 22.5.5.1(c):** optional source-verified concrete one-way shear `φVc=0.75*0.66*λs*λ*ρw^(1/3)*sqrt(fc)*bw*d` with MPa/mm consistent, `Vc<=0.42*λ*sqrt(fc)*bw*d` (22.5.5.1.1) and `sqrt(fc)<=8.3 MPa` (22.5.3.1, 22.6.3.1); requires rib-equivalent effective concrete shear width confirmation AND explicit verification that the selected D10A200 main bars are the longitudinal tension reinforcement at the shear-critical section (top steel cannot be reused by default in a positive-bending composite region). This sectional check is not a substitute for qualified deck/concrete bond or local support mechanics.
- **ACI 318-19 Table 22.6.5.2:** punching check takes independently entered service localized Vu and verified rib-effective critical perimeter b0 located d/2 from actual load area; `φVc = 0.75*min[0.33,0.17(1+2/β),0.083(2+αs d/b0)]*λs*λ*sqrt(fc)*b0*d`. Blocks missing position/critical section. **Does not activate construction concentrated-load analysis**; no uniform-load surrogate for punching.
- **Service elastic deflection:** reuse the 1–6-span stiffness solver to obtain nominal all-span-loaded M(x) under D+COL+SDL+MELL; integrate v''=-M/EI with zero v at each ideal support, locate peak, compare to selected L/limit. Requires user-verified effective E*I, not gross I. Time-dependent concrete effects, reduced composite stiffness, creep, cracking, shrinkage, construction shoring and partial-span patterned serviceability remain REVIEW_REQUIRED.
- User input for b0/strength/verified EI is always optional; missing prerequisites show review required. None of these numeric screens is a full code compliance certificate.

## Independent regression benchmarks
1. `D10A200` As=392.699 mm²/m. For 130mm slab, shrinkage minimum 234 mm²/m (only the stated ACI check).
2. AISI H2 concurrent span M/V, H3 per-web same support M/P, and 254mm interior exemption guard.
3. ACI one-way and punching SI equations independently evaluated against formula.
4. Single simply supported UDL deflection `5qL^4/(384 EI)` and missing EI gate.
5. Shear bond qualified/unqualified conditions.

## References
- AISI S100-16(2020) §F2–F4, §G2, §G5 Table G5-5, §H2 Eq H2-1, §H3 Eq H3-1(b) and interior support exception: https://cfsei.memberclicks.net/assets/docs/Publications/aisi-standards/AISI-2020-SERIES/AISI%20S100-16%20%282020%29%20wS2-20_s.pdf
- SDI FDDM2 composite shear bond and ACI one-way/punching pointers, §2.4.B.9/10: https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf
- ACI 318-19 Chapter 22, §24.4.3 shrinkage/temperature; explicit project-adopted edition required.

**Release status:** Numerical screened modules, not full code-certified design. Additional tests/manufacturer reports and real profile geometry remain mandatory.

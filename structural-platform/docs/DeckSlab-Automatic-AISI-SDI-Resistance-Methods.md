# DeckSlab automatic section and strength algorithms — AISI / SDI development boundary

> Superseded for status rules: the manual confirmations and `REVIEW_REQUIRED` gates described here were replaced by automatic checks. See `DeckSlab-Complete-DC-And-Report.md`.

## Construction — AISI S100-16 (2020) / Appendix 1

1. For ideal unperforated 5-segment trapezoids with no intermediate flange stiffeners, use base steel thickness t = coated nominal − specified coating deduction. The AISI Appendix 1 §1.1 reduction is calculated for a stiffened flat in compression: Fcr = k π² E (t/w)²/[12(1−ν²)], λ=√(f/Fcr), b=ρw, ρ=1 for λ≤0.673, otherwise (1−0.22/λ)/λ. Top/bottom flats are stiffened on both sides; k=4.
2. Webs have compressive/tensile stress gradients; AISI Appendix 1 §1.1.2 gives ψ=|f₂/f₁|, k=4+2(1+ψ)³+2(1+ψ), b1=be/(3+ψ) and b2=be/2 for ψ>0.236 (otherwise be−b1) when depth/width ratio≤4. Iteratively form the effective thin-wall section and neutral axis independently for positive/negative bending. Calculate local effective I and S. **This is only AISI local-buckling EWM:** lateral-torsional/global and distortional buckling, real corner radii, shape-specific embossments/returns/lips, material strength improvements and stiffness are not checked. Output is PRELIMINARY_EWM, never full code-certified capacity.
3. Web crippling: AISI S100 G5-1 and Table G5-5 for multi-web deck sections. Full published C, CR, CN, Ch, φ table for EOF/IOF/ETF/ITF and fastened/unfastened is encoded. Pn per solid web = Ct²Fy sinθ(1−CR√(R/t))(1+CN√(N/t))(1−Ch√(h/t)), multiplied by 2×1000/pitch webs per metre. Enforces N≥19 mm, h/t≤200, N/t≤210, N/h≤3, 45°≤θ≤90°, R/t row limits and support fastener condition (spacing ≤460 mm for fastened classification). Reaction demand is taken from **support reaction envelope** of factored stage combinations, not from shear peak. G5-5 geometric screening is not a full support resistance check: beam support bearing, point load, interaction, local weld effects and real flute details require further verification.
4. Existing certified manufacturer effective S and code-qualified strength screen remains available separately and is the only basis for source-qualified construction flexure check. The new automatic EWM displays local-only M estimate with explicit caveats.

## Service — ANSI/SDI C-2017 Appendix 2 and ACI 318

1. **Prequalified section method:** require actual manufacturer-qualified embossment K (K≤1), matching profile, stated source, concrete strength and steel Fy. Use cracked slab section Icr transformed to steel, neutral axis ycc, My=Fy Icr/(H−ycc) (SDI C-2017 A2-9), Mno=KMy (A2-8), LRFD φs=0.85. The existing cracked-section routine supports ONLY neutral axis within solid topping above the rib crest; otherwise reports NOT_APPLICABLE rather than pretending rectangular concrete applies. This calculation does not replace longitudinal shear-bond or other strength/serviceability states.
2. **Negative moment with upper steel reinforcement:** supports only a ribbed one-way slab over continuous supports with engineer-confirmed reinforcing continuity and development. Compute As=πdb²/4×1000/s, d=H−cover−db/2 from concrete compression bottom, enforce T=As fy=0.85 f'c ∫₀ᵃb(y)dy with bottom-flute concrete width b(y) increasing linearly from `wb/pitch` at the soffit to `(pitch−wt)/pitch` just below the rib crest, then full width above the crest (the deck top flat is not concrete). Compression centroid yC=∫yb(y)dy/∫b(y)dy, Mn=T(d−yC). Use ACI 318 β1 and check εt=.003(d−c)/c ≥ εy+.003 before assigning φ=0.9; otherwise REVIEW_REQUIRED. This is only a sectional flexural model. Reinforcement minimum, ACI anchorage, cracking, one-way shear, punching, ductility redistribution and edge/detail limits still require checks.

3. **SDI C-2017 concrete limits:** f'c ≥ 21 MPa; when f'c > 42 MPa (6000 psi) the strength calculation uses 42 MPa. β1 for the A2/A3 classification is 1.05 − 0.05 f'c(ksi), bounded to 0.65–0.85 (the earlier SI expression exceeded 0.85 between 27.58 and 30 MPa). The negative-moment section follows ACI 318-19 and keeps the entered f'c.
4. **SDI minimum temperature/shrinkage steel, §2.4.B.15.a.1:** 0.00075 × concrete area above the deck, not less than 59.3 mm²/m (6x6-W1.4xW1.4). Shown beside the ACI 318-19 §24.4.3 value of 0.0018 Ag; the engineer selects which governs. The SDI clause values were taken from published manufacturer documents quoting the standard, not read from the standard itself.

## Independent verification and model limits

- AISI stiffened plate analytical benchmark checks ρ directly against Appendix 1 formula.
- G5-5 web crippling example checks each coefficient and per-pitch web multiplier.
- Positive composite example checks exact algebra φs K Fy Icr/(H−ycc); numerical Icr is cross-checked by the earlier published W2-36 Appendix 5 benchmark.
- Negative reinforcement benchmark checks bar area and compression/tension-controlled mechanics.
- The modules show PRELIMINARY / REVIEW_REQUIRED or QUALIFIED_PREQUALIFIED_SECTION only when required qualifications are explicitly supplied. **No overall project PASS** from the above alone. Manufacturer-certified cold-formed section data are not inferred from provisional H50W1000 flats.

### Primary references

- AISI S100-16 (2020) with Supplement 3, Appendix 1 §§1.1 and 1.1.2, §F3, §G5, Table G5-5: https://buildusingsteel-media.s3.amazonaws.com/wp-content/uploads/2023/06/23212327/AISI-S100-16-2020-wS3-22.pdf
- ANSI/SDI C-2017 Appendix 2, Equations A2-8 to A2-10; Appendix 5 section inertia; FDDM2 composite chapter: https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf
- SDI code edition registry: https://sdi.org/codes-standards/sdi-standards/
- ACI 318-19, strength design and tension-controlled strain check for reinforced one-way slabs.
- A published third-party report demonstrating qualified K and My under SDI SD-2022: https://forms.iapmo.org/ues_reports/reports/ER_0423.pdf

Standard PDF screenshots could not be retrieved in current web tool, so raw table footnotes and official publication applicability require engineer sign-off from the authoritative edition prior to release. All outputs are in 1-m strip units and displayed to 3 decimals; internal precision is retained.

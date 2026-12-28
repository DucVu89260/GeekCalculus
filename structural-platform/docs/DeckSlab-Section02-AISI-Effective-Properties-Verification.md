# DeckSlab Section 02.2 — AISI material/section calculations and qualification boundary

## Scope
Steel deck under **Construction**; design steel thickness `t = coated nominal - coating deduction`, `Fy`, `E`, `ν`, ideal unperforated trapezoid with **sharp corners**. All results are per 1 m projected width. Do not use these stiffness properties for Service-stage composite slab cracked stiffness.

## AISI S100-16 (2020), Appendix 1 — localized plate buckling
For a uniformly compressed two-edge-stiffened plate:
- `Fcrℓ = k π² E/[12(1−ν²)] · (t/w)²`; k=4.
- `λ = sqrt(f/Fcrℓ)`; reference screen uses f=Fy, but final flexural member design must use applicable Chapter F Fn.
- `ρ=1` at `λ≤0.673`; otherwise `ρ=(1−0.22/λ)/λ`.
- `be = ρ w`.
Derived top/bottom flange plate quantities and AISI §1.1.2 web stress-gradient effective strips feed an integrated centroid, `Ieff` and `Seff+/-`. In the source implementation, full-Fy local-only EWM never substitutes a completed F2/F4/connection buckling design, actual bent corner radius, embossment, transverse lap and measured profile.

### Source-backed numeric benchmark
Bentley STAAD.Pro AISI 2016 worked demonstration reports `w=7.849 in`, `t=0.0713 in`, `E=29,000 ksi`, `Fcrℓ≈8.553 ksi` at `k=4`. The independently evaluated equation with exactly these rounded inputs gives approximately 8.651 ksi; the published 8.553 ksi differs by about 1.15%, so the regression uses a 0.15 ksi cross-reference tolerance and checks exact algebra much more tightly. Do not claim exact agreement for the rounded source example. The program regression uses `f=4.551 ksi` as a **chosen worked screening stress**, and compares the calculated downstream `λ,ρ,be` to the explicitly evaluated algebra. This does not imply Bentley's complete member design is duplicated.

## AISI S100 Chapter G2 — steel web shear
Nominal G2 web shear uses developed flat web width, steel `Fy, E`, web `k_v=5.34`, and web count per pitch. `Vn` is shown as a local web strength candidate. Do NOT display `φVn` until the AISI B4 applicability and actual shear load path are verified at Section 06.1.

## Web crippling G5
`φPn` depends on actual bearing width N, load case (EOF/IOF/ETF/ITF), R, web angle, fasteners and connection condition. No single capacity can be inferred from pure cross-section geometry alone. If a bearing width is explicitly provided, a **sample EOF** may be displayed as `ILLUSTRATIVE_EOF_ONLY` and is not a design PASS. Load combinations/support reactions continue to govern 06.1.

## Distortional F4 and SDI shear bond
- Distortional buckling needs the real deformed-section elastic mode or eligible validated F4 expression, half-wavelength/restraint/corner/lap/support effects. Neither `Jgross` nor `Iy` by themselves establish distortional strength.
- SDI Appendix 2 prequalified K or Appendix 3 tested shear bond comes from independently supported actual embossed profile and testing (e.g. T-CD). `Fy`, `h` and `t` alone cannot establish bond. Use 06.2 qualified data. Retain distinct `TEST_QUALIFICATION_REQUIRED`.

## Regression policy
Test: Bentley plate Fcr numeric source; hand algebra for `λ,ρ,be`; live effective I/S and material sensitivity; G2 nominal-web checked independent method; G5 fastener spacing >460mm is not silently qualified; unavailable F4 and shear bond never synthesize a strength. These are algorithm/eligibility tests, not full manufacturer design certification.

Sources:
- AISI S100-16 (2020) Appendix 1 §§1.1–1.1.2, Chapters F/G: https://buildusingsteel-media.s3.amazonaws.com/wp-content/uploads/2023/06/23212326/AISI-S100-16-2020.pdf
- Bentley STAAD.Pro AISI 2016 worked nominal/local example (k=4 flat width 7.849 in): https://docs.bentley.com/LiveContent/web/STAAD.Pro%20Help-v20/en/GUID-FA23CA34-67BD-4AD0-B1FD-A9BC1B6607F0.html
- SDI Floor Deck Design Manual FDDM2: https://sdi.org/publications/publications/design-manual/floor-deck-design-manual-second-edition-no-fddm2/

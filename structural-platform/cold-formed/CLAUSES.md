# AISI S100-16 clause register: flexural members (US provisions, LRFD and ASD)

Clause/equation numbers, formulas, factors and limits for the cold-formed core. Formulas are restated in ASCII; this is not a substitute for the standard. It is a source register, not a certification of the code that uses it.

## 0. Sources and status

**CONFIRMED** = read in the cited source. **CONFIRMED (extract)** = read through an automated text extraction of the cited page, not on the original page image. **UNCONFIRMED** = not found in a readable source; do not hard-code without a check.

| Tag | Document | Note |
| --- | --- | --- |
| [S100] | AISI S100-16, 505-page PDF, SHA-256 `04b54fc63abc36aef866214fe52de2f03d8de8b8b64f2e902f288fdbde7474ef` | Cover says "Reaffirmed 2020", but the printing history stops at the 2nd printing (March 2018, Errata 1). **Supplement 1 is not incorporated.** |
| [S3] | AISI S100-16 (2020) w/S3-22, 535-page PDF, SHA-256 `706a4bfaf030768d6382324a8d1916acdb749a0e739ef20fa0d7638ba8a9f03a` | Its preface (PDF p. 8) itemises what S1, S2 and S3 changed |
| [D111] | AISI D111-09, Design Guide for Cold-Formed Steel Purlin Roof Framing Systems | Examples use S100-**2007** |
| [CF06] | AISI CF06-1, Direct Strength Method Design Guide (2006) | Extract covers only part of Chapter 8 |
| [G102] | CFSEI Tech Note G102-09 | |
| [STC], [STZ] | STAAD.Pro verification examples, AISI S100-16 | |
| [G450] | GALVASPAN G450 datasheet on a public government record | |

[S100]: https://buildusingsteel-media.s3.amazonaws.com/wp-content/uploads/2023/06/23212326/AISI-S100-16-2020.pdf
[S3]: https://buildusingsteel-media.s3.amazonaws.com/wp-content/uploads/2023/06/23212327/AISI-S100-16-2020-wS3-22.pdf
[D111]: https://core.ac.uk/download/524635769.pdf
[CF06]: https://core.ac.uk/download/229129358.pdf
[G102]: https://cfsei.memberclicks.net/assets/docs/technotes/tn-g102-09.pdf
[STC]: https://docs.bentley.com/LiveContent/web/STAAD.Pro%20Help-v21/en/GUID-F8758025-B7B6-4AA8-8B12-55266EB5B9FD.html
[STZ]: https://docs.bentley.com/LiveContent/web/STAAD.Pro%20Help-v21/en/GUID-4ADC926D-C743-4562-A6A0-4C50D3662CC5.html
[G450]: https://www.industry.gov.au/sites/default/files/adc/public-record/2026-04/non-confidential-attachment-a-4.4.1-13-product-datasheet-non-co_3.PDF

Page references are physical PDF pages of [S100] unless stated.

### Edition differences that matter

| Item | Finding | Source | Status |
| --- | --- | --- | --- |
| Scope of S1-18 | Changed only A3.3.2, E2.2, H1.2 and J7.2. No Chapter F, G, H2, H3, I6.2.1 or Appendix 1/2 formula in this register changed | [S3] p. 8 | CONFIRMED (change list; the standalone S1-18 document was not found) |
| Shear in S3-22 | **Different from this register**: phi_v = 0.90, Omega_v = 1.67, and Vn = Vy for lambda_v <= 0.587, otherwise [1 - 0.25(Vcr/Vy)^0.65](Vcr/Vy)^0.65 Vy. Do not mix with S100-16 w/S1-18 | [S3] p. 115-116 | CONFIRMED |
| Web crippling Tables G5-1, -2, -3, -5 | Number-for-number identical in [S100] and [S3] | both | CONFIRMED |

## 1. General

| Clause | Content | Source | Status |
| --- | --- | --- | --- |
| Symbols | E = 203 000 MPa (29 500 ksi); G = 78 000 MPa (11 300 ksi); mu = 0.30 | [S100] symbols | CONFIRMED (E, G); mu 0.30 confirmed in [D111] |
| A1.2(c) | Rational engineering analysis, members: Omega = 2.00, phi = 0.80. Never less conservative than the factor prescribed for that limit state | [S100] p. 57 | CONFIRMED |
| B4.2 | Outside Table B4.1-1: use A1.2; DSM allowed with A1.2(c) factors or K2 test calibration | [S100] p. 79 | CONFIRMED |
| B4.3 | Shear lag: if span < 30 wf with concentrated load(s) spaced > 2 wf, limit b/w. L/wf: ratio = 30: 1.00, 25: 0.96, 20: 0.91, 18: 0.89, 16: 0.86, 14: 0.82, 12: 0.78, 10: 0.73, 8: 0.67, 6: 0.55. Box: wf = half the distance between webs. L = distance between inflection points for continuous beams | [S100] p. 79-80 | CONFIRMED |
| B7.1 | Delivered thickness >= 95 % of design thickness | [S100] p. 80 | CONFIRMED |
| F1 | Available flexural strength = smallest from F2, F3, F4 as applicable. Z-sections may be designed about the centroidal axis perpendicular to the web; load through the shear centre or twisting restrained | [S100] p. 100 | CONFIRMED |

B4.3 as applied (`shearLagRatio`): the length runs between zero moments around an interior reaction or point load, not more than twice an overhang. Reducing both flange widths to a part r of the full width lowers the strength by no more than about r, so places where the flexure ratio exceeds r are reported and the reduced strength is not computed.

### Table B4.1-1, applicability limits ([S100] p. 78, CONFIRMED)

| Variable | Effective Width Method | Direct Strength Method |
| --- | --- | --- |
| Stiffened compression element w/t | <= 500 | <= 500 |
| Edge-stiffened compression element b/t | <= 90 if Is >= Ia; <= 60 if Is < Ia | <= 160 |
| Unstiffened compression element d/t | <= 60 | <= 60 |
| Web h/t | < 200 unstiffened; <= 260 bearing stiffeners; <= 300 bearing + intermediate stiffeners | <= 300 |
| R/t | <= 10 (above: rational analysis) | <= 20 |
| Lip/flange do/bo (out-to-out) | <= 0.7 | <= 0.7 |
| Edge stiffener | simple only | simple or complex |
| Fy | < 552 MPa (80 ksi) | < 655 MPa (95 ksi) |

w/t > 250 (stiffened) or d/t > 30 (unstiffened): noticeable deformation is likely before full strength; warn.

## 2. Material: ductility, G350/G450, cold work

| Clause | Content | Source | Status |
| --- | --- | --- | --- |
| A3.1.1 | Unrestricted use requires **both** Fu/Fy >= 1.08 **and** elongation >= 10 % in 50 mm (or 7 % in 200 mm) | [S100] p. 68 | CONFIRMED |
| A3.1.2 | Elongation 3 % to < 10 % in 50 mm: use 0.9 Fsy and 0.9 Fu | [S100] p. 69 | CONFIRMED |
| A3.1.3 | Elongation < 3 %: multiple-web configurations only (roofing, siding, deck). For C, Z, BOX return `NOT_APPLICABLE` | [S100] p. 70-71 | CONFIRMED |
| A3.2 | Steel not listed in A3.1 allowed if it meets a published specification and the A3.1 restrictions; undocumented steel needs master-coil properties 10 % above specified | [S100] p. 71-72 | CONFIRMED |
| A3.2.1 | Alternative by test: local elongation >= 20 % in 12.7 mm across the fracture and uniform elongation >= 3 %. Then limited to purlins, girts, curtain wall studs (Ch. F, I6.2.1, I6.2.2, I6.3.1), with axial ratio <= 0.15 | [S100] p. 72 | CONFIRMED |
| A3.3.1 | Design Fy <= specified minimum, unless K2 tests or A3.3.2 | [S100] p. 72 | CONFIRMED |

### Presets (always editable)

| Grade | Fy | Fu | Elongation | Source | Status |
| --- | --- | --- | --- | --- | --- |
| G450 | 450 | 480 | 9 % on 80 mm, t >= 0.60 mm; product range 1.50-3.20 mm | [G450], lists AS 1397:2021 | CONFIRMED (extract) for this product |
| G350 | 350 | 420 | not established | Nominal value confirmed for this project by its engineer (2026-12-29). The AS 1397 table itself was not read; only a trade page states 350/420 | PROJECT CONFIRMED, **not read in AS 1397** |

**G450 needs an engineering decision.** With minimum values, 480/450 = 1.067 < 1.08, so G450 fails A3.1.1(a) whatever its elongation. AS 1397 is not in the A3.1 list. Paths visible in the text:
1. A3.1.2 reduction: Fy = 405 MPa, Fu = 432 MPa. The datasheet elongation is on 80 mm, not the 50 mm the clause uses.
2. A3.2.1 ductility test evidence: full Fy, purlins and girts only.
3. Mill certificates do not raise design Fy above the specified minimum (A3.3.1).

Decided by the project's engineer (2026-12-29): the user chooses path 1 or path 2 for each project. Path 1 is preselected, and the choice is saved with the project and stated in the report. For G350, 420/350 = 1.20 passes the ratio if 420 is confirmed.

### A3.3.2 Cold work of forming

| Item | Content | Source | Status |
| --- | --- | --- | --- |
| Eligibility (with S1) | Chapters D, E, F (not inelastic reserve), H1, I4, I6.2; only sections **not reduced by local buckling**. S1 removed the no-distortional-buckling condition that [S100] p. 72-73 still prints | [S3] p. 8, 80 | CONFIRMED |
| A3.3.2-1 | Fya = C Fyc + (1 - C) Fyf <= Fuv. Flexure: C = corner area / full area of the controlling flange | [S100] p. 73 | CONFIRMED |
| A3.3.2-2 | Fyc = Bc Fyv / (R/t)^m; only if Fuv/Fyv >= 1.2, R/t <= 7, included angle <= 120 deg | [S100] p. 73 | CONFIRMED |
| A3.3.2-3, -4 | Bc = 3.69(Fuv/Fyv) - 0.819(Fuv/Fyv)^2 - 1.79; m = 0.192(Fuv/Fyv) - 0.068 | [S100] p. 73 | CONFIRMED |

G450 (ratio 1.067) is **not eligible** for Eq. A3.3.2-2. G350 at 420/350 is exactly at the 1.2 limit: use a tolerance-safe comparison.

## 3. Effective width, Appendix 1

| Clause | Content | Source | Status |
| --- | --- | --- | --- |
| 1.1-1, -2 | b = rho w; rho = 1 for lambda <= 0.673, else (1 - 0.22/lambda)/lambda | [S100] p. 194 | CONFIRMED |
| 1.1-3, -4 | lambda = sqrt(f/Fcr); Fcr = k pi^2 E /(12(1 - mu^2)) (t/w)^2; k = 4 when supported by a web on each edge. f = Fn for strength | [S100] p. 194 | CONFIRMED |
| 1.1.2 (f1 compression, f2 tension) | psi = abs(f2/f1); k = 4 + 2(1+psi)^3 + 2(1+psi); be from 1.1 with f1 | [S100] p. 197 | CONFIRMED |
| ...ho/bo <= 4 | b1 = be/(3+psi); b2 = be/2 if psi > 0.236, else be - b1; b1 + b2 <= compression depth on the effective section | [S100] p. 197 | CONFIRMED |
| ...ho/bo > 4 | b1 = be/(3+psi); b2 = be/(1+psi) - b1 | [S100] p. 197 | CONFIRMED |
| 1.1.2 (both compression) | k = 4 + 2(1-psi)^3 + 2(1-psi); b1 = be/(3-psi); b2 = be - b1 | [S100] p. 197 | CONFIRMED |
| 1.2.1 | Uniformly compressed unstiffened: k = 0.43 | [S100] p. 202 | CONFIRMED |
| 1.2.2-2 | Both edges compression, stress decreasing toward the free edge: k = 0.578/(psi + 0.34) | [S100] p. 203 | CONFIRMED |
| 1.2.2-3 | Both compression, increasing toward the free edge: k = 0.57 - 0.21 psi + 0.07 psi^2 | [S100] p. 203 | CONFIRMED |
| 1.2.2-4, -5 | Free edge compression, supported edge tension: rho = 1 for lambda <= 0.673(1+psi), else (1+psi)[1 - 0.22(1+psi)/lambda]/lambda; k = 0.57 + 0.21 psi + 0.07 psi^2 | [S100] p. 203 | CONFIRMED |
| 1.2.2-6, -7 | Supported edge compression, free edge tension: psi < 1: rho = 1 for lambda <= 0.673, else (1-psi)(1 - 0.22/lambda)/lambda + psi; k = 1.70 + 5 psi + 17.1 psi^2. psi >= 1: rho = 1 | [S100] p. 204 | CONFIRMED |
| 1.2.2 limit | w/t <= 60 | [S100] p. 202 | CONFIRMED |

### 1.3 Flange with simple lip ([S100] p. 205-206, CONFIRMED)

- S = 1.28 sqrt(E/f) (1.3-7).
- w/t <= 0.328 S: Ia = 0, b = w, b1 = b2 = w/2, ds = ds'.
- w/t > 0.328 S: b1 = (b/2) RI, b2 = b - b1, ds = ds' RI. **b1 is on the lip side, b2 on the web side** (Fig. 1.3-1).
- Ia = 399 t^4 [(w/t)/S - 0.328]^3 <= t^4 [115 (w/t)/S + 5] (1.3-8).
- RI = Is/Ia <= 1 (1.3-9); Is = d^3 t sin^2(theta)/12, d = flat lip width, corner excluded (1.3-10).
- n = 0.582 - (w/t)/(4S) >= 1/3 (1.3-11).
- k, for 40 deg <= theta <= 140 deg: D/w <= 0.25: 3.57 RI^n + 0.43 <= 4. 0.25 < D/w <= 0.8: (4.82 - 5D/w) RI^n + 0.43 <= 4. D = overall lip dimension. D/w > 0.8 or theta out of range: `NOT_APPLICABLE`.
- ds' from 1.2.1 or 1.2.2 with the lip stress gradient.

Applied from Table B4.1-1: with w/t > 60 the flange needs Is >= Ia at the stress being checked; otherwise the strength is `NOT_APPLICABLE`.

## 4. Yielding and global buckling, F2

phi_b = 0.90, Omega_b = 1.67 ([S100] p. 100, CONFIRMED). F2.3 round tubes use 0.95; that does not apply to BOX.

| Eq. | Content | Source | Status |
| --- | --- | --- | --- |
| F2.1-1, -2 | Mne = Sf Fn <= My; My = Sfy Fy | [S100] p. 100-101 | CONFIRMED |
| F2.1-3 | Fcre >= 2.78 Fy: Fn = Fy | [S100] p. 101 | CONFIRMED |
| F2.1-4 | 0.56 Fy < Fcre < 2.78 Fy: Fn = (10/9) Fy [1 - 10 Fy/(36 Fcre)] | [S100] p. 101 | CONFIRMED |
| F2.1-5 | Fcre <= 0.56 Fy: Fn = Fcre | [S100] p. 101 | CONFIRMED |
| F2.1.1-1 | C about the symmetry axis: Fcre = Cb ro A sqrt(sigma_ey sigma_t)/Sf | [S100] p. 101 | CONFIRMED |
| F2.1.1-2 | Cb = 12.5 Mmax/(2.5 Mmax + 3 MA + 4 MB + 3 MC), absolute values; 1.0 always allowed; 1.0 required for a cantilever/overhang with unbraced free end | [S100] p. 101 | CONFIRMED |
| F2.1 (overhang) | As applied: the segment next to a free overhang end has K = 2 for L_b, L_x and L_t, and Cb = 1; a brace given at the end makes K = 1, Cb stays 1. CFS 11 also uses K = 2 there but computes Cb (1.667 under uniform load), so its overhang moment strength is a few percent higher | [S100] p. 101; comparison with CFS 11, 2026-12-31 | OUR CHOICE for K |
| F2.1.1-3 | ro = sqrt(rx^2 + ry^2 + xo^2) | [S100] p. 101 | CONFIRMED |
| F2.1.1-4, -5 | sigma_ey = pi^2 E/(Ky Ly/ry)^2; sigma_t = [G J + pi^2 E Cw/(Kt Lt)^2]/(A ro^2) | [S100] p. 102 | CONFIRMED |
| F2.1.1-6 | Cb pi^2 E d Iyc/(Sf (Ky Ly)^2): **doubly-symmetric I only** in S100-16; no longer allowed for C | [S100] p. 7, 102 | CONFIRMED |
| F2.1.2-1 | C about the axis perpendicular to symmetry: Fcre = Cs A sigma_ex [j + Cs sqrt(j^2 + ro^2 sigma_t/sigma_ex)]/(CTF Sf); CTF = 0.6 - 0.4(M1/M2) | [S100] p. 102-103 | CONFIRMED |
| F2.1.3-1 | Z: Fcre = Cb ro A sqrt(sigma_ey sigma_t)/(2 Sf) | [S100] p. 103 | CONFIRMED |
| F2.1.3-2 | Z alternative: Cb pi^2 E d Iyc/(2 Sf (Ky Ly)^2). Iyc = compression portion of Iy about the full-section centroidal axis parallel to the web | [S100] p. 102-103 | CONFIRMED |
| F2.1.4-1 | BOX: Fn = Fy if L <= Lu = 0.36 Cb pi sqrt(E G J Iy)/(Fy Sf) | [S100] p. 103 | CONFIRMED |
| F2.1.4-2 | BOX, L > Lu: Fcre = Cb pi sqrt(E G J Iy)/(Ky Ly Sf) | [S100] p. 104 | CONFIRMED |

Unequal-flange C and Z are neither singly- nor point-symmetric about the usual axes: F2.1.5 sends them to Appendix 2 (numerical). The closed forms above must not be applied silently.

**Elastic solution used for Z (default) and for unequal-flange C and Z.** F2.1 takes Fcre from F2.1.1 to F2.1.5 "as applicable, or Appendix 2" ([S100] F2.1, CONFIRMED). `elasticLateralTorsionalMoment` solves the simply supported member under uniform moment about x with free biaxial bending:

    T - k beta M - M^2/Pe = 0;  Pe = pi^2 E (Ix Iy - Ixy^2)/(Ix Ly^2);  T = G J + pi^2 E Cw/Lt^2
    k = +1 (top flange compressed) or -1;  Fcre = Cb Mcr/Sf

beta is the monosymmetry term, zero for an equal-flange Z. It is thin-walled beam theory, not an equation printed in S100. Check: at a 9 to 10 m half-wavelength it agrees with the finite strip module within 0.4 %, and for an equal-flange C it equals F2.1.1-1. At shorter lengths finite strips also contain cross-section distortion and are lower (about 3 % at 3.1 m for a 300 mm Z); F4 covers distortional buckling separately. The S100 Cb of F2.1.1-2 is stated for symmetric sections. For unequal flanges `Cb: 'AUTO'` takes the lower of it and 1/CTF (F2.1.2-3), which is an engineering choice for a case S100 does not state. F2.1.3-1 and F2.1.3-2 (`zEquation`) are lower and remain available for an equal-flange Z.

### Inelastic reserve

| Clause | Content | Source | Status |
| --- | --- | --- | --- |
| F2.4.1 conditions | No twisting/LTB; no cold-work increase; compressed web depth/t <= lambda1; shear <= 0.35 Fy (ASD) or 0.6 Fy (LRFD) times web area; web within 30 deg of vertical | [S100] p. 105 | CONFIRMED |
| F2.4.1 limits | Mne <= 1.25 Se Fy; max compression strain Cy Fy/E | [S100] p. 105 | CONFIRMED |
| F2.4.1-2..-4 | Stiffened element: Cy = 3 for w/t <= lambda1; 3 - 2(w/t - lambda1)/(lambda2 - lambda1) between; 1 above. lambda1 = 1.11/sqrt(Fy/E), lambda2 = 1.28/sqrt(Fy/E) | [S100] p. 105-106 | CONFIRMED |
| F2.4.1(b)(4) | **Edge-stiffened compression flange (lipped C/Z): Cy = 1** | [S100] p. 106 | CONFIRMED |
| F2.4.2-1 | DSM, Mcre > 2.78 My: Mne = Mp - (Mp - My)(sqrt(My/Mcre) - 0.23)/0.37 <= Mp; Mp = Zf Fy | [S100] p. 106-107 | CONFIRMED |

## 5. Local buckling, F3

phi_b = 0.90, Omega_b = 1.67 ([S100] p. 107, CONFIRMED).

| Eq. | Content | Source | Status |
| --- | --- | --- | --- |
| F3.1-1 | EWM: Mnl = Se Fn <= Set Fy; Se at compression stress Fn, Set at extreme tension stress Fy | [S100] p. 107 | CONFIRMED |
| F3.1, unequal flanges | Fn is also kept at or below My/Sf, so that Sf Fn never exceeds My. Where the larger flange is compressed this can lower Mnl; in 400 random sections Mn changed in 4, by at most 4.7 %, always to the safe side | engineering choice | conservative |
| F3.2.1-1..-3 | DSM: lambda_l = sqrt(Mne/Mcrl). <= 0.776: Mnl = Mne. Otherwise [1 - 0.15 (Mcrl/Mne)^0.4](Mcrl/Mne)^0.4 Mne | [S100] p. 108 | CONFIRMED |
| F3.2.3-1 | Reserve, lambda_l <= 0.776 and Mne >= My: Mnl = My + (1 - 1/Cyl^2)(Mp - My); Cyl = sqrt(0.776/lambda_l) <= 3; here lambda_l = sqrt(My/Mcrl) | [S100] p. 109 | CONFIRMED |
| F3.2.3-2, -5 | First yield in tension: Mnl = Myc + (1 - 1/Cyl^2)(Mp - My) <= Myt3; Myt3 = My + (1 - 1/9)(Mp - My). As printed; F4.3-2 has (Mp - Myc) in the same place | [S100] p. 109, 111 | CONFIRMED |

## 6. Distortional buckling, F4

Open sections with edge-stiffened compression flanges. phi_b = 0.90, Omega_b = 1.67 ([S100] p. 109, CONFIRMED). Not applicable to BOX or unlipped C/Z.

| Eq. | Content | Source | Status |
| --- | --- | --- | --- |
| F4.1-1..-3 | lambda_d = sqrt(My/Mcrd). <= 0.673: Mnd = My. Otherwise [1 - 0.22 (Mcrd/My)^0.5](Mcrd/My)^0.5 My | [S100] p. 110 | CONFIRMED |
| F4.1-4, -5 | My = Sfy Fy; Mcrd = Sf Fcrd | [S100] p. 110 | CONFIRMED |
| F4.3-1..-4 | Reserve, lambda_d <= 0.673: Mnd = My + (1 - 1/Cyd^2)(Mp - My); Cyd = sqrt(0.673/lambda_d) <= 3. First yield in tension: Myc + (1 - 1/Cyd^2)(Mp - Myc) <= Myt3 | [S100] p. 111 | CONFIRMED |

## 7. Elastic buckling, Appendix 2

| Eq. | Content | Source | Status |
| --- | --- | --- | --- |
| 2.3.3.1 | Mcre from F2.1.1 to F2.1.5 | [S100] p. 221 | CONFIRMED |
| 2.3.3.2-1, -2 | Mcrl = Sf Fcrl; Fcrl = smallest element plate buckling stress (k from Appendix 1), extrapolated linearly to the extreme compression fibre. Can be very conservative against a finite strip result | [S100] p. 215, 221-222 | CONFIRMED |
| 2.3.3.3-2 | Fcrd = beta (kfe + kwe + k_phi)/(kfg + kwg). One web, one edge-stiffened compression flange to one side | [S100] p. 222 | CONFIRMED |
| 2.3.3.3-3 | beta = 1 + 0.4 (L/Lm)^0.7 (1 + M1/M2)^0.7, limited to 1.0 to 1.3; 1.0 always allowed. M1/M2 positive in reverse curvature | [S100] p. 222 | CONFIRMED |
| 2.3.3.3-4 | Lcrd = { (4 pi^4 ho (1-mu^2)/t^3) [Ixf (xof-hxf)^2 + Cwf - (Ixyf^2/Iyf)(xof-hxf)^2] + pi^4 ho^4/720 }^(1/4). L = min(Lcrd, Lm). (The compression form 2.3.1.3-7 has 6 and no last term) | [S100] p. 222 | CONFIRMED |
| 2.3.1.3-3 | kfe = (pi/L)^4 [E Ixf (xof-hxf)^2 + E Cwf - E (Ixyf^2/Iyf)(xof-hxf)^2] + (pi/L)^2 G Jf | [S100] p. 216 | CONFIRMED |
| 2.3.3.3-5 | kwe = E t^3/(12(1-mu^2)) [3/ho + (pi/L)^2 19 ho/60 + (pi/L)^4 ho^3/240] | [S100] p. 223 | CONFIRMED |
| 2.3.1.3-5 | kfg = (pi/L)^2 { Af [ (xof-hxf)^2 (Ixyf/Iyf)^2 - 2 yof (xof-hxf)(Ixyf/Iyf) + hxf^2 + yof^2 ] + Ixf + Iyf } | [S100] p. 216 | CONFIRMED |
| 2.3.3.3-6 | kwg = (ho t pi^2/13440) { [45360(1-xi) + 62160](L/ho)^2 + 448 pi^2 + (ho/L)^2 [53 + 3(1-xi)] pi^4 } / { pi^4 + 28 pi^2 (L/ho)^2 + 420 (L/ho)^4 }; xi = (f1-f2)/f1, equal to 2 in symmetric bending | [S100] p. 223 | CONFIRMED |
| k_phi | Sheathing rotational stiffness; 0 if unrestrained or not supplied | [S100] p. 223 | CONFIRMED |

Table 2.3.1.3-1 flange properties ([S100] p. 217, CONFIRMED). b, d = **mid-line** flange and lip; c = cos(theta), s = sin(theta); ho is out-to-out. For a 90 deg lip set c = 0, s = 1.

- Af = (b+d)t; Jf = b t^3/3 + d t^3/3; Cwf = 0
- Ixf = t[t^2 b^2 + 4b d^3 - 4b d^3 c^2 + t^2 b d + d^4 - d^4 c^2]/[12(b+d)]
- Iyf = t[b^4 + 4d b^3 + 6d^2 b^2 c + 4d^3 b c^2 + d^4 c^2]/[12(b+d)]
- Ixyf = t b d^2 s (b + d c)/[4(b+d)]
- xof = (b^2 - d^2 c)/[2(b+d)]; hxf = -(b^2 + 2db + d^2 c)/[2(b+d)]; yof = hyf = -d^2 s/[2(b+d)]

Transcription checked against the rendered page. x is positive away from the web and y positive down, from the flange centroid.

Checked against direct line integration for b = 60, d = 20, t = 2 mm: at theta = 90 deg all terms agree (Ixf differs only by the plate's own thickness term). **At theta = 50 deg the printed Ixyf is 8372 mm4 against 9028 mm4 integrated.** The difference equals the lip's own product of inertia, t d^3 s c/12, which the printed formula omits. The other terms agree. The table permits more refined values, so the code uses the integrated value, Ixyf = t d^2 s (3b^2 + 4bdc + d^2 c)/[12(b+d)], equal to the printed one at 90 deg. It lowers Mnd by 0.9 to 1.6 % for the 45-degree-lip Z sections compared and brings them within 0.2 % of CFS 11; with the printed value they were 0.8 to 1.6 % above.

## 8. Shear, G2 (S100-16 w/S1-18)

phi_v = 0.95, Omega_v = 1.60 ([S100] p. 114, CONFIRMED).

| Eq. | Content | Source | Status |
| --- | --- | --- | --- |
| G2.1-4..-6 | lambda_v = sqrt(Vy/Vcr); Vy = 0.6 Aw Fy; Aw = h t, h = **flat** web depth | [S100] p. 115 | CONFIRMED |
| G2.1-1 | lambda_v <= 0.815: Vn = Vy | [S100] p. 114 | CONFIRMED |
| G2.1-2 | 0.815 < lambda_v <= 1.227: Vn = 0.815 sqrt(Vcr Vy) | [S100] p. 114-115 | CONFIRMED |
| G2.1-3 | lambda_v > 1.227: Vn = Vcr | [S100] p. 115 | CONFIRMED |
| G2.2-1, -2 | Stiffened web (G4 met, spacing <= 2 x web depth): lambda_v <= 0.776: Vy; else [1 - 0.15 (Vcr/Vy)^0.4](Vcr/Vy)^0.4 Vy | [S100] p. 115 | CONFIRMED |
| G2.3-1, -2 | Vcr = Aw pi^2 E kv/(12(1-mu^2)(h/t)^2) | [S100] p. 116 | CONFIRMED |
| kv | Unreinforced 5.34. Stiffened: a/h <= 1: 4.00 + 5.34/(a/h)^2; a/h > 1: 5.34 + 4.00/(a/h)^2 | [S100] p. 116 | CONFIRMED |
| G4.1 | a/h <= min([260/(h/t)]^2, 3.0); Is,min = 5 h t^3 [h/a - 0.7(a/h)] >= (h/50)^4; area Ast by G4.1-2 | [S100] p. 117 | CONFIRMED |
| 2.3.5-2 | Alternative full-section kv; not transcribed | [S100] p. 225 | CONFIRMED (exists) |

BOX: two webs, sum of both.

## 9. Web crippling, G5

Pn = C t^2 Fy sin(theta) [1 - CR sqrt(R/t)] [1 + CN sqrt(N/t)] [1 - Ch sqrt(h/t)] (G5-1), **per web**; h = flat web, N >= 19 mm ([S100] p. 118, CONFIRMED).

- One-flange: clear distance between opposite bearing edges >= 1.5h; two-flange: < 1.5h. End: bearing edge to member end <= 1.5h; interior: > 1.5h ([S100] p. 119, CONFIRMED).
- EOF with overhang on C/Z (G5-2, -3): Pnc = alpha Pn, alpha = 1.34 (Lo/h)^0.26/[0.009(h/t) + 0.3] >= 1.0, not more than the IOF strength; only for 0.5 <= Lo/h <= 1.5 and h/t <= 154, else alpha = 1 (p. 118, CONFIRMED). Used for support reactions. Optional in the standard; CFS 11 does not apply it.
- Laps: G5 measures to the end of the member, so each lapped member is judged by its own lap past the support, not by the end of the beam line. A lap that ends within 1.5h of the bearing edge is EOF, with G5-2 for the overhang. Exception: two nested Z that meet every H3-3 condition (bolted webs, flanges bolted to the support, webs in contact, limits of H3-3) stay IOF; the Commentary to G5 assigns nested Z over a support to the fastened interior one-flange row.
- h/t > 200: loads must go directly into the web, for example through bearing stiffeners (p. 118, CONFIRMED).
- "Stiffened" flanges below include partially stiffened (lipped) flanges. Unlipped C/Z use the unstiffened rows, which exist for unfastened support only.

All rows below: [S100], checked against the rendered page image, **CONFIRMED**.

### Table G5-2, single-web C (p. 120). h/t <= 200, N/t <= 210, N/h <= 2.0, theta = 90 deg

| Support | Flange | Case | C | CR | CN | Ch | Omega_w | phi_w | Limit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fastened | Stiffened | EOF | 4 | 0.14 | 0.35 | 0.02 | 1.75 | 0.85 | R/t <= 9 |
| Fastened | Stiffened | IOF | 13 | 0.23 | 0.14 | 0.01 | 1.65 | 0.90 | R/t <= 5 |
| Fastened | Stiffened | ETF | 7.5 | 0.08 | 0.12 | 0.048 | 1.75 | 0.85 | R/t <= 12 |
| Fastened | Stiffened | ITF | 20 | 0.10 | 0.08 | 0.031 | 1.75 | 0.85 | R/t <= 12, d >= 110 mm |
| Unfastened | Stiffened | EOF | 4 | 0.14 | 0.35 | 0.02 | 1.85 | 0.80 | R/t <= 5 |
| Unfastened | Stiffened | IOF | 13 | 0.23 | 0.14 | 0.01 | 1.65 | 0.90 | R/t <= 5 |
| Unfastened | Stiffened | ETF | 13 | 0.32 | 0.05 | 0.04 | 1.65 | 0.90 | R/t <= 3 |
| Unfastened | Stiffened | ITF | 24 | 0.52 | 0.15 | 0.001 | 1.90 | 0.80 | R/t <= 3 |
| Unfastened | Unstiffened | EOF | 4 | 0.40 | 0.60 | 0.03 | 1.80 | 0.85 | R/t <= 2 |
| Unfastened | Unstiffened | IOF | 13 | 0.32 | 0.10 | 0.01 | 1.80 | 0.85 | R/t <= 1 |
| Unfastened | Unstiffened | ETF | 2 | 0.11 | 0.37 | 0.01 | 2.00 | 0.75 | R/t <= 1 |
| Unfastened | Unstiffened | ITF | 13 | 0.47 | 0.25 | 0.04 | 1.90 | 0.80 | R/t <= 1 |

### Table G5-3, single-web Z (p. 121). h/t <= 200, N/t <= 210, N/h <= 2.0, theta = 90 deg

| Support | Flange | Case | C | CR | CN | Ch | Omega_w | phi_w | Limit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fastened | Stiffened | EOF | 4 | 0.14 | 0.35 | 0.02 | 1.75 | 0.85 | R/t <= 9 |
| Fastened | Stiffened | IOF | 13 | 0.23 | 0.14 | 0.01 | 1.65 | 0.90 | R/t <= 5.5 |
| Fastened | Stiffened | ETF | 9 | 0.05 | 0.16 | 0.052 | 1.75 | 0.85 | R/t <= 12 |
| Fastened | Stiffened | ITF | 24 | 0.07 | 0.07 | 0.04 | 1.85 | 0.80 | R/t <= 12 |
| Unfastened | Stiffened | EOF | 5 | 0.09 | 0.02 | 0.001 | 1.80 | 0.85 | R/t <= 5 |
| Unfastened | Stiffened | IOF | 13 | 0.23 | 0.14 | 0.01 | 1.65 | 0.90 | R/t <= 5 |
| Unfastened | Stiffened | ETF | 13 | 0.32 | 0.05 | 0.04 | 1.65 | 0.90 | R/t <= 3 |
| Unfastened | Stiffened | ITF | 24 | 0.52 | 0.15 | 0.001 | 1.90 | 0.80 | R/t <= 3 |
| Unfastened | Unstiffened | EOF | 4 | 0.40 | 0.60 | 0.03 | 1.80 | 0.85 | R/t <= 2 |
| Unfastened | Unstiffened | IOF | 13 | 0.32 | 0.10 | 0.01 | 1.80 | 0.85 | R/t <= 1 |
| Unfastened | Unstiffened | ETF | 2 | 0.11 | 0.37 | 0.01 | 2.00 | 0.75 | R/t <= 1 |
| Unfastened | Unstiffened | ITF | 13 | 0.47 | 0.25 | 0.04 | 1.90 | 0.80 | R/t <= 1 |

Both tables, ITF: bearing edge to member end at least 2.5h (fastened) or 1.5h (unfastened). A fastened bearing between 1.5h and 2.5h from the end therefore uses the lower ETF row. The two-flange rows apply when opposite bearings, reactions or point loads with a bearing length, are less than 1.5h apart, clear distance; exactly 1.5h is one-flange.

### Table G5-1, built-up I from back-to-back C, per web (p. 119). h/t <= 200, N/t <= 210, N/h <= 1.0, theta = 90 deg

| Support | Flange | Case | C | CR | CN | Ch | Omega_w | phi_w | Limit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fastened | Stiffened | EOF | 10 | 0.14 | 0.28 | 0.001 | 2.00 | 0.75 | R/t <= 5 |
| Fastened | Stiffened | IOF | 20.5 | 0.17 | 0.11 | 0.001 | 1.75 | 0.85 | R/t <= 5 |
| Unfastened | Stiffened | EOF | 10 | 0.14 | 0.28 | 0.001 | 2.00 | 0.75 | R/t <= 5 |
| Unfastened | Stiffened | IOF | 20.5 | 0.17 | 0.11 | 0.001 | 1.75 | 0.85 | R/t <= 3 |
| Unfastened | Stiffened | ETF | 15.5 | 0.09 | 0.08 | 0.04 | 2.00 | 0.75 | R/t <= 3 |
| Unfastened | Stiffened | ITF | 36 | 0.14 | 0.08 | 0.04 | 2.00 | 0.75 | R/t <= 3 |
| Unfastened | Unstiffened | EOF | 10 | 0.14 | 0.28 | 0.001 | 2.00 | 0.75 | R/t <= 5 |
| Unfastened | Unstiffened | IOF | 20.5 | 0.17 | 0.11 | 0.001 | 1.75 | 0.85 | R/t <= 3 |

### Table G5-4, single hat, per web (p. 122). h/t <= 200, N/t <= 200, N/h <= 2, theta = 90 deg

| Support | Case | C | CR | CN | Ch | Omega_w | phi_w | Limit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fastened | EOF | 4 | 0.25 | 0.68 | 0.04 | 2.00 | 0.75 | R/t <= 5 |
| Fastened | IOF | 17 | 0.13 | 0.13 | 0.04 | 1.80 | 0.85 | R/t <= 10 |
| Fastened | ETF | 9 | 0.10 | 0.07 | 0.03 | 1.75 | 0.85 | R/t <= 10 |
| Fastened | ITF | 10 | 0.14 | 0.22 | 0.02 | 1.80 | 0.85 | R/t <= 10 |
| Unfastened | EOF | 4 | 0.25 | 0.68 | 0.04 | 2.00 | 0.75 | R/t <= 5 |
| Unfastened | IOF | 17 | 0.13 | 0.13 | 0.04 | 1.80 | 0.85 | R/t <= 10 |

### Table G5-5, multi-web deck, per web (p. 122). h/t <= 200, N/t <= 210, N/h <= 3, 45 to 90 deg

| Support | Case | C | CR | CN | Ch | Omega_w | phi_w | Limit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fastened | EOF | 4 | 0.04 | 0.25 | 0.025 | 1.70 | 0.90 | R/t <= 20 |
| Fastened | IOF | 8 | 0.10 | 0.17 | 0.004 | 1.75 | 0.85 | R/t <= 20 |
| Fastened | ETF | 9 | 0.12 | 0.14 | 0.040 | 1.80 | 0.85 | R/t <= 10 |
| Fastened | ITF | 10 | 0.11 | 0.21 | 0.020 | 1.75 | 0.85 | R/t <= 10 |
| Unfastened | EOF | 3 | 0.04 | 0.29 | 0.028 | 2.45 | 0.60 | R/t <= 20 |
| Unfastened | IOF | 8 | 0.10 | 0.17 | 0.004 | 1.75 | 0.85 | R/t <= 20 |
| Unfastened | ETF | 6 | 0.16 | 0.15 | 0.050 | 1.65 | 0.90 | R/t <= 5 |
| Unfastened | ITF | 17 | 0.10 | 0.10 | 0.046 | 1.65 | 0.90 | R/t <= 5 |

Deck supports with fastener spacing > 460 mm count as unfastened.

**BOX has no table of its own.** No G5 table names a closed box. Using G5-4 or G5-5 for it is an engineering assumption, so return `NOT_APPLICABLE` unless the user selects A1.2(c) rational analysis (Omega = 2.00, phi = 0.80, or the table factor if more conservative).

## 10. Interaction, Chapter H

Mno, Mao: from F3 with Fn = Fy (or Mne = My), local buckling only.

| Eq. | Content | Source | Status |
| --- | --- | --- | --- |
| H1.1-1, -2 | Tension: Mx/Maxt + My/Mayt + T/Ta <= 1; Mx/Max + My/May - T/Ta <= 1 | [S100] p. 124 | CONFIRMED |
| H1.2-1 | Compression: P/Pa + Mx/Max + My/May <= 1 (P = 0 gives biaxial bending) | [S100] p. 125 | CONFIRMED |
| H2-1 | No shear stiffeners: sqrt((M/Mao)^2 + (V/Va)^2) <= 1, with M <= Ma and V <= Va separately | [S100] p. 125 | CONFIRMED |
| H2-2 | Shear stiffeners, when M/Mao > 0.5 and V/Va > 0.7: 0.6 M/Mao + V/Va <= 1.3; Mao also limited by F4 | [S100] p. 126 | CONFIRMED |
| H3-1 | Single web: 0.91 P/Pn + M/Mno <= 1.33/Omega (ASD) or 1.33 phi (LRFD) | [S100] p. 126 | CONFIRMED |
| H3-2 | Back-to-back I or similar: 0.88 P/Pn + M/Mno <= 1.46/Omega or 1.46 phi | [S100] p. 127 | CONFIRMED |
| H3-3 | Two nested Z: 0.86 P/Pn + M/Mno <= 1.65/Omega or 1.65 phi | [S100] p. 127 | CONFIRMED |
| H3 factors | Omega = 1.70, phi = 0.90 for all three. **Nominal** Pn and Mno in the ratios. Also M <= Mao and P <= Pa | [S100] p. 126-128 | CONFIRMED |
| H3-3 limits | h/t <= 150; N/t <= 140; Fy <= 483 MPa; R/t <= 5.5; ends joined by >= two 12.7 mm A307 bolts through the web; >= two such bolts through the flanges to the support; webs in contact; thicker/thinner <= 1.3 | [S100] p. 127-128 | CONFIRMED |
| H3 exception | H3-1 not required at interior supports for decks, or beams with two or more single webs at <= 254 mm with compression edges laterally supported | [S100] p. 126-127 | CONFIRMED |
| H4-1 | Torsion: R = fb,max/(fb + ft) <= 1, singly/doubly symmetric only. Not combined with I6.2.1 | [S100] p. 128, 374 | CONFIRMED |

## 10a. Bending about the y axis and biaxial bending (`weak-axis.mjs`)

Loads across the web bend the section about y between the lateral supports: main supports, and brace points when the bracing carries the load to the structure. The combined check is H1.2-1 without axial force, Mx/Max + My/May <= 1, at one place and in one combination, with Max from the unbraced length of the compressed flange.

S100 has no separate procedure for some elements in this direction. The choices made here:

| Item | Choice | Basis |
| --- | --- | --- |
| Web in compression | uniformly compressed stiffened element, k = 4, at the stress of its centre line | 1.1 |
| Flange with the web edge in tension | stiffened element under stress gradient | 1.1.2 |
| Flange compressed over its full width | edge-stiffened element at its largest stress; b1 at the lip, b2 at the web | 1.3 |
| Lip | unstiffened element, k = 0.43, times R_I in the case above | 1.2.1, 1.3 |
| First yield | on either face; the compression stress falls below Fn when the tension face yields first | F3.1 |
| Global buckling | F2.1.2 form for a C and its general form for a Z; Lx = main span along the web, Lt = brace spacing for twist, CTF = 1 | F2.1.2, Appendix 2 |
| Closed box | no lateral-torsional buckling because Iy < Ix | F2.1.4 |
| Distortional buckling | only with a lip on the compressed face, Mcrd by finite strip over 2 to 24 flange widths, lowest point if there is no clear minimum | F4.1, Appendix 2 |
| Z with unequal flanges | lower strength of both directions, for either sign | conservative assumption |
| Shear along the flanges | both flange flats, kv = 5.34 | G2.1 |

Compared with CFS 11: equal-flange C, Z and box within 0.7 % in most cases, C200 down to -1.9 %; flange shear identical. Unequal-flange Z with 45-degree lips: 4 to 9.5 % below CFS, partly because the lower of both directions is used. In a lapped wall girt line (about 66 places, 0.9D + W) both moments agree within rounding and the largest interaction is 1.040 against 1.039. Deflection across the web and the torsion of loads off the shear centre are not checked.

## 11. Uplift with through-fastened panel, I6.2.1

Mn = R Mno (I6.2.1-1); phi_b = 0.90, Omega_b = 1.67; distortional buckling excluded. Tension flange attached, compression flange unbraced. **Not for a cantilever, nor for a continuous beam between the inflection points adjacent to a support** ([S100] p. 134-135, CONFIRMED).

| Span | Depth (mm) | Profile | R |
| --- | --- | --- | --- |
| Simple | d <= 165 | C or Z | 0.70 |
| Simple | 165 < d <= 216 | C or Z | 0.65 |
| Simple | 216 < d <= 305 | Z | 0.50 |
| Simple | 216 < d <= 305 | C | 0.40 |
| Continuous | - | C | 0.60 |
| Continuous | - | Z | 0.70 |

Source [S100] p. 135, CONFIRMED. Conditions, all required (p. 135-136, CONFIRMED):

(a) d <= 305 mm; (b) lipped flanges; (c) 60 <= d/t <= 170; (d) 2.8 <= d/b <= 5.5; (e) b >= 54.0 mm; (f) 16 <= flange flat/t <= 43; (g) continuous: lap from support centre >= 1.5d **each direction**; (h) span <= 10 m; (i) both flanges held laterally at supports; (j) steel panel: Fy >= 340 MPa, base t >= 0.46 mm, rib depth >= 29 mm, rib spacing <= 305 mm, attached to prevent relative movement; (k) glass-fibre blanket 0 to 152 mm; (l) at least No. 12 screws or 4.76 mm rivets, 12.7 mm washers; (m) no standoff screws; (n) fasteners <= 305 mm, near flange centre, beside the high rib; (o) Fu / design Fy >= 1.08.

- Adjacent spans differing by > 20 %: use simple-span R for those bays.
- Simple span with compressed insulation: multiply R by r = 1.00 - 0.0004 ti (ti in mm).
- Condition (o) with G450: 480/450 = 1.067 fails. If A3.1.2 values are used, 432/405 is also 1.067; reading it as 480/405 is an interpretation that needs an engineer's decision.
- Outside the limits: K2.1 tests or rational analysis.
- I6.2.2 standing seam: Mn = R Mno, R from AISI S908 tests only; user input ([S100] p. 230, CONFIRMED).

## 12. Laps in continuous Z/C lines

S100-16 has **no clause giving lap stiffness, a general minimum lap length, or lap moment strength**. What exists:

| Topic | Content | Source | Status |
| --- | --- | --- | --- |
| Lap length in the Specification | Only I6.2.1(g): >= 1.5d each side, as a condition for the continuous R values | [S100] p. 135 | CONFIRMED |
| Nested Z over a support | H3-3 with its bolting, contact and 1.3 thickness-ratio limits | [S100] p. 127-128 | CONFIRMED |
| Slotted holes in lapped/nested Z | Commentary: 12.7 mm bolts without washers in 15 x 23 mm slots can develop the full lap moment | [S100] p. 389 | CONFIRMED |
| Bending + shear at laps | Commentary: Mao uses local buckling only; tests of lapped purlins support this. Distortional buckling is still checked separately by F4 | [S100] p. 362-363 | CONFIRMED |
| Stiffness model | Prismatic or non-prismatic. Non-prismatic sums gross Ix of both members in the lap. Prismatic is conservative at midspan, non-prismatic at supports | [D111] Ch. 3 | CONFIRMED (extract) |
| Strength in the lap | Sum of the individual member strengths | [D111] Ch. 3 | CONFIRMED (extract) |
| Bending + shear location | Z: single member just outside the lap. C: at the web-to-web bolt line | [D111] Ch. 3 | CONFIRMED (extract) |
| Negative moment region | Lap treated as braced; unbraced length from lap end to inflection point, Cb = 1.67 in the examples | [D111] Ch. 3 | CONFIRMED (extract) |
| Inflection point as a brace | Specification is silent; practice differs. Make it an explicit user option | [D111] Ch. 3 | CONFIRMED (extract) |
| Thickness ratio > 1.3 | D111 Ex. 3.2 (ratio 1.44) uses twice the thinner member. That is the example's judgement, not an S100 rule | [D111] Ex. 3.2 | CONFIRMED (extract) |

Non-prismatic lap stiffness assumes full composite rotation at the lap. Lap slip and flexibility are not covered above.

## 13. Serviceability, Chapter L

| Clause | Content | Source | Status |
| --- | --- | --- | --- |
| L1 | EWM: Ieff from Appendix 1 at the service moment | [S100] p. 187 | CONFIRMED |
| 1.1(b) Procedure I | Strength rho with fd (service stress on the effective section) for f; also used for 1.1.2, 1.2 and 1.3 | [S100] p. 195 | CONFIRMED |
| 1.1(b) Procedure II | Elements supported by a web on each edge: rho = 1 for lambda <= 0.673; (1.358 - 0.461/lambda)/lambda for 0.673 < lambda < lambda_c; (0.41 + 0.59 sqrt(Fy/fd) - 0.22/lambda)/lambda above; lambda_c = 0.256 + 0.328 (w/t) sqrt(Fy/E); rho <= 1 | [S100] p. 195 | CONFIRMED |
| L2-1 | DSM: Ieff = Ig (Md/M) <= Ig; Md = Chapter F DSM strength with My replaced by M | [S100] p. 187 | CONFIRMED |
| Deflection limits | None in Chapter L; user or project input | [S100] p. 187 | CONFIRMED |

## 14. Factor summary

| Limit state | phi (LRFD) | Omega (ASD) | Clause |
| --- | --- | --- | --- |
| Yielding/global, local, distortional | 0.90 | 1.67 | F2, F3, F4 |
| Shear | 0.95 | 1.60 | G2 |
| Web crippling | row value | row value | Tables G5-1 to G5-5 |
| Bending + web crippling | 0.90 | 1.70 | H3 |
| Uplift R-factor | 0.90 | 1.67 | I6.2.1 |
| Bearing stiffener | 0.85 | 2.00 | F5.1 |
| Rational analysis, members | 0.80 | 2.00 | A1.2(c) |

All CONFIRMED in [S100] at the pages cited in each section (F5.1: p. 111).

## 15. Published worked examples

Published values were read by automated extraction of the cited pages. "Reproduced" = recomputed separately from the formulas above, outside the module code.

### Ex. A. Lipped C, DSM, fully braced: 9CS2.5x059 ([G102] p. 5; same example in [CF06] 8.1.1)

Inputs: depth 9.0 in, flange 2.5 in, lip 0.773 in, t = 0.059 in, R = 0.1875 in, Fy = 55 ksi. Finite strip: Mcrl = 0.67 My, Mcrd = 0.85 My.

| Quantity | Published | Reproduced |
| --- | --- | --- |
| A; Ix; Iy | 0.881 in2; 10.3 in4; 0.698 in4 | not run (geometry fixture) |
| xc; xo; J; Cw | 0.612 in; -1.660 in; 0.00102 in4; 11.9 in6 | not run (geometry fixture) |
| My | 126.55 kip-in | input |
| lambda_l; Mnl | 1.22; 94 kip-in | 1.220; 94.1 |
| lambda_d; Mnd | 1.08; 93 kip-in | 1.082; 93.1 |
| Mn; phi Mn; Mn/Omega | 93; 84; 56 kip-in | 93.1; 83.8; 55.8 |

Mcrl and Mcrd come from finite strip analysis. The Appendix 2 closed forms will not match them exactly.

### Ex. B. Lapped Z line, 4 spans, ASD ([D111] Ex. 3.2, S100-2007)

Inputs: d = 8.0 in, b = 2.75 in, R = 0.1875 in, Fy = 55 ksi, N = 5 in, fastened. Exterior t = 0.085 in: Se = 2.84, Sf = 3.11 in3, Iyc = 1.255 in4, h = 7.455 in. Interior t = 0.059 in: Se = 1.81, Sf = 2.17 in3, Iyc = 0.86 in4, h = 7.507 in. Cb = 1.67; Ly = 47.5 and 47.2 in. Spans, loads and lap drawing are in figures that did not extract.

| Quantity | Published | Reproduced |
| --- | --- | --- |
| Fcre, F2.1.3-2 (ext; int) | 347.9; 346 ksi | 347.9; 346.0 |
| Vn (ext; int) | 11.73; 3.89 kip | 11.73; 3.90 |
| Pn EOF, ext | 3.77 kip | 3.77 |
| Pn IOF (ext; int) | 6.39; 2.98 kip | 6.39; 2.98 |
| M + V at lap end (ext; int) | 0.71; 0.90 | 0.71; 0.90 |
| H3-3 at first interior support | 1.00 against 0.97, marked OK | 1.002: **does not satisfy the limit** |
| H3-3 at second interior support | 0.68 against 0.97 | 0.677 |

Do not use the first-interior-support "OK" as an expected pass.

### Ex. C. Lapped C line, 4 spans, LRFD ([D111] Ex. 3.3, S100-2007)

Inputs: d = 9.0 in, R = 0.1875 in, Fy = 55 ksi, N = 5 in, fastened. End t = 0.070 in: Se = 2.47, Sf = 2.71 in3, h = 8.485 in. Interior t = 0.059 in: Se = 1.89, Sf = 2.29 in3, h = 8.507 in.

| Quantity | Published | Reproduced |
| --- | --- | --- |
| Vn (end; int) | 5.76; 3.44 kip | 5.76; 3.44 |
| Pn EOF, end span | 2.57 kip | 2.56 |
| Pn IOF (end; int) | 4.25; 2.96 kip | 4.24; 2.96 |
| Mn midspan, R = 0.90 | 122.3 kip-in | 0.90 x 2.47 x 55 = 122.3 |
| M + V at start of lap | 0.79 | 0.80 with phi_b = 0.95; **0.83 with S100-16 phi_b = 0.90** |

Not valid as S100-16 fixtures: Fcre = 296 ksi (uses the I-section formula, no longer allowed for C), and every ratio that uses phi_b = 0.95. The published interior-span Fcre of 598 ksi also does not reproduce: the same formula gives 299 ksi.

### Ex. D. Unlipped C, S100-16 ([STC])

Inputs: d = 5.698, b = 1.25, t = 0.0566, R = 0.0849 in; Fy = 33 ksi; L = 72 in; Cb = 1.136; A = 0.452 in2, Sf = 0.667, Se = 0.665 in3, ro = 2.15 in.

| Quantity | Published | Reproduced |
| --- | --- | --- |
| Fcre | 14.15 ksi | 14.16 |
| Mne; Mnl | 9.43; 9.41 kip-in | 9.45; 9.42 |
| Vn | 4.38 kip | 4.38 |

The page has internal misprints (units, h, lambda_v). Use only the rows above.

### Ex. E. Unlipped Z, S100-16 LRFD ([STZ])

Inputs: d = 8, b = 1.25, t = 0.105, R = 0.188 in; Fy = 36 ksi; E = 29 000 ksi; L = 78.74 in; Sf = 1.97 in3. Published: Fcre = 7.283 ksi, Mne = 14.35 kip-in, phi Mne = 12.92 kip-in. Not reproduced here; the page mixes loads, G and ro values. Secondary check only.

### Partial: lipped Z 8ZS2.25x059 ([CF06] section 3.2.5)

t = 0.059 in, Fy = 55 ksi; A = 0.822 in2, Ix = 7.763, Iy = 1.076, Ixy = 2.082, I1 = 8.36, I2 = 0.481 in4, J = 0.000954 in4, Cw = 12.6 in6; restrained bending My = 107.53 kip-in, Mcrl/My = 0.85, Mcrd/My = 0.77. Section and elastic-buckling fixture; the published strengths in its section 8.5 were not readable.

## 16. Open items

1. G350 to AS 1397: Fu = 420 MPa is the project value, the standard's table and elongation were not read.
2. G450 route (A3.1.2 reduction or A3.2.1 evidence) and I6.2.1(o): engineer's decision.
3. BOX web crippling: no table in G5.
4. Standalone S1-18 text not found; scope taken from the S3-22 preface.
5. D111 and CF06 values were read by extraction. Check them on the original pages before promoting them to release-gating fixtures.
6. (closed) Ixyf of a sloping lip: the integrated value is used (section 7).
7. The lap rows from D111 rest on a design guide written for S100-2007, not on S100-16.

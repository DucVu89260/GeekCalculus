# Construction Stage: profile-owned inputs and distinction between force demand and resistance

> Superseded for status rules: the manual confirmations and `REVIEW_REQUIRED` gates described here were replaced by automatic checks. See `DeckSlab-Complete-DC-And-Report.md`.

## Input ownership

**Section 01 / Steel Deck profile** owns steel yield stress Fy, Poisson ratio ν, inside bend radius R, fastener spacing, whether deck is fastened to supports, and independent connection verification. Values are reactive and used by AISI Appendix 1, G2/G5 and H3 analyses. Both verification flags default to false; R and spacing are blank until specified.

**Section 01 / Shear Stud geometry** separately records diameter, height and spacing; fields default empty. No shear stud strength, bond resistance, construction self-weight or composite action is assumed from these inputs alone. Qualified stud mechanical/structural behavior remains for future work.

## H2: Demand is not available strength

- Section 05 returns *factored action demand* Mu (kN·m/m), Vu (kN/m), and the governing combination/pattern/station.
- Section 06 reports local-only AISI Appendix 1 candidates φMlocal+ = 0.9 Fy S_eff+ and φMlocal- = 0.9 Fy S_eff-. These are **NOT** qualified full-member available strengths until global/local/distortional capacity and applicable detailing are verified per AISI F2/F3/F4.
- G2 φVn is an automatic **qualified G2 screen** only if the steel web/shear scope is independently confirmed using its B4 applicability flag. No direct copying of Vmax from the force diagram.
- H2 retains its advanced qualified φMn+/φMn-/φVn input, now collapsed, because the full F2/F4 capacity algorithms are not yet implemented. It remains REVIEW_REQUIRED if the independent strengths or verification gates are absent. This is intentional, not an empty-load problem.

## H3: Section-local nominal bending and adjacent web spacing

- M_nlo,local (kN·m/m) is calculated automatically from negative-bending F3 effective modulus: `Fy * S_eff- / 10^6`. It is a local **nominal** candidate, not `M_u`, and not a complete F2/F4 nominal member strength.
- For an ideal trapezoidal deck with the lower flange in compression under negative moment, the centerline separation between the two web intersections at this flange is `bottomFlatMm`. Its candidate value is shown read-only and used in the AISI H3 interior support exemption test. The actual deck orientation and lateral compression-flange restraint must be confirmed; geometric spacing alone is insufficient.
- H3 still requires verification of the independent unreinforced-web model, F3 local strength and code-qualified G5 bearing/web crippling, plus interior compression-flange restraint for exemption. No automatic project-level PASS is produced.

## Regression tests

`constructionProfileOwnership.test.js` verifies all four profile-owned support fields plus steel and studs, calculated local nominal moments from Fy*S_eff, shear G2 qualification gating, calculated web spacing, and that the H2/H3 UI does not solicit duplicate geometric inputs.

**References:** AISI S100-16(2020) Appendix 1, F2/F3/F4, G2, G5, H2, H3 (including continuous deck interior-support spacing ≤254 mm): https://buildusingsteel-media.s3.amazonaws.com/wp-content/uploads/2023/06/23212326/AISI-S100-16-2020.pdf

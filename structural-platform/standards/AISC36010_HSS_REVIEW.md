# Uniform CHS and RHS member checks

The calculation entry point is calculateHss in aisc360-10-hss.ts. It accepts one signed action set in kN and kN·m (positive N in tension), dimensions in mm, stresses in MPa, and LRFD or ASD. No load conversion. Section x is horizontal, y vertical. Axial tension requires a user-established effective net area for rupture. The non-governing axial sign is displayed at zero demand.

Source checked against [ANSI/AISC 360-10, June 22, 2010](https://design.medeek.com/resources/DOCUMENTS/AISC_360-10.pdf), 609 physical pages, SHA-256 1dfc3260a458490a2c0ac999d571771f016f7697e0d46063c60163968d925250. The older I/H audit used a different PDF. Page numbers below identify this copy only.

| Clause | Physical PDF | Printed 16.1 pages | Scope and limits |
|---|---|---|---|
| B4.1(d), B4.2, Tables B4.1a 6/9 and B4.1b 17/19/20 | 71–73 | 15–17 | ERW 0.93 nominal, SAW nominal. Unknown radii only, use outside minus 3t for RHS flats. Gross properties use the canonical sharp-corner idealization. Check catalog values before design. |
| D2-1/2, D3-1 | 82–83 | 26–27 | Yielding and rupture, no automatic U or net area determination. |
| E2, E3-1 to 4, E4 | 89–90 | 33–34 | Flexural buckling using larger effective slenderness. External Chapter C analysis and E4 applicability check including torsional unbraced length. |
| E7-1 to 3, 16, 18, 19 | 96, 99 | 40, 43 | Uniform RHS effective strips, f = Fy per user note. CHS reduction capped at 1 near rounded lower limit as a conservative implementation choice. D/t ≥ 0.45 E/Fy blocks E7 and F8. |
| F1, F7, F8 | 102, 112–114 | 46, 56–58 | Yielding and local buckling about each axis. Exclude slender webs. Deduct ineffective compressed flange strip from gross area, shift neutral axis, and take modulus at compressed edge. |
| G1, G2-1/3/4/5, G5, G6 | 123–124, 127–128 | 67–68, 71–72 | RHS 2ht with kv = 5, swap flats by force direction. CHS uses resultant shear with corresponding Lv from maximum to zero shear. |
| H1.1–2 | 129–131 | 73–75 | Add absolute biaxial moment ratios. Switch at Pr/Pc ≥ 0.2. |
| H3.1–2 | 133–135 | 77–79 | Nonzero torsion only. Use conservative H3 note C and actual L for CHS. Above Tr/Tc = 0.2, H3-6 (only the shear + torsion term is squared) restricted to one bending axis and one shear direction (resultant for CHS). Long RHS flat h/t above 260 blocks H3. |

No filled tubes, openings in bending regions, local load introduction, connection checks, second-order analysis, serviceability or complete member approval. An exceeded evaluated check gives FAIL. Other results remain REVIEW_REQUIRED. Unavailable capacities are null. The component does not read SAP forces or infer axes. The JSON export is a browser snapshot.

## Reproducible checks

Run npm test in frontend/vue. The HSS tests compare with independent annulus and rectangle-difference hand expressions to 1e-8 times max(1, absolute reference). For D=200, t=10, Ag=1900π and r²=4525. The 200×300×10 rectangular idealization has Ag=9600 and two shear areas of 3400 and 5400 mm². In a 530×830×10 slender tube with Fy=320, reduced widths are 388.8 and 423 mm. The flange strip removed for bending about x has area 1112 mm² at 410 mm from the original centroid. Tests cover rotation, method changes, classification boundaries, applicable shear branches, interaction, invalid inputs, blocked scope and formula rendering. Run node tests/hss-smoke.cjs from structural-platform with HSS_BASE_URL pointing to a demo build. Validate against manufacturer properties, actual corner radii and independent project examples before engineering use.

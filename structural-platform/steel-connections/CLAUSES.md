# Extended end-plate moment connections: sources and limits

Core: `extended-end-plate.mjs`. Units mm, N, MPa. Types 4E, 4ES, 8ES; LRFD and ASD.

## Edition
Procedure of AISC Design Guide 39, *End-Plate Moment Connections*, 1st edition, 2023 (it supersedes Design Guides 4 and 16), Chapters 3 to 5 and Appendix A: gravity, wind and low-seismic-ductility design. Read from the published PDF, SHA-256 `a5aa87d7f020cb0d89308bbc8def264c04ba5b1879f047fa06ab38e43ea79c42`; printed page = PDF page − 10. General limit states follow AISC 360-10, checked against the standard. The guide itself cites a later AISC 360. The seismic requirements of AISC 341 and 358 are not applied.

`EDITIONS` in the core holds what differs in AISC 360-16 and 360-22. `checkConnection` uses 360-10 unless `edition` is given, and the interface does not offer the others. The 360-22 entry only repeats 360-16 with the clause numbers cited in Design Guide 39; compare it with the standard before use.

## Checks
| Check | Source |
| --- | --- |
| Equivalent moment of axial tension | DG39 Eq. 3-30 |
| Bolt rupture, thick plate | DG39 Eq. 3-20, 5-3; F_nt of 360 Table J3.2 |
| End-plate bending, thick plate: 1.10 M ≤ φ F_y t² Y | DG39 Eq. 5-4; Y from Tables 5-10, 5-11, 5-16 |
| Thin plate and bolts with prying, all three types | DG39 Eq. 5-5, 5-6, 3-23 to 3-28, Fig. 5-1, Table 3-3 (snug-tight A325) |
| Shear of the extension (4E) | DG39 Section 5.1.3; 360 J4.2, net width with hole + 2 mm (B4.3b) |
| End-plate stiffener and its welds | DG39 Eq. 3-36, 3-37, 4-4, Section 3.7.5 |
| Bolt shear, bearing and tearout, bolt by bolt | DG39 Section 5.1.3; 360 J3.6, J3.10 |
| Beam flange and web welds, web tension zone | DG39 Eq. 3-38 to 3-41, Section 3.7.2; 360 J2.4, J4 |
| Column flange, also at a column end | DG39 Eq. 3-42, 3-43, Tables A-2, A-5; 360 J10.1 |
| Column web yielding, crippling, buckling | DG39 Eq. 3-46, 3-47; 360 J10.2, J10.3, J10.5 |
| Continuity plates and their welds | DG39 Eq. 3-48; 360 J10.8 |
| Panel zone, with doubler plate | DG39 Eq. 3-34; 360 J10.6, limited by web shear buckling G2.1 |

## Comparison with published examples
`tests/dg39-examples.test.mjs` enters the examples of the guide and compares the printed results:

- 5.3-1 (4E, thick plate, column at a knee) and 5.3-2 (4ES, W24x84 to W14x99, thick plate, continuity and doubler plates), complete, LRFD and ASD.
- 5.3-7 (8ES, W36x150, thick plate): bolts, plate, stiffener welds, web.
- B.3-1 (4E), B.3-2 (4ES), B.3-7 (8ES), thin plates: prying of every bolt position and the bolt moment strength.

Agreement is within the three printed digits (0.6 %; up to 2 % where the guide continues with rounded numbers). Differences by choice:

- The panel zone shear adds |N|/2; Eq. 3-34 deducts it for axial tension. Adding is conservative.
- The panel zone uses no tension field. The guide uses it in Example 5.3-1 (154 kips against 142 kips here).
- Column stiffener area is taken after deducting the clip. Example 5.3-1 does not deduct it, Example 5.3-2 does.
- Bolt distances to a continuity plate are measured to the plate. Example 5.3-2 uses those to the thicker beam flange, which gives a Y_c about 2 % higher.
- Eq. 4-3 and its text limit a column flange to the beam flange width plus the larger of 1 in and the plate thickness; Example 5.3-2 does not apply this. The module follows the example and limits the width only to the outline of the continuity plates.

`tests/extended-end-plate.test.mjs` also compares the yield line tables with the internal work of the folded surface: equal or within 2 %, except the 8ES column end, Table A-5(d), which is 5 % lower.

## Choices to be confirmed by the engineer
- d_e above s is outside Tables 5-11 and 5-16. The lower value of the table and of a pattern with a fold at s is used, with a note.
- Compression never reduces the bolt tension. All shear is carried by the bolts at the compression flange, and the outermost row is taken to bear towards the plate edge.
- 8.8 and 10.9 bolts use the general rows of Table J3.2 and a pretension of 0.70 F_ub A_s.
- Axial tension with an equivalent moment above half of the applied moment, and snug-tight bolts other than A325, are left open for a separate check.
- The metric values of AISC 360-10M are used, so F_nv is 457 MPa for A325M-X and A490M-N (469 MPa from 360-16 on).

## Not covered
Seismic design, fatigue, slip-critical joints, inclined plates, unequal beam flanges, cap plates, welds of doubler plates, the other multiple row, four-wide and flush types of the guide.

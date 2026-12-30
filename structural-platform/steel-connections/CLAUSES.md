# Extended end-plate moment connections: sources and limits

Core: `extended-end-plate.mjs`. Units mm, N, MPa. Types 4E, 4ES, 8ES; LRFD and ASD.

## Edition
AISC Design Guide 39 (2023) supersedes Design Guides 4 and 16. Its text was not available when this was written, and neither was the text of Design Guide 4. The module follows the published procedure of Design Guide 4 (2nd edition) and the prying model of Design Guide 16. Equation and table numbers of the end-plate part are those of AISC 358-16, where the same expressions appear. General limit states follow AISC 360-10. The seismic requirements of AISC 341 and 358 are not applied.

## Checks
| Check | Source |
| --- | --- |
| Bolt rupture without prying | AISC 358 Eq. 6.8-3; F_nt of 360 Table J3.2 |
| End-plate bending, 1.11 M ≤ φ F_y t² Y | AISC 358 Eq. 6.8-5; Y from Tables 6.2 to 6.4 |
| Thin plate with prying (4E, 4ES) | Design Guide 16, split-tee model |
| Shear of the extension (4E) | AISC 358 Eq. 6.8-7, 6.8-8; φ from 360 J4.2 |
| End-plate stiffener | AISC 358 Eq. 6.8-9, 6.8-10; length h/tan 30° |
| Bolt shear, bearing and tearout | AISC 358 Eq. 6.8-11; 360 J3.6, J3.10 |
| Welds | 360 J2.4; Design Guide 16 §2.5.3 (60 % flange force, web tension zone, web length for shear) |
| Column flange | AISC 358 Eq. 6.8-13, Tables 6.5, 6.6 |
| Column web yielding, crippling, buckling | AISC 358 Eq. 6.8-16; 360 J10.2, J10.3, J10.5 |
| Continuity plates | 360 J10.8 |
| Panel zone | 360 J10.6, limited by web shear buckling G2.1 |

## How the yield line tables were verified
The expressions were written from knowledge of the published tables and were not read from the printed tables. They were then checked in `tests/extended-end-plate.test.mjs`:

- Internal work of the folded surface, computed independently. 4E end plate, 4ES end plate with d_e > s and the stiffened 4E/4ES column flange agree exactly; 8ES and the unstiffened column flanges agree within 1 %.
- 4ES with d_e ≤ s uses 1/(2s), where the fold model gives 1/(2d_e). The value used is the lower one. Virginia Tech report CE/VPI-ST-21/05 shows that another pattern can give a still lower value, but describes the pattern used here as the one validated by tests.
- Ohio State University / IDEA StatiCa study of prequalified connections: the bolt moment of W24x68, W30x99 and W36x150 connections within 0.15 %, and the plate moment of the W24x68 4E connection within 0.01 %. Its plate dimensions are not in the text that could be read; b_p = 10 in, g = 6 in and p_f = 2 in were inferred from the result, so the second comparison is supporting evidence only.

## Choices to be confirmed by the engineer
- The thick plate condition uses the required moment, as in AISC 358, not the bolt strength.
- Axial tension is added as an equivalent moment T(d − t_f)/2. Compression never reduces the bolt tension.
- All shear is carried by the bolts at the compression flange. The outermost row is taken to bear towards the plate edge.
- Effective plate width is limited to b_f + 25 mm.
- 8.8 and 10.9 bolts use the general rows of Table J3.2 and a pretension of 0.70 F_ub A_s.
- Web compression buckling is checked only with beams on both sides (J10.5).
- A column end closer to the outer bolts than s is reported as not covered.
- F_fu/2 on the plate extension is checked for 4E only.

## Not covered
Seismic design, fatigue, slip-critical joints, inclined plates, unequal beam flanges, welds of stiffeners and continuity plates, doubler plates, multiple row and flush end plates.

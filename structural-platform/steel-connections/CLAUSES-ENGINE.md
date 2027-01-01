# Connection engine and modules: sources and choices

Units N, mm, MPa. The interface offers AISC 360-10 only. `EDITIONS` in `engine/core.mjs` also holds 360-16 and 360-22 for later use.

## Read directly

| Source | Used for |
|---|---|
| AISC 360-10, Chapters D, F11, F13, G2.1, J, K, metric tables J2.3 to J2.5, J3.1M to J3.5M | all strengths |
| AISC 360-16, same chapters | values of the 360-16 edition |
| Design Guide 29 (2014) | uniform force method, N + 4M/L, worked examples used as tests |
| AISC 341-16, Table D1.1, E2, E3 | `modules/seismic.mjs`: beam and column limits, panel zone, strong column ratio |
| Design Guide 1, 3rd edition (2024) | column bases, anchor rods, shear lugs, worked examples used as tests |

## ACI 318-19 Chapter 17, compared with the original on 2027-01-01

Every formula, factor and clause number of `engine/anchors.mjs`, `modules/bases.mjs`, `adhesive.mjs`, `post-installed.mjs` and `embedded-plate.mjs` was compared with the inch-pound edition and its table of SI equivalents (Appendix C). The comparison was made by software agents with a second check, not by an engineer. The basic equations, coefficients and φ factors agreed. Corrected:

| Clause | Before | Now |
|---|---|---|
| 17.7.1.1, Fig. R17.7.2.1b | near row took V/n_r for any spacing; steel shear V/n | near row takes the whole V when s < c_a1,1 (Case 3); steel shear of one row carries V. Anchors welded to the plate: far row only |
| 17.7.2.1.2 | reduced c'_a1 could exceed c_a1 | c'_a1 ≤ c_a1 |
| 17.6.2.2.3 | 3.9√f'c h_ef^(5/3) for hooked bolts as well | headed anchors only |
| Table 17.5.1.3.1 | anchors at any spacing were one group | at the critical spacing (3h_ef, 2c_Na, 3c_a1) and above, the worst single row with its own tension; c_Na of both bond stresses each with its own spacing |
| 17.7.2.1(d) | side breakout at the smaller side edge only | both side edges, the worse one kept |
| 17.6.4.1.1, 17.6.4.2 | corner reduction missing for s ≥ 6c_a1 | single corner anchor |
| 17.3.1 | no limit for cast-in anchors | f'c ≤ 68.9 MPa in the formulas; post-installed above 55 MPa is a review item |
| Table 17.5.3(a) | grade 8.8 counted as ductile | always brittle, and a tick for other steels |
| 17.11.2.2.1(a) | all rods counted for the lug under uplift | rods in tension only |
| 17.7.1.2.1 | grout pad factor for cast-in only | expansion and adhesive anchors too |
| Table 17.9.2(a) | 4d_a | 6d_a for torqued cast-in anchors |
| Table 20.2.2.4(a) | anchor reinforcement with any f_y | f_y ≤ 550 MPa |
| 17.6.2.2.2 | note on k_c in inch-pound units | k_c above 10 (SI) fails in cracked concrete |

Choices of this program, not of ACI 318-19: the two load cases are applied to the side edge by analogy; HSA (ETA only) keeps its result with a note that 17.1.2 asks for ACI 355.2; f_uta of a product above 860 MPa is used as the test value of 17.5.1.4. Not covered: seismic anchors 17.10 and the higher f'c minimum of foundations in high seismic categories, splitting, lightweight concrete, torsion, shear in two directions at once. Elongation of the steel grades comes from product standards that were not read.

## RBS and WUF-W compared with the standard (2027-01-01)

`modules/seismic.mjs` was compared with the pages of AISC 358-16 Chapters 2, 5 and 8 and with AISC 341-16 D1, E2 and E3. The chain C_pr, Z_RBS, M_pr, V_h, M_f, the limits of the cut and of the beam, the continuity plate thickness and the strong column ratio were right. Changed:

| Item | Before | Now |
|---|---|---|
| Doubler plates, AISC 341-16 E3.6e.2, E3.6e.3 | only the column web was checked | number of plates is an input; each plate ≥ (d_z + w_z)/90 and 6 mm |
| Panel zone of an IMF, E2.6e | as SMF: φ = 1.00 and E3-7 | J10.6 with φ = 0.90, no E3-7; doubler plates thick enough for C_v = 1 (J10.9, G2.1). An IMF result can change from pass to fail |
| Column depth, AISC 358-16 5.3.2(3), 8.3.2(3) | not checked | ≤ W920, as d ≤ 955 mm; the deeper heavy W920 columns fail the rule and need a check by hand |
| Yield stress, AISC 341-16 A3.1 | not checked | beam ≤ 345 MPa; column ≤ 485 MPa (SMF), 345 MPa (IMF) |
| Grade of continuity and doubler plates | that of the column | inputs, used up to F_y of the column |
| Continuity plate width, E3.6f.2(a) | to the narrower of both flanges | to the tips of the beam flange |
| Column flange bracing, E3.4c | not mentioned | note with the case and the force |
| Continuity plates, AISC 360-10 J10.8 | gross width, yielding only | corner clip deducted; buckling with a strip of the web; slenderness b/16 |
| Bracing, protected zone, web plate detailing | partly stated | notes with forces and distances |

Not covered: bolted web of an IMF RBS, welds of continuity and doubler plates, drift, the exemption of E3.4a for lightly loaded columns.

## Net section under moment and axial force, H4 (2027-01-01)

`netFlangeAxial` in `modules/moment.mjs` checks AISC 360-10 Eq. H4-1 at the flange bolt holes. Bolted flange plate and double tee: N tension, all through the flanges, U from Table D3.1. Beam splice: N tension, U = 1. The web holes are deducted in every case; the double tee left them out before. Column splice: whenever a flange is in tension, N signed (compression negative). F13.1 alone was used before, with a note; a column splice had neither.

## Short slots across the force (2027-01-01)

Sections at right angles to the force deducted the width of the slot instead of its length, 6 to 9 % on the unsafe side for the net flange. `deductedAcross` is now used for F13.1, H4, flange plates and the tension plane of block shear in every module with a slot choice, and Table J3.5M adds to the edge distance at the slot ends. Single angles use the slot length for the side edge; tear-out along the force uses the width. With a force along the slots (N or H of the shear tab, bolt group and web splice) slip takes φ = 0.85 (J3.8) and a bearing joint fails the rule of J3.2 when the force is less than 80° from the slot. Standard holes are not affected.

## Joint of several beams on one column (2027-01-01)

`modules/joint.mjs`, catalogue id `beam_column_joint`. Every connection runs in its own calculator with the column as its support; the column is checked once per combination.

| Item | Source |
|---|---|
| Flange force M/a ± N/2, local flange and web checks at each flange | AISC 360-10 J10.1 to J10.3; same force convention as the single pages, a relieving N is not used |
| Web compression buckling for a pair of opposite compression flanges only, with the smaller force | J10.5; Design Guide 13, 2.2 |
| Web shear between the flange levels: signed sum of the flange forces above, less V_c; regions for different depths or levels | J10.6; Design Guide 13, 2.1.2 and 5.1 |
| Continuity plates: force beyond the column strength, shear along the web edges | J10.8; Design Guide 13, 4.3 |
| One pair of plates for flanges up to 50 mm apart, strength reduced to 65% at 50.8 mm | Design Guide 13, 5.1 |
| Column web shared by connections on both faces in proportion to the beam shears | Choice; exact for coinciding bolts or welds |
| Beam connected through a doubler plate | Not calculated, shown for a separate check; Design Guide 13, 5.5 |

## From general knowledge, document not available

| Item | Where | Check before relying on it |
|---|---|---|
| AISC Manual, 14th edition: conventional shear tab eccentricity and plate limit, prying, coped beams, seats, Whitmore width | `engine/plates.mjs`, `modules/shear.mjs`; cited as "AISC Manual Part n" | compare with the Manual. Prying, Whitmore and the group coefficients agree with the values printed in Design Guide 29 |
| ACI 355.2, ACI 355.4 | qualification of post-installed anchors; only what ACI 318-19 cites | product report of the anchor |
| AISI S100-16 J3.3.1, J6.1 | purlin cleat web bearing and shear-out | compare with the standard |
| JIS G 3192 sizes, steel grades | `modules/library.mjs`; A, Z and k are computed from size and fillet radius; F_y and F_u are the values for t ≤ 16 mm | mill certificate or the standard of the grade |
| AISC 360-22 | every value repeats 360-16 | not compared with the standard, not in the interface |

## Choices

- Bolts J3.6, J3.10: the strength of a line is the sum of the bolts, each the lesser of shear, bearing and tearout. Eccentric groups use the least bolt for every bolt.
- Eccentric groups: instantaneous centre with R = Rult(1 − e^(−10Δ))^0.55, Δmax 8.6 mm, for bolts and Eq. J2-5 to J2-9 for fillets; the elastic method can be selected.
- Bolts 8.8 and 10.9 follow the general material rows of Table J3.2 (0.75, 0.450, 0.563 of Fub); every report says so.
- AISC 360-10M prints Fnv = 457 MPa for A325M-X and A490M-N, and 188 MPa for A307; 360-16M prints 469 and 186. Each edition uses its own value.
- Net width of holes: hole plus 2 mm, B4.3b. The splice plate limit Ae ≤ 0.85Ag of J4.1 applies to 360-10 only.
- Slip: hf = 1.0, Du = 1.13, Class A 0.30 and Class B 0.50.
- Bolted splices: the flange plates take the whole moment; the web plates take the shear at its eccentricity and the web share of the axial force.
- Panel zone: Eq. J10-9 and J10-10, without the frame stability alternative (J10-11, J10-12).
- Column bases: anchor checks in ASD multiply the service forces by a load factor given in the form (1.5), because ACI 318 is a strength design code. The plate width that bends at the tension rods is smaller than in Design Guide 1.
- HSS, Chapter K: the limits of validity are detailing rules; outside them the tables do not apply. In overlapped K joints only the longitudinal sides of the weld count.
- Seismic modules use LRFD resistance factors in both methods.
- `modules/autosize.mjs` changes thicknesses, bolt size, rows and fillet legs only. It searches step by step, so it finds a passing design, not proven to be the lightest.
- Default forms pass all checks in LRFD; they are examples, not recommendations.

## Tests

`tests/engine.test.mjs` and `tests/bracing-seismic.test.mjs`: printed examples of Design Guide 29 and a published RBS modulus. `tests/bases.test.mjs`: Design Guide 1 examples 4.7-2, 4.7-3, 4.7-5, 4.7-11. `tests/autosize.test.mjs`: section areas against published ones, and sizing of every calculator. `tests/modules.test.mjs`: every option of every calculator in both methods and all editions; each printed substitution is evaluated and must equal the value used.

## Expansion anchors: product library and concrete conversion

`modules/anchor-products.mjs`. Values were read from published text through a text extraction, never from a printed page, and each set was read a second time by an independent check. They must be compared with the current report of the manufacturer before use; the calculator says so in every report.

| Product | Source | Notes |
| --- | --- | --- |
| Hilti HSL-3 M8 to M24, carbon steel | ICC-ES ESR-1545 (reissued 03/2026), Tables 2 and 3 | Case A of Table 3 (thicker member, smaller c_ac). Taken as a sleeve anchor with l_e = 2d_a. k_cp not read: the calculator uses 17.7.3. |
| Hilti Kwik Bolt TZ2 3/8 to 3/4 in, carbon steel | ICC-ES ESR-4266 (reissued 12/2025), Tables 3, 4, 6 | k_uncr, k_cr and V_sa sit in merged cells; they were confirmed against the factored tables of the Hilti technical guide except k_uncr = 24 at 3/8 h_ef 64, 5/8 h_ef 70 and 5/8 h_ef 102 (24 is the lowest value in the table). The row 3/4 at h_ef 121 is left out because its k_cr could not be confirmed. Edge and spacing values in mm are conversions. Pullout exponent n by size. |
| Hilti HSA and HSA-R, M6 to M20 | ETA-11/0374 of 23/05/2022 (Tables B6, C1, C2, compared on the pages of the document), Hilti data sheet 11/2023 for A_s, f_uk, f_yk | EN 1992-4 characteristic values, uncracked concrete only; no ACI 355.2 report was found. Used as an approximation and labelled so: geometry, N_Rk,s, V_Rk,s, N_Rk,p at C20/25 (raised by at most 1.55) and c_cr,sp from the ETA; k_c = 7 with ψ_c,N = 1.4, φ of ACI 318-19 for category 1, steel not ductile. Pryout uses min(k_8; k_cp of 17.7.3). The h_ef 30 rows (redundant fixings only) are left out. |

The k_c values of the ICC-ES reports are printed in inch-pound units (17, 21, 24, 27); `K_SI` converts them to 7.1, 8.8, 10 and 11.3 for the SI formula. The first release of the library used the inch-pound values in the SI formula, which overstated tension breakout and pryout about 2.4 times for HSL-3 and KB-TZ2; reports made with it must be recalculated.

Not included: Simpson Strong-Bolt 2 (ESR-3037) and DeWalt Power-Stud+ SD2 (ESR-2502), whose member thickness, edge, spacing and category columns could not be read reliably; Hilti HST3. No product named "RSA" was found; HSA-R is the nearest name.

Concrete: f'c ≈ 0.8B for class B of TCVN 5574:2018 (150 mm cube, 95 % assurance), 35 MPa at B45; grade M takes the lower of its customary class and 0.061M. Basis: class B is defined like the cube strength of EN 1992-1-1 Table 3.1, whose cylinder values 0.8B never exceeds; Nguyen Dai Minh, Tạp chí KHCN Xây dựng 3/2023 states f'c = 0.8 f_cu; TCVN 3118:1993 gives 1/1.2 for the cylinder, which is 4 % higher and was not used. The 5 % against about 9 % fractile gain of ACI is ignored. Not an official conversion; TCVN 5574:2018 Annex A and EN 206 were not read in the original. Checks added from the review: f'c ≤ 55 MPa for post-installed anchors (17.3.1), f'c ≥ 17 MPa (Table 19.2.1.1).


## The 17 types added on 2027-01-01

Each was built with hand calculations in its own test file, then checked by a separate review that recomputed the default case without calling the module; the faults found were fixed with a test. The reviews were made by software agents, not by an engineer.

| Calculator | Basis read as a document | Still from secondary sources or a model of this program |
| --- | --- | --- |
| `adhesive_anchor` | ACI 318-19 Chapter 17 (ESR-3814 and ESR-4868 read as extracted text) | product tables |
| `undercut_anchor`, `screw_anchor` | ACI 318-19 Chapter 17 | no product library |
| `stiffened_base` | Design Guide 1 (bearing, rods) | plate panels (Timoshenko coefficients), stiffener shares: DG1 gives no method for stiffened plates |
| `embedded_plate` | ACI 318-19 Chapter 17; Design Guide 1, 45 degree rule | effective bearing area; AWS D1.1 stud values |
| `flush_end_plate` | Design Guide 39 | top of column pattern |
| `haunched_frame_joint` | Design Guide 39 sections 3.3 to 3.7 | rows beyond the DG39 patterns are tee stubs with the Manual Part 9 prying model |
| `flange_angle_moment`, `double_tee_moment` | AISC 360-10; AISC 358-16 Chapter 13 for the double tee | Manual Part 9 prying model; seismic design not covered |
| `partially_restrained` | AISC 360-10 Commentary B3.6, Design Guide 8 Table 6 | Kishi et al. (1993) constants read as extracted text |
| `hss_splice`, `hss_face_bolted` | Design Guide 24 | spread of compression through the end plate |
| `hss_through_plate` | AISC 360-10 Tables K1.1, K1.2, Design Guide 24 Chapter 7 | Manual Part 10 shear tab |
| `truss_node` | Design Guide 29 | limit between overlapping Whitmore sections |
| `cross_brace` | AISC 360-10 | K factors after Picard and Beaulieu (1987), El-Tayem and Goel (1986) |
| `crane_rail_attachment` | Design Guide 7 sections 12, 18.7 | web and flange twist model; wheel load spread after Ricker (1982); rail sizes from supplier tables. Fatigue not covered |
| `facade_attachment` | Design Guide 22 Example 7.5 | toe bearing and prying of the supporting flange. Thermal movement, fatigue and fire not covered |

Proprietary systems are not calculated: `anchor_channel`, `slotted_web`, `special_moment_system`.

Shared engine: `boltLine` used one end bolt for the free edges of both plies of a lap. The two edges lie at opposite ends, so two different bolts can tear out; `n_c[r_a + r_o + (n_r − 2)r_i]` is used where both edges are given.

## Simple base with pedestal reinforcement, 2027-01-01

Compared with the ACI 318-19 document and Design Guide 1, 3rd edition, Example 4.7-15 (breakout 20.4 kips, l_dh 9.71 in, l_d 17.1 in, h_ef 13.6 in).

| Clause | Used for |
| --- | --- |
| 17.5.2.1, R17.5.2.1(a) | bars within 0.5h_ef of an anchor and developed on both sides of the breakout surface (slope 1 to 1.5) replace breakout, φ 0.75, f_y ≤ 550 MPa |
| 17.5.2.1(b), R17.5.2.1(b), Fig. R17.5.2.1b(ii) | tie legs within 127 mm of the top and min(0.5c_a1, 0.3c_a2) of an anchor, hooked and developed over l_dh on both sides of the surface, replace breakout in shear, φ 0.75 |
| 22.4, 22.2, 21.2.2, 6.2.5.1(a) | pedestal section under axial force and bending (strain compatibility), P_n,max = 0.80P_o, slenderness limit 22 with k = 2 |
| 22.9.4 | shear friction on the footing, μ = 0.6 (not roughened), bars for net tension taken off (22.9.4.6) |
| Table 17.5.3(b) | φ 0.75 for breakout with supplementary reinforcement; pullout, pryout keep 0.70; side-face blowout is kept at 0.70 (safe side) |
| 17.6.2.5, 17.6.3.3, 17.7.2.5 | uncracked factors only after an analysis |
| 25.4.3.4 | hooks of the corner bars count only with ties at 3d_b along l_dh where the cover is below 63.5 mm |
| 10.7.6.2.1, Table 10.7.6.5.2 | last tie above the footing; tie spacing under shear |
| 25.4.2.4, 25.4.3 | development lengths, K_tr = 0, no reduction for excess steel |
| 10.6.1.1, 10.7.6.1.5, 16.3.4.1, 20.5.1.3, 25.2.3, 25.7.2 | amount, spacing, cover, ties |

Model of this program, not a clause: the share of the bars between the anchors (for every subset of anchors the bars within 0.5h_ef of it carry its tension); the crack analysis (one state for all combinations, compression not counted; elastic section at the anchor heads: N/A_tr + bending from V + restrained shrinkage, compared with 0.62√f'_c); T_r = V(1 + e_s/z) for the ties, where R17.5.2.1 only says that their force is larger than V (z = 0.85·min(2h_ef, 2c_a1) follows the usual EN 1992-4 model, not read in the original); the whole V on the ties of a side edge; the sum of the two uses of the bars at the anchor heads (`rebarBend`); the strip width of a bolt beside the web next to the flange.

Bar layout: only the number of bars is entered; `spread` places them evenly around the perimeter. At least three bars on a side longer than 500 mm is Vietnamese detailing asked for by the user of the module. TCVN 5574:2018 10.3.3.3 is said to limit the distance of column bars to 400 mm across and 500 mm in the plane of bending (one secondary source, original not available), so the report names no clause for it. The ties have their own grade (`tie.fy`); ψ_r uses the smallest distance between hooked ties, between layers or within one.

Also since 2027-01-01: least ties 10.6.2.2 where V_u > 0.5φV_c (V_c of Table 22.5.5.1(c)); bars developed above the base of the pedestal; anchors inside the outer tie. All bases with an HSS column now need the nuts outside the tube and clear of its weld (`outsideTube`).

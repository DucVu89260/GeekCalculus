# ASCE/SEI 7-10 wind modules: coverage and verification

Code: `wind/` (pure ES modules), entry `wind/index.mjs`. Page: `WindModuleView.vue`, report: `src/wind/report.js`.
Source: ASCE/SEI 7-10, SHA-256 `ae2997f7a31975965b33065ba54acbf4da441f4f821b2a97372d67c2bd1ca248`. PDF page = printed page + 47.
Every result still needs an engineer's review. Fifteen modules also calculate by 7-16 and 7-22, see the last section; an edition a module does not have returns OUTSIDE_SCOPE.

## Coverage

| Chapter | Module id | Provisions |
| --- | --- | --- |
| 26 | `site-parameters` | Kd, exposure, Kzt (ridge, escarpment, hill), G and Gf (26.9), GCpi with Ri, Table 27.3-1 |
| 27 Part 1 | `directional-building` | Any height; flat, gable, hip, monoslope and mansard roofs; parapet, overhang, load cases, 27.4.7 minimum, Gf |
| 27 Part 1 | `domed-roof`, `arched-roof`, `free-roof` | Figs. 27.4-2 to 27.4-7 |
| 27 Part 2 | `directional-simplified` | Tables 27.6-1 and 27.6-2, h ≤ 48.8 m, enclosed simple diaphragm |
| 28 Part 1 | `envelope-low-rise`, `low-rise-envelope` | Fig. 28.4-1, all eight corners, torsion, minimum |
| 28 Part 2 | `low-rise-simplified` | Fig. 28.6-1 |
| 29 | `solid-sign`, `attached-sign`, `open-sign`, `chimney-tank`, `trussed-tower`, `rooftop-equipment` | Figs. 29.4-1, 29.5-1 to 29.5-3, 29.5.1, 29.7 minimum |
| 30 Parts 1, 2 | `cladding-low-rise`, `cladding-low-rise-simplified` | Figs. 30.4-1 to 30.4-6, 30.5-1, overhang, parapet (domes and arches: in the roof modules) |
| 30 Part 3 | `cladding-high-rise` | Fig. 30.6-1 and the note for 18.3 m < h < 27.4 m |
| 30 Part 4 | `cladding-simplified` | Table 30.7-2 |
| 30 Part 5 | `cladding-open` | Figs. 30.8-1 to 30.8-3 |

Chapter 31 (wind tunnel) is a test procedure and has no calculator.

## Verification

- `wind-reference.py` is a second program written from the standard. It shares no code with the modules. Directional gable forces and uplift, envelope forces, cladding, signs, chimney, tower, rooftop unit, free roof and hill Kzt agree to about 1e-6; the dome uplift integral to 1e-3 and Gf to 2e-3.
- Low-rise hip roofs, load case B: roof zones 2, 3, 2E and 3E come from the case A table, Fig. C28.4-2 note 1 (commentary). From 25° this lowers the uplift of case B strongly.
- `wind-surfaces.py` is a third program: walls, roofs and parapets as polygons in space with typed pressures. It covers hip, monoslope, mansard, flat and gable roofs with parapets: F and uplift of the reports, and the resultant in X, Y and Z of 96 SAP2000 patterns. All agree within 0.1 %. Base moments of hip and mansard roofs are not covered; the module puts the roof force at mid-rise, above its centroid.
- The published pages were read back in a browser (19 calculators, 44 inputs, about 1300 values) against a third program. It found one error, now corrected: the base moment of gable end walls took the load above the eave at mid height of each strip, not at its centroid (0.5 to 1.6 % high).
- Dome: Cp is interpolated by the angle θ at the centre of the base, as drawn in Fig. 27.4-2 (default), or by arc length (note 1). Arc length gives an equal or larger uplift for f/D of 0.2 or more. For flatter domes it can give less; the module compares both and warns.
- Commentary Table C26.9-2: Gf 1.061 against the printed 1.062.
- Printed tables reproduced from the formulas: 27.3-1; 27.6-2; 27.6-1 (within 3.5 % for a 24 m wide building with 1.5 % damping); 28.6-1; 30.5-1 for every zone and area; 30.7-2 at 10 ft².
- A published worked example of another vendor (enclosed gable building, Chapters 27 and 30): main frame within 0.5 %, windward roof 2 %, cladding 1.2 % (their coefficients are read from charts).
- Every select and check option of every module is computed in the tests; inputs outside the figures are refused with a reason.
- The formulas of the earlier Chapter 26, 27 and 28 code were read again against the pages; no error was found.

## Suspected misprints in the source tables

Judged from the same table's V² scaling and from the formulas. Check the published errata before relying on the printed cells.

| Table | Cell | Printed against expected | Module |
| --- | --- | --- | --- |
| 27.6-2 | V = 150 mph, h = 90 to 120 ft | repeats the 110 mph values, e.g. −36.7 for −68.2 psf (unconservative) | scales the 200 mph column by V² |
| 27.6-2 | 3:12 zone 2 case 1 at 115 and 160 mph; 9:12 case 2 at 150 mph | off V² scaling | same |
| 27.6-1 | Exposure B, h = 90 ft, V = 130 mph, L/B = 0.5 | 44.7 for about 41.7 psf | printed value kept, conservative |
| 30.7-2 | monoslope case 2 zone 5 at 200 mph | 125.7 for 137.3 psf | walls use the V² value |
| 30.7-2 | monoslope area factor, plus and minus rows | appear exchanged | uses the larger factor |

## Interpretations

- Table 27.6-1 is interpolated in V, h and L/B; below 110 mph the 110 mph column is scaled by V².
- qi = qh for partially enclosed buildings too (permitted, conservative for positive internal pressure).
- Overhang pressures of Part 1 combine GCp with GCpi as Eq. 30.10-1 is written; the tabulated pnet30 of Fig. 30.5-1 has no GCpi.
- Hip roofs in the envelope method follow Fig. C28.4-2, with the roof zones of load case B from the case A table (note 1).
- A structure is rigid (G = 0.85) unless a frequency is entered; the user confirms n1 ≥ 1 Hz.
- Kd for rooftop equipment defaults to 0.90.

## Input helpers and extra output

- Roof slope by angle, ridge height or percent (`slopeFields`, `deriveSlope`, `slopeLines` in `common.mjs`); θ is printed as a calculation line. Cladding also derives h from the eave and ridge heights.
- Cladding members by span and spacing: A = l·max(s; l/3) (26.2) and line loads p·s in kN/m per zone.
- `ctx.limit` checks a condition of use and lists it in the report; `parameterTable` in `frontend/vue/src/wind/report.js` collects the derived values.
- `sap-loads.mjs`: rows of the SAP2000 table "Area Loads - Uniform To Frame", page `WindSapLoads.vue`, Excel file `src/wind/sap-excel.js`. Modules: low-rise envelope, Chapter 27 Part 1, free roofs, every roof shape; the structures below. Areas are named prefix + zone number (L, H, CN; PA parapets, OH overhangs) for wind toward +Y and +X; pattern names (WX1+, WY1-, …) are shared, so one model can hold all parts. Low-rise has 8 patterns (1 is +GCpi, 2 is −GCpi); Chapter 27 has 16 (1 and 2 with the first roof Cp, 3 and 4 with the second). Free roofs take 8, or 16 when they share a model with Chapter 27 loads. Wind only. Plus is toward the surface along local axis 3.
  - A name belongs to one area for every wind direction; `sapZones` lists the zone it takes for each. The zone numbers of the calculation figures are unchanged. Letter names (A to D, M1, M2, 1E1) are an option. The diagram `sapDiagram` shows every area at fixed proportions and goes into the Excel file.
  - One value per roof face: in 1 and 2 the largest suction of the strips on it. Wall bands take qz at their top.
  - Hip end slopes are areas 7 (X = 0) and 8 (X = W), halved at Y = D/2 (7-1, 7-2), because Fig. C28.4-2 and the uplift of the report both change coefficient there. Mansard end slopes are 7 and 8, the flat top is 9.
  - `sapTotals` (models.mjs) adds up the areas by pattern and sets the sum beside the design force of the report; the page, the Excel file and the report print it. A sum may be lower than the report (marked <) where the roof acts against the wind or the minimum load governs.
  - `sap-structures.mjs`: arched roofs (AR, flat areas of equal plan width, parts meet at the quarter points), solid signs (SN, strips at the region limits of case C from both ends; case B is 1.8p and 0.2p on the two halves, which gives F and 0.2BF), open signs (OS, F over the gross area), chimneys and tanks (TK, "Frame Loads - Distributed" on one vertical line, trapezoids with the force and moment of the report), trussed towers (TW, "Joint Loads - Force" on the legs at each level by the lever rule; number 2 is the diagonal wind), domes (DM, three rings of equal arc length by 8, 12 or 16 sectors, mean Cp of cases A and B over the true piece of the sphere, scaled by the plan area so the uplift equals the report), rooftop equipment (RE, one joint at the centroid; wind along X is calculated with the sides exchanged).
  - `SAP_NONE` gives the reason where there is no table: simplified methods (net pressures on projections), Chapter 30 (member design), signs on walls. ASCE 7-10 has no main frame coefficients for sawtooth roofs.
  - `sap-options.mjs`, off by default: torsional cases of Fig. 28.4-1 note 5 (suffix T1, T2 for the windward corner, 25% on the far half), Case 2 of Fig. 27.4-8 (T1, T2, 75% with M_T = 0.75Fe held by the rectangular walls and parapets), minimum loads (WXM, WYM, in GLOBAL X or Y). Cases 3 and 4 (WD1++ to WD4--, with T1, T2 for Case 4): each wall takes the wind normal to it, each roof face the larger (1, 2) or smaller (3, 4) suction of the two directions, no sum. Torsion halves every face along its length (L1A, L1B).
  - It has not been imported into SAP2000 yet.

## 3D figures

`scene.mjs` is a small parallel-projection engine (BSP tree for hidden surfaces) that writes SVG shapes; `models.mjs` builds one or more figures per calculator from the input and the computed geometry, to scale. `WindFigure3d.vue` turns them; the report prints them in the view chosen on the page. Dimensions the standard does not need (spans of multispan roofs, mansard strips and slopes in the tabulated methods, sign position, members of lattices) are indicative and the caption says so.

Correction found while drawing Fig. 28.4-1 and 28.6-1: the end-wall edge zones 5E, 6E and A (case B) are a wide, not 2a. The base force parallel to the ridge used 2a and was a few percent too high; pressures were not affected.

## Not covered

Slopes from 9.5° to 14° in the simplified directional table (not tabulated); vertical uplift on rooftop equipment above h = 18.3 m (no rule in 29.5.1); ice on open structures; across-wind response, vortex shedding, galloping; irregular shapes and shielding; tower appurtenances other than an area times Cf.

## ASCE 7-16 and 7-22

Sources: ASCE/SEI 7-16 (PDF page = printed page + 55) and ASCE/SEI 7-22. The PDFs are not in the repository.

`editions.mjs` holds the rules that differ and the table of clause numbers. The calculators are written with the 7-10 numbers; `translate` renumbers everything they print, and `own` marks text that already has the later numbers. `forEdition(calculator, edition)` gives the calculator as it reads in an edition. `unplaced` collects clause numbers without a counterpart; the tests keep it empty.

| Subject | 7-16 | 7-22 |
| --- | --- | --- |
| Velocity pressure | Ke added (26.9) | Ke; Kd moves from q to the pressure equations; Kz = 2.41(z/zg)^(2/α) with new α and zg |
| Kd | domes 1.0, octagonal chimneys 1.0 | same |
| Enclosure | "partially open", GCpi = ±0.18 | same |
| Low-rise frames | Fig. 28.3-1, torsion at 25 % | load cases 1 to 4; cases 3 and 4 have their own coefficients (Fig. 28.3-2) |
| Exposure B at 30 ft | Chapter 28 only | Chapter 28 only |
| Roof cladding, h ≤ 60 ft | new zones and GCp, Figs. 30.3-2A to 2I | new gable and hip figures, overhang by Eq. 30.7-1 (roof plus wall) |
| Arched roof cladding | factor 1.2, zones A, B, C | same |
| Signs | case B as 7-10 | case B only for B/s < 2 |
| Rooftop equipment | 29.4.1 for every building height | same |

Interpretations:

- The 7-16 figures 30.3-2C and 2H, the commentary equations and the printed pnet30 tables give slightly different break points. The module takes the least favourable and prints a remark. Walls and roofs then agree with the pnet30 tables within 0.1 psf, or are above them.
- 7-16 overhangs follow the GCp figures, which differ a little from the printed overhang table in zone 1 of 2D and 2F, and in 2G.
- 7-22 Kz comes from the formula. It is up to 1 % above the printed column for Exposure D and gives 0.689 for the printed 0.70 (B, 30 ft).
- h/B in the roof figures uses the least plan dimension. Above 27° the perimeter zones of an arch follow Fig. 30.3-2D.
- "Open" in the classification rule of 7-16 and "partially open" in 7-22 are kept as each edition writes them.

Not offered in 7-16 and 7-22: the four simplified methods (`low-rise-simplified`, `directional-simplified`, `cladding-low-rise-simplified`, `cladding-simplified`). Not built for any edition: provisions new in these editions such as longitudinal forces on open frames, attached canopies, circular bins and tanks, rooftop solar panels, elevated buildings, and tornado loads (7-22 Chapter 32).

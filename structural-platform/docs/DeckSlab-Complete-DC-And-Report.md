# Deck Slab: complete D/C table and calculation report

Scope: LRFD, 1 m strip, 1 to 6 spans, uniform loads and the concentrated construction load. Stages: deck as formwork during placement, then composite slab in service.
Editions: ANSI/SDI C-2017, AISI S100-16 (2020) w/S3-22, ACI 318-19, load combinations ASCE/SEI 7-16 §2.3.1.

## Checks

| ID | Check | Basis |
| --- | --- | --- |
| C1, C2 | Deck flexure, positive and negative | AISI F3.1, effective width App. 1 |
| C3 | Deck web shear | AISI G2.1 |
| C4, C5 | Web crippling, end and interior support | AISI G5, Table G5-5 |
| C6 | Bending and shear | AISI H2 |
| C7 | Bending and web crippling | AISI H3 |
| C8 | Deflection under wet concrete, min(Ln/180, 19 mm) | SDI §2.4.A.5.a |
| C9 | Spacing of the deck fasteners at supports ≤ 400 mm, always checked | SDI §3.1.B |
| S1 | Composite positive flexure, K·My, with the design yield stress limit | SDI App. 2, §2.1.C.2 |
| S2 | Tested shear bond (alternative to S1) | SDI App. 3 |
| S3 | Negative flexure at each interior support | ACI §22.2, §7.3.3.1 |
| S4 | One-way shear, deck plus concrete | SDI §2.4.B.9, Fig. 2-1 |
| S5, S6 | Live-load and long-term deflection | SDI §2.4.B.7, App. 5; ACI Table 24.2.2 |
| S7 | Shrinkage and temperature steel | SDI §2.4.B.15.a.1 |
| S8, S9 | Top steel minimum and spacing; topping and cover | ACI §7.6.1.1, §7.7.2.2, §7.7.2.3, Table 24.3.2; SDI §2.4.B.6.a, ACI Table 20.5.1.3.1 |
| S13 | Concentrated live load: flexure, shear, deflection | SDI §2.4.B.11.a, Eqs. 2.4.10 to 2.4.13 |
| S14 | Concentrated live load: weak-axis bending of the concrete above the deck | SDI §2.4.B.11.b; ACI §7.5, §7.6.1.1, §7.7.2.3 |
| S15 | Punching shear | SDI §2.4.B.10, Eq. 2.4.9b |

The status is OK or NG by the D/C. Unconfirmed data (K, embossments, elongation, tests, strength of materials outside the SDI limits) is listed as a design assumption and does not change the status. `INPUT_REQUIRED` never becomes a pass.

Every applicable check shows a D/C:

- No embossment data and no K: S1 uses the smallest K that Eqs. A2-10 to A2-14 give for the deck with any permitted embossment, and asks for the data.
- The page starts with an assumed embossment (type 1, ph 1.5, S 35, le 35 mm for 50 mm decks and 52.5 mm for 75 mm decks, K = 0.903). Suppliers publish the profile but no embossment dimensions, so S1 lists them as an assumption until the supplier drawing is confirmed.
- S9: topping ≥ 50 mm, cover ≥ 20 mm and bars within the concrete above the deck, the largest ratio governs, also on a simple span.
- S7: the distribution bar spacing min(5hc, 450 mm) is advice only; SDI §2.4.B.15 sets the area.
- A load factor below the LRFD value: an otherwise OK stage reads OK_LOW_FACTORS, never OK.
- Changed data after the K document, test report or embossments were confirmed: a notice on the page and in the report, the ticks stay.
- Steel that is not tension controlled (S3, S14): the D/C stays the strength ratio, with φ reduced per ACI 318-19 Table 21.2.2. At or below 1 the status is PROVISION (strength OK, code provision not met), never OK; above 1 it is NG.
- Outside a formula limit: strength of materials, see below.
- End supports (C4): the bearing length defaults to half the beam flange, for two sheets butted over one beam. This is a design assumption; SDI C-2017 §2.4.A.6 refers the bearing length to AISI S100, and AISI §G5 only sets N ≥ 19 mm. Enter the flange width in Section 06.1 for full bearing. Interior supports use the full flange.
- Support wider than the Table G5-5 limits: only N = min(210t, 3h) counts.
- Not applicable: S2 with the K method; C2, C5, C7, S3, S8 on a simple span.

## Deck profile library

`deckProfileLibrary.js`: H50W1000, H50W930, H75W900 (Trường Lộc), H75W870 (Gia Bảo) from the DXF models supplied by the project owner, and H50W1000 (Prosco) without stiffeners. Selecting a profile changes the shape only; thickness, material and slab depth stay. The DXF files are calculation models with assumed dimensions (listed per profile), so C1 and S1 carry the design basis "check against the roll-formed sheet".

- The mid-line runs from t/2 to depth − t/2. Gross area, centroid and inertia agree with the DXF values within 1% (sharp corners instead of 2 mm radii).
- Pitch per metre is the cover width divided by the ribs. The side-lap valley has its own width and no stiffener; the second sheet layer at the lap is not counted.
- Compression flange with a longitudinal stiffener at mid-width: AISI Appendix 1 §1.4.1.1, be placed at the centroid of the stiffened flange. Flat widths are taken between theoretical corners.

## Longitudinal bond and shear studs

- S2 with the K method: the bond strength is written as the Vt a uniformly loaded slab reaches at K·My (V = 4M/L, Eq. A3-2) and compared with φv = 0.75. It follows from K and is not independent test evidence. A tested Vt (Appendix 3) replaces it.
- S11 (`shearStud.js`): positive flexure with headed studs, SDI C-2017 Appendix 4 (Qn, FT, Nsu, interpolation between Mno and Mnu). Qn is also limited by Asa·Fu. S1 never counts the studs, and the overall result still needs S1.
- S12: stud detailing (SDI §A4.1, §A4.3; AISC 360 §I3.2c, §I8). Studs sit in valleys, so the entered spacing is rounded up to a multiple of the rib pitch.
- Not covered: composite beam design (stud count for the beam, AISC 360 Chapter I).

## Shored construction

`shoring.js` places one or two equally spaced shore lines in each span. The deck is then a continuous beam over supports S and shore lines T, all rigid, with up to 18 segments. C1 to C8 use these segments, the shore bearing width and the clear length between them. Above six segments the load patterns are all, none, alternate, and adjacent pairs with alternates beyond; tests compare them with every pattern for 7 to 9 spans.

- Shore reactions (factored, and unfactored from slab weight) are tabulated for the design of the shores.
- S10: shores removed at 75% of f'c, slab weight and wet-concrete live load on the permanent spans, largest of S1, S3 and S4. A part without a result gives INPUT_REQUIRED. φ follows ACI Table 21.2.2 at the early strength; §7.3.3.1 is checked in S3 with the specified f'c (ACI §26.11.2.1 asks for strength at removal).
- S6: the slab weight joins the sustained load. For constant EI, releasing the shore reactions deflects the slab as the uniform slab weight does.
- Shore settlement and shores that differ between spans are not modelled.

## Outside the SDI and AISI formula limits

`mechanicsStrength.js`. The status is OK or NG by ratio, and the method is listed as an assumption.

| Case | Strength |
| --- | --- |
| S1: f'c < 21, deck Fy < 230 MPa, topping < 50 mm, Appendix 2 geometry or embossment limits | Cracked section transformed to steel, linear stresses: φ = 0.85 at fyd (times K, at most the smallest Appendix 2 K), φ = 0.65 at 0.85 f'c. The interface shear stress is reported, and bond must be shown by test |
| S1: over-reinforced and the deck yields | Equilibrium and strain compatibility |
| S4: f'c or deck Fy below the SDI minimum | Same formula with the entered values |
| C1 to C7: outside AISI Table B4.1-1 | Same plate-buckling and G5 equations with φ at most 0.80 (§A1.2(c)) |
| C4, C5: outside Table G5-5 | Web strip of width N: eccentric compression yield or pin-ended buckling, φ 0.60 or 0.80. No load spread; Pn is capped by Eq. G5-1 evaluated with the actual input, because the strip alone exceeded it in some cases |

## What the user still has to supply

Everything the codes let us calculate is calculated. The tool asks only for facts it cannot know:

| Item | Needed for |
| --- | --- |
| Embossment type, height, lengths and spacing, or a manufacturer K with its document and profile match | S1 |
| Deck steel elongation over 50 mm | S1, S4 |
| Tested Vt and the matching of the test | S2, only with the Appendix 3 method |
| Source of an entered deck strength or shear area | the check that uses it |

Assumptions that belong on the drawings (specified f'c, deck fastening, embossment tolerance, continuous top bars) are listed as design basis. They do not change the status of a check.

## How former confirmations are now settled

| Former confirmation | Rule now applied |
| --- | --- |
| AISI Table B4.1-1 | w/t ≤ 500, h/t < 200, R/t ≤ 10, Fy < 552 MPa from the inputs. Outside: φ at most 0.80 |
| Global and distortional buckling | Fn = Fy (F2.1). F4 does not apply because each flange has a web on both sides |
| Interior support interaction (H3) | Eq. H3-1 is always checked. The exception for webs at most 254 mm apart is not used (project decision, 2026-12-31) |
| Verified fastening | Fastened coefficients only at spacing ≤ 460 mm, otherwise unfastened |
| K certificate | K from the embossment dimensions, Eqs. A2-1 to A2-14 and the minimum ps of Table A2-1 |
| Over-reinforced section | Eq. A3-6a with Eqs. A3-7 to A3-9. If the deck bottom strain exceeds Fy/Es, strain compatibility gives the strength |
| Neutral axis below the topping | ycc limited to the concrete above the deck, Eq. A5-1 |
| Top bar continuity and anchorage | Bars assumed continuous; ld and lap length calculated (ACI 318-19 §25.4.2.3, §25.5.2) |
| f'c below 21 MPa, deck Fy below 230 MPa | Strength of materials, listed as an assumption |

## Concentrated construction load (C-POINT)

- Combination (SDI §2.4.A.2.b, Eq. 2.4.5): 1.6 wet concrete + 1.2 deck and mesh + 1.4 P. P replaces the uniform 0.96 kN/m² placement load and is not added to it. Default P = 2.19 kN per 1 m width (150 lb/ft). P and its factor are editable.
- P is placed at every 1/20 of each span, including just beside both supports, and combined with every wet-concrete span pattern. The results enter C1 to C7. C8 uses the unfactored slab weight only and does not change.
- P just beside a support adds its full value to that reaction. C4, C5 and C7 still use one-flange loading there.
- P = 0 removes the combination and raises the low-load warning.
- Case names such as `C-POINT:P06@L3:0.55` mean load pattern 6 with P at 0.55L of span 3.
- Checked against closed-form beam results and an independent three-moment solution in `constructionPointLoad.test.js`.

## Check against the SDI C-2017 text

Source: ANSI/SDI C-2017 PDF supplied by the project owner, SHA-256 `43eec9668cad99d419da909107a544b0890c95acb2cd03666ac75743c3d3d94c`. The file is copyrighted and is not in this repository. Printed pages are given; the PDF page is one higher.

| Item | Clause, page | Result |
| --- | --- | --- |
| LRFD construction combinations; 0.96 and 2.40 kN/m²; 2.19 kN per 1 m; factor 1.4 | §2.4.A.2, p. 7-8 | Same as before |
| Load placement and 1 to 3 span coefficients | App. 1, p. 24 | Same as before, tested against the beam solver |
| Deck deflection limit and load | §2.4.A.5.a, p. 9 | Same as before |
| f'c 21 to 42 MPa | §2.1.D.2, p. 5 | Same as before |
| Yield stress of the deck as reinforcement | §2.1.C.2, p. 5 | Added: 345 MPa limit, 0.75Fy for low elongation, 230 MPa minimum |
| One-way shear equation, φ values and upper limit | §2.4.B.9, p. 12 | Same as before |
| λ = 0.75 up to 2100 kg/m³ | §2.4.B.9, p. 12 | Changed: taken from the concrete unit weight, was always 1.0 |
| Shear area Ac | Fig. 2-1, p. 13 | Changed: full figure area, was the narrowest rib strip |
| Topping, creep factors, temperature steel | §2.4.B.6.a, §2.4.B.7.b, §2.4.B.15.a.1, p. 11, 19 | Same as before |
| K·My, φ = 0.85, reinforcement ratio limits | App. 2, p. 27-30 | Same as before |
| Web angle 55° to 90°, deck depth up to 3 in. | App. 2, p. 27 | Added as a stop for the K method |
| Shear bond φ = 0.75 and φMy | App. 3, p. 31-33 | Same as before |
| Uncracked inertia | App. 5, p. 43 | Changed: average rib width as in Eqs. A5-3 and A5-4, 1 to 2 % stiffer than the previous trapezoid |
| Concrete modulus for lightweight concrete | App. 5, p. 42 | Added |

The hand calculations are in `sdiC2017Clauses.test.js` and `sdiAutomaticChecks.test.js`.

## Independent check, 2027-01-01

A separate script without shared code (three-moment equation, own effective-width iteration, code equations typed again) was compared with C1 to C8, S1, S3 to S6 and S11 for the five library profiles, six equal and three unequal spans. For equal spans demand and capacity agree within 0.2 %. For unequal spans C3 and C4 of the page are up to 2.3 % higher, because the page also places the construction point load just inside the last support. `tests/independentReference.test.js` keeps the reference numbers of two profiles. S2, S7 to S10 and S12 were read against the standards, not recalculated.

Two corrections came out of it:

- AISI G2 and G5 define h as the flat portion of the web. The page used the slanted length including the bends, which gave 1 % to 4 % too much shear strength (C3, C6 and the deck part of S4). Web crippling changes by less than 1 %. The strip model outside Table G5-5 keeps the full length, which is on the safe side.
- S8 now includes the crack-control spacing of ACI 318-19 Table 24.3.2 with fs = 2/3 fy.

Inside the SDI limits S1 is also checked with the elastic stresses of the cracked section (deck soffit at fyd, slab surface at 0.85f'c, φ 0.85 and 0.65) and the smaller strength counts. The concrete stress can govern for thin slabs with thick deck.

## Concentrated load in service

`concentratedLoad.js`. Inputs in 06.2.4: P, loaded area b2 × b3, rigid topping, level of the distribution bars.

- P replaces the uniform live load (ASCE 7-16 §4.3, §4.4) and takes the live-load factor. The factored dead load stays on all spans. The preset is the office value of Table 4.3-1, 8.90 kN on 762 × 762 mm; storage and rack posts need the real load and base plate.
- P moves in steps of L/20 over each span as a line load P/be. The capacities are those of S1, S3 and S4 (and S2 with a tested bond). Studs (S11) are not counted.
- The limit 106.8 tc/h of the effective width is in inches (8.9 ft), so the code uses 106.8 × 25.4 mm. The standard prints it without a unit.
- S14 takes ACI Chapter 7 literally, so the bars across the ribs also need 0.0018 × 1000 × tc and the spacing min(3tc, 450). With 110 mm of concrete D6a200 is not enough, therefore the page now starts with D8a200. Only the distribution bars count. Their default level is directly under the top bars, which is on the safe side; SDI Figure 2-2 draws them near the deck.
- Tests compare the actions with a separate three-moment calculation.

## Assumptions to review

- The deck elongation over 50 mm is not on the drawings. Until it is confirmed, S1 and S4 assume at least 10 % and list it. Below 10 %, the design yield stress becomes min(345, 0.75Fy).
- Figure 2-1 gives no dimension for the upper sides of the shear block. They are drawn as the continuation of the deck web, and the code follows that.
- SDI C-2017 refers to AISI S100-16 and ACI 318-14. This module uses S100-16 with supplement S3-22 for AISI G2 (lower web shear strength) and ACI 318-19, as chosen for the project.
- Service stiffness is the average of cracked and uncracked inertia. The long-term factor defaults to 2.0.
- A section that is not tension-controlled does not comply with ACI 318-19 §7.3.3.1, even when its strength is sufficient.
- F2.1 is applied without a lateral-torsional check because the deck bends about the axis parallel to its flanges.
- The SI constants of the development length equation (2.1, 1.7, 1.4, 1.1) follow ACI 318M-19 and were not checked against a copy of that edition.

## Not checked

Line loads, moving loads and groups of concentrated loads with overlapping effective widths. Diaphragm action, pour sequence, ponding, uplift fastening, fire, vibration and crack width. The report lists these.

## Code

- `deckslab/deckCompleteChecks.js`: all rows. `deckslab/deckServiceStiffness.js`: stiffness and deflection.
- `deckslab/deckCalculationReport.js`: report blocks and standalone A4 HTML. It reads results and does not recalculate them. The M and V diagrams carry the envelope extremes at every support and span.
- `deckslab/deckReportText.js` and `deckslab/deckMessages.js`: Vietnamese and English wording. Engine codes and engine messages stay in English.
- `components/DeckCalculationReport.vue`: preview, print or save as PDF, HTML download.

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
| C8 | Deflection under wet concrete, min(Ln/180, 19 mm) | SDI §2.4.A |
| S1 | Composite positive flexure, K·My | SDI App. 2 |
| S2 | Tested shear bond (alternative to S1) | SDI App. 3 |
| S3 | Negative flexure at each interior support | ACI §22.2, §7.3.3.1 |
| S4 | One-way shear, deck plus concrete | SDI §2.4.B.9 |
| S5, S6 | Live-load and long-term deflection | SDI App. 5, ACI §24.2 |
| S7 | Shrinkage and temperature steel | SDI §2.4.B.15.a.1 |
| S8, S9 | Top steel minimum and spacing; topping and cover | ACI §7.6.1.1, §7.7.2.3, Table 20.5.1.3.1 |

`OK_CONDITIONAL` means the D/C is at most 1 but named confirmations are still open. `INPUT_REQUIRED` never becomes a pass.

## Concentrated construction load (C-POINT)

- Combination: 1.6 wet concrete + 1.2 deck and mesh + 1.4 P. P replaces the uniform 0.96 kN/m² placement load and is not added to it. Default P = 2.19 kN per 1 m width (150 lb/ft). P and its factor are editable.
- P is placed at every 1/20 of each span, including just beside both supports, and combined with every wet-concrete span pattern. The results enter C1 to C7. C8 uses the unfactored slab weight only and does not change.
- P just beside a support adds its full value to that reaction. C4, C5 and C7 still use one-flange loading there.
- P = 0 removes the combination and raises the low-load warning.
- Case names such as `C-POINT:P06@L3:0.55` mean load pattern 6 with P at 0.55L of span 3.
- Checked against closed-form beam results and an independent three-moment solution in `constructionPointLoad.test.js`.

## Assumptions to review

- The SDI C-2017 text was not available during this work. Clause numbers and the shear area Ac (Figure 2-1) come from published secondary sources. The value 150 lb/ft, its factor 1.4 and its clause also come from an indirect source, and the report says so. Verify them against the standard before relying on S4, S7, C8 and C-POINT.
- A blank Ac uses the narrowest vertical concrete strip of each rib, which is conservative.
- AISI G2 follows supplement S3-22. Confirm that the project accepts this supplement.
- Service stiffness is the average of cracked and uncracked inertia. The long-term factor defaults to 2.0.
- A section that is not tension-controlled fails S3. Over-reinforced composite sections are not calculated.
- The ACI concrete-only shear value in Section 06.2 is a cross-check and is not part of the D/C table.

## Not checked

Concentrated and line loads in service. Diaphragm action, punching, pour sequence, ponding, uplift fastening, fire, vibration and crack width. The report lists these.

## Code

- `deckslab/deckCompleteChecks.js`: all rows. `deckslab/deckServiceStiffness.js`: stiffness and deflection.
- `deckslab/deckCalculationReport.js`: report blocks and standalone A4 HTML. It reads results and does not recalculate them.
- `deckslab/deckReportText.js` and `deckslab/deckMessages.js`: Vietnamese and English wording. Engine codes and engine messages stay in English.
- `components/DeckCalculationReport.vue`: preview, print or save as PDF, HTML download.

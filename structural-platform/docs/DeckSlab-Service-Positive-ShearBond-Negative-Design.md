# DeckSlab — SDI Service positive bending, tested shear bond and individual support negative moment

**Scope:** ANSI/SDI C-2017 Appendix 2 (prequalified method), Appendix 3 (tested shear bond method) and ACI 318-19 support reinforcement; LRFD only.

## Critical engineering rules
1. Prequalified Appendix 2 and Tested Shear Bond Appendix 3 are **alternative** positive-flexure design methods, not resistances to add together. Never supply an untested K value as automatically qualified.
2. Before under-reinforced flexure formulas, classify `c/d=AsFy/(.85 f'c d b β1)` and `(c/d)b=.003 (h-dd)/[(Fy/Es+.003)d]`. Refuse under-reinforced equations for over-reinforced decks, which require the separate SDI concrete-controlled method. Require 50-mm concrete topping and qualified dimensions.
3. Appendix 2: `Mno=K My` (A2-8), `My=Fy Icr/(h-ycc)`, `φs=.85` (A2-16). Input K and exact embossment profile qualification, report/source. The existing cracked-section routine requires compression NA inside solid topping.
4. Appendix 3 tested shear bond: `Vr=.75 Vt` (A3-1a), Vt from SDI T-CD full-scale testing for the actual profiled sheet, material, shear span/loading and end anchorage. Under-reinforced positive flexure `Mr=.85 My` (A3-5a) must ALSO be checked. Test-qualified Vt is nominal; do not multiply φ twice. Eq A3-2 is a special uniform-load span relation; envelope `Vu/Vr` here is marked a conservative preliminary screen, requiring shear-span and load distribution verification for continuous spans.
5. Negative moment: calculate the LRFD hogging demand **at each interior support** using all uniform load-pattern combinations (from simultaneous beam case states), rather than assigning one global negative moment to every support. Independent user-entered top reinforcement designation `D10A200`, continuity and anchorage confirmation at each support; ACI Whitney stress block positive confirmation only when the section is tension-controlled. The support cannot pass if its own upper steel or anchorage is missing.
6. Output is a strength-subset screen and **never** a full slab Design PASS. Still required for a final D/C: SDI one-way shear, ACI/SDI punching if applicable, effective stiffness and service deflection, construction load staging, deck/embossment test/certificates, full reinforcement detailing and exact ASCE combinations.

## References
- ANSI/SDI C-2017 Appendix 2 Eqs A2-5, A2-6, A2-8, A2-16; Appendix 3 Eqs A3-1a, A3-2, A3-3/4, A3-5a: https://studylib.net/doc/28510486/ansi-sdi-c-2017-standard-for-composite-steel-deck-s...
- SDI FDDM2 chapter 2.3 prequalified vs tested shear bond methods: https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf
- SDI / ACI 318 continuous deck negative moment and top steel detailing: https://www.structuremag.org/article/composite-steel-deck-slabs-with-supplemental-reinforcing-bars/

## Implementation
- `compositeServiceDesign.js`: alternative path classification/strength, qualified Vt, support-specific hogging demands, screened governing D/C.
- `DeckAutomaticResistancePanel.vue`: method dropdown, qualified test report and matching-condition fields, table of positive and bond ratios, top reinforcement per internal support (S2...), and sub-summary.
- `compositeServiceDesign.test.js`: independent algebra/reference checks, missing-data gates, per-support/nonconcurrent combinations and final approval false.

**Known limitation:** H50W1000 trapezoid and embossments are provisional. Geometry is insufficient to authorize SDI qualification. Tests verify algorithms and safety gates, not manufacturer's profile-specific material/resistance certificates.

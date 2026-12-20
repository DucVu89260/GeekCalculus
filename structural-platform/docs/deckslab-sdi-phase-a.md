# DeckSlab — SDI Phase A (under verification)

## Scope
Steel Design → Component → DeckSlab. Standalone one-metre-wide, simply supported, one-way deck/slab strip; no SAP2000 API and no steel-beam composite action.

The phases are mechanically distinct:

1. **Construction** — bare steel deck as permanent form for wet concrete, deck dead load and separate construction uniformly distributed / midspan point load alternatives. Check maximum moment, shear and wet-concrete dead-load deflection. A designer must provide verified deck resistance and effective inertia based on manufacturer/SDI data, including profile and supports.
2. **Service** — composite steel deck-slab bending and shear demand, and approximate elastic live-load deflection. Designer-provided, method-specific verified slab moment/shear resistance and cracked effective stiffness are mandatory for the corresponding check to pass. Composite deck-slab is *not* composite beam action; decking cannot be automatically treated as reinforcing without validated shear bond and mechanical interlock.

## Input units
- Length L: m; slab/deck depths: mm.
- Concrete unit weight: kN/m³.
- Concrete volume factor: concrete volume divided by uniform full-depth rectangular prism volume. Must be derived from a profile's geometric area, not guessed.
- Deck dead weight / uniform construction loading / service superimposed dead and live: kN/m².
- Construction point load: kN on the 1 m design strip at midspan; confirm actual load distribution/effective width for site conditions.
- E: MPa; effective inertia: cm⁴/m.
- Moment/shear capacity: kN·m/m and kN/m respectively. Input must match ASD or LRFD mode.

## Current formulas
Uniform beam: M=qL²/8; V=qL/2; delta=5wL⁴/(384EI).
Central point alternative: M=qD L²/8+PL/4; V=qD L/2+P/2.
LRFD construction preliminary: uniform 1.6Dwet+1.2Ddeck+1.4Lc; concentrated 1.6Dwet+1.2Ddeck+1.4Pc. ASD: Dwet+Ddeck+Lc OR Dwet+Ddeck+Pc.
Service LRFD: 1.2D+1.6L; ASD: D+L.
Form-deck dead-load deflection comparison: min(L/180,19mm); service live deflection limit L/n is user supplied, default L/360 for illustration **not an automatic SDI universal limit**.

## Status / exclusions
A missing or nonpositive verified resistance/stiffness returns REVIEW_REQUIRED. Passing available numeric checks only means PRELIMINARY_PASS, not a complete structural design.

**Still excluded:** 2+ span continuity, lateral stability and panel bracing, construction point-load footprint/distribution, web crippling/bearing, ponding, temporary shores and staged load transfer, cross-rib load distribution, negative moment reinforcement, cracked section design, shear-bond qualification, punching and line loads, support/edge connection, diaphragm, fire and vibration, flexural cracking, sustained load/creep and shrinkage, construction equipment and placing sequence, ASCE 7 full load combinations.

## Normative references for further implementation
- ANSI/SDI SD-2022 with Supplement 1 (2026), Steel Deck Institute: https://sdi.org/publications/publications/sdi-standards/ansi-sdi-sd-2022-standard-for-steel-deck-w-s1/
- ANSI/SDI AISI S100-2024, cold-formed steel member strength: https://sdi.org/resources/news-and-blog/steel-deck-institute-announces-new-edition-of-aisi-s100-standard-for-cold-formed-steel/
- ANSI/SDI T-CD-2022, composite deck-slab tests: https://sdi.org/publications/publications/misc-publications/ansi-sdi-t-cd-2022-test-standard-for-composite-steel-deck-slabs/
- SDI Floor Deck Design Manual 2 (2020) for worked examples.
- ACI 318 (concrete/rebar alternate design) and ASCE 7 (actions) in editions adopted by governing building code.

**Do not use software output as a finalized structural approval until a specific deck profile, section property/capacity tables, local code adoption, and tests have been independently validated.**

Run tests from repository root:
`node --test frontend/vue/src/deckslab/tests/calculateDeckSlab.test.js`

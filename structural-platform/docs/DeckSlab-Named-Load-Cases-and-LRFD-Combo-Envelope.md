# DeckSlab 05 — named Load Cases vs LRFD Combination Envelope

## Why changed
Previous UI used Pattern 01…Pattern 64 names for **factored per-span loading masks** and called that list "load cases." This conflated individual physical load cases, LRFD combination templates, and partial-span loading patterns. It also only enveloped the currently chosen wet/bare (Construction) or 1.2D+1.6L (Service) template and therefore did not compare their alternatives.

## A — Independent unfactored Load Cases (1 m strip)
Each entry solves a standalone full-span uniform action (unfactored), with M/V diagrams and exact extrema:
- Construction: `D` (deck + wet concrete + mesh), `L_CONST`, `L_PREPOUR`, `E_CONST`, `D_CONST`.
- Service: `D` (deck + cured concrete + mesh), `COL`, `SDL`, `MELL`.
- `D` in Construction represents wet-concrete self-weight; for the bare-deck LRFD alternative, **only D_deck** is included.
- No CONCEN point/line calculation. Loads are additive in linear elastic analysis but this list **does not** mean all nominal loads are simultaneous.

## B — Factored LRFD Combination Envelope

Construction (ANSI/SDI C-2017 §2.4):
- `C-WET` wet concrete: `1.6 D_wet + 1.2 D_deck + 1.4 L_CONST`, plus explicit project mesh/equipment/extra-dead factors.
- `C-BARE` pre-pour platform: `1.2 D_deck + 1.4 L_PREPOUR`, plus explicit project extras.
- **Not calculated:** `1.6 D_wet + 1.2 D_deck + 1.4 P_CONST` concentrated alternative (point solver pending). No full SDI pour sequence, ponding, shoring or heavy equipment placement distribution. Consequently, calculated Construction envelope is **not the complete SDI code envelope**.

Service (ASCE 7-16 §2.3.1, gravity subset):
- `S-D`: `1.4 (D+COL+SDL)`.
- `S-DL`: `1.2 (D+COL+SDL) + 1.6 MELL`, with configurable stage factor inputs.
- ASCE 7-16 other LRFD combinations (wind/seismic, roof/snow/rain effects, etc.) and load-pattern applicability rules are not part of this DeckSlab subset.

For each of these four templates, enumerate ON/OFF placement of the relevant span-variable load family up to 6 spans. Permanent actions are present on all spans. M/V envelope is determined across **both templates in the stage** and all their patterns. `S-D` has only one case. Expected counts with nonzero variable components:
- Construction 1..6 spans: 4,8,16,32,64,128 (2 templates × 2^n).
- Service 1..6 spans: 3,5,9,17,33,65 (1+2^n).

The envelope identifies `Mmax,Mmin,Vmax,Vmin,|V|max`, signed values, global station, span, named governing combination and active-span pattern for each extreme; the UI renders a filled M/V envelope and a selectable individual factored combo/pattern M/V diagram.

Note: wet-concrete and construction live load pattern together in existing solver. This is an approximation of sequential construction, **not** a verified staging procedure; the 2^n masks alone do not satisfy all construction placement rules.

## Sources / code verification
- ANSI/SDI C-2017 §2.4, three construction LRFD design alternatives: https://sdi.org/publications/publications/misc-publications/ansi-sdi-c-2017-standard-for-composite-steel-floor-deck-slabs/
- SDI FDDM2: https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf
- ASCE 7-16 §2.3.1 basic strength load combinations: https://help.idecad.com/ideCAD/load-combination-and-strength-design
- Published explanation and formulas for SDI construction design: https://pmc.ncbi.nlm.nih.gov/articles/PMC10056878/

## Test gates
`namedLoadCombos.test.js` verifies names, numeric load partitioning, combinations, 1..6-span equilibrium, origin of governing extreme, and dead-dominant example where `1.4D` governs. Existing stiffness solver and contour-drawing component are unchanged.

Capacity screening remains limited to qualified user-provided resistance values. It is not code-level design approval; absent qualifying resistance or unimplemented limit states mean `REVIEW_REQUIRED`.

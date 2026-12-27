# DeckSlab — two-column stage loads and in-place explanations

## 04 — Static side-by-side Construction / Service inputs

- **Calculated D** remains one common read-only decomposition (deck steel, concrete, mesh, total) across both stages; it is not duplicated inside each column.
- **Left column (Construction)**: L_CONST (wet concrete, 20 psf), L_PREPOUR (bare deck, 50 psf), E_CONST (construction equipment), D_CONST (additional construction-only dead). The internal model keeps the existing `otherDead` key to avoid changing stored JSON compatibility.
- **Right column (Service)**: COL (suspended MEP/ceiling dead), SDL (finishes / misc superimposed dead; internally `otherDead`), MELL (floor occupancy live).
- **CONCEN point / line** is hidden from both active input columns, no entry or load-case choice, marked reserved pending position, footprint, distribution method, and solver. Existing internal `point` and `line` fields remain for backwards compatibility; currently defaults are inactive except the previously documented construction alternative, which is *not added* to the active uniform solver.
- Load inputs are directly bound to `stages.construction` and `stages.service`; the independent 05.1/05.2 solver uses the same original stage assembler. No new load combinations or engineering resistances are claimed.
- **Load Explanations** uses HTML `details` closed by default, immediately under Section 04; expanded content has Construction explanations on the left and Service explanations on the right, stacking vertically at narrow viewport width.
- Construction explanations cite SDI FDDM2 §2.1 and ANSI/SDI C-2017 §2.4; user-entered equipment load may replace rather than add to a generic minimum depending on the actual placing method. The standard 20 psf and 50 psf construction cases are alternatives.
- Service COL and SDL are both permanent (dead) loads but classified by physical origin, avoiding double-entry. Floor live MELL is separately classified per building use.

**Limits**: Nominal 20/50 psf are preliminary default minimums, not universal maximums or complete ASCE 7 combinations. No CONCEN solver. Elastic M/V remains preliminary until SDI/AISI verified capacities and proper construction load patterns are implemented.

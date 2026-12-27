# DeckSlab Phase-specific load schema — UI revision

## 04 — Separate input forms, separate state
**Construction**: D (auto/read-only), L_CONST 0.960 kN/m² (wet concrete), L_PREPOUR 2.400 kN/m² (bare sheet), E_CONST equipment manual, D_EXTRA construction-only dead manual, CONCEN point 2.190 kN / 1 m deck strip as a separate SDI alternative, and project line action manual.

**Service**: D (auto/read-only), COL suspended permanent load, D_EXTRA service-only permanent load, MELL floor live load, and project-specific point/line actions. No L_CONST, L_PREPOUR or E_CONST are present in the service form. No COL or MELL fields in construction.

Reference context **ANSI/SDI C-2017 §2.4**, **Appendix 1 Figure 1** (sequential wet-concrete placement / construction action diagrams), **Figure 2** (support reactions), and **SDI FDDM2 §2.1** / **§4.9**. Source UI notes are displayed alongside the construction inputs; FDDM2 reference links open the publication. The 20 psf/50 psf/150 lb/ft actions are alternative design situations, not simultaneous actions. Larger operations and power equipment demand project-specific loads. These are not complete SDI factored action combinations.

## 05 — Solver outputs
- **05.1 Construction Stage**: selectable (wet concrete+D+construction live/related actions), (bare sheet+pre-pour live/related actions), (D alone), or (point alternative, unsupported until implemented). Bare excludes wet concrete/mesh.
- **05.2 Service Stage**: selectable (D+COL+D_EXTRA+MELL), (D+COL+D_EXTRA), or (MELL only).
- Each stage retains independent case selector. Both show their own solver results, exact signed M/V extrema and hoverable filled M/V charts.
- `stageLoadCases.js` is the single pure assembly function for 05.1 and 05.2. `stageLoadCases.test.js` checks disjoint fields, stage-specific actions and alternative cases.
- Unimplemented point/line load analysis is reported as NOT_APPLICABLE. The default construction point load is a separate alternative and is not silently added to the wet-concrete uniform case.
- Current solver is full-span uniform vertical load, **unfactored preliminary elastic analysis**. It does not generate the full SDI sequential construction load envelope, ASCE 7 combinations, service patterned live loads or D/C.

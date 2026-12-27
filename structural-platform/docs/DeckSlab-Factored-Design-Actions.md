# DeckSlab 05.1/05.2 — Single factored design-action templates (LRFD)

**Status:** factored *demand* implementation; not design *capacity* nor full ASCE 7/SDI load-combination enumeration.

## Code basis

- ANSI/SDI C-2017 §2.4, construction stage:
  - **Wet placement**: `q_u = 1.6 D_concrete + 1.2 D_steel_deck + 1.4 L_CONST`. The engine explicitly exposes the assumed mesh/reinforcement, added construction dead and equipment factors separately.
  - **Bare steel deck**: `q_u = 1.2 D_steel_deck + 1.4 L_PREPOUR`, with user-adjustable additions for construction dead and equipment.
  - Concentrated 150 lb/ft alternative, construction sequencing, temporary shoring and ponding are **not yet analyzed**.
  - FDDM2: https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf
  - Independent published research listing C-2017 §2.4 equations: https://pmc.ncbi.nlm.nih.gov/articles/PMC10056878/
- ASCE 7-16 §2.3.1, service gravity subset:
  - **Full typical floor**: `q_u = 1.2 (D_deck + D_concrete + D_mesh + COL + SDL) + 1.6 MELL`.
  - This is the common `1.2D + 1.6L` **gravity template only**, not the entire code load combination set or a patterned floor-live envelope.
  - Source: https://shop.iccsafe.org/media/wysiwyg/material/4034S18-Sample.pdf
- Factors in the UI are **editable** and the default factor assumptions are explicit. In particular, `E_CONST` equipment defaults to factor 1.4, and `D_MESH` defaults to factor 1.2; the actual equipment load category, delivery method and construction load nature must be checked. For a real project, a designer shall verify applicability of all selected factors against the governing edition and construction operations.

## 05.1 and 05.2 interface workflow

- Both independent stages have an editable **LRFD load factor** grid.
- For selected stage case, the factor engine returns nominal/factored contributions and `q_nom`, `q_u` (kN/m²).
- The Stiffness solver calculates `M_u, V_u, N_u` and support reactions from **factored uniform loads** on the current 1–6 spans.
- The primary table, force extrema and interactive diagrams display factored actions; a collapsed **Nominal (unfactored) comparison** contains the old unfactored M/V output.
- The JSON export includes both sets of factor inputs, each selected stage analysis case and factored results.
- There is no individual load-combination manager at this point. Wet/bare Construction cases remain separate alternatives because the relevant SDI factors and active construction loads differ.
- With a 1 m design strip, a surface load in kN/m² produces the same numerical line load in kN/m. The solver returns kN and kN·m per strip. Signed moment/shear extrema remain analytical.

## Acceptance example

Steel deck 0.082, fresh concrete 2.520, mesh 0.052 kN/m²; construction live 0.960 kN/m²:

`q_u,wet = 1.2×0.082 + 1.6×2.520 + 1.2×0.052 + 1.4×0.960 = 5.537 kN/m²`.

Service: D total=2.654 kN/m², COL=1.000, SDL=0, MELL=3.000:

`q_u,service = 1.2×(2.654 + 1.000) + 1.6×3.000 = 9.185 kN/m²` (rounded to 3 decimals).

On a 2.5 m simple span, `M_u=q_u L²/8`, `V_u=q_u L/2`.

**Release gates:** no design D/C until positive/negative effective section strength, wet concrete ponding, stage chronology, shoring, line/point forces and service composite slab capacity are fully verified. In particular, this module does not yet verify FDDM2/SDI capacities or code-compliant strength across all governing load cases.

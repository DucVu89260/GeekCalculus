# Loading / s2k generator

Route `#/modules/loads/s2k` (`loads/combo` still opens it). Writes the .s2k text file of a **new** SAP2000 model: load patterns with
their static cases, load combinations, materials and prismatic frame sections. It does not draw members, assign loads or read a model.

## Code

- `structural-platform/s2k/patterns.mjs`: standard pattern names and the ASCE 7 load each stands for.
- `combos.mjs`: combinations. `properties.mjs`: materials, six shapes, designations pasted from Excel. `writer.mjs`: checks and file.
- `src/s2k/model.js`: state of the page, old files, saved sets. `components/S2k*.vue`: the page.
- Tests: `structural-platform/s2k/tests`, `tests/s2k-model.test.js`, `structural-platform/tests/s2k-generator-smoke.cjs`.

## Load patterns

D (self weight 1), RDL, MEDL, MELL, COL or COL-1, COL-2…, COL-S, LR or LR-1, LR-2…, WX1+ … WY4-, EQX+ … EQY-, and per crane A, B, C…:
CRV-A-L/R, CRH-A-L/R, CRLG-A-L/R (L, R: side of the largest wheel load). Parts of COL act together; parts of LR are taken alone and
all together. SAP2000 has no crane pattern type in its API, so cranes are Live.

## Combinations

| Edition | Sources |
| --- | --- |
| 7-10 | 2.3.2, 2.4.1, 12.4.2.3, 12.4.3.2, read in the original. 2.4.1 combination 6b with 0.105 S_DS in 12.4.2.3 (one place prints 0.10) |
| 7-22 | 2.3.1 (1a to 5a), 2.3.6, 2.4.1 (1a to 7a), 2.4.5, 12.4.2, 12.4.3, read in the original |
| 7-16 | 2.3.1, 2.3.6, 2.4.1, 2.4.5 from secondary sources. **Not checked against the original**; the page says so |

Choices that the standard leaves to the engineer, with the default in brackets: factor of L (1.0), hanging loads in uplift (with and
without), one or two cranes (both; two cranes: full vertical load, half of the lateral force each), CRH with CRLG (not together), cranes
in an earthquake (vertical only), companion live loads absent (off), 100 % + 30 % (off). Cranes count as live load L.

Manual and edited combinations stay when the others are made again. At most 15,000 combinations are made at once.

## Storage

The page keeps its state in the browser (`geekcalculus-s2k-<user>`). On request it saves a JSON file, or the account's one workspace:
`GET` and `PUT /api/v1/combo-generator/workspace` (`ComboGeneratorWorkspaceController`, test `ComboGeneratorWorkspaceTest`). A key needs
a validation rule there, otherwise it is dropped. No account storage on GitHub Pages.

Files of the earlier Combo generator open unchanged. That page stays at `public/combo-generator-v5.html`, without account storage.

## SAP2000 26.2.0

Table and field names follow a file SAP2000 wrote itself. Four files (up to 2,768 combinations, names up to 116 characters) were imported
through the API: every pattern, case, combination, factor, material and section came back equal, no DEAD pattern was added, and a 6 m beam
gave the hand-calculated moments in all combinations. SAP2000 works out the section properties from the dimensions.

- `Grade` must be written, otherwise SAP2000 assigns one of its own.
- `Provision` in `PREFERENCES - STEEL DESIGN - …` must be written, otherwise ASD combinations are checked against LRFD strengths.
  Read back for 360-10, -16 and -22 with LRFD and ASD. Snow factors were not part of any import.
- SAP2000 adds its own DSTL combinations when the steel design runs. No text field turns this off; the page tells the user how.
- The other design preferences (frame type, SDC, S_DS, R) stay SAP2000 defaults.

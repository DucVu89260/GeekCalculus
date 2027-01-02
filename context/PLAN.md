# Repository implementation plan

## s2k generator
New SAP2000 model as an .s2k file: load patterns, ASCE 7-10/16/22 combinations, materials and prismatic sections, in `structural-platform/s2k`; page `loads/s2k`, guide `frontend/vue/COMBO-GENERATOR.md`. Done and imported into SAP2000 26.2.0. Open: check the 7-16 factors against the original standard (7-22 is done); confirm the rules for two cranes and for cranes in an earthquake.

## Material library
Seeded standard materials (steel, bolts, chemical anchors, electrodes, concrete, rebar) with Vietnamese equivalents, edited by administrators only. Done: generator, seeder, backup and restore, admin page, browser demo, and the calculators: connections, CFS, Deck Slab, I/H, hollow and open sections and the crane beam take their grades from it (`structural-platform/materials/library.mjs`). SAP2000 pages take the material from the model.

## Steel connection modules · AISC 360-10
Shared engine (bolt groups, weld groups, plate limit states, J10) and calculators in `structural-platform/steel-connections/engine` and `/modules`; one page, `steel/connection/<id>`. Done: bolt and weld groups, simple shear, flange plate and direct welded moment connections, splices, column bases and anchors, bracing gussets, HSS (Chapter K), RBS and WUF-W, brackets, hangers, purlin cleats, H section and grade library, automatic sizing. Next: combined shear and moment design of one joint, import of end forces, several joints in one report. AISC 360-16/22 exist in the engine and are not shown. Anchors are compared with the original ACI 318-19 Chapter 17. Sources and open items: `structural-platform/steel-connections/CLAUSES-ENGINE.md`. 3D view (drag to turn, also in the report) for all types: `modules/models3d.mjs` and `modules/models3d-more.mjs`. 2027-01-01: the 17 remaining types were added, each in its own file with a `model3d` export; `anchor_channel`, `slotted_web` and `special_moment_system` are proprietary and have status `not_supported`. Next also: H4 (net section under M and N) in the older bolted flange plate and splice, and chapters 5 and 8 of `modules/seismic.mjs` against the AISC 358-16 document. Done 2027-01-01: library choices stay visible, saved and reported in every type, with a thickness-band hint. Next: section lists for angles and HSS.

Simple base: 4, 6, 8 bolts between the flanges and pedestal bars and ties done, with ties as anchor reinforcement in shear and the strength of the pedestal section. The top of the longitudinal bars can be two facing L bars joined into a U beside the anchors, counted in shear with the ties. Every bar and tie leg is explained on the page and in the report (formula, numbers, source); the other bases still take an entered area of anchor reinforcement.

## Extended end-plate moment connection · AISC Design Guide 39
Beam to column flange, types 4E, 4ES and 8ES, LRFD and ASD, in `structural-platform/steel-connections/`; page `steel/end-plate`. Sources, checks and open items: `structural-platform/steel-connections/CLAUSES.md`. Next: import of end forces from SAP2000, multiple row (MRE) and flush types. Not covered: seismic prequalification, fatigue, slip-critical joints, inclined plates.

## CFS Design · own AISI calculation core
Compute C, Z and BOX flexural members in `structural-platform/cold-formed/` to AISI S100-16 with S1-18, LRFD and ASD. This replaces the engine role of CFS 11 in `CFS-11.0.2-INTEGRATION-PLAN.md`; CFS output is used only for comparison. Schemes: simple, continuous, continuous with laps. Clause register and open items: `structural-platform/cold-formed/CLAUSES.md`. Order: core and tests, beam checks, comparison with CFS, section library and beam page in CFS Design, VI/EN report, lightest section and lap search, `.cfsa` import and saved projects. Checks that cannot be computed keep the verdict INCOMPLETE. Not covered: axial force, biaxial bending, torsion, holes, inelastic reserve. No project models or reports in Git.

## CSI-04 — SAP2000 V2 · LRFD/ASD recognition and force extraction · 2026-12-29

Status: steps 1-4 implemented on feat/sap2000-lrfd-asd-recognition. Step 5 passed on SAP2000 26.2.0 with a synthetic model; review on a real project model by the engineer is still open. Part 1 of two; Part 2 (IDEA StatiCa) consumes its member-end output.

Scope: the user picks LRFD or ASD; the connector classifies every SAP2000 combination, preselects the matching ones and extracts their forces. Read-only: no analysis, design run or model edits. Out of scope: creating combinations, IDEA StatiCa transfer, resistance rules.

Existing surface: V2 already reads combo type/components, load-case loads, `DesignSteel.GetComboStrength`/`GetComboDeflection`, AISC 360-10 provision (item 3: 1=LRFD, 2=ASD) and full signed P/V2/V3/T/M2/M3 rows. Missing: classification, load pattern types in the catalog, nonlinear initial cases, combo notes, a method filter. The design dialog takes its method from the SAP preference without checking the extracted combinations.

Recognition contract:
- Resolve effective factors per load pattern: multiply factors through nested combos and through linear/nonlinear static case loads, and follow nonlinear initial cases. A Direct Analysis case at combo factor 1.0 must not read as ASD.
- Match the whole factor set, by load pattern type, against ASCE 7-10 2.3.2 (LRFD, printed p. 7) or 2.4.1 (ASD, p. 8), and the 7-16 and 7-22 sets. Source: PDF SHA-256 ae2997f7a31975965b33065ba54acbf4da441f4f821b2a97372d67c2bd1ca248, physical pages 50-51. Account for SDS, rho and Omega0 (section 12.4) before judging seismic sets.
- Names, notes, SAP design-combo lists and the design provision are supporting evidence, never sole proof.
- Result: `LRFD`, `ASD`, `SERVICE` or `REVIEW`, always with evidence. D, D+L and similar sets fit both ASD and service: need naming/list evidence or user confirmation. Conflicts, unknown pattern types and unresolved cases are `REVIEW`; never guessed or auto-selected.
- A user override wins, is stored per model and is dropped when the combo definition changes.

| Step | Outcome | Surface | Acceptance |
| --- | --- | --- | --- |
| 1 | Pure classifier | new `sap2000_v2/combo_classifier.py` + tests | Every 2.3.2 and 2.4.1 set, seismic variants, nested and nonlinear cases, ambiguous and conflicting sets, cycles |
| 2 | Definition reader and endpoint | `registry.py`, `reader.py`, `worker.py`, `connector.py` | New read-only getters checked against the installed 26.2.0 DLL; model, units and output selection unchanged |
| 3 | LRFD/ASD selector | `panel.html` and hosted copy | Counts per group, evidence shown, REVIEW confirmation, design method follows the choice and warns if it differs from SAP |
| 4 | Extraction by method | `member_forces/sap2000.py`, panel | All stations or I/J ends only (separate JSON/CSV download); 100000-row limit on returned rows; signed simultaneous vectors; envelopes flagged nonconcurrent; method carried outside the frozen V1 row schema |
| 5 | Live check | SAP2000 26.2.0 on Windows, copy of a real model | Classification reviewed by the engineer; sample forces equal SAP tables; state restored |

Dependencies: 1 → 2 → 3/4 → 5. Distribution to other machines also needs the V2 kit repackaged (deferred by the user); step 5 can run from source.

Forces are refused when a selected combination changed after recognition. The method reaches the I/H page and the other member modules, which block a mismatch.

Decided 2026-12-29: recognise ASCE 7-10, 7-16 and 7-22; confirm the wind return period; column bases use end I, other locations the offset faces. Open: whether service combos are ever extracted under ASD.

## SAP I/H · stability inputs and offset stations
Read existing V2 releases and offsets. Keep signed station records separate from interpolation, identify support faces, and provide P and M33 traces. Default advanced elastic solvers off, require actual restraints and compatible reference profiles. Check shared boundaries, partial releases, offset gaps, state reset and prismatic/tapered regression.

## SAP I/H · L22 and M33
Link E4 Lz to minor length in the SAP workflow. Show signed M33 per frame, case and step, explicit segment selection with regular bracing and maximum Lb checks. Reuse F1-1 and verify interpolation, missing records, transitions and nonprismatic profiles.

## I/H SAP section profile
Map full I–J symmetric profiles through the existing station resolver. Share verified geometry with elastic analysis, limit variable-depth resistance to station reference, review torsional restraint basis and show Cb segment coordinates. Check reversed taper, constant depth, segments, partial assignments and source lengths.

## Component SAP input only

Keep the V2 popup through acquisition only. One SAP process and model per connected Component session. Return synchronized records to I/H, review station, assumptions and lengths in I/H, no dashboard or automatic design in the popup. Test stale PID, cases and data handoff. Standalone V2 remains independent.

## Symmetric I/H · embedded SAP2000 V2 panel

Reuse the hosted HTML in a modal. Preserve the authenticated loopback API, approved origins, standalone navigation and existing packet validation. Provide a no-browser Windows launcher mode. Check source/hosted parity, modal lifecycle, return path and rejection cases.

## Symmetric I/H · unified inputs and LTB trace

Reuse parent geometry and length in the elastic model, move boundary conditions to input, show resolved lengths first in section 04, isolate F1-1 at the LTB calculation. Use the installed SAP launcher and validated handoff, preserve manual mode. Verify report order, moment semantics and SAP mirror parity. No new resistance rules.

## I/H report navigation · 2026-12-19

Reorder standalone and SAP I/H views into five sections. Present current expressions, results and clauses from existing traces, with the independent DG25 elastic analysis clearly scoped. Verify navigation, report, review states, Cb and mirror parity. No changes to resistance rules.

## STEEL-2026-12-18 — Symmetric I/H Cb calculation trace

Extend PR #41: expose the existing AISC 360-10 F1-1 calculation in Input / Forces and Design Calculation, including Cb=1 (conservative, unbraced free end, zero moment), manually declared same-combo complete unbraced segment Mmax/MA/MB/MC, and unchanged reviewed SAP source points. Display Lb/relative quarter positions, absolute values, symbolic and numerical substitution and exact kernel Cb in report; preserve legacy isolation and invalidate source credit on edits/imported confirmations. No new member strength equations. Acceptance: independent F1-1 examples, invalid/missing confirmation, source mismatch, dirty-state/JSON, report trace and identical hosted mirrors; browser/Windows checks separate.

## STEEL-2026-12-16-F — SAP-style unbraced length input for Symmetric I/H

Scope: existing prismatic built-up gross-member AISC 360-10 ASD/LRFD Component and hosted SAP Component receiver only. Expose original Frame Object I–J length, three resolved Unbraced Length Ratios (Major/Minor/LTB), derived physical Lx/Ly/Lb, independent Lz; explicit absolute mode for pre-existing JSON. No 0/Program Determined substitution, no clamp to 1, no inferred Lz, no change to standard nominal resistance or elastic nonprismatic solver. K2 Major/Minor mapped to Kx/Ky and Kz=1; only external Direct Analysis assumed, not model verification. Acceptance: actual input adapter test with screenshot-derived ratios and independent E3/E4 hand values, ASD/LRFD parity, invalid inputs, JSON compatibility, SAP input source conversion; standalone/hosted source parity; real SAP 26.2.0 and browser/full build remain separate gates.

## STEEL-2026-12-16-E — Component workspace integration

Expose the existing verified elastic flexural/variable axial/LTB kernels as a shared calculation panel in both Component entrypoints; distinguish current model from source benchmarks, invalidate stale results, and expose input/result snapshots. Crane equal-flange only for elastic kernels; unequal flanges remain blocked and local J10.2/J10.3 and fixed Night School references remain available independently. No extension of code-strength approval or Windows packaging. Verify routing, UI adapter and independent prior numerical regressions, typecheck/build in CI.

## STEEL-2026-12-16-D — coupled elastic LTB for web-depth tapered symmetric I/H

Accept fixed plate sizes, continuous piecewise depth and signed major moment, optional signed eccentric point/distributed loads, ideal fork/fixed/free and internal lateral/twist constraints. Implement Hermite coupled bending/twist/warping, taper terms; validate Euler/Vlasov constant moment, Fourier Ritz reverse curvature, independent cantilever and published WTB1/WTB3 ABAQUS values. Keep nominal AISC and combined axial/bending REVIEW_REQUIRED; mirror standalone/hosted SAP assets; leave Windows kit packaging separate. See `structural-platform/docs/NONPRISMATIC_LTB_PHASE_D.md`.

## STEEL-2026-12-16-C — bounded nonprismatic axial field and crane web resistance

Implement continuous compression-only Nref(x) eigen multiplier and station elastic stress, preserve uniform Pcr API and REVIEW_REQUIRED; verify uniform Euler, Greenhill and mesh knots. Isolated wheel J10.2/J10.3 with nearest end distance and ASD/LRFD independently combined demands; reference user's 2010 pp190–191, exact limits and independent Decimal arithmetic. Keep global strength, J10.4/5, fatigue and SAP live integration blocked. See `structural-platform/docs/DG25_VARIABLE_AXIAL_AND_CRANE_J10_PHASE_C.md`. No original source PDFs or generated Pages assets committed.

## Personal PDF notes in Loading Library — 2026-10-21

`LOAD-NOTES-01`: add a private per-account PDF shelf at `loads/library/notes`, separate from verified standards/calculation data. Laravel session/CSRF routes own metadata, upload/read/download/rename/delete and owner isolation; additive SQLite-compatible table plus private files in existing persisted bind mount. Pages demo uses account-scoped IndexedDB blobs with explicit browser-only storage and original-PDF download. Reuse PDF.js reader; no originals in Git/Pages. Two supplied PDFs are private acceptance inputs (17/2 pages), not calculation sources or public seeds. Acceptance: auth/cross-user/admin isolation, validation/path control and failed-write cleanup, real PDF rendering/navigation, browser restart/IndexedDB persistence, upload/search/edit/download/delete VI/EN/mobile, native DB/file restart persistence. Preserve catalogs/standards/QCVN/SAP and shared formulas; no destructive migration/reseed.

## MB1 multi-segment reference and source diagnostics — 2026-10-20

`SAP-NP-11`: supplied Summary JSON confirms two absolute segments3.4249+0.8m, actual I–J4.224878696483485m, same I400 first segment then I400→I620. Implement source-bound multi-segment local geometry for existing prismatic-reference scope, relative/absolute lengths and explicit sub0.1mm proportional rounding reconciliation; no tapered stability approval. Preserve boundary ties, reject discontinuous geometry/material/partial assignment, clamp numerical endpoint tolerance only. Keep nonconcurrent vectors blocked; add one read-only diagnostic action to retrieve selected combo tree + actual assignment/segments via existing snapshot API, print/export this evidence. Uploaded file is Summary, not prepared-input JSON; do not infer combo type from its name or Max/Min alone. Acceptance: independent two-segment h400/h510/h620 and boundaries, nonconcurrent no-H1 regression, real browser diagnostic read/print and kit parity.

## SAP Quick-check printable diagnostics — 2026-10-20

`SAP-PRINT-10`: add VI/EN Print/Save PDF action to Steel Design review, usable before or after calculation. Snapshot current control values, expand relevant details, remove scrolling/controls and include per-record calculated/missing-result diagnostics with source/build/method; no token or full-page capture. Isolated same-origin print frame avoids modal clipping/pop-up blocking and changing live form. Retain all mathematical/missing-input guards. Acceptance: real browser print-frame content for blank and calculated reports, no credentials, all printed station rows bounded with explicit truncation count; PDF rendering smoke and kit parity. Investigate no-result workflow through printed prerequisites, without inventing capacities.

## SAP per-station design summaries — 2026-10-20

`SAP-STATION-DESIGN-09` (implemented;30 focused/200 frontend/3 kit tests and local browser passed): build Combo/Step/Station drilldown with selectable records, H1/shear ratios, per-station modal summary and direct supported-component details. Reuse existing kernel through lazy one-row evaluation, freeze report options and reject stale source generations; preserve duplicate station records, signed vectors and source provenance. Show material, local geometry, restraint lengths, Cb/quarter source, capacities and H1 terms; SAP design raw data unpaired, no invented percent parity. Tapered results remain reference/REVIEW_REQUIRED, asymmetric pending. No new AISC formula or unverified CSI tapered method. Acceptance: pure station-index/provenance/ratio tests and actual prismatic/nonprismatic browser drilldown, no JSON transfer, stale input guards, kit parity and publication.

## SAP force button readiness — 2026-10-20

`SAP-FORCE-READY-08`: user reports Extract button disabled after member metadata read. Remove stale connect-time model.locked gate; connected model and selected output required, backend rechecks current analyzed/locked state. Explain missing connection/output selection in dedicated VI/EN hint, retain busy fieldset and authoritative extraction guards. Acceptance: browser initially-unlocked model response, analysis completed after connection permits extraction; zero selected outputs stays disabled with actionable hint; existing force/filter flows and API guards, kit/web parity.

## AISC 360-10 formula re-audit / Cb — 2026-10-20

`AISC-CB-AUDIT-07`: re-audit active symmetric I/H B4/C/D/E/F/G/H branches and SAP moment/length provenance under accepted external DAM and maximum-length assumptions. Preserve Cb1 default, independent E4 length and tapered-reference barriers. Fix F1-1 finite-input overflow by algebraic normalization, without changing equation/coefficients; add independent uniform, triangular, reverse-curvature, parabolic, interior-peak, zero and scale/sign fixtures plus downstream strength-cap checks. Record edition/hash/page evidence inherited from the prior actual-PDF audit (original unavailable this session), coverage and limitations. Acceptance: focused/full numerical suites, SAP handoff tests, rebuilt browser/kit asset parity and source-only distribution.

## SAP maximum unbraced lengths / simple Cb — 2026-10-20

`SAP-MAX-LENGTH-06`: user clarification supersedes primary segment workflow: Lx/Ly/Lb are declared maximum design lengths per Frame, not brace/purlin coordinates. Default all-SAP18/19/20 ratios×Length, allow explicit manual fallback per missing field (including Major), never infer0/ProgDet values. Cb1 default over all exported stations; F1-1 actual-segment mode advanced/optional, never apply whole-frame quarters to shorter Lb or infer a brace grid. Primary member table contains just the three lengths alongside section/material; move independent E4 torsional length to advanced settings without inventing its value or renaming it LTB. Provide explicit all-frame Lz=Lb declaration action, not a default/SAP-derived Lz. Missing E4 still reported honestly. Acceptance:9m/1.5m minor/4.5m LTB test using max lengths across all stations without coordinates, missing-overwrite/manual provenance, primary/advanced browser layout and source-bound detailed regression; preserve all actual engineering blockers.

## SAP LTB segment usability and cache coverage — 2026-10-20

`SAP-LTB-05`: recheck each station against selected segment before using cached Cb (prevent out-of-segment rows borrowing an earlier in-segment diagram). No strength-rule change. Shared segment-input validation distinguishes missing Lb/start/end/invalid length/outside frame, user-entered start proposes end=start+Lb, no implicit first segment when Lb<L. Full-span0…L suggestion only when Lb=L; explicit first-segment button records user choice. Show quarter coordinates inline and disable segment fields for conservative/free-cantilever Cb1, reusing verified F1-1 branch. Aggregate duplicate missing-result reasons by unique record and list affected metrics once. Acceptance: independent cache-order/segment boundary and cantilever/no-extrapolation tests, seven-record dedup counts, actual browser input/quarter hints/disabled fields/errors, kit parity and existing report/core regressions. Retain all missing-input/tapered-scope guards; no automatic brace grid or multi-segment certification.

## SAP report missing-result explanations — 2026-10-20

`SAP-RESULT-04`: compute source-bound Cb independently before geometry/Lz capacity gates; retain valid Cb when downstream capacity preparation fails. Reject nonconcurrent diagrams, retain per-metric reason fields, show all uncomputed-result reasons below the table and bilingual asterisk definitions outside both report/station tables. No capacity defaults, formulas or tapered-scope relaxation. Acceptance: independent Cb retention on missing Lz/unsupported geometry, missing Cb reasons, browser blank-result explanations/footnotes and standard report/kit checks.

## SAP DAM length workflow — 2026-10-20

`SAP-LENGTH-03`: default hybrid manual Lx / SAP Minor×Length Ly / SAP LTB×Length Lb; keep all-SAP/manual modes and allow manual fallback only when the requested SAP value is unavailable. Display exact missing/not-read/ProgDet/invalid reason, no0→1 ratio substitution. Explicit re-read button requests exported frame IDs and preserves profile group selection while including overwrites/setup. Independent Lz remains unknown unless manual or user explicitly selects the declared Lz=Lb restraint assumption; not an SAP field or DAM consequence. Explain LTB segment coordinates and quarter-point Cb, retaining missing brace-point barriers. Acceptance: hybrid provenance/no fallback defaults/source tests, actual browser overwrite re-read and Lz source choice, package parity; unchanged canonical AISC kernel.

## Vietnam location lookup implementation — 2026-10-20

`VN-LOCATION-01` (published on main, feature `488f995`, base `3ee5d7f`): [source verification](../structural-platform/standards/QCVN02-2022-LOCATIONS.md). Actual QCVN02:2022/BXD PDF SHA12cce9e43ce7c4f5e143e62239d038f5499cd6c713ab832b2e15b4a962962bce/619pages. Table5.1(physical43–64):334 wind scopes;6.1(71–87):705 agR rows;6.2(88–104):704 spectral source rows→705 selections. All1,743 rows match independent PDF reader; extractor repeats byte-identically. Wind averaging/return periods, agR/A/500y vs SS/S1/B/2500y remain distinct. VI/EN Steel Library entry/deep link, source-scope selectors, accent-free search, JSON snapshots, units/definitions/physical+printed source links and source exceptions implemented. Original PDF remains private; no catalog/schema/formula changes. Six independent dataset/helper tests, typecheck, native/demo builds and targeted browser checks passed (native session synthetic/read-only). CI/Pages tracked separately.

## SAP station coverage and section bands — 2026-10-20

`SAP-STATION-02`: stable alternating section bands in4.1; full mode checks all original and available five-point samples; quick mode selects Frame/Combo pairs from Summary then expands those pairs to all stations/steps. Preserve signed vectors, source IDs and unavailable positions. Add explicitly scoped prismatic-reference D/C at linearly interpolated nonprismatic I/H stations, never promote reference results to tapered-member stability approval. Initially restrict geometry to one relative segment, zero/full-property assignment, fixed flange/web dimensions, actual endpoint I geometries/materials; complex assignment/segment/material cases remain blocked. Source geometry assumption is user-requested linear h, not a verified CSI stiffness-to-geometry rule. Acceptance: independent midpoint dimensions and scope barriers, coverage/ties/step isolation, material/assignment gates, browser color/filter and station details, canonical engine regressions, kit parity. No new AISC formula or tapered stability method.

## SAP report workspace and combo-bound Cb — 2026-10-19

`SAP-REPORT-01`: replace technical prep form with3-part calculation-report modal, fixed mapping/DAM notes, per-frame Lz/LTB segment, preset no-TFA, combo filtering, direct shared-kernel batch summary/details (no JSON handoff). Expose actual SAP E/G/Poisson separately from nominal AISC resistance moduli; K remains analysis coefficient. Reuse verified F1-1 function with source-bound same-frame/case-kind/case/step segment data; retain manual Cb1 default and all unsupported blockers. Rank known checks including shear, preserve each source vector and scope/incomplete flags, cache diagrams/geometry and bound retained detail. Source audit F1physical102–104/printed16.1-46–48, inherited sha f9b15004...99; no new equation coefficients. Acceptance: signed/foreign-combo/step/interpolation/no-extrapolation/segment tests, engine-Cb roundtrip, no-JSON browser flow, existing member/core suites, real browser hosted/local and package parity. SkyCiv/Tekla HTTP probes blocked403; no false external-reference claim. Actual SAP parity awaits matching design inputs/results.

## SAP Symmetric I/H component receiver — 2026-10-19

`SAP-COMPONENT-01`: integrate existing AISC360-10 symmetric built-up gross-member HTML/kernel in a centered iframe from SAP input review. Asymmetric explicitly pending. Transfer one selected concurrent prismatic row after explicit units/axes/signs/fabrication/DAM/nominal-moduli/Cb1/unstiffened confirmations and independent Lz; per-frame existing lengths remain distinct. Preserve source metadata, reject missing/unsupported inputs, no sample fallback/automatic run/batch or new numerical formulas. Same canonical assets copied to hosted folder and source-only ZIP allowlist; receiver restricted to same-origin parent+nonce, local static asset route allowlisted. Acceptance: independent mapping/guards, existing AISC suite, actual component browser calculation/export plus standalone regression and local/hosted delivery.
## Vietnam administrative-location lookup — 2026-10-19

`VN-LOCATION-01` (source-blocked, baseline `84b6265`): [intake/acceptance contract](VIETNAM-LOCATION-LOOKUP.md). Official PDF requested for wind/reference ground/short-/long-period acceleration lookup in Steel Library. Proxy 403 prevented source retrieval; no source title/edition/tables/units/values inferred. Saved additive network draft preserving current explicit hosts and adding the official host; runtime application or direct PDF upload remains required. Audited ModuleHub/LibraryBrowser/modules; scoped additive VI/EN location lookup with provenance, edition-specific administrative paths and explicit ambiguity, preserving catalog/Standards. No application feature or empty placeholder shipped. Next: obtain/read source, extract/independently verify data, implement/test and publish.

## SAP 4.1 release boundary filter — 2026-10-19

Build2026.10.19-v2-release-filter.1 on current `fix/sap2000-portable-bootstrap` after input-review0a171f3. Add release_start/release_end to initial force position dropdown, deriving exact min/max original object station independently per frame/case-kind/output/step-type/step-number. Keep every equal-station row, raw vectors and signs. No interpolation/length inference; standard other selectors still apply. Original-station notice bypasses five-point sampling requirement. Extrema/Summary/API unchanged. Web change works with existing connector; ZIP updated for local-panel parity. Browser smoke passed both4-row boundary selections/zero interpolated rows and notice, synthetic offset stations with2steps/ties/unaltered signed values, reset and all inherited input-review/profile/force/extreme/summary/VI-EN/mobile flows. No new Windows live SAP execution. ZIP and hosted manifest rebuilt; CI owns root docs. Other untracked build directory preserved.

## SAP V2 Steel Design input review — 2026-10-19

`SAP-STEEL-INPUT-01`: integrate preparation preview9dd9dff into current stable2e0bb6d, preserving portable bootstrap and release-position filters. Modal from member/Summary, full/quick, edition-scoped I/H selector, ASD/LRFD, per-frame material/geometry/length sources/missing inputs, signed concurrent-vector provenance and JSON. No capacity/Cb engine invocation. Nonprismatic child geometry visible, no invented intermediate section. Acceptance: pure data-contract tests, V2 local+hosted HTTP/browser flows, typecheck/build, package-module integrity. Actual Windows SAP acceptance remains separate.

## SAP release boundary positions — 2026-10-19

Build2026.10.19-v2-release-stations.1 on `fix/sap2000-portable-bootstrap`, after stable portable releaseefdf604. Added release_start/release_end request enums: exact min/max original object station per frame/case-kind/output/step-type/step-number, retaining every boundary row/discontinuity tie and raw six-force vector; no interpolation, length inference or assertion that a release is assigned. Source rows and basis exported. start/end presentation replaces EndI/J; existing enum names retained for compatibility. V2 UI/extremes/section Summary support both options, bilingual explanatory note. Core DTO/processing shared with V1 gains additive enums and start/end response labels; V1 HTML unchanged. Existing five-point sampling unchanged.

Acceptance:58 matching Python tests passed (positions/extremes/forces/V2/kit), including offset boundary data without length, all output/step partitions, tie sides, signed vectors/immutability and API frame/case filtering. V2 real Chromium/HTTP simulated-SAP smoke passed both new positions, labels, existing extraction/Summary/profile/VI-EN/mobile. ZIP CRC/per-file hashes and hosted ZIP/hash parity passed. Actual Windows/SAP use pending user acceptance. User must update local kit, stop/restart connector and refresh hosted page; web source publication does not update local Python code. Private model/token data excluded. Root docs remain CI-owned.


## SAP V2 portable bootstrap — 2026-10-19

`SAP-PORTABLE-01`: isolated stable hotfix on `fix/sap2000-portable-bootstrap`, base main559f474. Automatically validate/reuse or archive/recreate machine-bound venv with full Python3.13/3.12/3.11 x64; no default3.15, no model/.env edits or process kills. Acceptance: real temporary venv create/reuse/rebuild, missing-old-account simulation, version/architecture/prefix rejection, occupied-port preservation, complete locked dependency contract, ZIP hashes and hosted parity. Windows batch/UAC acceptance remains unrun here. Keep Steel Design preparation preview on feature branch; exclude from stable hotfix.

## CFS source sample review — 2026-10-18

`CFS-CONNECT-01 / P0-A` (offline artifact review completed, base `bfeb4be`): [evidence and capability decision](CFS-P0-REVIEW.md). Received actual CFSA, three referenced CFSS and nine-page native-text PDF. Compared all 8 member references/16 endpoints, 27 supports and 6 distributed-load rows at PDF precision; extracted 12 combinations/3 section inputs/1 localized AISI S100-16/S1-18 LRFD check. Sample mappings only, no production conversion/formula change. No moment graph/envelope/station table or complete design output is present. Full run fingerprint, binary CFSS/settings/combination semantics, Windows rerun and automation capability remain unverified. P1-A input/combination/localized-check reader is the next viable slice; P1-B/P2 numeric envelope needs further CFS results. Keep original files, full extracted tables and project-specific review outside Git/Pages; no application feature was implemented by this audit.

## Proposed CFS 11.0.2 integration — 2026-10-18

`CFS-CONNECT-01` (planned, CFS audited at `8c07d65`, unchanged after sync to `a658a65`): [detailed plan](CFS-11.0.2-INTEGRATION-PLAN.md). CFS remains the analysis/design engine; GeekCalculus edits lap/XT, imports source-bound results, overlays signed moment envelopes and generates VI/EN reports. Portable/no Laravel DB. Sequence: P0 real-product export/units/axes capability → P1 result contract/reader → P2 moment workspace/stale state → P3 manual candidate rerun/read-back → P4 source-traceable reports → P5 verified Windows connector; P6 candidate search later. No API/CLI/COM or result-format capability is assumed. Current CFSA reader leaves combinations opaque, units/support mappings unverified and has no result/design reader. Actual CFS models/outputs and a Windows product run are required for product acceptance; no new runtime feature is implemented by this plan. Every lap/boundary change invalidates candidate results until a matching CFS run returns; no independent beam/strength solver or stale-result design report.

User confirmed PDF/printed reports on 2026-10-18: start P0/P1 with actual PDF text/table extraction and source page/record traceability. Numeric station availability is still unknown; graph images/extrema-only tables cannot certify a full moment curve. A limited bilingual report may ship before the full envelope if the PDF lacks curve data; retain explicit missing-data status.

## Active strength slice — gross built-up I/H member

`IH-GROSS-01` (implemented / locally verified / PR #24, base `1ccb851`): explicit gross-member scope for Component; preserve detailed connection-aware engine mode for existing consumers. Return major/minor capacities and H1 without hole/connection, envelope or duplicate C2 checkboxes. Assume external Direct Analysis, record C2/C3 basis without asserting SAP model verification; retain positive independent lengths, K=1/E/G constraints and unsupported geometry/torsion/stiffener barriers. Remove Analysis basis/Tension Connection tabs, use selected ASD/LRFD for manual demand, disabled future SAP geometry/force/Cb adapter, bottom notes for homogeneous built-up/no cover plates/web openings deferred. Evidence: actual C3 physical81/printed16.1-25 visually reviewed; 151 Node tests passed including six independent gross ASD/LRFD/H1 tests and existing strict-mode regressions. Typecheck/native/demo builds passed after refreshing locked Pyodide dependency added by main. Primary/member/bilingual browser tests passed current native production output, manual method/export/import, four input tabs, persistent fabrication selector, C3 notes/API placeholder, independent strength fixtures, VI/EN and all tabs at320/390px. Source-backed contract in `standards/AISC36010_IH_GROSS_MEMBER_REVIEW.md`.

## Active CFS presentation slice — VI/EN (2026-10-17)

`CFS-UI-02` (published on main, feature `d8ba9b8`, base `0178b77`): add a studio VI/EN switch synchronized with the host, translate static/dynamic presentation without rerendering geometry or changing model/input values, provide separate JSON import/export help at the bottom, and replace the requested diagram caption with `Đơn vị: m- kN` / `Units: m- kN`. This is a requested display label, not verification/conversion of native load data; retain source metadata and existing format/export gates. Acceptance: typecheck/build, original Python/UI algorithm hashes, language round-trip and JSON/numerical parity in the existing browser smoke, native/demo and mobile. No formula/backend/schema changes. Evidence: typecheck and production build passed; 9 core/hash tests passed; native/demo browser smoke passed with VI/EN two-way synchronization, no iframe reload or draft/JSON/input change, English text coverage, unchanged exact CFSA byte fixtures and mobile checks.

## Active package integration — CFS browser runtime (2026-10-17)

`CFS-WEB-01` (implemented / published on main, feature `1bbcbd3`, base `f2bae2d`): supplied ZIP SHA-256 `9f7e542ef1703d7320b90de6bd7cf795d83c5336cff70bd4355dca2fdff56456` contains Python CFSA read/normalize/experimental-copy export and a local Windows bridge. Preserve the four Python processing modules byte-for-byte; run them in a browser worker using pinned, same-origin Pyodide, replacing filesystem-path HTTP endpoints with explicit browser file selection, local draft persistence and downloads. Keep upstream UI editing algorithms and unverified native-unit/type/format limits. No public local-filesystem bridge. Acceptance: synthetic binary fixtures, immutable original/section/combination bytes, lap edits, XT insert/delete, blocked main-support/section/hash changes, native/demo/mobile import-draft-export, static deployment and CI. Evidence: 9 Python adapter tests, all 145 existing Node tests, typecheck and native/demo builds passed. Real Python browser smokes passed in native and demo modes with byte-parity fixtures, lap and XT edits, draft reload/source gates, zero uploads, immutable originals/combination bytes and mobile/iframe sizing. Main web/engine CI and Pages deployment passed; published Python/WASM byte hashes were checked. Real CFS 11.0.2 read-back remains unrun until actual files/application are provided. Shared-chat contents remain unavailable (403).

## Previous UI slice — CFS Design entry (2026-10-17)

`CFS-UI-01` (UI implemented; package integration blocked, base `d26c656`): add CFS Design immediately after Steel Design in the Steel workspace and a matching illustrated CFS Lapping and Node Add-in entry with a stable deep link. Preserve existing Steel/RC/Loading routes and VI/EN behavior. The named `geekcalculus_cfs_z_lapping_and_node` package is absent from the checkout; source location has been requested. Until supplied, the add-in page must explicitly state pending integration and expose no fabricated calculation or executable. Evidence: typecheck and production demo build passed; targeted native and demo browser checks passed for adjacent tab order, card/hover, keyboard entry, direct link/reload/back, VI/EN, preserved Steel/RC navigation and 320/390 px overflow. No formula, backend or data changes. User will supply the portable folder; shared ChatGPT conversation URL could not be retrieved (proxy 403), so its contents have not been read. Next: inspect the actual portable source and supplied conversation/specification before implementing a runnable add-in.

Baseline `main`: `991342d`, audited 2026-10-16. This is a dependency/acceptance plan, not a claim that all modules are finished. Current milestone: **Context Foundation**, implemented in [PR #20](https://github.com/DucVu89260/GeekCalculus/pull/20) for review. Update status/evidence as work is actually accepted; keep one bounded implementation slice active per owner.

## 0 — Context Foundation and immediate integration

| ID | Status | Work / files | Acceptance evidence / dependency |
| --- | --- | --- | --- |
| CTX-01 | Implemented / PR #20 review | Root/scoped AGENTS, four repository Skills, GOALS/ARCHITECTURE/AUDIT/PLAN/HANDOFF | Every current-state statement anchored to code or dated PR evidence; links/frontmatter/scopes checked; no application changes; current task |
| LOCAL-01 | Implemented / locally verified | `geekcalculus.com` built native main and `geekcalculus.test` native dev share main SQLite and documents; separate sessions/cache/logs | Runtime checks confirm identical DB/document-directory inodes and different cookies. Startup/build/typecheck and app/standalone/mobile/HMR smoke passed; Test remains visible with gateway injection removed. Old test data retained. User hosts/restart/refresh steps remain local prerequisites. |
| BUILD-01 | Implemented in open PR #19 | Isolated engine/browser/library builder; Docker + CI | 270 Python and 96 Node tests, exact Docker CI and installed-wheel smoke already passed on that PR; merge/update context remains separate |
| STD-01 | Implemented / Draft review; actual source now available | Registry/digitization, private upload and exact-source navigation; source-compared typed I/H rules remain separate from admin approval | Supplied 612-page PDF SHA f9b15004cf51dbaec6c06588d81aa5256be268af87906e5ba863c289795f4e99 read on 2026-10-17. CLI index: 508 equation occurrences; E/F extraction: 133 candidates, no promotion. No live DB migration/import/approval this slice. Exact hash/page UI links and missing-source refusal tested in admin/user browser modes. Prior private-upload 11 Laravel tests/88 assertions retained. Numerical completion/limits in STEEL-04 and member review. SQLite/private storage preserved; no source publication or automatic merge. |
| SOURCE-01 | Decision pending | Define per-artifact public/private source policy | Main includes full public ASCE PDF plus private Laravel corpus; inventory both paths/copies and intended distribution before publication changes; do not delete history in a docs task |
| DB-01 | Decision pending | Decide whether/when to move native SQLite data to PostgreSQL | Inventory actual user library/private artifacts; migration/backup/restore/dialect/concurrency plan and disposable PG tests before conversion; not required for this context PR |
| PROJECT-01 | Implemented (steps 1 to 5) | Project and item database: `standards/project`, `ProjectController.php`, `ProjectWorkspace.vue` | Additive migration keeps old projects; owner/admin access, 409 on a stale version, file round trip, VI/EN load report. One report per item from the stored calculations. Not in it yet: Deck Slab, crane beam, I/H and HSS pages, seismic page |

Review BUILD-01 as the smallest runtime fix first. STD-01 needs a dedicated integration task; PostgreSQL deployment and source review approval are not implicit side effects of resolving Git conflicts.

## Active UI slice — Symmetric I/H reading layout

`IH-UI-02` (implemented / locally verified / PR #23, base `f2bae2d`): one-column content, larger typography, five ordered Contents/section anchors (Input Parameters → Calculation Results → Design Calculation → AISC 360-10 Verified Branches → Shared Section Properties), Engineering warnings last. Keep compliance with results, move existing AISC formula registry into the third section, retain explicit legacy-only notebook. No numerical/input/export changes. Evidence: typecheck and native/demo production builds passed. Existing primary/member/bilingual browser checks passed against the fresh native build, including one-column bounds, all five anchors/order, readable input/table fonts, last warning section, unchanged independent ASD/LRFD fixtures, safe import/export, VI/EN, legacy mode and mobile overflow. Calculation sources are unchanged; the full numerical/backend suites were not repeated.

## Active UI slice — Crane Beam workspace

`CRANE-UI-01` (implemented, base `408ea8e`): reuse existing `CraneBeamView` calculations in a dedicated routed workspace with the H/I-style left navigation, linked H/I/Crane entries, contents anchors and responsive input/results layout. Preserve legacy Crane query URLs and current preliminary/NOT VERIFIED statuses. Acceptance: deep links/new-tab entry, both-direction navigation, language switch, mobile layout, existing numerical output parity and unchanged calculation sources; native/demo build and targeted browser checks. Evidence: native/demo builds and typecheck passed; 92 Node tests passed; Crane browser smoke passed in native and demo modes, H/I bilingual/numeric/export smoke passed against the fresh build, and structure-group routing/shared-calculator smoke passed. Desktop navigation is on the left on both pages (user correction after the initial release); mobile navigation sits above content. This slice does not add crane design limit states.

## 1 — Independent engineering MVP slices

A slice ends with a reviewable input/output contract, independent expected fixture, source/edition/version evidence, negative/boundary tests, UI/status behavior and a reproducible command. Existing implemented formulas are extended/validated in place, not re-created.

### Steel Design / Symmetric I/H

| ID | Narrow outcome | Existing surface | Acceptance / dependencies |
| --- | --- | --- | --- |
| STEEL-01 | Independently validate B4 supported I/H case selection | AISC kernel, factor registry, `aisc36010-verified-ih.test.js` | Rolled/built-up and compression/flexure distinctions; each compact/noncompact/slender threshold; source h/fillet model declared; unknown geometry stays blocked |
| STEEL-02 | Independently validate existing E3/E4 compression | Same kernel + canonical J/Cw/rx/ry | Separate Kx/Lx, Ky/Ly, Kz/Lz/G; independent reference and governing-state check; missing inputs rejected; no reuse of workbook assumptions; depends on STEEL-01 geometry |
| STEEL-03 | Validate one major-axis F2 compact-web branch and method conversion | `aisc360-10-verified-hi.mjs`, shared H/I bridge | Same-branch nominal result for ASD/LRFD; independent Lp/Lr transition fixtures; source-confirmed bracing/Cb; preserve blocked F4 and overall review status |
| STEEL-04 | Implemented within declared scope / Draft engineering review | Source-backed welded Symmetric I/H, Direct Analysis inputs and scoped Member Compliance; four Luna max independent tasks | Actual source and hand fixtures recorded in `structural-platform/standards/AISC36010_IH_MEMBER_REVIEW_2026.md`. D2/D3, F13/H4, F4, G2/G7, G2.2/G3 implemented; independent Fe axes; E7 full-width boundary fixed. K=1 Direct Analysis requires external C2 confirmations; Lx/Ly/Lz/Lb independent; manual method match, Cb=1 and disabled SAP API. 145 Node tests, typecheck, native/demo builds and primary/member/bilingual/source browser smokes passed. Scoped PASS requires complete applicable checks/declarations; rolled exact geometry, bolted E6, stagger/slots, biaxial flange-hole and torsion branches remain blocked. External connection/J10/fatigue/serviceability checked separately. No DB reset/source publication/automatic merge. |

Steel MVP is a source-traceable **limited reference calculation**, not whole-member PASS. Crane/connection/singly symmetric design needs its own accepted scope.

### Wind Load / ASCE 7-10

`WIND-MODULES-710` (implemented): every ASCE 7-10 procedure of Chapters 26 to 30, [coverage and verification](../structural-platform/standards/ASCE7-10-WIND-MODULES.md). Supersedes WIND-01 to WIND-03. Next: `WIND-MODULES-716`, then `WIND-MODULES-722`; the interface shows an edition only after its own source check.

`WIND-UI-28` (implemented / locally verified, base `a05e1e2`): illustrated ASCE building/procedure catalog and a dedicated Chapter 28 Part 1 low-rise workspace following user PICTURE 1–5. Inputs: km/h or m/s, exposure, ridge/eave height, across-ridge B, along-ridge L, roof/enclosure/topography/hurricane classification. Acceptance: dimension sketches, derived eligibility/Kh/qh, source-backed Fig.28.4-1 Case A/B tables with both GCpi signs, torsional designated-zone preview, bilingual/mobile/deep-link checks. Reuse Chapter 26 exposure/velocity primitives; retain Chapter 27 separately. Monoslope geometry may be previewed but pressures remain blocked pending its source applicability verification. No C&C, complete eight-pattern structural analysis, minimum-load certification or SAP export claim. Evidence: 157 Node tests, Vue typecheck and demo build passed; browser smoke passed on 1480px/390px/320px for illustrated selection, five report sections, numerical reference, partial enclosure, invalid/scope gates, bilingual state, JSON export, reload and existing Chapter 27 entry.

| ID | Narrow outcome | Existing surface | Acceptance / dependencies |
| --- | --- | --- | --- |
| WIND-01 | Add independent worked-case verification of the existing Ch27 Phase A result | `asce7-10-wind.mjs`, `asce710-wind.test.js`, WindLoadView | Source-backed case with units/signs, both GCpi signs, exposure/Kz/q/Cp; independently computed intermediate/result values, not just formula duplication |
| WIND-02 | Stabilize case/report eligibility and source tracing | Wind kernel/UI + ASCE library/corpus | Whole internal-pressure sign applied consistently; roof alternatives not mixed as simultaneous patches; minimum projected loads reported for review rather than clipping every local pressure; retain unsupported/review gates |
| WIND-03 | Extend one explicit currently rejected geometry/direction branch | Same kernel, audit and UI | Select one source-backed roof/direction case; formula/table/limits independently checked; unsupported remainder still rejected; depends on WIND-01/02 |

`WIND-SPEED-01` (implemented / locally verified, feat/wind-speed-conversion, 2026-12-29): wind speed conversion between gust durations and return periods from ASCE 7-10 C26.5, plus velocity pressure over height for ASCE 7-05/10/16/22. Written independently. Existing pressure engines unchanged. See [audit](../structural-platform/standards/ASCE7-10-WIND-SPEED-AUDIT.md). Vietnam is treated as non-hurricane by project decision. Open: original QCVN Tables 5.2 and 5.3; original documents for the secondary-source presets and editions.

Wind MVP remains a validated pressure-case report. A complete simultaneous load set, torsion, C&C and SAP2000 object loads are later milestones.

### SAP2000 / Excel / file interchange

| ID | Narrow outcome | Existing surface | Acceptance / dependencies |
| --- | --- | --- | --- |
| CSI-01 | Specify/test the current offline combo export contract | Combo HTML, wrapper, workspace controller, `COMBO-GENERATOR.md` | Small readable S2K fixture with consistent patterns/cases/combo references, factors and export mode; no live connection claim |
| CSI-02 | Define a read-only adapter envelope and one artifact-backed parser slice | Existing `csi-agent/adapters/sap2000` boundary | Provenance/product version/units/axes/overrides and unsupported-schema errors; use actual authorized example when available; synthetic tests establish only schema behavior |
| CSI-03 | Verify a real product import/read-back | Windows SAP2000 test environment, isolated model | Record product/API version, imported counts/values/units and conflicts; no writes to a real design model by default; unavailable Windows/product access stays an explicit unrun check |

Do not make CSI-01 depend on full Steel/Wind solvers. Do make wind-to-object export depend on a complete applicable load-case contract and CSI coordinate/unit mapping.

## 2 — Stabilize specialist workflows

The four Skills are delivered now as executable workflow instructions tied to actual paths/checks. Exercise them on one Laravel catalog task, one standard-rule task and one offline interchange task, then revise only observed gaps. Do not install new frameworks/MCP tools or create duplicate engines to satisfy a workflow template.

For each task retain: touched paths/contracts, selected checks, new failures found, omitted checks and the next acceptance gate. The [verification skill](../.agents/skills/geekcalculus-verification/SKILL.md) provides the existing command map.

## 3 — Adaptive model and effort, after measurements

No automatic model router is introduced here. Record model/effort only when actually known, task class, elapsed time, tool/test failures, review corrections and tokens/cost only if supplied by the platform. Compare like tasks; do not fabricate savings.

Start with ordinary documentation/UI/CRUD work at the default model setting. Formula/source interpretation, auth/data migration and cross-module contracts warrant more reasoning/independent checking. Respect explicit user model preferences (Luna max was requested for the current audit assistance). Review measured quality/time before changing defaults.

## 4 — Selective cross review

Independent review targets source interpretation, units/signs, branch applicability, snapshot compatibility, authorization and migrations. Routine style changes need no agent team. If subagents are requested/authorized, assign read-only review or disjoint files; nominate one integrator and record which evidence was checked. Two copies of the same implementation are not independent numerical verification.

## 5 — MCP / hooks / agent teams, only for a demonstrated need

Defer until the above workflows work repeatedly. Propose a concrete unmet operation, required permissions/data boundary, maintenance cost and measurable benefit before adding a connector or hook. Do not add hooks that reset databases, publish artifacts or run privileged tasks implicitly. This plan does not install tools or enable background actions.

## Task record for future slices

Use the smallest relevant row above. A new nontrivial slice records: objective; base SHA/branch and file ownership; input/output/edition/units; changed paths; prerequisites; acceptance fixtures/commands; excluded behavior; data/rollback implications; status/evidence; next action. Completed implementation, PR review, merge and deployment have separate statuses. Transfer the current result to [Handoff](HANDOFF.md), keeping this plan as the stable dependency view.

## Active standards reader slice

`EQ-UI-01` (implemented / locally verified, base `8052158`): make AISC360-10 equation labels usable: reuse exact canonical implementation expressions as explicitly marked references, preserve database expressions/status, expose clause document IDs and open the selected source page visibly. No transcription/approval of missing formulas, math changes, schema changes or private PDF publication. Evidence: 6 isolated API tests (35 assertions), 3 helper tests, native typecheck/build and synthetic browser selection/source/mobile/edition checks passed. Full source transcription remains incomplete.

`ASCE-READER-01` (implemented / locally verified, base `f745daf`): user requests ASCE7-10 PDF + outline only. Reuse exact SHA-bound 658-page/875-heading index, add idempotent private PDF-only import, show common outline/PDF reader without equation/kernel/corpus UI. Preserve existing corpus/review data and wind engine. Evidence: supplied SHA-matching PDF imported in cloud (658 pages/875 clauses); 10 disposable backend tests/63 assertions, typecheck, native/demo builds, native fixture reader/demo exact-PDF smoke and AISC reader regression passed.

`STD-IMPORT-02` (implemented / locally verified, base `43063a2`): unify manifest parsing and private PDF/outline ingestion across registered editions, accept legacy AISC bookmarks and ASCE clauses JSON, preserve old command names and reviewed/source data. Validate page bounds, hierarchy, artifact identity and candidates before writes; no schema/formula changes or automatic edition creation. Evidence: 23 disposable backend tests passed (198 assertions), covering multi-edition/idempotence/rollback/invalid-input/review/source isolation, legacy commands, real ASCE PDF/index and corpus regression. No app DB changed.

## SAP-WEB-26.2 — implemented / locally verified 2026-10-17

Add SAP2000-API immediately after CFS Design, opening the versioned standalone panel in a new tab. Input: uploaded SAP2000_26.2.0-API.zip; source panel/connector/processing exactly match existing force API, bundled .venv excluded. Pin compatibility to SAP2000 26.2.0. Reuse panel with VI/EN heading/label controls; web serves static UI + clean Windows kit, live reads go only to token-protected loopback connector with explicit trusted web origins. No Laravel/model persistence, force/axis/math changes. Acceptance: Vue typecheck/build; navigation/new-tab/subpath/language browser checks; connector auth/CORS tests, source ZIP hygiene, existing SAP browser regressions. Windows SAP connection and actual hosted deployment remain separate acceptance.

## SAP desktop launch — 2026-10-18

Fixed root C:\geek_calculus\SAP2000-API. Replace direct web link with strict custom protocol, per-user registration and explicit UAC elevation; fixed GitHub Pages target and VI/EN allowlist. Reuse authenticated local connector using per-user DPAPI token; never stop unknown listeners. Validate protocol routing/build and token auth rejection; Windows registration/UAC requires user device verification.

## SAP extreme detail modal and display — 2026-10-18

Replace inline governing/tie paragraphs with a centered, scrollable table dialog retaining full row vectors and source metadata. Add live VI/EN controls without reload/data loss; SAP2000-API top heading. Normalize tiny negative zero only in two-decimal force display, never modify extraction/interpolation/extreme or export data. Verify existing browser flows, formatter examples, dialog close/Escape/mobile and language round-trip with identical dataset.

## SAP selected-member extremes — 2026-10-18

Add Selected members beside Per member and existing entire-group scope. Searchable multi-checkbox choices display Frame and assigned Section from exported metadata. Map selection to existing per_frame + frames API filter (no new connector contract), reject empty selection, clear stale extrema on changes and reset on extraction/model changes. Keep section4 filters independent; verify subset/multiple/language request payload and results in browser.

## Section extreme summary and staged filtering — 2026-10-18

Scope/member selection precedes position/component filters; Selected members gates them until a member is chosen. Add section summary from existing per_frame extreme results, grouped by assigned section, min/max for all six components. Default visible conditions M3/V2/P and columns P/V2/M3; expansion adds M2/V3/T and secondary columns. Preserve governing full vectors, all tie IDs and bounded provenance previews; never compose unrelated component maxima. Retain raw precision, signed values, nonconcurrent flags and selected/position scope. No new backend contract or SAP reread. Validate independent multi-frame section fixtures, ties/truncation/missing metadata, then browser cache/expansion/state/mobility and export.

## SAP2000 API V2 local steel data — 2026-10-18

User completed V1 and requests a separate local-first V2 using SAP-Tooltips as reference, preserving V1 and its layout. Reference pinned to Ephraim-Bryski/SAP-Tooltips@608415951abf7c601c3939ed0296cd1daa45eda5; documentation includes older/mixed ETABS signatures, so actual SAP2000v1.dll metadata must control named outputs/capabilities. Implement separate sap2000_v2 package, API prefixV2, local-only token-auth panel/launcher under C:\geek_calculus\SAP2000-API\V2, port8010 mutually exclusive with V1. Reuse stable V1 force DTO/processing without edits; add source-traceable member snapshots across identity, sections/nonprismatic/components/properties, materials/overwrites, geometry/local axes, assignments, modifiers, loads/combo definitions, joint response, design setup/AISC360-10 preferences and overwrites, SAP steel-design results, plus database-table inventory/read. Read-only getters allowlist, runtime signatures, explicit unavailable/unsupported/input_required states, unit/output-selection restoration and model/PID pinning. Do not calculate strengths/Cb, run analysis/design, assign objects or publish V2 UI to website. Verify fake-SAP snapshots/auth/units/restore/failure/limits, real CLR reflection fixtures, local browser data explorer and inherited force flows, clean Windows kit; actual SAP Windows acceptance remains separate.

## V2 tapered I-section and steel strength presentation — 2026-10-18

Expose explicit ordered Nonprismatic segment endpoints and I-section geometry labels (h,bf-top,tf-top,tw,bf-bottom,tf-bottom in mm), resolving component sections rather than parsing their names. Show a member/section engineering summary alongside raw data with endpoint section/material/Fy/Fu in MPa. Preserve member material overwrite precedence; display read design Fy override separately, never infer program-determined effective strengths. Add independent SC1 H300/H700 dimensional and material fixtures, browser checks and rebuild local-only preview kit. Windows SAP verification remains pending.

## V2 live component-read compatibility — 2026-10-18

Handle CSI literal None material overwrite as unassigned; accept reflected section-type output MyType and PropType; use successful typed I getter as verification if enum mapping unresolved. Keep failed geometry diagnostic available in summary. Verify source names/None sentinel in synthetic snapshot and browser, then package local.4; real user DLL snapshot needed if failure persists.

## V2 uploaded live snapshot: geometry casing — 2026-10-18

Live local.3 JSON confirms successful GetISection with T3/T2/Tf/Tw/T2b/Tfb and successful steel Fy/Fu; section enum PropType is correct. Root dimension bug is case-sensitive normalized alias lookup, not failed SAP getter. Normalize convenience dimension keys case-insensitively, preserve raw DLL field spelling and prior None overwrite fix. Synthetic fixture must use installed field casing. Validate uploaded raw records privately without committing model paths/GUIDs/notes, rerun targeted tests/browser and rebuild local.5.

## V2 component shape keywords for module routing — 2026-10-18

Add SAP display type plus stable shape key to section catalog/component references and summary table. Classify installed enum names (not hardcoded enum codes or section names) for user's12 families; Nonprismatic remains component-dependent, auto-select a selection list, joist specialized, unrecognized/special types manual_review. Shape identification is not a supported/validated strength check. Verify mapping, unknown/typed-probe boundaries, child references and browser/export; package local.6 without V1/website changes.

## V2 focused profile groups and per-member design status — 2026-10-18

Remove loads/forces/displacements only from profile UI/request, retaining lower force workflow and backward-compatible API groups. Retain assignment/release/offset/spring/hinge and AISC360-10 preference/overwrite extraction. Clarify release DOF and offset units. Per-member design result status distinguishes global false and successful empty member summary (Members have not been designed) from unknown/failed getters. No automatic SAP design. Verify9 UI groups/requests, assignments/prefs/overwrites/member result cases, lower extraction and clean kit.

## V2 readable Releases and model-wide Preferences — 2026-10-18

Render separate I/J release tables: index0–5, force P/V2/V3/T/M2/M3, DOF U1/U2/U3/R1/R2/R3, raw true/false, localized meaning. Unknown/failed flags remain unknown; partial-fixity values separate with units and raw source tree retained. Label Preferences model-wide, store scope=model_design_code once per snapshot; overwrites per member. Validate browser mapping/VI-EN/data immutability and scope unit test; package local.8.

## V2 member information immediately before force results — 2026-10-18

Move complete profile/data/DatabaseTables panel after selected members and immediately before section4, both DOM and desktop/mobile grid order. Preserve all data/controls. Validate browser bounding boxes/sibling order and existing workflow; package local.9.

## V2 reorganized member/design and force sections — 2026-10-18

Nest shared profile controls/data in section3; group checkboxes3.1(member definitions/6) and3.2(design/3) without changing selection/API requests. Move existing selection/extraction buttons to4; nest force filters4.1/extremes4.2/section summary4.3 under4. Update DOM, grid, headings, VI/EN, cross-references and smoke assertions for placement/mobile/unchanged flows. Package local.10.

## Publish V2 as default SAP web connector — 2026-10-18

User authorizes replacing hosted V1 with V2 at existing SAP26.2.0 URL/protocol and fixed root C:\geek_calculus\SAP2000-API (no V2 subfolder). Enable exact-origin CORS/private-network preflight with bearer auth retained. V2 --web-url validation, DPAPI V2 token and registered protocol launcher with normal UAC consent; do not stop unknown processes. Package new launcher/upgrade alias and current docs. Build hosted assets/manifest/ZIP from V2 source, preserve source V1 fallback but remove default hosted V1 kit. Verify auth/origin boundaries, launcher contracts, local and actual cross-origin browser V2 snapshot/forces, app navigation/VI-EN and production build. Integrate current main changes, push main for existing Pages CI; report deployment separately from Windows validation.

## SEISMIC-25 — 2026-10-20

Branch `feature/seismic-load-asce7-10`, updated Issue #25 + `docs/seismic-load-asce7-10-implementation.md`: implement 01–06 in pure PHP services, versioned ASCE tables, authenticated Laravel API and Vue workspace. SAP Excel preview/mapping and existing V2 table adapter share normalized inputs; definitions never imply numeric W. Preserve raw/scaled RS provenance and disable absent/ineligible results. 07–09 Coming Soon. Acceptance: source-backed spectrum/period/ELF/RS fixtures, 30m classification, representative XLSX and API normalization, auth/isolation and browser checks. Dependency: running Windows SAP2000 V2 for actual live reads; Linux fixtures do not establish Windows operation. No Steel/RC changes; Draft PR only, no merge.

`SEISMIC-25` delivered as [Draft PR #26](https://github.com/DucVu89260/GeekCalculus/pull/26): 133 PHP tests/1253 assertions, 193 Node tests, typecheck/build and actual native browser XLSX→W→ELF→RS passed. Review/source matrix and Windows connector/native-versus-Pages limitations in [SEISMIC-ASCE7-10.md](SEISMIC-ASCE7-10.md). No merge to main.

## HSS 360-10 member checks
Vue Component CHS and RHS/SHS, design thickness, canonical section core, standards D/E/F/G/H branches, LRFD/ASD, printable report. Check hand fixtures, edge conditions and bilingual browser flows. Unfilled uniform tubes, H3 torsion with scalar H3-6 limits, external stability analysis. Sharp RHS properties remain estimates. No whole-member approval.

## Five solid and open profiles
Add Channel, Angle, Tee, Double Angle and solid Circle to Steel Component using canonical geometry, separate 2010 strength rules, shared report and explicit unverified branches. Verify hand examples, scope exclusions, UI and PDF outputs without changing existing geometries.


## RHS / CHS / D / V — SAP V2
Use the shared member workspace, reviewed local vectors, station provenance, plots and five report sections. Verify against I/H station fixtures and browser imports. Preserve strength scope.

## SAP2000 Design workspace — 2026-12-31
One web window (`#/modules/steel/sap2000-design`): recognise columns, rafters, parapets and canopies by name prefix, take forces at start, middle, end or custom positions, call the calculator of each section type, report the worst LRFD or ASD combination, and set a suitable connection calculator at ends I and J. Status: built and tested with a synthetic portal; still to be run against SAP2000 on Windows. Later: AISC 360-16/22, stability of tapered members as a whole, Cb other than 1, connection types that have no calculator (canopy tee, box column cap).
- Symmetric I/H members reuse the I/H Symmetric calculator through one shared block (`public/ih-sap-station.js`), including the SAP2000 preparation. Lengths from the SAP2000 Unbraced Length Ratios.

## Steel connections: open after the AISC 358-16 comparison
Welds of continuity and doubler plates, bolted web of an IMF RBS, E3.4a exemption; section libraries for angles and HSS; end-plate and double-tee beams in the combined joint (`beam_column_joint`, done for flange plates, direct welds and shear types), several joints in one report, SAP2000 forces into the connection modules.

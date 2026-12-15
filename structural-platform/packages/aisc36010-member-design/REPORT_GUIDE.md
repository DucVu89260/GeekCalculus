# GeekCalculus — Member Design Report (AISC 360-10)

## Study of published engineering calculation reports

The report is an **original GeekCalculus layout**, informed by the following published industry documentation, without copying any vendor design, logos or text blocks.

1. **Bentley RAM Structural System — Member Code Check**  
   https://docs.bentley.com/LiveContent/web/RAM%20Structural%20System-v2025/Help/en/Topic/RAM_Frame/Steel_Standard_Provisions_Reports/c-rssfpp_Steel_Standard_Provisions_Reports.html  
   RAM separately documents member checks with design parameters, controlling combinations/forces, interaction equation results, and abbreviated summaries. GeekCalculus mirrors the *information architecture*, not the proprietary report form.
2. **Bentley RAM Steel Beam — Beam Design Output**  
   https://docs.bentley.com/LiveContent/web/RAM%20Structural%20System%20Help-v4/en/GUID-E4850C81-412E-43DC-8D8F-1C6B61FB4C1D.html  
   A single-member full input/design report is typically 1–2 pages, with summaries for multiple members. GeekCalculus similarly separates Summary from Detailed.
3. **Tekla Tedds — actual issued steel member calculation (2022, public planning submission)**  
   https://planning.hillingdon.gov.uk/OcellaWeb/viewDocument?file=dv_pl_files%5C585_APP_2022_2066%5CCalculations.pdf&module=pl  
   A calculation cover header includes project, calculation mark, job number, revision, prepared/checked names, standard and date, then follows geometry, loading, section details, checks and clause-linked formula traces.
4. **Bentley RAM — Detailed C-Beam Design ASD report fields**  
   https://docs.bentley.com/LiveContent/web/RAM%20Structural%20System-v2025/Help/en/Topic/RAM_Steel_Beam/Manual/c-rsssb_Smartbeam_Design_-_AISC_360_ASD.html  
   Shows model identity, location, load combo, M, V, Lb, Cb, utilization and controlling condition in detailed outputs.

These are **presentation references**, not sources for ANSI/AISC 360-10 numerical equations. All capacity equations and formula IDs in GeekCalculus are sourced exclusively from the checked-in `standards/aisc360-10-*.mjs` calculation/source modules and the AISC 360-10 reference registry.

## Report functionality

From Steel Design → Component → Symmetric I/H → AISC 360-10:

1. Select **Member Report · PDF** from the top-right toolbar.
2. Choose `Summary` or `Detailed`; select English or Vietnamese.
3. Enter optional project number, member mark, revision and calculated/checked names.
4. Select **Preview / Print / Save PDF**. The report opens as a standalone A4 HTML page; use **Print / Save as PDF** to produce a PDF through Chrome, Edge or another modern browser.
5. Alternatively, **Download HTML** for an offline, self-contained engineering calculation report. No Node, PHP, Docker, font asset or external network is required to view it.

The current `Export inputs & results` JSON action remains unchanged. Legacy Excel 360-05 comparison mode cannot be exported as an AISC 360-10 Member Design Report.

### Summary (compact single-member sheet)
- Project identification, section type/sketch, material origin, method and edition.
- Fy, Fu, E, G, h/bf/tw/tf and six signed force components in SI.
- Calculated design resistances, **individual** limit-state D/C values and clauses.
- Overall numerical status **PASS / FAIL / REVIEW_REQUIRED**, without conflating member and structural-model verification.
- All outstanding blockers, reference-material warnings, signature/review fields.

### Detailed (technical calculation notebook)
- Everything in Summary plus canonical A/I/S/Z/r/J/Cw and stability/bracing lengths.
- Each E/D/F/G/H limit state with original AISC formula identifiers/expressions from `FORMULAS`, source pages when present, status, design demand, nominal/available resistance, D/C and intermediate engine trace values.
- Preserves unsupported/not-applicable branches; never creates a silent PASS.
- F1-1 source of `Cb` and all inputs preserved; SAP source provenance (if supplied) is explicitly unverified.

## Safety / architecture

- `standards/aisc360-10-ih-report.mjs` is a **pure HTML renderer** and MUST NOT perform new resistance calculations. Values flow directly from `calculateIH36010` and canonical `calculateHISectionProperties`.
- `renderIHMemberReport({input,result,canonical,meta,mode,locale,sapSource})` is also exported from the independent NPM-style package `packages/aisc36010-member-design/dist/index.mjs`.
- All user metadata and dynamic trace fields are HTML-escaped; no external scripts or fonts.
- Stale/unavailable results are blocked at the UI, and the renderer rejects invalid edition/no canonical geometry.
- `Save as PDF` is client-side browser printing of an HTML report, **not** a claimed server-generated PDF or postprocessed PDF file. Use Chrome/Edge print dialog, A4, background graphics enabled for optimal appearance.
- The report is a **calculation reference**, not professional design approval or a SAP2000 model verification. Git-material reference grades remain `REVIEW_REQUIRED`.

## Remaining scope before released Member Design 1.0

The calculation package is still a **Draft release candidate** and not approved for construction until independent E7/F4/F5/G3 worked examples, D3 net-section tension and connection data, J10/weld/bolt checks, actual SAP2000 design-station parity and an engineer's approval are complete. A report can only document the source calculation's actual verification status.

# DeckSlab — Elastic M/V Audit and Construction/Service Strength Checks

## A — M/V Audit

- Six-span Euler–Bernoulli solver uses nonnegative uniform load on each span, ideal vertical supports and common EI. It evaluates M(x) = M0 + V0*x − q*x²/2 and V(x) = V0 − q*x. Exact flexural extrema lie at the span ends or V=0; exact shear extrema lie at the ends, using the correct side of each internal support.
- Audited single-span reference: Mmax=qL²/8, Vmax=qL/2.
- Audited two-span all-loaded reference (equal spans): Mmax=9qL²/128, Mmin=−qL²/8, |V|max=5qL/8.
- Global extrema are compared across all implemented Construction wet/bare and Service 1.4D / 1.2D+1.6L templates with ON/OFF span patterns, retaining the governing case, exact station and side.
- Fixed an error in per-span |V|max tables: absolute shear sometimes kept a negative signed value; output now holds positive magnitude and a separate signedValue. Cursor readout now preserves the LRFD combination name.
- Note construction sequential pouring, support flexibility, ponding, concentrated 150 lb/ft load and shoring are not modeled. Service is gravity subset only; continuous negative flexure demands are not supported by composite slab design without verified negative reinforcement.

## B — Construction bare steel deck strength (SDI FDDM2 / AISI S100)

- Required for flexure: actual profile, base-steel design thickness, steel grade Fy, *qualified effective* Sp and Sn including the governing local/distortional limitations, applicable code edition and profile-specific reference.
- For a source-qualified FDDM2 resistance calculation, LRFD φMn+ = φb Fy Sp, φMn− = φb Fy Sn. Default φb=0.90 is editable; using MPa*mm³/m/10⁶ yields kN·m/m.
- Effective S is NOT the gross section modulus from 02.1 or the gross plastic modulus from 02.2. Wet concrete is a construction load, not steel form capacity.
- SDI FDDM2 Table 1 published benchmark, 2×12 20 ga, Fy=40 ksi, Sp=0.3246 in³/ft, Sn=0.3295 in³/ft: φMn+=11,685.6 lb·in/ft and φMn−=11,862.0 lb·in/ft.
- Shear capacity must be independently qualified by manufacturer/AISI and confirmed, while web crippling at support, shoring, concentrated load, effective inertia/deflection, ponding and bearing remain REVIEW_REQUIRED.

## C — Composite deck-slab service strength (SDI C-2017 / SD-2022)

- Composite resistance requires shear transfer qualification from profile embossment K, approved shear-bond method, anchor-based method or actual T-CD testing and proper concrete/material input.
- Positive moment: accept actual certified φMn+ until automatic qualified composite design implementation is verified.
- Negative moment: certified φMn− requires confirmed top reinforcement and continuity, with ACI/SDI checks; default is REVIEW_REQUIRED even when a numerical capacity is entered.
- Shear: source-qualified φVn may be entered but does not replace longitudinal shear bond, punching/concentrated actions, service deflection and cracking.
- Numerical comparisons return SCREENING_ONLY, not design PASS, when input strengths are qualified. Missing limit-state checks remain individually REVIEW_REQUIRED.
- Independent Construction and Service inputs are exported with the existing JSON input snapshot.

## D — References and release boundaries

1. SDI Floor Deck Design Manual, FDDM2 (2020), section 2.1 and design property tables. https://sdi.org/publications/publications/design-manual/floor-deck-design-manual-second-edition-no-fddm2/
2. FDDM2 indexed PDF: https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf
3. SDI official standards register: https://sdi.org/codes-standards/sdi-standards/
4. ANSI/SDI C-2017 Construction §2.4.A and Composite §2.4.B; SD-2022 with Supplement 1 is the newer consolidated standard and requires a separate edition-specific implementation.
5. AISI S100 effective-section and cold-formed web crippling/shear provisions; selected project edition and section must be recorded.
6. ANSI/SDI T-CD-2022 testing of composite deck slabs: https://sdi.org/wp-content/uploads/2023/07/ANSI-SDI-T-CD-2022-Test-Standard-for-Composite-Steel-Deck-Slabs.pdf
7. Independent publication reproducing C-2017 construction LRFD cases: https://pmc.ncbi.nlm.nih.gov/articles/PMC10056878/

The searchable FDDM2 PDF was checked through indexed text, but PDF screenshots did not load. Manufacturer property certificates, standard tables' qualifications/footnotes and chosen code edition must be checked for actual engineering signoff. No unqualified default H50W1000 strengths are auto-filled.

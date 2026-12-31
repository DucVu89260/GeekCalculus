# Wind speed basis conversion · ASCE 7-10 C26.5

`asce7-10-wind-speed.mjs`, `convertWindSpeed(input)`. UI: `#/modules/loads/wind/speed-conversion`.
Written from the ASCE 7-10 commentary. No MecaWind code, resource or data is used by the engine or its tests. The program was run once for comparison during development; its results are not kept in the repository.

## Method and source

V2 = V1 · [G(t2)/G(t1)] · [R(T2)/R(T1)]

| Item | Printed / PDF page | Implementation |
| --- | --- | --- |
| Figure C26.5-1, Durst curve G(t) = Vt/V3600 | 509 / 556 | 26 readings, linear in log10(t), 1–3600 s, no extrapolation |
| Eq. C26.5-2, R(T) = 0.36 + 0.1 ln(12T) | 509 / 556 | Used on both sides, so equal periods give exactly 1 (R(50) = 0.99969) |
| Risk category return periods 300 / 700 / 1700 years | 510 / 557 | Presets |
| Table C26.5-6 | 540 / 587 | Independent check |

PDF SHA-256 `ae2997f7a31975965b33065ba54acbf4da441f4f821b2a97372d67c2bd1ca248`.

Curve reading: page rendered at 4x, axes located from the plot frame, line centre traced and fitted locally. Decade and 0.1 gridlines fell within 1.7 px of prediction (0.0014 in G). Readings are rounded to 0.001; allow about ±0.005 for the printed line. G(3600) = 1 by definition.

Fastest mile: t = 3600/V with V in mph. When it is the target, V is solved iteratively.

## Checks

| Check | Result |
| --- | --- |
| Table C26.5-6, fastest mile and 3-s gust, 11 rows, both directions | Within 1.5 mph. The 3-s result is always the higher one, by about 1 mph (1 %) on average |
| Table C26.5-6, 7-05 to 7-10, 11 rows | Within 0.6 mph, using the footnote's unrounded 108 and 114 mph for the first two rows (printed 110 and 115) |
| Independent second reading of the figure, 10 points | Within 0.003 |
| Separate Python implementation, 60,000 random cases | Relative difference below 1e-13 |
| QCVN 02:2022 Table 5.1, mean V3s,50/V10min,50 | Within 0.03 of G(3)/G(600) |

## Limits

- C26.5-2 was derived for non-hurricane regions of the United States. Vietnamese sites are treated as non-hurricane by project decision (2026-12-29). The output states this assumption; it is not a validation against Vietnamese typhoon data.
- The Durst curve is for open terrain (Exposure C).
- No terrain, height, importance-factor or directionality conversion.
- Overall status stays `REVIEW_REQUIRED`.

## Reference bases

25 presets, each with a status and, where available, a page or URL in `WIND_SPEED_BASES`.

| Status | Bases |
| --- | --- |
| `SOURCE_CHECKED` in ASCE 7-10 or the QCVN 02:2022 dataset | ASCE 7-93, 7-05, 7-10; QCVN V3s,50, V10min,50, V3s,20 |
| `SECONDARY_SOURCE`, a public page about the standard, cross-checked 2026-12-29 | ASCE 7-95, 7-98, 7-02, 7-16, 7-22; EN 1991-1-4; BS 6399-2; NBCC 2010, 2015; TCVN 2737:1995, 2737:2023 W3s,10 |

- BS CP3, CICIND 1999 and CICIND 2010 are not offered: their gust duration and return period could not be confirmed.
- ASCE 7-95 to 7-05 coastal hurricane contours are not true 50-year speeds.

## Vietnamese data

- Location picker: all 334 wind scopes of QCVN 02:2022 Table 5.1, 2022 administrative names.
- Return period between two Vietnamese bases: V_T = K_T V_50, clauses (5.2) and (5.3), Tables 5.2 and 5.3. The clauses and table titles were read in an IBST document that reproduces the QCVN text. The numbers come from secondary sources and must still be compared with the original tables.
- K for 3 s (5, 10, 20, 30, 40, 50, 100 years): 0.77, 0.84, 0.91, 0.95, 0.98, 1.00, 1.07, from Tap chi Xay dung 01.2025. The TCVN 2737:2023 pressure factor 0.852 equals (0.84/0.91) squared.
- K for 10 min (5, 10, 20, 30, 40, 50, 100 years): 0.85, 0.90, 0.95, 0.97, 0.99, 1.00, 1.04, from a search extract; only 0.95 was seen in a second source (HUCE journal, 2023).
- The tables stop at 100 years. Conversion to 300 years or more still uses C26.5-2 and carries its non-hurricane warning.
- `0.852` and similar factors apply to pressure, not speed.
- An amendment to QCVN 02:2022 with new administrative units was in draft; its status was not checked.

## Velocity pressure over height

`asce7-wind-pressure.mjs`, `windPressureProfile(input)`, on the same page. Output is q only, before gust-effect factor and pressure coefficients.

| Edition | q [N/m2] | Kz constants | Source |
| --- | --- | --- | --- |
| 7-05 | 0.613 Kz Kzt Kd V2 I (6-15) | 2.01; alpha 7 / 9.5 / 11.5; zg 1200 / 900 / 700 ft | S.K. Ghosh, ICC slides for the equation, alpha and importance factor; 0.87 also in [Hexagon help](https://docs.hexagonppm.com/r/en-US/CodeCalc-Help/25/313101). zg as in 7-10. |
| 7-10 | 0.613 Kz Kzt Kd V2 (27.3-1) | Same | Repository PDF, printed p. 260-261, 299 |
| 7-16 | 0.613 Kz Kzt Kd Ke V2 (26.10-1) | Same | [ASCE branch slides](https://branches.asce.org/northeasttexas/sites/branches.asce.org.northeasttexas/files/ASCE7-16_PPT_2021.pdf), [constants](https://prose-eng.com/resources/asce-7-22-mwfrs-wind-load-changes) |
| 7-22 | 0.613 Kz Kzt Ke V2 (26.10-1); Kd moves to the pressure equation | 2.41; alpha 7.5 / 9.8 / 11.5; zg 3280 / 2460 / 1935 ft | [ICC](https://www.iccsafe.org/wp-content/uploads/DemystifyingLoads_24IBC_ASCE7-22_EC-85122-Part2.pdf), [constants](https://prose-eng.com/resources/asce-7-22-mwfrs-wind-load-changes) |

- Low-rise option (Envelope Procedure, h up to 60 ft): Exposure B uses z of at least 30 ft in 7-05 and 7-10, and Kz = 0.70 below 30 ft in 7-16 and 7-22.
- Ke = exp(-0.000119 zg), zg in m. The expression was not found in a readable source; it reproduces the tabulated 7-16 values within 0.01. 7-05 and 7-10 have no Ke.
- 7-05 importance factor, non-hurricane: 0.87 / 1.00 / 1.15 / 1.15.
- Checks: 7-10 table values at 8 heights; 7-22 table values at 8 heights as reproduced by ICC; hand values at 10 m for each edition; equality with the Chapter 27 kernel.
- The 7-05, 7-16 and 7-22 originals were not read. These editions carry `EDITION_SECONDARY_SOURCE`.

## Optional QCVN 02:2022 step of the wind calculators

`wind/vietnam-basis.mjs`, component `WindVietnamBasis.vue`: fills V and the exposure on every wind page. Off by default.

- W0 and V3s,50 come from `qcvn02-2022-locations.json`. V3s,20 = sqrt(k W0 / 0.0613), TCVN 2737:2023, 10.2.3.
- V(T) = V3s,20 R(T) / R(20), or sqrt(k) V3s,50 R(T) / R(50), with R from ASCE 7-10 Eq. C26.5-2, or V3s,20 times an entered factor (default 1.385). For 125 daN/m2 and 700 years: 62.84, 63.20 and 62.54 m/s.
- T by edition: 7-10 300/700/1700/1700 years; 7-16 and 7-22 300/700/1700/3000, secondary sources. The ratio of C26.5-2 is applied to all three; it was read in 7-10 only.
- Terrain A, B, C of TCVN 2737:2023 Table 8 has the same alpha, zg and zmin as Exposure D, C, B of ASCE 7-10 Table 26.9-1.
- Service life factors k (0.61 to 1) were supplied by the user; the original table was not read. A note appears when k is below 1.
- Checks: `frontend/vue/tests/wind-report.test.js`, hand values.

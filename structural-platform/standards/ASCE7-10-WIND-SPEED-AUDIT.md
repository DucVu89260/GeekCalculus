# Wind speed basis conversion · ASCE 7-10 C26.5

`asce7-10-wind-speed.mjs`, `convertWindSpeed(input)`. UI: `#/modules/loads/wind/speed-conversion`.
Written from the ASCE 7-10 commentary. No MecaWind code, resource or data is used by the engine; the program was only run, and its displayed results kept as comparison cases.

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
| MecaWind v1002, 10 return-period cases | Equal to the displayed two decimals |
| MecaWind v1002, 10 gust cases | Within 0.8 % |
| QCVN 02:2022 Table 5.1, mean V3s,50/V10min,50 | Within 0.03 of G(3)/G(600) |

Known differences from MecaWind v1002:
- 3600 s: MecaWind gives V3/V3600 = 1.511; the figure reads 1.522.
- ASCE 7-93: MecaWind fixes the gust at 50 s for every speed. 85 mph becomes 102.07; Table C26.5-6 lists 100.
- Gust above 3600 s and T = 1 year are calculated by MecaWind and rejected here.

## Limits

- C26.5-2 was derived for non-hurricane regions of the United States. It is not validated for Vietnamese typhoon regions.
- The Durst curve is for open terrain (Exposure C).
- No terrain, height, importance-factor or directionality conversion.
- Overall status stays `REVIEW_REQUIRED`.

## Reference bases

28 presets, each with a status and, where available, a page or URL in `WIND_SPEED_BASES`.

| Status | Bases |
| --- | --- |
| `SOURCE_CHECKED` in ASCE 7-10 or the QCVN 02:2022 dataset | ASCE 7-93, 7-05, 7-10; QCVN V3s,50, V10min,50, V3s,20 |
| `SECONDARY_SOURCE`, a public page about the standard, cross-checked 2026-12-29 | ASCE 7-95, 7-98, 7-02, 7-16, 7-22; EN 1991-1-4; BS 6399-2; NBCC 2010, 2015; TCVN 2737:1995, 2737:2023 W3s,10 |
| `SOURCE_NOT_CHECKED` | BS CP3, CICIND 1999, CICIND 2010 |

- CICIND 1999: public sources on the CICIND steel code give an hourly mean, without naming the edition. MecaWind uses 600 s. 3600 s is used here; confirm in the code.
- ASCE 7-95 to 7-05 coastal hurricane contours are not true 50-year speeds.

## Vietnamese data

- Location picker: all 334 wind scopes of QCVN 02:2022 Table 5.1, 2022 administrative names.
- Return period between two Vietnamese bases: V_T = K_T V_50, clauses (5.2) and (5.3), Tables 5.2 and 5.3. The clauses and table titles were read in an IBST document that reproduces the QCVN text. The numbers come from secondary sources and must still be compared with the original tables.
- K for 3 s (5, 10, 20, 30, 40, 50, 100 years): 0.77, 0.84, 0.91, 0.95, 0.98, 1.00, 1.07, from Tap chi Xay dung 01.2025. The TCVN 2737:2023 pressure factor 0.852 equals (0.84/0.91) squared.
- K for 10 min (5, 10, 20, 30, 40, 50, 100 years): 0.85, 0.90, 0.95, 0.97, 0.99, 1.00, 1.04, from a search extract; only 0.95 was seen in a second source (HUCE journal, 2023).
- The tables stop at 100 years. Conversion to 300 years or more still uses C26.5-2 and carries its non-hurricane warning.
- `0.852` and similar factors apply to pressure, not speed.
- An amendment to QCVN 02:2022 with new administrative units was in draft; its status was not checked.

# Connection engine and modules: sources and choices

Units N, mm, MPa. The interface offers AISC 360-10 only. `EDITIONS` in `engine/core.mjs` also holds 360-16 and 360-22 for later use.

## Read directly

| Source | Used for |
|---|---|
| AISC 360-10, Chapters D, F11, F13, G2.1, J, K, metric tables J2.3 to J2.5, J3.1M to J3.5M | all strengths |
| AISC 360-16, same chapters | values of the 360-16 edition |
| Design Guide 29 (2014) | uniform force method, N + 4M/L, worked examples used as tests |
| AISC 341-16, Table D1.1, E2, E3 | `modules/seismic.mjs`: beam and column limits, panel zone, strong column ratio |
| Design Guide 1, 3rd edition (2024) | column bases, anchor rods, shear lugs, worked examples used as tests |

## From general knowledge, document not available

| Item | Where | Check before relying on it |
|---|---|---|
| AISC Manual, 14th edition: conventional shear tab eccentricity and plate limit, prying, coped beams, seats, Whitmore width | `engine/plates.mjs`, `modules/shear.mjs`; cited as "AISC Manual Part n" | compare with the Manual. Prying, Whitmore and the group coefficients agree with the values printed in Design Guide 29 |
| AISC 358-16, chapters 5 and 8 | `modules/seismic.mjs`; the RBS limits, M_pr and C_pr were read from the AISC web copy, the rest of both chapters from secondary sources. Every report says so | compare with the standard |
| ACI 318-19, Chapter 17 | `engine/anchors.mjs`, as presented in Design Guide 1. Cracked concrete, breakout, pullout, blowout, pryout, interaction. Not covered: seismic anchors 17.10, splitting | compare with ACI 318-19 |
| AISI S100-16 J3.3.1, J6.1 | purlin cleat web bearing and shear-out | compare with the standard |
| JIS G 3192 sizes, steel grades | `modules/library.mjs`; A, Z and k are computed from size and fillet radius; F_y and F_u are the values for t ≤ 16 mm | mill certificate or the standard of the grade |
| AISC 360-22 | every value repeats 360-16 | not compared with the standard, not in the interface |

## Choices

- Bolts J3.6, J3.10: the strength of a line is the sum of the bolts, each the lesser of shear, bearing and tearout. Eccentric groups use the least bolt for every bolt.
- Eccentric groups: instantaneous centre with R = Rult(1 − e^(−10Δ))^0.55, Δmax 8.6 mm, for bolts and Eq. J2-5 to J2-9 for fillets; the elastic method can be selected.
- Bolts 8.8 and 10.9 follow the general material rows of Table J3.2 (0.75, 0.450, 0.563 of Fub); every report says so.
- AISC 360-10M prints Fnv = 457 MPa for A325M-X and A490M-N, and 188 MPa for A307; 360-16M prints 469 and 186. Each edition uses its own value.
- Net width of holes: hole plus 2 mm, B4.3b. The splice plate limit Ae ≤ 0.85Ag of J4.1 applies to 360-10 only.
- Slip: hf = 1.0, Du = 1.13, Class A 0.30 and Class B 0.50.
- Bolted splices: the flange plates take the whole moment; the web plates take the shear at its eccentricity and the web share of the axial force.
- Panel zone: Eq. J10-9 and J10-10, without the frame stability alternative (J10-11, J10-12).
- Column bases: anchor checks in ASD multiply the service forces by a load factor given in the form (1.5), because ACI 318 is a strength design code. The plate width that bends at the tension rods is smaller than in Design Guide 1.
- HSS, Chapter K: the limits of validity are detailing rules; outside them the tables do not apply. In overlapped K joints only the longitudinal sides of the weld count.
- Seismic modules use LRFD resistance factors in both methods.
- `modules/autosize.mjs` changes thicknesses, bolt size, rows and fillet legs only. It searches step by step, so it finds a passing design, not proven to be the lightest.
- Default forms pass all checks in LRFD; they are examples, not recommendations.

## Tests

`tests/engine.test.mjs` and `tests/bracing-seismic.test.mjs`: printed examples of Design Guide 29 and a published RBS modulus. `tests/bases.test.mjs`: Design Guide 1 examples 4.7-2, 4.7-3, 4.7-5, 4.7-11. `tests/autosize.test.mjs`: section areas against published ones, and sizing of every calculator. `tests/modules.test.mjs`: every option of every calculator in both methods and all editions; each printed substitution is evaluated and must equal the value used.

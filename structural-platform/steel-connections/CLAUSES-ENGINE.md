# Connection engine and modules: sources and choices

Units N, mm, MPa. The interface offers AISC 360-10 only. `EDITIONS` in `engine/core.mjs` also holds 360-16 and 360-22 for later use.

## Read directly

| Source | Used for |
|---|---|
| AISC 360-10, Chapters D, F11, F13, G2.1, J, K, metric tables J2.3 to J2.5, J3.1M to J3.5M | all strengths |
| AISC 360-16, same chapters | values of the 360-16 edition |
| Design Guide 29 (2014) | uniform force method, N + 4M/L, worked examples used as tests |
| Design Guide 1, 3rd edition (2024) | column bases, anchor rods, shear lugs, worked examples used as tests |

## From general knowledge, document not available

| Item | Where | Check before relying on it |
|---|---|---|
| AISC Manual, 14th edition: conventional shear tab eccentricity and plate limit, prying, coped beams, seats, Whitmore width | `engine/plates.mjs`, `modules/shear.mjs`; cited as "AISC Manual Part n" | compare with the Manual. Prying, Whitmore and the group coefficients agree with the values printed in Design Guide 29 |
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
- Default forms pass all checks in LRFD; they are examples, not recommendations.

## Tests

`tests/engine.test.mjs`: printed examples of Design Guide 29. `tests/modules.test.mjs`: every option of every calculator in both methods and all editions; each printed substitution is evaluated and must equal the value used.

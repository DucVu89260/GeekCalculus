/**
 * DeckSlab LRFD resistance-factor registry.
 * These are phi RESISTANCE factors, not load factors gamma.
 * Web crippling uses the load-case-specific Table G5-5 phi and
 * ACI non-tension-controlled flexure requires a strain-dependent phi.
 *
 * Project code baseline:
 * AISI S100-16 (2020) with Supplement 3 (S3-22)
 * ANSI/SDI C-2017
 * ACI 318-19
 */
export const DECK_LRFD_METHOD = 'LRFD'
export const DECK_PHI = Object.freeze({
  aisiNonBoxFlexure: 0.90,
  aisiShearUnstiffened: 0.90,
  sdiPrequalifiedCompositeFlexure: 0.85,
  aciTensionControlledFlexure: 0.90,
  aciConcreteShear: 0.75,
})
export const DECK_PHI_REFERENCES = Object.freeze({
  aisiNonBoxFlexure:'AISI S100-16 (2020), Chapter F – non-box flexure',
  aisiShearUnstiffened:'AISI S100-16 (2020) w/S3-22, G2 – B4-qualified web',
  aisiWebCrippling:'AISI S100-16 (2020), Table G5-5 – varies by case and fastening',
  sdiPrequalifiedCompositeFlexure:'ANSI/SDI C-2017, Appendix 2 – qualified K',
  aciTensionControlledFlexure:'ACI 318-19, Table 21.2.2 – tension-controlled only',
  aciConcreteShear:'ACI 318-19, Chapter 21 – ordinary concrete shear',
})
/** ANSI/SDI C-2017 §2.1: f'c >= 21 MPa (3000 psi); concrete may be stronger, but
 * no more than 42 MPa (6000 psi) is used to compute deck-slab strength. */
export const SDI_FC_MIN_MPA = 21
export const SDI_FC_MAX_MPA = 42
export const sdiStrengthFc = fcMPa => Math.min(fcMPa, SDI_FC_MAX_MPA)
/** SDI beta1, SI form of 1.05 - 0.05 f'c(ksi), bounded to 0.65..0.85. */
export const sdiBeta1 = fcMPa => Math.min(.85, Math.max(.65, 1.05 - .05*fcMPa/6.894757))
export const DECK_LRFD_NOTE =
  'LRFD (Load and Resistance Factor Design) for Construction and Service strength checks: factored load effects Mu, Vu are compared with available strengths φMn, φVn. φ is a resistance reduction factor and varies with the limit state; it is not a load factor. Deflection uses unfactored service loads and verified stiffness.'

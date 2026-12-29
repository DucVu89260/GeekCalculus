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
export const DECK_LRFD_NOTE =
  'LRFD (Load and Resistance Factor Design) for Construction and Service strength checks: factored load effects Mu, Vu are compared with available strengths φMn, φVn. φ is a resistance reduction factor and varies with the limit state; it is not a load factor. Deflection uses unfactored service loads and verified stiffness.'

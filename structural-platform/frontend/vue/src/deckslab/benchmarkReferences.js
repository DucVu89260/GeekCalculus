/**
 * DeckSlab benchmark provenance.
 *
 * DATA-SDI records are excerpts from FDDM2 published tabulations (not solver outputs).
 * THEORY records are independent classical Euler–Bernoulli reference solutions.
 * ASCE-SCENARIO records are derived numerical load examples using a subset of
 * ASCE 7-16 §2.3.1; these are NOT copied published worked examples.
 */
export const REFERENCE_SOURCES = Object.freeze({
  fddm2: 'https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf',
  fddm2Landing: 'https://sdi.org/publications/publications/design-manual/floor-deck-design-manual-second-edition-no-fddm2/',
  asce7: 'https://shop.iccsafe.org/media/wysiwyg/material/4034S18-Sample.pdf',
});
export const FDDM2_REFERENCES = Object.freeze([
  {
    id:'FDDM2-UNSHORED-1.5X6-20GA',
    type:'DATA-SDI', stage:'construction',
    source:'SDI FDDM2', table:'Maximum Unshored Clear Span, 1.5 x 6 (20 ga), 4.50 in slab total',
    sourcePageLabel:'5-? (lookup table; verify page label before release)',
    description:'20 ga, 1.5 x 6 deck with 4.50 in total slab: 1 / 2 / 3-span limits',
    referenceSpansFeet:[5+11/12,6+1/12,6+3/12],
    notes:'Compare only table lookup or span screening when manufacturer/profile is exactly equivalent. Does not validate forces or deck flexural resistance.',
  },
  {
    id:'FDDM2-SERVICE-TABLE-6K-22GA',
    type:'DATA-SDI',stage:'service',
    source:'SDI FDDM2', table:'6K: Composite Deck-Slab Factored Superimposed Load (LRFD), psf',
    sourcePageLabel:'5-106',profile:'2 x 12, 22 ga',FyKsi:40,fcPsi:3000,concretePcf:145,
    slabTotalIn:4.5,spanFt:8,slabDeadPsf:45,allowableFactoredSuperimposedPsf:315,
    note:'315 psf is table factored superimposed load capacity, not raw bending moment or total (D+L). Must not be used as the elastic solver M reference.',
  },
  {
    id:'FDDM2-SERVICE-TABLE-6L-22GA',
    type:'DATA-SDI',stage:'service',
    source:'SDI FDDM2', table:'6L: Composite Deck-Slab Factored Superimposed Load (LRFD), psf',
    sourcePageLabel:'5-110',profile:'3 x 12, 22 ga',FyKsi:40,fcPsi:3000,concretePcf:145,
    slabTotalIn:6,spanFt:10,slabDeadPsf:57,allowableFactoredSuperimposedPsf:273,
    note:'Publication capacity at the specified profile and span; no interpolation and no comparison to solver shear or M without verified capacity model.',
  },
]);
export const ASCE_EXAMPLE = Object.freeze({
 id:'ASCE7-16-2.3.1-D-L-ONEWAY',
 type:'ASCE-SCENARIO', edition:'ASCE 7-16', clause:'§2.3.1 strength design subset',
 deadKnM2:2.0,liveKnM2:3.0,stripWidthM:1,
 loadFactors:{dead:1.2,live:1.6},
 wUltimateKnM:7.2,
 spansM:[2.5],
 expectedMplusKnM:5.625,
 expectedShearKn:9,
 expectedSupportReactionsKn:[9,9],
 scope:'Worked numerical scenario using published combination; not a verbatim ASCE worked example.',
});
export const EXACT_EQUAL_SPAN_HOGGING_COEFFICIENTS = Object.freeze({
  1:[],
  2:[-1/8],
  3:[-1/10,-1/10],
  4:[-3/28,-1/14,-3/28],
  5:[-2/19,-3/38,-3/38,-2/19],
  6:[-11/104,-1/13,-9/104,-1/13,-11/104],
});

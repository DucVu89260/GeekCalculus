/** SDI FDDM2 (2020), Section 2.1.3: construction minimum load cases.
 * Nominal values use the SDI published rounded SI equivalents for the UI.
 * Alternative load cases MUST NOT be added to one another.
 * Source: https://sdi.org/wp-content/uploads/2024/03/FDDM2-072623.pdf
 */
export const SDI_CONSTRUCTION_DEFAULTS = Object.freeze({
  wetConcreteUniformKnM2: 0.958, // 20 psf = 0.9576 kN/m²
  bareDeckUniformKnM2: 2.394, // 50 psf = 2.3940 kN/m²
  workerPointKnPerMeterStrip: 2.189, // 150 lb/ft deck width = 2.1888 kN / 1 m strip
  heavyUniformReferenceKnM2: 3.591, // 75 psf = 3.5910 kN/m²: alternative, NOT minimum
});
export const SDI_CONSTRUCTION_SOURCE = 'SDI FDDM2, Section 2.1.3, Construction Loading; ANSI/SDI C-2017 §2.4';

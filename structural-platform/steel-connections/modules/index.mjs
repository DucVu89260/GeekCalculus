/** All connection calculators, by catalogue id. */
import { boltGroup, weldGroup } from './groups.mjs'
import { doubleAngle, shearEndPlate, shearTab, singleAngle, stiffenedSeat, unstiffenedSeat } from './shear.mjs'
import { beamSplice, boltedFlangePlate, columnSplice, directWelded, weldedBeamSplice, weldedColumnSplice, weldedFlangePlate } from './moment.mjs'

export const CALCULATORS = Object.fromEntries([boltGroup, weldGroup, shearTab, doubleAngle, singleAngle, shearEndPlate, unstiffenedSeat, stiffenedSeat,
  boltedFlangePlate, weldedFlangePlate, directWelded, beamSplice, columnSplice, weldedBeamSplice, weldedColumnSplice].map(c => [c.id, c]))

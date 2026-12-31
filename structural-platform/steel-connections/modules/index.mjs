/** All connection calculators, by catalogue id. */
import { boltGroup, weldGroup } from './groups.mjs'
import { doubleAngle, shearEndPlate, shearTab, singleAngle, stiffenedSeat, unstiffenedSeat } from './shear.mjs'
import { beamSplice, boltedFlangePlate, columnSplice, directWelded, weldedBeamSplice, weldedColumnSplice, weldedFlangePlate } from './moment.mjs'
import { expansionAnchor, headedAnchor, hookedAnchor, momentBase, shearLug, simpleBase } from './bases.mjs'
import { hssKN, hssLongitudinal, hssTransverse, hssTY, hssX } from './hss.mjs'
import { braceGusset, clevisPin, hssGusset } from './bracing.mjs'
import { rbs, wufw } from './seismic.mjs'
import { hanger, purlinCleat, supportBracket } from './industrial.mjs'

export const CALCULATORS = Object.fromEntries([boltGroup, weldGroup, shearTab, doubleAngle, singleAngle, shearEndPlate, unstiffenedSeat, stiffenedSeat,
  boltedFlangePlate, weldedFlangePlate, directWelded, beamSplice, columnSplice, weldedBeamSplice, weldedColumnSplice,
  simpleBase, momentBase, shearLug, headedAnchor, hookedAnchor, expansionAnchor,
  hssTY, hssX, hssKN, hssLongitudinal, hssTransverse,
  braceGusset, hssGusset, clevisPin, rbs, wufw, supportBracket, hanger, purlinCleat].map(c => [c.id, c]))

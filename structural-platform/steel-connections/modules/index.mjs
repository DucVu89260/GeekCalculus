/** All connection calculators, by catalogue id. */
import { boltGroup, weldGroup } from './groups.mjs'
import { doubleAngle, shearEndPlate, shearTab, singleAngle, stiffenedSeat, unstiffenedSeat } from './shear.mjs'
import { beamSplice, boltedFlangePlate, columnSplice, directWelded, weldedBeamSplice, weldedColumnSplice, weldedFlangePlate } from './moment.mjs'
import { expansionAnchor, headedAnchor, hookedAnchor, momentBase, shearLug, simpleBase } from './bases.mjs'
import { hssKN, hssLongitudinal, hssTransverse, hssTY, hssX } from './hss.mjs'
import { braceGusset, clevisPin, hssGusset } from './bracing.mjs'
import { rbs, wufw } from './seismic.mjs'
import { hanger, purlinCleat, supportBracket } from './industrial.mjs'
import { screwAnchor, undercutAnchor } from './post-installed.mjs'
import { adhesiveAnchor } from './adhesive.mjs'
import { stiffenedBase } from './stiffened-base.mjs'
import { embeddedPlate } from './embedded-plate.mjs'
import { flushEndPlate } from './flush-end-plate.mjs'
import { flangeAngleMoment } from './flange-angle.mjs'
import { partiallyRestrained } from './pr-moment.mjs'
import { doubleTeeMoment } from './double-tee.mjs'
import { haunchedKnee } from './haunch-knee.mjs'
import { hssSplice } from './hss-splice.mjs'
import { hssThroughPlate } from './hss-through-plate.mjs'
import { hssFaceBolted } from './hss-face-bolted.mjs'
import { trussNode } from './truss-node.mjs'
import { crossBrace } from './cross-brace.mjs'
import { craneRail } from './crane-rail.mjs'
import { facadeAttachment } from './facade.mjs'
import { beamColumnJoint } from './joint.mjs'

export const CALCULATORS = Object.fromEntries([boltGroup, weldGroup, shearTab, doubleAngle, singleAngle, shearEndPlate, unstiffenedSeat, stiffenedSeat,
  boltedFlangePlate, weldedFlangePlate, directWelded, beamSplice, columnSplice, weldedBeamSplice, weldedColumnSplice,
  simpleBase, momentBase, shearLug, headedAnchor, hookedAnchor, expansionAnchor,
  hssTY, hssX, hssKN, hssLongitudinal, hssTransverse,
  braceGusset, hssGusset, clevisPin, rbs, wufw, supportBracket, hanger, purlinCleat,
  undercutAnchor, screwAnchor, adhesiveAnchor, stiffenedBase, embeddedPlate,
  flushEndPlate, flangeAngleMoment, partiallyRestrained, doubleTeeMoment, haunchedKnee,
  hssSplice, hssThroughPlate, hssFaceBolted, trussNode, crossBrace, craneRail, facadeAttachment, beamColumnJoint].map(c => [c.id, c]))

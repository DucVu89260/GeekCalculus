"""List every frame object with its section, ends and supports; no geometry, force or design reads."""
from datetime import datetime, timezone
from math import dist
from ..member_forces.sap2000 import SapError, outputs
from .contract import API_NAME, BUILD_ID, UNITS
from .section_types import classify_section


def restraint(sap, point):
    """Six support flags in point local axes, or None when SAP2000 cannot report them."""
    try:
        flags, = outputs(sap.model.PointObj.GetRestraint(point), 1)
    except Exception:
        return None
    return [bool(f) for f in flags] if isinstance(flags, (list, tuple)) and len(flags) == 6 else None


def section_entry(sap, name):
    code, = outputs(sap.model.PropFrame.GetTypeOAPI(name), 1)
    kind = classify_section(sap.section_type_names.get(code, 'Unknown'), code)
    parts = []
    if kind['key'] == 'nonprismatic':
        count, starts, ends, *_ = outputs(sap.model.PropFrame.GetNonPrismatic(name), 10)
        if count < 1 or len(starts or ()) != count or len(ends or ()) != count:
            raise SapError('Invalid nonprismatic section definition: '+name)
        parts = list(dict.fromkeys([*starts, *ends]))
    return {'type': kind['key'], 'label': kind['sap_label'], 'components': parts}


def inventory(sap, units_session):
    before = sap.model_info()
    names = sap.names(sap.model.FrameObj)
    frames, points, sections = [], {}, {}
    with units_session(sap):
        for frame in names:
            section, auto = outputs(sap.model.FrameObj.GetSection(frame), 2)
            ends = outputs(sap.model.FrameObj.GetPoints(frame), 2)
            for point in ends:
                if point not in points:
                    points[point] = {'xyz': [float(v) for v in outputs(sap.model.PointObj.GetCoordCartesian(point, 'Global'), 3)],
                                     'restraint': restraint(sap, point)}
            pending = [section]
            while pending:
                name = pending.pop()
                if name and name not in sections:
                    sections[name] = section_entry(sap, name)
                    pending += sections[name]['components']
            frames.append({'frame': frame, 'section': section, 'auto_select': auto or '', 'point_i': ends[0], 'point_j': ends[1],
                           'length_m': dist(points[ends[0]]['xyz'], points[ends[1]]['xyz'])})
    if sap.model.GetModelFilename() != before['model']:
        raise SapError('SAP2000_MODEL_CHANGED: Model changed while listing frames')
    return {**before, 'api_name': API_NAME, 'build_id': BUILD_ID, 'units': UNITS, 'extracted_at': datetime.now(timezone.utc).isoformat(),
            'frames': frames, 'points': points, 'sections': sections, 'selected': sap.selection()}

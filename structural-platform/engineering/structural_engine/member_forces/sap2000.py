"""Read-only SAP2000 adapter using the direct .NET DLL/PID transport.

The .NET bridge normalizes ref/out arguments before the trailing CSI return code.
No analysis, file opening/saving, object selection or model edits are performed.
"""
from __future__ import annotations

from contextlib import contextmanager
import re
from math import dist
from .contract import TARGET_SAP2000_VERSION
from datetime import datetime, timezone
from pathlib import PureWindowsPath
from .models import Dataset, ForceRow, MissingResult, MemberInfo, SectionPart, Model, Name
from pydantic import Field, ValidationError
from typing import Annotated, Literal


class SapError(RuntimeError):
    pass


class OutputCase(Model):
    name: Name
    kind: Literal['case', 'combination']


class ExtractionRequest(Model):
    output_cases: Annotated[list[OutputCase], Field(min_length=1, max_length=2000)]
    # Omit frames to read the current SAP2000 object selection.
    frames: Annotated[list[Name] | None, Field(min_length=1, max_length=1000)] = None
    expected_model: Name | None = None
    # 'ends' keeps the first and last exported station of every output/step, with the full force vector.
    stations: Literal['all', 'ends'] = 'all'


def end_rows(values):
    """Rows at the lowest/highest object station per step; ties (element joints) are all kept."""
    limits = {}
    for row in values:
        low, high = limits.get(row[5:7], (row[1], row[1]))
        limits[row[5:7]] = min(low, row[1]), max(high, row[1])
    return [row for row in values if row[1] in limits[row[5:7]]]


def outputs(result, count):
    call = getattr(result, 'call', '') or 'SAP2000 API'
    if not isinstance(result, (tuple, list)) or len(result) != count + 1:
        size = len(result) if isinstance(result, (tuple, list)) else type(result).__name__
        raise SapError(f'SAP2000_API_SIGNATURE: {call} returned {size} values, expected {count + 1}. Run diagnose-sap2000-v2.cmd')
    if result[-1] != 0:
        raise SapError(f'SAP2000_API_CALL: {call} failed (return code {str(result[-1])[:20]}). Run diagnose-sap2000-v2.cmd')
    return result[:-1]


def checked(code):
    if code != 0:
        raise SapError('SAP2000 API operation failed')


class Sap2000:
    def __init__(self, model, connection_pid=None, section_type_names=None):
        self.model = model
        self.connection_pid = connection_pid
        self.section_type_names = section_type_names or {}

    def verify_version(self):
        version, version_number = outputs(com_operation('SAP2000_GET_VERSION', self.model.GetVersion), 2)
        if not isinstance(version, str) or not re.search(r'(?<![\d.])26\.2\.0(?![\d.])', version):
            raise SapError('API_IF_SAP26.2.0_V1 requires SAP2000 ' + TARGET_SAP2000_VERSION + '; reported version: ' + str(version)[:100])
        return TARGET_SAP2000_VERSION

    def model_info(self):
        from .contract import API_NAME
        filename = self.model.GetModelFilename()
        return {'api_name': API_NAME, 'sap2000_version': TARGET_SAP2000_VERSION,
                'model': filename, 'filename': PureWindowsPath(filename).name, 'pid': self.connection_pid,
                'locked': bool(self.model.GetModelIsLocked())}

    def names(self, interface):
        count, names = outputs(interface.GetNameList(), 2)
        if count != len(names or ()):
            raise SapError('SAP2000 returned inconsistent name counts')
        return list(names or ())

    def cases(self):
        statuses = outputs(self.model.Analyze.GetCaseStatus(), 3)
        count, names, states = statuses
        if count != len(names or ()) or count != len(states or ()):
            raise SapError('SAP2000 returned inconsistent analysis status counts')
        state = dict(zip(names or (), states or ()))
        return ([{'name': n, 'kind': 'case', 'analysis_status': state.get(n), 'results_available': state.get(n) == 4}
                 for n in self.names(self.model.LoadCases)] +
                [{'name': n, 'kind': 'combination', 'analysis_status': None, 'results_available': None}
                 for n in self.names(self.model.RespCombo)])

    def concurrency(self, case, visiting=None, statuses=None):
        # Spectrum/modal/SRSS/absolute/envelope outputs cannot form an action vector.
        visiting = set() if visiting is None else visiting
        statuses = {c['name']: c['results_available'] for c in self.cases() if c['kind'] == 'case'} if statuses is None else statuses
        key = (case.name, case.kind)
        if key in visiting:
            raise SapError('Cyclic SAP2000 output combination')
        if case.kind == 'case':
            if statuses.get(case.name) is not True:
                raise SapError('An underlying analysis case has no finished results')
            case_type, subtype = outputs(self.model.LoadCases.GetTypeOAPI(case.name), 2)
            return 'concurrent' if case_type in (1, 2, 5, 6) else 'nonconcurrent'
        combo_type, = outputs(self.model.RespCombo.GetTypeOAPI(case.name), 1)
        if combo_type != 0:
            return 'nonconcurrent'
        count, kinds, names, factors = outputs(self.model.RespCombo.GetCaseList(case.name), 4)
        if count < 1 or any(len(x or ()) != count for x in (kinds, names, factors)):
            raise SapError('Invalid SAP2000 combination definition')
        for kind, name, factor in zip(kinds, names, factors):
            if factor == 0:
                continue
            if kind not in (0, 1):
                return 'unknown'
            child = OutputCase(name=name, kind='case' if kind == 0 else 'combination')
            if child.kind == 'case':
                if statuses.get(name) is not True:
                    raise SapError('An underlying analysis case has no finished results')
                case_type, subtype = outputs(self.model.LoadCases.GetTypeOAPI(name), 2)
                if case_type not in (1, 2):
                    return 'nonconcurrent'
            elif self.concurrency(child, visiting | {key}, statuses) != 'concurrent':
                return 'nonconcurrent'
        return 'concurrent'

    def missing_dependencies(self, case, statuses, visiting=None):
        visiting = set() if visiting is None else visiting
        key = (case.name, case.kind)
        if key in visiting:
            raise SapError('Cyclic SAP2000 output combination')
        if case.kind == 'case':
            return [] if statuses.get(case.name) is True else [case.name]
        count, kinds, names, factors = outputs(self.model.RespCombo.GetCaseList(case.name), 4)
        if count < 1 or any(len(x or ()) != count for x in (kinds, names, factors)):
            raise SapError('Invalid SAP2000 combination definition')
        missing = []
        for kind, name, factor in zip(kinds, names, factors):
            if kind not in (0, 1):
                raise SapError('Unsupported SAP2000 combination constituent type')
            if factor == 0:
                continue
            missing.extend(self.missing_dependencies(
                OutputCase(name=name, kind='case' if kind == 0 else 'combination'),
                statuses, visiting | {key}))
        return list(dict.fromkeys(missing))

    def selection(self):
        count, types, names = outputs(self.model.SelectObj.GetSelected(), 3)
        if count != len(types or ()) or count != len(names or ()):
            raise SapError('SAP2000 returned inconsistent selection counts')
        return [n for t, n in zip(types or (), names or ()) if t == 2]

    def member_info(self, frames=None):
        frames = list(dict.fromkeys(self.selection() if frames is None else frames))
        if len(frames) > 1000 or set(frames) - set(self.names(self.model.FrameObj)):
            raise SapError('Invalid frame selection for section metadata')
        definitions = {}
        def property_type(name):
            if name not in definitions:
                code, = outputs(self.model.PropFrame.GetTypeOAPI(name), 1)
                definitions[name] = (code, self.section_type_names.get(code, 'Type_'+str(code)))
            return definitions[name]
        result = []
        for frame in frames:
            section, auto = outputs(self.model.FrameObj.GetSection(frame), 2)
            code, kind = property_type(section)
            point_i, point_j = outputs(self.model.FrameObj.GetPoints(frame), 2)
            coord_i = outputs(self.model.PointObj.GetCoordCartesian(point_i, 'Global'), 3)
            coord_j = outputs(self.model.PointObj.GetCoordCartesian(point_j, 'Global'), 3)
            member_length = dist(coord_i, coord_j)
            components = []
            normalized_kind = kind.upper().replace('_', '').replace(' ', '')
            # SAP2000 eFramePropType names Nonprismatic properties 'Variable'.
            if normalized_kind == 'VARIABLE' or 'NONPRISMATIC' in normalized_kind:
                count, starts, ends, lengths, length_types, ei33, ei22, color, notes, guid = outputs(
                    self.model.PropFrame.GetNonPrismatic(section), 10)
                if count < 1 or any(len(c or ()) != count for c in (starts,ends,lengths,length_types,ei33,ei22)):
                    raise SapError('Invalid nonprismatic section definition: '+section)
                for i in range(count):
                    components.append(SectionPart(index=i+1, start_section=starts[i], end_section=ends[i],
                        start_type=property_type(starts[i])[1], end_type=property_type(ends[i])[1],
                        length=lengths[i], length_type=length_types[i],
                        ei33_variation=ei33[i], ei22_variation=ei22[i]))
            result.append(MemberInfo(frame=frame, section=section, auto_select_list=auto or '',
                section_type_code=code, section_type=kind, units_code=int(self.model.GetPresentUnits()), length=member_length,
                point_i=point_i, point_j=point_j, components=components))
        return result

    def extract(self, request: ExtractionRequest):
        model_filename = self.model.GetModelFilename()
        if request.expected_model is not None and request.expected_model != model_filename:
            raise SapError('Active SAP2000 model changed; reconnect and confirm the file before extraction')
        if not self.model.GetModelIsLocked():
            raise SapError('Model must be analyzed and locked before extraction')
        frames = request.frames if request.frames is not None else self.selection()
        frames = list(dict.fromkeys(frames))
        if not frames:
            raise SapError('Select at least one frame object in SAP2000')
        if len(frames) > 1000 or set(frames) - set(self.names(self.model.FrameObj)):
            raise SapError('Frame selection contains unknown objects or exceeds 1000 frames')
        available = self.cases()
        lookup = {(c['name'], c['kind']): c for c in available}
        requested = {(c.name, c.kind) for c in request.output_cases}
        if len(requested) != len(request.output_cases) or requested - set(lookup):
            raise SapError('Output cases must be unique existing case/combination names')
        statuses = {c['name']: c['results_available'] for c in available if c['kind'] == 'case'}
        setup = self.model.Results.Setup
        # Read all prior state before making any changes.
        previous = []
        for case in available:
            getter = setup.GetCaseSelectedForOutput if case['kind'] == 'case' else setup.GetComboSelectedForOutput
            selected, = outputs(getter(case['name']), 1)
            previous.append((case, selected))
        old_units = self.model.GetPresentUnits()
        if not isinstance(old_units, int) or old_units <= 0:
            raise SapError('Cannot determine existing SAP2000 units')
        rows = []
        missing_results = []
        primary_error = None
        try:
            checked(self.model.SetPresentUnits(6))  # CSI eUnits.kN_m_C
            member_data = self.member_info(frames)
            # Query one output at a time so case/combo names can never be conflated.
            for case in request.output_cases:
                missing = self.missing_dependencies(case, statuses)
                if missing:
                    missing_results.append(MissingResult(output_case=case.name, case_kind=case.kind,
                        reason=('Analysis results unavailable: '+', '.join(missing))[:500]))
                    continue
                checked(setup.DeselectAllCasesAndCombosForOutput())
                setter = setup.SetCaseSelectedForOutput if case.kind == 'case' else setup.SetComboSelectedForOutput
                checked(setter(case.name, True))
                concurrency = self.concurrency(case, statuses=statuses)
                for frame in frames:
                    result = outputs(self.model.Results.FrameForce(frame, 0), 14)  # ObjectElm
                    count, *columns = result
                    if count == 0:
                        if any(column for column in columns):
                            raise SapError('SAP2000 returned inconsistent empty force arrays')
                        missing_results.append(MissingResult(output_case=case.name, case_kind=case.kind,
                            frame=frame, reason='No frame force results returned'))
                        continue
                    if count < 0:
                        raise SapError('SAP2000 returned an invalid frame force count')
                    if any(len(column or ()) != count for column in columns):
                        raise SapError('SAP2000 returned inconsistent frame force array lengths')
                    values_by_row = list(zip(*columns))
                    if request.stations == 'ends':
                        values_by_row = end_rows(values_by_row)
                    if len(rows) + len(values_by_row) > 100000:
                        raise SapError('Extraction exceeds 100000 rows; extract I/J ends only, or reduce frames or output cases')
                    for row_index, values in enumerate(values_by_row, start=1):
                        obj, objsta, elm, elmsta, loadcase, steptype, stepnum, p, v2, v3, t, m2, m3 = values
                        if obj != frame or loadcase != case.name:
                            raise SapError('SAP2000 returned a different frame/output case than requested')
                        try:
                            rows.append(ForceRow(record_id=str(len(rows)+1), frame=obj, element=elm,
                                station=objsta, element_station=elmsta, output_case=loadcase, case_kind=case.kind,
                                # CSI may return a null string for results without a step label.
                                step_type='' if steptype is None else steptype, step_num=stepnum, concurrency=concurrency,
                                P=p, V2=v2, V3=v3, T=t, M2=m2, M3=m3))
                        except ValidationError as error:
                            raise SapError(
                                f'SAP2000_RESULT_INVALID: {case.kind} {case.name!r}; frame {frame!r}; '
                                f'dòng {row_index}/{count}. '+validation_details(error)
                            ) from error

        except BaseException as error:
            primary_error = error
            raise
        finally:
            failures = []
            for action in [lambda: setup.DeselectAllCasesAndCombosForOutput(),
                           *[(lambda c=c, selected=selected: (setup.SetCaseSelectedForOutput if c['kind'] == 'case' else setup.SetComboSelectedForOutput)(c['name'], selected)) for c, selected in previous],
                           lambda: self.model.SetPresentUnits(old_units)]:
                try:
                    checked(action())
                except Exception:
                    failures.append(True)
            if failures:
                raise SapError('Could not restore SAP2000 output selection/units; verify SAP2000 settings before continuing') from primary_error
        if self.model.GetModelFilename() != model_filename:
            raise SapError('Active SAP2000 model changed during extraction; discard results and reconnect')
        try:
            return Dataset(model=model_filename, extracted_at=datetime.now(timezone.utc).isoformat(), rows=rows, missing_results=missing_results, members=member_data)
        except ValidationError as error:
            raise SapError('SAP2000_DATASET_INVALID: '+validation_details(error)) from error


def validation_details(error):
    """Bounded field diagnostics; never dump the model or a complete force dataset."""
    details=[]
    for issue in error.errors(include_url=False, include_context=False)[:8]:
        field='.'.join(str(part) for part in issue['loc'])
        value=issue.get('input')
        preview=repr(value)[:100] if isinstance(value,(str,int,float,bool,type(None))) else '<'+type(value).__name__+'>'
        details.append(f"{field}: {issue['msg']} (value={preview})")
    return '; '.join(details)


def com_operation(stage, operation):
    try:
        return operation()
    except SapError:
        raise
    except Exception as error:
        cause = getattr(error, 'InnerException', None) or error
        hresult = getattr(cause, 'hresult', getattr(cause, 'HResult', None))
        code = f' HRESULT=0x{hresult & 0xffffffff:08X}' if isinstance(hresult, int) else ''
        raise SapError(f'{stage}: {type(error).__name__}{code}. Run diagnose-sap2000-v2.cmd; check the SAP2000 Windows session and elevation level.') from error


@contextmanager
def connect():
    from .dotnet import ConnectionSettings, connect_dotnet
    with connect_dotnet(ConnectionSettings.from_environment()) as sap:
        yield sap

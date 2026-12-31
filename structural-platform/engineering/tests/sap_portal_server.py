"""Test-only local V2 connector serving the synthetic portal; never included in the Windows kit."""
import os
import uvicorn
from sap_portal_fixture import PortalModel, PortalRuntime, portal
from structural_engine.sap2000_v2.connector import create_app
from structural_engine.sap2000_v2.worker import execute

def runner(operation, settings, payload=None): return execute(operation, settings, payload, opener=lambda s: portal(), runtime_factory=PortalRuntime)
def scanner(settings):
    name = PortalModel().GetModelFilename()
    return [{'pid': 45678, 'model': name, 'filename': name.split('\\')[-1], 'available': True, 'locked': True, 'error': None}]

if __name__ == '__main__':
    uvicorn.run(create_app('portal-browser-test-token-0000000000000000', operation_runner=runner, instance_scanner=scanner), host='127.0.0.1', port=int(os.environ.get('SAP_V2_TEST_PORT', '8010')))

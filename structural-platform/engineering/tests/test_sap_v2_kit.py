"""Regression: Windows launcher must install the web server, not only pythonnet."""
from pathlib import Path
import re


def test_v2_launcher_installs_complete_pinned_dependency_closure():
    root = Path(__file__).resolve().parents[1]
    launcher = (root / 'start-sap2000-v2.cmd').read_text()
    install = next(line for line in launcher.splitlines() if '-m pip install ' in line)
    requirements = re.findall(r'-r\s+(\S+)', install)
    packages = set()
    for filename in requirements:
        for line in (root / filename).read_text().splitlines():
            if '==' in line and not line.startswith('#'):
                packages.add(line.split('==', 1)[0].casefold())
    assert {'uvicorn', 'fastapi', 'pydantic', 'pythonnet'} <= packages
    assert 'import uvicorn,fastapi,pydantic,clr' in launcher
    assert launcher.index('import uvicorn,fastapi,pydantic,clr') < launcher.index('-m structural_engine.sap2000_v2.run_connector')


def test_v2_protocol_upgrade_uses_fixed_root_own_token_and_normal_uac():
    root=Path(__file__).resolve().parents[1]
    launch=(root/'open-sap2000-v2-web.ps1').read_text()
    install=(root/'install-web-launcher-v2.ps1').read_text()
    start=(root/'start-sap2000-v2.cmd').read_text()
    assert "C:\\geek_calculus\\SAP2000-API" in start and 'SAP2000-API\\V2' not in start
    assert '-Verb RunAs' in launch and 'connector-v2-token.dpapi' in launch
    assert 'API_IF_SAP26.2.0_V2/connection' in launch and 'web_panel_supported' in launch
    assert 'SAP2000_V2_TOKEN' in launch and 'start-sap2000-v2.cmd' in launch
    assert 'open-sap2000-v2-web.ps1' in install and 'HKCU:' in install
    assert 'Stop-Process' not in launch and 'taskkill' not in launch


def test_v2_web_url_reuses_exact_approved_panel_validation():
    import argparse
    import pytest
    from structural_engine.sap2000_v2.run_connector import checked_web_url
    good='https://ducvu89260.github.io/GeekCalculus/sap2000-api/26.2.0/?lang=vi'
    assert checked_web_url(good)==good
    for bad in ['https://attacker.example/sap2000-api/26.2.0/',good+'#token=private','https://ducvu89260.github.io/GeekCalculus/other/']:
        with pytest.raises(argparse.ArgumentTypeError):checked_web_url(bad)


def test_launcher_and_panel_open_the_design_workspace():
    root=Path(__file__).resolve().parents[1]
    launch=(root/'open-sap2000-v2-web.ps1').read_text(); panel=(root/'structural_engine/sap2000_v2/panel.html').read_text()
    assert '&view=design' in launch and "'design='" in launch
    assert "#/modules/steel/sap2000-design" in panel and 'id="open-design"' in panel


def test_open_page_collects_the_connection_once_with_its_own_code():
    from fastapi.testclient import TestClient
    from structural_engine.sap2000_v2.connector import create_app
    token='t'*64;code='a'*32;base='/API_IF_SAP26.2.0_V2/pair';page={'Origin':'https://ducvu89260.github.io'}
    client=TestClient(create_app(token,pair=code))
    assert client.get(f'{base}/{code}').status_code==403
    assert client.get(f'{base}/{code}',headers={'Origin':'https://attacker.example'}).status_code==403
    assert client.get(f"{base}/{'b'*32}",headers=page).status_code==404
    reply=client.get(f'{base}/{code}',headers=page)
    assert reply.json()=={'token':token} and reply.headers['cache-control']=='no-store'
    assert client.get(f'{base}/{code}',headers=page).status_code==404
    assert client.post(base,json={'code':code}).status_code==401
    auth={'Authorization':'Bearer '+token}
    assert client.post(base,json={'code':'x'},headers=auth).status_code==422
    assert client.post(base,json={'code':code},headers=auth).status_code==200
    assert client.get(f'{base}/{code}',headers=page).json()=={'token':token}
    assert client.get('/API_IF_SAP26.2.0_V2/connection',headers=auth).json()['pairing'] is True


def test_launcher_address_accepts_only_a_plain_pairing_code():
    launch=(Path(__file__).resolve().parents[1]/'open-sap2000-v2-web.ps1').read_text()
    rule=re.compile(re.search(r"-cnotmatch '(\^geekcalculus[^']+)'",launch).group(1))
    good='geekcalculus-sap2000://launch/26.2.0/?lang=vi&view=design'
    assert rule.search(good).group(2)=='&view=design' and rule.search(good+'&pair='+'0f'*16).group(3)=='0f'*16
    for bad in ('&pair=','&pair='+'0'*31,'&pair='+'0'*32+';calc','&pair='+'G'*32):assert not rule.search(good+bad)

param([string]$Uri, [switch]$Elevated, [switch]$Embedded, [switch]$Design, [ValidatePattern('^([0-9a-f]{32})?$')][string]$Pair='', [ValidateSet('vi','en')][string]$Language='vi')
function Read-ConnectorToken([string]$Path) {
    # Set-Content in older kits appended CR/LF to the serialized DPAPI value.
    # ConvertTo-SecureString expects hex without trailing whitespace.
    $serialized = (Get-Content -Raw -LiteralPath $Path).Trim()
    $secure = ConvertTo-SecureString -String $serialized
    $value = ([System.Net.NetworkCredential]::new('', $secure)).Password
    if ($value -cnotmatch '^[0-9a-f]{64}$') { throw 'Invalid saved launcher token. Keep this file private.' }
    return $value
}

$ErrorActionPreference = 'Stop'
$stage = 'validate launcher address'
$root = 'C:\geek_calculus\SAP2000-API'
try {
    if ($Uri) {
        if ($Uri -cnotmatch '^geekcalculus-sap2000://launch/26\.2\.0/\?lang=(vi|en)(&view=(?:embedded|design))?(?:&pair=([0-9a-f]{32}))?$') { throw 'Unsupported SAP2000 launcher address.' }
        $Language = $Matches[1]
        $Embedded = ($Matches[2] -eq '&view=embedded')
        $Design = ($Matches[2] -eq '&view=design')
        $Pair = [string]$Matches[3]
    } elseif (-not $Elevated) { throw 'Use the SAP2000-API button on GeekCalculus.' }
    if ($PSScriptRoot -ine $root) { throw "Extract the full kit to $root first." }
    if (-not $Elevated) {
        # Only validated language is forwarded; never execute a URL as shell code.
        $launchArgs = @('-NoProfile','-ExecutionPolicy','Bypass','-File',"`"$root\open-sap2000-v2-web.ps1`"",'-Elevated','-Language',$Language)
        if ($Embedded) { $launchArgs += '-Embedded' }
        if ($Design) { $launchArgs += '-Design' }
        if ($Pair) { $launchArgs += @('-Pair',$Pair) }
        Start-Process powershell.exe -Verb RunAs -ArgumentList $launchArgs
        exit
    }
    $admin = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $admin.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Administrator permission was not granted.' }
    # DPAPI encrypts the reusable token for the current Windows user. No web endpoint exposes it.
    $stage = 'read saved connector token'
    $state = Join-Path $env:LOCALAPPDATA 'GeekCalculus\SAP2000-API'
    New-Item -ItemType Directory -Force -Path $state | Out-Null
    $tokenFile = Join-Path $state 'connector-v2-token.dpapi'
    if (Test-Path $tokenFile) {
        $token = Read-ConnectorToken $tokenFile
    } else {
        $bytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
        $token = [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
        ConvertTo-SecureString $token -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $tokenFile -NoNewline
    }
    $web = 'https://ducvu89260.github.io/GeekCalculus/sap2000-api/26.2.0/?' + $(if ($Design) { 'design=' } else { 'lang=' }) + $Language # one parameter: cmd.exe would split at an ampersand
    $stage = 'check running connector'
    $ready = $false
    try {
        $response = Invoke-RestMethod -Uri 'http://127.0.0.1:8010/API_IF_SAP26.2.0_V2/connection' -Headers @{Authorization="Bearer $token"} -TimeoutSec 3
        if ($response.transport -ne 'dotnet' -or $response.api_name -ne 'API_IF_SAP26.2.0_V2' -or $response.web_panel_supported -ne $true -or -not $response.build_id) { throw 'Unexpected local connector response. Stop the old connector with Ctrl+C before launching V2 from the web.' }
        $ready = $true
    } catch {
        # Existing connectors with another token are not stopped or taken over.
        if ($_.Exception.Message -eq 'Unexpected local connector response. Stop the old connector with Ctrl+C before launching V2 from the web.') { throw }
        if ($_.Exception.Response) { throw 'Port 8010 belongs to a different connector. Stop its CMD with Ctrl+C when no export is active, then click SAP2000-API again.' }
    }
    if ($Embedded) {
        # The app stays in its own tab. No bearer in launcher arguments, URLs or logs.
        Add-Type -AssemblyName System.Windows.Forms
        $form = New-Object System.Windows.Forms.Form
        $form.Text = 'GeekCalculus - SAP2000 V2'
        $form.ClientSize = New-Object System.Drawing.Size(500,142)
        $form.StartPosition = 'CenterScreen'
        $hint = New-Object System.Windows.Forms.Label
        $hint.SetBounds(14,12,470,45)
        $hint.Text = 'If prompted by GeekCalculus, use Copy private token. Paste only into the trusted SAP2000 panel. Keep it private.'
        $field = New-Object System.Windows.Forms.TextBox
        $field.SetBounds(14,60,470,26)
        $field.ReadOnly = $true
        $field.Text = $token
        $field.UseSystemPasswordChar = $true
        $copy = New-Object System.Windows.Forms.Button
        $copy.SetBounds(14,98,200,30)
        $copy.Text = 'Copy private token'
        $copy.Add_Click({ [System.Windows.Forms.Clipboard]::SetText($token); $copy.Text = 'Copied - clear after use' })
        $ok = New-Object System.Windows.Forms.Button
        $ok.SetBounds(278,98,206,30)
        $ok.Text = if ($ready) { 'Return to GeekCalculus' } else { 'Start connector' }
        $ok.DialogResult = [System.Windows.Forms.DialogResult]::OK
        $form.Controls.AddRange(@($hint,$field,$copy,$ok))
        $form.AcceptButton = $ok
        try { if ($form.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) { exit } } finally { $form.Dispose() }
        if (-not $ready) {
            $env:SAP2000_V2_TOKEN = $token
            Set-Location $root
            & "$root\start-sap2000-v2.cmd" --no-browser
            if ($LASTEXITCODE -ne 0) { throw 'Connector failed to start. See the message above.' }
        }
    } elseif ($Pair -and $ready -and $response.pairing -eq $true) {
        # The waiting page collects the connection itself; no browser tab is opened.
        $stage = 'hand the connection to the open page'
        $body = '{"code":"' + $Pair + '"}'
        Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8010/API_IF_SAP26.2.0_V2/pair' -Headers @{Authorization="Bearer $token"} -ContentType 'application/json' -Body $body -TimeoutSec 5 | Out-Null
    } elseif ($Pair -and -not $ready) {
        $stage = 'start local connector'
        $env:SAP2000_V2_TOKEN = $token
        $env:SAP2000_V2_PAIR = $Pair
        Set-Location $root
        & "$root\start-sap2000-v2.cmd" --no-browser
        if ($LASTEXITCODE -ne 0) { throw 'Connector failed to start. See the message above.' }
    } elseif ($ready) {
        $stage = 'open authenticated web panel'
        Start-Process ($web + '#token=' + [Uri]::EscapeDataString($token))
    } else {
        $stage = 'start local connector'
        $env:SAP2000_V2_TOKEN = $token
        Set-Location $root
        & "$root\start-sap2000-v2.cmd" --web-url $web
        if ($LASTEXITCODE -ne 0) { throw 'Connector failed to start. See the message above.' }
    }
} catch {
    Write-Host ('Launcher error during: ' + $stage + ' (line ' + $_.InvocationInfo.ScriptLineNumber + ')') -ForegroundColor Red
    if ($stage -eq 'read saved connector token') {
        Write-Host 'Cannot read the saved connector token. Do not share the token file. Use the updated launcher; existing CR/LF is handled automatically.' -ForegroundColor Red
    } else { Write-Host $_.Exception.Message -ForegroundColor Red }
    Read-Host 'Press Enter to close'
    exit 1
}

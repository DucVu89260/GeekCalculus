$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if (-not (Test-Path 'backend/laravel/database/database.sqlite') -or (Get-Item 'backend/laravel/database/database.sqlite').Length -eq 0) {
    throw 'Existing SQLite database missing. Run application setup first. No empty database was created.'
}
New-Item -ItemType Directory -Force 'backend/laravel/storage/app/private/database-backups' | Out-Null
# The UI can edit accounts and roles, so it always needs a password. Create one on first use.
$HasPassword = $env:DB_TOOLS_PASSWORD -or ((Test-Path '.env') -and (Select-String -Path '.env' -Pattern '^DB_TOOLS_PASSWORD=.+' -Quiet))
if (-not $HasPassword) {
    $Password = [guid]::NewGuid().ToString('N')
    Add-Content -Path '.env' -Value "`nDB_TOOLS_PASSWORD=$Password" -Encoding Ascii
    Write-Host 'Created DB_TOOLS_PASSWORD in structural-platform/.env. Use it to sign in to the database UI.'
}
docker compose -f compose.db-tools.yaml up -d --wait
if ($LASTEXITCODE -ne 0) { throw 'Database UI startup failed. Run docker compose -f compose.db-tools.yaml logs database-ui.' }
Write-Host 'SQLite Web ready on localhost:8080 (or DB_TOOLS_PORT). Startup backup saved in storage/app/private/database-backups.'

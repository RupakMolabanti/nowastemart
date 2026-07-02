# Migrate PostgreSQL data from Neon to Azure Database for PostgreSQL.
# Requires pg_dump and pg_restore (PostgreSQL client tools).
#
# Usage:
#   1. Install tools: winget install PostgreSQL.PostgreSQL.16
#   2. Close and reopen PowerShell (refresh PATH)
#   3. Set connection strings below OR pass as parameters
#   4. Run: .\scripts\migrate-neon-to-azure.ps1
#
# WARNING: This OVERWRITES the Azure database (nowastemart).
#
# Restore only (skip Neon export):
#   .\migrate-neon-to-azure.ps1 -RestoreOnly -BackupFile neon_backup_20260702_082739.dump

param(
    [string]$NeonConnectionString = $env:NEON_CONNECTION_STRING,
    [string]$AzureConnectionString = $env:AZURE_CONNECTION_STRING,
    [string]$BackupFile = "neon_backup_$(Get-Date -Format 'yyyyMMdd_HHmmss').dump",
    [switch]$RestoreOnly
)

$ErrorActionPreference = "Stop"

# pg_dump/pg_restore use libpq flags (host/user/dbname), not ADO.NET (Host/Database/Username).
function Parse-DbConnectionString([string]$connStr) {
    $normalized = ($connStr -replace '\s*;\s*', ';' -replace '\s*=\s*', '=').Trim()
    $map = @{}
    foreach ($part in $normalized -split ';') {
        if ([string]::IsNullOrWhiteSpace($part)) { continue }
        $eq = $part.IndexOf('=')
        if ($eq -lt 1) { continue }
        $key = $part.Substring(0, $eq).Trim().ToLower()
        $value = $part.Substring($eq + 1).Trim()
        $map[$key] = $value
    }

    $dbHost = $map['host']
    if (-not $dbHost) { $dbHost = $map['server'] }
    $database = $map['database']
    if (-not $database) { $database = $map['dbname'] }
    $user = $map['username']
    if (-not $user) { $user = $map['user id'] }
    if (-not $user) { $user = $map['userid'] }
    if (-not $user) { $user = $map['uid'] }
    $password = $map['password']
    if (-not $password) { $password = $map['pwd'] }

    if (-not $dbHost -or -not $database -or -not $user -or -not $password) {
        throw "Connection string must include Host, Database, Username, and Password."
    }

    $sslMode = $map['ssl mode']
    if (-not $sslMode) { $sslMode = $map['sslmode'] }
    if ($sslMode) {
        $sslMode = ($sslMode.ToLower() -replace '\s', '' -replace '_', '-')
        $sslMode = switch ($sslMode) {
            'verifyfull' { 'verify-full' }
            'verifyca' { 'verify-ca' }
            default { $sslMode }
        }
    }

    return [pscustomobject]@{
        Host     = $dbHost
        Port     = $map['port']
        Database = $database
        User     = $user
        Password = $password
        SslMode  = $sslMode
    }
}

function Invoke-PgTool {
    param(
        [string]$Tool,
        [pscustomobject]$Db,
        [string[]]$ExtraArgs
    )

    $prevPassword = $env:PGPASSWORD
    $prevSslMode = $env:PGSSLMODE
    $prevSslRootCert = $env:PGSSLROOTCERT
    $env:PGPASSWORD = $Db.Password
    if ($Db.SslMode) {
        $env:PGSSLMODE = $Db.SslMode
        # VerifyFull/VerifyCA need a CA bundle; Windows pg client has no default root.crt.
        if ($Db.SslMode -in @('verify-full', 'verify-ca')) {
            $env:PGSSLROOTCERT = 'system'
        }
    }

    $args = @('-h', $Db.Host, '-U', $Db.User, '-d', $Db.Database) + $ExtraArgs
    if ($Db.Port) {
        $args = @('-h', $Db.Host, '-p', $Db.Port, '-U', $Db.User, '-d', $Db.Database) + $ExtraArgs
    }

    $output = @()
    try {
        # Native stderr must not throw when $ErrorActionPreference = Stop.
        $output = & $Tool @args 2>&1
        return $LASTEXITCODE
    }
    finally {
        if ($output) { $script:LastPgToolOutput = ($output | Out-String).Trim() }
        else { $script:LastPgToolOutput = '' }
        if ($null -eq $prevPassword) { Remove-Item env:PGPASSWORD -ErrorAction SilentlyContinue }
        else { $env:PGPASSWORD = $prevPassword }
        if ($null -eq $prevSslMode) { Remove-Item env:PGSSLMODE -ErrorAction SilentlyContinue }
        else { $env:PGSSLMODE = $prevSslMode }
        if ($null -eq $prevSslRootCert) { Remove-Item env:PGSSLROOTCERT -ErrorAction SilentlyContinue }
        else { $env:PGSSLROOTCERT = $prevSslRootCert }
    }
}

function Require-Tool([string]$name) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
        Write-Host ""
        Write-Host "ERROR: '$name' not found." -ForegroundColor Red
        Write-Host "Install PostgreSQL client tools:" -ForegroundColor Yellow
        Write-Host "  winget install PostgreSQL.PostgreSQL.16" -ForegroundColor Cyan
        Write-Host "Then close PowerShell, reopen, and run this script again." -ForegroundColor Yellow
        exit 1
    }
}

Require-Tool "pg_dump"
Require-Tool "pg_restore"
Require-Tool "psql"

if (-not $RestoreOnly -and [string]::IsNullOrWhiteSpace($NeonConnectionString)) {
    $NeonConnectionString = Read-Host "Paste Neon connection string (Host=...;Database=...;Username=...;Password=...;SSL Mode=Require)"
}

if ([string]::IsNullOrWhiteSpace($AzureConnectionString)) {
    $AzureConnectionString = Read-Host "Paste Azure connection string (Host=nwm-postgres-prod...;Database=nowastemart;...)"
}

if (-not $RestoreOnly) {
    $neonDb = Parse-DbConnectionString $NeonConnectionString
}
$azureDb = Parse-DbConnectionString $AzureConnectionString

$backupPath = Join-Path $PSScriptRoot $BackupFile
if ($RestoreOnly -and -not (Test-Path $backupPath)) {
    throw "Backup file not found: $backupPath"
}

Write-Host ""
Write-Host "=== Neon -> Azure migration ===" -ForegroundColor Cyan
Write-Host "Backup file: $backupPath"
if ($RestoreOnly) { Write-Host "Mode: restore only (skipping Neon export)" -ForegroundColor Yellow }
Write-Host ""
Write-Host "This will REPLACE all data in Azure database 'nowastemart'." -ForegroundColor Yellow
$confirm = Read-Host "Type YES to continue"
if ($confirm -ne "YES") {
    Write-Host "Cancelled."
    exit 0
}

Write-Host ""
Write-Host "Testing Azure PostgreSQL connection..." -ForegroundColor Green
$testExit = Invoke-PgTool -Tool 'psql' -Db $azureDb -ExtraArgs @('-c', 'SELECT 1')
if ($testExit -ne 0) {
    Write-Host ""
    if ($LastPgToolOutput) {
        Write-Host $LastPgToolOutput -ForegroundColor Red
    }
    if ($LastPgToolOutput -match 'password authentication failed') {
        Write-Host "Wrong Azure password. Reset it in Azure Portal -> nwm-postgres-prod -> Reset password," -ForegroundColor Yellow
        Write-Host "then use the new password in the connection string." -ForegroundColor Yellow
    }
    elseif ($LastPgToolOutput -match 'timed out|timeout') {
        Write-Host "Firewall blocked. Add your IP in nwm-postgres-prod -> Networking -> Save." -ForegroundColor Yellow
    }
    else {
        Write-Host "Connection test failed. Check host, username, password, and SSL settings." -ForegroundColor Yellow
    }
    throw "Azure connection test failed"
}
Write-Host "Azure connection OK" -ForegroundColor Green

if (-not $RestoreOnly) {
    Write-Host ""
    Write-Host "[1/2] Exporting from Neon ($($neonDb.Host)/$($neonDb.Database))..." -ForegroundColor Green
    $dumpExit = Invoke-PgTool -Tool 'pg_dump' -Db $neonDb -ExtraArgs @('-Fc', '--no-owner', '--no-acl', '-f', $backupPath)
    if ($dumpExit -ne 0) { throw "pg_dump failed with exit code $dumpExit" }
    $sizeMb = [math]::Round((Get-Item $backupPath).Length / 1MB, 2)
    Write-Host "Export OK ($sizeMb MB)" -ForegroundColor Green
    $stepLabel = "[2/2]"
} else {
    $sizeMb = [math]::Round((Get-Item $backupPath).Length / 1MB, 2)
    Write-Host ""
    Write-Host "Using existing backup ($sizeMb MB)" -ForegroundColor Green
    $stepLabel = "[1/1]"
}

Write-Host ""
Write-Host "$stepLabel Importing to Azure ($($azureDb.Host)/$($azureDb.Database))..." -ForegroundColor Green
$restoreExit = Invoke-PgTool -Tool 'pg_restore' -Db $azureDb -ExtraArgs @('--clean', '--if-exists', '--no-owner', '--no-acl', '--exit-on-error', $backupPath)
if ($restoreExit -ne 0) { throw "pg_restore failed with exit code $restoreExit" }

Write-Host ""
Write-Host "=== Migration complete ===" -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "  1. Restart nowastemart-api in Azure portal"
Write-Host "  2. Login at https://manager.nowastemart.com/login (use your OLD Neon credentials)"
Write-Host "  3. Verify stores/products appear"
Write-Host "  4. Keep backup file safe: $backupPath"
Write-Host ""
Write-Host "Note: AdminSeeds resets password for manager@nowastemart.com to AdminSeeds__0__Password on API restart."

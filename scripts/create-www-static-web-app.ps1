# Creates Azure Static Web App for the apex marketing site (apps/www)
# and prints the deployment token to add as GitHub secret AZURE_STATIC_WEB_APPS_API_TOKEN_WWW.
#
# Prerequisites: az login, Contributor on the subscription/resource group.
#
# Usage:
#   .\scripts\create-www-static-web-app.ps1
#   .\scripts\create-www-static-web-app.ps1 -ResourceGroup "nowastemart-rg" -Location "eastasia"

param(
    [string]$Name = "nowastemart-www",
    [string]$ResourceGroup = "",
    [string]$Location = "eastasia",
    [string]$Sku = "Free"
)

$ErrorActionPreference = "Stop"

Write-Host "Checking Azure login..."
az account show 1>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Not logged in. Opening az login..."
    az login
    az account show 1>$null
    if ($LASTEXITCODE -ne 0) { throw "Azure login failed." }
}

$account = az account show | ConvertFrom-Json
Write-Host "Subscription: $($account.name) ($($account.id))"

if (-not $ResourceGroup) {
    $groups = az group list --query "[].name" -o tsv
    Write-Host ""
    Write-Host "Resource groups:"
    $groups | ForEach-Object { Write-Host "  - $_" }
    $ResourceGroup = Read-Host "Enter resource group name (existing or new)"
}

$exists = az group exists -n $ResourceGroup | ConvertFrom-Json
if (-not $exists) {
    Write-Host "Creating resource group $ResourceGroup in $Location..."
    az group create -n $ResourceGroup -l $Location | Out-Null
}

$swaExists = az staticwebapp list -g $ResourceGroup --query "[?name=='$Name'].name" -o tsv
if (-not $swaExists) {
    Write-Host "Creating Static Web App $Name (sku=$Sku)..."
    # --source empty / Other: we deploy via GitHub Actions with a deployment token
    az staticwebapp create `
        -n $Name `
        -g $ResourceGroup `
        -l $Location `
        -s $Sku `
        --login-with-github false 2>$null
    if ($LASTEXITCODE -ne 0) {
        # Fallback for CLI variants without --login-with-github
        az staticwebapp create `
            -n $Name `
            -g $ResourceGroup `
            -l $Location `
            -s $Sku
    }
} else {
    Write-Host "Static Web App $Name already exists in $ResourceGroup."
}

Write-Host "Fetching deployment token..."
$token = az staticwebapp secrets list -n $Name -g $ResourceGroup --query "properties.apiKey" -o tsv
if (-not $token) {
    $token = az staticwebapp secrets list -n $Name -g $ResourceGroup --query "apiKey" -o tsv
}

$hostName = az staticwebapp show -n $Name -g $ResourceGroup --query "defaultHostname" -o tsv

Write-Host ""
Write-Host "=== Done ==="
Write-Host "Default URL: https://$hostName"
Write-Host ""
Write-Host "Add this GitHub Actions secret on RupakMolabanti/nowastemart:"
Write-Host "  Name:  AZURE_STATIC_WEB_APPS_API_TOKEN_WWW"
Write-Host "  Value: (token below — do not commit it)"
Write-Host ""
Write-Host $token
Write-Host ""
Write-Host "Then push main (or run workflow_dispatch on 'Azure Static Web Apps — www')."
Write-Host "Custom domain: Azure Portal → $Name → Custom domains → add nowastemart.com and www."

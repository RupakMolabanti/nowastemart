# Push Stripe settings from appsettings.Development.local.json to Azure App Service.
# Requires: az login
param(
    [string]$AppName = "nowastemart-api",
    [string]$ResourceGroup = "",
    [string]$LocalSettingsPath = "$PSScriptRoot\..\src\API\appsettings.Development.local.json"
)

if (-not (Test-Path $LocalSettingsPath)) {
    Write-Error "Local settings not found: $LocalSettingsPath"
    exit 1
}

$config = Get-Content $LocalSettingsPath -Raw | ConvertFrom-Json
$secret = $config.Stripe.SecretKey
$publishable = $config.Stripe.PublishableKey
$enabled = $config.Stripe.Enabled
$webhook = $config.Stripe.WebhookSecret
$scheme = $config.Stripe.MobileReturnUrlScheme

if ([string]::IsNullOrWhiteSpace($secret)) {
    Write-Error "Stripe.SecretKey is empty in $LocalSettingsPath"
    exit 1
}
if ([string]::IsNullOrWhiteSpace($publishable)) {
    Write-Error "Stripe.PublishableKey is empty in $LocalSettingsPath"
    exit 1
}

if ([string]::IsNullOrWhiteSpace($ResourceGroup)) {
    $ResourceGroup = az webapp list --query "[?name=='$AppName'].resourceGroup | [0]" -o tsv 2>$null
}
if ([string]::IsNullOrWhiteSpace($ResourceGroup)) {
    Write-Error "Could not resolve resource group. Run: az login"
    exit 1
}

Write-Host "Setting Stripe on $AppName (resource group: $ResourceGroup)..."
az webapp config appsettings set `
    --name $AppName `
    --resource-group $ResourceGroup `
    --settings `
        "Stripe__Enabled=$enabled" `
        "Stripe__SecretKey=$secret" `
        "Stripe__PublishableKey=$publishable" `
        "Stripe__WebhookSecret=$webhook" `
        "Stripe__MobileReturnUrlScheme=$scheme" `
    --output none

Write-Host "Restarting app..."
az webapp restart --name $AppName --resource-group $ResourceGroup --output none
Write-Host "Done. Stripe keys configured on https://api.nowastemart.com"

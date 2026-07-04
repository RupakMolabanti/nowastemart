# Push OpenAI settings from appsettings.Development.local.json to Azure App Service.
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
$key = $config.Ai.OpenAiApiKey
if ([string]::IsNullOrWhiteSpace($key)) {
    Write-Error "Ai.OpenAiApiKey is empty in $LocalSettingsPath"
    exit 1
}

if ([string]::IsNullOrWhiteSpace($ResourceGroup)) {
    $ResourceGroup = az webapp list --query "[?name=='$AppName'].resourceGroup | [0]" -o tsv 2>$null
}
if ([string]::IsNullOrWhiteSpace($ResourceGroup)) {
    Write-Error "Could not resolve resource group. Run: az login"
    exit 1
}

Write-Host "Setting OpenAI on $AppName (resource group: $ResourceGroup)..."
az webapp config appsettings set `
    --name $AppName `
    --resource-group $ResourceGroup `
    --settings "Ai__Provider=openai" "Ai__OpenAiApiKey=$key" `
    --output none

Write-Host "Restarting app..."
az webapp restart --name $AppName --resource-group $ResourceGroup --output none
Write-Host "Done. AI features on https://api.nowastemart.com should use OpenAI."

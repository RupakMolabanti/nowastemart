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

Write-Host "Setting OpenAI poster key on $AppName (resource group: $ResourceGroup)..."
az webapp config appsettings set `
    --name $AppName `
    --resource-group $ResourceGroup `
    --settings "Ai__OpenAiApiKey=$key" "Ai__OpenAiBaseUrl=https://api.openai.com/v1" `
    --output none

# Customer chat no longer uses OpenAI; clear legacy chat provider settings if present.
az webapp config appsettings delete `
    --name $AppName `
    --resource-group $ResourceGroup `
    --setting-names Ai__Provider Ai__OpenAiModel Ai__OllamaBaseUrl Ai__OllamaModel `
    --output none 2>$null

Write-Host "Restarting app..."
az webapp restart --name $AppName --resource-group $ResourceGroup --output none
Write-Host "Done. Poster generation uses OpenAI; customer chat uses local fallback."

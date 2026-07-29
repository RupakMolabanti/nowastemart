<#
.SYNOPSIS
  Ensures the production API App Service allows marketing-site CORS origins.
.NOTES
  Run after: az login
#>
param(
  [string]$AppName = "nowastemart-api",
  [string]$ResourceGroup = ""
)

if ([string]::IsNullOrWhiteSpace($ResourceGroup)) {
  $ResourceGroup = az webapp list --query "[?name=='$AppName'].resourceGroup | [0]" -o tsv 2>$null
}
if ([string]::IsNullOrWhiteSpace($ResourceGroup)) {
  throw "Could not resolve resource group for $AppName. Pass -ResourceGroup explicitly."
}

$origins = @(
  "https://nowastemart.com",
  "https://www.nowastemart.com",
  "https://manager.nowastemart.com",
  "https://gentle-pond-07e796200.7.azurestaticapps.net"
) -join ","

Write-Host "Setting Cors__AllowedOrigins on $AppName (resource group: $ResourceGroup)..."
az webapp config appsettings set `
  --name $AppName `
  --resource-group $ResourceGroup `
  --settings "Cors__AllowedOrigins=$origins"

az webapp restart --name $AppName --resource-group $ResourceGroup --output none
Write-Host "Done. www.nowastemart.com join form should work after restart."
param(
  [string]$ApiBase = "https://api.nowastemart.com",
  [Parameter(Mandatory=$true)][string]$Email,
  [Parameter(Mandatory=$true)][string]$Password,
  [string]$PayloadPath = "$PSScriptRoot\invoices\batch-01\approved-import.json"
)

$login = Invoke-RestMethod -Uri "$ApiBase/api/auth/login" -Method POST -ContentType "application/json" -Body (@{ email = $Email; password = $Password } | ConvertTo-Json)
$token = $login.accessToken
if (-not $token) { $token = $login.AccessToken }
if (-not $token) { throw "Login succeeded but no accessToken returned." }

$payload = Get-Content $PayloadPath -Raw | ConvertFrom-Json
$headers = @{ Authorization = "Bearer $token" }

foreach ($req in $payload.requests) {
  $body = $req | ConvertTo-Json -Depth 8
  Write-Host "Importing $($req.invoiceNumber) ($($req.lines.Count) lines)..."
  $result = Invoke-RestMethod -Uri "$ApiBase/api/inventory/buy-history" -Method POST -Headers $headers -ContentType "application/json" -Body $body
  Write-Host "OK store=$($result.storeName) saved=$($result.savedLines) createdProducts=$($result.createdProducts)"
}
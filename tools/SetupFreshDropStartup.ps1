param(
  [string]$Url = "http://localhost:3000",
  [switch]$Enable,
  [switch]$Disable
)

$ShortcutName = "FreshDrop Console.lnk"
$StartupFolder = [Environment]::GetFolderPath("Startup")
$StartupShortcut = Join-Path $StartupFolder $ShortcutName

function Find-InstalledPwaShortcut {
  $searchRoots = @(
    "$env:APPDATA\Microsoft\Windows\Start Menu\Programs",
    "$env:PROGRAMDATA\Microsoft\Windows\Start Menu\Programs",
    "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Chrome Apps",
    "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Edge Apps"
  )

  foreach ($root in $searchRoots) {
    if (-not (Test-Path $root)) {
      continue
    }

    $match = Get-ChildItem -Path $root -Recurse -Filter "*.lnk" -ErrorAction SilentlyContinue |
      Where-Object { $_.BaseName -match "FreshDrop" } |
      Select-Object -First 1

    if ($match) {
      return $match.FullName
    }
  }

  return $null
}

function New-BrowserAppShortcut {
  param(
    [string]$TargetPath,
    [string]$Destination,
    [string]$AppUrl
  )

  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($Destination)
  $shortcut.TargetPath = $TargetPath
  $shortcut.Arguments = "--app=$AppUrl"
  $shortcut.WorkingDirectory = Split-Path $TargetPath
  $shortcut.Description = "FreshDrop Console"
  $shortcut.Save()
}

if ($Disable) {
  if (Test-Path $StartupShortcut) {
    Remove-Item $StartupShortcut -Force
    Write-Host "Removed FreshDrop Console from Windows startup."
  } else {
    Write-Host "FreshDrop Console is not configured to start with Windows."
  }
  exit 0
}

if (-not $Enable) {
  Write-Host "Usage:"
  Write-Host "  Enable:  .\SetupFreshDropStartup.ps1 -Enable [-Url http://localhost:3000]"
  Write-Host "  Disable: .\SetupFreshDropStartup.ps1 -Disable"
  exit 1
}

$installedPwa = Find-InstalledPwaShortcut
$shell = New-Object -ComObject WScript.Shell

if ($installedPwa) {
  $source = $shell.CreateShortcut($installedPwa)
  $shortcut = $shell.CreateShortcut($StartupShortcut)
  $shortcut.TargetPath = $source.TargetPath
  $shortcut.Arguments = $source.Arguments
  $shortcut.WorkingDirectory = $source.WorkingDirectory
  $shortcut.IconLocation = $source.IconLocation
  $shortcut.Description = "FreshDrop Console"
  $shortcut.Save()
  Write-Host "Linked the installed FreshDrop PWA to Windows startup."
} else {
  $browsers = @(
    "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles}\Microsoft\Edge\Application\msedge.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  )

  $browser = $browsers | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $browser) {
    Write-Error "Install Google Chrome or Microsoft Edge, then run this script again."
    exit 1
  }

  New-BrowserAppShortcut -TargetPath $browser -Destination $StartupShortcut -AppUrl $Url
  Write-Host "Added FreshDrop Console ($Url) to Windows startup using $browser."
}

Write-Host "FreshDrop Console will open automatically when you sign in to Windows."

# Builds the Windows installer: dist\Razes-Setup-<version>.exe
#
#   powershell -ExecutionPolicy Bypass -File packaging\windows\build.ps1
#
# Needs: Node 24 and pnpm (to build), Inno Setup 6 or 7 (https://jrsoftware.org/isinfo.php) for the last step.
# Downloads the official Node.js for Windows (x64) from nodejs.org and checks its SHA-256 against SHASUMS256.txt.
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Set-Location $root
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$nodeVersion = if ($env:RAZES_NODE_VERSION) { $env:RAZES_NODE_VERSION } else { (node -p "process.versions.node").Trim() }
$dist = Join-Path $root "dist\windows"

Write-Host "1/5 Build Răzeș $version"
pnpm build
if ($LASTEXITCODE -ne 0) { throw "pnpm build failed" }

Write-Host "2/5 Package the app"
Remove-Item -Recurse -Force $dist -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $dist | Out-Null
node scripts/package.mjs (Join-Path $dist "app")
if ($LASTEXITCODE -ne 0) { throw "packaging failed" }

Write-Host "3/5 Node.js $nodeVersion for Windows"
$zipName = "node-v$nodeVersion-win-x64.zip"
$cache = Join-Path $root "dist\cache"
New-Item -ItemType Directory -Force $cache | Out-Null
$zip = Join-Path $cache $zipName
if (-not (Test-Path $zip)) {
  Invoke-WebRequest "https://nodejs.org/dist/v$nodeVersion/$zipName" -OutFile $zip
}
$sums = (Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/v$nodeVersion/SHASUMS256.txt").Content
$expected = ($sums -split "`n" | Where-Object { $_ -match [regex]::Escape($zipName) }) -replace "\s+.*$", ""
$actual = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
if ($expected.Trim().ToLower() -ne $actual) { Remove-Item $zip; throw "Node.js download does not match SHASUMS256.txt" }
Expand-Archive $zip -DestinationPath $cache -Force
New-Item -ItemType Directory -Force (Join-Path $dist "node") | Out-Null
Copy-Item (Join-Path $cache "node-v$nodeVersion-win-x64\node.exe") (Join-Path $dist "node\node.exe")
Copy-Item (Join-Path $cache "node-v$nodeVersion-win-x64\LICENSE") (Join-Path $dist "node\LICENSE")

Write-Host "4/5 Icon and launcher"
node packaging/windows/make-ico.mjs (Join-Path $dist "razes.ico")
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" -nologo -target:winexe -codepage:65001 `
  "-out:$dist\Razes.exe" "-win32icon:$dist\razes.ico" -r:System.Windows.Forms.dll -r:System.Drawing.dll packaging\windows\Launcher.cs
if ($LASTEXITCODE -ne 0) { throw "launcher build failed" }

Write-Host "5/5 Installer"
$iscc = @("$env:ProgramFiles\Inno Setup 7\ISCC.exe", "${env:ProgramFiles(x86)}\Inno Setup 7\ISCC.exe", "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:ProgramFiles\Inno Setup 6\ISCC.exe", "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) {
  Write-Host "Inno Setup is not installed: dist\windows is ready, but the installer was not made."
  Write-Host "Install it from https://jrsoftware.org/isdl.php and run this script again."
  exit 0
}
& $iscc "/DAppVersion=$version" packaging\windows\razes.iss
if ($LASTEXITCODE -ne 0) { throw "Inno Setup failed" }
Write-Host "Done: dist\Razes-Setup-$version.exe"

# Puts Python and PlatformIO, at exact versions with checked fingerprints, into the app's tools folder.
$ErrorActionPreference = "Stop"
$here = Split-Path $MyInvocation.MyCommand.Path
$out = Join-Path $here "..\src-tauri\tools\python"
$pkg = Join-Path $env:TEMP "python.zip"
Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/python/3.13.17/python.3.13.17.nupkg" -OutFile $pkg
$want = "dce409744b088f94c6e37ba41f8100c384c27e029e843237364c602d30d475e5"
if ((Get-FileHash $pkg -Algorithm SHA256).Hash -ne $want) { throw "Python download does not match its fingerprint" }
$tmp = Join-Path $env:TEMP "python-pkg"
Expand-Archive $pkg $tmp -Force
Copy-Item "$tmp\tools" $out -Recurse
& "$out\python.exe" -I -m pip install --no-deps --require-hashes --no-warn-script-location -r "$here\requirements.txt"
if ($LASTEXITCODE) { throw "pip failed" }
& "$out\python.exe" -I -m platformio --version
if ($LASTEXITCODE) { throw "PlatformIO does not start" }

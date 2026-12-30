# Fills kit/out with everything Voltwren starts as a separate program. Each download has a fixed version and a checked fingerprint.
$ErrorActionPreference = "Stop"
$here = Split-Path $MyInvocation.MyCommand.Path
$out = Join-Path $here "out"
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item $out -ItemType Directory | Out-Null

function Get-Checked($url, $file, $sha) {
  Invoke-WebRequest $url -OutFile $file -MaximumRetryCount 3 -RetryIntervalSec 5
  $got = (Get-FileHash $file -Algorithm SHA256).Hash
  if ($got -ne $sha) { throw "$url does not match its fingerprint. Got $got" }
}

# Python, from the Python project's own NuGet package.
$pkg = Join-Path $env:TEMP "python.zip"
Get-Checked "https://api.nuget.org/v3-flatcontainer/python/3.13.17/python.3.13.17.nupkg" $pkg "dce409744b088f94c6e37ba41f8100c384c27e029e843237364c602d30d475e5"
$tmp = Join-Path $env:TEMP "python-pkg"
Expand-Archive $pkg $tmp -Force
Copy-Item "$tmp\tools" "$out\python" -Recurse
$py = "$out\python\python.exe"

# esptool comes only as source, so it needs build tools. They are pinned too, and kept out of the app.
$build = Join-Path $env:TEMP "python-build"
Copy-Item "$out\python" $build -Recurse -Force
& "$build\python.exe" -I -m pip install --no-deps --require-hashes --only-binary :all: --no-warn-script-location -r "$here\requirements-build.txt"
if ($LASTEXITCODE) { throw "pip failed" }
$wheels = Join-Path $env:TEMP "wheels"
& "$build\python.exe" -I -m pip wheel --no-deps --require-hashes --no-build-isolation -w $wheels -r "$here\requirements.txt"
if ($LASTEXITCODE) { throw "pip failed" }
& $py -I -m pip install --no-deps --no-index --no-warn-script-location (Get-ChildItem "$wheels\*.whl").FullName
if ($LASTEXITCODE) { throw "pip failed" }
foreach ($m in "platformio", "esptool", "mpremote") {
  & $py -I -m $m version
  if ($LASTEXITCODE) { & $py -I -m $m --version; if ($LASTEXITCODE) { throw "$m does not start" } }
}
Get-ChildItem "$out\python" -Recurse -Directory -Filter "__pycache__" | Remove-Item -Recurse -Force
foreach ($d in "include", "libs", "Lib\test") { if (Test-Path "$out\python\$d") { Remove-Item "$out\python\$d" -Recurse -Force } }

Copy-Item "$here\voltwren_kit.py" $out

# MicroPython for the ESP32 (MIT), from micropython.org.
Get-Checked "https://micropython.org/resources/firmware/ESP32_GENERIC-20260824-v1.29.0.bin" "$out\micropython-esp32.bin" "e67ad6015a0a504c1fec9aa9bbf589d0432ed28e62546f4f8dd8a147f8bd95f6"

# The ESP32 simulator, a separate GPL program that .github/workflows/esp32-sim.yml builds.
if (-not (Test-Path "$here\esp32-sim.sha256")) { Write-Host "NO SIMULATOR YET"; exit 0 }
$sim = Get-Content "$here\esp32-sim.sha256"
gh release download proof-builds -p voltwren-esp32-sim-windows.zip -D $env:TEMP --clobber
if ($LASTEXITCODE) { throw "the simulator could not be downloaded" }
$zip = "$env:TEMP\voltwren-esp32-sim-windows.zip"
$got = (Get-FileHash $zip -Algorithm SHA256).Hash
if ($got -ne $sim) { throw "The simulator does not match its fingerprint. Got $got" }
Expand-Archive $zip "$out\esp32-sim"
"{0:N0} MB in the kit" -f ((Get-ChildItem $out -Recurse -File | Measure-Object Length -Sum).Sum / 1MB)

# Verify the existing signed APK, then optionally install it without a rebuild.
[CmdletBinding()]
param([switch]$Install, [string]$Serial)
$ErrorActionPreference = 'Stop'
$mobile = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$root = Split-Path -Parent $mobile
$apk = Join-Path $root 'artifacts\android\Kinefold-native.apk'
if (!(Test-Path -LiteralPath $apk -PathType Leaf)) { throw 'Run npm run release:android in mobile first.' }
if (!$env:ANDROID_HOME) { throw 'Set ANDROID_HOME to the Android SDK directory.' }
$tools = Join-Path $env:ANDROID_HOME 'build-tools\36.0.0'
& (Join-Path $tools 'apksigner.bat') verify --verbose $apk
if ($LASTEXITCODE -ne 0) { throw 'Android signature verification failed.' }
& (Join-Path $tools 'zipalign.exe') -c -P 16 4 $apk
if ($LASTEXITCODE -ne 0) { throw 'Android alignment check failed.' }
$meta = (& (Join-Path $tools 'aapt.exe') dump badging $apk) -join "`n"
if ($LASTEXITCODE -ne 0 -or !$meta.Contains("package: name='com.kinefold.clinic'") -or !$meta.Contains("native-code: 'arm64-v8a'") -or $meta.Contains('application-debuggable')) {
  throw 'Expected the Kinefold ARM64 release.'
}
$manifest = (& (Join-Path $tools 'aapt.exe') dump xmltree $apk AndroidManifest.xml) -join "`n"
if ($LASTEXITCODE -ne 0 -or $manifest -match '(allowBackup|usesCleartextTraffic|debuggable)\([^)]*\)=\(type 0x12\)0xffffffff') {
  throw 'Check the release backup, cleartext and debug settings.'
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($apk)
try {
  $entry = $zip.GetEntry('assets/app.config')
  if (!$entry) { throw 'Missing compiled Expo settings.' }
  $read = [IO.StreamReader]::new($entry.Open())
  try { $config = $read.ReadToEnd() | ConvertFrom-Json } finally { $read.Dispose() }
  $clinic = $config.extra.clinic
  if ($clinic.qa -or $config.android.package -ne 'com.kinefold.clinic' -or
      (($clinic.PSObject.Properties.Name | Sort-Object) -join ',') -ne 'apiUrl,publishableKey,supabaseUrl') {
    throw 'Unexpected client settings. Check the public native profile.'
  }
  Push-Location -LiteralPath $mobile
  try {
    $raw = & node -e "process.env.KINEFOLD_QA='0';process.stdout.write(JSON.stringify(require('./app.config.js').extra.clinic))"
    if ($LASTEXITCODE -ne 0) { throw 'Check the public build settings.' }
    $expected = $raw | ConvertFrom-Json
    foreach ($key in 'apiUrl','supabaseUrl','publishableKey') {
      if (!$clinic.$key -or $clinic.$key -cne $expected.$key) { throw "The installed build would use a different $key. Rebuild." }
    }
  } finally { Pop-Location }
  $bundle = $zip.GetEntry('assets/index.android.bundle')
  if (!$bundle -or $bundle.Length -lt 1024) { throw 'The application bundle is missing.' }
  # Hermes concatenates string entries in the APK. Decode them before looking for
  # credentials so Supabase's literal prefix check cannot absorb the next string.
  $hermes = Join-Path $mobile 'node_modules\hermes-compiler\hermesc\win64-bin\hermesc.exe'
  if (!(Test-Path -LiteralPath $hermes -PathType Leaf)) { throw 'Run npm ci in mobile to install the Hermes compiler.' }
  $decoder = [System.Diagnostics.Process]::new()
  $decoder.StartInfo.FileName = $hermes
  $decoder.StartInfo.Arguments = '-dump-bytecode -b -'
  $decoder.StartInfo.UseShellExecute = $false
  $decoder.StartInfo.CreateNoWindow = $true
  $decoder.StartInfo.RedirectStandardInput = $true
  $decoder.StartInfo.RedirectStandardOutput = $true
  $decoder.StartInfo.RedirectStandardError = $true
  try {
    [void]$decoder.Start()
    $decoded = $decoder.StandardOutput.ReadToEndAsync()
    $diagnostics = $decoder.StandardError.ReadToEndAsync()
    $stream = $bundle.Open()
    try { $stream.CopyTo($decoder.StandardInput.BaseStream) } finally {
      $stream.Dispose()
      $decoder.StandardInput.Close()
    }
    if (!$decoder.WaitForExit(60000)) {
      $decoder.Kill()
      throw 'Hermes verification timed out.'
    }
    if ($decoder.ExitCode -ne 0 -or !$decoded.Result.Contains('Global String Table')) {
      throw 'Could not inspect the compiled Android bundle.'
    }
    if ($decoded.Result -match 'sb_secret_[A-Za-z0-9_-]+|postgres(ql)?://[a-zA-Z0-9]+:|BEGIN (RSA |EC )?PRIVATE KEY') {
      throw 'Unexpected privileged material in the application bundle.'
    }
  } finally { $decoder.Dispose() }
} finally { $zip.Dispose() }

Write-Output "Kinefold version $($config.version) verified for android-arm64"
Get-FileHash -LiteralPath $apk -Algorithm SHA256 | Select-Object -ExpandProperty Hash
if (!$Install) { return }
$adb = Join-Path $env:ANDROID_HOME 'platform-tools\adb.exe'
# Android Studio and the local QA emulator can each own a USB transport.
$ports = @(5037)
if (Get-NetTCPConnection -LocalPort 5147 -State Listen -ErrorAction SilentlyContinue | Where-Object { (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName -eq 'adb' }) {
  $ports += 5147
}
$devices = @{}
foreach ($port in $ports) {
  $lines = & $adb -P $port devices
  if ($LASTEXITCODE -ne 0) { continue }
  foreach ($line in $lines) {
    if ($line -match '^([A-Za-z0-9._-]+)\s+device$' -and !$line.StartsWith('emulator-')) {
      $devices[$Matches[1]] = $port
    }
  }
}
if (!$Serial -and $devices.Count -eq 1) { $Serial = @($devices.Keys)[0] }
if (!$Serial -or !$devices.ContainsKey($Serial)) { throw 'Connect one unlocked USB phone, allow debugging, or pass -Serial with a connected device.' }
$port = $devices[$Serial]
$abis = (& $adb -P $port -s $Serial shell getprop ro.product.cpu.abilist) -split ','
if ('arm64-v8a' -notin $abis) { throw 'This phone does not advertise ARM64 support.' }
& $adb -P $port -s $Serial install --no-incremental -r --user 0 $apk
if ($LASTEXITCODE -ne 0) { throw 'Android refused the update. No app has been uninstalled.' }
& $adb -P $port -s $Serial shell am start -W --user 0 -n com.kinefold.clinic/.MainActivity
if ($LASTEXITCODE -ne 0) { throw 'Launch failed.' }

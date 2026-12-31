# Standalone React Native build for direct testing on company-owned Android devices.
[CmdletBinding()]
param(
  [switch]$QA,
  [switch]$Install,
  [string]$Serial,
  [switch]$Unsigned
)
$ErrorActionPreference = 'Stop'
$mobile = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$root = Split-Path -Parent $mobile
$target = Join-Path $mobile 'android'
$profile = if ($QA) { 'com.kinefold.clinic.qa' } else { 'com.kinefold.clinic' }
$arch = if ($QA) { 'x86_64' } else { 'arm64-v8a' }
$apk = if ($QA) { 'Kinefold-native-qa.apk' } else { 'Kinefold-native.apk' }
if ($Install -and ($Unsigned -or !$Serial)) { throw 'Specify a device serial and use a signed build to install.' }
if ($Install -and $QA -and $Serial -notmatch '^emulator-\d+$') { throw 'Use the test build only on an isolated emulator.' }
$oldQA = $env:KINEFOLD_QA
$oldMode = $env:NODE_ENV
$oldCI = $env:CI
Push-Location -LiteralPath $mobile
try {
  $env:KINEFOLD_QA = if ($QA) { '1' } else { '0' }
  $env:NODE_ENV = 'production'
  $env:CI = '1'
  $expo = Join-Path $mobile 'node_modules\.bin\expo.cmd'
  if (!(Test-Path -LiteralPath $expo)) { throw 'Run npm ci inside mobile first.' }
  & node -e "require('./app.config.js')"
  if ($LASTEXITCODE -ne 0) { throw 'Check the public Expo settings.' }
  $flags = @('prebuild', '--platform', 'android', '--no-install')
  $stamp = Join-Path $target '.kinefold-generated'
  if (Test-Path -LiteralPath $target) {
    $actual = Get-Item -LiteralPath $target
    if (!$actual.PSIsContainer -or $actual.FullName -ne $target -or ($actual.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) {
      throw 'The Android output must be a regular generated directory under mobile.'
    }
    $gradle = Join-Path $target 'app\build.gradle'
    if (!(Test-Path -LiteralPath $gradle)) { throw 'Unrecognized Android directory. Check the generated project.' }
    $contents = Get-Content -Raw -LiteralPath $gradle
    if (!$contents.Contains("applicationId '$profile'")) {
      if (!(Test-Path -LiteralPath $stamp -PathType Leaf)) { throw 'Refusing to replace an unmarked Android directory. Preserve your customizations first.' }
      # Only the generated Android project switches package names. Never clean the parent app.
      $flags += '--clean'
    }
  }
  & $expo @flags
  if ($LASTEXITCODE -ne 0) { throw 'Android prebuild failed.' }
  Set-Content -LiteralPath $stamp -Value $profile
  & .\android\gradlew.bat -p android :app:assembleRelease "-PreactNativeArchitectures=$arch" --max-workers=1 --console=plain --no-daemon "-Pkotlin.compiler.execution.strategy=in-process" "-Dorg.gradle.jvmargs=-Xmx2304m -XX:MaxMetaspaceSize=900m -XX:ActiveProcessorCount=3 -Dfile.encoding=UTF-8"
  if ($LASTEXITCODE -ne 0) { throw 'Android release build failed.' }
  if ($Unsigned) {
    Write-Output (Join-Path $target 'app\build\outputs\apk\release\app-release-unsigned.apk')
    return
  }
  & (Join-Path $root 'scripts\sign-android.ps1') -Native -QA:$QA
  if ($LASTEXITCODE -ne 0) { throw 'Release signing failed.' }
  if (!$QA) {
    & (Join-Path $PSScriptRoot 'device.ps1') -Install:$Install -Serial $Serial
    return
  }
  if ($Install) {
    $adb = Join-Path $env:ANDROID_HOME 'platform-tools\adb.exe'
    & $adb -P 5147 -s $Serial reverse tcp:5189 tcp:5189
    if ($LASTEXITCODE -ne 0) { throw 'Connect the QA emulator first.' }
    & $adb -P 5147 -s $Serial install --no-incremental -r --user 0 (Join-Path $root "artifacts\android\$apk")
    if ($LASTEXITCODE -ne 0) { throw 'Install failed. No apps have been uninstalled.' }
    & $adb -P 5147 -s $Serial shell am start -W --user 0 -n "$profile/.MainActivity"
    if ($LASTEXITCODE -ne 0) { throw 'Could not launch the installed app.' }
  }
} finally {
  Pop-Location
  $env:KINEFOLD_QA=$oldQA
  $env:NODE_ENV=$oldMode
  $env:CI=$oldCI
}

# Local direct-install signing for one Windows user, separate from Play signing.
[CmdletBinding()]
param([switch]$CreateKey, [switch]$Native, [switch]$QA)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$privateDir = Join-Path $root 'private\android-direct'
$key = Join-Path $privateDir 'kinefold-direct.p12'
$secret = Join-Path $privateDir 'password.dpapi'
$tools = Join-Path $env:ANDROID_HOME 'build-tools\36.0.0'
$keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe'
$signer = Join-Path $tools 'apksigner.bat'
$zipalign = Join-Path $tools 'zipalign.exe'
$unsigned = Join-Path $root 'android\app\build\outputs\apk\release\app-release-unsigned.apk'
$outDir = Join-Path $root 'artifacts\android'
$apk = Join-Path $outDir 'Kinefold-release.apk'
$aligned = Join-Path $outDir 'Kinefold-aligned.apk'
if ($QA -and !$Native) { throw 'QA signing only applies to the native test client.' }
if ($Native) {
    $unsigned = Join-Path $root 'mobile\android\app\build\outputs\apk\release\app-release-unsigned.apk'
    $label = if ($QA) { 'Kinefold-native-qa' } else { 'Kinefold-native' }
    $expected = if ($QA) { 'com.kinefold.clinic.qa' } else { 'com.kinefold.clinic' }
    $apk = Join-Path $outDir ($label + '.apk')
    $aligned = Join-Path $outDir ($label + '-aligned.apk')
    $manifest = & (Join-Path $tools 'aapt.exe') dump badging $unsigned
    if ($LASTEXITCODE -ne 0 -or !($manifest -like "package: name='$expected' *") -or ($manifest -like 'application-debuggable*')) {
        throw 'Unexpected native application ID or debuggable release. Check the prebuild profile.'
    }
}
foreach ($path in @($keytool, $signer, $zipalign, $unsigned)) {
    if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing $path" }
}
if (Test-Path Env:KINEFOLD_SIGN_TEMP) { throw 'KINEFOLD_SIGN_TEMP is already set.' }
try {
    if ($CreateKey) {
        if ((Test-Path -LiteralPath $key) -or (Test-Path -LiteralPath $secret)) { throw 'Signing files already exist. Run without -CreateKey.' }
        New-Item -Path $privateDir -ItemType Directory -Force | Out-Null
        $bytes = New-Object byte[] 32
        $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
        $env:KINEFOLD_SIGN_TEMP = [Convert]::ToBase64String($bytes)
        [Array]::Clear($bytes, 0, $bytes.Length)
        $encrypted = ConvertTo-SecureString -String $env:KINEFOLD_SIGN_TEMP -AsPlainText -Force
        ConvertFrom-SecureString -SecureString $encrypted | Set-Content -LiteralPath $secret -NoNewline
        & $keytool -genkeypair -alias kinefold-direct -storetype PKCS12 -keystore $key -storepass:env KINEFOLD_SIGN_TEMP -keypass:env KINEFOLD_SIGN_TEMP -keyalg RSA -keysize 3072 -validity 10950 -dname 'CN=Kinefold Direct Install'
        if ($LASTEXITCODE -ne 0) { throw 'Could not create the local signing key.' }
    } else {
        $encrypted = Get-Content -Raw -LiteralPath $secret | ConvertTo-SecureString
        $env:KINEFOLD_SIGN_TEMP = [System.Net.NetworkCredential]::new('', $encrypted).Password
    }
    New-Item -Path $outDir -ItemType Directory -Force | Out-Null
    & $zipalign -P 16 -f 4 $unsigned $aligned
    if ($LASTEXITCODE -ne 0) { throw 'Alignment failed.' }
    & $signer sign --ks $key --ks-key-alias kinefold-direct --ks-pass env:KINEFOLD_SIGN_TEMP --out $apk $aligned
    if ($LASTEXITCODE -ne 0) { throw 'Signing failed.' }
    & $signer verify --verbose $apk
    if ($LASTEXITCODE -ne 0) { throw 'Verification failed.' }
    & $zipalign -c -P 16 4 $apk
    if ($LASTEXITCODE -ne 0) { throw 'Alignment check failed.' }
    Write-Output $apk
    Get-FileHash -LiteralPath $apk -Algorithm SHA256 | Select-Object -ExpandProperty Hash
} finally {
    Remove-Item -LiteralPath Env:KINEFOLD_SIGN_TEMP -ErrorAction SilentlyContinue
}

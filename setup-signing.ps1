# One-time: creates the APK signing key (via Docker, no Java needed on this PC),
# then uploads it to the GitHub repo secrets with the gh CLI.
# BACK UP quiz-release.jks + quiz-release.txt outside the repo! Without them an update
# cannot be installed over the old app (it would have to be uninstalled and the results are lost).
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (Test-Path quiz-release.jks) { throw 'quiz-release.jks already exists - not overwriting it.' }

$pass = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ })
docker run --rm -v "${PWD}:/w" -w /w eclipse-temurin:21 keytool -genkeypair `
  -keystore quiz-release.jks -alias quiz -keyalg RSA -keysize 2048 -validity 10000 `
  -dname "CN=Quiz" -storepass $pass -keypass $pass
if ($LASTEXITCODE -ne 0) { throw 'keytool failed' }
[IO.File]::WriteAllText("$PWD\quiz-release.txt", "alias=quiz`npassword=$pass`n", (New-Object Text.UTF8Encoding $false))
Write-Host 'Created quiz-release.jks and quiz-release.txt (both git-ignored). BACK THEM UP.'

if (Get-Command gh -ErrorAction SilentlyContinue) {
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\quiz-release.jks")) | gh secret set ANDROID_KEYSTORE_BASE64
  $pass | gh secret set ANDROID_KEYSTORE_PASSWORD
  $pass | gh secret set ANDROID_KEY_PASSWORD
  'quiz' | gh secret set ANDROID_KEY_ALIAS
  Write-Host 'GitHub secrets set.'
} else {
  Write-Host 'gh CLI not found: add the 4 secrets manually (see README).'
}

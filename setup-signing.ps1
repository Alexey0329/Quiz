# One-time: creates the APK signing key (via Docker, no Java needed on this PC),
# then uploads it to the GitHub repo secrets with the gh CLI.
# BACK UP quiz-release.jks + quiz-release.txt outside the repo! Without them an update
# cannot be installed over the old app (it would have to be uninstalled and the results are lost).
param([switch]$UploadOnly)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not $UploadOnly -and (Test-Path quiz-release.jks)) { throw 'quiz-release.jks already exists - not overwriting it (use -UploadOnly to re-send the secrets).' }

if ($UploadOnly) {
  $pass = ((Get-Content quiz-release.txt | Where-Object { $_ -like 'password=*' }) -replace '^password=','').Trim()
} else {
  $pass = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ })
  docker run --rm -v "${PWD}:/w" -w /w eclipse-temurin:21 keytool -genkeypair `
    -keystore quiz-release.jks -alias quiz -keyalg RSA -keysize 2048 -validity 10000 `
    -dname "CN=Quiz" -storepass $pass -keypass $pass
  if ($LASTEXITCODE -ne 0) { throw 'keytool failed' }
  [IO.File]::WriteAllText("$PWD\quiz-release.txt", "alias=quiz`npassword=$pass`n", (New-Object Text.UTF8Encoding $false))
  Write-Host 'Created quiz-release.jks and quiz-release.txt (both git-ignored). BACK THEM UP.'
}

if (Get-Command gh -ErrorAction SilentlyContinue) {
  $remote = (git remote get-url origin) -replace '^.*github\.com[:/]', '' -replace '\.git$', ''
  $secrets = [ordered]@{
    ANDROID_KEYSTORE_BASE64   = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\quiz-release.jks"))
    ANDROID_KEYSTORE_PASSWORD = $pass
    ANDROID_KEY_PASSWORD      = $pass
    ANDROID_KEY_ALIAS         = 'quiz'
  }
  foreach ($name in $secrets.Keys) {
    $secrets[$name] | gh secret set $name -R $remote
    if ($LASTEXITCODE -ne 0) {
      throw "Could not set $name on $remote. The active gh account needs admin access to it: run 'gh auth status', then 'gh auth login' or 'gh auth switch'. Then re-run with -UploadOnly, or add the secrets by hand (see README)."
    }
  }
  Write-Host "GitHub secrets set on $remote."
} else {
  Write-Host 'gh CLI not found: add the 4 secrets manually (see README).'
}

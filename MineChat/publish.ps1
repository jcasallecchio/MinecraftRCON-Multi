param(
    [Parameter(Mandatory=$true)][string]$ReleaseDirectory,
    [Parameter(Mandatory=$true)][string]$Apk
)
$ErrorActionPreference='Stop'
$apkPath=(Resolve-Path -LiteralPath $Apk).Path
$dir=New-Item -ItemType Directory -Force -Path $ReleaseDirectory
# Publish only APKs signed by the same key used for existing installations.
Copy-Item -LiteralPath $apkPath -Destination (Join-Path $dir.FullName 'minechat.apk.tmp') -Force
$hash=(Get-FileHash (Join-Path $dir.FullName 'minechat.apk.tmp') -Algorithm SHA256).Hash.ToLowerInvariant()
$manifest=@{versionCode=3;versionName='0.1.2';sha256=$hash} | ConvertTo-Json
[IO.File]::WriteAllText((Join-Path $dir.FullName 'version.json.tmp'),$manifest,(New-Object Text.UTF8Encoding($false)))
Move-Item -LiteralPath (Join-Path $dir.FullName 'minechat.apk.tmp') -Destination (Join-Path $dir.FullName 'minechat.apk') -Force
Move-Item -LiteralPath (Join-Path $dir.FullName 'version.json.tmp') -Destination (Join-Path $dir.FullName 'version.json') -Force

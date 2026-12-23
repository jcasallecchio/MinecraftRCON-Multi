param(
    [Parameter(Mandatory=$true)][string]$ConsoleDirectory,
    [string]$Exe
)
$ErrorActionPreference='Stop'
$consolePath=(Resolve-Path -LiteralPath $ConsoleDirectory).Path
$source=Join-Path $PSScriptRoot '..\MineDevWeb\console'
$program=Get-Content (Join-Path $PSScriptRoot 'Program.cs') -Raw
$page=Get-Content (Join-Path $source 'voice_desktop.php') -Raw
if($program -notmatch 'internal const string Version = "(\d+\.\d+\.\d+)";'){throw 'Invalid executable version'}
$version=$Matches[1]
if($page -notmatch 'name="interface-revision" content="(\d+)"'){throw 'Invalid interface revision'}
$revision=[int]$Matches[1]
$release=Join-Path $consolePath 'minechat-windows'
New-Item -ItemType Directory -Force -Path $release|Out-Null
$file="MineChat-$version.exe"
$target=Join-Path $release $file
$manifestPath=Join-Path $release 'version.json'
if(Test-Path $manifestPath){
    $previous=Get-Content $manifestPath -Raw|ConvertFrom-Json
    if([version]$previous.version -gt [version]$version){throw 'Cannot publish an older executable'}
    if([version]$previous.version -eq [version]$version -and [int]$previous.interfaceRevision -gt $revision){throw 'Cannot publish an older interface'}
}
if($Exe){
    $exePath=(Resolve-Path -LiteralPath $Exe).Path
    if((Get-Item $exePath).VersionInfo.FileVersion -ne "$version.0"){throw 'Executable version mismatch'}
    Copy-Item -LiteralPath $exePath -Destination $target -Force
}elseif(!(Test-Path $target)){throw 'Executable missing. Build and specify -Exe.'}
$hash=(Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
foreach($relative in @('assets\voice-desktop.css','assets\voice-desktop.js','voice_desktop.php')){
    Copy-Item -LiteralPath (Join-Path $source $relative) -Destination (Join-Path $consolePath $relative) -Force
}
$temp=Join-Path $release 'version.json.tmp'
@{version=$version;file=$file;sha256=$hash;interfaceRevision=$revision}|ConvertTo-Json|Set-Content -Encoding utf8NoBOM $temp
Move-Item -LiteralPath $temp -Destination $manifestPath -Force
Write-Output "Published MineChat $version, interface $revision"

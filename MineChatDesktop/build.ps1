param([string]$Output = "$PSScriptRoot\dist\MineChat.exe")
$ErrorActionPreference='Stop'
$version='1.0.4402.50'
$sdk=Join-Path $env:TEMP "minechat-webview2-$version"
if(!(Test-Path "$sdk\lib\net462\Microsoft.Web.WebView2.Core.dll")){
    New-Item -ItemType Directory -Force $sdk | Out-Null
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile "$sdk\package.zip"
    Expand-Archive "$sdk\package.zip" "$sdk" -Force
}
New-Item -ItemType Directory -Force (Split-Path $Output -Parent) | Out-Null
$csc="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$core="$sdk\lib\net462\Microsoft.Web.WebView2.Core.dll"
$forms="$sdk\lib\net462\Microsoft.Web.WebView2.WinForms.dll"
$loader="$sdk\build\native\x64\WebView2Loader.dll"
& $csc /nologo /target:winexe /platform:x64 /optimize+ "/out:$Output" "/win32icon:$PSScriptRoot\MineChat.ico" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll "/reference:$core" "/reference:$forms" "/resource:$core,Microsoft.Web.WebView2.Core.dll" "/resource:$forms,Microsoft.Web.WebView2.WinForms.dll" "/resource:$loader,WebView2Loader.dll" "$PSScriptRoot\Program.cs"
if($LASTEXITCODE -ne 0){throw 'Build failed'}

param([string]$Dist = 'dist', [string]$Version)
$ErrorActionPreference = 'Stop'
if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw 'Expected stable package version' }
$setup = "CloudCut-Setup-$Version-x64.exe"
$portable = "CloudCut-Portable-$Version-x64.exe"
$zip = "CloudCut-ZIP-$Version-x64.zip"
$names = @($setup, $portable, $zip, "$setup.blockmap", 'latest.yml', 'licenses.txt', 'LICENSE', 'FFmpeg-LICENSE.txt')
foreach ($name in $names) {
  $path = Join-Path $Dist $name
  if (!(Test-Path -LiteralPath $path -PathType Leaf) -or (Get-Item -LiteralPath $path).Length -eq 0) { throw "Missing or empty artifact: $name" }
}
$ffmpegLicenseHash = (Get-FileHash -LiteralPath (Join-Path $Dist 'FFmpeg-LICENSE.txt') -Algorithm SHA256).Hash.ToLowerInvariant()
if ($ffmpegLicenseHash -ne '8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903') { throw 'FFmpeg license differs from the pinned binary archive' }
$meta = Get-Content -LiteralPath (Join-Path $Dist 'latest.yml') -Raw
if ($meta -notmatch "(?m)^version: $([regex]::Escape($Version))\s*$" -or $meta -notmatch "(?m)^path: $([regex]::Escape($setup))\s*$") { throw 'Update metadata version or filename mismatch' }
$hex = (Get-FileHash -LiteralPath (Join-Path $Dist $setup) -Algorithm SHA512).Hash
$sha512 = [Convert]::ToBase64String([byte[]] (0..63 | ForEach-Object { [Convert]::ToByte($hex.Substring($_ * 2, 2), 16) }))
if ($meta -notmatch "(?m)^sha512: $([regex]::Escape($sha512))\s*$") { throw 'Update installer SHA512 mismatch' }
$names | ForEach-Object { (Get-FileHash -LiteralPath (Join-Path $Dist $_) -Algorithm SHA256).Hash.ToLowerInvariant() + '  ' + $_ } | Set-Content (Join-Path $Dist 'SHA256SUMS.txt') -Encoding ascii
Write-Output "Verified release assets for $Version"

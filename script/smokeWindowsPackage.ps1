# Installation changes are intentionally restricted to disposable hosted CI runners.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') { throw 'Run only on a disposable GitHub-hosted runner' }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$setup = (Resolve-Path "dist/CloudCut-Setup-$version-x64.exe").Path
$portable = (Resolve-Path "dist/CloudCut-Portable-$version-x64.exe").Path
$zip = (Resolve-Path "dist/CloudCut-ZIP-$version-x64.zip").Path
$root = Join-Path $env:RUNNER_TEMP ('cloudcut-smoke-' + [guid]::NewGuid().ToString('N'))
$installed = Join-Path $root 'Installed'
New-Item -ItemType Directory -Path $root | Out-Null

function Test-Launch([string]$exe, [string]$label) {
  $profile = Join-Path $root $label
  New-Item -ItemType Directory -Path $profile | Out-Null
  $stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
  $launcher = Start-Process -FilePath $exe -ArgumentList @("--user-data-dir=`"$profile`"", "--config-dir=`"$profile`"", '--disable-networking') -PassThru
  try {
    $deadline = (Get-Date).AddSeconds(60)
    $appProcess = $null
    do {
      $appProcess = Get-Process CloudCut -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -like '*CloudCut*' -and $_.Responding } | Select-Object -First 1
      $log = Join-Path $profile 'app.log'
      if ($appProcess -and (Test-Path $log) -and (Select-String -LiteralPath $log -SimpleMatch 'CloudCut renderer ready' -Quiet)) { break }
      Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $deadline)
    if (!$appProcess -or !(Test-Path $log) -or !(Select-String -LiteralPath $log -SimpleMatch 'CloudCut renderer ready' -Quiet)) { throw "$label renderer did not initialize" }
    $stopwatch.Stop()
    Write-Output "$label launch-to-renderer-ready: $($stopwatch.ElapsedMilliseconds) ms"
    if ($label -eq 'zip' -and $appProcess.Path -ne $exe) { throw 'ZIP did not start directly from extracted directory' }
    $resourcePath = Join-Path (Split-Path $appProcess.Path) 'resources'
    if ($label -eq 'portable') {
      # Reopen the same portable executable with the same profile. The second
      # Electron instance exits; its launcher must not remove the first one's tools.
      $second = Start-Process -FilePath $exe -ArgumentList @("--user-data-dir=`"$profile`"", "--config-dir=`"$profile`"", '--disable-networking') -PassThru
      if (!$second.WaitForExit(60000)) { throw 'Duplicate portable launch did not exit' }
      if ($second.ExitCode -ne 0) { throw 'Duplicate portable launch failed' }
      $appProcess.Refresh()
      if ($appProcess.HasExited) { throw 'First portable instance exited' }
    }
    foreach ($name in @('ffmpeg.exe', 'ffprobe.exe')) {
      $tool = Join-Path $resourcePath $name
      if (!(Test-Path -LiteralPath $tool -PathType Leaf)) { throw "$label missing $name after launch" }
      & $tool -hide_banner -version | Out-Null
      if ($LASTEXITCODE -ne 0) { throw "$label cannot run $name" }
    }
    $sample = Join-Path $profile 'smoke.mp4'
    & (Join-Path $resourcePath 'ffmpeg.exe') -v error -f lavfi -i 'testsrc2=size=160x120:rate=10' -t 1 -c:v libx264 -pix_fmt yuv420p $sample
    if ($LASTEXITCODE -ne 0) { throw "$label media generation failed" }
    & (Join-Path $resourcePath 'ffprobe.exe') -v error -show_format -show_streams -of json $sample | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "$label media probe failed" }
    Write-Output "$label bundled media tools passed after launch"
    $settings = Get-Content (Join-Path $profile 'config.json') -Raw | ConvertFrom-Json
    if ($settings.language -ne 'zh-CN') { throw "$label default language mismatch" }
    $null = $appProcess.CloseMainWindow()
    if (!$appProcess.WaitForExit(15000)) { throw "$label failed to exit normally" }
    Write-Output "$label startup, renderer ready, default language and normal exit passed"
  } finally {
    # All processes on this disposable runner belong to the test.
    Get-Process CloudCut -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    if (!$launcher.HasExited) { $null = $launcher.WaitForExit(10000) }
  }
}
function Install-Test {
  $p = Start-Process -FilePath $setup -ArgumentList @('/S', "/D=$installed") -PassThru -Wait
  if ($p.ExitCode -ne 0 -or !(Test-Path (Join-Path $installed 'CloudCut.exe'))) { throw 'Silent NSIS install failed' }
}
function Uninstall-Test {
  $uninstaller = Join-Path $installed 'Uninstall CloudCut.exe'
  if (!(Test-Path $uninstaller)) { throw 'NSIS uninstaller missing' }
  $p = Start-Process -FilePath $uninstaller -ArgumentList '/S' -PassThru -Wait
  if ($p.ExitCode -ne 0) { throw 'NSIS uninstall failed' }
  $deadline = (Get-Date).AddSeconds(30)
  while ((Test-Path (Join-Path $installed 'CloudCut.exe')) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 500 }
  if (Test-Path (Join-Path $installed 'CloudCut.exe')) { throw 'Executable remained after uninstall' }
}
Install-Test
Test-Launch (Join-Path $installed 'CloudCut.exe') 'installed-first'
Uninstall-Test
Install-Test
Test-Launch (Join-Path $installed 'CloudCut.exe') 'installed-reinstall'
Uninstall-Test
Test-Launch $portable 'portable'
$zipRoot = Join-Path $root 'ExtractedZip'
Expand-Archive -LiteralPath $zip -DestinationPath $zipRoot
$zipExe = @(Get-ChildItem -LiteralPath $zipRoot -Filter CloudCut.exe -File -Recurse)
if ($zipExe.Count -ne 1) { throw 'ZIP must contain exactly one CloudCut.exe' }
Test-Launch $zipExe[0].FullName 'zip'

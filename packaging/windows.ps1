$ErrorActionPreference = 'Stop'
$compiler = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'
if (!(Test-Path $compiler)) {
    choco install innosetup -y --no-progress
    if ($LASTEXITCODE) { throw 'Cannot install Inno Setup' }
}
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
& $compiler /Qp "/DVersion=$version" packaging/windows.iss
if ($LASTEXITCODE) { throw 'Installer build failed' }
$dest = Join-Path $env:RUNNER_TEMP 'OrbitTest'
$installer = Start-Process -FilePath release/Orbit-Windows-x64-Setup.exe -ArgumentList "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /DIR=`"$dest`"" -Wait -PassThru -WindowStyle Hidden
if ($installer.ExitCode) { throw 'Test installation failed' }
node packaging/smoke.mjs (Join-Path $dest 'Orbit.exe')
if ($LASTEXITCODE) { throw 'Windows launch check failed' }

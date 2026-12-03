$ErrorActionPreference = 'Stop'

function Get-ToolDataPath {
    Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'AntigravityCommandCenter'
}

function Get-PowerShellPath {
    Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
}

function Join-WindowsArguments([string[]]$Values) {
    ($Values | ForEach-Object {
        $value = [regex]::Replace($_, '(\\*)"', '$1$1\"')
        $value = [regex]::Replace($value, '(\\+)$', '$1$1')
        '"' + $value + '"'
    }) -join ' '
}

function Test-AntigravityPath([string]$Path) {
    if (-not $Path -or [IO.Path]::GetFileName($Path) -ne 'Antigravity.exe') { return $false }
    (Test-Path -LiteralPath $Path -PathType Leaf) -and
        (Test-Path -LiteralPath (Join-Path (Split-Path -Parent $Path) 'resources\app.asar') -PathType Leaf)
}

function Find-Antigravity {
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\Antigravity\Antigravity.exe'),
        (Join-Path $env:ProgramFiles 'Antigravity\Antigravity.exe')
    )
    $app = Get-Command 'Antigravity.exe' -CommandType Application -ErrorAction SilentlyContinue
    if ($app) { $candidates += $app.Source }
    $candidates | Where-Object { Test-AntigravityPath $_ } | Select-Object -First 1
}

function Get-PortableNode {
    $architecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
    $release = 'v24.23.0'
    $platform = switch ($architecture) {
        'AMD64' { 'x64' }
        'ARM64' { 'arm64' }
        default { throw 'Công cụ hỗ trợ Windows x64 và ARM64.' }
    }
    $name = "node-$release-win-$platform"
    @{ Release = $release; Name = $name; Sha256 = @{
        x64 = '7f8cb5585b380e593928948c25f94dedea987f5f5a8d51fbbf3b2a1511cc8772'
        arm64 = 'aae1d7736df4a9ba8d29aa4e15690b067f3444d19c1988ffddc9edfa7e9fc348'
    }[$platform] }
}

function Find-Node([string]$Directory) {
    $portable = Get-PortableNode
    $candidates = @( (Join-Path $Directory "runtime\$($portable.Name)\node.exe"),
        (Join-Path $env:ProgramFiles 'nodejs\node.exe') )
    $command = Get-Command 'node.exe' -CommandType Application -ErrorAction SilentlyContinue
    if ($command) { $candidates += $command.Source }
    foreach ($candidate in ($candidates | Select-Object -Unique)) {
        if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) { continue }
        $npm = Join-Path (Split-Path -Parent $candidate) 'node_modules\npm\bin\npm-cli.js'
        if (-not (Test-Path -LiteralPath $npm -PathType Leaf)) { continue }
        $version = & $candidate -p 'process.versions.node'
        if ($LASTEXITCODE -eq 0 -and $version -match '^(22|2[4-9]|[3-9][0-9])\.') {
            return @{ Exe = $candidate; Npm = $npm; Version = $version }
        }
    }
}

function Write-Utf8([string]$Path, [string]$Text) {
    [IO.File]::WriteAllText($Path, $Text, (New-Object System.Text.UTF8Encoding($false)))
}

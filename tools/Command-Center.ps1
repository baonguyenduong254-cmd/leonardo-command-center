param(
    [Parameter(Mandatory = $true)][string]$DataDirectory,
    [ValidateSet('install', 'uninstall', 'status')][string]$Action,
    [string]$DashboardCss,
    [string]$PluginIcon
)
. (Join-Path $PSScriptRoot 'Windows.ps1')
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

try {
    $node = Find-Node $DataDirectory
    if (-not $node) { throw 'Hãy cài Node.js trước.' }
    $project = Join-Path (Split-Path -Parent $PSScriptRoot) 'command-center'
    Set-Location -LiteralPath $project
    $env:Path = (Split-Path -Parent $node.Exe) + ';' + $env:Path
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $lockId = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($project.ToLowerInvariant()))).Replace('-', '')
    } finally {
        $sha.Dispose()
    }
    $lock = New-Object System.Threading.Mutex($false, "Local\AntigravityCommandCenter-$lockId")
    try {
        try { $hasLock = $lock.WaitOne(0) } catch [Threading.AbandonedMutexException] { $hasLock = $true }
        if (-not $hasLock) { throw 'Command Center đang được cài hoặc gỡ từ một cửa sổ khác.' }
        $parameters = @('install.mjs', $Action)
        if ($Action -eq 'install') {
            $parameters += @('--node', $node.Exe)
            if ($DashboardCss) { $parameters += @('--dashboard-css', $DashboardCss) }
            if ($PluginIcon) { $parameters += @('--plugin-icon', $PluginIcon) }
            & $node.Exe $node.Npm ci --no-audit --no-fund
            if ($LASTEXITCODE) { throw 'Không cài được thư viện npm.' }
            & $node.Exe $node.Npm run build
            if ($LASTEXITCODE) { throw 'Không tạo được bản cài Command Center.' }
        }
        & $node.Exe @parameters
        if ($LASTEXITCODE) { throw 'Thao tác Command Center thất bại. Xem chi tiết ở phần nhật ký.' }
    } finally {
        if ($hasLock) { $lock.ReleaseMutex() }
        $lock.Dispose()
    }
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}

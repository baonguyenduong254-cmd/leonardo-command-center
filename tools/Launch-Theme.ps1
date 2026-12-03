param([string]$DataDirectory, [switch]$ShowError)
. (Join-Path $PSScriptRoot 'Appearance.ps1')

try {
    if (-not $DataDirectory) { $DataDirectory = Get-ToolDataPath }
    $settings = Get-AppearanceSettings $DataDirectory
    if (-not (Test-AntigravityPath $settings.App)) { throw 'Mở Run.bat, chọn Antigravity.exe và lưu giao diện.' }
    if (-not $settings.AppIcon -and -not (Get-ThemeCss $settings)) {
        Start-Process -FilePath $settings.App -WorkingDirectory (Split-Path -Parent $settings.App)
        exit 0
    }
    $node = Find-Node $DataDirectory
    if (-not $node) { throw 'Mở Run.bat và bấm Cài Node.js.' }
    $themeArguments = @(Get-AppThemeArguments $DataDirectory $settings $node.Exe)
    & $node.Exe @themeArguments
    if ($LASTEXITCODE -ne 0) { throw 'Không áp dụng được giao diện. Hãy thoát hẳn Antigravity rồi mở lại bằng công cụ hoặc lối tắt.' }
} catch {
    if ($ShowError) {
        Add-Type -AssemblyName System.Windows.Forms
        $null = [Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Tùy biến Antigravity')
    } else {
        [Console]::Error.WriteLine($_.Exception.Message)
    }
    exit 1
}

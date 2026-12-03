. (Join-Path $PSScriptRoot 'Windows.ps1')

function Get-AppearanceSettings([string]$Directory) {
    $config = Join-Path $Directory 'appearance.json'
    if (Test-Path -LiteralPath $config -PathType Leaf) {
        Get-Content -LiteralPath $config -Raw -Encoding UTF8 | ConvertFrom-Json
    }
}

function Save-AppearanceSettings([string]$Directory, $Settings) {
    $null = New-Item -ItemType Directory -Path $Directory -Force
    $config = Join-Path $Directory 'appearance.json'
    $temporary = Join-Path $Directory ('appearance-' + [guid]::NewGuid().ToString('N') + '.tmp')
    try {
        Write-Utf8 $temporary ($Settings | ConvertTo-Json)
        if ([IO.File]::Exists($config)) {
            [IO.File]::Replace($temporary, $config, [NullString]::Value)
        } else {
            [IO.File]::Move($temporary, $config)
        }
    } finally {
        if ([IO.File]::Exists($temporary)) { [IO.File]::Delete($temporary) }
    }
}

function Read-AppearanceFile([string]$Path, [long]$Limit) {
    $file = Get-Item -LiteralPath $Path
    if ($file.PSIsContainer -or $file.Length -lt 1 -or $file.Length -gt $Limit) {
        throw "Tệp trống hoặc vượt giới hạn dung lượng: $($file.Name)."
    }
    return ,([IO.File]::ReadAllBytes($file.FullName))
}

function Read-Wallpaper([string]$Path) {
    [byte[]] $bytes = Read-AppearanceFile $Path (4MB)
    if ($bytes.Length -lt 16) { throw 'Ảnh nền không hợp lệ.' }
    $header = [BitConverter]::ToString($bytes, 0, 12)
    $mime = switch -Regex ($header) {
        '^89-50-4E-47-0D-0A-1A-0A' { 'image/png'; break }
        '^FF-D8-FF' { 'image/jpeg'; break }
        '^52-49-46-46-(?:[0-9A-F]{2}-){4}57-45-42-50$' { 'image/webp'; break }
        default { throw 'Ảnh nền phải là ảnh PNG, JPG hoặc WebP.' }
    }
    'data:' + $mime + ';base64,' + [Convert]::ToBase64String($bytes)
}

function Get-ThemeCss($Settings) {
    $rules = New-Object 'System.Collections.Generic.List[string]'
    $variables = [ordered]@{
        Background = @('--background')
        Foreground = @('--foreground')
        Accent = @('--primary', '--link')
        Sidebar = @('--sidebar', '--sidebar-background')
    }
    $palette = foreach ($key in $variables.Keys) {
        $color = [string]$Settings.$key
        if ($color) {
            if ($color -notmatch '^#[0-9a-fA-F]{6}$') { throw 'Dùng mã màu dạng #RRGGBB hoặc để trống.' }
            foreach ($variable in $variables[$key]) { "${variable}: $color !important;" }
        }
    }
    if ($palette) {
        $rules.Add(":root, .agy-shell { " + ($palette -join ' ') + ' }')
    }
    if ($Settings.Background) { $rules.Add(".agy-shell { background-color: $($Settings.Background) !important; }") }
    if ($Settings.Foreground) { $rules.Add(".agy-shell { color: $($Settings.Foreground) !important; }") }
    if ($Settings.Sidebar) {
        $rules.Add(".agy-shell :is([data-sidebar='true'], .bg-sidebar) { background-color: $($Settings.Sidebar) !important; }")
    }
    if ($Settings.Wallpaper) {
        $image = Read-Wallpaper $Settings.Wallpaper
        $opacity = [int]$Settings.WallpaperOpacity
        if ($opacity -lt 10 -or $opacity -gt 100) { throw 'Độ hiện ảnh nền phải từ 10 đến 100%.' }
        $tint = 100 - $opacity
        $rules.Add(@"
.agy-shell [data-main-content-body="true"]:not([data-has-browser-hole="true"]):not([data-browser-hole]:not([data-browser-hole="false"])) {
    --acc-wallpaper-tint: color-mix(in srgb, var(--background, Canvas) $tint%, transparent);
    background-image: linear-gradient(var(--acc-wallpaper-tint), var(--acc-wallpaper-tint)), url("$image") !important;
    background-position: center !important;
    background-size: cover !important;
    background-repeat: no-repeat !important;
}
.agy-shell [data-main-content-body="true"]:not([data-has-browser-hole="true"]):not([data-browser-hole]:not([data-browser-hole="false"]))
    :is(.agy-sheet, .agy-inset-shell, .bg-background):not(.settings-modal-container, .settings-modal-container *, [role="dialog"], [role="dialog"] *, [data-browser-hole]:not([data-browser-hole="false"])) {
    background-color: transparent !important;
}
"@)
    }
    if ($Settings.Css) {
        [byte[]] $bytes = Read-AppearanceFile $Settings.Css (1MB)
        try {
            $css = (New-Object System.Text.UTF8Encoding($true, $true)).GetString($bytes).TrimStart([char]0xfeff)
        } catch {
            throw 'Tệp CSS phải được lưu dưới dạng UTF-8.'
        }
        $rules.Add($css)
    }
    $rules -join "`r`n"
}

function Get-AppThemeArguments([string]$Directory, $Settings, [string]$NodeExecutable) {
    $launcher = Join-Path (Split-Path -Parent $PSScriptRoot) 'theme\launch.cjs'
    $values = @($launcher, '--app', $Settings.App)
    $css = Get-ThemeCss $Settings
    if ($Settings.AppIcon) {
        [byte[]] $bytes = Read-AppearanceFile $Settings.AppIcon (2MB)
        if ($bytes.Length -lt 16 -or [BitConverter]::ToString($bytes, 0, 8) -ne '89-50-4E-47-0D-0A-1A-0A') {
            throw 'Logo trong Antigravity phải là ảnh PNG.'
        }
        $values += @('--icon', $Settings.AppIcon)
    }
    if (-not $css -and -not $Settings.AppIcon) { throw 'Hãy chọn màu, ảnh nền, tệp CSS hoặc logo cho Antigravity.' }
    if ($css) {
        $null = New-Item -ItemType Directory -Path $Directory -Force
        $output = Join-Path $Directory ('theme-' + [guid]::NewGuid().ToString('N') + '.css')
        try {
            Write-Utf8 $output $css
            if ($NodeExecutable) {
                $null = & $NodeExecutable @values --css $output --check
                if ($LASTEXITCODE) { throw 'CSS hoặc logo không hợp lệ. Xem nhật ký để biết chi tiết.' }
            }
            $cssPath = Join-Path $Directory 'active-theme.css'
            if ([IO.File]::Exists($cssPath)) {
                [IO.File]::Replace($output, $cssPath, [NullString]::Value)
            } else {
                [IO.File]::Move($output, $cssPath)
            }
        } finally {
            if ([IO.File]::Exists($output)) { [IO.File]::Delete($output) }
        }
        $values += @('--css', $cssPath)
    } elseif ($NodeExecutable) {
        $null = & $NodeExecutable @values --check
        if ($LASTEXITCODE) { throw 'Logo hoặc đường dẫn Antigravity không hợp lệ.' }
    }
    $values
}

param([string]$DataDirectory, [switch]$SmokeTest)
. (Join-Path $PSScriptRoot 'Appearance.ps1')
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

if (-not $DataDirectory) { $DataDirectory = Get-ToolDataPath }
$DataDirectory = [IO.Path]::GetFullPath($DataDirectory)
$root = Split-Path -Parent $PSScriptRoot
$state = @{ Job = $null; Theme = $null; Node = $null }
$fields = @{}

$form = New-Object Windows.Forms.Form
$form.Text = 'Tùy biến Antigravity'
$form.StartPosition = 'CenterScreen'
$form.ClientSize = New-Object Drawing.Size(840, 725)
$form.MinimumSize = New-Object Drawing.Size(800, 680)
$form.AutoScaleMode = 'Dpi'
$form.Font = New-Object Drawing.Font('Segoe UI', 10)
$form.BackColor = [Drawing.Color]::White

$shell = New-Object Windows.Forms.TableLayoutPanel
$shell.Dock = 'Fill'
$shell.Padding = New-Object Windows.Forms.Padding(24, 18, 24, 14)
$shell.ColumnCount = 1
$shell.RowCount = 4
$null = $shell.RowStyles.Add((New-Object Windows.Forms.RowStyle([Windows.Forms.SizeType]::Absolute, 45)))
$null = $shell.RowStyles.Add((New-Object Windows.Forms.RowStyle([Windows.Forms.SizeType]::Absolute, 39)))
$null = $shell.RowStyles.Add((New-Object Windows.Forms.RowStyle([Windows.Forms.SizeType]::Percent, 100)))
$null = $shell.RowStyles.Add((New-Object Windows.Forms.RowStyle([Windows.Forms.SizeType]::Absolute, 48)))
$form.Controls.Add($shell)

$heading = New-Object Windows.Forms.Label
$heading.Text = 'Tùy biến Antigravity'
$heading.Font = New-Object Drawing.Font('Segoe UI Semibold', 19)
$heading.Dock = 'Fill'
$shell.Controls.Add($heading, 0, 0)

$runtime = New-Object Windows.Forms.Label
$runtime.Dock = 'Fill'
$runtime.TextAlign = 'MiddleLeft'
$shell.Controls.Add($runtime, 0, 1)

$tabs = New-Object Windows.Forms.TabControl
$tabs.Dock = 'Fill'
$shell.Controls.Add($tabs, 0, 2)
$commandTab = New-Object Windows.Forms.TabPage('Command Center')
$themeTab = New-Object Windows.Forms.TabPage('Giao diện và icon')
$tabs.TabPages.AddRange(@($commandTab, $themeTab))

$status = New-Object Windows.Forms.Label
$status.Dock = 'Fill'
$status.Padding = New-Object Windows.Forms.Padding(0, 8, 0, 0)
$status.AccessibleName = 'Trạng thái'
$shell.Controls.Add($status, 0, 3)

function New-Page($Tab) {
    $page = New-Object Windows.Forms.TableLayoutPanel
    $page.ColumnCount = 3
    $page.Dock = 'Top'
    $page.AutoSize = $true
    $page.Padding = New-Object Windows.Forms.Padding(12, 14, 12, 10)
    $null = $page.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle([Windows.Forms.SizeType]::Absolute, 171)))
    $null = $page.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle([Windows.Forms.SizeType]::Percent, 100)))
    $null = $page.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle([Windows.Forms.SizeType]::Absolute, 90)))
    $Tab.AutoScroll = $true
    $Tab.Controls.Add($page)
    $page
}

function Add-PageRow($Page, $Control, [int]$Height) {
    $index = $Page.RowCount++
    $null = $Page.RowStyles.Add((New-Object Windows.Forms.RowStyle([Windows.Forms.SizeType]::Absolute, $Height)))
    $Control.Dock = 'Fill'
    $Page.Controls.Add($Control, 0, $index)
    $Page.SetColumnSpan($Control, 3)
}

function Add-Description($Page, [string]$Text, [int]$Height = 46) {
    $label = New-Object Windows.Forms.Label
    $label.Text = $Text
    $label.TextAlign = 'MiddleLeft'
    Add-PageRow $Page $label $Height
}

function New-Button([string]$Text) {
    $button = New-Object Windows.Forms.Button
    $button.AutoSize = $true
    $button.Height = 31
    $button.UseVisualStyleBackColor = $true
    $button.Text = $Text
    $button
}

function Add-Field($Page, [string]$Key, [string]$Title, [string]$Picker) {
    $index = $Page.RowCount++
    $null = $Page.RowStyles.Add((New-Object Windows.Forms.RowStyle([Windows.Forms.SizeType]::Absolute, 35)))
    $label = New-Object Windows.Forms.Label
    $label.Dock = 'Fill'
    $label.TextAlign = 'MiddleLeft'
    $label.Text = $Title
    $Page.Controls.Add($label, 0, $index)
    $input = New-Object Windows.Forms.TextBox
    $input.Dock = 'Fill'
    $input.AccessibleName = $Title
    $input.Margin = New-Object Windows.Forms.Padding(3, 5, 3, 3)
    $Page.Controls.Add($input, 1, $index)
    $fields[$Key] = $input
    $button = New-Button 'Chọn…'
    $button.Dock = 'Fill'
    $button.Tag = @{ Input = $input; Picker = $Picker; Title = $Title }
    $button.Add_Click({
        param($sender, $eventArgs)
        $pick = $sender.Tag
        if ($pick.Picker -eq 'color') {
            $dialog = New-Object Windows.Forms.ColorDialog
            try {
                $dialog.FullOpen = $true
                if ($pick.Input.Text -match '^#[0-9a-fA-F]{6}$') {
                    $dialog.Color = [Drawing.ColorTranslator]::FromHtml($pick.Input.Text)
                }
                if ($dialog.ShowDialog($form) -eq 'OK') {
                    $pick.Input.Text = '#{0:X2}{1:X2}{2:X2}' -f $dialog.Color.R, $dialog.Color.G, $dialog.Color.B
                }
            } finally { $dialog.Dispose() }
        } else {
            $dialog = New-Object Windows.Forms.OpenFileDialog
            try {
                $dialog.Title = $pick.Title
                $dialog.Filter = $pick.Picker
                $dialog.RestoreDirectory = $true
                if ($dialog.ShowDialog($form) -eq 'OK') { $pick.Input.Text = $dialog.FileName }
            } finally { $dialog.Dispose() }
        }
    })
    $Page.Controls.Add($button, 2, $index)
}

function New-ButtonRow($Page, $Buttons) {
    $row = New-Object Windows.Forms.FlowLayoutPanel
    $row.WrapContents = $false
    $row.Controls.AddRange($Buttons)
    Add-PageRow $Page $row 42
}

$commandPage = New-Page $commandTab
Add-Description $commandPage 'Cài bảng điều khiển vào Antigravity App. Sau khi cài, mở Plugins → Command Center trong thanh bên.'
$installRuntime = New-Button 'Cài Node.js'
$installPlugin = New-Button 'Cài / cập nhật Command Center'
$removePlugin = New-Button 'Gỡ Command Center'
New-ButtonRow $commandPage @($installRuntime, $installPlugin, $removePlugin)
Add-Description $commandPage 'Có thể dùng CSS và logo riêng cho Command Center. Các lựa chọn này sẽ áp dụng khi cài hoặc cập nhật.'
Add-Field $commandPage 'DashboardCss' 'CSS cho Command Center' 'Tệp CSS (*.css)|*.css'
Add-Field $commandPage 'PluginIcon' 'Logo Command Center' 'Ảnh PNG (*.png)|*.png'
$log = New-Object Windows.Forms.TextBox
$log.Multiline = $true
$log.ReadOnly = $true
$log.ScrollBars = 'Vertical'
$log.Text = 'Tiến trình cài đặt sẽ hiển thị tại đây.'
$log.AccessibleName = 'Nhật ký cài đặt'
Add-PageRow $commandPage $log 155

$themePage = New-Page $themeTab
Add-Description $themePage 'Để trống các mục muốn dùng mặc định. Ảnh nền và logo lấy từ tệp bạn chọn.' 34
Add-Field $themePage 'App' 'Antigravity.exe' 'Antigravity (Antigravity.exe)|Antigravity.exe'
Add-Field $themePage 'Background' 'Màu nền' 'color'
Add-Field $themePage 'Foreground' 'Màu chữ' 'color'
Add-Field $themePage 'Accent' 'Màu nhấn' 'color'
Add-Field $themePage 'Sidebar' 'Màu thanh bên' 'color'
Add-Field $themePage 'Wallpaper' 'Ảnh nền' 'Ảnh PNG, JPG, WebP|*.png;*.jpg;*.jpeg;*.webp'

$index = $themePage.RowCount++
$null = $themePage.RowStyles.Add((New-Object Windows.Forms.RowStyle([Windows.Forms.SizeType]::Absolute, 35)))
$opacityLabel = New-Object Windows.Forms.Label
$opacityLabel.Dock = 'Fill'
$opacityLabel.TextAlign = 'MiddleLeft'
$opacityLabel.Text = 'Độ hiện ảnh nền (%)'
$themePage.Controls.Add($opacityLabel, 0, $index)
$opacity = New-Object Windows.Forms.NumericUpDown
$opacity.AccessibleName = $opacityLabel.Text
$opacity.Minimum = 10
$opacity.Maximum = 100
$opacity.Increment = 5
$opacity.Value = 35
$opacity.Margin = New-Object Windows.Forms.Padding(3, 5, 3, 3)
$themePage.Controls.Add($opacity, 1, $index)

Add-Field $themePage 'Css' 'CSS cho Antigravity' 'Tệp CSS (*.css)|*.css'
Add-Field $themePage 'AppIcon' 'Logo trong Antigravity' 'Ảnh PNG (*.png)|*.png'
Add-Field $themePage 'ShortcutIcon' 'Icon lối tắt Windows' 'Biểu tượng Windows (*.ico)|*.ico'
$save = New-Button 'Lưu tùy biến'
$launch = New-Button 'Mở Antigravity có tùy biến'
$shortcut = New-Button 'Tạo lối tắt trên Desktop'
New-ButtonRow $themePage @($save, $launch, $shortcut)
Add-Description $themePage 'Thoát hẳn Antigravity trước khi mở lại bằng công cụ hoặc lối tắt.' 34

function Refresh-Runtime {
    $state.Node = Find-Node $DataDirectory
    if ($state.Node) { $runtime.Text = "Node.js $($state.Node.Version) và npm đã sẵn sàng." }
    else { $runtime.Text = 'Cần Node.js và npm. Bấm Cài Node.js ở tab Command Center.' }
    $installRuntime.Enabled = -not $state.Job -and -not $state.Node
    $installPlugin.Enabled = -not $state.Job -and [bool]$state.Node
    $removePlugin.Enabled = -not $state.Job -and [bool]$state.Node
}

function Show-Failure([string]$Message) {
    $status.Text = $Message
    $status.ForeColor = [Drawing.Color]::Firebrick
}

function Show-Status([string]$Message) {
    $status.Text = $Message
    $status.ForeColor = [Drawing.Color]::FromArgb(44, 55, 72)
}

function Read-Fields {
    $settings = [ordered]@{}
    foreach ($key in $fields.Keys) { $settings[$key] = $fields[$key].Text.Trim() }
    $settings.WallpaperOpacity = [int]$opacity.Value
    $settings
}

function Save-Fields {
    $settings = Read-Fields
    $null = Get-ThemeCss $settings
    Save-AppearanceSettings $DataDirectory $settings
    $settings
}

function Start-WindowWorker([string]$ScriptName, [string[]]$Parameters) {
    $logs = Join-Path $DataDirectory 'logs'
    $null = New-Item -ItemType Directory -Path $logs -Force
    $tag = $ScriptName + '-' + [guid]::NewGuid().ToString('N')
    $outPath = Join-Path $logs ($tag + '.log')
    $errorPath = Join-Path $logs ($tag + '.err.log')
    $values = @('-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
        (Join-Path $PSScriptRoot $ScriptName), '-DataDirectory', $DataDirectory) + $Parameters
    $process = Start-Process -FilePath (Get-PowerShellPath) -ArgumentList (Join-WindowsArguments $values) -WindowStyle Hidden -PassThru -RedirectStandardOutput $outPath -RedirectStandardError $errorPath
    @{ Process = $process; Output = $outPath; Error = $errorPath }
}

function Read-Worker($Worker) {
    $lines = foreach ($file in @($Worker.Output, $Worker.Error)) {
        if (Test-Path -LiteralPath $file -PathType Leaf) {
            Get-Content -LiteralPath $file -Tail 70 -Encoding UTF8 -ErrorAction SilentlyContinue
        }
    }
    $lines -join "`r`n"
}

function Start-PluginAction([string]$Action, [string]$Message) {
    try {
        $values = @('-Action', $Action)
        if ($Action -eq 'install') {
            $settings = Read-Fields
            if ($settings.DashboardCss) { $values += @('-DashboardCss', $settings.DashboardCss) }
            if ($settings.PluginIcon) { $values += @('-PluginIcon', $settings.PluginIcon) }
            Save-AppearanceSettings $DataDirectory $settings
        }
        $state.Job = Start-WindowWorker 'Command-Center.ps1' $values
        $log.Text = ''
        Show-Status $Message
        Refresh-Runtime
    } catch { Show-Failure $_.Exception.Message }
}

$installRuntime.Add_Click({
    try {
        $state.Job = Start-WindowWorker 'Install-Node.ps1' @()
        $log.Text = ''
        Show-Status 'Đang tải Node.js từ nodejs.org và kiểm tra SHA-256…'
        Refresh-Runtime
    } catch { Show-Failure $_.Exception.Message }
})
$installPlugin.Add_Click({ Start-PluginAction 'install' 'Đang tải thư viện npm, dựng và cài Command Center…' })
$removePlugin.Add_Click({ Start-PluginAction 'uninstall' 'Đang gỡ Command Center…' })
$save.Add_Click({
    try {
        $null = Save-Fields
        Show-Status 'Đã lưu lựa chọn trên máy này.'
    } catch { Show-Failure $_.Exception.Message }
})
$launch.Add_Click({
    try {
        if (-not $state.Node) { throw 'Hãy cài Node.js ở tab Command Center.' }
        if ($state.Theme -and -not $state.Theme.Process.HasExited) { throw 'Antigravity đã mở bằng công cụ. Hãy thoát ứng dụng rồi thử lại.' }
        $settings = Save-Fields
        if (-not (Test-AntigravityPath $settings.App)) { throw 'Hãy chọn Antigravity.exe của Antigravity App.' }
        if (-not $settings.AppIcon -and -not (Get-ThemeCss $settings)) { throw 'Hãy chọn một mục tùy biến giao diện.' }
        $state.Theme = Start-WindowWorker 'Launch-Theme.ps1' @()
        Show-Status 'Đang mở Antigravity với giao diện đã lưu…'
    } catch { Show-Failure $_.Exception.Message }
})
$shortcut.Add_Click({
    try {
        $settings = Save-Fields
        if (-not (Test-AntigravityPath $settings.App)) { throw 'Hãy chọn Antigravity.exe của Antigravity App.' }
        if ($settings.AppIcon -or (Get-ThemeCss $settings)) {
            if (-not $state.Node) { throw 'Hãy cài Node.js ở tab Command Center.' }
            $null = Get-AppThemeArguments $DataDirectory $settings $state.Node.Exe
        }
        $icon = $settings.App
        if ($settings.ShortcutIcon) {
            [byte[]] $bytes = Read-AppearanceFile $settings.ShortcutIcon (2MB)
            if ($bytes.Length -lt 22 -or [BitConverter]::ToString($bytes, 0, 4) -ne '00-00-01-00') {
                throw 'Icon lối tắt phải là tệp .ico hợp lệ.'
            }
            $icon = Join-Path $DataDirectory 'shortcut.ico'
            [IO.File]::WriteAllBytes($icon, $bytes)
        }
        $desktop = [Environment]::GetFolderPath('DesktopDirectory')
        $link = Join-Path $desktop 'Antigravity - giao dien rieng.lnk'
        $launcherPath = Join-Path $PSScriptRoot 'Launch-Theme.ps1'
        $wsh = New-Object -ComObject WScript.Shell
        $item = $wsh.CreateShortcut($link)
        if ((Test-Path -LiteralPath $link) -and
            ($item.TargetPath -ne (Get-PowerShellPath) -or -not $item.Arguments.Contains($launcherPath))) {
            throw 'Tên lối tắt đã được dùng. Hãy đổi tên lối tắt hiện tại rồi thử lại.'
        }
        $item.TargetPath = Get-PowerShellPath
        $item.Arguments = Join-WindowsArguments @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File',
            $launcherPath, '-DataDirectory', $DataDirectory, '-ShowError')
        $item.WorkingDirectory = $root
        $item.IconLocation = "$icon,0"
        $item.Description = 'Mở Antigravity với giao diện đã lưu'
        $item.Save()
        Show-Status 'Đã tạo lối tắt Antigravity - giao dien rieng trên Desktop.'
    } catch { Show-Failure $_.Exception.Message }
})

$timer = New-Object Windows.Forms.Timer
$timer.Interval = 800
$timer.Add_Tick({
    if ($state.Job) {
        $log.Text = Read-Worker $state.Job
        $log.SelectionStart = $log.TextLength
        $log.ScrollToCaret()
        if ($state.Job.Process.HasExited) {
            if ($state.Job.Process.ExitCode -eq 0) { Show-Status 'Hoàn tất. Nếu vừa cài hoặc gỡ plugin, hãy mở lại Antigravity.' }
            else { Show-Failure 'Thao tác thất bại. Xem nhật ký trong tab Command Center.' }
            $state.Job.Process.Dispose()
            $state.Job = $null
            Refresh-Runtime
        }
    }
    if ($state.Theme) {
        $themeMessage = Read-Worker $state.Theme
        if ($themeMessage -and $themeMessage -ne $state.Theme.Message) {
            $state.Theme.Message = $themeMessage
            Show-Status ($themeMessage -split "`r?`n" | Select-Object -Last 1)
        }
        if ($state.Theme.Process.HasExited) {
            if ($state.Theme.Process.ExitCode -ne 0) {
                Show-Failure 'Không mở được giao diện. Thoát hẳn Antigravity rồi thử lại. Chi tiết tại thư mục logs của công cụ.'
            }
            $state.Theme.Process.Dispose()
            $state.Theme = $null
        }
    }
})

try {
    $prior = Get-AppearanceSettings $DataDirectory
    foreach ($key in $fields.Keys) { if ($prior) { $fields[$key].Text = [string]$prior.$key } }
    if ($prior.WallpaperOpacity -ge 10 -and $prior.WallpaperOpacity -le 100) { $opacity.Value = $prior.WallpaperOpacity }
} catch { Show-Failure 'Không đọc được lựa chọn đã lưu. Bạn có thể nhập lại và lưu.' }
if (-not $fields.App.Text) { $fields.App.Text = [string](Find-Antigravity) }
Refresh-Runtime

try {
    if ($SmokeTest) {
        if ($tabs.TabCount -ne 2 -or -not $fields.Wallpaper -or -not $fields.App) { throw 'Thiếu chức năng trong cửa sổ tùy biến.' }
        [Console]::WriteLine('OK: cửa sổ, hai tab, đường dẫn Antigravity và mục chọn ảnh nền.')
    } else {
        $timer.Start()
        [void] $form.ShowDialog()
    }
} finally {
    $timer.Dispose()
    $form.Dispose()
}

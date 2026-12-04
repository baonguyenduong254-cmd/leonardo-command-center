[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$ProjectPath,
    [Parameter(Mandatory = $true)][ValidateSet('company','personal')][string]$Pool,
    [ValidateSet('claude','copilot','gemini')][string[]]$Advisers = @()
)

$ErrorActionPreference = 'Stop'
$project = Get-Item -LiteralPath $ProjectPath -Force
if (!$project.PSIsContainer -or $project.PSProvider.Name -ne 'FileSystem' -or
    $project.FullName -eq $project.Root.FullName -or $project.FullName -eq $env:USERPROFILE) {
    throw 'Choose one specific project folder.'
}
$validAdvisers = if ($Pool -eq 'company') { @('claude') } else { @('copilot','gemini') }
if ($Advisers | Where-Object { $_ -notin $validAdvisers }) {
    throw 'One or more advisers are not in this project pool.'
}
$root = Join-Path $env:LOCALAPPDATA 'LeonardoCodexDesktopHub'
$file = Join-Path $root 'projects.json'
$projects = @()
if (Test-Path -LiteralPath $file) {
    $current = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
    if ($null -eq $current.projects) { throw 'Invalid existing project settings.' }
    $projects = @($current.projects | Where-Object { $_.path -ne $project.FullName })
}
$projects += [pscustomobject]@{
    path = $project.FullName
    pool = $Pool.ToLowerInvariant()
    advisoryProviders = @($Advisers | ForEach-Object { $_.ToLowerInvariant() } | Select-Object -Unique)
}
[IO.Directory]::CreateDirectory($root) | Out-Null
$stage = Join-Path $root ('projects-' + [Guid]::NewGuid().ToString('N') + '.tmp')
[IO.File]::WriteAllText($stage, (ConvertTo-Json -InputObject @{projects=$projects} -Depth 6), [Text.UTF8Encoding]::new($false))
if (Test-Path -LiteralPath $file) {
    $backup = "$file.bak"
    [IO.File]::Replace($stage, $file, $backup)
} else {
    [IO.File]::Move($stage, $file)
}
"Registered $($project.FullName) in the $Pool pool."

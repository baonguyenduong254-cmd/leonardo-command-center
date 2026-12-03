param([Parameter(Mandatory = $true)][string]$DataDirectory)
. (Join-Path $PSScriptRoot 'Windows.ps1')

try {
    $portable = Get-PortableNode
    $runtime = Join-Path $DataDirectory 'runtime'
    $destination = Join-Path $runtime $portable.Name
    if (Test-Path -LiteralPath (Join-Path $destination 'node.exe') -PathType Leaf) {
        if (Find-Node $DataDirectory) { exit 0 }
        throw "Bản Node.js có sẵn trong $destination bị thiếu tệp. Hãy đổi tên thư mục đó rồi thử lại."
    }
    $null = New-Item -ItemType Directory -Path $runtime -Force
    $staging = Join-Path $runtime ('.download-' + [guid]::NewGuid().ToString('N'))
    $null = New-Item -ItemType Directory -Path $staging
    try {
        $archive = Join-Path $staging ($portable.Name + '.zip')
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/$($portable.Release)/$($portable.Name).zip" -OutFile $archive
        if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $portable.Sha256) {
            throw 'Tệp Node.js tải xuống có SHA-256 sai.'
        }
        Expand-Archive -LiteralPath $archive -DestinationPath $staging
        Move-Item -LiteralPath (Join-Path $staging $portable.Name) -Destination $destination
        if (-not (Find-Node $DataDirectory)) { throw 'Kiểm tra Node.js và npm sau khi cài thất bại.' }
        Write-Output "Đã cài Node.js $($portable.Release) cho công cụ."
    } finally {
        # The staging path is a direct child of the selected runtime directory.
        if ($staging -and [IO.Directory]::Exists($staging)) {
            [IO.Directory]::Delete($staging, $true)
        }
    }
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}

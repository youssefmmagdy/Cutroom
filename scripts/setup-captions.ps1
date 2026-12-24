$ErrorActionPreference = 'Stop'
$directory = New-Item -ItemType Directory -Path (Join-Path $PSScriptRoot '../vendor/whisper') -Force
$version = 'v1.8.6'
$files = @('whisper-cli.exe', 'whisper.dll', 'ggml.dll', 'ggml-base.dll', 'ggml-cpu.dll')

function Get-VerifiedFile($url, $file, $expected, $timeout = 240) {
    curl.exe -fLsS --retry 2 --max-time $timeout $url -o $file
    if ($LASTEXITCODE -ne 0) { throw 'Speech engine download failed.' }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash -ne $expected) {
        throw 'Speech engine download failed checksum verification.'
    }
}

if ($files | Where-Object { !(Test-Path -LiteralPath (Join-Path $directory.FullName $_)) }) {
    $download = New-Item -ItemType Directory -Path (Join-Path ([System.IO.Path]::GetTempPath()) ('cutroom-whisper-' + [guid]::NewGuid()))
    $archive = Join-Path $download.FullName 'whisper.zip'
    $members = @($files | ForEach-Object { "Release/$_" })
    Get-VerifiedFile "https://github.com/ggml-org/whisper.cpp/releases/download/$version/whisper-bin-x64.zip" $archive 'B07EA0B1B4115A38E1A7B07DEBF581F0B77D999925F8ACB8F39D322B0BA0A822'
    tar.exe -xf $archive -C $download.FullName $members
    if ($LASTEXITCODE -ne 0) { throw 'Speech engine extraction failed.' }
    foreach ($name in $files) {
        Copy-Item -LiteralPath (Join-Path $download.FullName "Release/$name") -Destination $directory.FullName
    }
    Remove-Item -LiteralPath $archive
}

$detector = Join-Path $directory.FullName 'ggml-silero-v5.1.2.bin'
if (!(Test-Path -LiteralPath $detector)) {
    $incoming = "$detector.download"
    Get-VerifiedFile 'https://huggingface.co/ggml-org/whisper-vad/resolve/e5614ed76a5dd4b03fad5068c89efcd2617a9d1e/ggml-silero-v5.1.2.bin?download=true' $incoming '29940D98D42B91FBD05CE489F3ECF7C72F0A42F027E4875919A28FB4C04EA2CF'
    Move-Item -LiteralPath $incoming -Destination $detector
}

$model = Join-Path $directory.FullName 'ggml-large-v3-q5_0.bin'
$modelHash = 'D75795ECFF3F83B5FAA89D1900604AD8C780ABD5739FAE406DE19F23ECD98AD1'
if (!(Test-Path -LiteralPath $model)) {
    $incoming = "$model.$([guid]::NewGuid()).download"
    Write-Output 'Downloading Whisper Large V3 (1.08 GB)...'
    try {
        Get-VerifiedFile 'https://huggingface.co/ggerganov/whisper.cpp/resolve/fb5ed9369c26eaf08392504d8446da431e0fffb9/ggml-large-v3-q5_0.bin?download=true' $incoming $modelHash 900
        try {
            [System.IO.File]::Move($incoming, $model)
        } catch {
            if (!(Test-Path -LiteralPath $model -PathType Leaf)) { throw }
        }
    } finally {
        Remove-Item -LiteralPath $incoming -ErrorAction SilentlyContinue
    }
}

$license = Join-Path $directory.FullName 'whisper.cpp-LICENSE'
if (!(Test-Path -LiteralPath $license)) {
    curl.exe -fLsS --retry 2 --max-time 45 "https://raw.githubusercontent.com/ggml-org/whisper.cpp/$version/LICENSE" -o $license
    if ($LASTEXITCODE -ne 0) { throw 'Could not download the speech engine license.' }
}
$modelLicense = Join-Path $directory.FullName 'whisper-model-LICENSE'
if (!(Test-Path -LiteralPath $modelLicense)) {
    curl.exe -fLsS --retry 2 --max-time 45 'https://raw.githubusercontent.com/openai/whisper/v20250625/LICENSE' -o $modelLicense
    if ($LASTEXITCODE -ne 0) { throw 'Could not download the speech model license.' }
}
$detectorLicense = Join-Path $directory.FullName 'silero-vad-LICENSE'
if (!(Test-Path -LiteralPath $detectorLicense)) {
    curl.exe -fLsS --retry 2 --max-time 45 'https://raw.githubusercontent.com/snakers4/silero-vad/v5.1.2/LICENSE' -o $detectorLicense
    if ($LASTEXITCODE -ne 0) { throw 'Could not download the voice detector license.' }
}
Write-Output 'Local caption engine and multilingual model are ready.'

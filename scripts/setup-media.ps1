$ErrorActionPreference = 'Stop'
$destination = Join-Path $PSScriptRoot '../vendor/ffmpeg'
if ((Test-Path (Join-Path $destination 'ffmpeg.exe')) -and (Test-Path (Join-Path $destination 'ffprobe.exe'))) { exit 0 }

$version = 'ffmpeg-9.1-essentials_build'
$download = Join-Path ([System.IO.Path]::GetTempPath()) ('cutroom-ffmpeg-' + [guid]::NewGuid())
$archive = Join-Path $download 'ffmpeg.zip'
New-Item -ItemType Directory -Path $download, $destination -Force | Out-Null
curl.exe -fLsS --retry 3 --max-time 180 "https://www.gyan.dev/ffmpeg/builds/packages/$version.zip" -o $archive
if ($LASTEXITCODE -ne 0) { throw 'Media engine download failed.' }
$expected = 'B9BBBB3ACECE000CBEEC994F856649354E52C773807841E78908374B24D658FD'
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash -ne $expected) {
    throw 'The media engine download failed checksum verification.'
}
tar.exe -xf $archive -C $download "$version/bin/ffmpeg.exe" "$version/bin/ffprobe.exe" "$version/LICENSE" "$version/README.txt"
if ($LASTEXITCODE -ne 0) { throw 'Media engine extraction failed.' }

Copy-Item -Path (Join-Path $download "$version/bin/*.exe") -Destination $destination
Copy-Item -Path (Join-Path $download "$version/LICENSE"), (Join-Path $download "$version/README.txt") -Destination $destination
Remove-Item -LiteralPath $archive
Write-Output 'FFmpeg and FFprobe are ready.'

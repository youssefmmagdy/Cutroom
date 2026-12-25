$ErrorActionPreference = 'Stop'
$directory = New-Item -ItemType Directory -Path (Join-Path $PSScriptRoot '../vendor/vision') -Force
$version = '1.5.0'

function Get-VerifiedFile($url, $file, $algorithm, $expected) {
    curl.exe -fLsS --retry 2 --max-time 240 $url -o $file
    if ($LASTEXITCODE -ne 0) { throw 'Vision engine download failed.' }
    if ((Get-FileHash -Algorithm $algorithm -LiteralPath $file).Hash -ne $expected) {
        throw 'Vision engine download failed checksum verification.'
    }
}

# The engine: MediaPipe Tasks Vision, Apache License 2.0.
$files = @{
    'vision_bundle.mjs' = 'vision_bundle.mjs'
    'wasm/vision_wasm_internal.js' = 'vision_wasm_internal.js'
    'wasm/vision_wasm_internal.wasm' = 'vision_wasm_internal.wasm'
    'LICENSE' = 'LICENSE'
    'NOTICE' = 'NOTICE'
}
if ($files.Values | Where-Object { !(Test-Path -LiteralPath (Join-Path $directory.FullName $_)) }) {
    $download = New-Item -ItemType Directory -Path (Join-Path ([System.IO.Path]::GetTempPath()) ('cutroom-vision-' + [guid]::NewGuid()))
    $archive = Join-Path $download.FullName 'vision.tgz'
    Get-VerifiedFile "https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-$version.tgz" $archive 'SHA512' 'C4EFCC301B011B12407453163A1E01F79B4F0B8B0FD69EEA2182F733722CEBDAFF87BFD573475F6008F8F8C4115D00C6F13C303F37E58257621FFD851AB5FA11'
    tar.exe -xf $archive -C $download.FullName
    if ($LASTEXITCODE -ne 0) { throw 'Vision engine extraction failed.' }
    foreach ($name in $files.Keys) {
        Copy-Item -LiteralPath (Join-Path $download.FullName "package/$name") -Destination (Join-Path $directory.FullName $files[$name])
    }
    Remove-Item -LiteralPath $archive
}

# The models by Google, Apache License 2.0.
$models = @(
    @('selfie_multiclass_256x256.tflite', 'image_segmenter/selfie_multiclass_256x256/float32/latest', 'C6748B1253A99067EF71F7E26CA71096CD449BAEFA8F101900EA23016507E0E0'),
    @('face_landmarker.task', 'face_landmarker/face_landmarker/float16/latest', '64184E229B263107BC2B804C6625DB1341FF2BB731874B0BCC2FE6544E0BC9FF'),
    @('pose_landmarker_lite.task', 'pose_landmarker/pose_landmarker_lite/float16/latest', '59929E1D1EE95287735DDD833B19CF4AC46D29BC7AFDDBBF6753C459690D574A')
)
foreach ($model in $models) {
    $file = Join-Path $directory.FullName $model[0]
    if (Test-Path -LiteralPath $file) { continue }
    $incoming = "$file.download"
    Get-VerifiedFile "https://storage.googleapis.com/mediapipe-models/$($model[1])/$($model[0])" $incoming 'SHA256' $model[2]
    Move-Item -LiteralPath $incoming -Destination $file
}
Write-Output 'Local tools for people and faces are ready.'

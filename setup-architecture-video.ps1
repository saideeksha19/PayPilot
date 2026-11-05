$Root = "C:\Users\ddsai\Downloads"
$Filter = "PayPilot_security_architecture*.mp4"

$Matches = Get-ChildItem -Path $Root -File -Filter $Filter -ErrorAction SilentlyContinue
if (-not $Matches) {
    Write-Output "NO_SOURCE"
    exit 1
}

$Source = $Matches[0].FullName
if ($Matches.Count -gt 1) {
    Write-Output "MULTIPLE_MATCHES_FOUND"
    foreach ($m in $Matches) { Write-Output "MATCH=$($m.FullName)" }
}

$SourceItem = Get-Item -Path $Source
Write-Output "SOURCE=$Source"
Write-Output "SOURCE_BYTES=$($SourceItem.Length)"

$DestDir = "C:\Users\ddsai\Downloads\PayPilot\public"
$Dest = Join-Path $DestDir "paypilot-architecture.mp4"
if (-not (Test-Path -Path $DestDir)) {
    New-Item -Path $DestDir -ItemType Directory -Force | Out-Null
    Write-Output "CREATED_DEST_DIR=1"
}

Copy-Item -Path $Source -Destination $Dest -Force
Write-Output "COPY_DONE=1"

$DestItem = Get-Item -Path $Dest
Write-Output "DEST=$Dest"
Write-Output "DEST_BYTES=$($DestItem.Length)"

$bytes = [System.IO.File]::ReadAllBytes($Dest)
$first12 = New-Object byte[] 12
[Array]::Copy($bytes, 0, $first12, 0, [Math]::Min(12, $bytes.Length))
$hex = [BitConverter]::ToString($first12).Replace('-','')
Write-Output "DEST_FIRST_BYTES_HEX=$hex"
Write-Output "DEST_IS_MP4=$($hex.StartsWith('0000001866747970'))"

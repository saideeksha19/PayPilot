$Source = "C:\Users\ddsai\Downloads\PayPilot_security_architecture_a._1f121884.mp4"
$DestDir = "C:\Users\ddsai\Downloads\PayPilot\public"
$Dest = Join-Path $DestDir "paypilot-architecture.mp4"

Write-Output "SOURCE_EXISTS=$((Test-Path -Path $Source))"
$SrcInfo = Get-Item -Path $Source
Write-Output "SOURCE_SIZE_BYTES=$($SrcInfo.Length)"

if (-not (Test-Path -Path $DestDir)) {
    New-Item -Path $DestDir -ItemType Directory -Force | Out-Null
    Write-Output "CREATED_DEST_DIR=1"
}

Copy-Item -Path $Source -Destination $Dest -Force
Write-Output "COPY_DONE=1"

$DestInfo = Get-Item -Path $Dest
Write-Output "DEST_EXISTS=1"
Write-Output "DEST_SIZE_BYTES=$($DestInfo.Length)"

$bytes = [System.IO.File]::ReadAllBytes($Dest)
$first12 = New-Object byte[] 12
[Array]::Copy($bytes, 0, $first12, 0, [Math]::Min(12, $bytes.Length))
$hex = [BitConverter]::ToString($first12).Replace('-','')
Write-Output "DEST_FIRST_BYTES_HEX=$hex"
Write-Output "DEST_HAS_MP4_FTYP_SIG=$(( $bytes.Length -ge 12 -and $hex.StartsWith('0000001866747970') ))"

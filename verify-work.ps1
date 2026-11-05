$Paths = @(
  'src\components\landing\LandingPage.tsx',
  'src\components\layout\Header.tsx',
  'src\components\layout\Sidebar.tsx',
  'src\App.tsx',
  'src\index.css',
  'index.html',
  'public\paypilot-architecture.mp4'
)

$Paths | ForEach-Object {
  $item = Get-Item -Path $_ -ErrorAction Stop
  Write-Output "$($item.FullName) | BYTES=$($item.Length) | MODIFIED=$($item.LastWriteTime.ToString('o'))"
}

Write-Host '---'
$video = 'public\paypilot-architecture.mp4'
$bytes = [System.IO.File]::ReadAllBytes($video)
$o = New-Object byte[] 12
[Array]::Copy($bytes, 0, $o, 0, [Math]::Min(12, $bytes.Length))
$hex = [BitConverter]::ToString($o).Replace('-', '')
Write-Output "VIDEO_BYTES=$($bytes.Length)"
Write-Output "VIDEO_FTYP_HEX=$hex"
Write-Output "VIDEO_IS_MP4=$($hex.StartsWith('0000001866747970'))"

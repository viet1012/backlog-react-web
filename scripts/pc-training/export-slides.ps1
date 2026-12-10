# Xuat lai anh slide cho trang PC Training (public/training/pc).
#
#   npm run export:pc-slides
#   (hoac) powershell -NoProfile -File scripts/pc-training/export-slides.ps1 [-Pptx <duong dan .pptx>]
#
# Can: Microsoft PowerPoint (xuat slide qua COM, khong chup man hinh) + Python co Pillow (pip install pillow).
# Danh sach slide lay tu src/data/training/pcSlideImages.ts (cac dong "slide: N").
# File chi dung ky tu ASCII: PowerShell 5.1 doc file khong BOM theo ANSI.

param(
  [string]$Pptx
)

$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$dataFile = Join-Path $root 'src\data\training\pcSlideImages.ts'
$outDir = Join-Path $root 'public\training\pc'

if (-not $Pptx) {
  $found = Get-ChildItem (Join-Path $root 'docs') -Filter '*KVH PC Final.pptx' | Select-Object -First 1
  if (-not $found) { throw "Khong tim thay file *KVH PC Final.pptx trong docs/. Dung -Pptx <duong dan>." }
  $Pptx = $found.FullName
}
$Pptx = (Resolve-Path $Pptx).Path

$slides = [regex]::Matches((Get-Content $dataFile -Raw -Encoding UTF8), 'slide:\s*(\d+)') |
  ForEach-Object { [int]$_.Groups[1].Value } | Sort-Object -Unique
if (-not $slides) { throw "Khong doc duoc so slide trong $dataFile" }

Write-Host "PPTX : $Pptx"
Write-Host "Slide: $($slides -join ', ')"

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("pc-slides-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $tmp | Out-Null

try {
  Write-Host '1/2 Xuat PNG bang PowerPoint...'
  $ppt = New-Object -ComObject PowerPoint.Application
  try {
    # ReadOnly, Untitled = false, WithWindow = false
    $pres = $ppt.Presentations.Open($Pptx, $true, $false, $false)
    try {
      $count = $pres.Slides.Count
      foreach ($n in $slides) {
        if ($n -gt $count) { throw "pcSlideImages.ts co slide $n nhung file chi co $count slide" }
        $pres.Slides.Item($n).Export((Join-Path $tmp ('slide-{0:D2}.png' -f $n)), 'PNG', 1600, 900)
      }
    } finally { $pres.Close() }
  } finally {
    $ppt.Quit()
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($ppt)
  }

  Write-Host '2/2 Chuyen sang WebP...'
  & python (Join-Path $PSScriptRoot 'convert_slides.py') $tmp $outDir ($slides -join ',')
  if ($LASTEXITCODE -ne 0) { throw "convert_slides.py loi (exit $LASTEXITCODE)" }

  Write-Host "Xong -> $outDir"
} finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}

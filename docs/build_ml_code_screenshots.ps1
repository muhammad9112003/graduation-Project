$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$outDir = Join-Path $PSScriptRoot "ml_code_screenshots"

if (Test-Path -LiteralPath $outDir) {
  Remove-Item -LiteralPath $outDir -Recurse -Force
}
New-Item -ItemType Directory -Path $outDir | Out-Null

Add-Type -AssemblyName System.Drawing

$snippets = @(
  @{ Id="13_01"; Title="Arabic Text Cleaning"; Path="training\ml_core.py"; Start=22; Count=6 },
  @{ Id="13_02"; Title="Dataset Preparation And Weighted Soup"; Path="training\ml_core.py"; Start=29; Count=42 },
  @{ Id="13_03"; Title="TF-IDF Vectorization"; Path="training\ml_core.py"; Start=72; Count=10 },
  @{ Id="13_04"; Title="SVD Embeddings"; Path="training\ml_core.py"; Start=84; Count=6 },
  @{ Id="13_05"; Title="Pair Feature Construction"; Path="training\ml_core.py"; Start=91; Count=12 },
  @{ Id="13_06"; Title="Training Pair Generation"; Path="training\ml_core.py"; Start=103; Count=41 },
  @{ Id="13_07"; Title="RandomForest Training And Metrics"; Path="training\ml_core.py"; Start=145; Count=32 },
  @{ Id="13_08"; Title="Runtime Similarity Scoring"; Path="recommender\services\ml_inference.py"; Start=7; Count=16 },
  @{ Id="13_09"; Title="Artifact Saving"; Path="training\ml_core.py"; Start=193; Count=55 },
  @{ Id="13_10"; Title="Held-out Recommendation Evaluation"; Path="training\ml_core.py"; Start=256; Count=55 },
  @{ Id="13_11"; Title="Model Loading In Django"; Path="recommender\views.py"; Start=220; Count=80 },
  @{ Id="13_12"; Title="Query Recommendation Logic"; Path="recommender\views.py"; Start=762; Count=70 },
  @{ Id="13_13"; Title="Post-ranking MMR"; Path="recommender\services\ranking.py"; Start=50; Count=76 },
  @{ Id="13_14"; Title="Recommendation API"; Path="recommender\http_api.py"; Start=348; Count=30 },
  @{ Id="13_15"; Title="Taste Profile API"; Path="recommender\http_api.py"; Start=117; Count=50 }
)

function Measure-TextWidth([System.Drawing.Graphics]$Graphics, [string]$Text, [System.Drawing.Font]$Font) {
  return [int][Math]::Ceiling($Graphics.MeasureString($Text, $Font).Width)
}

$font = New-Object System.Drawing.Font("Consolas", 13, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Point)
$titleFont = New-Object System.Drawing.Font("Segoe UI", 14, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Point)
$metaFont = New-Object System.Drawing.Font("Segoe UI", 10, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Point)

$summary = @()

foreach ($snippet in $snippets) {
  $sourcePath = Join-Path $repoRoot $snippet.Path
  $allLines = Get-Content -Path $sourcePath
  $selected = $allLines | Select-Object -Skip ($snippet.Start - 1) -First $snippet.Count
  $numbered = @()
  for ($i = 0; $i -lt $selected.Count; $i++) {
    $lineNo = $snippet.Start + $i
    $numbered += ("{0,4} | {1}" -f $lineNo, $selected[$i])
  }

  $tmpBmp = New-Object System.Drawing.Bitmap(10, 10)
  $g = [System.Drawing.Graphics]::FromImage($tmpBmp)
  $maxWidth = 0
  foreach ($line in $numbered) {
    $w = Measure-TextWidth $g $line $font
    if ($w -gt $maxWidth) { $maxWidth = $w }
  }
  $g.Dispose()
  $tmpBmp.Dispose()

  $paddingX = 28
  $titleHeight = 60
  $lineHeight = [int][Math]::Ceiling($font.GetHeight()) + 5
  $width = [Math]::Max(1050, $maxWidth + ($paddingX * 2))
  $height = $titleHeight + ($numbered.Count * $lineHeight) + 28

  $bmp = New-Object System.Drawing.Bitmap($width, $height)
  $graphics = [System.Drawing.Graphics]::FromImage($bmp)
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
  $graphics.Clear([System.Drawing.Color]::FromArgb(13, 17, 23))

  $titleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(230, 237, 243))
  $metaBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(139, 148, 158))
  $codeBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(201, 209, 217))
  $lineBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(121, 192, 255))

  $graphics.DrawString("$($snippet.Id.Replace('_','.'))  $($snippet.Title)", $titleFont, $titleBrush, $paddingX, 14)
  $graphics.DrawString("$($snippet.Path):$($snippet.Start)-$($snippet.Start + $snippet.Count - 1)", $metaFont, $metaBrush, $paddingX, 38)

  $y = $titleHeight
  foreach ($line in $numbered) {
    $parts = $line -split "\|", 2
    $graphics.DrawString(($parts[0] + "|"), $font, $lineBrush, $paddingX, $y)
    if ($parts.Count -gt 1) {
      $lineNoWidth = Measure-TextWidth $graphics ($parts[0] + "| ") $font
      $graphics.DrawString($parts[1], $font, $codeBrush, $paddingX + $lineNoWidth, $y)
    }
    $y += $lineHeight
  }

  $fileName = "$($snippet.Id)_$($snippet.Title -replace '[^A-Za-z0-9]+','_').png"
  $outPath = Join-Path $outDir $fileName
  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose()
  $bmp.Dispose()

  $summary += [pscustomobject]@{
    Order = $snippet.Id.Replace("_", ".")
    Title = $snippet.Title
    Source = $snippet.Path
    Lines = "$($snippet.Start)-$($snippet.Start + $snippet.Count - 1)"
    Screenshot = $fileName
  }
}

$summary | ConvertTo-Json -Depth 3 | Set-Content -Path (Join-Path $outDir "index.json") -Encoding UTF8
$summary | Format-Table -AutoSize
Write-Host "Created screenshots in $outDir"

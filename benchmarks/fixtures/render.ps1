$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$cases = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot 'cases.json') | ConvertFrom-Json
$font = [System.Drawing.Font]::new('Segoe Print', 35)
$label = [System.Drawing.Font]::new('Segoe Print', 22)
$ink = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(34, 47, 88))
$paper = [System.Drawing.Color]::FromArgb(252, 250, 241)
$rule = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(219, 225, 231), 1)
$pen = [System.Drawing.Pen]::new($ink.Color, 4)

try {
    foreach ($item in $cases) {
        $size = [System.Drawing.Size]::new(820, 284)
        $bitmap = [System.Drawing.Bitmap]::new($size.Width, $size.Height)
        $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.Clear($paper)
            $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
            $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
            for ($y = 68; $y -lt $size.Height; $y += 64) {
                $graphics.DrawLine($rule, 0, $y, $size.Width, $y)
            }
            for ($i = 0; $i -lt $item.lines.Count; $i++) {
                $y = 13 + 73 * $i
                $x = 36 + 9 * $i
                $graphics.DrawString($item.lines[$i], $font, $ink, [single]$x, [single]$y)
                if ($null -ne $item.crossOut -and $i -eq $item.crossOut) {
                    $width = $graphics.MeasureString($item.lines[$i], $font).Width
                    $graphics.DrawLine($pen, [single]$x, [single]($y + 38), [single]($x + $width), [single]($y + 24))
                }
            }
            if ($item.diagram -eq 'rectangle') {
                $graphics.DrawRectangle($pen, 454, 66, 218, 127)
                $graphics.DrawString('5x', $label, $ink, [single]548, [single]23)
                $graphics.DrawString('3', $label, $ink, [single]687, [single]110)
            }
            $bitmap.Save((Join-Path $PSScriptRoot "$($item.id).png"), [System.Drawing.Imaging.ImageFormat]::Png)
        } finally {
            $graphics.Dispose()
            $bitmap.Dispose()
        }
    }
} finally {
    $font.Dispose()
    $label.Dispose()
    $ink.Dispose()
    $rule.Dispose()
    $pen.Dispose()
}

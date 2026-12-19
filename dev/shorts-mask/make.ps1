<#
make.ps1 - rebuilds the shorts layers for climb/climb-reach-left and climb/climb-pull (no Python, no AI).
Learns the shorts colour and the grey curve from the other assets/outfit/shorts layers, then masks each frame inside a hand-drawn region.
Writes dev/shorts-mask/out/<frame>.png (the layer), <frame>-overlay.png (mask in red) and tinted previews. Copy the layers to assets/outfit/shorts/climb/ by hand.
Run: powershell -ExecutionPolicy Bypass -File dev\shorts-mask\make.ps1
#>
param([double]$Gmax=1.06,[double]$Rmax=1.45,[double]$Hard=140,[double]$Z=2.5,[int]$Close=3)
$ErrorActionPreference='Stop'
New-Item -ItemType Directory -Force (Join-Path $PSScriptRoot 'out') | Out-Null
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -Path "$PSScriptRoot\ShortsTool.cs"
$app=(Resolve-Path (Join-Path $PSScriptRoot '..\..\assets')).Path
$layers = Get-ChildItem "$app\outfit\shorts" -Recurse -Filter *.png
$b=@(); $l=@()
foreach($f in $layers){ $rel=$f.FullName.Substring("$app\outfit\shorts\".Length); $bp="$app\mascot\climber\default\$rel"; if((Test-Path $bp) -and ($rel -notmatch 'climb-reach-left|climb-pull')){$b+=$bp;$l+=$f.FullName} }  # learn only from the other frames
[void][ShortsTool]::Learn($b,$l)
$polys = @{
 'climb-reach-left' = @(236,535, 300,535, 303,522, 372,522, 376,500, 381,476, 390,462, 400,450, 445,438, 472,456, 468,560, 405,575, 355,600, 352,655, 238,655)
 'climb-pull'       = @(255,690, 262,672, 258,660, 285,648, 305,632, 325,620, 372,622, 414,622, 420,607, 470,612, 470,699, 380,699, 300,697)
}
foreach($k in $polys.Keys){
  [ShortsTool]::Make("$app\mascot\climber\default\climb\$k.png", [int[]]$polys[$k], $Z, $Hard, $Close, $Gmax, $Rmax, "$PSScriptRoot\out\$k.png", "$PSScriptRoot\out\$k-overlay.png")
}
foreach($k in $polys.Keys){
  [ShortsTool]::Preview("$PSScriptRoot\out\$k-overlay.png", "", 148,148,148, 200,420,300,300, "$PSScriptRoot\out\$k-ovcrop.png")
}
foreach($k in $polys.Keys){
  foreach($c in @(@('red',200,50,45),@('khaki',181,159,106),@('navy',31,53,102))){
    [ShortsTool]::Preview("$app\mascot\climber\default\climb\$k.png", "$PSScriptRoot\out\$k.png", $c[1],$c[2],$c[3], 200,420,300,300, "$PSScriptRoot\out\$k-$($c[0]).png")
  }
}

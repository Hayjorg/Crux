<#
make-nopack.ps1 - shorts layers for the No backpack climber on climb/climb-reach-left and climb/climb-pull (no Python, no AI).
The nopack frames are their own art (the body sits a little differently from default), so the default layers don't line up.
Learns the shorts colour and grey curve from the default frames' shorts layers (like make.ps1), then masks each NOPACK frame
inside a region drawn for that frame. Writes dev/shorts-mask/out/nopack-<frame>.png (+ -overlay, tinted previews).
Copy the layers to assets/outfit/shorts/nopack/climb/ by hand.
Run: powershell -ExecutionPolicy Bypass -File dev\shorts-mask\make-nopack.ps1
#>
param([double]$Gmax=1.06,[double]$Rmax=1.45,[double]$Hard=140,[double]$Z=2.5,[int]$Close=3)
$ErrorActionPreference='Stop'
New-Item -ItemType Directory -Force (Join-Path $PSScriptRoot 'out') | Out-Null
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -Path "$PSScriptRoot\ShortsTool.cs"
$app=(Resolve-Path (Join-Path $PSScriptRoot '..\..\assets')).Path
$layers = Get-ChildItem "$app\outfit\shorts" -Recurse -Filter *.png | Where-Object { $_.FullName -notmatch '\\nopack\\' }
$b=@(); $l=@()
foreach($f in $layers){ $rel=$f.FullName.Substring("$app\outfit\shorts\".Length); $bp="$app\mascot\climber\default\$rel"; if(Test-Path $bp){$b+=$bp;$l+=$f.FullName} }
[void][ShortsTool]::Learn($b,$l)
$src = "$app\mascot\climber\variants\nopack\climb"
$polys = @{
 'climb-reach-left' = @(228,538, 262,535, 300,524, 368,511, 366,470, 372,444, 402,436, 452,442, 458,560, 420,578, 382,592, 360,648, 228,650)
 'climb-pull'       = @(252,624, 330,621, 400,620, 418,606, 474,600, 476,700, 404,712, 300,712, 252,702)
}
# reach-left: the shorts have warm highlights, so the colour-ratio limits are looser there (checked: belt, bag and skin stay out).
$loose = @{ "climb-reach-left" = @(1.15, 2.0) }
foreach($k in $polys.Keys){
  $g=$Gmax; $r=$Rmax; if($loose.ContainsKey($k)){ $g=$loose[$k][0]; $r=$loose[$k][1] }
  [ShortsTool]::Make("$src\$k.png", [int[]]$polys[$k], $Z, $Hard, $Close, $g, $r, "$PSScriptRoot\out\nopack-$k.png", "$PSScriptRoot\out\nopack-$k-overlay.png")
}
foreach($k in $polys.Keys){
  foreach($c in @(@('red',200,50,45),@('khaki',181,159,106),@('navy',31,53,102))){
    [ShortsTool]::Preview("$src\$k.png", "$PSScriptRoot\out\nopack-$k.png", $c[1],$c[2],$c[3], 200,420,300,300, "$PSScriptRoot\out\nopack-$k-$($c[0]).png")
  }
}

# Windows. The same as run.sh, for PowerShell 5 and later:
#   powershell -ExecutionPolicy Bypass -File run.ps1 test | all | pose-m130 ...
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$What)
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $PSScriptRoot
$codex = Get-Command codex.cmd, codex.exe, codex -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $codex) { Write-Output "STOP: the codex command isn't installed or isn't on the PATH."; exit 2 }
Remove-Item Env:OPENAI_API_KEY, Env:CODEX_API_KEY -ErrorAction SilentlyContinue     # only ever the ChatGPT plan
& $codex.Source login status *> $null
if ($LASTEXITCODE -ne 0) { Write-Output "STOP: Codex isn't signed in. Run: codex login"; exit 2 }
$order = @(Get-Content 'jobs/order.txt' | Where-Object { $_ })
if (-not $What) { Write-Output 'Use: run.ps1 test | all | <picture names>'; exit 1 }
if ($What[0] -eq 'test') { $ids = $order[0..1] } elseif ($What[0] -eq 'all') { $ids = $order } else { $ids = $What }
$base = $env:CODEX_HOME; if (-not $base) { $base = Join-Path $HOME '.codex' }
$store = Join-Path $base 'generated_images'
New-Item -ItemType Directory -Force 'painted' | Out-Null
foreach ($id in $ids) {
  $j = "jobs/$id"; $out = "painted/$id.png"; $log = "painted/$id.log"
  if (-not (Test-Path "$j/prompt.txt")) { Write-Output "STOP: no job called $id"; exit 1 }
  if (Test-Path $out) { Write-Output "${id}: already there, skipped"; continue }
  Write-Output "${id}: painting..."; $start = Get-Date
  Get-Content -Raw "$j/prompt.txt" | & $codex.Source exec --skip-git-repo-check --sandbox read-only --json -i "$j/1-guide.jpg" -i "$j/2-look.jpg" -i "$j/3-look.jpg" 2>&1 | ForEach-Object { "$_" } | Set-Content -Encoding UTF8 $log
  $code = $LASTEXITCODE; $pic = $null
  $m = Select-String -Path $log -Pattern '"thread_id":"([^"]+)"' | Select-Object -First 1
  if ($m) { $d = Join-Path $store $m.Matches[0].Groups[1].Value; if (Test-Path $d) { $pic = Get-ChildItem $d -Filter *.png | Sort-Object LastWriteTime -Descending | Select-Object -First 1 } }
  if (-not $pic -and (Test-Path $store)) { $pic = Get-ChildItem $store -Recurse -Filter *.png | Where-Object { $_.LastWriteTime -gt $start } | Sort-Object LastWriteTime -Descending | Select-Object -First 1 }
  if (-not $pic) { Write-Output "${id}: FAILED, no picture came back (codex exit $code). End of ${log}:"; Get-Content $log -Tail 5; exit 3 }
  Copy-Item -LiteralPath $pic.FullName $out; Write-Output "${id}: saved $out"
}

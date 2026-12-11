param(
  [Parameter(Mandatory=$true)][string]$Address,
  [string]$Wallet = ""
)
Set-Location $PSScriptRoot
if ($Address -notmatch '^0x[0-9a-fA-F]{40}$') { Write-Host "Contract address is wrong" -ForegroundColor Red; exit 1 }
if ($Wallet -ne "" -and $Wallet -notmatch '^0x[0-9a-fA-F]{40}$') { Write-Host "Wallet address is wrong" -ForegroundColor Red; exit 1 }

Set-Content -Path "shipcheck-site\config.js" -Value "window.SHIPCHECK_ADDRESS = `"$Address`";" -Encoding ASCII
$readme = Get-Content README.md -Encoding UTF8
$readme = $readme -replace '^Contract \(GenLayer Studio network\):.*$', "Contract (GenLayer Studio network): $Address"
Set-Content -Path README.md -Value $readme -Encoding UTF8
if ($Wallet -ne "") { Set-Content -Path shipcheck.txt -Value $Wallet -Encoding ASCII }

if (-not (Test-Path .git)) { git init | Out-Null }
git add -A
git commit -m "ShipCheck" | Out-Null
git branch -M main
git remote remove origin 2>$null
git remote add origin https://github.com/GHILLI27/shipcheck.git
git push -u origin main
if ($LASTEXITCODE -ne 0) { Write-Host "GitHub push failed. Send a screenshot." -ForegroundColor Red; exit 1 }

Set-Location shipcheck-site
vercel deploy --prod --yes

Set-Location $PSScriptRoot
if (-not (Select-String -Path README.md -Pattern 'shipcheck-site.vercel.app' -Quiet)) {
  Add-Content -Path README.md -Value "`r`nWebsite: https://shipcheck-site.vercel.app" -Encoding UTF8
}
git add -A
git commit -m "Fill contract address and website from README" | Out-Null
git push -u origin main
if ($LASTEXITCODE -ne 0) { Write-Host "GitHub push failed. Send a screenshot." -ForegroundColor Red; exit 1 }
Set-Location shipcheck-site
vercel deploy --prod --yes

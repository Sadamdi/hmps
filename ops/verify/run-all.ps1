# Semua pemeriksaan sebelum push, satu perintah:  powershell -File ops/verify/run-all.ps1
# PostgreSQL memori diambil dari $env:UJI_DATABASE_URL (bawaan ~/.cache/hmps-memserver). Sekitar 10 menit.
$ErrorActionPreference = 'Continue'
Set-Location (Join-Path $PSScriptRoot '..\..')
if (-not $env:UJI_DATABASE_URL) { $env:UJI_DATABASE_URL = (Join-Path $HOME '.cache\hmps-memserver') -replace '\\', '/' }
if (-not (Test-Path "$($env:UJI_DATABASE_URL)/node_modules/PostgreSQL uji")) {
	Write-Host "PostgreSQL uji belum ada. Pasang sekali: npm install --prefix `"$($env:UJI_DATABASE_URL)`" PostgreSQL uji"
	exit 1
}
$steps = [ordered]@{
	'tipe'              = { npm run check }
	'hierarki role'     = { npx tsx ops/verify/verify-role-hierarchy.mts }
	'anti-spoofing'     = { npx tsx ops/verify/verify-anti-spoofing.mts }
	'cermin database'   = { npx tsx ops/verify/verify-db-sync.mts }
	'pemulihan cadangan' = { npx tsx ops/verify/verify-db-restore.mts }
	'integrasi akun'    = { npx tsx ops/verify/verify-account-integration.mts }
	'build'             = { npm run build }
}
$failed = @()
foreach ($name in $steps.Keys) {
	Write-Host "== $name"
	& $steps[$name]
	if ($LASTEXITCODE -ne 0) { $failed += $name }
}
if ($failed.Count) { Write-Host "GAGAL: $($failed -join ', ')"; exit 1 }
Write-Host 'SEMUA LULUS'

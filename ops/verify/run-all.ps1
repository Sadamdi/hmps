# Semua pemeriksaan sebelum push, satu perintah:  powershell -File ops/verify/run-all.ps1
# MongoDB memori diambil dari $env:MEMSERVER_FROM (bawaan ~/.cache/hmps-memserver). Sekitar 10 menit.
$ErrorActionPreference = 'Continue'
Set-Location (Join-Path $PSScriptRoot '..\..')
if (-not $env:MEMSERVER_FROM) { $env:MEMSERVER_FROM = (Join-Path $HOME '.cache\hmps-memserver') -replace '\\', '/' }
if (-not (Test-Path "$($env:MEMSERVER_FROM)/node_modules/mongodb-memory-server")) {
	Write-Host "mongodb-memory-server belum ada. Pasang sekali: npm install --prefix `"$($env:MEMSERVER_FROM)`" mongodb-memory-server"
	exit 1
}
$steps = [ordered]@{
	'tipe'              = { npm run check }
	'hierarki role'     = { npx tsx ops/verify/verify-role-hierarchy.mts }
	'anti-spoofing'     = { npx tsx ops/verify/verify-anti-spoofing.mts }
	'cermin database'   = { npx tsx ops/verify/verify-db-sync.mts }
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

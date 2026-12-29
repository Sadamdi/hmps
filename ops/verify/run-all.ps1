# Semua pemeriksaan sebelum push, satu perintah:  powershell -File ops/verify/run-all.ps1
# Database uji diambil dari $env:UJI_DATABASE_URL (PostgreSQL di komputer sendiri). Sekitar 5 menit.
$ErrorActionPreference = 'Continue'
Set-Location (Join-Path $PSScriptRoot '..\..')
if (-not $env:UJI_DATABASE_URL) {
	Write-Host 'Isi dulu UJI_DATABASE_URL, misalnya postgres://hmps@127.0.0.1:5433/postgres (lihat ops/local-db/pc.ps1)'
	exit 1
}
$steps = [ordered]@{
	'tipe'              = { npm run check }
	'hierarki role'     = { npx tsx ops/verify/verify-role-hierarchy.mts }
	'anti-spoofing'     = { npx tsx ops/verify/verify-anti-spoofing.mts }
	'cermin database'   = { npx tsx ops/verify/verify-db-sync.mts }
	'denyut database'   = { npx tsx ops/verify/verify-db-heartbeat.mts }
	'main bersama Enco' = { npx tsx ops/verify/verify-enco-play.mts }
	'daftar endpoint'   = { npx tsx ops/verify/verify-openapi.mts }
	'dokumen API'       = { npx tsx ops/openapi/build.mts --periksa }
	'pemulihan cadangan' = { npx tsx ops/verify/verify-db-restore.mts }
	'sampah'            = { npx tsx ops/verify/verify-recycle-bin.mts }
	'bersih media'      = { npx tsx ops/verify/verify-media-trash.mts }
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

# Database PostgreSQL lokal untuk PC pengembang (hanya 127.0.0.1, tanpa login).
#   .\ops\local-db\pc.ps1 start   -> nyalakan
#   .\ops\local-db\pc.ps1 stop    -> matikan
#   .\ops\local-db\pc.ps1 status  -> cek
# Data disimpan di docs-private\localdb (di-gitignore).
param([ValidateSet('start', 'stop', 'status')][string]$Aksi = 'status')

$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$data = Join-Path $root 'docs-private\localdb'
$bin = Get-ChildItem "$env:USERPROFILE\.cache\database-binaries\PostgreSQL*.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
$listen = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 27017 -State Listen -ErrorAction SilentlyContinue

if ($Aksi -eq 'start') {
	if ($listen) { 'Sudah menyala di postgres://hmps@127.0.0.1:5432/postgres'; return }
	if (-not $bin) { 'Biner PostgreSQL tidak ada di .cache\database-binaries'; exit 1 }
	New-Item -ItemType Directory -Force $data | Out-Null
	Start-Process -FilePath $bin.FullName -WindowStyle Hidden -ArgumentList @('--dbpath', "`"$data`"", '--bind_ip', '127.0.0.1', '--port', '27017', '--wiredTigerCacheSizeGB', '0.5', '--logpath', "`"$data\..\localdb.log`"", '--logappend')
	Start-Sleep -Seconds 4
	'Menyala di postgres://hmps@127.0.0.1:5432/postgres'
} elseif ($Aksi -eq 'stop') {
	if (-not $listen) { 'Sudah mati'; return }
	Stop-Process -Id $listen.OwningProcess -Confirm:$false
	'Dimatikan'
} else {
	if ($listen) { "Menyala (PID $($listen.OwningProcess)), data: $data" } else { 'Mati' }
}

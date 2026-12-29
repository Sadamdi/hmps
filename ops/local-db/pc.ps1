# PostgreSQL lokal untuk PC pengembang (hanya 127.0.0.1, tanpa sandi).
#   .\ops\local-db\pc.ps1 start   -> nyalakan (dibuat otomatis saat pertama)
#   .\ops\local-db\pc.ps1 stop    -> matikan
#   .\ops\local-db\pc.ps1 status  -> cek
# Program PostgreSQL dicari di PATH, atau isi $env:PG_BIN dengan folder bin-nya.
# Data disimpan di docs-private\localdb-pg (di-gitignore).
param([ValidateSet('start', 'stop', 'status')][string]$Aksi = 'status')

$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$data = Join-Path $root 'docs-private\localdb-pg'
$port = if ($env:PG_PORT) { $env:PG_PORT } else { '5432' }
$url = "postgres://hmps@127.0.0.1:$port/postgres"
$listen = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $port -State Listen -ErrorAction SilentlyContinue

function Get-PgTool([string]$Name) {
	if ($env:PG_BIN) { return Join-Path $env:PG_BIN "$Name.exe" }
	$found = Get-Command $Name -ErrorAction SilentlyContinue
	if ($found) { return $found.Source }
	Write-Host "$Name tidak ditemukan. Pasang PostgreSQL 15 ke atas, atau isi `$env:PG_BIN."
	exit 1
}

if ($Aksi -eq 'start') {
	if ($listen) { "Port $port sudah terpakai: $url"; return }
	if (-not (Test-Path (Join-Path $data 'PG_VERSION'))) {
		New-Item -ItemType Directory -Force $data | Out-Null
		& (Get-PgTool 'initdb') -D $data -U hmps -A trust -E UTF8 --locale=C | Out-Null
	}
	Start-Process -FilePath (Get-PgTool 'pg_ctl') -WindowStyle Hidden -Wait -ArgumentList @('-D', "`"$data`"", '-l', "`"$data\..\localdb-pg.log`"", '-o', "`"-p $port -c listen_addresses=127.0.0.1`"", 'start')
	"Menyala di $url"
} elseif ($Aksi -eq 'stop') {
	if (-not $listen) { 'Sudah mati'; return }
	& (Get-PgTool 'pg_ctl') -D $data stop -m fast
} else {
	if ($listen) { "Menyala (PID $($listen.OwningProcess)), data: $data" } else { 'Mati' }
}

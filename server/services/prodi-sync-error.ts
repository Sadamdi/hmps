/** Alasan gagal dalam kalimat yang bisa dibaca admin. */
export function readableSyncError(err: any): string {
	const raw = String(err?.message || err || '');
	if (/HTTP 404|HTTP 410/.test(raw)) return 'halaman sumber sudah tidak ada, data terakhir tetap dipakai';
	if (/HTTP 403/.test(raw)) return 'situs sumber menolak server ini, data terakhir tetap dipakai';
	if (/timeout|aborted|fetch failed|ENOTFOUND|ECONN/i.test(raw)) return 'situs sumber tidak bisa dihubungi, data terakhir tetap dipakai';
	return `${raw.slice(0, 160) || 'tidak terbaca'}, data terakhir tetap dipakai`;
}

/** Menguji kalender tema musiman: npx tsx .agents/tools/kalender/uji.ts */
import { seasonOn, seasonWindows, SEASON_IDS, SEASONS } from '../../../shared/seasons';
import { DEFAULT_UI_CONFIG } from '../../../shared/ui-config';
import { readGraduations } from '../../../server/services/campus-days';
const S = DEFAULT_UI_CONFIG.seasons; let bad = 0; const cek = (t: string, a: unknown, b: unknown) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) bad++; console.log(ok ? 'ok   ' : 'SALAH', t, ok ? '' : `${JSON.stringify(a)} mau ${JSON.stringify(b)}`); };
const w = (id: any, y: number, g?: string[]) => seasonWindows(id, y, [], g).map((x) => x.from === x.to ? x.from.slice(5) : `${x.from.slice(5)}..${x.to.slice(5)}`);
cek('PBAK 2025', w('maba', 2025), ['08-19..08-25']); cek('PBAK 2026', w('maba', 2026), ['08-18..08-24']); console.log('PBAK 2027', w('maba', 2027));
cek('UAS 2026/27', [w('uas', 2026)[1], w('uas', 2027)[0]], ['12-14..12-18', '06-14..06-18']);
const now = Date.parse('2026-12-27'); const item = (t: string, e: string, p = '2026-11-17T01:26:54Z') => ({ title: t, excerpt: e, source: 'uin', publishedAt: p });
const G = readGraduations([item('Ketentuan Pelaksanaan dan Peserta Wisuda Ke-96', 'PENGUMUMAN Nomor :5363/Un.03 Bahwa Wisuda Ke-96 Periode VITahun 2026 dilaksanakan pada : Selasa, 01Desember2026 Pengumuman'), item('Wisuda Ke-95', 'dilaksanakan pada : Sabtu, 17Oktober2026 x'), item('Kalender Akademik', 'dilaksanakan 1 Mei 2026')], now);
cek('baca pengumuman', G, ['2026-10-17', '2026-12-01']); cek('pengumuman basi', readGraduations([item('Wisuda', 'dilaksanakan 1 Mei 2025', '2025-04-01')], now), undefined);
cek('wisuda resmi tampil', seasonOn('2026-12-01', { ...S, graduations: G })?.id, 'wisuda'); cek('perkiraan tidak tampil bila pengumuman terbaca', seasonOn('2027-01-30', { ...S, graduations: G })?.id ?? null, null); cek('perkiraan tampil bila tidak terbaca', seasonOn('2027-01-30', S)?.id, 'wisuda');
console.log('perkiraan 2027', w('wisuda', 2027, G), '2031', w('wisuda', 2031));
let kosong: string[] = [], hari = 0, t0 = Date.now(); for (let y = 2027; y <= 2100; y++) for (const id of SEASON_IDS) if (!seasonWindows(id, y).length && id !== 'galungan') kosong.push(`${id} ${y}`);
cek('tiap tema punya tanggal 2027-2100', kosong, []); for (const y of [2027, 2050, 2100]) { let n = 0; const s = new Set<string>(); for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 864e5) { const a = seasonOn(new Date(t).toISOString().slice(0, 10), S); if (a) { n++; s.add(a.id); } hari++; } console.log(y, n, 'hari bertema,', s.size, 'tema; tak muncul:', SEASON_IDS.filter((i) => !s.has(i) && !S.hidden.includes(i)).join(' ')); }
console.log(hari, 'hari', Date.now() - t0, 'ms', bad ? `SALAH ${bad}` : 'BENAR SEMUA'); console.log(seasonOn('2027-08-17', S)?.id, seasonOn('2027-08-18', S)?.id, seasonOn('2100-12-25', S)?.id, seasonOn('2101-01-02', S)?.id);

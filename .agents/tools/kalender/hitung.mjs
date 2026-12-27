/**
 * Menghitung tanggal hari besar yang mengikuti bulan sampai tahun 2100 dan menulis shared/season-dates.ts.
 *
 *   node .agents/tools/kalender/hitung.mjs          menguji rumus terhadap tanggal resmi, lalu menulis tabelnya
 *   node .agents/tools/kalender/hitung.mjs --uji    menguji saja
 *
 * Tanggal resmi (SKB libur nasional, sidang isbat) selalu didahulukan: tambahkan ke RESMI tiap kali SKB baru terbit.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DAY = 86_400_000;
const FROM = 2027, TO = 2100;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const at = (d) => Date.parse(`${d}T00:00:00Z`);

/* ---------- Matahari dan bulan (Meeus, suku-suku besarnya; galat sekitar 0,02 derajat) ---------- */
const R = Math.PI / 180;
const sin = (x) => Math.sin(x * R), cos = (x) => Math.cos(x * R);
const norm = (x) => ((x % 360) + 360) % 360;
/** Selisih waktu dinamis dan UT dalam hari; perkiraan cukup untuk abad ini. */
const deltaT = (jd) => (62.92 + 0.32217 * ((jd - 2451545) / 365.25) + 0.005589 * ((jd - 2451545) / 365.25) ** 2) / 86400;
const jdOf = (t) => t / DAY + 2440587.5;
function sun(jd) {
	const T = (jd - 2451545) / 36525;
	const M = 357.52911 + 35999.05029 * T;
	const L = 280.46646 + 36000.76983 * T + (1.914602 - 0.004817 * T) * sin(M) + 0.019993 * sin(2 * M) + 0.000289 * sin(3 * M);
	return norm(L - 0.00569 - 0.00478 * sin(125.04 - 1934.136 * T));
}
const LON = [[6.288774, 0, 0, 1, 0], [1.274027, 2, 0, -1, 0], [0.658314, 2, 0, 0, 0], [0.213618, 0, 0, 2, 0], [-0.185116, 0, 1, 0, 0], [-0.114332, 0, 0, 0, 2], [0.058793, 2, 0, -2, 0], [0.057066, 2, -1, -1, 0], [0.053322, 2, 0, 1, 0], [0.045758, 2, -1, 0, 0], [-0.040923, 0, 1, -1, 0], [-0.03472, 1, 0, 0, 0], [-0.030383, 0, 1, 1, 0], [0.015327, 2, 0, 0, -2], [-0.012528, 0, 0, 1, 2], [0.01098, 0, 0, 1, -2], [0.010675, 4, 0, -1, 0], [0.010034, 0, 0, 3, 0], [0.008548, 4, 0, -2, 0], [-0.007888, 2, 1, -1, 0], [-0.006766, 2, 1, 0, 0], [-0.005163, 1, 0, -1, 0], [0.004987, 1, 1, 0, 0], [0.004036, 2, -1, 1, 0], [0.003994, 2, 0, 2, 0], [0.003861, 4, 0, 0, 0], [0.003665, 2, 0, -3, 0]];
const LAT = [[5.128122, 0, 0, 0, 1], [0.280602, 0, 0, 1, 1], [0.277693, 0, 0, 1, -1], [0.173237, 2, 0, 0, -1], [0.055413, 2, 0, -1, 1], [0.046271, 2, 0, -1, -1], [0.032573, 2, 0, 0, 1], [0.017198, 0, 0, 2, 1], [0.009266, 2, 0, 1, -1], [0.008822, 0, 0, 2, -1], [0.008216, 2, -1, 0, -1], [0.004324, 2, 0, -2, -1], [0.0042, 2, 0, 1, 1]];
function moon(jd) {
	const T = (jd - 2451545) / 36525;
	const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T;
	const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T;
	const M = 357.5291092 + 35999.0502909 * T;
	const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T;
	const F = 93.272095 + 483202.0175233 * T - 0.0036539 * T * T;
	const E = 1 - 0.002516 * T;
	const sum = (rows) => rows.reduce((n, [k, d, m, mp, f]) => n + k * E ** Math.abs(m) * sin(d * D + m * M + mp * Mp + f * F), 0);
	return { lon: norm(Lp + sum(LON) - 0.00478 * sin(125.04 - 1934.136 * T)), lat: sum(LAT) };
}
const TILT = 23.4365;
const equator = (lon, lat) => ({
	ra: norm(Math.atan2(sin(lon) * cos(TILT) - Math.tan(lat * R) * sin(TILT), cos(lon)) / R),
	dec: Math.asin(sin(lat) * cos(TILT) + cos(lat) * sin(TILT) * sin(lon)) / R,
});
const altitude = ({ ra, dec }, jd, lat, lon) => {
	const H = 280.46061837 + 360.98564736629 * (jd - 2451545) + lon - ra;
	return Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H)) / R;
};
/** Jarak bujur bulan dari matahari: 0 = bulan baru, 180 = purnama. */
const phase = (t) => { const jd = jdOf(t), e = jd + deltaT(jd); return norm(moon(e).lon - sun(e)); };
/** Saat fase `target` yang terdekat dengan t. */
function phaseNear(target, t) {
	for (let i = 0; i < 8; i++) {
		const off = ((phase(t) - target + 540) % 360) - 180;
		t -= (off / 360) * 29.530588 * DAY;
	}
	return t;
}

/* ---------- Hijriah: tinggi hilal 3 derajat dan elongasi 6,4 derajat saat matahari terbenam di Indonesia ---------- */
const PLACES = [[5.9, 95.3], [-5.1, 105.3], [-7.0, 106.5]]; // ujung barat: di sanalah hilal paling tinggi
function sunset(day, lat, lon) {
	let lo = day + 9 * 3_600_000, hi = day + 14 * 3_600_000;
	for (let i = 0; i < 24; i++) {
		const mid = (lo + hi) / 2, jd = jdOf(mid);
		altitude(equator(sun(jd + deltaT(jd)), 0), jd, lat, lon) > -0.833 ? (lo = mid) : (hi = mid);
	}
	return lo;
}
function seen(day) {
	return PLACES.some(([lat, lon]) => {
		const jd = jdOf(sunset(day, lat, lon)), e = jd + deltaT(jd), m = moon(e), s = sun(e);
		const alt = altitude(equator(m.lon, m.lat), jd, lat, lon);
		const elong = Math.acos(cos(m.lat) * cos(m.lon - s)) / R;
		return alt - 0.95 * cos(alt) + 0.1 >= 3 && elong >= 6.4;
	});
}
/** Hari pertama bulan Hijriah yang bulan barunya jatuh di sekitar t. */
function monthStart(t) {
	const conj = phaseNear(0, t);
	let day = Math.floor((conj + 7 * 3_600_000) / DAY) * DAY;
	while (!(sunset(day, ...PLACES[0]) > conj && seen(day))) day += DAY;
	return day + DAY;
}
// 1 Muharram 1449 H = 6 Juni 2027
const MUHARRAM_1449 = at('2027-06-06');
const LUNATION = 29.530588 * DAY;
const hijri = (month, date, year) => monthStart(MUHARRAM_1449 + ((year - 1449) * 12 + month - 1) * LUNATION - 1.5 * DAY) + (date - 1) * DAY;
function hijriIn(month, date, gregorian) {
	const about = 1449 + Math.round((gregorian - 2027) * 1.0307);
	return [-2, -1, 0, 1, 2].map((k) => iso(hijri(month, date, about + k))).filter((d) => d.startsWith(`${gregorian}-`));
}

/* ---------- Kalender Tionghoa bawaan mesin ---------- */
const chinese = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
function chineseDay(month, date, year) {
	for (let t = Date.UTC(year, 0, 15); t < Date.UTC(year, 11, 1); t += DAY) {
		const p = Object.fromEntries(chinese.formatToParts(t).map((x) => [x.type, x.value]));
		if (p.month === String(month) && p.day === String(date)) return t;
	}
	throw new Error(`Tahun ${year}: tanggal Tionghoa ${month}/${date} tidak ditemukan`);
}
/** Awal bulan Tionghoa dihitung ulang dari bulan barunya (waktu Beijing): kalender bawaan mesin salah sehari saat bulan baru jatuh menjelang tengah malam, misalnya Imlek 2027. */
const chineseMonth = (month, year) => Math.floor((phaseNear(0, chineseDay(month, 1, year)) + 8 * 3_600_000) / DAY) * DAY;
/** Waisak: hari purnama (waktu Indonesia barat) pada bulan keempat kalender Tionghoa. */
const waisak = (year) => iso(phaseNear(180, chineseDay(4, 15, year) + 12 * 3_600_000) + 7 * 3_600_000);

/* ---------- Saka: 64 hari bulan dalam 63 hari (pangalantaka) ---------- */
// Geseran ini dicari dari tanggal Nyepi resmi 2006-2028; lihat uji di bawah
const SAKA_SHIFT = 23.774;
const tithi = (day) => Math.floor(((day / DAY) * 64) / 63 + SAKA_SHIFT);
function nyepi(year) {
	for (let t = Date.UTC(year, 2, 3); ; t += DAY) if (Math.floor(tithi(t) / 30) !== Math.floor(tithi(t - DAY) / 30)) return iso(t);
}

const RULES = {
	imlek: (y) => [iso(chineseMonth(1, y))],
	moonfest: (y) => [iso(chineseMonth(8, y) + 14 * DAY)],
	waisak: (y) => [waisak(y)],
	nyepi: (y) => [nyepi(y)],
	muharram: (y) => hijriIn(1, 1, y),
	maulid: (y) => hijriIn(3, 12, y),
	isra: (y) => hijriIn(7, 27, y),
	ramadan: (y) => hijriIn(9, 1, y),
	lebaran: (y) => hijriIn(10, 1, y),
	adha: (y) => hijriIn(12, 10, y),
};

/** Yang sudah ditetapkan pemerintah. Dipakai apa adanya dan menjadi bahan uji rumusnya. */
const RESMI = {
	imlek: { 2022: ['02-01'], 2023: ['01-22'], 2024: ['02-10'], 2025: ['01-29'], 2026: ['02-17'], 2027: ['02-06'] },
	nyepi: { 2006: ['03-30'], 2007: ['03-19'], 2008: ['03-07'], 2009: ['03-26'], 2010: ['03-16'], 2011: ['03-05'], 2012: ['03-23'], 2013: ['03-12'], 2014: ['03-31'], 2015: ['03-21'], 2016: ['03-09'], 2017: ['03-28'], 2018: ['03-17'], 2019: ['03-07'], 2020: ['03-25'], 2021: ['03-14'], 2022: ['03-03'], 2023: ['03-22'], 2024: ['03-11'], 2025: ['03-29'], 2026: ['03-19'], 2027: ['03-08'], 2028: ['03-26'] },
	waisak: { 2007: ['06-01'], 2008: ['05-20'], 2009: ['05-09'], 2010: ['05-28'], 2011: ['05-17'], 2012: ['05-06'], 2013: ['05-25'], 2014: ['05-15'], 2015: ['06-02'], 2016: ['05-22'], 2017: ['05-11'], 2018: ['05-29'], 2019: ['05-19'], 2020: ['05-07'], 2021: ['05-26'], 2022: ['05-16'], 2023: ['06-04'], 2024: ['05-23'], 2025: ['05-12'], 2026: ['05-31'], 2027: ['05-20'] },
	// Kriteria 3 dan 6,4 derajat dipakai sejak 2022
	lebaran: { 2022: ['05-02'], 2023: ['04-22'], 2024: ['04-10'], 2025: ['03-31'], 2026: ['03-21'], 2027: ['03-10'] },
	adha: { 2022: ['07-10'], 2023: ['06-29'], 2024: ['06-17'], 2025: ['06-06'], 2026: ['05-27'], 2027: ['05-17'] },
	muharram: { 2027: ['06-06'] },
	maulid: { 2027: ['08-15'] },
	isra: { 2027: ['01-05', '12-26'] },
};

let wrong = 0, total = 0;
for (const [name, years] of Object.entries(RESMI)) {
	const miss = [];
	for (const [year, dates] of Object.entries(years)) {
		const got = RULES[name](Number(year)).map((d) => d.slice(5));
		total++;
		if (got.join() !== dates.join()) miss.push(`${year}: rumus ${got.join('/')} resmi ${dates.join('/')}`);
	}
	wrong += miss.length;
	console.log(`${name}: ${Object.keys(years).length - miss.length}/${Object.keys(years).length} cocok${miss.length ? ` (${miss.join('; ')})` : ''}`);
}
console.log(`Jumlah: ${total - wrong}/${total}`);

if (!process.argv.includes('--uji')) {
	const rows = Object.entries(RULES).map(([name, rule]) => {
		const list = [];
		for (let y = FROM; y <= TO; y++) list.push((RESMI[name]?.[y] ?? rule(y).map((d) => d.slice(5))).map((d) => d.replace('-', '')).join('/'));
		return `\t${name}: '${list.join(' ')}',`;
	});
	const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../shared/season-dates.ts');
	fs.writeFileSync(file, `// Dibuat oleh .agents/tools/kalender/hitung.mjs. Jangan diubah dengan tangan: perbaiki RESMI di sana lalu jalankan lagi.\n/** Tahun pertama di setiap baris DATES */\nexport const DATES_FROM = ${FROM};\nexport const DATES_TO = ${TO};\n/** Satu kata per tahun, bulan dan tanggal (MMDD); dua tanggal dalam setahun dipisah garis miring. */\nexport const DATES = {\n${rows.join('\n')}\n} as const;\n`);
	console.log('ditulis', path.relative(process.cwd(), file));
}

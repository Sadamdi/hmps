/**
 * Saku ingatan Enco: localStorage yang dipisah per pengguna, jadi dua orang di satu komputer tidak bercampur ingatannya.
 * Tamu memakai saku biasa. Akun memakai saku sendiri, yang diisi salinan saku tamu saat pertama kali masuk supaya
 * perkenalannya berlanjut. Pemiliknya disimpan sebagai sidik pendek, dan tidak ada yang dikirim ke server.
 */
const KEYS = ['hmps-enco-jiwa', 'hmps-enco-kenangan', 'hmps-enco-teman', 'hmps-enco-minat', 'hmps-enco-main', 'hmps-enco-adegan', 'hmps-enco-benda', 'hmps-enco-kunjungan'] as const;
export type PocketKey = (typeof KEYS)[number];
const OWNERS_KEY = 'hmps-enco-pemilik';
/** Komputer lab dipakai banyak orang: hanya beberapa akun terakhir yang disimpan. */
const MAX_OWNERS = 4;

let owner = '';
const nameOf = (key: PocketKey, who = owner) => (who ? `${key}@${who}` : key);

export function readPocket(key: PocketKey, who = owner): any {
	try {
		return JSON.parse(localStorage.getItem(nameOf(key, who)) || 'null');
	} catch {
		return null;
	}
}
export function writePocket(key: PocketKey, value: unknown) {
	try {
		localStorage.setItem(nameOf(key), JSON.stringify(value));
	} catch {
		/* penyimpanan ditolak: ingatannya berlaku selama halaman terbuka */
	}
}
export function emptyPocket(who = owner) {
	for (const key of KEYS) {
		try {
			localStorage.removeItem(nameOf(key, who));
		} catch {
			/* tidak ada yang tersimpan */
		}
	}
}

const before = new Set<() => void>();
const after = new Set<() => void>();
/** `flush` dipanggil sebelum berganti pengguna (menulis yang tertunda), `reload` sesudahnya (membuang salinan di memori). */
export function onOwnerChange({ flush, reload }: { flush?: () => void; reload: () => void }) {
	if (flush) before.add(flush);
	after.add(reload);
}
/** Kosong = tamu. */
export function setPocketOwner(id: string | null | undefined) {
	let next = '';
	if (id) {
		let h = 5381;
		for (let i = 0; i < id.length; i++) h = ((h * 33) ^ id.charCodeAt(i)) >>> 0;
		next = h.toString(36);
	}
	if (next === owner) return;
	before.forEach((run) => run());
	if (next && KEYS.every((key) => readPocket(key, next) === null)) {
		for (const key of KEYS) {
			const old = readPocket(key, '');
			if (old !== null) {
				try {
					localStorage.setItem(nameOf(key, next), JSON.stringify(old));
				} catch {
					/* penyimpanan penuh atau ditolak */
				}
			}
		}
	}
	owner = next;
	if (next) {
		try {
			const saved = JSON.parse(localStorage.getItem(OWNERS_KEY) || '[]');
			const list = [...(Array.isArray(saved) ? saved.filter((x) => typeof x === 'string' && x !== next) : []), next];
			for (const old of list.slice(0, -MAX_OWNERS)) emptyPocket(old);
			localStorage.setItem(OWNERS_KEY, JSON.stringify(list.slice(-MAX_OWNERS)));
		} catch {
			/* penyimpanan ditolak */
		}
	}
	after.forEach((run) => run());
}

/**
 * Nilai contoh di docs/openapi.json. Id-nya sengaja tidak menunjuk data apa pun, jadi menekan Execute pada endpoint ubah
 * atau hapus tidak menyentuh data asli. Halaman /api-docs menggantinya: endpoint baca memakai data yang benar-benar ada,
 * endpoint tulis memakai data yang baru saja dibuat lewat halaman itu.
 */
const ENTITIES = ['berita', 'event', 'year', 'gallery', 'product', 'bundle', 'category', 'campaign', 'work', 'student', 'shortlink', 'member', 'division', 'role', 'user', 'code', 'community', 'feedback', 'bug', 'comment', 'chat', 'storeChat', 'review', 'customer', 'share', 'productShare', 'trash', 'systemError', 'session', 'media', 'payment', 'contribution', 'warning', 'order'] as const;
export type ApiEntity = (typeof ENTITIES)[number];
export const API_ENTITIES: readonly ApiEntity[] = ENTITIES;

/** 24 angka heksadesimal seperti id sungguhan, diawali nol supaya jelas ini contoh. */
export const exampleId = (entity: ApiEntity): string => entity === 'order' ? EXAMPLE_TEXT['order.no'] : `0000000000000000${(0xc0de0000 + ENTITIES.indexOf(entity) + 1).toString(16)}`;

/** Bagian yang diganti huruf acak setiap kali Execute, untuk nilai yang tidak boleh kembar. */
export const RANDOM_MARK = 'acak000';

/** Nilai selain id yang diganti data asli pada endpoint baca. */
export const EXAMPLE_TEXT = {
	'berita.slug': 'contoh-berita',
	'event.slug': 'contoh-event',
	'event.year': '2098',
	'gallery.slug': 'contoh-galeri',
	'product.slug': 'contoh-produk',
	'bundle.slug': 'contoh-paket',
	'work.slug': 'contoh-karya',
	'student.username': 'contoh-mahasiswa',
	'period.name': '2098-2099',
	'order.no': 'CONTOH-0000',
	'tag.name': 'contoh-tag',
	'role.name': 'contoh_peran',
	'curriculum.year': '2097',
} as const;
export type ExampleText = keyof typeof EXAMPLE_TEXT;
/** Kunci pengganti: "berita.id" atau "berita.slug". */
export type ExampleKey = `${ApiEntity}.id` | ExampleText;
export const exampleValue = (key: ExampleKey): string => (key.endsWith('.id') && !(key in EXAMPLE_TEXT) ? exampleId(key.slice(0, -3) as ApiEntity) : EXAMPLE_TEXT[key as ExampleText]);

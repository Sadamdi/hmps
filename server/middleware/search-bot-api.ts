/**
 * Mesin pencari menjalankan JavaScript halaman, jadi data publik yang dipakai halaman
 * harus bisa mereka baca. Hanya GET/HEAD ke daftar ini; jangan tambahkan data pribadi.
 */
const SEARCH_ENGINE_UA = /googlebot|google-inspectiontool|bingbot|yandexbot|duckduckbot|baiduspider|applebot|slurp/i;

const ID = '[a-zA-Z0-9_-]+';
const PUBLIC_READ = [
	'settings',
	'home-images/active',
	'stats',
	'social-feed',
	'communities',
	'info',
	'feedback/public',
	'berita',
	`berita/(?!manage$)${ID}(/(related|events))?`,
	`berita/slug/${ID}(/related)?`,
	'library',
	`library/(?!manage$)${ID}(/related)?`,
	`library/slug/${ID}`,
	'event-years',
	'events/(published|active-home)',
	'events/by-year/\\d{4}',
	`events/${ID}(/related)?`,
	'prodi',
	'organization/(periods|members|positions|overview)',
	'organization/members/' + ID,
	'organization/positions/[0-9-]+',
	'karya/public/(projects|students|categories|tags)',
	'karya/public/(projects|students|tags)/[^/]+',
	`karya/cover/${ID}`,
	'store/public/(settings|categories|products|bundles|campaigns)',
	`store/public/(products|bundles)/${ID}`,
];

const PUBLIC_READ_PATH = new RegExp(`^/api/(c/${ID}/)?(${PUBLIC_READ.join('|')})/?$`);

export function isSearchEnginePublicRead(method: string, path: string, userAgent: string): boolean {
	return (
		(method === 'GET' || method === 'HEAD') &&
		SEARCH_ENGINE_UA.test(userAgent) &&
		PUBLIC_READ_PATH.test(path)
	);
}

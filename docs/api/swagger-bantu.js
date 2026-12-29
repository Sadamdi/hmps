/**
 * Bantuan di halaman /api-docs (dimuat server/swagger.ts):
 *  - id data yang baru dibuat langsung dipakai di endpoint ubah dan hapus,
 *  - tulisan acak000 diganti huruf acak setiap kali Execute,
 *  - gambar atau berkas yang tidak dipilih diisi berkas contoh,
 *  - di situs asli, setiap perubahan ditanyakan dulu,
 *  - bilah atas menunjukkan sedang masuk sebagai siapa.
 */
(() => {
	const KEY = 'hmps-api-buatan';
	const API = window.hmpsApiData;
	let made = {};
	try {
		made = JSON.parse(sessionStorage.getItem(KEY) || '{}');
	} catch {}
	const remember = () => {
		try {
			sessionStorage.setItem(KEY, JSON.stringify(made));
		} catch {}
		paint();
	};

	/** Endpoint di dokumen yang cocok dengan alamat ini. */
	const shapes = API.ops.map((op) => ({ ...op, test: new RegExp(`^${op.path.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '[^/]+')}/?$`), exact: !op.path.includes('{') }));
	const opFor = (method, url) => {
		const at = new URL(url, location.href).pathname;
		const list = shapes.filter((op) => op.method === method.toLowerCase() && op.test.test(at));
		return list.find((op) => op.exact) || list[0];
	};
	const random = () => Math.random().toString(36).slice(2, 8).padEnd(6, '7');
	const swap = (text, mark) => Object.entries(made).reduce((s, [entity, id]) => (API.ids[entity] ? s.replaceAll(API.ids[entity], id) : s), text.replaceAll(API.random, mark));

	/** Gambar 640x400 yang digambar di tempat, dan berkas PDF satu halaman. */
	const picture = () =>
		new Promise((done) => {
			const c = Object.assign(document.createElement('canvas'), { width: 640, height: 400 });
			const x = c.getContext('2d');
			x.fillStyle = '#1D4FD7';
			x.fillRect(0, 0, 640, 400);
			x.fillStyle = '#fff';
			x.font = 'bold 64px sans-serif';
			x.fillText('Contoh', 200, 220);
			c.toBlob((b) => done(new File([b], 'contoh.png', { type: 'image/png' })), 'image/png');
		});
	const paper = () => {
		const parts = ['1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj', '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj', '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj'];
		return new File([`%PDF-1.4\n${parts.join('\n')}\ntrailer<</Root 1 0 R>>\n%%EOF`], 'contoh.pdf', { type: 'application/pdf' });
	};

	/** Balasan tidak membawa metodenya, jadi dicatat saat dikirim. */
	const sent = new Map();
	async function request(req) {
		if (!req.url || req.loadSpec) return req;
		const method = req.method || 'GET';
		const op = opFor(method, req.url);
		const mark = random();
		req.url = swap(req.url, mark);
		req.credentials = 'same-origin';
		sent.set(new URL(req.url, location.href).href, method);
		if (typeof req.body === 'string') req.body = swap(req.body, mark);
		else if (req.body instanceof FormData || (op?.files && !req.body)) {
			const form = new FormData();
			for (const [k, v] of req.body?.entries?.() ?? []) form.append(k, typeof v === 'string' ? swap(v, mark) : v);
			for (const [name, kind] of Object.entries(op?.files ?? {})) {
				const now = form.get(name);
				if (now instanceof File && now.size) continue;
				form.delete(name);
				form.append(name, kind === 'gambar' ? await picture() : paper());
			}
			req.body = form;
			for (const h of Object.keys(req.headers ?? {})) if (/^content-type$/i.test(h)) delete req.headers[h];
		}
		if (API.live && !/^(get|head)$/i.test(method) && !confirm(`Ini situs asli.\n\n${op?.title ?? method}\n${method} ${new URL(req.url, location.href).pathname}\n\nLanjutkan?`)) throw new Error('Dibatalkan.');
		return req;
	}
	/** Id dari balasan, di mana pun letaknya: _id, id, data._id, product._id, dan seterusnya. */
	const idIn = (body, keys = ['_id', 'id'], depth = 0) => {
		if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
		for (const k of keys) if (k === 'orderNo' ? body[k] : /^[a-f0-9]{24}$/i.test(String(body[k] ?? ''))) return String(body[k]);
		if (depth > 2) return null;
		for (const v of Object.values(body)) {
			const id = idIn(v, keys, depth + 1);
			if (id) return id;
		}
		return null;
	};
	function response(res) {
		const method = sent.get(new URL(res.url, location.href).href) || 'GET';
		const op = res.ok && opFor(method, res.url);
		if (!op) return res;
		if (op.makes) {
			const id = idIn(res.body ?? res.obj, op.makes === 'order' ? ['orderNo'] : undefined);
			if (id) {
				made[op.makes] = id;
				remember();
			}
		} else if (/^delete$/i.test(method)) {
			for (const [entity, id] of Object.entries(made)) if (new URL(res.url, location.href).pathname.endsWith(id)) delete made[entity];
			remember();
		}
		if (/\/(login|logout|from-staff|switch-to-staff|revoke)/.test(res.url)) setTimeout(who, 300);
		return res;
	}
	window.hmpsApi = { request, response, idIn, swap };

	/* ---------- Bilah atas ---------- */
	const bar = document.createElement('div');
	bar.setAttribute('role', 'status');
	bar.style.cssText = 'position:sticky;top:0;z-index:10;display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center;padding:10px 20px;background:#0b1130;color:#f1f6fa;font:14px/1.5 system-ui,sans-serif';
	let people = [];
	function paint() {
		bar.replaceChildren();
		const add = (tag, text, extra = {}) => bar.append(Object.assign(document.createElement(tag), { textContent: text, ...extra }));
		if (people.length) people.forEach((p) => add('span', p));
		else add('span', 'Sesi berakhir. Masuk lagi untuk melanjutkan.');
		const link = (href, text) => add('a', text, { href, target: '_blank', style: 'color:#7fd3ff;text-decoration:underline;padding:6px 0' });
		if (!people.some((p) => p.startsWith('Pengurus'))) link('/login?next=/api-docs/', 'Masuk sebagai pengurus');
		if (!people.some((p) => p.startsWith('Mahasiswa'))) link('/ruang-mahasiswa/masuk', 'Masuk sebagai mahasiswa');
		const count = Object.keys(made).length;
		if (count) {
			add('span', `${count} data contoh dibuat, id-nya dipakai otomatis.`);
			add('button', 'Lupakan', { type: 'button', style: 'min-height:32px;padding:0 12px;border:1px solid #7fd3ff;border-radius:6px;background:none;color:inherit;cursor:pointer', onclick: () => ((made = {}), remember()) });
		}
	}
	async function who() {
		const read = (url) => fetch(url, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
		const [staff, buyer, student] = await Promise.all(['/api/auth/me', '/api/buyer/me', '/api/karya/auth/me'].map(read));
		const s = staff?.user ?? staff?.data ?? staff;
		const b = buyer?.data?.buyer ?? buyer?.data ?? buyer?.buyer;
		const m = student?.data?.student ?? student?.data ?? student?.student;
		people = [s?.username && `Pengurus: ${s.name || s.username} (${s.role})`, b?.name && `Pembeli: ${b.name}`, m?.name && `Mahasiswa: ${m.name}`].filter(Boolean);
		paint();
	}
	addEventListener('focus', () => void who());
	document.body.prepend(bar);
	paint();
	void who();
})();

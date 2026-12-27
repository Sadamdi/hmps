/**
 * Halaman "sedang diperbarui" dengan game lari Enco. Satu berkas tanpa pustaka, dipakai dua tempat:
 * mode maintenance (components/maintenance-mode.tsx) dan halaman saat aplikasi dimatikan untuk pembaruan
 * (ops/maintenance/server.cjs), jadi tampilannya selalu sama. Jangan menambah `import` di sini.
 *
 * Satuan dunia: 1 = tinggi badan Enco. y ke atas, 0 = tanah.
 */
const BEST_KEY = 'hmps-enco-lari';
const SOUND_KEY = 'hmps-enco-lari-suara';
const PHASES = {
	dawn: { sky: ['#F7B58E', '#FCE3C4'], ground: '#C9B9A6', edge: '#E9DCC9', night: 0.12, ink: 'dark' },
	day: { sky: ['#7CC4F0', '#DDF1FB'], ground: '#C4CAD3', edge: '#E6EAEF', night: 0, ink: 'dark' },
	dusk: { sky: ['#6D5BA8', '#F59B6C'], ground: '#94879C', edge: '#C5AFB5', night: 0.5, ink: 'light' },
	night: { sky: ['#0A1238', '#2C4382'], ground: '#3B476C', edge: '#5A6892', night: 1, ink: 'light' },
};
const ORDER = ['dawn', 'day', 'dusk', 'night'];
const phaseNow = (h = new Date().getHours()) => (h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 16 ? 'day' : h >= 16 && h < 18 ? 'dusk' : 'night');

/** w, h: ukuran gambar; box: bagian yang mengenai Enco, dalam pecahan gambar [kiri, bawah, lebar, tinggi]. */
const OBSTACLES = {
	buku: { w: 0.72, box: [0.12, 0, 0.76, 0.9] },
	kerucut: { w: 0.86, box: [0.14, 0, 0.74, 0.85] },
	laptop: { w: 0.82, box: [0.1, 0, 0.78, 0.9] },
	pagar: { w: 1.02, box: [0.08, 0, 0.84, 0.85] },
	kardus: { w: 0.96, box: [0.12, 0, 0.76, 0.85] },
	server: { w: 0.7, box: [0.12, 0, 0.76, 0.95] },
	kutu: { w: 0.74, box: [0.14, 0, 0.72, 0.85], frames: ['kutu', 'kutu2'], walk: 1.1 },
	drone: { w: 1.0, box: [0.14, 0.1, 0.72, 0.7], frames: ['drone', 'drone2'], fly: true, walk: 0.7 },
};
const POWERS = {
	kopi: { time: 5, name: 'Kopi! Enco ngebut dan tidak bisa ditabrak' },
	helm: { time: 0, name: 'Helm! Aman dari satu tabrakan' },
	magnet: { time: 9, name: 'Magnet! Koin datang sendiri' },
};
const MISSIONS = [
	{ text: 'Kumpulkan 15 koin', of: 'coin', n: 15 },
	{ text: 'Lewati 8 rintangan', of: 'pass', n: 8 },
	{ text: 'Meluncur di bawah 2 drone', of: 'under', n: 2 },
	{ text: 'Ambil 2 bonus', of: 'power', n: 2 },
	{ text: 'Lompat ganda 5 kali', of: 'double', n: 5 },
	{ text: 'Kumpulkan 40 koin', of: 'coin', n: 40 },
	{ text: 'Lewati 25 rintangan', of: 'pass', n: 25 },
	{ text: 'Meluncur di bawah 6 drone', of: 'under', n: 6 },
];
const CHEERS = ['Mantap!', 'Terus, terus!', 'Kencang juga kamu!', 'Servernya ikut semangat!', 'Kaki siapa itu? Cepat banget!', 'Bug-nya ketinggalan!'];
const OVERS = {
	buku: 'Tersandung tugas kuliah.', kerucut: 'Kerucutnya sudah oranye begitu, lho.', laptop: 'Kena error 500.', pagar: 'Jalannya memang lagi ditutup.',
	kardus: 'Paket Encoder Store menghadang.', server: 'Menabrak server yang lagi diperbarui.', kutu: 'Kalah sama bug.', drone: 'Drone lewat, Enco lupa menunduk.',
};

const store = {
	get(key) {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	},
	set(key, value) {
		try {
			localStorage.setItem(key, value);
		} catch {
			/* penyimpanan ditolak: rekor berlaku sampai halaman ditutup */
		}
	},
};
const mix = (a, b, t) => a + (b - a) * t;
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const blend = (a, b, t) => {
	const [x, y] = [hex(a), hex(b)];
	return `rgb(${x.map((v, i) => Math.round(mix(v, y[i], t))).join(',')})`;
};
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const make = (tag, className, text) => {
	const el = document.createElement(tag);
	if (className) el.className = className;
	if (text !== undefined) el.textContent = text;
	return el;
};
const ICONS = {
	pause: '<path d="M8 5v14M16 5v14"/>',
	play: '<path d="M8 5l11 7-11 7z"/>',
	sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 8.5a5 5 0 0 1 0 7"/>',
	mute: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.5l4 5M21 9.5l-4 5"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

/**
 * @param {HTMLElement} root
 * @param {{ brand: string, logo?: string, title: string, text: string, atlas: { tall: number, frames: Record<string, number[]> },
 *   images: Record<'atlas'|'campusDay'|'campusNight'|'parkDay'|'parkNight', string>, game?: boolean, waiting?: string,
 *   check?: () => Promise<boolean>, every?: number, onReady?: () => void, links?: { label: string, href: string }[] }} options
 * @returns {() => void} membersihkan semuanya
 */
export function createRun(root, options) {
	const { atlas, images } = options;
	const withGame = options.game !== false;
	const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const off = [];
	const on = (target, name, fn, opts) => {
		target.addEventListener(name, fn, opts);
		off.push(() => target.removeEventListener(name, fn, opts));
	};

	/* ---------- Isi halaman ---------- */
	root.classList.add('er');
	root.replaceChildren();
	const canvas = make('canvas', 'er-canvas');
	canvas.setAttribute('aria-hidden', 'true');
	const head = make('header', 'er-head');
	const brand = make('div', 'er-brand');
	if (options.logo) {
		const img = make('img');
		img.src = options.logo;
		img.alt = '';
		img.width = img.height = 36;
		brand.append(img);
	}
	brand.append(make('span', '', options.brand));
	const tools = make('div', 'er-tools');
	head.append(brand, tools);
	const intro = make('main', 'er-intro');
	intro.append(make('h1', '', options.title), make('p', '', options.text));
	const actions = make('div', 'er-actions');
	const status = make('p', 'er-status', options.waiting || 'Halaman ini terbuka sendiri begitu siap.');
	status.setAttribute('role', 'status');
	intro.append(actions, status);
	const start = make('button', 'er-main', 'Main bareng Enco');
	start.type = 'button';
	if (withGame) actions.append(start);
	for (const link of options.links || []) {
		const a = make('a', 'er-link', link.label);
		a.href = link.href;
		actions.append(a);
	}
	const ready = make('div', 'er-ready');
	ready.hidden = true;
	const open = make('button', '', 'Buka sekarang');
	open.type = 'button';
	ready.append(make('span', '', 'Situsnya sudah siap.'), open);
	const hud = make('div', 'er-hud');
	hud.hidden = true;
	const hudMeters = make('b', 'er-meters', '0 m');
	const hudCoins = make('span', 'er-coins', '0');
	const hudMission = make('span', 'er-mission');
	hud.append(hudMeters, hudCoins, hudMission);
	const shout = make('p', 'er-shout');
	shout.setAttribute('aria-live', 'polite');
	const power = make('div', 'er-power');
	power.hidden = true;
	const powerBar = make('i');
	power.append(make('span'), powerBar);
	const help = make('p', 'er-help');
	const over = make('section', 'er-over');
	over.hidden = true;
	over.setAttribute('aria-label', 'Hasil permainan');
	const pauseCard = make('section', 'er-over');
	pauseCard.hidden = true;
	const resume = make('button', 'er-main', 'Lanjut lari');
	resume.type = 'button';
	pauseCard.append(make('h2', '', 'Istirahat dulu'), resume);
	root.append(canvas, head, intro, hud, power, shout, help, over, pauseCard, ready);

	const toolButton = (name, label, fn) => {
		const b = make('button');
		b.type = 'button';
		b.innerHTML = icon(name);
		b.setAttribute('aria-label', label);
		b.addEventListener('click', fn);
		tools.append(b);
		return b;
	};

	/* ---------- Suara: nada pendek, mati sampai dinyalakan ---------- */
	let audio = null;
	let sound = store.get(SOUND_KEY) === '1';
	const tone = (from, to, time, type = 'square', loud = 0.05, wait = 0) => {
		if (!sound) return;
		try {
			audio ||= new (window.AudioContext || window.webkitAudioContext)();
			if (audio.state === 'suspended') audio.resume();
			const t = audio.currentTime + wait;
			const o = audio.createOscillator();
			const g = audio.createGain();
			o.type = type;
			o.frequency.setValueAtTime(from, t);
			o.frequency.exponentialRampToValueAtTime(to, t + time);
			g.gain.setValueAtTime(loud, t);
			g.gain.exponentialRampToValueAtTime(0.0001, t + time);
			o.connect(g).connect(audio.destination);
			o.start(t);
			o.stop(t + time);
		} catch {
			sound = false;
		}
	};
	const SFX = {
		jump: () => tone(330, 640, 0.14),
		double: () => tone(480, 900, 0.14),
		slide: () => tone(260, 120, 0.2, 'sawtooth', 0.03),
		coin: () => (tone(980, 990, 0.06), tone(1320, 1330, 0.12, 'square', 0.045, 0.06)),
		power: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, f * 1.01, 0.1, 'triangle', 0.09, i * 0.07)),
		smash: () => tone(180, 60, 0.2, 'sawtooth', 0.07),
		hit: () => (tone(300, 70, 0.35, 'sawtooth', 0.08), tone(110, 45, 0.45, 'square', 0.06, 0.08)),
		mile: () => [784, 988, 1175].forEach((f, i) => tone(f, f * 1.01, 0.12, 'triangle', 0.07, i * 0.08)),
	};

	/* ---------- Gambar ---------- */
	const pictures = {};
	let loaded = false;
	const loading = Promise.all(
		Object.entries(images).map(
			([name, src]) =>
				new Promise((done) => {
					const img = new Image();
					img.onload = () => ((pictures[name] = img), done());
					img.onerror = done;
					img.src = src;
				}),
		),
	).then(() => {
		if (!pictures.atlas) return;
		// Lembar yang sama dengan rona malam, ditumpuk sesuai gelapnya suasana
		const shade = document.createElement('canvas');
		shade.width = pictures.atlas.width;
		shade.height = pictures.atlas.height;
		const s = shade.getContext('2d');
		s.drawImage(pictures.atlas, 0, 0);
		s.globalCompositeOperation = 'source-atop';
		s.fillStyle = 'rgba(16,24,78,.42)';
		s.fillRect(0, 0, shade.width, shade.height);
		pictures.shade = shade;
		loaded = true;
	});

	/* ---------- Layar ---------- */
	const g = canvas.getContext('2d');
	let [W, H, U, floor, scale] = [0, 0, 90, 0, 1];
	const resize = () => {
		W = root.clientWidth;
		H = root.clientHeight;
		scale = Math.min(window.devicePixelRatio || 1, 2);
		canvas.width = Math.round(W * scale);
		canvas.height = Math.round(H * scale);
		U = Math.max(62, Math.min(118, W * 0.2, H * 0.19));
		// HP tegak: jalannya lebih tinggi supaya jempol tidak menutupi Enco
		floor = H - Math.max(56, Math.min(H > W ? 190 : 120, H * (H > W ? 0.19 : 0.13)));
		root.style.setProperty('--er-floor', `${H - floor}px`);
	};
	const sizes = new ResizeObserver(() => {
		resize();
		draw(0);
	});
	off.push(() => sizes.disconnect());

	/* ---------- Permainan ---------- */
	const home = phaseNow();
	let state = 'idle';
	let best = Number(store.get(BEST_KEY)) || 0;
	let mission = 0;
	let game;
	let [last, frame, clock, siteReady, scroll] = [0, 0, 0, false, 0];
	let shoutTimer = 0;

	const reset = () => {
		game = {
			t: 0, dist: 0, speed: 4.1, y: 0, vy: 0, jumps: 0, held: false, slide: 0, stride: 0, squash: 0, shake: 0, stop: 0,
			coins: 0, helm: false, turbo: 0, magnet: 0, safe: 0, next: 9, bonus: rand(26, 40), things: [], bits: [], count: {}, done: 0, extra: 0, mile: 1, by: '',
		};
	};
	reset();
	/** Letak Enco dari tepi kiri, dalam satuan dunia */
	const encoX = () => Math.max(0.75, Math.min(2.2, (W * 0.2) / U));
	const ahead = () => W / U - encoX();
	const frameOf = (name) => atlas.frames[name];
	const px = 1 / atlas.tall;

	const say = (text, time = 1900) => {
		shout.textContent = text;
		shout.classList.add('is-on');
		clearTimeout(shoutTimer);
		shoutTimer = setTimeout(() => shout.classList.remove('is-on'), time);
	};
	const spray = (x, y, n, colors, force = 3) => {
		if (calm) return;
		for (let i = 0; i < n; i++) game.bits.push({ x, y, vx: rand(-force, force), vy: rand(0.5, force * 1.4), life: rand(0.4, 0.9), color: pick(colors), size: rand(0.03, 0.08) });
	};
	const count = (what) => {
		game.count[what] = (game.count[what] || 0) + 1;
		const goal = MISSIONS[mission % MISSIONS.length];
		if (goal.of !== what) return showMission();
		if (++game.done >= goal.n) {
			mission++;
			game.done = 0;
			game.extra += 100;
			say('Misi selesai, +100');
			SFX.mile();
			spray(encoX(), game.y + 1, 26, ['#FFC933', '#49C0F8', '#E75B1D', '#5BE38A'], 4);
		}
		showMission();
	};
	const showMission = () => {
		const goal = MISSIONS[mission % MISSIONS.length];
		hudMission.textContent = `${goal.text} (${game.done}/${goal.n})`;
	};
	const total = () => Math.floor(game.dist) + game.coins * 5 + game.extra;

	const press = () => {
		if (state !== 'play') return;
		if (game.jumps >= 2) return;
		const second = game.jumps === 1;
		game.vy = second ? 9 : 11;
		game.jumps++;
		game.held = true;
		game.slide = 0;
		if (second) {
			SFX.double();
			spray(encoX(), game.y, 6, ['#FFFFFF', '#DCE8F6'], 2);
			count('double');
		} else SFX.jump();
	};
	const release = () => {
		game.held = false;
	};
	const duck = (down) => {
		if (state !== 'play') return;
		if (down && !game.slide) SFX.slide();
		game.slide = down ? 1 : 0;
		if (down && game.y > 0) game.vy = Math.min(game.vy, -15);
	};

	const add = (kind, name, x, y, more) => game.things.push({ kind, name, x, y, ...more });
	const coins = (x, y, n, arc) => {
		for (let i = 0; i < n; i++) add('coin', 'koin', x + i * 0.62, y + (arc ? Math.sin(((i + 0.5) / n) * Math.PI) * arc : 0));
	};
	/** Rintangan berikutnya. Jaraknya mengikuti kecepatan, jadi selalu ada waktu untuk bereaksi. */
	const spawn = () => {
		const at = W / U + 1;
		const level = game.dist;
		const low = ['buku', 'kerucut', 'laptop'];
		if (level > 60) low.push('pagar', 'kutu');
		if (level > 140) low.push('kardus');
		const roll = Math.random();
		let length = 0;
		if (level > 90 && roll < 0.26) {
			add('block', 'drone', at, 0.74);
			if (Math.random() < 0.7) coins(at - 1, 0.16, 4, 0);
		} else if (level > 220 && roll < 0.36) {
			add('block', 'server', at, 0);
			coins(at - 0.95, 1.5, 4, 0.55);
		} else if (level > 180 && roll < 0.5) {
			const one = pick(['buku', 'kerucut', 'laptop']);
			add('block', one, at, 0);
			add('block', one, at + 0.78, 0);
			coins(at - 0.8, 1.25, 5, 0.5);
			length = 0.8;
		} else if (level > 320 && roll < 0.6) {
			add('block', pick(low.filter((n) => n !== 'kutu')), at, 0);
			length = Math.max(3.4, game.speed * 0.85);
			add('block', 'drone', at + length, 0.74);
		} else {
			add('block', pick(low), at, 0);
			if (Math.random() < 0.55) coins(at - 0.85, 1.05, 4, 0.55);
		}
		if (game.dist > game.bonus) {
			game.bonus = game.dist + rand(110, 170);
			add('power', pick(game.helm ? ['kopi', 'magnet'] : ['kopi', 'helm', 'magnet']), at + length + game.speed * 0.55, rand(0.5, 1.3));
		}
		game.next = length + game.speed * rand(0.95, 1.6) + 0.8;
	};

	const hitBox = () => (game.slide && game.y < 0.05 ? [encoX() - 0.3, 0.02, 0.62, 0.48] : [encoX() - 0.2, game.y + 0.05, 0.42, 0.84]);
	const boxOf = (thing) => {
		const o = OBSTACLES[thing.name];
		const f = frameOf(thing.name);
		const h = (o.w * f[3]) / f[2];
		const [l, b, w, t] = o.box;
		return [thing.x - o.w / 2 + l * o.w, thing.y + b * h, w * o.w, t * h];
	};
	const touch = (a, b) => a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1];

	const step = (dt) => {
		if (game.stop > 0) {
			game.stop -= dt;
			return;
		}
		game.t += dt;
		const turbo = game.turbo > 0;
		// Layar sempit melihat lebih dekat, jadi kecepatannya dibatasi agar tetap ada 0,85 detik untuk bereaksi
		const cruise = Math.min(4.1 + game.dist * 0.0068, 9.2, ahead() / 0.85);
		game.speed += ((turbo ? cruise * 1.5 : cruise) - game.speed) * Math.min(1, dt * 3);
		const move = game.speed * dt;
		game.dist += move;
		scroll += move;
		game.stride += move;
		for (const key of ['turbo', 'magnet', 'safe']) game[key] = Math.max(0, game[key] - dt);

		// Lompat: ditahan lebih tinggi, dilepas lebih pendek
		if (game.y > 0 || game.vy > 0) {
			const pull = game.vy > 0 && game.held ? 30 : game.vy > 0 ? 54 : 38;
			game.vy -= pull * dt;
			game.y += game.vy * dt;
			if (game.y <= 0) {
				if (game.vy < -6) {
					game.squash = 1;
					spray(encoX(), 0, 5, ['#FFFFFF', '#D5DCE6'], 1.6);
				}
				game.y = game.vy = game.jumps = 0;
			}
		}
		game.squash = Math.max(0, game.squash - dt * 7);
		game.shake = Math.max(0, game.shake - dt * 3);

		game.next -= move;
		if (game.next <= 0) spawn();
		const me = hitBox();
		const mid = [encoX(), game.y + 0.5];
		for (const thing of game.things) {
			const o = OBSTACLES[thing.name];
			if (thing.flung) {
				thing.x += thing.vx * dt;
				thing.y += thing.vy * dt;
				thing.vy -= 22 * dt;
				thing.turn += 9 * dt;
				continue;
			}
			thing.x -= move + (o?.walk || 0) * dt;
			if (thing.kind === 'block') {
				if (o.fly && game.slide && Math.abs(thing.x - encoX()) < 0.5) thing.ducked = true;
				if (!thing.passed && thing.x < encoX() - 0.7) {
					thing.passed = true;
					count('pass');
					if (thing.ducked) count('under');
				}
				if (!touch(me, boxOf(thing)) || game.safe > 0) continue;
				if (turbo || game.helm) {
					if (!turbo) {
						game.helm = false;
						game.safe = 1.1;
						say('Helmnya menyelamatkanmu!');
					}
					Object.assign(thing, { flung: true, passed: true, vx: 6, vy: 9, turn: 0 });
					game.extra += turbo ? 10 : 0;
					game.shake = 0.5;
					game.stop = calm ? 0 : 0.05;
					spray(thing.x, 0.5, 14, ['#FFC933', '#FFFFFF', '#E75B1D'], 5);
					SFX.smash();
					continue;
				}
				return finish(thing.name);
			}
			const near = Math.hypot(thing.x - mid[0], thing.y + 0.17 - mid[1]);
			if (thing.kind === 'coin' && (game.magnet > 0 || turbo) && near < 3.4) {
				thing.x += (mid[0] - thing.x) * Math.min(1, dt * 9);
				thing.y += (mid[1] - thing.y) * Math.min(1, dt * 9);
			}
			if (near > 0.62) continue;
			thing.gone = true;
			if (thing.kind === 'coin') {
				game.coins++;
				SFX.coin();
				spray(thing.x, thing.y + 0.2, 4, ['#FFC933', '#FFF0B5'], 2);
				count('coin');
			} else {
				if (thing.name === 'helm') game.helm = true;
				else game[thing.name === 'kopi' ? 'turbo' : 'magnet'] = POWERS[thing.name].time;
				if (thing.name === 'kopi') game.safe = Math.max(game.safe, POWERS.kopi.time + 0.8);
				say(POWERS[thing.name].name);
				SFX.power();
				spray(thing.x, thing.y + 0.3, 16, ['#49C0F8', '#FFFFFF', '#FFC933'], 4);
				count('power');
			}
		}
		game.things = game.things.filter((t) => !t.gone && t.x > -2 && t.y > -3);
		for (const bit of game.bits) {
			bit.x += (bit.vx - game.speed * 0.4) * dt;
			bit.y += bit.vy * dt;
			bit.vy -= 12 * dt;
			bit.life -= dt;
		}
		game.bits = game.bits.filter((b) => b.life > 0);

		if (game.dist > game.mile * 250) {
			say(`${game.mile * 250} meter! ${pick(CHEERS)}`);
			game.mile++;
			SFX.mile();
			spray(encoX() + 1, 1.6, 30, ['#FFC933', '#49C0F8', '#E75B1D', '#5BE38A', '#FFFFFF'], 5);
		}
		hudMeters.textContent = `${Math.floor(game.dist)} m`;
		hudCoins.textContent = String(game.coins);
		const left = game.turbo > 0 ? ['Ngebut', game.turbo / POWERS.kopi.time] : game.magnet > 0 ? ['Magnet', game.magnet / POWERS.magnet.time] : null;
		power.hidden = !left;
		if (left) {
			power.firstChild.textContent = left[0];
			powerBar.style.transform = `scaleX(${left[1]})`;
		}
	};

	/* ---------- Gambar tiap bingkai ---------- */
	const sprite = (name, x, y, size, { turn = 0, sx = 1, sy = 1, night = 0, alpha = 1, foot = false } = {}) => {
		const f = frameOf(name);
		if (!f) return;
		const k = foot ? px * U * size : (size * U) / f[2];
		g.save();
		g.translate(x * U, floor - y * U);
		if (turn) {
			g.translate(0, (-f[3] * k) / 2);
			g.rotate(turn);
			g.translate(0, (f[3] * k) / 2);
		}
		g.scale(k * sx, k * sy);
		g.globalAlpha = alpha;
		g.drawImage(pictures.atlas, f[0], f[1], f[2], f[3], -f[4], -f[5], f[2], f[3]);
		if (night > 0.02) {
			g.globalAlpha = alpha * night;
			g.drawImage(pictures.shade, f[0], f[1], f[2], f[3], -f[4], -f[5], f[2], f[3]);
		}
		g.restore();
	};
	/** Gambar latar yang berulang. ground: letak garis tanah di gambar, pecahan dari atas. */
	const strip = (name, tall, speed, ground, night) => {
		const day = pictures[`${name}Day`];
		if (!day) return;
		const h = tall * U;
		const w = (day.width * h) / day.height;
		const y = floor - h * ground;
		for (let x = -((((scroll + 2) * U * speed) % w) + w) % w; x < W; x += w) {
			g.drawImage(day, x, y, w + 1, h);
			if (night > 0.02 && pictures[`${name}Night`]) {
				g.globalAlpha = night;
				g.drawImage(pictures[`${name}Night`], x, y, w + 1, h);
				g.globalAlpha = 1;
			}
		}
	};
	const CLOUDS = [[0.08, 0.2, 1.1], [0.36, 0.1, 0.8], [0.62, 0.24, 1.3], [0.88, 0.13, 0.9]];
	const STARS = Array.from({ length: 46 }, (_, i) => [((i * 73) % 97) / 97, ((i * 41) % 59) / 59, 1 + (i % 3) * 0.5]);

	const draw = (dt) => {
		clock += dt;
		// Suasananya berganti tiap 300 meter, mulai dari jam sekarang
		const lap = state === 'idle' ? 0 : game.dist / 300;
		const from = PHASES[ORDER[(ORDER.indexOf(home) + Math.floor(lap)) % 4]];
		const to = PHASES[ORDER[(ORDER.indexOf(home) + Math.floor(lap) + 1) % 4]];
		const t = Math.max(0, ((lap % 1) - 0.82) / 0.18);
		const night = mix(from.night, to.night, t);
		root.dataset.ink = (t < 0.5 ? from : to).ink;

		g.setTransform(scale, 0, 0, scale, 0, 0);
		const sky = g.createLinearGradient(0, 0, 0, floor);
		sky.addColorStop(0, blend(from.sky[0], to.sky[0], t));
		sky.addColorStop(1, blend(from.sky[1], to.sky[1], t));
		g.fillStyle = sky;
		g.fillRect(0, 0, W, H);
		if (night > 0.3) {
			g.fillStyle = '#fff';
			for (const [x, y, s] of STARS) {
				g.globalAlpha = (night - 0.3) * (0.6 + 0.4 * Math.sin(clock * 1.6 + x * 40));
				g.fillRect(x * W, y * floor * 0.6, s, s);
			}
			g.globalAlpha = 1;
		}
		// Matahari dan bulan
		const orb = U * 0.62;
		g.fillStyle = night > 0.7 ? '#F3EFD6' : '#FFE9A8';
		g.beginPath();
		g.arc(W * 0.8, floor * (night > 0.35 && night < 0.7 ? 0.62 : 0.2), orb / 2, 0, 7);
		g.fill();
		g.fillStyle = `rgba(255,255,255,${mix(0.8, 0.12, Math.min(1, night * 2))})`;
		for (const [x, y, s] of CLOUDS) {
			const w = U * 1.5 * s;
			const at = (((x * (W + 300) - scroll * U * 0.03 - clock * 4) % (W + 300)) + W + 300) % (W + 300) - 150;
			g.fillRect(at, floor * y, w, U * 0.2 * s);
			g.fillRect(at + w * 0.2, floor * y - U * 0.17 * s, w * 0.55, U * 0.18 * s);
		}
		// Pegunungan di kejauhan
		const hills = (tall, speed, color) => {
			g.fillStyle = color;
			g.beginPath();
			g.moveTo(0, floor);
			for (let x = 0; x <= W + 12; x += 12) {
				const at = (x + scroll * U * speed) / U;
				g.lineTo(x, floor - U * tall * (0.62 + 0.24 * Math.sin(at * 0.55) + 0.14 * Math.sin(at * 1.27 + 1)));
			}
			g.lineTo(W + 12, floor);
			g.fill();
		};
		const far = blend(from.sky[1], to.sky[1], t).match(/\d+/g).map(Number);
		const tint = (k) => `rgb(${far.map((v, i) => Math.round(mix(v, [58, 96, 140][i], k * (1 - night * 0.45)))).join(',')})`;
		const lift = H > W ? 1.5 : 1;
		hills(3.6 * lift, 0.03, tint(0.3));
		hills(2.5 * lift, 0.07, tint(0.5));

		g.save();
		if (game.shake > 0 && !calm) g.translate(rand(-1, 1) * game.shake * 7, rand(-1, 1) * game.shake * 7);
		strip('campus', Math.max(3, Math.min(H > W ? 5.2 : 4.3, (floor / U) * 0.62)), 0.16, 0.955, night);
		// Kabut tipis: kampusnya mundur, Enco dan rintangannya menonjol
		g.fillStyle = `rgba(${far.join(',')},.34)`;
		g.fillRect(-10, 0, W + 20, floor);
		strip('park', 2.35, 0.5, 0.925, night);
		// Jalan
		const ground = blend(from.ground, to.ground, t);
		const edge = blend(from.edge, to.edge, t);
		g.fillStyle = ground;
		g.fillRect(-10, floor - 2, W + 20, H - floor + 12);
		g.fillStyle = edge;
		g.fillRect(-10, floor - 2, W + 20, Math.max(5, U * 0.09));
		g.strokeStyle = night > 0.6 ? 'rgba(10,16,50,.35)' : 'rgba(28,44,78,.16)';
		g.lineWidth = 2;
		g.beginPath();
		const tile = U * 1.3;
		for (let x = -((scroll * U) % tile); x < W + tile; x += tile) {
			g.moveTo(x, floor + U * 0.09);
			g.lineTo(x - U * 0.55, H + 6);
		}
		g.moveTo(0, floor + (H - floor) * 0.5);
		g.lineTo(W, floor + (H - floor) * 0.5);
		g.stroke();

		if (!loaded) return g.restore();
		// Bayangan, benda, lalu Enco
		const shadow = (x, w, y = 0) => {
			g.fillStyle = `rgba(10,18,48,${0.24 / (1 + y * 1.2)})`;
			g.beginPath();
			g.ellipse(x * U, floor + U * 0.035, (w * U) / 2 / (1 + y * 0.35), U * 0.06, 0, 0, 7);
			g.fill();
		};
		const playing = state !== 'idle';
		for (const thing of game.things) {
			const o = OBSTACLES[thing.name];
			if (o) {
				if (!thing.flung) shadow(thing.x, o.w * 0.95, thing.y);
				const name = o.frames ? o.frames[Math.floor(clock * (o.fly ? 18 : 9)) % 2] : thing.name;
				sprite(name, thing.x, thing.y + (o.fly && !thing.flung ? Math.sin(clock * 5 + thing.x) * 0.03 : 0), o.w, { night: night * 0.8, turn: thing.turn || 0 });
			} else if (thing.kind === 'coin') sprite(`koin${Math.floor(clock * 11 + thing.x) % 6}`, thing.x, thing.y, 0.36, { night: night * 0.25 });
			else {
				const y = thing.y + Math.sin(clock * 4) * 0.06;
				g.fillStyle = 'rgba(255,255,255,.55)';
				g.beginPath();
				g.arc(thing.x * U, floor - (y + 0.25) * U, U * (0.4 + Math.sin(clock * 6) * 0.03), 0, 7);
				g.fill();
				sprite(thing.name, thing.x, y, thing.name === 'helm' ? 0.52 : 0.4, {});
			}
		}
		const x = encoX();
		const hat = game.helm ? 'helm-' : '';
		const look = { foot: true, night: night * 0.45, sx: 1 + game.squash * 0.12, sy: 1 - game.squash * 0.14 };
		let name = `${hat}run${Math.floor(game.stride / 0.2) % 8}`;
		if (!playing) name = calm ? 'wave0' : `wave${Math.floor(clock * 10) % 6}`;
		else if (state === 'over') name = game.t < 0.5 ? 'hit' : game.record ? `cheer${Math.floor(clock * 10) % 6}` : `dizzy${Math.floor(clock * 2.5) % 2}`;
		else if (game.y > 0.02) name = `${hat}${game.vy > -2 ? 'jump' : 'fall'}`;
		else if (game.slide) name = `${hat}slide${Math.floor(clock * 8) % 2}`;
		const lowered = name.includes('slide') ? -0.2 : 0;
		shadow(playing ? x : W / U / 2, 0.75, game.y);
		if (game.turbo > 0 && !calm) for (let i = 3; i > 0; i--) sprite(name, x - i * 0.24, game.y + lowered, 1, { ...look, alpha: 0.32 - i * 0.08 });
		const blink = game.safe > 0 && game.turbo <= 0 && Math.floor(clock * 14) % 2;
		sprite(name, playing ? x : W / U / 2, game.y + lowered, playing ? 1 : 1.25, { ...look, alpha: blink ? 0.45 : 1 });
		if (game.magnet > 0) sprite('magnet', x + 0.42, game.y + 0.95, 0.26, {});
		for (const bit of game.bits) {
			g.globalAlpha = Math.min(1, bit.life * 2.5);
			g.fillStyle = bit.color;
			g.fillRect(bit.x * U, floor - bit.y * U, bit.size * U, bit.size * U);
		}
		g.globalAlpha = 1;
		if (game.turbo > 0 && !calm) {
			g.fillStyle = 'rgba(255,255,255,.5)';
			for (let i = 0; i < 9; i++) g.fillRect(W - ((clock * 1900 + i * 310) % (W + 400)), floor * (0.3 + i * 0.075), U * rand(0.6, 1.4), 2);
		}
		g.restore();
	};

	/* ---------- Alur ---------- */
	const setState = (next) => {
		state = next;
		root.dataset.state = next;
		intro.hidden = next !== 'idle';
		hud.hidden = next !== 'play' && next !== 'pause';
		over.hidden = next !== 'over';
		pauseCard.hidden = next !== 'pause';
		if (pauseButton) pauseButton.hidden = next !== 'play';
		if (soundButton) soundButton.hidden = next === 'idle';
		if (next !== 'play') power.hidden = true;
	};
	const play = async () => {
		if (!loaded) {
			// Jaringan lambat: tunggu gambarnya; bila gagal, halamannya tetap berguna tanpa game
			start.disabled = true;
			start.textContent = 'Menyiapkan…';
			await loading;
			start.disabled = false;
			start.textContent = 'Main bareng Enco';
			if (!loaded) return void (start.hidden = true);
		}
		reset();
		setState('play');
		showMission();
		help.textContent = matchMedia('(pointer: coarse)').matches ? 'Ketuk untuk lompat, ketuk lagi di udara untuk lompat ganda, usap ke bawah untuk meluncur.' : 'Spasi atau panah atas untuk lompat (dua kali = lompat ganda), panah bawah untuk meluncur.';
		if (!siteReady) help.classList.add('is-on');
		setTimeout(() => help.classList.remove('is-on'), 5200);
		root.focus({ preventScroll: true });
	};
	const finish = (by) => {
		const score = total();
		SFX.hit();
		Object.assign(game, { by, record: score > best && score > 0, t: 0, shake: calm ? 0 : 1, y: 0, turbo: 0, magnet: 0, safe: 0 });
		if (game.record) store.set(BEST_KEY, String((best = score)));
		setState('over');
		const again = make('button', 'er-main', 'Lari lagi');
		again.type = 'button';
		again.addEventListener('click', play);
		const list = make('dl');
		for (const [k, v] of [['Jarak', `${Math.floor(game.dist)} m`], ['Koin', game.coins], ['Rekor', best]]) {
			const row = make('div');
			row.append(make('dt', '', k), make('dd', '', String(v)));
			list.append(row);
		}
		over.replaceChildren(make('p', 'er-score', String(score)), make('h2', '', game.record ? 'Rekor baru!' : OVERS[by]), list, again);
		if (game.record) spray(encoX(), 1, 40, ['#FFC933', '#49C0F8', '#E75B1D', '#5BE38A'], 5);
		// Jeda sebentar supaya ketukan terakhir tidak langsung menekan tombolnya
		again.disabled = true;
		setTimeout(() => {
			again.disabled = false;
			if (state === 'over') again.focus({ preventScroll: true });
		}, 450);
	};
	const pause = () => {
		if (state !== 'play') return;
		setState('pause');
		resume.focus({ preventScroll: true });
	};
	let pauseButton;
	let soundButton;
	if (withGame) {
		soundButton = toolButton(sound ? 'sound' : 'mute', sound ? 'Matikan suara' : 'Nyalakan suara', () => {
			sound = !sound;
			store.set(SOUND_KEY, sound ? '1' : '0');
			soundButton.innerHTML = icon(sound ? 'sound' : 'mute');
			soundButton.setAttribute('aria-label', sound ? 'Matikan suara' : 'Nyalakan suara');
			SFX.coin();
			root.focus({ preventScroll: true });
		});
		pauseButton = toolButton('pause', 'Jeda', pause);
	}
	start.addEventListener('click', play);
	resume.addEventListener('click', () => {
		setState('play');
		game.safe = Math.max(game.safe, 0.6);
		root.focus({ preventScroll: true });
	});

	const onButton = (e) => e.target instanceof Element && e.target.closest('button, a');
	if (withGame) {
		root.tabIndex = -1;
		on(window, 'keydown', (e) => {
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			const up = e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW';
			const down = e.code === 'ArrowDown' || e.code === 'KeyS';
			if (state === 'play') {
				if (up || down) e.preventDefault();
				if (up && !e.repeat) press();
				if (down && !e.repeat) duck(true);
				if (e.code === 'KeyP' || e.code === 'Escape') pause();
			} else if (e.code === 'Space' && !onButton(e) && state === 'idle') {
				e.preventDefault();
				play();
			}
		});
		on(window, 'keyup', (e) => {
			if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') release();
			if (e.code === 'ArrowDown' || e.code === 'KeyS') duck(false);
		});
		let touchY = null;
		on(root, 'pointerdown', (e) => {
			if (onButton(e) || state !== 'play') return;
			e.preventDefault();
			// Separuh bawah di sisi kiri juga bisa dipakai meluncur dengan ibu jari
			touchY = e.clientY;
			press();
		});
		on(root, 'pointermove', (e) => {
			if (touchY === null || state !== 'play' || e.clientY - touchY < 26) return;
			touchY = null;
			duck(true);
			setTimeout(() => duck(false), 620);
		});
		for (const name of ['pointerup', 'pointercancel'])
			on(window, name, () => {
				touchY = null;
				release();
			});
		on(document, 'visibilitychange', () => document.hidden && pause());
		on(window, 'blur', pause);
	}

	/* ---------- Kapan situsnya siap ---------- */
	const goReady = () => (options.onReady ? options.onReady() : location.reload());
	open.addEventListener('click', goReady);
	let poll = 0;
	const check = async () => {
		if (siteReady || !options.check) return;
		if (!(await options.check().catch(() => false))) return;
		siteReady = true;
		clearInterval(poll);
		status.textContent = 'Sudah siap, membuka halaman…';
		// Yang sedang bermain tidak diputus di tengah jalan
		if (state === 'idle') goReady();
		else {
			ready.hidden = false;
			help.classList.remove('is-on');
		}
	};
	if (options.check) poll = setInterval(check, options.every || 10_000);

	/* ---------- Jalan ---------- */
	const loop = (now) => {
		frame = requestAnimationFrame(loop);
		const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
		last = now;
		if (state === 'play') {
			// Langkah kecil: benda cepat tidak menembus Enco di layar yang lambat
			const n = Math.max(1, Math.ceil(dt / 0.017));
			for (let i = 0; i < n && state === 'play'; i++) step(dt / n);
		} else if (state === 'over') {
			game.t += dt;
			game.shake = Math.max(0, game.shake - dt * 3);
			for (const bit of game.bits) Object.assign(bit, { x: bit.x + bit.vx * dt, y: bit.y + bit.vy * dt, vy: bit.vy - 12 * dt, life: bit.life - dt });
			game.bits = game.bits.filter((b) => b.life > 0);
		}
		if (state !== 'pause') draw(dt);
	};
	setState('idle');
	resize();
	sizes.observe(root);
	loading.then(() => draw(0));
	frame = requestAnimationFrame(loop);

	return () => {
		cancelAnimationFrame(frame);
		clearInterval(poll);
		clearTimeout(shoutTimer);
		off.forEach((fn) => fn());
		audio?.close?.();
		root.replaceChildren();
		root.classList.remove('er');
	};
}

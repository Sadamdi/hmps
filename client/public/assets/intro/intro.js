/*
 * Pembuka situs: kampus muncul dengan langit sesuai jam, Enco berjalan lalu menyapa, nama himpunan terurai dari 0 dan 1,
 * lalu seluruh pemandangan menguncup ke lambang di header.
 *
 * Isi berkas ini disisipkan server langsung ke HTML (server/services/site-intro.ts) supaya tampil sebelum aplikasi
 * selesai diunduh, dan dimuat dashboard untuk pratinjau. JavaScript biasa, tanpa impor.
 * - datang dari luar: utuh, sekitar 3 detik, Enco berjalan masuk lalu melambai
 * - muat ulang atau kembali dalam 30 menit: singkat, sekitar 1 detik, Enco berlari melintas
 * - tidak tampil saat berpindah di dalam situs, menuju tautan #bagian, gerak dikurangi, dan untuk mesin pencari
 * - menekan, menggulir, atau mengetik apa saja langsung melewatinya
 */
(function (w, d) {
	var OUT = 'cubic-bezier(.23,1,.32,1)', IO = 'cubic-bezier(.77,0,.175,1)', VISIT = 'hmps-visit';
	var TIMES = ['morning', 'day', 'evening', 'night'];

	function timeOf(sky) {
		if (sky.mode === 'theme') { var t; try { t = localStorage.getItem('hmps-theme'); } catch (e) {} return t === 'light' ? 'day' : 'night'; }
		if (sky.mode !== 'clock') return sky.mode;
		var n = new Date(), m = n.getHours() * 60 + n.getMinutes(), found = 'night';
		TIMES.forEach(function (k) { var p = sky.starts[k].split(':'); if (m >= +p[0] * 60 + +p[1]) found = k; });
		return found;
	}
	function el(tag, cls, parent) { var x = d.createElement(tag); if (cls) x.className = cls; if (parent) parent.appendChild(x); return x; }
	function img(src, cls, parent) { var x = el('img', cls, parent); x.alt = ''; x.decoding = 'async'; x.draggable = false; x.src = src; return x; }
	function loaded(list) { return Promise.all(list.map(function (i) { return i.complete ? 0 : new Promise(function (r) { i.onload = i.onerror = r; }); })); }
	function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

	/** opts: host (elemen pratinjau), short, ready() → aplikasi sudah siap, target() → lambang di header, done() */
	function play(c, opts) {
		var time = timeOf(c.sky), night = time === 'night', o = el('div', 'hi is-' + time + (opts.short ? ' is-short' : '') + (opts.host ? ' is-hosted' : ''));
		o.setAttribute('aria-hidden', 'true');
		if (night) el('i', 'hi-stars', o);
		el('i', 'hi-orb', o);
		var mid = el('div', 'hi-mid', o), logo = c.logo ? img(c.logo, 'hi-logo', mid) : null, name = el('p', 'hi-name', mid), letters = [];
		c.name.split(' ').forEach(function (word, i) {
			if (i) name.appendChild(d.createTextNode(' '));
			var box = el('span', 'hi-word', name);
			Array.from(word).forEach(function (ch) { var s = el('span', '', box); s.textContent = ch; letters.push(s); });
		});
		if (c.line) el('p', 'hi-line', mid).textContent = c.line;
		(opts.host || d.body).appendChild(o);

		var box = o.getBoundingClientRect(), tile = Math.max(box.height * 0.36, box.width * 0.17) * 1.2;
		var count = Math.min(c.places.length, 2 * Math.ceil((box.width / tile - 1) / 2) + 1), from = (c.places.length - count) >> 1;
		var strip = el('div', 'hi-strip', o), tiles = [], pieces = c.places.slice(from, from + count).map(function (p, i) {
			var piece = el('span', '', strip);
			tiles.push(img(p[night ? 1 : 0], '', piece));
			if (c.deco) img(c.deco[i % 2][night ? 1 : 0], '', piece);
			return piece;
		});
		el('div', 'hi-ground', o);
		var shown = c.enco !== 'off' && (c.enco === 'always' || !opts.short), enco = shown ? el('div', 'hi-enco', o) : null;
		var walk = shown ? c.walk.map(function (s) { return img(s, 'is-walk', enco); }) : [], hello = shown && !opts.short ? img(c.hello, '', enco) : null, wave = hello ? img(c.wave, '', enco) : null;
		if (shown && c.scale) { walk.forEach(function (x) { x.style.scale = c.scale[0]; }); if (hello) hello.style.scale = wave.style.scale = c.scale[1]; }

		var over = false, ended = false, timers = [], t0 = performance.now(), full = !opts.short;
		function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
		/** Satu langkah menempuh 0,16 kali tinggi Enco, jadi kakinya tidak tergelincir. `until` mengembalikan benar saat harus berhenti. */
		function stride(speed, until) {
			var begun = performance.now(), gap = Math.max(45, Math.min(110, enco.offsetHeight * 160 / speed)), at = -1;
			(function next() {
				if (at >= 0) walk[at].className = 'is-walk';
				if (ended || until()) return;
				at = Math.floor((performance.now() - begun) / gap) % walk.length;
				walk[at].className = 'is-walk is-on';
				setTimeout(next, 30);
			})();
		}

		// Nama: tiap huruf berupa 0 atau 1 dulu, lalu menetap dari kiri ke kanan
		var settle = letters.map(function (_, i) { return (full ? 380 : 90) + i * (full ? 62 : 26); }), last = settle[settle.length - 1] || 0;
		// Huruf sempit (i, t, f) selalu 1 supaya angkanya tidak bertumpuk
		var narrow = letters.map(function (s) { return s.offsetWidth < parseFloat(getComputedStyle(s).fontSize) * 0.45; });
		function bit(s, i) { s.setAttribute('data-bit', narrow[i] || Math.random() < 0.5 ? '1' : '0'); }
		letters.forEach(function (s, i) { bit(s, i); s.className = 'is-bit'; });
		(function decode() {
			var t = performance.now() - t0, open = false;
			letters.forEach(function (s, i) {
				if (s.className !== 'is-bit') return;
				if (t >= settle[i]) s.className = 'is-set';
				else { open = true; if (Math.random() < 0.6) bit(s, i); }
			});
			if (open && !over) later(decode, 55);
		})();

		var arrived = full
			? Promise.race([loaded(tiles.concat(walk[0] || [])), wait(900)]).then(function () {
				if (over) return;
				pieces.forEach(function (t, i) {
					t.animate([{ transform: 'translateY(108%)' }, { transform: 'none' }], { duration: 680, delay: Math.abs(i - (count - 1) / 2) * 90, easing: OUT, fill: 'both' });
				});
				o.classList.add('is-up');
				if (!enco) return wait(1150);
				return Promise.race([loaded(walk.concat(hello)), wait(700)]).then(function () {
					if (over) return;
					var far = box.width / 2 + enco.offsetWidth, D = 1150, start = performance.now();
					enco.animate([{ transform: 'translateX(' + -far + 'px)' }, { transform: 'none' }], { duration: D, easing: 'cubic-bezier(.3,.3,.4,1)', fill: 'both' });
					enco.style.opacity = 1;
					return new Promise(function (done) {
						stride(far / D * 1000, function () {
							if (performance.now() - start < D - 60) return false;
							hello.className = 'is-on';
							enco.animate([{ translate: '0 0' }, { translate: '0 -9%', easing: 'cubic-bezier(.5,0,.75,0)' }, { translate: '0 0' }], { duration: 340, easing: OUT });
							// Melambai begitu gambarnya siap; kalau belum, ia tetap berdiri
							wave.decode().then(function () { wave.className = 'is-on'; hello.className = ''; }, function () {});
							done();
							return true;
						});
					}).then(function () { return wait(900); });
				});
			})
			: (o.classList.add('is-up'), run(), wait(last + 380));

		/** Versi singkat: Enco berlari melintas dari kiri, sampai pembukanya tertutup. */
		function run() {
			if (!enco) return;
			loaded(walk).then(function () {
				if (over || performance.now() - t0 > 350) return;
				var h = enco.offsetHeight, speed = h * 2.1;
				enco.animate([{ transform: 'translateX(' + -1.25 * h + 'px)' }, { transform: 'translateX(' + (speed * 3.6 - 1.25 * h) + 'px)' }], { duration: 3600, fill: 'both' });
				enco.style.opacity = 1;
				stride(speed, function () { return false; });
			});
		}

		function leave(quick) {
			if (over) return;
			over = true;
			timers.forEach(clearTimeout);
			letters.forEach(function (s) { s.className = 'is-set'; });
			var a = o.getBoundingClientRect(), at = (logo || mid).getBoundingClientRect(), goal = opts.target && opts.target(), D = quick ? 420 : full ? 760 : 560;
			var x = at.left + at.width / 2 - a.left, y = at.top + at.height / 2 - a.top, gx = x, gy = y, gr = 0;
			if (goal) { gx = goal.left + goal.width / 2 - a.left; gy = goal.top + goal.height / 2 - a.top; gr = goal.width / 2; }
			var r = Math.hypot(Math.max(x, a.width - x), Math.max(y, a.height - y));
			o.classList.add('is-out');
			var close = o.animate([{ clipPath: 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)' }, { clipPath: 'circle(' + gr + 'px at ' + gx + 'px ' + gy + 'px)' }], { duration: D, easing: IO, fill: 'both' });
			if (goal && logo) logo.animate([{ transform: 'none' }, { transform: 'translate(' + (gx - x) + 'px,' + (gy - y) + 'px) scale(' + goal.width / at.width + ')' }], { duration: D, easing: IO, fill: 'both' });
			close.onfinish = end;
			setTimeout(end, D + 200);
		}
		function end() { if (ended) return; ended = true; over = true; timers.forEach(clearTimeout); o.remove(); if (opts.done) opts.done(); }

		// Selesai bermain lalu menunggu aplikasi, tetapi tidak pernah lebih lama dari batasnya
		var limit = full ? 5200 : 2600;
		arrived.then(function check() {
			if (over) return;
			if (!opts.ready || opts.ready() || performance.now() - t0 > limit) return leave();
			later(check, 60);
		});
		setTimeout(function () { leave(true); }, limit + 600);
		return { skip: function () { leave(true); }, stop: end };
	}

	/** Dipanggil dari HTML situs utama. */
	function start(c) {
		var last = 0, now = Date.now(), kind = 'navigate', own = false;
		try { last = +localStorage.getItem(VISIT) || 0; localStorage.setItem(VISIT, now); } catch (e) {}
		try {
			var nav = performance.getEntriesByType('navigation')[0];
			kind = nav ? nav.type : kind;
			own = !!d.referrer && new URL(d.referrer).host === location.host;
		} catch (e) {}
		if (kind === 'back_forward' || (own && kind !== 'reload') || location.hash.length > 1 || !Element.prototype.animate) return;
		if (navigator.webdriver || /bot|crawl|spider|slurp|lighthouse|headless|preview/i.test(navigator.userAgent) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		var again = kind === 'reload' || now - last < 18e5;
		if (again && c.reload === 'off') return;
		// Layar pembuka lama tidak ikut tampil sesudahnya
		try { sessionStorage.setItem('app-loaded', 'true'); } catch (e) {}
		var run = function () {
			var logo = function () { var i = d.querySelector('.site-header img'); return i && i.complete ? i.getBoundingClientRect() : null; };
			var p = play(c, {
				short: again && c.reload !== 'full',
				ready: function () { return !!d.querySelector('.site-header img') && !d.querySelector('[data-route-loading]'); },
				target: function () { var r = logo(); return r && r.width && r.top >= 0 && r.top < innerHeight ? r : null; },
				done: function () { KEYS.forEach(function (k) { removeEventListener(k, skip); }); },
			}), KEYS = ['pointerdown', 'keydown', 'wheel', 'touchmove'], skip = function () { p.skip(); };
			KEYS.forEach(function (k) { addEventListener(k, skip, { passive: true }); });
		};
		if (!d.hidden) return run();
		d.addEventListener('visibilitychange', function seen() { if (d.hidden) return; d.removeEventListener('visibilitychange', seen); run(); });
	}
	w.HimatifIntro = { play: play, start: start };
})(window, document);

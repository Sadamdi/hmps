// Lambang 3D dari bentuk vektor aslinya. Diseret untuk memutar; bagian yang ditekan dikirim ke onPick. Tipe: emblem-3d.d.ts
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { EMBLEM_PARTS } from './emblem-data';

// [jarak dari tengah, tebal, lengkung tepi, urutan saat diurai]
const LAYERS = {
	crossUnder: [0, 7, 0.5, 1],
	disc: [0, 4.4, 0.3, 0],
	ring: [0, 8, 0.7, 1],
	arcs: [0, 3.2, 0.35, 0],
	cross: [0, 9, 0.5, 2],
	letters: [8, 1.5, 0.08, 2],
	ti: [4.4, 4.2, 0.35, 3],
	tiLine: [4.4, 4.9, 0, 3],
	graph: [9.6, 1.1, 0, 4],
	eye: [11, 2, 0.12, 5],
};
/** Bagian yang menembus kedua sisi; sisanya dibuat dua kali, depan dan belakang */
const THROUGH = new Set(['disc', 'arcs']);

function buildParts(body) {
	const parts = {};
	const loader = new SVGLoader();
	const flipY = new THREE.Matrix4().makeScale(1, -1, 1).multiply(new THREE.Matrix4().makeTranslation(-113.39, -113.39, 0));
	for (const [name, part] of Object.entries(EMBLEM_PARTS)) {
		const [z, depth, bevel, order] = LAYERS[name];
		const through = THROUGH.has(name);
		const material = new THREE.MeshPhysicalMaterial({ color: part.color, roughness: name === 'disc' ? 0.55 : 0.36, clearcoat: 0.5, clearcoatRoughness: 0.3, transparent: true, side: THREE.DoubleSide });
		const geometries = [];
		for (const d of part.paths) {
			for (const path of loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="${d}"/></svg>`).paths) {
				for (const shape of SVGLoader.createShapes(path)) {
					const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel * 0.6, bevelOffset: -bevel * 0.6, bevelThickness: bevel, bevelSegments: 2, curveSegments: name === 'letters' ? 6 : 36 });
					g.applyMatrix4(flipY);
					// Pencerminan membalik arah muka: tukar titik pertama dan ketiga tiap segitiga
					const count = g.attributes.position.count;
					for (let i = 0; i < count; i += 3) {
						for (const a of Object.values(g.attributes)) {
							for (let k = 0; k < a.itemSize; k++) {
								const p = i * a.itemSize + k;
								const q = (i + 2) * a.itemSize + k;
								const t = a.array[p];
								a.array[p] = a.array[q];
								a.array[q] = t;
							}
						}
					}
					g.computeVertexNormals();
					if (through) g.translate(0, 0, -depth / 2);
					geometries.push(g);
				}
			}
		}
		const layers = [];
		for (const side of through ? [0] : [0, 1]) {
			const outer = new THREE.Group();
			const inner = new THREE.Group();
			outer.rotation.y = side * Math.PI;
			for (const g of geometries) {
				const mesh = new THREE.Mesh(g, material);
				mesh.userData.part = name;
				mesh.position.z = z;
				inner.add(mesh);
			}
			outer.add(inner);
			body.add(outer);
			layers.push(inner);
		}
		parts[name] = { material, layers, through, order, lift: 0, liftTo: 0, opacity: 1, opacityTo: 1, geometries };
	}
	return parts;
}

function buildCoin(body, url) {
	const edge = new THREE.MeshPhysicalMaterial({ color: '#81bfe8', roughness: 0.35, clearcoat: 0.5 });
	const face = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.5, clearcoat: 0.4 });
	const texture = new THREE.TextureLoader().load(url);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 8;
	const print = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.5 });
	const rim = new THREE.CylinderGeometry(84, 84, 10, 96);
	const disc = new THREE.CylinderGeometry(77, 77, 12, 96);
	const plane = new THREE.PlaneGeometry(112, 112);
	for (const [g, m] of [[rim, edge], [disc, face]]) {
		const mesh = new THREE.Mesh(g, m);
		mesh.rotation.x = Math.PI / 2;
		body.add(mesh);
	}
	for (const side of [0, 1]) {
		const mesh = new THREE.Mesh(plane, print);
		mesh.rotation.y = side * Math.PI;
		mesh.position.z = side ? -6.2 : 6.2;
		body.add(mesh);
	}
	return () => {
		for (const x of [rim, disc, plane, edge, face, print, texture]) x.dispose();
	};
}

export function createEmblem(box, onPick, { sway = true, coin = '' } = {}) {
	const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
	renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
	renderer.toneMapping = THREE.NoToneMapping;
	const canvas = renderer.domElement;
	box.append(canvas);
	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(26, 1, 50, 2000);
	camera.position.z = 440;
	const pmrem = new THREE.PMREMGenerator(renderer);
	scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
	scene.environmentIntensity = 0.42;
	const key = new THREE.DirectionalLight(0xffffff, 1.9);
	key.position.set(-120, 200, 260);
	const fill = new THREE.DirectionalLight(0x9fd0ff, 0.8);
	fill.position.set(200, -60, 120);
	scene.add(key, fill, new THREE.AmbientLight(0xffffff, 0.55));
	const body = new THREE.Group();
	scene.add(body);
	const disposeCoin = coin ? buildCoin(body, coin) : null;
	const parts = coin ? {} : buildParts(body);

	let [ry, rx, vy, vx] = [-0.75, 0.18, 0, 0];
	let drag = null;
	let idle = 0;
	let focused = false;
	let [apart, apartTo] = [0, 0];
	let last = performance.now();
	let frame = 0;
	const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	const resize = () => {
		const { clientWidth: w, clientHeight: h } = box;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.updateProjectionMatrix();
	};
	const sizes = new ResizeObserver(resize);
	sizes.observe(box);
	resize();

	canvas.addEventListener('pointerdown', (e) => {
		drag = { x: e.clientX, y: e.clientY, moved: 0 };
		vy = vx = 0;
		canvas.setPointerCapture(e.pointerId);
	});
	canvas.addEventListener('pointermove', (e) => {
		if (!drag) return;
		const dx = e.clientX - drag.x;
		const dy = e.clientY - drag.y;
		drag.moved += Math.abs(dx) + Math.abs(dy);
		ry += dx * 0.0095;
		rx = Math.max(-1.1, Math.min(1.1, rx + dy * 0.007));
		vy = dx * 0.55;
		vx = dy * 0.3;
		drag.x = e.clientX;
		drag.y = e.clientY;
	});
	const ray = new THREE.Raycaster();
	canvas.addEventListener('pointerup', (e) => {
		const d = drag;
		drag = null;
		idle = 0;
		if (!d || d.moved > 8 || coin) return;
		const r = canvas.getBoundingClientRect();
		ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
		onPick(ray.intersectObject(body, true)[0]?.object.userData.part ?? null);
	});
	canvas.addEventListener('pointercancel', () => {
		drag = null;
	});

	const tick = (now) => {
		frame = requestAnimationFrame(tick);
		const dt = Math.min(0.05, (now - last) / 1000);
		last = now;
		if (!drag) {
			idle += dt;
			ry += vy * dt;
			rx += vx * dt;
			vy *= Math.exp(-2.2 * dt);
			vx *= Math.exp(-3 * dt);
			if (idle > 2.2 || focused) {
				// Kembali menghadap depan, lalu berayun pelan
				const swing = calm || !sway ? 0 : Math.sin(now / 2100) * (focused ? 0.22 : 0.5);
				const front = Math.round(ry / (2 * Math.PI)) * 2 * Math.PI;
				const k = 1 - Math.exp(-1.8 * dt);
				ry += (front + swing - (apartTo ? 0.75 : 0) - ry) * k;
				rx += ((apartTo ? 0.28 : 0.1) - rx) * k;
			}
		}
		apart += (apartTo - apart) * (1 - Math.exp(-5 * dt));
		body.rotation.set(rx, ry, 0);
		body.scale.setScalar(1 - apart * 0.16);
		const k = 1 - Math.exp(-9 * dt);
		for (const p of Object.values(parts)) {
			p.lift += (p.liftTo - p.lift) * k;
			p.opacity += (p.opacityTo - p.opacity) * k;
			p.material.opacity = p.opacity;
			p.material.depthWrite = p.opacity > 0.5;
			p.layers.forEach((layer, i) => {
				layer.position.z = (p.through ? 0 : p.lift) + apart * p.order * 12;
				// Sisi belakang disembunyikan saat diurai supaya lapisannya terbaca
				if (i) layer.parent.visible = apart < 0.05;
			});
		}
		renderer.render(scene, camera);
	};
	// Hanya menggambar saat terlihat
	const seen = new IntersectionObserver(([entry]) => {
		cancelAnimationFrame(frame);
		if (!entry.isIntersecting) return;
		last = performance.now();
		frame = requestAnimationFrame(tick);
	});
	seen.observe(box);

	return {
		focus(names) {
			focused = !!names;
			for (const [name, p] of Object.entries(parts)) {
				const on = !!names && names.includes(name);
				p.liftTo = on ? 7 : 0;
				p.opacityTo = !names || on ? 1 : name === 'disc' ? 0.85 : 0.16;
			}
		},
		explode(on) {
			apartTo = on ? 1 : 0;
			idle = 9;
		},
		setSway(on) {
			sway = on;
		},
		dispose() {
			cancelAnimationFrame(frame);
			seen.disconnect();
			sizes.disconnect();
			for (const p of Object.values(parts)) {
				p.material.dispose();
				for (const g of p.geometries) g.dispose();
			}
			disposeCoin?.();
			scene.environment?.dispose();
			pmrem.dispose();
			renderer.dispose();
			// Browser membatasi jumlah konteks WebGL; Enco juga memakai satu
			renderer.forceContextLoss();
			canvas.remove();
		},
	};
}

// Pembongkar meshopt yang bekerja di worker. Bentuknya mengikuti yang diharapkan GLTFLoader (decodeGltfBufferAsync).
// Memakai versi JavaScript karena aturan keamanan situs (CSP) tidak mengizinkan WebAssembly.
export function createDecoder() {
	let worker;
	let id = 0;
	const waiting = new Map();
	const local = async (count, size, source, mode, filter) => {
		const { MeshoptDecoder } = await import('./meshopt-decoder.js');
		const target = new Uint8Array(count * size);
		MeshoptDecoder.decodeGltfBuffer(target, count, size, source, mode, filter);
		return target;
	};
	const failAll = () => {
		worker = null;
		waiting.forEach(({ args, resolve, reject }) => local(...args).then(resolve, reject));
		waiting.clear();
	};
	try {
		worker = new Worker(new URL('./decoder.worker.js', import.meta.url), { type: 'module' });
		worker.onerror = failAll;
		worker.onmessage = ({ data }) => {
			const job = waiting.get(data.id);
			waiting.delete(data.id);
			if (data.error) job?.reject(new Error(data.error));
			else job?.resolve(data.target);
		};
	} catch {
		worker = null;
	}
	return {
		supported: true,
		ready: Promise.resolve(),
		decodeGltfBufferAsync(count, size, source, mode, filter) {
			if (!worker) return local(count, size, source, mode, filter);
			return new Promise((resolve, reject) => {
				waiting.set(++id, { args: [count, size, source, mode, filter], resolve, reject });
				// Hanya potongannya yang dikirim: `source` menunjuk ke seluruh berkas model, dan tanpa slice semuanya ikut tersalin
				const part = source.slice();
				worker.postMessage({ id, count, size, source: part, mode, filter }, [part.buffer]);
			});
		},
		dispose: () => worker?.terminate(),
	};
}

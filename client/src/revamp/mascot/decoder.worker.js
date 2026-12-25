// Membongkar model Enco di luar jalur utama agar halaman tetap menanggapi sentuhan.
import { MeshoptDecoder } from './meshopt-decoder.js';

self.onmessage = ({ data: { id, count, size, source, mode, filter } }) => {
	try {
		const target = new Uint8Array(count * size);
		MeshoptDecoder.decodeGltfBuffer(target, count, size, source, mode, filter);
		self.postMessage({ id, target }, [target.buffer]);
	} catch (e) {
		self.postMessage({ id, error: String(e?.message || e) });
	}
};

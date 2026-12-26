import backPrint from './back-print.webp?url';
import { OtakEnco } from './brain';
import model from './enco.glb?url';
import props from './props.glb?url';
import './mascot.css';
import shoulderLogo from './shoulder-logo.webp?url';

/** Berkas ini satu-satunya pintu ke three.js dan model 3D, jadi keduanya hanya diunduh saat Enco benar-benar dipakai. */
export async function createBrain(height: number): Promise<OtakEnco> {
	const enco = await OtakEnco.buat({ alamat: { model, logo: shoulderLogo, punggung: backPrint, benda: props }, tinggi: height, kata: {} });
	enco.atas = 64;
	return enco;
}

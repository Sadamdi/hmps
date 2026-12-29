/**
 * Kejadian di jendela obrolan yang ditanggapi Enco. Hanya berpindah di dalam halaman ini; tidak ada yang dikirim ke mana pun.
 * `where`: chat Enco, chat penjual (pembeli), kotak masuk toko (admin), atau form komentar. Tiga yang terakhir adalah
 * percakapan antarorang, jadi isinya tidak pernah ikut dikirim: `text` dikosongkan.
 */
export type ChatPlace = 'ai' | 'store' | 'inbox' | 'comment';
type What =
	| { type: 'open'; el?: HTMLElement | null }
	| { type: 'close' | 'error' | 'attach' | 'new' | 'history' | 'delete' | 'sent' | 'news' }
	| { type: 'type' | 'send'; text: string }
	| { type: 'step'; label: string }
	| { type: 'reply'; text: string; hasLink: boolean };
export type ChatEvent = What & { where?: ChatPlace };

const NAME = 'hmps:chat-life';
export const tellChat = (event: ChatEvent) => window.dispatchEvent(new CustomEvent<ChatEvent>(NAME, { detail: event }));
export function onChat(listen: (event: ChatEvent) => void): () => void {
	const run = (e: Event) => listen((e as CustomEvent<ChatEvent>).detail);
	window.addEventListener(NAME, run);
	return () => window.removeEventListener(NAME, run);
}

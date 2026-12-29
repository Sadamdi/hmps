/** Kejadian di jendela chat yang ditanggapi Enco. Hanya berpindah di dalam halaman ini; tidak ada yang dikirim ke mana pun. */
export type ChatEvent =
	| { type: 'open' | 'close' | 'error' | 'attach' | 'new' | 'history' | 'delete' }
	| { type: 'type' | 'send'; text: string }
	| { type: 'step'; label: string }
	| { type: 'reply'; text: string; hasLink: boolean };

const NAME = 'hmps:chat-life';
export const tellChat = (event: ChatEvent) => window.dispatchEvent(new CustomEvent<ChatEvent>(NAME, { detail: event }));
export function onChat(listen: (event: ChatEvent) => void): () => void {
	const run = (e: Event) => listen((e as CustomEvent<ChatEvent>).detail);
	window.addEventListener(NAME, run);
	return () => window.removeEventListener(NAME, run);
}

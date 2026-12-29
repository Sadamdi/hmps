/** Yang dilakukan Enco saat ditekan, dan kelompok mainnya yang bisa dimatikan pengurus. */
export const TAP_ACTIONS = ['play', 'chat'] as const;
export type TapAction = (typeof TAP_ACTIONS)[number];

export const PLAY_KINDS = ['talk', 'riddle', 'game', 'order', 'story'] as const;
export type PlayKind = (typeof PLAY_KINDS)[number];
export const PLAY_KIND_LABEL: Record<PlayKind, [label: string, hint: string]> = {
	talk: ['Mengobrol', 'Bertanya kabar, minta pendapat, dan membahas halaman yang sedang dibuka.'],
	riddle: ['Tebakan dan kuis', 'Teka-teki, pengetahuan komputer, hitungan, dan susun kata.'],
	game: ['Permainan', 'Suit, kejar-kejaran, petak umpet, tebak gerakan, dan lainnya.'],
	order: ['Menerima perintah', 'Pengunjung memilih gerakan yang harus dilakukan Enco.'],
	story: ['Cerita', 'Cerita pendek, pantun, lelucon, dan fakta.'],
};

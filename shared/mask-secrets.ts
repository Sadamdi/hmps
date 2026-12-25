const HIDDEN = '***';
const NAME = '[\\w.-]*(?:token|secret|passw(?:or)?d|pwd|api[-_]?key|apikey|credential|private[-_]?key)[\\w.-]*';
const FLAG = new RegExp(`(--?${NAME})(=|\\s+)("[^"]*"|'[^']*'|\\S+)`, 'gi');
const PAIR = new RegExp(`(^|\\s)(${NAME})=("[^"]*"|'[^']*'|\\S+)`, 'gi');

/** Menutup rahasia di baris perintah proses: nilai flag token/password, kredensial di URL, dan deretan acak panjang. */
export function maskSecrets(command: string): string {
	return command
		.replace(FLAG, `$1$2${HIDDEN}`)
		.replace(PAIR, `$1$2=${HIDDEN}`)
		.replace(/(\w+:\/\/)[^\s/@]+@/g, `$1${HIDDEN}@`)
		.replace(/(^|[\s=:,"'])([A-Za-z0-9_\-.+=]{32,})(?=$|[\s,"'])/g, (all, pre: string, word: string) =>
			/\d/.test(word) && /[A-Za-z]/.test(word) && !/\.(?:js|cjs|mjs|ts|json|conf|cfg|service|sock|jar|py|sh)$/i.test(word) ? pre + HIDDEN : all,
		);
}

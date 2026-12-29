import './chat-icon.css';

/** Logo tombol chat: balon kata bertelinga dan bermata Enco. Matanya berkedip, dan melirik saat disentuh kursor (chat-icon.css). */
export function EncoChatIcon({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 48 48" className={`enco-chat-icon ${className ?? ''}`} aria-hidden focusable="false">
			<path className="ear" d="M9.5 19.5 8.2 5.6c-.1-1.1 1.1-1.8 2-1.1L20 11.6z" />
			<path className="ear is-right" d="M38.500 19.500l1.300-13.900c.1-1.100-1.100-1.800-2-1.100L28 11.600z" />
			<path className="bubble" d="M24 10.500c-10 0-17.500 6-17.500 14.300 0 4.600 2.300 8.500 6 11.100-.2 2.300-1.100 4.500-2.700 6.100-.6.6-.1 1.600.7 1.500 3.900-.4 7.300-1.900 9.900-4.400 1.200.2 2.400.3 3.600.3 10 0 17.500-6 17.500-14.600S34 10.500 24 10.500z" />
			<g className="eyes">
				<path className="brow" d="M13.500 19.200l8.400 3.300M34.500 19.200l-8.400 3.300" />
				<circle cx="17.600" cy="25.200" r="3.300" />
				<circle cx="30.400" cy="25.200" r="3.300" />
			</g>
			<path className="beak" d="M24 26.500l3 2.900-3 3.500-3-3.500z" />
		</svg>
	);
}

/** Teks biasa dari HTML atau teks yang memuat entitas (`&ndash;`, `&nbsp;`), untuk ringkasan kartu. */
export function plainText(html: string | null | undefined): string {
	if (!html) return '';
	const spaced = html.replace(/<(br|\/p|\/li|\/h[1-6]|\/div)\b[^>]*>/gi, ' ');
	const text = new DOMParser().parseFromString(spaced, 'text/html').body.textContent ?? '';
	return text.replace(/\s+/g, ' ').trim();
}

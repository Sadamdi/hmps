import { GoogleGenerativeAI } from '@google/generative-ai';

// Konfigurasi model Gemini
export const GEMINI_MODEL = 'gemini-2.5-flash-preview-05-20'; // atau 'gemini-2.5-flash'

// Personalisasi untuk Gemini
export const GEMINI_PERSONALIZATION = {
	systemPrompt: 'Persona dimuat dari konfigurasi server.',

	// Konfigurasi tambahan untuk model
	modelConfig: {
		temperature: 0.7,
		topK: 40,
		topP: 0.95,
		maxOutputTokens: 2048,
	},
};

// Interface untuk tracking penggunaan API key
export interface ApiKeyUsage {
	key: string;
	usageCount: number;
	lastUsed: Date;
}

// Fungsi untuk mendapatkan API key dengan penggunaan paling sedikit
export function getLeastUsedApiKey(apiKeys: ApiKeyUsage[]): string {
	if (apiKeys.length === 0) throw new Error('No Gemini API key available');
	return apiKeys.reduce((prev, current) =>
		current.usageCount < prev.usageCount ? current : prev
	).key;
}

// Fungsi untuk menginisialisasi Gemini client
export function initGeminiClient(apiKey: string) {
	return new GoogleGenerativeAI(apiKey);
}

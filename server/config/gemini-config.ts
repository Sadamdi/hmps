import { GoogleGenerativeAI } from '@google/generative-ai';

// Konfigurasi model Gemini dengan fallback
export const GEMINI_MODELS = [
	'gemini-2.5-flash-preview-05-20', // Primary model
	'gemini-2.5-flash', // Fallback 1
	'gemini-2.5-flash-lite', // Fallback 2
	'gemini-2.5-flash-lite-06-17', // Fallback 3
];

export const GEMINI_MODEL = GEMINI_MODELS[0]; // Default model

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

// Fungsi untuk mendapatkan model fallback
export function getFallbackModel(currentModel: string): string | null {
	const currentIndex = GEMINI_MODELS.indexOf(currentModel);
	if (currentIndex === -1 || currentIndex >= GEMINI_MODELS.length - 1) {
		return null; // Tidak ada fallback lagi
	}
	return GEMINI_MODELS[currentIndex + 1];
}

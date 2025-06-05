import odm from '../../db/pg';

// Schema untuk menyimpan chat
const chatSchema = new odm.Schema({
	userId: {
		type: String,
		required: true,
		index: true,
	},
	messages: [
		{
			role: {
				type: String,
				enum: ['user', 'assistant'],
				required: true,
			},
			content: {
				type: String,
				required: true,
			},
			imageUrl: {
				type: String,
				required: false,
			},
			timestamp: {
				type: Date,
				default: Date.now,
			},
		},
	],
	apiKey: {
		type: String,
		required: true,
	},
	createdAt: {
		type: Date,
		default: Date.now,
		expires: 86400, // Expire setelah 1 hari (dalam detik)
	},
});

// Schema untuk tracking penggunaan API key
const apiKeyUsageSchema = new odm.Schema({
	key: {
		type: String,
		required: true,
		unique: true,
	},
	usageCount: {
		type: Number,
		default: 0,
	},
	lastUsed: {
		type: Date,
		default: Date.now,
	},
});

export const Chat = odm.model('Chat', chatSchema);
export const ApiKeyUsage = odm.model('ApiKeyUsage', apiKeyUsageSchema);

import { model, Schema } from '../../db/pg';

export type LinkType = 'staff' | 'buyer' | 'student';

export interface LinkMember {
	/** `type:scope:id` — unik di seluruh koleksi sehingga satu akun hanya ada di satu grup */
	key: string;
	type: LinkType;
	/** Hanya untuk pengurus: 'main' atau slug komunitas */
	scope: string;
	accountId: string;
	/** Email saat disambungkan; berubah → anggota otomatis dikeluarkan */
	email: string;
	linkedAt: Date;
	linkedBy: string;
}

const memberSchema = new Schema<LinkMember>(
	{
		key: { type: String, required: true },
		type: { type: String, enum: ['staff', 'buyer', 'student'], required: true },
		scope: { type: String, default: '' },
		accountId: { type: String, required: true },
		email: { type: String, required: true, lowercase: true, trim: true },
		linkedAt: { type: Date, default: Date.now },
		linkedBy: { type: String, default: '' },
	},
	{ _id: false },
);

const accountLinkSchema = new Schema({ members: { type: [memberSchema], default: [] } }, { timestamps: true, collection: 'account_links' });
accountLinkSchema.index({ 'members.key': 1 }, { unique: true });

export const AccountLink = model('AccountLink', accountLinkSchema);

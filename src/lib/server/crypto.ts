import crypto from 'node:crypto';
import { env } from '$env/dynamic/private';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function getKey(): Buffer {
	const key = env.TOKEN_ENCRYPTION_KEY;
	if (!key) throw new Error('TOKEN_ENCRYPTION_KEY is not set in .env');
	if (key.length !== 64)
		throw new Error('TOKEN_ENCRYPTION_KEY must be 64 hex characters (32 bytes)');
	return Buffer.from(key, 'hex');
}

export function encrypt(plaintext: string): string {
	const key = getKey();
	const iv = crypto.randomBytes(IV_LENGTH);
	const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
	const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
	const authTag = cipher.getAuthTag();
	const combined = Buffer.concat([iv, authTag, encrypted]);
	return combined.toString('base64');
}

export function decrypt(encryptedBase64: string): string {
	try {
		const key = getKey();
		const combined = Buffer.from(encryptedBase64, 'base64');
		if (combined.length < IV_LENGTH + AUTH_TAG_LENGTH + 1) {
			// Too short to be a valid encrypted value — treat as legacy plaintext
			return encryptedBase64;
		}
		const iv = combined.subarray(0, IV_LENGTH);
		const authTag = combined.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
		const ciphertext = combined.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
		const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
			authTagLength: AUTH_TAG_LENGTH
		});
		decipher.setAuthTag(authTag);
		const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
		return decrypted.toString('utf8');
	} catch {
		// Decryption failed — likely a legacy plaintext token stored before encryption was enabled
		return encryptedBase64;
	}
}

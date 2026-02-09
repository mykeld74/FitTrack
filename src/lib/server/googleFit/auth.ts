import { OAuth2Client } from 'google-auth-library';
import { env } from '$env/dynamic/private';

const SCOPES = [
	'https://www.googleapis.com/auth/fitness.activity.read',
	'https://www.googleapis.com/auth/fitness.body.read'
];

export function getOAuth2Client(): OAuth2Client {
	const clientId = env.GOOGLE_CLIENT_ID;
	const clientSecret = env.GOOGLE_CLIENT_SECRET;
	const redirectUri = env.GOOGLE_REDIRECT_URI;

	if (!clientId || !clientSecret || !redirectUri) {
		throw new Error(
			'Missing Google OAuth config. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI in .env'
		);
	}

	return new OAuth2Client(clientId, clientSecret, redirectUri);
}

export function getAuthUrl(state: string): string {
	const client = getOAuth2Client();
	return client.generateAuthUrl({
		access_type: 'offline',
		scope: SCOPES,
		prompt: 'consent', // Force consent to get refresh token
		state
	});
}

export async function exchangeCodeForTokens(code: string): Promise<{
	accessToken: string;
	refreshToken: string | null;
	expiryDate: Date;
}> {
	const client = getOAuth2Client();
	const { tokens } = await client.getToken(code);

	if (!tokens.access_token) {
		throw new Error('No access token received from Google');
	}

	const expiryDate = tokens.expiry_date
		? new Date(tokens.expiry_date)
		: new Date(Date.now() + 3600 * 1000);

	return {
		accessToken: tokens.access_token,
		refreshToken: tokens.refresh_token ?? null,
		expiryDate
	};
}

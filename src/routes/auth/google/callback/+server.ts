import { redirect } from '@sveltejs/kit';
import { exchangeCodeForTokens } from '$lib/server/googleFit/auth';
import { encrypt } from '$lib/server/crypto';
import { db } from '$lib/server/db';
import { googleFitTokens } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, cookies }) => {
	const code = url.searchParams.get('code');
	if (!code) {
		throw redirect(302, '/?error=missing_code');
	}

	const returnedState = url.searchParams.get('state');
	const storedState = cookies.get('oauth_state');
	cookies.delete('oauth_state', { path: '/' });

	if (!returnedState || !storedState || returnedState !== storedState) {
		throw redirect(302, '/?error=invalid_state');
	}

	try {
		const { accessToken, refreshToken, expiryDate } = await exchangeCodeForTokens(code);

		// Upsert tokens (single row, id=1)
		const existing = await db.select().from(googleFitTokens).limit(1);
		const tokenRow = {
			accessToken: encrypt(accessToken),
			refreshToken: refreshToken ? encrypt(refreshToken) : null,
			expiryDate,
			updatedAt: new Date()
		};

		if (existing.length > 0) {
			await db
				.update(googleFitTokens)
				.set(tokenRow)
				.where(eq(googleFitTokens.id, existing[0].id));
		} else {
			await db.insert(googleFitTokens).values({
				accessToken: encrypt(accessToken),
				refreshToken: refreshToken ? encrypt(refreshToken) : null,
				expiryDate
			});
		}

		throw redirect(302, '/?google_fit=connected');
	} catch (err) {
		console.error('Google OAuth callback error:', err);
		if (err && typeof err === 'object' && 'status' in err) throw err;
		throw redirect(302, '/?error=oauth_failed');
	}
};

import { redirect } from '@sveltejs/kit';
import { exchangeCodeForTokens } from '$lib/server/googleFit/auth';
import { db } from '$lib/server/db';
import { googleFitTokens } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const code = url.searchParams.get('code');
	if (!code) {
		throw redirect(302, '/?error=missing_code');
	}

	try {
		const { accessToken, refreshToken, expiryDate } = await exchangeCodeForTokens(code);

		// Upsert tokens (single row, id=1)
		const existing = await db.select().from(googleFitTokens).limit(1);
		const tokenRow = {
			accessToken,
			refreshToken: refreshToken ?? null,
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
				accessToken,
				refreshToken: refreshToken ?? null,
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

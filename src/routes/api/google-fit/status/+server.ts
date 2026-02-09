import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { googleFitTokens } from '$lib/server/db/schema';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	const [tokenRow] = await db.select().from(googleFitTokens).limit(1);
	return json({ connected: !!tokenRow });
};

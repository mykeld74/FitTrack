import { redirect } from '@sveltejs/kit';
import { getAuthUrl } from '$lib/server/googleFit/auth';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	const authUrl = getAuthUrl();
	throw redirect(302, authUrl);
};
